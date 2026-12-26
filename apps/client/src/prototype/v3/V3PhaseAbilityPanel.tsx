import './execution-focus.css';
import { SionOpeningTrainingPreview } from './SionOpeningTrainingPreview';
import { authorizedChoiceAbility, interactionFace, interactionTitle, isControllerPublicEventResponse, targetChoiceLabel } from './target-choice-display';
import { TacticDetails, TacticLink, tacticGroups, type TacticEntry } from './TableTactics';
import { commandKey, submitAttrs } from './table-action-owners';
import { FdImage } from '../../components/FdImage';
import { useState } from 'react';
import type {
  ClientAvailableAction,
  ClientInteractionWindow,
  InspectableCard,
} from '../../state/playtest-fixture-loader';

type ShroudChoice = { id:string; seat:number; penalty:number };
function ShroudChoices({choices,busy,onConfirm}: {
  choices: readonly ShroudChoice[]; busy:boolean; onConfirm:(id:string)=>void;
}) {
  const [seat,setSeat]=useState<number>();
  const [selected,setSelected]=useState<string>();
  return <>
    <p>{seat===undefined ? '选择一名交战对手。' : seat+'号位：选择减威幅度。'} 该对手在自己的行动回合不能移动。</p>
    <div className="v3-ability-candidates" aria-label={seat===undefined?'选择对手':'选择减威幅度'}>
      {seat===undefined ? [...new Set(choices.map(choice=>choice.seat))].map(value=>
        <button key={value} type="button" className="v3-cand-chip" disabled={busy} onClick={()=>setSeat(value)}>{value}号位</button>
      ) : choices.filter(choice=>choice.seat===seat).map(choice=>
        <button key={choice.id} type="button" className={'v3-cand-chip'+(selected===choice.id?' is-picked':'')}
          aria-pressed={selected===choice.id} disabled={busy} onClick={()=>setSelected(choice.id)}>合计威力 −{choice.penalty}</button>
      )}
    </div>
    {seat!==undefined && <div className="v3-ability-window__actions">
      <button type="button" className="v3-wb-btn is-secondary" disabled={busy}
        onClick={()=>{setSeat(undefined);setSelected(undefined);}}>返回选择对手</button>
      <button type="button" className="v3-wb-btn is-primary" disabled={!selected || busy}
        onClick={()=>{if (selected && choices.some(c=>c.id===selected && c.seat===seat)) onConfirm(selected);}}>确认选择</button>
    </div>}
  </>;
}

export interface V3PhaseAbilityPanelProps {
  phaseLabel: string;
  availableActions: ClientAvailableAction[];
  interactionWindows: ClientInteractionWindow[];
  cardsById: ReadonlyMap<string, InspectableCard>;
  cardZoneLabelById: ReadonlyMap<string, string>;
  pendingReveal?: {
    kind: 'situation' | 'event';
    id: string;
    name: string;
    rulesText?: string;
    locationId?: string;
  };
  swapBottom?: { id: string; name: string; rulesText?: string };
  backendRejection?: string;
  isSpectator?: boolean;
  viewerPlayerId?: string;
  executionFocus?: boolean;
  choiceResetKey?: string;
  isSubmitting?: boolean;
  tactics?: readonly TacticEntry[];
  onLocateTactic?: (entry: TacticEntry) => void;
  responseSourceCardId?: string;
  selectedTargetsByWindow?: Record<string, string[]>;
  activeTargetGroupKey?: string | null;
  onSelectTargetGroup?: (groupKey: string | null) => void;
  onToggleCandidate?: (windowId: string, candidateId: string, max?: number) => void;
  onClearCandidates?: (windowId: string) => void;
  cancelDecisionAction?: ClientAvailableAction;
  onDispatchAction: (action: ClientAvailableAction) => void;
  onInspectCard: (card: InspectableCard) => void;
}

/**
 * Pure presentation & command-dispatch PhaseAbilityPanel (F04).
 * Consumes ONLY authoritative Runtime `availableActions` & `interactionWindows`.
 * NEVER implements a second ability engine, NEVER guesses legality, NEVER puts
 * phase abilities into Slot A/B, and NEVER shows manual buttons for pure passives.
 */
export function V3PhaseAbilityPanel({
  phaseLabel,
  availableActions,
  interactionWindows,
  cardsById,
  cardZoneLabelById,
  pendingReveal,
  swapBottom,
  backendRejection,
  isSpectator = false,
  viewerPlayerId,
  executionFocus = false,
  choiceResetKey,
  isSubmitting = false,
  tactics,
  onLocateTactic,
  responseSourceCardId,
  selectedTargetsByWindow: controlledTargets,
  activeTargetGroupKey: controlledTargetGroupKey,
  onSelectTargetGroup,
  onToggleCandidate,
  onClearCandidates,
  cancelDecisionAction,
  onDispatchAction,
  onInspectCard,
}: V3PhaseAbilityPanelProps) {
  const [varInputsByAction, setVarInputsByAction] = useState<
    Record<string, Record<string, number>>
  >({});
  const [internalSelectedTargets, setInternalSelectedTargets] = useState<
    Record<string, string[]>
  >({});
  const [internalGroupByWindow, setInternalGroupByWindow] = useState<
    Record<string, string | null>
  >({});
  const selectedTargetsByWindow = controlledTargets ?? internalSelectedTargets;

  const windows = isSpectator ? [] : interactionWindows.filter(win =>
    !viewerPlayerId || win.controllerId === viewerPlayerId);
  const owns = (action: ClientAvailableAction) =>
    !isSpectator && (!viewerPlayerId || action.ownerPlayerId === viewerPlayerId);
  const abilityActions = availableActions.filter(owns).filter((action) => {
    const type = action.backendCommand?.type;
    return type === 'use_ruler_seal_binding' || type === 'activate_ability' || type === 'resolve_response' || type === 'decline_this_window';
  });

  const toggleCandidate = (windowId: string, candidateId: string, max = 1) => {
    if (onToggleCandidate) {
      onToggleCandidate(windowId, candidateId, max);
      return;
    }
    setInternalSelectedTargets((prev) => {
      const current = prev[windowId] ?? [];
      const next = current.includes(candidateId)
        ? current.filter((id) => id !== candidateId)
        : max <= 1
          ? [candidateId]
          : [...current, candidateId].slice(0, max);
      return { ...prev, [windowId]: next };
    });
  };

  const dispatchActivateWithVariables = (action: ClientAvailableAction) => {
    if (action.backendCommand?.type !== 'activate_ability') {
      onDispatchAction(action);
      return;
    }
    const varCosts = action.backendCommand.variableCosts ?? [];
    if (!varCosts.length) {
      onDispatchAction(action);
      return;
    }
    const inputs = varInputsByAction[commandKey(action)] ?? {};
    const variables = Object.fromEntries(
      varCosts.map((vc) => {
        const raw = inputs[vc.name] ?? vc.min;
        return [vc.name, Math.min(vc.max, Math.max(vc.min, raw))];
      }),
    );
    onDispatchAction({
      ...action,
      backendCommand: {
        ...action.backendCommand,
        variables,
      },
    });
  };

  const variableEditor = (action: ClientAvailableAction) => {
    const cmd = action.backendCommand;
    if (cmd?.type !== 'activate_ability' || !cmd.variableCosts?.length) return null;
    const varCosts = cmd.variableCosts;
    return (
      <div className="v3-ability-vars">
        {varCosts.map((vc, index) => {
          const val = varInputsByAction[commandKey(action)]?.[vc.name] ?? vc.min;
          return (
            <label key={vc.name} className="v3-ability-var-field">
              <span>
                设定 {varCosts.length === 1 ? 'X 值' : '第 ' + (index + 1) + ' 个数值'}（{vc.min}～{vc.max}）
              </span>
              <input
                type="number"
                disabled={isSubmitting}
                min={vc.min}
                max={vc.max}
                value={val}
                onChange={(e) => {
                  const nextVal = Number(e.currentTarget.value);
                  setVarInputsByAction((prev) => ({
                    ...prev,
                    [commandKey(action)]: {
                      ...(prev[commandKey(action)] ?? {}),
                      [vc.name]: Number.isFinite(nextVal) ? nextVal : vc.min,
                    },
                  }));
                }}
              />
            </label>
          );
        })}
      </div>
    );
  };

  const renderAbility = (action: ClientAvailableAction, tacticEntry?: TacticEntry) => {
    const tacticLabel = tacticEntry?.label;
    const compact = Boolean(tactics);
    const cmd = action.backendCommand;
    const id = cmd && 'cardInstanceId' in cmd ? cmd.cardInstanceId : action.sourceCardInstanceId;
    const sourceCard = id && (!action.sourceCardInstanceId || id === action.sourceCardInstanceId)
      ? interactionFace(cardsById.get(id), action.ownerPlayerId) : undefined;
    const event = tacticEntry && cmd?.type === 'activate_ability' ? cmd.eventSource : undefined;
    const secret = Boolean(id && !sourceCard && !event);
    const zoneLabel = secret ? '暗置' : event ? '战场事件' : id
      ? cardZoneLabelById.get(id) ?? sourceCard?.cardType ?? '来源卡'
      : '系统响应';
    const isDecline = action.backendCommand?.type === 'decline_this_window';

    const cardTitle = secret ? '暗置牌的可用行动' : event?.name ?? sourceCard?.name ?? action.sourceCardName ?? action.label;
    const detail = secret ? (tacticLabel?.match(/^暗置牌的可用行动(?: · 选项 \d+)?$/)?.[0] ?? '暗置牌的可用行动')
      : tacticLabel ?? action.abilityLabel ?? action.label;
    const compactVerb = isDecline ? '放弃'
      : action.backendCommand?.type === 'resolve_response' ? '响应'
        : action.backendCommand?.type === 'use_ruler_seal_binding' ? '选择' : '发动';

    return (
      <li key={commandKey(action)} className="v3-ability-card">
        <div className="v3-ability-card__top">
          {sourceCard?.imageUrl && (
            <button
              type="button"
              className="v3-ability-card__thumb"
              onClick={() => onInspectCard(sourceCard)}
              title={`检视来源卡：${sourceCard.name}`}
            >
              {sourceCard.imageUrl ? <FdImage src={sourceCard.imageUrl} alt="" /> : <span aria-hidden="true">✦</span>}
            </button>
          )}
          <div className="v3-ability-card__meta">
            <div className="v3-ability-card__badges">
              <span className="v3-ability-zone-tag">{zoneLabel}</span>
            </div>
            <strong className="v3-ability-card__name">
              {cardTitle}
            </strong>
            {detail !== cardTitle && <span className="v3-ability-card__label">{detail}</span>}
            {!secret && compact && tacticEntry && <TacticDetails entry={tacticEntry} variables={varInputsByAction[commandKey(action)]} />}
          </div>
        </div>

        {!compact && sourceCard?.rulesSummaryZh && !isDecline && (
          <p className="v3-ability-card__rules">{sourceCard.rulesSummaryZh}</p>
        )}

        {variableEditor(action)}

        <div className="v3-ability-card__foot">
          <button
            type="button"
            className={`v3-wb-btn ${isDecline ? 'is-secondary' : 'is-primary'}`}
            {...submitAttrs(action, !sourceCard || sourceCard.visibility !== '公开')}
            aria-label={compact ? detail : undefined}
            disabled={isSubmitting}
            onClick={() => dispatchActivateWithVariables(action)}
          >
            {compact ? compactVerb : secret ? '发动' : isDecline ? action.label : `✦ ${action.label}`}
          </button>
        </div>
      </li>
    );
  };

  const otherActions = !isSpectator && (tactics && onLocateTactic ? (
    tactics.length ? (
      <div className="table-tactics">
        {tacticGroups.map(([group, title]) => {
          const entries = tactics.filter(entry => owns(entry.action) && entry.group === group);
          if (!entries.length) return null;
          return (
            <section key={group} className="table-tactic-group" data-tactic-group={group} tabIndex={-1} aria-label={title}>
              <h3>{title} <span>{entries.length}</span></h3>
              <ul>
                {entries.map(entry => entry.source === 'phase'
                  ? renderAbility(entry.action, entry)
                  : <li key={entry.key}><TacticLink entry={entry} onLocate={onLocateTactic} /></li>)}
              </ul>
            </section>
          );
        })}
      </div>
     ) : !interactionWindows.length && <div className="v3-ability-empty">暂无可发动的能力</div>
  ) : (
    abilityActions.length ? <ul className="v3-ability-list">{abilityActions.map(action => renderAbility(action))}</ul>
      : !interactionWindows.length && <div className="v3-ability-empty">暂无可发动的能力</div>
  ));

  return (
    <div className="v3-ability-panel" aria-label="阶段能力与响应面板">
      <div className="v3-ability-panel__banner">
        <span className="v3-ability-panel__phase">当前阶段：{phaseLabel}</span>
      </div>

      {!isSpectator && backendRejection && (
        <div className="v3-ability-panel__error" role="alert">
          无法行动：{backendRejection}
        </div>
      )}

      {/* Pending Reveal (e.g. Olga Marie Chaldeas swap-before-resolve) */}
      {!isSpectator && pendingReveal && (
        <div className="v3-ability-window is-reveal" aria-label="揭牌选择">
          <div className="v3-ability-window__head">
            <span>✦ 翻开（{pendingReveal.kind === 'situation' ? '局势' : '事件'}）</span>
            <strong>{pendingReveal.name}</strong>
          </div>
          {pendingReveal.rulesText && (
            <p className="v3-ability-window__text">{pendingReveal.rulesText}</p>
          )}
          {swapBottom && (
            <p className="v3-ability-window__bottom">
              牌堆底可调换：<strong>{swapBottom.name}</strong>
              {swapBottom.rulesText ? ` — ${swapBottom.rulesText}` : ''}
            </p>
          )}
        </div>
      )}

      {/* Authoritative Server Interaction Windows (target / payment / response / mode / variable) */}
      {windows.map((win) => {
        const selectedIds = selectedTargetsByWindow[win.id] ?? [];
        const trainingPreview = win.kind === 'target' && viewerPlayerId && win.controllerId === viewerPlayerId
          ? win.openingTrainingPreview : undefined;
        const isPublicEvent = isControllerPublicEventResponse(win, viewerPlayerId);
        const sourceId = isPublicEvent ? undefined : win.sourceCardInstanceId ?? responseSourceCardId;
        const sourceCard = sourceId ? interactionFace(cardsById.get(sourceId), win.controllerId) : undefined;
        const actions = win.actions.filter(a => owns(a) && a.ownerPlayerId === win.controllerId);
        const choose = actions.find(a => a.backendCommand?.type === 'choose_target');
        const canSelect = Boolean(choose);
        const authorizedAbility=authorizedChoiceAbility(win,cardsById,viewerPlayerId);
        const alterEgo = authorizedAbility?.endsWith('.alter-ego-transform');
        const shroudChoices = authorizedAbility==='caren.s3.bind-opponent' && choose
          ? (win.candidates ?? []).flatMap((candidate):ShroudChoice[]=>{
              const match=candidate.kind==='option' && /^(.+)::penalty:([1-5])$/.exec(candidate.id);
              const seat=match && win.publicSeats && Object.prototype.hasOwnProperty.call(win.publicSeats,match[1]!)
                ? win.publicSeats[match[1]!] : undefined;
              return match && seat!==undefined && Number.isSafeInteger(seat)
                ? [{id:candidate.id,seat,penalty:Number(match[2])}] : [];
            }) : [];
        const shroud=shroudChoices.length>0 && shroudChoices.length===win.candidates?.length;
        const hassan=Boolean(authorizedAbility && /^hassan-paid-value-[1-9][0-9]*$/.test(win.id));
        const labels = win.candidates?.map((candidate, i) => targetChoiceLabel(candidate, i, cardsById, viewerPlayerId, win)) ?? [];
        const title = interactionTitle({ ...win, sourceCardInstanceId: sourceId }, cardsById, win.controllerId);
        const min = win.min ?? choose?.minTargets;
        const max = win.max ?? choose?.maxTargets;
        const bounds = min !== undefined && max !== undefined && min !== max ? min + '–' + max : max ?? min;
        const responses = actions.filter(a => a.backendCommand?.type === 'resolve_response');
        const playBudget = win.playBudget;
        const compositePrefix = (id: string) => {
          const sep = id.indexOf('::');
          return sep > 0 ? id.slice(0, sep) : undefined;
        };
        const hasCompositeExclusivity = Boolean(
          win.candidates && win.candidates.some(c => compositePrefix(c.id) !== undefined) &&
          new Set(win.candidates.map(c => compositePrefix(c.id)).filter(Boolean)).size <
          win.candidates.filter(c => compositePrefix(c.id) !== undefined).length,
        );
        const selectedPrefixes = hasCompositeExclusivity
          ? selectedIds.map(compositePrefix).filter((p): p is string => p !== undefined)
          : [];
        const hasDuplicateCompositePrefix = new Set(selectedPrefixes).size !== selectedPrefixes.length;
        const hasUnquotedSelection = Boolean(
          playBudget && selectedIds.some(id => typeof playBudget.costs[id] !== 'number' || !Number.isFinite(playBudget.costs[id])),
        );
        const usedBudget = playBudget
          ? selectedIds.reduce((sum, id) => {
              const cost = playBudget.costs[id];
              return typeof cost === 'number' && Number.isFinite(cost) ? sum + cost : sum;
            }, 0)
          : 0;
        const remainingBudget = playBudget ? playBudget.mana - usedBudget : Infinity;
        const exceedsBudget = Boolean(playBudget && (hasUnquotedSelection || usedBudget > playBudget.mana));
        return (
          <div
            key={win.id}
            className={`v3-ability-window is-${win.kind}`}
            data-execution-window={win.kind}
            aria-busy={isSubmitting}
            aria-label={`交互窗口：${title}`}
          >
            <div className="v3-ability-window__head">
              <span>{shroud ? '抹大拉的圣骸布：选择对手和减威幅度' : hassan ? '设定 X 值' : title}</span>
              <span className="v3-ability-window__kind">{{target:'选目标',payment:'支付',response:'响应',mode:'选模式',variable:'选数值'}[win.kind]}</span>
            </div>
            {trainingPreview ? <SionOpeningTrainingPreview preview={trainingPreview} /> : sourceCard && (
              <button
                type="button"
                className="v3-ability-window__source is-response-source-pulse"
                onClick={() => onInspectCard(sourceCard)}
                title={`来源牌：${sourceCard.name}`}
              >
                {sourceCard.imageUrl && (
                  <FdImage src={sourceCard.imageUrl} alt="" className="v3-ability-window__source-thumb" />
                )}
                <span>来源：{sourceCard.name}</span>
              </button>
            )}

            <div className="v3-execution-progress" role="status">
              {isSubmitting ? '已提交，等待确认…' : canSelect
                ? '已选 ' + selectedIds.length + (bounds !== undefined ? ' / ' + bounds : '')
                : responses.length ? '可响应 · ' + responses.length + ' 项' : null}
              {!isSubmitting && playBudget && (
                <span data-play-budget-status="true">
                  　魔力预算 {usedBudget} / {playBudget.mana}（剩余 {Math.max(0, remainingBudget)}）
                </span>
              )}
              {!isSubmitting && !playBudget && win.currentMana !== undefined && <span>　当前魔力 {win.currentMana}</span>}
            </div>
            {alterEgo && canSelect && <p>选择最终属性，可多选。勾选的保留或获得；未勾选的移除。<br/>
              力量、迅捷、魔术中最终保留：{selectedIds.filter(id => ['力量','迅捷','魔术'].includes(id)).join('、') || '无'}
            </p>}
            {hassan && sourceCard && <p>费用请见来源牌说明。</p>}
            {shroud && <ShroudChoices key={JSON.stringify([choiceResetKey,shroudChoices])} choices={shroudChoices} busy={isSubmitting}
              onConfirm={id=>{
                if (choose?.backendCommand?.type === 'choose_target') {
                  onDispatchAction({...choose,backendCommand:{...choose.backendCommand,selectedIds:[id]}});
                }
              }} />}
            {!shroud && canSelect && win.candidates && win.candidates.length > 0 && (() => {
              const groupMap = new Map<string, { key: string; label: string; count: number; pickedCount: number }>();
              for (const cand of win.candidates) {
                const gKey = cand.groupKey ?? 'other';
                const gLabel = cand.groupLabel ?? '其他';
                const prev = groupMap.get(gKey);
                const isPicked = selectedIds.includes(cand.id) ? 1 : 0;
                if (prev) {
                  prev.count++;
                  prev.pickedCount += isPicked;
                } else {
                  groupMap.set(gKey, { key: gKey, label: gLabel, count: 1, pickedCount: isPicked });
                }
              }
              const hasExplicitGroups = win.candidates.some(c => Boolean(c.groupKey));
              const targetGroups = hasExplicitGroups && groupMap.size >= 2 ? [...groupMap.values()] : [];
              const rawGroupKey = controlledTargetGroupKey !== undefined
                ? controlledTargetGroupKey
                : (internalGroupByWindow[win.id] ?? null);
              const activeGroupKey = rawGroupKey && groupMap.has(rawGroupKey) ? rawGroupKey : null;
              const selectGroup = (nextKey: string | null) => {
                if (onSelectTargetGroup) onSelectTargetGroup(nextKey);
                else setInternalGroupByWindow(prev => ({ ...prev, [win.id]: nextKey }));
              };
              return (
                <>
                  {targetGroups.length >= 2 && (
                    <div className="v3-target-group-tabs" role="tablist" aria-label="目标分组">
                      <button
                        type="button"
                        role="tab"
                        className={`v3-target-group-tab ${activeGroupKey === null ? 'is-active' : ''}`}
                        aria-selected={activeGroupKey === null}
                        data-group-key="all"
                        onClick={() => selectGroup(null)}
                      >
                        全部 ({win.candidates.length})
                      </button>
                      {targetGroups.map((g) => (
                        <button
                          key={g.key}
                          type="button"
                          role="tab"
                          className={`v3-target-group-tab ${activeGroupKey === g.key ? 'is-active' : ''} ${g.pickedCount > 0 ? 'has-picked' : ''}`}
                          aria-selected={activeGroupKey === g.key}
                          data-group-key={g.key}
                          onClick={() => selectGroup(activeGroupKey === g.key ? null : g.key)}
                        >
                          {g.label} ({g.count}){g.pickedCount > 0 ? ` · 已选${g.pickedCount}` : ''}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="v3-ability-candidates">
                    {win.candidates.map((cand, index) => {
                      if (activeGroupKey !== null && (cand.groupKey ?? 'other') !== activeGroupKey) return null;
                      const picked = selectedIds.includes(cand.id);
                      const label = labels[index]!;
                      const repeated = labels.some((other, i) => i !== index && other === label);
                      const candCost = playBudget ? playBudget.costs[cand.id] : undefined;
                      const unquoted = Boolean(playBudget && (typeof candCost !== 'number' || !Number.isFinite(candCost)));
                      const candPrefix = hasCompositeExclusivity ? compositePrefix(cand.id) : undefined;
                      const replacesSamePrefix = Boolean(candPrefix && selectedPrefixes.includes(candPrefix));
                      const replacedCost = playBudget
                        ? max === 1
                          ? usedBudget
                          : replacesSamePrefix
                            ? selectedIds.reduce(
                                (sum, id) =>
                                  compositePrefix(id) === candPrefix && typeof playBudget.costs[id] === 'number'
                                    ? sum + playBudget.costs[id]!
                                    : sum,
                                0,
                              )
                            : 0
                        : 0;
                      const overBudget = Boolean(
                        playBudget && !picked && !unquoted && (candCost as number) > remainingBudget + replacedCost,
                      );
                      const atMax = !picked && max !== undefined && max !== 1 && selectedIds.length >= max && !replacesSamePrefix;
                      const maxZero = !picked && max === 0;
                      const costSuffix = playBudget ? (unquoted ? ' · 无报价' : ` · ${candCost} 魔`) : '';
                      const ariaBase = repeated ? label + '（选项 ' + (index + 1) + '）' : label;
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          className={`v3-cand-chip ${picked ? 'is-picked' : ''}`}
                          disabled={isSubmitting || maxZero || atMax || (!picked && (unquoted || overBudget))}
                          onClick={() => toggleCandidate(win.id, cand.id, max ?? 1)}
                          aria-label={ariaBase + costSuffix}
                          aria-pressed={picked}
                        >
                          <span className="table-choice-number" aria-hidden="true">{index + 1}</span>
                          {label}
                          {costSuffix && <span className="v3-cand-chip__cost">{costSuffix}</span>}
                        </button>
                      );
                    })}
                  </div>
                </>
              );
            })()}

            <div className="v3-ability-window__actions">
              {cancelDecisionAction && (
                <button
                  type="button"
                  className="v3-wb-btn is-undo"
                  data-testid="v3-cancel-decision-btn"
                  disabled={isSubmitting}
                  onClick={() => onDispatchAction(cancelDecisionAction)}
                >
                  ↩ {cancelDecisionAction.label}
                </button>
              )}
              {choose && selectedIds.length > 0 && (
                <button
                  type="button"
                  className="v3-wb-btn is-undo"
                  data-testid="v3-undo-selection-btn"
                  disabled={isSubmitting}
                  onClick={() => {
                    if (onClearCandidates) {
                      onClearCandidates(win.id);
                    } else {
                      setInternalSelectedTargets((prev) => ({ ...prev, [win.id]: [] }));
                    }
                  }}
                >
                  ↩ 撤回已选（{selectedIds.length}）
                </button>
              )}
              {actions.filter(act=>!shroud || act!==choose).map((act) => {
                const isChooseTarget = act.backendCommand?.type === 'choose_target';
                const minTargets = win.min ?? act.minTargets ?? 1;
                const maxTargets = win.max ?? act.maxTargets ?? Infinity;
                const disabled = isChooseTarget && (selectedIds.length < minTargets || selectedIds.length > maxTargets ||
                  selectedIds.some(id => !win.candidates?.some(c => c.id === id)) ||
                  exceedsBudget || hasDuplicateCompositePrefix);
                const cmd = act.backendCommand;
                const actingId = cmd && 'cardInstanceId' in cmd ? cmd.cardInstanceId : act.sourceCardInstanceId;
                const actingCard = actingId && (!act.sourceCardInstanceId || actingId === act.sourceCardInstanceId)
                  ? interactionFace(cardsById.get(actingId), win.controllerId) : undefined;
                const concealed = Boolean(actingId && !actingCard);
                const protectSource = !actingCard || actingCard.visibility !== '公开';
                const responseIndex = cmd?.type === 'resolve_response'
                  ? win.candidates?.findIndex(c => c.id === cmd.cardInstanceId + ':' + cmd.abilityId) ?? -1
                  : -1;
                const responseLabel = labels[responseIndex];
                const ordinal = responses.indexOf(act) + 1;
                const hidden = concealed || Boolean(sourceId && !sourceCard && !actingId);
                const label = isPublicEvent && responseIndex >= 0 && responseLabel ? responseLabel
                  : isChooseTarget && alterEgo ? (selectedIds.length ? '确认属性组合' : '确认移除三项属性')
                  : isChooseTarget && minTargets === 0 && !selectedIds.length ? '确认空选'
                  : hidden ? (isChooseTarget ? '确认选择' : cmd?.type === 'decline_this_window' ? '放弃响应'
                    : ordinal ? '响应 · 选项 ' + ordinal : '发动')
                  : responseLabel ? act.label + ' · ' + responseLabel : act.label;
                return (
                  <div key={commandKey(act)} className="v3-execution-choice">
                    {variableEditor(act)}
                    <button
                      type="button"
                      {...submitAttrs(act, protectSource)}
                      className={cmd?.type === 'decline_this_window' ? 'v3-wb-btn is-secondary' : 'v3-wb-btn is-primary'}
                      disabled={disabled || isSubmitting}
                      onClick={() => {
                        if (isChooseTarget && act.backendCommand?.type === 'choose_target') {
                          onDispatchAction({
                            ...act,
                            backendCommand: {
                              ...act.backendCommand,
                              selectedIds,
                            },
                          });
                        } else {
                          dispatchActivateWithVariables(act);
                        }
                      }}
                    >
                      {ordinal > 0 && <span className="table-choice-number" aria-hidden="true">{ordinal}</span>}
                      {label}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {executionFocus && windows.length && (tactics?.length ?? abilityActions.length) > 0 ? (
        <details className="v3-other-actions" key={windows[0]!.id}>
          <summary>其他可用操作</summary>
          {otherActions}
        </details>
      ) : otherActions}
    </div>
  );
}

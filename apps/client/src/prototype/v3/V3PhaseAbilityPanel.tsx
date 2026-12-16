import { targetChoiceLabel } from './target-choice-display';
import { TacticLink, tacticGroups, type TacticEntry } from './TableTactics';
import { isHiddenSecretCard } from './f05d/f05d-card-meta';
import { commandKey, submitAttrs } from './table-action-owners';
import { FdImage } from '../../components/FdImage';
import { useState } from 'react';
import type {
  ClientAvailableAction,
  ClientInteractionWindow,
  InspectableCard,
} from '../../state/playtest-fixture-loader';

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
  tactics?: readonly TacticEntry[];
  onLocateTactic?: (entry: TacticEntry) => void;
  responseSourceCardId?: string;
  selectedTargetsByWindow?: Record<string, string[]>;
  onToggleCandidate?: (windowId: string, candidateId: string, max?: number) => void;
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
  tactics,
  onLocateTactic,
  responseSourceCardId,
  selectedTargetsByWindow: controlledTargets,
  onToggleCandidate,
  onDispatchAction,
  onInspectCard,
}: V3PhaseAbilityPanelProps) {
  const [varInputsByAction, setVarInputsByAction] = useState<
    Record<string, Record<string, number>>
  >({});
  const [internalSelectedTargets, setInternalSelectedTargets] = useState<
    Record<string, string[]>
  >({});
  const selectedTargetsByWindow = controlledTargets ?? internalSelectedTargets;

  const abilityActions = isSpectator
    ? []
    : availableActions.filter((action) => {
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

  const variableEditor = (action: ClientAvailableAction, protect = false) => {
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
                支付变量 {protect ? index + 1 : vc.name}（{vc.min}～{vc.max}）
              </span>
              <input
                type="number"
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

  const renderAbility = (action: ClientAvailableAction, tacticLabel?: string) => {
    const compact = Boolean(tactics);
    const id = action.sourceCardInstanceId ?? (action.backendCommand?.type === 'activate_ability'
      ? action.backendCommand.cardInstanceId : undefined);
    const projectedCard = id ? cardsById.get(id) : undefined;
    const secret = projectedCard && isHiddenSecretCard(projectedCard);
    const sourceCard = secret ? undefined : projectedCard;
    const zoneLabel = action.sourceCardInstanceId
      ? cardZoneLabelById.get(action.sourceCardInstanceId) ?? sourceCard?.cardType ?? '来源卡'
      : '系统响应';
    const isDecline = action.backendCommand?.type === 'decline_this_window';
    const isUnactivatedZone =
      zoneLabel.includes('手牌') || zoneLabel.includes('技能');

    const cardTitle = secret ? '暗置牌的可用行动' : sourceCard?.name ?? action.sourceCardName ?? action.label;
    const detail = secret ? tacticLabel ?? '暗置牌的可用行动' : tacticLabel ?? action.abilityLabel ?? action.label;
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
              {!isDecline && isUnactivatedZone && (
                <span className="v3-ability-passive-phase-tag">无需激活 · 独立发动</span>
              )}
            </div>
            <strong className="v3-ability-card__name">
              {cardTitle}
            </strong>
            {detail !== cardTitle && <span className="v3-ability-card__label">{detail}</span>}
          </div>
        </div>

        {!compact && sourceCard?.rulesSummaryZh && !isDecline && (
          <p className="v3-ability-card__rules">{sourceCard.rulesSummaryZh}</p>
        )}

        {variableEditor(action, secret)}

        <div className="v3-ability-card__foot">
          <button
            type="button"
            className={`v3-wb-btn ${isDecline ? 'is-secondary' : 'is-primary'}`}
            {...submitAttrs(action, Boolean(secret) || projectedCard?.visibility === '仅本人')}
              aria-label={compact ? detail : undefined}
            onClick={() => dispatchActivateWithVariables(action)}
          >
            {compact ? compactVerb : secret ? '发动' : isDecline ? action.label : `✦ ${action.label}`}
          </button>
        </div>
      </li>
    );
  };

  return (
    <div className="v3-ability-panel" aria-label="阶段能力与响应面板">
      <div className="v3-ability-panel__banner">
        <span className="v3-ability-panel__phase">当前阶段：{phaseLabel}</span>
      </div>

      {backendRejection && (
        <div className="v3-ability-panel__error" role="alert">
          无法行动：{backendRejection}
        </div>
      )}

      {/* Pending Reveal (e.g. Olga Marie Chaldeas swap-before-resolve) */}
      {pendingReveal && (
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
      {!isSpectator && interactionWindows.map((win) => {
        const selectedIds = selectedTargetsByWindow[win.id] ?? [];
        const sourceId = win.sourceCardInstanceId ?? responseSourceCardId;
        const sourceCard = sourceId ? cardsById.get(sourceId) : undefined;
        const canSelect = win.actions.some(a => a.backendCommand?.type === 'choose_target');
        return (
          <div
            key={win.id}
            className={`v3-ability-window is-${win.kind}`}
            aria-label={`交互窗口：${win.title}`}
          >
            <div className="v3-ability-window__head">
              <span>{win.title === '响应窗口' ? '是否响应？' : win.title}</span>
              <span className="v3-ability-window__kind">{{target:'选目标',payment:'支付',response:'响应',mode:'选模式',variable:'选数值'}[win.kind]}</span>
            </div>
            {sourceCard && sourceCard.visibility !== '暗置' && (
              <button
                type="button"
                data-card-id={sourceCard.instanceId}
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

            {canSelect && win.candidates && win.candidates.length > 0 && (
              <div className="v3-ability-candidates">
                {win.candidates.map((cand, index) => {
                  const picked = selectedIds.includes(cand.id);
                  const label = targetChoiceLabel(cand, index);
                  const repeated = win.candidates?.some((other, i) => i !== index && targetChoiceLabel(other, i) === label);
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      className={`v3-cand-chip ${picked ? 'is-picked' : ''}`}
                      onClick={() => toggleCandidate(win.id, cand.id, win.max ?? 1)}
                      aria-label={repeated ? label + '（选项 ' + (index + 1) + '）' : label}
                      aria-pressed={picked}
                    >
                      <span className="table-choice-number" aria-hidden="true">{index + 1}</span>{label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="v3-ability-window__actions">
              {win.actions.map((act) => {
                const isChooseTarget = act.backendCommand?.type === 'choose_target';
                const minTargets = win.min ?? act.minTargets ?? 1;
                const maxTargets = win.max ?? act.maxTargets ?? Infinity;
                const disabled = isChooseTarget && (selectedIds.length < minTargets || selectedIds.length > maxTargets ||
                  selectedIds.some(id => !win.candidates?.some(c => c.id === id)));
                const cmd = act.backendCommand;
                const actingCard = cmd && 'cardInstanceId' in cmd ? cardsById.get(cmd.cardInstanceId) : undefined;
                const protectSource = Boolean(actingCard && (isHiddenSecretCard(actingCard) || actingCard.visibility === '仅本人'));
                const responseIndex = cmd?.type === 'resolve_response'
                  ? win.candidates?.findIndex(c => c.id === cmd.cardInstanceId + ':' + cmd.abilityId) ?? -1
                  : -1;
                const responseCandidate = responseIndex >= 0 ? win.candidates?.[responseIndex] : undefined;
                const responseLabel = responseCandidate ? targetChoiceLabel(responseCandidate, responseIndex) : undefined;
                return (
                  <div key={commandKey(act)} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {variableEditor(act)}
                    <button
                      type="button"
                      {...submitAttrs(act, protectSource)}
                      className={cmd?.type === 'decline_this_window' ? 'v3-wb-btn is-secondary' : 'v3-wb-btn is-primary'}
                      disabled={disabled}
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
                      {isChooseTarget && minTargets === 0 && !selectedIds.length ? '确认空选'
                        : responseLabel ? act.label + ' · ' + responseLabel : act.label}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {tactics && onLocateTactic ? (
        tactics.length ? (
          <div className="table-tactics">
            {tacticGroups.map(([group, title]) => {
              const entries = tactics.filter(entry => entry.group === group);
              if (!entries.length) return null;
              return (
                <section key={group} className="table-tactic-group" data-tactic-group={group} tabIndex={-1} aria-label={title}>
                  <h3>{title} <span>{entries.length}</span></h3>
                  <ul>
                    {entries.map(entry => entry.source === 'phase'
                      ? renderAbility(entry.action, entry.label)
                      : <li key={entry.key}><TacticLink entry={entry} onLocate={onLocateTactic} /></li>)}
                  </ul>
                </section>
              );
            })}
          </div>
         ) : !isSpectator && !interactionWindows.length && <div className="v3-ability-empty">暂无可发动的能力</div>
      ) : (
        abilityActions.length ? <ul className="v3-ability-list">{abilityActions.map(action => renderAbility(action))}</ul>
          : !interactionWindows.length && <div className="v3-ability-empty">暂无可发动的能力</div>
      )}
    </div>
  );
}

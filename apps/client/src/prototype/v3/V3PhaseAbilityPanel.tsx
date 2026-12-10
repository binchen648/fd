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
    const inputs = varInputsByAction[action.actionId] ?? {};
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

  return (
    <div className="v3-ability-panel" aria-label="阶段能力与响应面板">
      <div className="v3-ability-panel__banner">
        <span className="v3-ability-panel__phase">当前阶段：{phaseLabel}</span>
        <span className="v3-ability-panel__authority">权威投影驱动 · 不占双牌槽</span>
      </div>

      {backendRejection && (
        <div className="v3-ability-panel__error" role="alert">
          服务端拒绝：{backendRejection}
        </div>
      )}

      {/* Pending Reveal (e.g. Olga Marie Chaldeas swap-before-resolve) */}
      {pendingReveal && (
        <div className="v3-ability-window is-reveal" aria-label="待结算揭示窗口">
          <div className="v3-ability-window__head">
            <span>✦ 待结算揭示（{pendingReveal.kind === 'situation' ? '局势' : '事件'}）</span>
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
        const sourceCard = responseSourceCardId ? cardsById.get(responseSourceCardId) : undefined;
        return (
          <div
            key={win.id}
            className={`v3-ability-window is-${win.kind}`}
            aria-label={`交互窗口：${win.title}`}
          >
            <div className="v3-ability-window__head">
              <span>{win.title}</span>
              <span className="v3-ability-window__kind">{win.kind}</span>
            </div>
            {sourceCard && (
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

            {win.candidates && win.candidates.length > 0 && (
              <div className="v3-ability-candidates">
                {win.candidates.map((cand) => {
                  const picked = selectedIds.includes(cand.id);
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      className={`v3-cand-chip ${picked ? 'is-picked' : ''}`}
                      onClick={() => toggleCandidate(win.id, cand.id, win.max ?? 1)}
                      aria-pressed={picked}
                    >
                      {cand.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="v3-ability-window__actions">
              {win.actions.map((act) => {
                const isChooseTarget = act.backendCommand?.type === 'choose_target';
                const minTargets = win.min ?? act.minTargets ?? 1;
                const canDecline = isChooseTarget && minTargets === 0;
                const disabled = isChooseTarget && selectedIds.length < minTargets;
                return (
                  <div key={act.actionId} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="v3-wb-btn is-primary"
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
                      {act.label}
                    </button>
                    {canDecline && act.backendCommand?.type === 'choose_target' && (
                      <button
                        type="button"
                        className="v3-wb-btn is-secondary"
                        onClick={() => {
                          if (act.backendCommand?.type !== 'choose_target') return;
                          onDispatchAction({
                            ...act,
                            label: '不发动',
                            backendCommand: {
                              ...act.backendCommand,
                              selectedIds: [],
                            },
                          });
                        }}
                      >
                        不发动
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Authoritative Legal Phase Abilities & Response Actions */}
      {abilityActions.length === 0 ? (
        <div className="v3-ability-empty">
          当前时点无服务端开放的主动阶段能力。
          <span>（纯被动能力由 Runtime 自动执行并在日志呈现，不显示手动按钮）</span>
        </div>
      ) : (
        <ul className="v3-ability-list">
          {abilityActions.map((action) => {
            const sourceCard = action.sourceCardInstanceId
              ? cardsById.get(action.sourceCardInstanceId)
              : undefined;
            const zoneLabel = action.sourceCardInstanceId
              ? cardZoneLabelById.get(action.sourceCardInstanceId) ?? sourceCard?.cardType ?? '来源卡'
              : '系统响应';
            const varCosts =
              action.backendCommand?.type === 'activate_ability'
                ? action.backendCommand.variableCosts ?? []
                : [];
            const isDecline = action.backendCommand?.type === 'decline_this_window';
            const isUnactivatedZone =
              zoneLabel.includes('手牌') || zoneLabel.includes('技能');

            return (
              <li key={action.actionId} className="v3-ability-card">
                <div className="v3-ability-card__top">
                  {sourceCard?.imageUrl && (
                    <button
                      type="button"
                      className="v3-ability-card__thumb"
                      onClick={() => onInspectCard(sourceCard)}
                      title={`检视来源卡：${sourceCard.name}`}
                    >
                      <FdImage src={sourceCard.imageUrl} alt={sourceCard.name} />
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
                      {sourceCard?.name ?? action.sourceCardName ?? action.label}
                    </strong>
                    <span className="v3-ability-card__label">
                      {action.abilityLabel ?? action.label}
                    </span>
                  </div>
                </div>

                {sourceCard?.rulesSummaryZh && !isDecline && (
                  <p className="v3-ability-card__rules">{sourceCard.rulesSummaryZh}</p>
                )}

                {varCosts.length > 0 && (
                  <div className="v3-ability-vars">
                    {varCosts.map((vc) => {
                      const val = varInputsByAction[action.actionId]?.[vc.name] ?? vc.min;
                      return (
                        <label key={vc.name} className="v3-ability-var-field">
                          <span>
                            支付变量 {vc.name}（{vc.min}～{vc.max}）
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
                                [action.actionId]: {
                                  ...(prev[action.actionId] ?? {}),
                                  [vc.name]: Number.isFinite(nextVal) ? nextVal : vc.min,
                                },
                              }));
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                )}

                <div className="v3-ability-card__foot">
                  <button
                    type="button"
                    className={`v3-wb-btn ${isDecline ? 'is-secondary' : 'is-primary'}`}
                    onClick={() => dispatchActivateWithVariables(action)}
                  >
                    {isDecline ? action.label : `✦ ${action.label}`}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

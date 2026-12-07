import { FdImage } from '../../../components/FdImage';
import { useEffect, useRef, useState } from 'react';
import type {
  ClientAvailableAction,
  InspectableCard,
} from '../../../state/playtest-fixture-loader';
import {
  findLegalResidualActions,
  normalizeResidualMeta,
  resolveResidualFourTuple,
} from './f05b-types';

/**
 * Brief single golden anchor feedback when a new residual card enters play.
 * Cleans up timer on unmount; no continuous animation.
 */
function useNewResidualIds(cards: readonly InspectableCard[]): ReadonlySet<string> {
  const prevIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const [anchored, setAnchored] = useState<ReadonlySet<string>>(new Set());
  const signature = cards.map((c) => c.instanceId).join('|');

  useEffect(() => {
    const nextIds = new Set(cards.map((c) => c.instanceId));
    const entered: string[] = [];
    if (initializedRef.current) {
      for (const id of nextIds) {
        if (!prevIdsRef.current.has(id)) entered.push(id);
      }
    }
    prevIdsRef.current = nextIds;
    initializedRef.current = true;

    if (entered.length === 0) return undefined;
    setAnchored(new Set(entered));
    const timer = window.setTimeout(() => setAnchored(new Set()), 440);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return anchored;
}

function useEscClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);
}

/**
 * U-03 Zone 1: Opponent player-bound residuals mounted under opponent seat capsule.
 * - Max 2 visible compact tags; overflow collapses to '+N' floating popover.
 * - Does not increase top seat bar height.
 * - Hover/click inspects full 4-tuple ownership.
 */
export function V3Zone1OpponentResiduals({
  cards,
  playerLabel,
  onInspect,
  maxVisible = 2,
}: {
  cards: readonly InspectableCard[];
  playerLabel: string;
  onInspect: (card: InspectableCard) => void;
  maxVisible?: number;
}) {
  const anchored = useNewResidualIds(cards);
  const [overflowOpen, setOverflowOpen] = useState(false);
  useEscClose(overflowOpen, () => setOverflowOpen(false));

  if (cards.length === 0) return null;

  const visible = cards.slice(0, maxVisible);
  const hiddenCount = Math.max(0, cards.length - visible.length);

  return (
    <div className="v3-f05b-zone1" aria-label={`${playerLabel} 残留牌（Zone 1）`}>
      {visible.map((rc) => {
        const meta = normalizeResidualMeta(rc.residual);
        const transferred = meta && meta.ownerPlayerId !== meta.controllerPlayerId;
        return (
          <button
            key={rc.instanceId}
            type="button"
            className={`v3-f05b-residual-tag ${anchored.has(rc.instanceId) ? 'is-residual-anchor' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onInspect(rc);
            }}
            title={`Zone 1 残留牌：${rc.name}${transferred ? '（控制权已转移）' : ''} · 点击检视四元归属`}
          >
            <span className="v3-f05b-residual-tag__sigil" aria-hidden="true">❖</span>
            <span className="v3-f05b-residual-tag__name">{rc.name}</span>
          </button>
        );
      })}
      {hiddenCount > 0 && (
        <div className="v3-f05b-overflow-anchor">
          <button
            type="button"
            className="v3-f05b-more-btn is-compact is-residual"
            aria-expanded={overflowOpen}
            aria-label={`展开 ${playerLabel} 其余 ${hiddenCount} 张残留牌`}
            onClick={(e) => {
              e.stopPropagation();
              setOverflowOpen((v) => !v);
            }}
          >
            +{hiddenCount}
          </button>
          {overflowOpen && (
            <div
              className="v3-f05b-popover is-down"
              role="dialog"
              aria-label={`${playerLabel} 全部残留牌`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="v3-f05b-popover__head">
                <span>{playerLabel} · 残留牌（{cards.length}）</span>
                <button type="button" className="v3-f05b-popover__close" onClick={() => setOverflowOpen(false)} aria-label="关闭">
                  ✕
                </button>
              </div>
              <div className="v3-f05b-popover__items">
                {cards.map((rc) => (
                  <button
                    key={rc.instanceId}
                    type="button"
                    className="v3-f05b-popover__card-btn"
                    onClick={() => {
                      setOverflowOpen(false);
                      onInspect(rc);
                    }}
                  >
                    <span>❖ {rc.name}</span>
                    <span className="v3-f05b-popover__hint">检视</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * U-03 Zone 2: Dedicated physical residual card slot in self bottom workbench.
 * - Strictly separated from hand, ordinary A/B staging tray, and U-02 token bar.
 * - Active ability button ONLY appears when Runtime's availableActions authorizes
 *   a matching cardInstanceId + abilityId.
 */
export function V3Zone2SelfResidualTray({
  cards,
  availableActions,
  onInspect,
  onExecuteAction,
}: {
  cards: readonly InspectableCard[];
  availableActions: readonly ClientAvailableAction[];
  onInspect: (card: InspectableCard) => void;
  onExecuteAction?: (action: ClientAvailableAction) => void;
}) {
  const anchored = useNewResidualIds(cards);
  const [overflowOpen, setOverflowOpen] = useState(false);
  useEscClose(overflowOpen, () => setOverflowOpen(false));

  if (cards.length === 0) return null;

  const maxVisible = 2;
  const visible = cards.slice(0, maxVisible);
  const hiddenCount = Math.max(0, cards.length - visible.length);

  return (
    <section className="v3-f05b-zone2" aria-label="Zone 2 本家残留牌槽">
      <div className="v3-f05b-zone2__head">
        <span className="v3-f05b-zone2__kicker">残留留场</span>
        <span className="v3-f05b-zone2__count">{cards.length}</span>
      </div>
      <div className="v3-f05b-zone2__slots">
        {visible.map((rc) => {
          const legalActions = findLegalResidualActions(rc.instanceId, availableActions);
          const meta = normalizeResidualMeta(rc.residual);
          const transferred = meta && meta.ownerPlayerId !== meta.controllerPlayerId;
          return (
            <div
              key={rc.instanceId}
              className={`v3-f05b-zone2-card ${anchored.has(rc.instanceId) ? 'is-residual-anchor' : ''}`}
              data-residual-card-id={rc.instanceId}
            >
              <button
                type="button"
                className="v3-f05b-zone2-card__body"
                onClick={() => onInspect(rc)}
                title={`点击检视本家残留牌：${rc.name}`}
              >
                <span className="v3-f05b-zone2-card__thumb">
                  {rc.imageUrl ? <FdImage src={rc.imageUrl} alt={rc.name} /> : <span>❖</span>}
                </span>
                <span className="v3-f05b-zone2-card__info">
                  <span className="v3-f05b-zone2-card__name">{rc.name}</span>
                  {transferred && <span className="v3-f05b-zone2-card__xfer">控制转移</span>}
                </span>
              </button>
              {legalActions.length > 0 && onExecuteAction && (
                <div className="v3-f05b-zone2-card__actions">
                  {legalActions.map((act) => (
                    <button
                      key={act.actionId}
                      type="button"
                      className="v3-f05b-residual-act-btn"
                      onClick={() => onExecuteAction(act)}
                    >
                      ✦ {act.abilityLabel ?? act.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {hiddenCount > 0 && (
          <div className="v3-f05b-overflow-anchor">
            <button
              type="button"
              className="v3-f05b-more-btn is-residual"
              aria-expanded={overflowOpen}
              aria-label={`展开其余 ${hiddenCount} 张本家残留牌`}
              onClick={() => setOverflowOpen((v) => !v)}
            >
              +{hiddenCount}
            </button>
            {overflowOpen && (
              <div className="v3-f05b-popover is-up" role="dialog" aria-label="全部本家残留牌">
                <div className="v3-f05b-popover__head">
                  <span>本家残留牌（{cards.length}）</span>
                  <button type="button" className="v3-f05b-popover__close" onClick={() => setOverflowOpen(false)} aria-label="关闭">
                    ✕
                  </button>
                </div>
                <div className="v3-f05b-popover__items">
                  {cards.map((rc) => {
                    const legalActions = findLegalResidualActions(rc.instanceId, availableActions);
                    return (
                      <div key={rc.instanceId} className="v3-f05b-popover__card-row">
                        <button
                          type="button"
                          className="v3-f05b-popover__card-btn"
                          onClick={() => {
                            setOverflowOpen(false);
                            onInspect(rc);
                          }}
                        >
                          <span>❖ {rc.name}</span>
                          <span className="v3-f05b-popover__hint">检视</span>
                        </button>
                        {legalActions.map((act) => (
                          <button
                            key={act.actionId}
                            type="button"
                            className="v3-f05b-residual-act-btn"
                            onClick={() => {
                              setOverflowOpen(false);
                              onExecuteAction?.(act);
                            }}
                          >
                            ✦ {act.abilityLabel ?? act.label}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * U-03 Zone 3: Location-bound residuals independent of event cards.
 * Matched strictly by stable locationId (supports arbitrary future battlefields).
 */
export function V3Zone3LocationResiduals({
  locationId,
  locationName,
  cards,
  availableActions,
  onInspect,
  onExecuteAction,
  maxVisible = 2,
}: {
  locationId: string;
  locationName: string;
  cards: readonly InspectableCard[];
  availableActions?: readonly ClientAvailableAction[];
  onInspect: (card: InspectableCard) => void;
  onExecuteAction?: (action: ClientAvailableAction) => void;
  maxVisible?: number;
}) {
  const anchored = useNewResidualIds(cards);
  const [overflowOpen, setOverflowOpen] = useState(false);
  useEscClose(overflowOpen, () => setOverflowOpen(false));

  if (cards.length === 0) return null;

  const visible = cards.slice(0, maxVisible);
  const hiddenCount = Math.max(0, cards.length - visible.length);

  return (
    <div
      className="v3-f05b-zone3"
      data-location-residual-zone={locationId}
      aria-label={`${locationName} 地点残留牌（Zone 3）`}
    >
      <span className="v3-f05b-zone3__kicker">留场</span>
      <div className="v3-f05b-zone3__list">
        {visible.map((rc) => {
          const legalActions = availableActions
            ? findLegalResidualActions(rc.instanceId, availableActions)
            : [];
          return (
            <span key={rc.instanceId} className="v3-f05b-zone3__item">
              <button
                type="button"
                className={`v3-f05b-residual-tag is-location ${anchored.has(rc.instanceId) ? 'is-residual-anchor' : ''}`}
                onClick={() => onInspect(rc)}
                title={`Zone 3 地点残留：${rc.name}（${locationName}） · 点击检视四元归属`}
              >
                <span className="v3-f05b-residual-tag__sigil" aria-hidden="true">❖</span>
                <span className="v3-f05b-residual-tag__name">{rc.name}</span>
              </button>
              {legalActions.length > 0 && onExecuteAction && (
                <button
                  type="button"
                  className="v3-f05b-residual-act-btn is-compact"
                  onClick={() => onExecuteAction(legalActions[0]!)}
                  title={legalActions[0]!.label}
                >
                  ✦
                </button>
              )}
            </span>
          );
        })}
        {hiddenCount > 0 && (
          <div className="v3-f05b-overflow-anchor">
            <button
              type="button"
              className="v3-f05b-more-btn is-compact is-residual"
              aria-expanded={overflowOpen}
              aria-label={`展开 ${locationName} 其余 ${hiddenCount} 张地点残留牌`}
              onClick={() => setOverflowOpen((v) => !v)}
            >
              +{hiddenCount}
            </button>
            {overflowOpen && (
              <div className="v3-f05b-popover is-up" role="dialog" aria-label={`${locationName} 全部地点残留牌`}>
                <div className="v3-f05b-popover__head">
                  <span>{locationName} · 地点残留（{cards.length}）</span>
                  <button type="button" className="v3-f05b-popover__close" onClick={() => setOverflowOpen(false)} aria-label="关闭">
                    ✕
                  </button>
                </div>
                <div className="v3-f05b-popover__items">
                  {cards.map((rc) => (
                    <button
                      key={rc.instanceId}
                      type="button"
                      className="v3-f05b-popover__card-btn"
                      onClick={() => {
                        setOverflowOpen(false);
                        onInspect(rc);
                      }}
                    >
                      <span>❖ {rc.name}</span>
                      <span className="v3-f05b-popover__hint">检视</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Dedicated global residual strip for `bindingTarget.kind === 'global'`.
 * Never stuffed into Zone 1 / Zone 2 / Zone 3.
 */
export function V3GlobalResidualStrip({
  cards,
  availableActions,
  onInspect,
  onExecuteAction,
}: {
  cards: readonly InspectableCard[];
  availableActions: readonly ClientAvailableAction[];
  onInspect: (card: InspectableCard) => void;
  onExecuteAction?: (action: ClientAvailableAction) => void;
}) {
  if (cards.length === 0) return null;
  return (
    <div className="v3-f05b-global-residuals" aria-label="全局残留牌区">
      <span className="v3-f05b-zone3__kicker">全局留场</span>
      {cards.map((rc) => {
        const legalActions = findLegalResidualActions(rc.instanceId, availableActions);
        return (
          <span key={rc.instanceId} className="v3-f05b-zone3__item">
            <button
              type="button"
              className="v3-f05b-residual-tag is-global"
              onClick={() => onInspect(rc)}
            >
              <span className="v3-f05b-residual-tag__sigil" aria-hidden="true">❖</span>
              <span>{rc.name}</span>
            </button>
            {legalActions.length > 0 && onExecuteAction && (
              <button
                type="button"
                className="v3-f05b-residual-act-btn is-compact"
                onClick={() => onExecuteAction(legalActions[0]!)}
              >
                ✦ {legalActions[0]!.abilityLabel ?? legalActions[0]!.label}
              </button>
            )}
          </span>
        );
      })}
    </div>
  );
}

/**
 * U-03 Section 3.4: Unified 4-tuple residual ownership inspector table.
 * Displays ownerPlayerId / controllerPlayerId / bindingTarget / currentLocationId
 * directly from authoritative projection (never guesses; shows '未提供' when absent).
 */
export function V3ResidualFourTuplePanel({
  residual,
  playerLabelById,
  locationLabelById,
}: {
  residual: unknown;
  playerLabelById: ReadonlyMap<string, string>;
  locationLabelById: ReadonlyMap<string, string>;
}) {
  const normalized = normalizeResidualMeta(residual);
  if (!normalized) return null;

  const tuple = resolveResidualFourTuple(normalized, playerLabelById, locationLabelById);

  return (
    <div className="v3-f05b-four-tuple" aria-label="残留牌四元归属">
      <div className="v3-f05b-four-tuple__head">
        <span>残留牌四元归属</span>
        {tuple.isControlTransferred && (
          <span className="v3-f05b-four-tuple__xfer-badge">控制权已转移</span>
        )}
      </div>
      <dl className="v3-f05b-four-tuple__grid">
        <div>
          <dt>拥有者</dt>
          <dd data-testid="residual-owner">{tuple.owner}</dd>
        </div>
        <div>
          <dt>控制者</dt>
          <dd data-testid="residual-controller">{tuple.controller}</dd>
        </div>
        <div>
          <dt>绑定对象</dt>
          <dd data-testid="residual-binding">{tuple.bindingTarget}</dd>
        </div>
        <div>
          <dt>实际所在地</dt>
          <dd data-testid="residual-location">{tuple.currentLocation}</dd>
        </div>
        <div>
          <dt>留场周期</dt>
          <dd data-testid="residual-cleanup">{tuple.cleanupPolicyLabel}</dd>
        </div>
      </dl>
    </div>
  );
}

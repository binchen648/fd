import { FdImage } from '../../../components/FdImage';
import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import { findLegalResidualActions, normalizeResidualMeta } from '../f05b/f05b-types';

/**
 * F05-D Column ③-Bottom-Right: Dynamic Collapsible Zone 2 Self Residual Panel.
 * - Empty (`cards.length === 0`): collapses to ~38px vertical pill (`留场 0`), returning space to Hand.
 * - Populated (`cards.length > 0`): expands to 136–150px with `本家留场 N`, vertical scroll for 3+ cards,
 *   direct click-to-inspect (full 4-tuple), and Runtime-authorized phase ability buttons.
 */
export function V3Zone2CollapsiblePanel({
  cards,
  availableActions,
  onInspect,
  onExecuteAction,
  registerTacticControl,
}: {
  cards: readonly InspectableCard[];
  availableActions: readonly ClientAvailableAction[];
  onInspect: (card: InspectableCard) => void;
  onExecuteAction?: (action: ClientAvailableAction) => void;
  registerTacticControl?: (action: ClientAvailableAction, button: HTMLButtonElement | null) => void;
}) {
  if (cards.length === 0) {
    return (
      <aside
        className="v3-f05d-zone2 is-collapsed"
        aria-label="本家留场区（空）"
        data-f05d-zone2="collapsed"
      >
        <span className="v3-f05d-zone2__collapsed-text">留场</span>
        <span className="v3-f05d-zone2__collapsed-num">0</span>
      </aside>
    );
  }

  return (
    <aside
      className="v3-f05d-zone2 is-expanded"
      aria-label={`本家留场区（${cards.length} 张）`}
      data-f05d-zone2="expanded"
    >
      <div className="v3-f05d-zone2__head">
        <span className="v3-f05d-zone2__title">本家留场</span>
        <span className="v3-f05d-zone2__count">{cards.length}</span>
      </div>
      <div className="v3-f05d-zone2__list">
        {cards.map((rc) => {
          const legalActions = findLegalResidualActions(rc.instanceId, availableActions);
          const meta = normalizeResidualMeta(rc.residual);
          const transferred = Boolean(meta && meta.ownerPlayerId !== meta.controllerPlayerId);
          return (
            <div
              key={rc.instanceId}
              className="v3-f05d-zone2-card"
              data-residual-card-id={rc.instanceId}
              data-residual-zone="zone2"
            >
              <button
                type="button"
                className="v3-f05d-zone2-card__main"
                onClick={() => onInspect(rc)}
                title={`点击检视本家留场牌四元归属：${rc.name}`}
              >
                <span className="v3-f05d-zone2-card__thumb">
                  {rc.imageUrl ? (
                    <FdImage src={rc.imageUrl} alt={rc.name} />
                  ) : (
                    <span aria-hidden="true">❖</span>
                  )}
                </span>
                <span className="v3-f05d-zone2-card__meta">
                  <span className="v3-f05d-zone2-card__name">{rc.name}</span>
                  <span className="v3-f05d-zone2-card__tags">
                    <span className="fd-vfx-residual-static-tag">留场</span>
                    {transferred && <span className="v3-f05d-zone2-card__xfer">转移</span>}
                  </span>
                </span>
              </button>
              {legalActions.length > 0 && onExecuteAction && (
                <div className="v3-f05d-zone2-card__actions">
                  {legalActions.map((act) => (
                    <button
                      key={act.actionId}
                      type="button"
                      className="v3-f05d-zone2-act-btn"
                    ref={node => registerTacticControl?.(act, node)}
                      onClick={() => onExecuteAction(act)}
                    >
                      {act.abilityLabel ?? act.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

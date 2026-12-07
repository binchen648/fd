import { FdImage } from '../../components/FdImage';
import {
  resolveProjectedCardVisibility,
  type V3ProjectedCard,
  type V3TimelineEntry,
} from './v3-contracts';
import { TarotCardBackSvg } from './V3SvgOrnaments';

interface V3RightActionTimelineProps {
  entries: V3TimelineEntry[];
  viewerId: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
}

/**
 * Right floating translucent Action & Effect Timeline.
 * Intentionally overlaps the right half of Recon (approved in A2) while keeping
 * Recon's left safe zone completely unobstructed.
 */
export function V3RightActionTimeline({
  entries,
  viewerId,
  collapsed,
  onToggleCollapse,
  onInspectCard,
}: V3RightActionTimelineProps) {
  if (collapsed) {
    return (
      <aside className="v3-right-log is-collapsed" aria-label="行动与效果日志（已收起）">
        <button
          type="button"
          className="v3-right-log__expand-btn"
          onClick={onToggleCollapse}
          aria-label="展开行动与效果日志"
        >
          ◂ 日志 ({entries.length})
        </button>
      </aside>
    );
  }

  return (
    <aside className="v3-right-log" aria-label="右侧公开行动与效果时间线">
      <div className="v3-right-log__header">
        <div className="v3-right-log__title-group">
          <span className="v3-right-log__en">ACTION &amp; EFFECT LOG</span>
          <span className="v3-right-log__zh">公开行动与效果时间线</span>
        </div>
        <button
          type="button"
          className="v3-right-log__toggle"
          onClick={onToggleCollapse}
          aria-label="收起行动日志"
          title="收起日志查看侦查全图"
        >
          ▸
        </button>
      </div>

      <ol className="v3-right-log__list">
        {entries.map((entry) => {
          const resolvedCard = entry.card
            ? resolveProjectedCardVisibility(entry.card, viewerId)
            : null;
          const isHiddenOpponent = resolvedCard?.visibilityKind === 'opponent_face_down';

          return (
            <li key={entry.stableEventId} className={`v3-log-item is-${entry.kind}`}>
              <FdImage
                src={entry.actorAvatarUrl}
                alt={entry.actorName}
                className="v3-log-item__avatar"
              />
              <div className="v3-log-item__body">
                <div className="v3-log-item__meta">
                  <span className="v3-log-item__actor">{entry.actorName}</span>
                  {entry.locationName && (
                    <span className="v3-log-item__loc">{entry.locationName}</span>
                  )}
                </div>
                <p className="v3-log-item__summary">{entry.summary}</p>
              </div>
              {entry.card && resolvedCard && (
                <button
                  type="button"
                  className={`v3-log-item__thumb ${isHiddenOpponent ? 'is-hidden' : ''}`}
                  onClick={() =>
                    onInspectCard(
                      entry.card!,
                      `${entry.actorName} · ${entry.locationName ?? entry.phaseLabel}`,
                    )
                  }
                  aria-label={
                    isHiddenOpponent
                      ? '检视对手暗置牌（无查看权限）'
                      : `检视卡牌 ${resolvedCard.displayName}`
                  }
                >
                  {isHiddenOpponent ? (
                    <TarotCardBackSvg compact />
                  ) : resolvedCard.displayImageUrl ? (
                    <FdImage src={resolvedCard.displayImageUrl} alt={resolvedCard.displayName} />
                  ) : (
                    <span>{resolvedCard.displayName.slice(0, 2)}</span>
                  )}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

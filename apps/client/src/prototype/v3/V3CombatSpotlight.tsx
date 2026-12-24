import { FdImage } from '../../components/FdImage';
import { createPortal } from 'react-dom';
import {
  resolveProjectedCardVisibility,
  type V3LocationView,
  type V3ProjectedCard,
  type V3SeatView,
} from './v3-contracts';
import { TarotCardBackSvg } from './V3SvgOrnaments';

interface V3CombatSpotlightProps {
  location: V3LocationView | null;
  seatsById: Map<string, V3SeatView>;
  publicCardsByPlayer: Record<string, V3ProjectedCard[]>;
  viewerId: string;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
  onClose: () => void;
}

/**
 * CombatSpotlight — Dynamic max-height multi-player combat focus layer (V3.1.1 FIX-04).
 * Uses flex header + scrollable body so it NEVER overlaps the bottom Master Workbench on 720p,
 * preserves totalPower & battleDefeated separation (FIX-01), and enforces strict face-down privacy (FIX-02).
 */
export function V3CombatSpotlight({
  location,
  seatsById,
  publicCardsByPlayer,
  viewerId,
  onInspectCard,
  onClose,
}: V3CombatSpotlightProps) {
  if (!location || typeof document === 'undefined') return null;

  const participants = location.residentIds
    .map((id) => seatsById.get(id))
    .filter((seat): seat is V3SeatView => Boolean(seat));

  const eventVpTotal = location.events.reduce((sum, ev) => sum + ev.vpReward, 0);

  return createPortal(
    <div
      className="v3-portal-layer v3-spotlight-overlay"
      role="dialog"
      aria-modal="false"
      aria-label={`${location.name} 战斗聚焦层`}
    >
      <div className="v3-spotlight-panel">
        <div className="v3-spotlight-header">
          <div className="v3-spotlight-header__left">
            <span className="v3-spotlight-kicker">COMBAT SPOTLIGHT · 战斗聚焦</span>
            <h3 className="v3-spotlight-title">
              {location.name} · {participants.length} 名参战者
            </h3>
            <span className="v3-spotlight-meta">
              事件池 +{eventVpTotal} 战果 · {participants.length > 1 ? `竞争战果 +${location.contestVp ?? 0} 战果` : '单人战场无竞争战果'}
            </span>
          </div>
          <button
            type="button"
            className="v3-spotlight-close"
            onClick={onClose}
            aria-label="收起战斗聚焦层"
          >
            收起回地图 ✕
          </button>
        </div>

        <div className="v3-spotlight-body">
          <div className="v3-spotlight-grid">
            {participants.map((seat) => {
              const cards = publicCardsByPlayer[seat.id] ?? [];
              const battle = seat.battleState;
              return (
                <article
                  key={seat.id}
                  className={[
                    'v3-spotlight-fighter',
                    seat.isSelf ? 'is-self' : '',
                    battle?.battleDefeated ? 'is-defeated' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div className="v3-spotlight-fighter__head">
                    <FdImage
                      src={seat.masterImageUrl}
                      alt={seat.masterName}
                      className="v3-spotlight-fighter__avatar"
                    />
                    <div className="v3-spotlight-fighter__id">
                      <div className="v3-spotlight-fighter__name-row">
                        <span className="v3-spotlight-fighter__name">
                          P{seat.seat} {seat.displayName}
                        </span>
                        {battle?.terrainBonus !== undefined && (
                          <span className="v3-spotlight-fighter__terrain">地利+{battle.terrainBonus}</span>
                        )}
                      </div>
                      <span className="v3-spotlight-fighter__servant">
                        {seat.servantRevealed || seat.isSelf
                          ? seat.servantName ?? '从者'
                          : '暗置从者（真名未公开）'}
                      </span>
                    </div>
                    <div className="v3-spotlight-fighter__power-col">
                      <span className="v3-spotlight-fighter__power">
                        合计威力 {battle?.totalPower ?? '?'}
                      </span>
                      {battle?.battleDefeated && (
                        <span className="v3-spotlight-fighter__defeat">
                          ✕ 败北·无胜者资格
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Unified card rendering obeying resolveProjectedCardVisibility */}
                  <div className="v3-spotlight-fighter__cards">
                    {cards.map((card) => {
                      const resolved = resolveProjectedCardVisibility(card, viewerId);
                      const isOpponentHidden = resolved.visibilityKind === 'opponent_face_down';
                      const isSelfHidden = resolved.visibilityKind === 'self_face_down';

                      return (
                        <button
                          key={card.instanceId}
                          type="button"
                          className={[
                            'v3-spotlight-card',
                            isOpponentHidden ? 'is-hidden' : '',
                            isSelfHidden ? 'is-self-hidden' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          onClick={() =>
                            onInspectCard(card, `${seat.displayName} · ${location.name} 攻击区`)
                          }
                          aria-label={
                            isOpponentHidden
                              ? `${seat.displayName} 的暗置牌（无查看权限）`
                              : `${seat.displayName} 的公开牌：${resolved.displayName}`
                          }
                        >
                          {isOpponentHidden ? (
                            <TarotCardBackSvg compact />
                          ) : resolved.displayImageUrl ? (
                            <FdImage src={resolved.displayImageUrl} alt={resolved.displayName} />
                          ) : null}
                          <div className="v3-spotlight-card__caption">
                            <span>{resolved.displayName}</span>
                            {!isOpponentHidden && resolved.displayPower !== undefined && (
                              <strong>威{resolved.displayPower}</strong>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

import { FdImage } from '../../components/FdImage';
import type {
  V3LocationView,
  V3ProjectedCard,
  V3SeatView,
} from './v3-contracts';
import { V3PublicCardDisplay } from './V3PublicCardDisplay';
import { TarotCardBackSvg } from './V3SvgOrnaments';

interface V3MoonCellSatelliteProps {
  location: V3LocationView;
  seatsById: Map<string, V3SeatView>;
  publicCardsByPlayer: Record<string, V3ProjectedCard[]>;
  viewerId: string;
  hasGroundEngagedBattle: boolean;
  isLegalTarget: boolean;
  isSelectedTarget: boolean;
  onSelectTargetLocation: (locationId: string) => void;
  onToggleExpandPlayer: (playerId: string) => void;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
}

/**
 * Independent 5th Satellite Domain (Moon Cell / 月之圣杯).
 * Restrained visual focus: steps down glow intensity when a ground battlefield is actively engaged
 * so Moon Cell and Shinto never compete for primary visual attention.
 */
export function V3MoonCellSatellite({
  location,
  seatsById,
  publicCardsByPlayer,
  viewerId,
  hasGroundEngagedBattle,
  isLegalTarget,
  isSelectedTarget,
  onSelectTargetLocation,
  onToggleExpandPlayer,
  onInspectCard,
}: V3MoonCellSatelliteProps) {
  const residents = location.residentIds
    .map((id) => seatsById.get(id))
    .filter((seat): seat is V3SeatView => Boolean(seat));

  return (
    <section
      className={[
        'v3-moon-satellite',
        hasGroundEngagedBattle && !isLegalTarget ? 'is-secondary-focus' : '',
        isLegalTarget ? 'is-legal-target' : '',
        isSelectedTarget ? 'is-selected-target' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-location-id={location.id}
      onClick={() => {
        if (isLegalTarget) onSelectTargetLocation(location.id);
      }}
      aria-label="特殊卫星战场：月之圣杯（MOON CELL）"
    >
      <div className="v3-moon-satellite__backdrop" aria-hidden="true">
        <div className="v3-moon-satellite__orb" />
        <div className="v3-moon-satellite__grid" />
      </div>

      <div className="v3-moon-satellite__header-pill">
        <span className="v3-moon-satellite__en">MOON CELL</span>
        <span className="v3-moon-satellite__zh">{location.name}</span>
        <span className="v3-moon-satellite__tag">
          {isSelectedTarget
            ? '✓ 已选部署目标'
            : isLegalTarget
              ? '✦ 点击选为部署目标'
              : '独立卫星 · 无常规连线'}
        </span>
      </div>

      <div className="v3-moon-satellite__body">
        <div className="v3-moon-satellite__event-col">
          {location.events.map((ev) => (
            <button
              key={ev.id}
              type="button"
              className="v3-moon-event-card"
              onClick={(event) => {
                event.stopPropagation();
                onInspectCard(ev.card, `${location.name} · 专属事件`);
              }}
              aria-label={`检视月之圣杯事件牌 ${ev.card.name}`}
            >
              {ev.card.imageUrl ? (
                <FdImage src={ev.card.imageUrl} alt={ev.card.name ?? '事件'} className="v3-moon-event-card__art" />
              ) : (
                <TarotCardBackSvg compact />
              )}
              <div className="v3-moon-event-card__scrim" />
              <span className="v3-moon-event-card__kicker">EVENT CARD</span>
              <span className="v3-moon-event-card__name">{ev.card.name}</span>
              <span className="v3-moon-event-card__vp">+{ev.vpReward} VP</span>
            </button>
          ))}
        </div>

        <div className="v3-moon-satellite__combatants">
          {residents.length === 0 ? (
            <span className="v3-moon-satellite__empty">异界领域展开中 · 暂无驻留者</span>
          ) : (
            residents.map((seat) => {
              const cards = publicCardsByPlayer[seat.id] ?? [];
              const battle = seat.battleState;
              return (
                <div key={seat.id} className="v3-moon-combatant" data-resident-id={seat.id}>
                  <button
                    type="button"
                    className="v3-medallion-core-btn"
                    onClick={(event) => {
                      event.stopPropagation();
                      onToggleExpandPlayer(seat.id);
                    }}
                    aria-label={`展开玩家 ${seat.displayName} 的全部公开卡牌`}
                  >
                    <div className="v3-medallion-ring is-moon">
                      <FdImage src={seat.masterImageUrl} alt={seat.masterName} className="v3-medallion-avatar" />
                    </div>
                    <div className="v3-medallion-readout">
                      <span className="v3-medallion-name">{seat.displayName}</span>
                      {battle && battle.totalPower !== null && (
                        <span className="v3-medallion-power is-moon">威 {battle.totalPower}</span>
                      )}
                    </div>
                  </button>
                  <V3PublicCardDisplay
                    cards={cards}
                    viewerId={viewerId}
                    ownerName={seat.displayName}
                    locationName={location.name}
                    compact
                    onInspectCard={onInspectCard}
                  />
                </div>
              );
            })
          )}
        </div>

        <div className="v3-moon-satellite__right">
          {location.contestVp !== undefined && (
            <span className="v3-moon-vp-chip">竞争 +{location.contestVp} VP</span>
          )}
          <div className="v3-moon-tarot-ornament">
            <TarotCardBackSvg compact />
          </div>
        </div>
      </div>
    </section>
  );
}

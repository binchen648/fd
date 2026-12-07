import { FdImage } from '../../components/FdImage';
import type {
  V3LocationView,
  V3ProjectedCard,
  V3SeatView,
} from './v3-contracts';
import { V3PublicCardDisplay } from './V3PublicCardDisplay';
import { TarotCardBackSvg } from './V3SvgOrnaments';

interface V3LocationPortraitCardProps {
  location: V3LocationView;
  seatsById: Map<string, V3SeatView>;
  publicCardsByPlayer: Record<string, V3ProjectedCard[]>;
  viewerId: string;
  isMoonActive: boolean;
  isLegalTarget: boolean;
  isSelectedTarget: boolean;
  isDimmedForTargetPick?: boolean;
  isCommitFlash?: boolean;
  expandedPlayerId: string | null;
  onSelectTargetLocation: (locationId: string) => void;
  onToggleExpandPlayer: (playerId: string) => void;
  onOpenCombatSpotlight: (locationId: string) => void;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
}

export function V3LocationPortraitCard({
  location,
  seatsById,
  publicCardsByPlayer,
  viewerId,
  isMoonActive,
  isLegalTarget,
  isSelectedTarget,
  isDimmedForTargetPick = false,
  isCommitFlash = false,
  expandedPlayerId,
  onSelectTargetLocation,
  onToggleExpandPlayer,
  onOpenCombatSpotlight,
  onInspectCard,
}: V3LocationPortraitCardProps) {
  const residents = location.residentIds
    .map((id) => seatsById.get(id))
    .filter((seat): seat is V3SeatView => Boolean(seat));
  const isRecon = location.id === 'recon';
  const isSevenCrowd = residents.length >= 6;
  const isMediumCrowd = residents.length >= 3 && residents.length <= 5;

  return (
    <section
      className={[
        'v3-loc-card',
        location.isEngagedBattle ? 'is-engaged' : '',
        location.isBattlefield ? 'is-battlefield' : 'is-non-battlefield',
        isRecon ? 'is-recon-safe' : '',
        isMoonActive ? 'is-moon-compressed' : '',
        isSevenCrowd ? 'is-seven-crowd' : '',
        isLegalTarget ? 'is-legal-target' : '',
        isSelectedTarget ? 'is-selected-target' : '',
        isDimmedForTargetPick ? 'is-target-dimmed' : '',
        isCommitFlash ? 'is-commit-flash' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-location-id={location.id}
      onClick={() => {
        if (isLegalTarget) onSelectTargetLocation(location.id);
      }}
      aria-label={`地点 ${location.name}，当前 ${residents.length} 名玩家驻留`}
    >
      <FdImage src={location.imageUrl} alt={location.name} className="v3-loc-card__bg" />
      <div className="v3-loc-card__vignette" />
      <div className="v3-loc-card__ornate-frame" aria-hidden="true" />

      {/* Legal Target Banner when a hand/skill card is selected */}
      {isLegalTarget && (
        <button
          type="button"
          className={`v3-target-banner ${isSelectedTarget ? 'is-selected' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            onSelectTargetLocation(location.id);
          }}
          aria-label={`合法目标地点：${location.name}`}
        >
          {isSelectedTarget ? `✓ 已选部署目标：${location.name}` : `✦ 点击选为部署目标`}
        </button>
      )}

      {/* Header */}
      <div className={`v3-loc-card__header ${isRecon ? 'is-recon-left' : ''}`}>
        <div className="v3-loc-card__title-block">
          <span className="v3-loc-card__en">{location.subtitleEn}</span>
          <h2 className="v3-loc-card__zh">{location.name}</h2>
        </div>

        <div className="v3-loc-card__meta">
          {location.isEngagedBattle && (
            <button
              type="button"
              className="v3-loc-badge is-engaged is-clickable"
              onClick={(event) => {
                event.stopPropagation();
                onOpenCombatSpotlight(location.id);
              }}
              aria-label={`展开 ${location.name} 战斗聚焦层`}
            >
              ⚔ 聚焦 {residents.length}人
            </button>
          )}
          {location.contestVp !== undefined && (
            <span className="v3-loc-badge is-vp">竞争 +{location.contestVp} VP</span>
          )}
          {location.reconVp !== undefined && (
            <span className="v3-loc-badge is-vp">侦查 +{location.reconVp} VP</span>
          )}
          {location.capacityMax !== null && (
            <span className="v3-loc-badge is-cap">
              容量 {residents.length}/{location.capacityMax}
            </span>
          )}
        </div>
      </div>

      {/* Workshop Mana Slots */}
      {location.workshopManaSlots && (
        <div className="v3-workshop-slots" aria-label="魔术工房魔力部署位">
          {location.workshopManaSlots.map((slot, idx) => (
            <span
              key={idx}
              className={`v3-workshop-slot ${slot.occupantId ? 'is-taken' : 'is-open'}`}
            >
              +{slot.bonus}魔
            </span>
          ))}
        </div>
      )}

      {/* Embedded Dual Event Banner Slot */}
      {location.events.length > 0 && (
        <div
          className={`v3-event-strip ${location.events.length >= 2 ? 'is-dual' : 'is-single'}`}
          aria-label={`${location.name} 驻场事件牌`}
        >
          {location.events.map((ev) => (
            <button
              key={ev.id}
              type="button"
              className="v3-event-banner"
              onClick={(event) => {
                event.stopPropagation();
                onInspectCard(ev.card, `${location.name} · 驻场事件牌`);
              }}
              aria-label={`检视事件牌 ${ev.faceDown ? '暗置事件' : ev.card.name}`}
            >
              <div className="v3-event-banner__thumb">
                {ev.faceDown ? (
                  <TarotCardBackSvg compact />
                ) : ev.card.imageUrl ? (
                  <FdImage src={ev.card.imageUrl} alt={ev.card.name ?? '事件'} />
                ) : null}
              </div>
              <div className="v3-event-banner__info">
                <span className="v3-event-banner__name">
                  {ev.faceDown ? '暗置事件' : ev.card.name}
                </span>
                <span className="v3-event-banner__vp">+{ev.vpReward} VP</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Residents Medallion Grid + Unified PublicCardDisplay */}
      <div
        className={[
          'v3-residents-stage',
          isRecon ? 'is-recon-left-stage' : '',
          isSevenCrowd ? 'is-seven-grid' : isMediumCrowd ? 'is-mid-grid' : 'is-spacious-grid',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {residents.length === 0 ? (
          <div className={`v3-loc-empty ${isRecon ? 'is-recon-empty' : ''}`}>
            {isRecon ? '0/1 空置' : '暂无御主驻留'}
          </div>
        ) : (
          residents.map((seat) => {
            const playerPublicCards = publicCardsByPlayer[seat.id] ?? [];
            const battle = seat.battleState;
            const showPower = battle && battle.totalPower !== null;
            const isExpanded = expandedPlayerId === seat.id;

            return (
              <div
                key={seat.id}
                className={[
                  'v3-medallion-unit',
                  seat.isSelf ? 'is-self' : '',
                  battle?.battleDefeated ? 'is-battle-defeated' : '',
                  isSevenCrowd ? 'is-compact' : '',
                  isExpanded ? 'is-expanded' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                data-resident-id={seat.id}
              >
                <button
                  type="button"
                  className="v3-medallion-core-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    onToggleExpandPlayer(seat.id);
                  }}
                  aria-expanded={isExpanded}
                  aria-label={`展开玩家 ${seat.displayName} 的全部公开卡牌`}
                  title={`点击展开 ${seat.displayName} 的全部公开/攻击区卡牌`}
                >
                  <div className="v3-medallion-ring">
                    <FdImage
                      src={seat.masterImageUrl}
                      alt={seat.masterName}
                      className="v3-medallion-avatar"
                    />
                    {seat.servantRevealed && seat.servantImageUrl && (
                      <FdImage
                        src={seat.servantImageUrl}
                        alt={seat.servantName ?? '从者'}
                        className="v3-medallion-servant-pip"
                      />
                    )}
                    {battle?.terrainBonus !== undefined && (
                      <span className="v3-terrain-crown">+{battle.terrainBonus}</span>
                    )}
                  </div>

                  <div className="v3-medallion-readout">
                    <span className="v3-medallion-name">{seat.displayName}</span>
                    {showPower && (
                      <span className="v3-medallion-power">威 {battle.totalPower}</span>
                    )}
                  </div>

                  {battle?.battleDefeated && (
                    <span className="v3-defeat-tag">✕ 败北·无胜格</span>
                  )}
                </button>

                {location.isBattlefield && playerPublicCards.length > 0 && (
                  <V3PublicCardDisplay
                    cards={playerPublicCards}
                    viewerId={viewerId}
                    ownerName={seat.displayName}
                    locationName={location.name}
                    compact={isSevenCrowd}
                    onInspectCard={onInspectCard}
                  />
                )}
              </div>
            );
          })
        )}
      </div>

      <div className={`v3-loc-card__footer ${isRecon ? 'is-recon-left' : ''}`}>
        <span className="v3-loc-card__footer-label">{location.name}</span>
      </div>
    </section>
  );
}

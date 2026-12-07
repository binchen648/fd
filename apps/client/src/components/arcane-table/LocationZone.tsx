import { FdImage } from '../FdImage';
import type {
  ArcaneCardState,
  ArcaneLocationViewModel,
} from '../../state/arcane-table-adapter';
import type {
  InspectableCard,
  PlaytestClientFixture,
} from '../../state/playtest-fixture-loader';
import { ArcaneCard } from './ArcaneCard';

export interface LocationZoneProps {
  locationModel: ArcaneLocationViewModel;
  playersById: ReadonlyMap<string, PlaytestClientFixture['players'][number]>;
  cardStates: ReadonlyMap<string, ArcaneCardState>;
  onSelectPlayer: (playerId: string) => void;
  onInspect: (card: InspectableCard) => void;
}

export function LocationZone({
  locationModel,
  playersById,
  cardStates,
  onSelectPlayer,
  onInspect,
}: LocationZoneProps) {
  const { location, overflowOccupants, events, isReachableAction } = locationModel;

  const renderOccupantToken = (playerId: string, className?: string) => {
    const player = playersById.get(playerId);
    return (
      <button
        type='button'
        key={playerId}
        className={className ? `at-occupant ${className}` : 'at-occupant'}
        title={
          player
            ? `席位 ${player.seat} · ${player.name} · ${player.servantName}`
            : playerId
        }
        aria-label={`查看玩家 ${player?.seat ?? playerId}`}
        onClick={() => onSelectPlayer(playerId)}
      >
        {player?.servantImageUrl ? (
          <FdImage src={player.servantImageUrl} alt='' />
        ) : (
          <span>{player?.seat ?? playerId}</span>
        )}
      </button>
    );
  };

  const renderSlotBoard = (
    label: string,
    slots: number[] | undefined,
    occupants: Array<string | null>,
    modifierClass: string,
  ) =>
    slots?.length ? (
      <div
        className={`location-node__slot-board ${modifierClass}`}
        aria-label={label}
      >
        <b>{label}</b>
        {slots.map((slot, index) => {
          const occupantId = occupants[index];
          return (
            <span
              key={`${label}-${slot}-${index}`}
              className={occupantId ? 'is-occupied' : undefined}
            >
              <small>+{slot}</small>
              {occupantId ? (
                renderOccupantToken(occupantId, 'location-node__slot-player')
              ) : (
                <em>空</em>
              )}
            </span>
          );
        })}
      </div>
    ) : null;

  return (
    <article
      aria-label={location.name}
      className={`location-node location-zone location-node--${location.id}${
        isReachableAction ? ' is-reachable' : ''
      }`}
    >
      {location.imageUrl ? (
        <FdImage className='location-node__image' src={location.imageUrl} alt='' />
      ) : null}
      <span className='location-node__shade' aria-hidden='true' />
      <span className='location-zone__rune-frame' aria-hidden='true' />

      <div className='location-node__header'>
        <div className='location-node__copy'>
          <span className='location-node__area'>{location.mapArea}</span>
          <h2>{location.name}</h2>
          <p>{location.subtitle}</p>
        </div>
        <div className='location-node__meta'>
          {isReachableAction ? (
            <span className='location-node__reach-badge'>可部署/移动</span>
          ) : null}
          {location.capacityLabel ? (
            <span className='location-node__rule'>容量 {location.capacityLabel}</span>
          ) : null}
          {location.contestVp !== undefined ? (
            <span className='location-node__vp'>F 竞争战果 {location.contestVp}</span>
          ) : null}
          {location.reconVp !== undefined ? (
            <span className='location-node__vp'>G 侦察 +{location.reconVp} VP</span>
          ) : null}
          {location.moveCostToNext !== undefined ? (
            <span className='location-node__route'>
              E 移动成本 {location.moveCostToNext}
            </span>
          ) : null}
        </div>
      </div>

      <div className='location-node__body'>
        {renderSlotBoard(
          'C 工房位',
          location.workshopManaSlots,
          location.occupants,
          'location-node__slot-board--workshop',
        )}
        {renderSlotBoard(
          'D 地利位',
          location.terrainSlots,
          location.terrainOccupants ?? location.occupants,
          'location-node__slot-board--terrain',
        )}
        {events.length ? (
          <div
            className='location-node__events'
            aria-label={`${location.name}事件牌`}
          >
            {events.map((event, index) => (
              <article
                key={event.id}
                className={`location-node__event${
                  index > 0 ? ' location-node__event--sideways' : ''
                }`}
              >
                <span>{event.label}</span>
                <ArcaneCard
                  card={event.card}
                  state={cardStates.get(event.card.instanceId)}
                  onInspect={onInspect}
                  size='micro'
                  compact
                />
              </article>
            ))}
          </div>
        ) : null}
      </div>

      <div
        className='location-node__occupants'
        aria-label={`${location.name}部署玩家`}
      >
        {overflowOccupants.map((id) => renderOccupantToken(id))}
      </div>
    </article>
  );
}

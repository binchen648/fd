import type { ArcaneSeatViewModel } from '../../state/arcane-table-adapter';

export interface PlayerSeatCardProps {
  seatModel: ArcaneSeatViewModel;
  arcIndex: number;
  totalSeats: number;
  onSelectPlayer: (playerId: string) => void;
}

export function PlayerSeatCard({
  seatModel,
  arcIndex,
  totalSeats,
  onSelectPlayer,
}: PlayerSeatCardProps) {
  const { player, isPriority, totalPower } = seatModel;
  const center = (totalSeats - 1) / 2;
  const distanceFromCenter = Math.abs(arcIndex - center);
  const arcLevel = Math.min(3, Math.round(distanceFromCenter));

  const classNames = [
    'seat-card',
    'seat-medallion',
    `seat-medallion--arc-${arcLevel}`,
    isPriority ? 'is-priority' : '',
    player.isSelf ? 'is-self' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type='button'
      aria-label={`查看玩家 ${player.seat}：${player.name}`}
      onClick={() => onSelectPlayer(player.id)}
      className={classNames}
    >
      <span className='seat-medallion__crest'>
        <span className='seat-card__portrait'>
          {player.servantImageUrl ? (
            <img src={player.servantImageUrl} alt='' />
          ) : (
            <span className='seat-card__sigil' aria-hidden='true'>✦</span>
          )}
        </span>
        <span className='seat-card__number'>{player.seat}</span>
        {player.isSelf ? <em className='seat-card__self-tag'>SELF</em> : null}
      </span>

      <span className='seat-medallion__plaque'>
        <span className='seat-card__names'>
          <strong>{player.name}</strong>
          <small>
            {player.masterName} / {player.servantName}
          </small>
        </span>
        <span className='seat-card__stats'>
          <b>{player.vp} VP</b>
          {player.effectDefeated ? <small>效果败北</small> : null}
          <small>
            ◇{player.mana} · 令{player.commandSpells}
          </small>
          {totalPower.kind === 'known' ? (
            <em className='seat-card__power'>威 {totalPower.value}</em>
          ) : null}
          {player.effectDefeated ? (
            <em className='seat-card__defeat'>效果败北</em>
          ) : null}
          <span className='seat-card__location'>{player.location}</span>
        </span>
      </span>
    </button>
  );
}

import type { ArcaneSeatViewModel } from '../../state/arcane-table-adapter';
import { PlayerSeatCard } from './PlayerSeatCard';

export interface SeatRingProps {
  seats: ArcaneSeatViewModel[];
  onSelectPlayer: (playerId: string) => void;
}

export function SeatRing({ seats, onSelectPlayer }: SeatRingProps) {
  return (
    <section className='seat-rail seat-ring' aria-label='七人席位'>
      <svg
        className='seat-ring__horizon'
        viewBox='0 0 1200 72'
        preserveAspectRatio='none'
        aria-hidden='true'
      >
        <path
          d='M 30 62 Q 600 -10 1170 62'
          fill='none'
          stroke='rgba(212, 175, 55, 0.32)'
          strokeWidth='1.5'
        />
        <path
          d='M 80 66 Q 600 4 1120 66'
          fill='none'
          stroke='rgba(147, 51, 234, 0.28)'
          strokeWidth='1'
          strokeDasharray='6 6'
        />
      </svg>

      <div className='seat-ring__grid'>
        {seats.map((seatModel, index) => (
          <PlayerSeatCard
            key={seatModel.player.id}
            seatModel={seatModel}
            arcIndex={index}
            totalSeats={seats.length}
            onSelectPlayer={onSelectPlayer}
          />
        ))}
      </div>
    </section>
  );
}

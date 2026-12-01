import type { CSSProperties } from 'react';

import type { ArcaneCardState } from '../../state/arcane-table-adapter';
import type { InspectableCard } from '../../state/playtest-fixture-loader';
import { ArcaneCard } from './ArcaneCard';

export interface PlayerHandTrayProps {
  cards: InspectableCard[];
  cardStates?: ReadonlyMap<string, ArcaneCardState>;
  onRequestFocus: () => void;
  onInspect: (card: InspectableCard) => void;
}

export function PlayerHandTray({
  cards,
  cardStates,
  onRequestFocus,
  onInspect,
}: PlayerHandTrayProps) {
  const midpoint = (cards.length - 1) / 2;

  return (
    <section
      className='workbench__zone--hand hand-tray-spotlight'
      onMouseEnter={onRequestFocus}
      onFocus={onRequestFocus}
    >
      <h3>手牌 · {cards.length} 张</h3>
      <div className='card-row card-row--fan at-scroll'>
        {cards.map((card, index) => {
          const offset = index - midpoint;
          const fanStyle = {
            '--fan-angle': `${offset * 2.6}deg`,
            '--fan-rise': `${Math.abs(offset) * 3}px`,
          } as CSSProperties;

          return (
            <div key={card.instanceId} className='hand-fan-slot' style={fanStyle}>
              <ArcaneCard
                card={card}
                state={cardStates?.get(card.instanceId)}
                onInspect={onInspect}
                compact
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

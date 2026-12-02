import type { ArcaneCardState } from '../state/arcane-table-adapter';
import type { InspectableCard } from '../state/playtest-fixture-loader';
import { ArcaneCard } from './arcane-table/ArcaneCard';

export interface CardSurfaceProps {
  card: InspectableCard;
  onInspect: (card: InspectableCard) => void;
  compact?: boolean;
  state?: Partial<ArcaneCardState>;
}

export function CardSurface({
  card,
  onInspect,
  compact = false,
  state,
}: CardSurfaceProps) {
  return (
    <ArcaneCard
      card={card}
      onInspect={onInspect}
      compact={compact}
      state={state}
    />
  );
}

import type { ArcaneCardState } from '../state/arcane-table-adapter';
import type { InspectableCard, PlaytestClientFixture } from '../state/playtest-fixture-loader';
import { ArcaneWorkbench } from './arcane-table/ArcaneWorkbench';

export interface PlayerWorkbenchProps {
  self: PlaytestClientFixture['self'];
  cards: InspectableCard[];
  cardStates?: ReadonlyMap<string, ArcaneCardState>;
  collapsed: boolean;
  focused?: boolean;
  onRequestFocus?: () => void;
  onToggle: () => void;
  onInspect: (card: InspectableCard) => void;
}

export function PlayerWorkbench({
  self,
  cards,
  cardStates,
  collapsed,
  focused = false,
  onRequestFocus = () => undefined,
  onToggle,
  onInspect,
}: PlayerWorkbenchProps) {
  return (
    <ArcaneWorkbench
      self={self}
      cards={cards}
      cardStates={cardStates}
      collapsed={collapsed}
      focused={focused}
      onRequestFocus={onRequestFocus}
      onToggle={onToggle}
      onInspect={onInspect}
    />
  );
}

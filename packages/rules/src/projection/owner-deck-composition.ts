import type { GameState } from '../schema/game';

const includedZones = new Set(['deck', 'hand', 'discard', 'field', 'attack_area', 'looked_cards']);
const deckTypes = new Set(['basic_attack', 'servant_deck_card', 'master_deck_card']);
const namedBasics = new Set(['basic.preparation', 'basic.surveil', 'basic.luck', 'card.luck']);
const attributes = {
  '力量': 'strength', strength: 'strength',
  '迅捷': 'agility', '敏捷': 'agility', agility: 'agility',
  '魔术': 'magecraft', magic: 'magecraft', magecraft: 'magecraft',
  '特殊': 'special', special: 'special',
} as const;
type DeckAttribute = (typeof attributes)[keyof typeof attributes];
type DeckEntry = { entryType: 'basic' | 'named'; attribute: DeckAttribute; label?: string; printedValue?: number; copies: number };
export interface OwnerDeckComposition {
  playerId: string;
  currentSize: number;
  attributeCounts: Record<DeckAttribute, number>;
  entries: DeckEntry[];
}

/** A seat's unordered physical deck inventory, never the order of its draw pile. */
export function projectOwnerDeckComposition(state: GameState, viewerId: string): OwnerDeckComposition | undefined {
  const pack = state.abilityRuntime?.pack;
  if (!pack || !state.players.some(p => p.id === viewerId)) return undefined;
  const attributeCounts = { strength: 0, agility: 0, magecraft: 0, special: 0 };
  const groups = new Map<string, DeckEntry>();
  let currentSize = 0;
  for (const card of state.cards) {
    if (card.ownerPlayerId !== viewerId || !includedZones.has(card.zone)) continue;
    const def = pack.cards[card.definitionId];
    if (!def || !deckTypes.has(def.cardType)) continue;
    // Use printed faces, not temporary battlefield power or hidden opponent choices.
    const raw = Array.isArray(def.cardFace.attributes) ? def.cardFace.attributes[0] : undefined;
    const attribute = typeof raw === 'string' && Object.prototype.hasOwnProperty.call(attributes, raw)
      ? attributes[raw as keyof typeof attributes] : 'special';
    const named = def.cardType !== 'basic_attack' || namedBasics.has(def.id);
    const power = def.cardFace.basePower;
    const entry: DeckEntry = named
      ? { entryType: 'named', attribute, label: def.name, copies: 1 }
      : { entryType: 'basic', attribute, ...(typeof power === 'number' ? { printedValue: power } : {}), copies: 1 };
    const key = named ? 'name:' + def.id : 'basic:' + attribute + ':' + (entry.printedValue ?? '');
    const previous = groups.get(key);
    if (previous) previous.copies++;
    else groups.set(key, entry);
    attributeCounts[attribute]++;
    currentSize++;
  }
  const entries = [...groups].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([, entry]) => entry);
  return { playerId: viewerId, currentSize, attributeCounts, entries };
}

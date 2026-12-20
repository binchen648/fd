import type { GameState } from '../schema/game';
import { ALIEN_CLIMAX_IDS } from '../ability/olga-olive-branch';

export const LOSTBELT_EVENT_IDS = [
  'event.alien_god.interstellar_mountain_range',
  'event.alien_god.unified_human_wisdom',
  'event.alien_god.creation_destruction_cycle',
  'event.alien_god.eternal_ice_flame',
  'event.alien_god.divine_ocean',
  'event.alien_god.permafrost_empire',
  'event.alien_god.fairy_round_table',
  'event.alien_god.proper_human_history',
] as const;
const knownIds = new Set<string>(LOSTBELT_EVENT_IDS);

interface PhysicalLostbeltEvent { eventCardId: string; ruleInstanceId: string }

export interface LostbeltEventPile {
  version: 1;
  remaining: string[];
  drawn: string[];
  /** Publicly removed from a battlefield, never placed into an ordinary event pool. */
  removed?: PhysicalLostbeltEvent[];
  discarded?: PhysicalLostbeltEvent[];
}

export function createLostbeltEventPile(): LostbeltEventPile {
  const remaining: string[] = [...LOSTBELT_EVENT_IDS];
  for (let index = remaining.length - 1; index > 0; index--) {
    const target = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! % (index + 1);
    [remaining[index], remaining[target]] = [remaining[target]!, remaining[index]!];
  }
  return { version: 1, remaining, drawn: [] };
}

export function validLostbeltEventPile(value: unknown): value is LostbeltEventPile {
  if (!value || typeof value !== 'object') return false;
  const pile = value as Record<string, unknown>;
  if (Object.keys(pile).some(key=>!['version','remaining','drawn','removed','discarded'].includes(key)) || pile.version !== 1 ||
      !Array.isArray(pile.remaining) || !Array.isArray(pile.drawn) ||
      pile.remaining.length + pile.drawn.length !== knownIds.size) return false;
  const partition = [...pile.remaining, ...pile.drawn];
  const ids = new Set<string>(), instances = new Set<string>();
  for (const zone of [pile.removed, pile.discarded]) {
    if (zone === undefined) continue;
    if (!Array.isArray(zone) || zone.length > pile.drawn.length) return false;
    for (const entry of zone) {
      if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 2 ||
          typeof entry.eventCardId !== 'string' || !pile.drawn.includes(entry.eventCardId) ||
          typeof entry.ruleInstanceId !== 'string' || !entry.ruleInstanceId ||
          ids.has(entry.eventCardId) || instances.has(entry.ruleInstanceId)) return false;
      ids.add(entry.eventCardId);
      instances.add(entry.ruleInstanceId);
    }
  }
  return partition.every(id => typeof id === 'string' && knownIds.has(id)) &&
    new Set(partition).size === knownIds.size;
}

export function drawLostbeltEvent(state: Pick<GameState, 'lostbeltEventPile'>): string | undefined {
  const pile = state.lostbeltEventPile;
  const id = pile?.remaining.shift();
  if (id) pile?.drawn.push(id);
  return id;
}

export function isLostbeltEventId(id: string): boolean {
  return knownIds.has(id);
}

/** Validate the whole batch before transferring physical cards to their dedicated terminal zone. */
export function recordLostbeltDeparture(
  state: GameState, sources: readonly {eventCardId: string; ruleInstanceId?: string}[], zone: 'removed' | 'discarded',
): void {
  const cards = sources.filter(card => isLostbeltEventId(card.eventCardId));
  if (!cards.length) return;
  const pile = state.lostbeltEventPile;
  const records = [...(pile?.removed ?? []), ...(pile?.discarded ?? [])];
  const ids = new Set(records.map(c => c.eventCardId)), entities = new Set(records.map(c => c.ruleInstanceId));
  const entries: PhysicalLostbeltEvent[] = [];
  for (const card of cards) {
    if (!pile?.drawn.includes(card.eventCardId) || !card.ruleInstanceId ||
        ids.has(card.eventCardId) || entities.has(card.ruleInstanceId)) throw new Error('Absent or previously retired Lostbelt event');
    ids.add(card.eventCardId);
    entities.add(card.ruleInstanceId);
    entries.push({eventCardId: card.eventCardId, ruleInstanceId: card.ruleInstanceId});
  }
  (pile![zone] ??= []).push(...entries);
}

export function discardBattlefieldEvents(state: GameState, cards: GameState['eventPlacements']): void {
  recordLostbeltDeparture(state, cards, 'discarded');
  state.eventDiscardPile = [...(state.eventDiscardPile ?? []), ...cards.filter(c => !isLostbeltEventId(c.eventCardId))];
}

export function lostbeltOpeningEventSlots(situationId: string) {
  if (situationId !== ALIEN_CLIMAX_IDS[1] && situationId !== ALIEN_CLIMAX_IDS[2]) return;
  const base = { locationId: 'miyama_town', visibility: 'public', dedicatedLostbelt: true } as const;
  const extra = { ...base, extraSituationId: situationId };
  return situationId === ALIEN_CLIMAX_IDS[1] ? [base, extra] : [base, extra, extra];
}

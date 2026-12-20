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

export interface LostbeltEventPile {
  version: 1;
  remaining: string[];
  drawn: string[];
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
  if (Object.keys(pile).length !== 3 || pile.version !== 1 ||
      !Array.isArray(pile.remaining) || !Array.isArray(pile.drawn) ||
      pile.remaining.length + pile.drawn.length !== knownIds.size) return false;
  const partition = [...pile.remaining, ...pile.drawn];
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

export function lostbeltOpeningEventSlots(situationId: string) {
  if (situationId !== ALIEN_CLIMAX_IDS[1] && situationId !== ALIEN_CLIMAX_IDS[2]) return;
  const base = { locationId: 'miyama_town', visibility: 'public', dedicatedLostbelt: true } as const;
  const extra = { ...base, extraSituationId: situationId };
  return situationId === ALIEN_CLIMAX_IDS[1] ? [base, extra] : [base, extra, extra];
}

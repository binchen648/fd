import { getLocationById } from '../core/map-engine';
import type { GameState, PlayerState } from '../schema/game';
import { activeMoonMerge } from './moon-merge';

const MOON_CANCER_CLASS_PATTERN = /moon\s*cancer/i;

/** Returns true when the player controls a Moon Cancer class servant. */
export function isMoonCancerPlayer(state: GameState, player: PlayerState | undefined): boolean {
  if (!player?.servantCardId) return false;
  if (player.servantCardId === 'servant.bb' || player.servantCardId === 'servant.bikuni') return true;
  const char = state.abilityRuntime?.pack.characters?.[player.servantCardId] as { class?: string } | undefined;
  return Boolean(char?.class && MOON_CANCER_CLASS_PATTERN.test(char.class));
}

export function moonHolyGrailEnabled(state: GameState): boolean {
  return getLocationById(state.map, state.locationConfig, 'moon_holy_grail') !== undefined;
}

/** At battle settlement, an independent Moon battlefield opens only with an
 * active Moon Cancer physically present. C.C.C. explicitly merges it. Event
 * restrictions remain independent of this combat-only predicate. */
export function moonHolyGrailBattlefieldActive(state: GameState): boolean {
  if (!moonHolyGrailEnabled(state)) return false;
  if (activeMoonMerge(state)) return true;
  return state.players.some(player =>
    player.status === 'active' &&
    isMoonCancerPlayer(state, player) &&
    player.locationId === 'moon_holy_grail',
  );
}

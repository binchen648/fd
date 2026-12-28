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

/** Moon Holy Grail counts as an active battlefield (and its events take effect)
 * only when a Moon Cancer class player is present / entered it this round,
 * or when merged with a battlefield via C.C.C. */
export function moonHolyGrailBattlefieldActive(state: GameState): boolean {
  if (!moonHolyGrailEnabled(state)) return false;
  if (activeMoonMerge(state)) return true;
  const entered = state.abilityRuntime?.deploymentHistoryThisRound?.byPlayer;
  return state.players.some(player =>
    player.status === 'active' &&
    isMoonCancerPlayer(state, player) &&
    (player.locationId === 'moon_holy_grail' || Boolean(entered?.[player.id]?.includes('moon_holy_grail'))),
  );
}

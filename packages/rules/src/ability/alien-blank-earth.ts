import type { EventPlacementState, GameState } from '../schema/game';
import { ALIEN_CLIMAX_IDS, ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';

export function blankEarthIsCurrent(state: GameState): boolean {
  return state.round.roundNumber === 9 && state.currentSituationCardId === ALIEN_CLIMAX_IDS[0] &&
    !!registeredAlienGod(state);
}

/** Only event abilities consult this gate. Printed scoring and ordinary locality do not. */
export function eventAffectsPlayer(state: GameState, placement: EventPlacementState, playerId: string): boolean {
  if (!blankEarthIsCurrent(state)) return true;
  return state.players.some(player => player.id === playerId && player.status === 'active' &&
    player.masterCardId === ALIEN_GOD_MASTER);
}
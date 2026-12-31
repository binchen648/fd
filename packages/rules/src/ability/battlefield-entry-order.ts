import type { GameState } from '../schema/game';
import type { AbilityEvent } from './types';
import { isCurrentNativeRoundAttemptEvent } from './round-attempt-event';
import { getEnabledLocations } from '../core/map-engine';

function activeBattlefield(s: GameState, playerId: string) {
  const p = s.players.find(v => v.id === playerId && v.status === 'active');
  return p && getEnabledLocations(s.map, s.locationConfig).find(l => l.id === p.locationId && l.tags.includes('battlefield'))?.id;
}

/** Called with the authoritative movement/deployment event after the player changes position. */
export function opponentEnteredControllerBattlefield(s: GameState, controllerId: string, e: AbilityEvent): boolean {
  if (!e.playerId || e.playerId === controllerId || !e.locationId) return false;
  const isEntry = e.type === 'after_controller_enters_location' ? e.locationChanged === true :
    e.type === 'after_player_deployed_to_location' && e.locationChanged === true && (
      isCurrentNativeRoundAttemptEvent(s,e.id,'deploy-location',e.playerId) ||
      e.id.startsWith('vlad-deploy-location:' + s.round.roundNumber + ':') && e.id.length > ('vlad-deploy-location:' + s.round.roundNumber + ':').length);
  return isEntry && activeBattlefield(s, controllerId) === e.locationId && activeBattlefield(s, e.playerId) === e.locationId;
}

/** Pass orderedRoundPlayers(s); it includes round-start rotation and Nero's live order modifier. */
export function laterOpponentsAtControllerBattlefield(s: GameState, controllerId: string, order: ReadonlyArray<{id:string}>): string[] {
  const here = activeBattlefield(s, controllerId), index = order.findIndex(p => p.id === controllerId);
  return here && index >= 0 ? order.slice(index + 1).filter(p => activeBattlefield(s, p.id) === here).map(p => p.id) : [];
}

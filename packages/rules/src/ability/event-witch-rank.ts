import type { EventPlacementState, GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { activeBottomVpRank, activeExactEvents, isActiveExactEvent } from './event-reward-routing';
import { eventAffectsPlayer } from './alien-blank-earth';
import { presentInExactField } from './alice-play-and-loss';
import { groupedBattlefieldMembers } from './moon-merge';

export const WITCH_RANK_EVENT = 'event.witch_on_the_holy_night.witch_on_the_holy_night';
export const WITCH_RANK_POWER = WITCH_RANK_EVENT + '.bottom_rank_total_power';
export function witchRankAmount(state: GameState, playerId: string): number {
  const rank = activeBottomVpRank(state, playerId);
  return rank === undefined ? 0 : Math.max(0, 4 - rank);
}
export function witchRankPower(state: GameState, placement: EventPlacementState, playerId: string): number {
  return isActiveExactEvent(state, placement, WITCH_RANK_EVENT) && eventAffectsPlayer(state,placement,playerId) ? witchRankAmount(state, playerId) : 0;
}
export function witchRankTerrain(state: GameState, field: LocationId, playerId: string): number {
  const player = state.players.find(p => p.id === playerId && p.status === 'active');
  if (!player || !groupedBattlefieldMembers(state,field).some(site=>
    presentInExactField(state,player.id,player.locationId,site))) return 0;
  return activeExactEvents(state, field, WITCH_RANK_EVENT, playerId).length * witchRankAmount(state, playerId);
}
export function witchRankBattleManaGrants(state: GameState, field: LocationId, participantIds: readonly string[]) {
  if (new Set(participantIds).size < 1) return [];
  return activeExactEvents(state, field, WITCH_RANK_EVENT).flatMap(source =>
    state.players.flatMap(p => {
      if (p.status !== 'active' || !participantIds.includes(p.id) || !eventAffectsPlayer(state,source,p.id)) return [];
      const amount = witchRankAmount(state, p.id);
      return amount ? [{
        receipt: 'witch-rank-mana:' + state.round.roundNumber + ':' + source.ruleInstanceId + ':' + p.id,
        playerId: p.id, amount, sourceId: source.ruleInstanceId!,
      }] : [];
    }),
  );
}

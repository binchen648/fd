import { groupedAt } from './moon-merge';
import { moonEventEffectLocation } from './moon-event-locality';
import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import type { GameState } from '../schema/game';

export const FAIRY_ROUND_TABLE = {
  id: 'event.alien_god.fairy_round_table',
  name: '妖精圆桌领域',
  printedReward: 3,
} as const;

export function fairyRoundTableTotalPower(state: GameState, playerId: string): number {
  const target = state.players.find(player => player.id === playerId && player.status === 'active');
  return target?.masterCardId === ALIEN_GOD_MASTER && registeredAlienGod(state) ? 3 : 0;
}

/** After a battle (including solo presence per §12.4.5), even the losing eligible participant receives the printed award. */
export function fairyRoundTableBattleRecipients(state: GameState, battle: GameState['battleResults'][number]) {
  const participants=[...new Set(battle.participantBreakdowns.map(row=>row.playerId))];
  if (participants.length<1) return [];
  return state.eventPlacements.flatMap(placement=>{
    if (placement.eventCardId!==FAIRY_ROUND_TABLE.id || placement.visibility.scope!=='public' ||
        !placement.ruleInstanceId || !groupedAt(state,moonEventEffectLocation(state,placement.locationId),battle.battlefieldId)) return [];
    const placementId=placement.ruleInstanceId;
    return participants.filter(id=>fairyRoundTableTotalPower(state,id)>0).map(playerId=>({playerId,placementId}));
  });
}

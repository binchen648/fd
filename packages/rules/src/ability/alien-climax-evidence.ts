import type { GameState } from '../schema/game';
import { ALIEN_CLIMAX_IDS, ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';

export interface FantasyTreeWinnerEvidence { winnerPlayerId:string; resultId:string }

/** Consumes settled post-scoring evidence only, not battle previews, VP totals or solo presence. */
export function fantasyTreeWinnerEvidence(state:GameState, cleanedSituationId?:string):FantasyTreeWinnerEvidence|undefined {
  if(state.round.roundNumber!==11||state.round.activePhase!=='round_end'||(state.currentSituationCardId ?? cleanedSituationId)!==ALIEN_CLIMAX_IDS[2]||
    !registeredAlienGod(state))return;
  const alien=state.players.find(player=>player.status==='active'&&player.masterCardId===ALIEN_GOD_MASTER);
  if(!alien)return;
  const phase='battle-phase:11';
  for(const [key,result] of Object.entries(state.abilityRuntime?.trustedBattleResultSnapshots??{})){
    const prefix=phase+':battle:'+result.battlefieldId+':';
    if(result.battlePhaseResolutionId!==phase || key!==result.resultId || result.resultId!==result.battleId+':result' ||
      !result.battleId.startsWith(prefix) || !/^[1-9][0-9]*$/.test(result.battleId.slice(prefix.length)) ||
      !state.map.locations.some(row=>row.id===result.battlefieldId))continue;
    const participants=new Set(result.battleParticipantIds);
    if(participants.size>=2&&participants.has(alien.id)&&result.winners.includes(alien.id)&&
      [...participants].every(id=>state.players.some(player=>player.id===id)))
      return {winnerPlayerId:alien.id,resultId:result.resultId};
  }
}
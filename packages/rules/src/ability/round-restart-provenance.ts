import type { GameState } from '../schema/game';
import { doEventsOfType } from '../do-incremental-capture';
import { exactKeys } from './native-master-contracts';
import { exactNurseryRestartSource } from './carmilla-native-bloodbath';
import { isHistoricalAmakusaCopiedSource } from './amakusa-linked-copy';
const receiptRows=(s:GameState,type:string)=>s.abilityRuntime?doEventsOfType(s.abilityRuntime.events,type).filter(e=>e.type===type):[];
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
/** A same-numbered Nursery restart clears the actual-play indexes, not the
 * settled Burn history. Only the actual native per-game restart receipt can
 * supply this boundary; an old receipt without round metadata cannot. */
export function restartBoundaries(s:GameState):Map<number,number[]>|undefined {
  const r=s.abilityRuntime!, result=new Map<number,number[]>(),sources=new Set<string>();
  for(const e of receiptRows(s,'round_restarted_from_preparation')){
    if(e.roundNumber===undefined)continue;
    if(!int(e.roundNumber)||!e.roundNumber||e.roundNumber>s.round.roundNumber||
      !e.playerId||!e.sourceCardId||e.abilityId!=='servant.nursery.skill.sc-nursery-1.restart-round-on-defeat'||
      !exactKeys(e,['type','roundNumber','playerId','sourceCardId','abilityId'])||sources.has(e.sourceCardId)||
      r.abilityUsage[e.sourceCardId+':'+e.abilityId]!==1)return;
    const index=r.events.indexOf(e);
    if(index<0||(!exactNurseryRestartSource(s,e.playerId,e.sourceCardId)&&
      !isHistoricalAmakusaCopiedSource(s,e.playerId,e.sourceCardId,'servant.nursery.skill.sc-nursery-1',e.roundNumber,index)))return;
    const rows=result.get(e.roundNumber)??[];rows.push(index);result.set(e.roundNumber,rows);sources.add(e.sourceCardId);
  }
  return result;
}

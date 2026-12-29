import {isHistoricalAmakusaCopiedSource} from './amakusa-linked-copy';
import type {GameState} from '../schema/game';
import type {SafeEvent} from './types';
const NURSERY_S1='servant.nursery.skill.sc-nursery-1';
const NURSERY_RESTART=NURSERY_S1+'.restart-round-on-defeat';

export function exactNurseryRestartSource(s:GameState, actor:string, sourceId:string) {
  const r=s.abilityRuntime, source=s.cards.find(c=>c.instanceId===sourceId);
  const d=r?.pack.cards[NURSERY_S1];
  const a=d?.abilities.find(entry=>entry.id===NURSERY_RESTART);
  return source?.definitionId===NURSERY_S1 && source.ownerPlayerId===actor && source.controllerPlayerId===actor &&
    source.generatedBy===undefined && r?.cardState[sourceId]?.temporaryAttack===undefined &&
    s.players.some(p=>p.id===actor && p.servantCardId==='servant.nursery') &&
    d?.cardType==='servant_skill' && d.cardFace.cost===8 && d.cardFace.basePower===2 &&
    a?.kind==='forced_trigger' && a.execution.mode==='automatic' && a.activation.trigger==='before_controller_loses_battle' &&
    a.activation.requiresSourceState==='active' && a.effects.length===1 && a.effects[0]?.type==='restart_round_from_preparation' &&
    a.limit.type==='per_game' && a.limit.uses===1 && a.limit.scope==='this_card';
}
/** Exact native real same-numbered restart receipt. Historical card use is permanent. */
export function exactNativeNurseryRestartReceipt(s:GameState,e:SafeEvent):boolean {
 return e.type==='round_restarted_from_preparation'&&Number.isSafeInteger(e.roundNumber)&&e.roundNumber!>0&&e.roundNumber!<=s.round.roundNumber&&!!e.playerId&&!!e.sourceCardId&&e.abilityId===NURSERY_RESTART&&Object.keys(e).length===5&&s.abilityRuntime?.abilityUsage[e.sourceCardId+':'+e.abilityId]===1&&exactNurseryRestartSource(s,e.playerId,e.sourceCardId);
}
/** Original Nursery or the already-committed, exact linked copy accepted by the existing restart provenance. */
export function exactVerifiedNurseryRestartSource(s:GameState,actor:string,sourceId:string,round:number,beforeIndex:number):boolean {
 return exactNurseryRestartSource(s,actor,sourceId)||isHistoricalAmakusaCopiedSource(s,actor,sourceId,NURSERY_S1,round,beforeIndex);
}
/** A restart receipt is the epoch boundary only for an independently proven legal source. */
export function exactVerifiedNurseryRestartReceipt(s:GameState,e:SafeEvent):boolean {
 const r=s.abilityRuntime,index=r?.events.indexOf(e)??-1;
 return exactNativeNurseryRestartReceipt(s,e)||!!r&&index>=0&&e.type==='round_restarted_from_preparation'&&Number.isSafeInteger(e.roundNumber)&&e.roundNumber!>0&&e.roundNumber!<=s.round.roundNumber&&!!e.playerId&&!!e.sourceCardId&&e.abilityId===NURSERY_RESTART&&Object.keys(e).length===5&&r.abilityUsage[e.sourceCardId+':'+e.abilityId]===1&&exactVerifiedNurseryRestartSource(s,e.playerId,e.sourceCardId,e.roundNumber!,index);
}
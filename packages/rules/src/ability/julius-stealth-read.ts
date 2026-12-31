import type { GameState } from '../schema/game';
import type { ExecutableCardDefinition } from './types';
import { restartBoundaries } from './round-restart-provenance';
import { JULIUS_ASCENSION, JULIUS_DELAY, isJuliusStealthDefinition,JULIUS_STEALTH_CARD,JULIUS_STEALTH } from './julius-stealth-contract';
import { exactKeys } from './native-master-contracts';
import { doEventsOfType, doHasProcessedEvent } from '../do-incremental-capture';
export const MASTER='master.julius';
export const SOURCE=JULIUS_STEALTH_CARD;
export const ABILITY=JULIUS_STEALTH;

export const SKIPPED='julius_advance_deferred';
export const DEPLOYED='julius_deferred_deployed';
export const DELAYED='julius_paid_battle_deployment';
export const UNAVAILABLE='julius_deployment_unavailable';
export const PAYMENT='julius_delay_mana_paid';
export const receiptSource=(actor:string,type:string)=>type===DELAYED?'master-ascension:'+actor+':'+JULIUS_ASCENSION:actor+'-'+SOURCE;
export const receiptAbility=(type:string)=>type===DELAYED?JULIUS_DELAY:ABILITY;
export const PREFIX='julius-stealth:';
export const key=(actor:string,round:number,epoch:number,type:string)=>PREFIX+round+':'+epoch+':'+actor+':'+type;
export function currentEpoch(s:GameState):number {return restartBoundaries(s)?.get(s.round.roundNumber)?.length??0;}
export const currentKey=(s:GameState,actor:string,type:string)=>key(actor,s.round.roundNumber,currentEpoch(s),type);

// Require the unique native master skill, not a transferred or copied card.
export function source(s:GameState,actor:string) {
  const r=s.abilityRuntime;
  const p=s.players.find(x=>x.id===actor&&x.status==='active'&&x.masterCardId===MASTER);
  const d=r?.pack.cards[SOURCE] as ExecutableCardDefinition|undefined;
  if (!p||!isJuliusStealthDefinition(d)) return;
  const c=s.cards.filter(x=>x.instanceId===actor+'-'+SOURCE&&x.definitionId===SOURCE&&x.ownerPlayerId===actor);
  return c.length===1&&!c[0]!.generatedBy?c[0]:undefined;
}
export function evidence(s:GameState,actor:string,type:string) {
  return doEventsOfType(s.abilityRuntime?.events??[],type).filter(e=>e.type===type&&e.playerId===actor&&e.roundNumber===s.round.roundNumber&&
    e.sourceCardId===receiptSource(actor,type)&&e.abilityId===receiptAbility(type)&&e.details?.epoch===String(currentEpoch(s))&&doHasProcessedEvent(s.abilityRuntime!.processedEvents,currentKey(s,actor,type)));
}
export function juliusPendingActionDeployment(s:GameState,actor:string):boolean {
  // Read only the established obligation; later source suppression cannot erase it.
  return s.round.activePhase==='action'&&!!source(s,actor)&&s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat&&!p.locationId)&&
    evidence(s,actor,SKIPPED).length===1&&evidence(s,actor,DEPLOYED).length===0&&evidence(s,actor,DELAYED).length===0&&evidence(s,actor,UNAVAILABLE).length===0;
}
/** The deferred deployment command has physically committed before the shared
 * deployment event fires. No raw location change or old attempt grants this. */
export function hasCurrentJuliusCommittedDeployment(s:GameState,actor:string,locationId:string):boolean {
 const phase=s.round.activePhase;
 if((phase!=='action'&&phase!=='battle')||!source(s,actor)||!s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat&&p.locationId===locationId))return false;
 const rows=evidence(s,actor,DEPLOYED),delayed=evidence(s,actor,DELAYED);
 return evidence(s,actor,SKIPPED).length===1&&rows.length===1&&delayed.length===(phase==='battle'?1:0)&&
   evidence(s,actor,UNAVAILABLE).length===0&&exactKeys(rows[0]!.details,['epoch','locationId','phase'])&&
   rows[0]!.details?.phase===phase&&rows[0]!.details?.locationId===locationId;
}

import type { GameState } from '../schema/game';
import type { MatchSessionLogEntry } from '../match-session';
import type { ExecutableCardDefinition } from './types';
import { restartBoundaries } from './round-restart-provenance';
import { nativeRoundAttempt,nativeRoundAttemptEventId } from './round-attempt-event';
import { JULIUS_ASCENSION, JULIUS_DELAY, isJuliusDelayAbility,isJuliusStealthDefinition,isJuliusBlackScorpionDefinition,isJuliusWorkshopAbility,JULIUS_STEALTH_CARD,JULIUS_STEALTH } from './julius-stealth-contract';
import { liveGrantedMasterSource,historicalGrantedMasterSource } from './native-master-granted-source';
import { isActiveAbilitySource } from '../core/card-source-state';
import { exactKeys } from './native-master-contracts';
import { doEventsOfType, doEventsOfTypesInOrder, doHasProcessedEvent, appendProcessedKey, processedKeysWithPrefix } from '../do-incremental-capture';

const MASTER='master.julius';
const SOURCE=JULIUS_STEALTH_CARD;
const ABILITY=JULIUS_STEALTH;

function blackScorpionDefinition(s:GameState):boolean {
 return isJuliusBlackScorpionDefinition(s.abilityRuntime?.pack.cards[JULIUS_ASCENSION] as ExecutableCardDefinition|undefined);
}
export function juliusWorkshopAllowed(s:GameState,actor:string):boolean {
 return blackScorpionDefinition(s)&&!!liveGrantedMasterSource(s,actor,JULIUS_ASCENSION,a=>isJuliusWorkshopAbility(a,JULIUS_ASCENSION));
}
const SKIPPED='julius_advance_deferred';
const DEPLOYED='julius_deferred_deployed';
const DELAYED='julius_paid_battle_deployment';
const UNAVAILABLE='julius_deployment_unavailable';
const PAYMENT='julius_delay_mana_paid';
const receiptSource=(actor:string,type:string)=>type===DELAYED?'master-ascension:'+actor+':'+JULIUS_ASCENSION:actor+'-'+SOURCE;
const receiptAbility=(type:string)=>type===DELAYED?JULIUS_DELAY:ABILITY;
const PREFIX='julius-stealth:';
const key=(actor:string,round:number,epoch:number,type:string)=>PREFIX+round+':'+epoch+':'+actor+':'+type;
function currentEpoch(s:GameState):number {return restartBoundaries(s)?.get(s.round.roundNumber)?.length??0;}
const currentKey=(s:GameState,actor:string,type:string)=>key(actor,s.round.roundNumber,currentEpoch(s),type);

// This candidate is deliberately unregistered in the production content pack.
// Require the unique native master skill, not a transferred or copied card.
function source(s:GameState,actor:string) {
  const r=s.abilityRuntime;
  const p=s.players.find(x=>x.id===actor&&x.status==='active'&&x.masterCardId===MASTER);
  const d=r?.pack.cards[SOURCE] as ExecutableCardDefinition|undefined;
  if (!p||!isJuliusStealthDefinition(d)) return;
  const c=s.cards.filter(x=>x.instanceId===actor+'-'+SOURCE&&x.definitionId===SOURCE&&x.ownerPlayerId===actor);
  return c.length===1&&!c[0]!.generatedBy?c[0]:undefined;
}
function evidence(s:GameState,actor:string,type:string) {
  return doEventsOfType(s.abilityRuntime?.events??[],type).filter(e=>e.type===type&&e.playerId===actor&&e.roundNumber===s.round.roundNumber&&
    e.sourceCardId===receiptSource(actor,type)&&e.abilityId===receiptAbility(type)&&e.details?.epoch===String(currentEpoch(s))&&doHasProcessedEvent(s.abilityRuntime!.processedEvents,currentKey(s,actor,type)));
}
export function juliusSkipsAdvance(s:GameState,actor:string):boolean {
  const c=source(s,actor);
  return s.round.activePhase==='advance'&&!s.abilityRuntime?.preventEffects&&!!c&&c.controllerPlayerId===actor&&c.zone==='skill'&&isActiveAbilitySource(s,c.instanceId)&&
    s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat&&!p.locationId);
}
export function establishJuliusStealth(s:GameState,actor:string):void {
  if(!juliusSkipsAdvance(s,actor)||evidence(s,actor,SKIPPED).length) return;
  appendProcessedKey(s.abilityRuntime!.processedEvents,currentKey(s,actor,SKIPPED));
  s.abilityRuntime!.events.push({type:SKIPPED,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:actor+'-'+SOURCE,abilityId:ABILITY,details:{epoch:String(currentEpoch(s))}});
}
export function juliusPendingActionDeployment(s:GameState,actor:string):boolean {
  // Read only the established obligation; later source suppression cannot erase it.
  return s.round.activePhase==='action'&&!!source(s,actor)&&s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat&&!p.locationId)&&
    evidence(s,actor,SKIPPED).length===1&&evidence(s,actor,DEPLOYED).length===0&&evidence(s,actor,DELAYED).length===0&&evidence(s,actor,UNAVAILABLE).length===0;
}
export function juliusPendingBattleDeployment(s:GameState,actor:string):boolean {
 return s.round.activePhase==='battle'&&!!source(s,actor)&&s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat&&!p.locationId)&&
 evidence(s,actor,SKIPPED).length===1&&evidence(s,actor,DELAYED).length===1&&evidence(s,actor,DEPLOYED).length===0&&evidence(s,actor,UNAVAILABLE).length===0;
}
export function juliusPendingDeployment(s:GameState,actor:string):boolean {
 return juliusPendingActionDeployment(s,actor)||juliusPendingBattleDeployment(s,actor);
}
export function canJuliusDelay(s:GameState,actor:string,sourceId:string):boolean {
 return blackScorpionDefinition(s)&&juliusPendingActionDeployment(s,actor)&&liveGrantedMasterSource(s,actor,JULIUS_ASCENSION,a=>isJuliusDelayAbility(a,JULIUS_ASCENSION))?.instanceId===sourceId;
}
function paidDelay(s:GameState,actor:string,paymentKey:string|undefined):boolean {
 const r=s.abilityRuntime,sourceId=receiptSource(actor,DELAYED);
 if(!r||!paymentKey)return false;
 const rows=doEventsOfType(r.events,PAYMENT).filter(e=>e.type===PAYMENT&&e.playerId===actor&&
  e.sourceCardId===sourceId&&e.abilityId===JULIUS_DELAY&&e.details?.paymentKey===paymentKey&&e.details.nominal==='2'&&
  e.details.actualOwn==='2'&&exactKeys(e,['type','roundNumber','playerId','sourceCardId','abilityId','details'])&&exactKeys(e.details,['epoch','paymentKey','nominal','actualOwn']));
 return rows.length===1;
}
export function recordJuliusDelayPayment(s:GameState,actor:string,sourceId:string,nominal:number,actualOwn:number):boolean {
 if(!blackScorpionDefinition(s)||!juliusPendingActionDeployment(s,actor)||historicalGrantedMasterSource(s,actor,JULIUS_ASCENSION,a=>isJuliusDelayAbility(a,JULIUS_ASCENSION))?.instanceId!==sourceId||
   nominal!==2||actualOwn!==2)return false;
 const paymentKey=currentKey(s,actor,DELAYED)+':cost';
 if(paidDelay(s,actor,paymentKey))return false;
 s.abilityRuntime!.events.push({type:PAYMENT,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:sourceId,abilityId:JULIUS_DELAY,
   details:{epoch:String(currentEpoch(s)),paymentKey,nominal:String(nominal),actualOwn:String(actualOwn)}});
 return true;
}
export function establishJuliusDelay(s:GameState,actor:string,sourceId:string):boolean {
 const paymentKey=currentKey(s,actor,DELAYED)+':cost';
 if(!blackScorpionDefinition(s)||!juliusPendingActionDeployment(s,actor)||historicalGrantedMasterSource(s,actor,JULIUS_ASCENSION,a=>isJuliusDelayAbility(a,JULIUS_ASCENSION))?.instanceId!==sourceId||
    !paidDelay(s,actor,paymentKey))return false;
 appendProcessedKey(s.abilityRuntime!.processedEvents,currentKey(s,actor,DELAYED));
 s.abilityRuntime!.events.push({type:DELAYED,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:sourceId,abilityId:JULIUS_DELAY,
 details:{epoch:String(currentEpoch(s)),paymentKey}});
 return true;
}
export function completeJuliusDeployment(s:GameState,actor:string,locationId:string):void {
  if(evidence(s,actor,SKIPPED).length!==1||evidence(s,actor,DEPLOYED).length)throw Error('Invalid Julius deployment completion');
  appendProcessedKey(s.abilityRuntime!.processedEvents,currentKey(s,actor,DEPLOYED));
  s.abilityRuntime!.events.push({type:DEPLOYED,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:actor+'-'+SOURCE,abilityId:ABILITY,details:{epoch:String(currentEpoch(s)),locationId,phase:s.round.activePhase}});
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
export function completeJuliusUnavailability(s:GameState,actor:string):boolean {
 if(!juliusPendingDeployment(s,actor))return false;
 appendProcessedKey(s.abilityRuntime!.processedEvents,currentKey(s,actor,UNAVAILABLE));
 s.abilityRuntime!.events.push({type:UNAVAILABLE,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:actor+'-'+SOURCE,abilityId:ABILITY,
 details:{epoch:String(currentEpoch(s)),phase:s.round.activePhase}});
 return true;
}
export function juliusActionStartOwed(s:GameState,actor:string):boolean {
  return s.round.activePhase==='action'&&!!source(s,actor)&&s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat)&&
    evidence(s,actor,SKIPPED).length===1&&(evidence(s,actor,DEPLOYED).length===1||evidence(s,actor,DELAYED).length===1||evidence(s,actor,UNAVAILABLE).length===1)&&
    !doHasProcessedEvent(s.abilityRuntime!.processedEvents,nativeRoundAttemptEventId(s,'action-turn-start',actor));
}
export function validJuliusStealthForRestore(s:GameState):boolean {
  const r=s.abilityRuntime;
  const keys=processedKeysWithPrefix(r?.processedEvents,PREFIX);
  const receipts=doEventsOfTypesInOrder(r?.events??[],[SKIPPED,DELAYED,DEPLOYED,UNAVAILABLE]);
  const payments=doEventsOfTypesInOrder(r?.events??[],[PAYMENT]);
  const relevant=s.players.filter(p=>p.status==='active'&&p.masterCardId===MASTER&&!p.locationId&&source(s,p.id));
  if(!keys.length&&!receipts.length&&!payments.length&&!s.players.some(p=>p.masterCardId===MASTER))return true;
  if(!r||new Set(keys).size!==keys.length||keys.length!==receipts.length)return false;
  const boundaries=restartBoundaries(s);
  if(!boundaries)return false;
  const epoch=boundaries.get(s.round.roundNumber)?.length??0;
  const seen=new Set<string>(),paymentKeys=new Set<string>();
  for(const row of receipts){
    const actor=row.playerId,round=row.roundNumber;
    if(!actor||round===undefined||!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||
      row.abilityId!==receiptAbility(row.type)||row.sourceCardId!==receiptSource(actor,row.type)||!s.players.some(p=>p.id===actor&&p.masterCardId===MASTER)||
      !s.cards.some(c=>c.instanceId===row.sourceCardId&&c.definitionId===(row.type===DELAYED?JULIUS_ASCENSION:SOURCE)&&c.ownerPlayerId===actor&&(row.type===DELAYED?!!c.generatedBy:!c.generatedBy)))return false;
    if(!exactKeys(row,['type','roundNumber','playerId','sourceCardId','abilityId','details']))return false;
    if(!exactKeys(row.details,row.type===SKIPPED?['epoch']:row.type===DELAYED?['epoch','paymentKey']:row.type===UNAVAILABLE?['epoch','phase']:['epoch','locationId','phase']))return false;
    const index=r.events.indexOf(row), rowEpoch=(boundaries.get(round)??[]).filter(i=>i<index).length;
    if(index<0||row.details?.epoch!==String(rowEpoch))return false;
    const id=key(actor,round,rowEpoch,row.type);
    if(seen.has(id)||!keys.includes(id))return false;
    seen.add(id);
    if(row.type===DELAYED){
      const paymentKey=id+':cost',pays=payments.filter(p=>p.details?.paymentKey===paymentKey);
      if(!blackScorpionDefinition(s)||!seen.has(key(actor,round,rowEpoch,SKIPPED))||row.details?.paymentKey!==paymentKey||paymentKeys.has(paymentKey)||
        historicalGrantedMasterSource(s,actor,JULIUS_ASCENSION,a=>isJuliusDelayAbility(a,JULIUS_ASCENSION))?.instanceId!==row.sourceCardId||
        pays.length!==1||r.events.indexOf(pays[0]!)>=index||pays[0]!.roundNumber!==round||pays[0]!.details?.epoch!==String(rowEpoch)||
        !paidDelay(s,actor,paymentKey))return false;
      paymentKeys.add(paymentKey);
    }
    if(row.type===DEPLOYED||row.type===UNAVAILABLE){
      if(!seen.has(key(actor,round,rowEpoch,SKIPPED))||row.details?.phase!==(seen.has(key(actor,round,rowEpoch,DELAYED))?'battle':'action')||
        seen.has(key(actor,round,rowEpoch,row.type===DEPLOYED?UNAVAILABLE:DEPLOYED))||row.type===DEPLOYED&&!row.details?.locationId)return false;
    }
    const deployIdentity=nativeRoundAttemptEventId(s,'deploy-location',actor,round,index);
    if(row.type===DEPLOYED&&!doHasProcessedEvent(r.processedEvents,deployIdentity))return false;
    if(row.type===UNAVAILABLE&&doHasProcessedEvent(r.processedEvents,deployIdentity))return false;
    if(round===s.round.roundNumber&&rowEpoch===epoch){
      if(row.type===DEPLOYED&&(
        r.deploymentHistoryThisRound?.round!==round||!r.deploymentHistoryThisRound.byPlayer[actor]?.includes(row.details?.locationId!)))return false;
      if(row.type===SKIPPED&&!keys.includes(key(actor,round,rowEpoch,DEPLOYED))&&!keys.includes(key(actor,round,rowEpoch,DELAYED))&&!keys.includes(key(actor,round,rowEpoch,UNAVAILABLE))&&
        doHasProcessedEvent(r.processedEvents,nativeRoundAttemptEventId(s,'action-turn-start',actor,round,index)))return false;
    }
  }
  // After the advance phase, an unplaced, still-live candidate cannot
  // silently lose both the skip receipt and its companion processed key.
  if(s.round.activePhase==='action'||s.round.activePhase==='battle'){
    for(const p of relevant)if(!seen.has(key(p.id,s.round.roundNumber,epoch,SKIPPED)))return false;
  }
  for(const p of s.players.filter(p=>p.masterCardId===MASTER)){
    const phaseUse='phase_action:'+s.round.roundNumber+':'+receiptSource(p.id,DELAYED)+':'+JULIUS_DELAY;
    const count=r.abilityUsage[phaseUse]??0;
    if(count!==(seen.has(key(p.id,s.round.roundNumber,epoch,DELAYED))?1:0))return false;
  }
  return seen.size===keys.length&&paymentKeys.size===payments.length;
}
/** Compare the real Session deployment transaction, not the optional
 * Julius markers alone. Non-advance deployment from no location is this
 * candidate's third route; Moon restart has a physical prior location. */
export function validJuliusDeploymentLogForRestore(s:GameState,logs:readonly MatchSessionLogEntry[]):boolean {
 const actors=new Set(s.cards.filter(c=>c.definitionId===SOURCE&&c.instanceId===c.ownerPlayerId+'-'+SOURCE&&!c.generatedBy).map(c=>c.ownerPlayerId));
 if(!actors.size)return true;
 const actual=new Map<string,number>(),declared=new Map<string,number>(),actualUnavailable=new Map<string,number>(),declaredUnavailable=new Map<string,number>();
 const count=(map:Map<string,number>,id:string)=>map.set(id,(map.get(id)??0)+1);
 const logAttempts=new Map<number,number>();
 for(const log of logs){
   if(log.type==='round_restarted'){
     const next=(logAttempts.get(log.round)??0)+1;
     if(next>nativeRoundAttempt(s,log.round))return false;
     logAttempts.set(log.round,next);continue;
   }
   if(log.type===UNAVAILABLE){
     const actor=log.payload?.playerId;
     if(typeof actor!=='string'||!actors.has(actor)||!['action','battle'].includes(log.phase))return false;
     count(actualUnavailable,JSON.stringify([log.round,logAttempts.get(log.round)??0,actor,log.phase]));
     continue;
   }
   if(log.type!=='player_deployed'||!['action','battle'].includes(log.phase))continue;
   const actor=log.payload?.playerId;
   if(typeof actor!=='string'||!actors.has(actor))continue;
   const location=log.payload?.locationId,receipts=log.payload?.automaticReceipts;
   if(typeof location!=='string'||!Array.isArray(receipts))return false;
   const moves=receipts.filter(row=>row?.playerId===actor&&row?.change?.kind==='deployment'&&row.change.to===location&&row.change.from===undefined);
   if(moves.length>1)return false;
   if(moves.length===1)count(actual,JSON.stringify([log.round,logAttempts.get(log.round)??0,actor,log.phase,location]));
 }
 for(const e of doEventsOfTypesInOrder(s.abilityRuntime?.events??[],[DEPLOYED])){
   if(!e.playerId||!e.details?.phase||!e.details.locationId)return false;
   count(declared,JSON.stringify([e.roundNumber,Number(e.details.epoch),e.playerId,e.details.phase,e.details.locationId]));
 }
 for(const e of doEventsOfTypesInOrder(s.abilityRuntime?.events??[],[UNAVAILABLE])){
   if(!e.playerId||!e.details?.phase)return false;
   count(declaredUnavailable,JSON.stringify([e.roundNumber,Number(e.details.epoch),e.playerId,e.details.phase]));
 }
 return actual.size===declared.size&&[...actual].every(([id,n])=>declared.get(id)===n)&&
 actualUnavailable.size===declaredUnavailable.size&&[...actualUnavailable].every(([id,n])=>declaredUnavailable.get(id)===n);
}
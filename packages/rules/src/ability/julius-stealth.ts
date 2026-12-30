import type { GameState } from '../schema/game';
import type { ExecutableCardDefinition, AuthoringAbility } from './types';
import { restartBoundaries } from './round-restart-provenance';
import { JULIUS_ASCENSION, JULIUS_DELAY, isJuliusDelayAbility } from './julius-stealth-contract';
import { liveGrantedMasterSource,historicalGrantedMasterSource } from './native-master-granted-source';
import { isActiveAbilitySource } from '../core/card-source-state';
import { doEventsOfType, doEventsOfTypesInOrder, doHasProcessedEvent, appendProcessedKey, processedKeysWithPrefix } from '../do-incremental-capture';

const MASTER='master.julius';
const SOURCE=MASTER+'.skill.s1';
const ABILITY='julius.stealth';

const WORKSHOP='julius.black-scorpion-workshop';
function workshopAbility(a:AuthoringAbility):boolean {return a.id===WORKSHOP&&a.kind==='passive'&&a.activation.trigger==='while_active'&&!a.effects.length&&!a.cost.length&&!a.targets.length&&!a.conditions.length&&a.execution.mode==='automatic';}
export function juliusWorkshopAllowed(s:GameState,actor:string):boolean {return !!liveGrantedMasterSource(s,actor,JULIUS_ASCENSION,workshopAbility);}
const SKIPPED='julius_advance_deferred';
const DEPLOYED='julius_deferred_deployed';
const DELAYED='julius_paid_battle_deployment';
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
  if (!p||!d||d.ownerId!==MASTER||d.cardType!=='master_skill'||d.initialZone!=='skill'||
    d.mode!=='automatic'||!d.abilities.some(a=>a.id===ABILITY&&a.kind==='passive'&&a.activation.trigger==='while_active')) return;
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
    evidence(s,actor,SKIPPED).length===1&&evidence(s,actor,DEPLOYED).length===0&&evidence(s,actor,DELAYED).length===0;
}
export function juliusPendingBattleDeployment(s:GameState,actor:string):boolean {
 return s.round.activePhase==='battle'&&!!source(s,actor)&&s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat&&!p.locationId)&&
 evidence(s,actor,SKIPPED).length===1&&evidence(s,actor,DELAYED).length===1&&evidence(s,actor,DEPLOYED).length===0;
}
export function juliusPendingDeployment(s:GameState,actor:string):boolean {
 return juliusPendingActionDeployment(s,actor)||juliusPendingBattleDeployment(s,actor);
}
export function canJuliusDelay(s:GameState,actor:string,sourceId:string):boolean {
 return juliusPendingActionDeployment(s,actor)&&liveGrantedMasterSource(s,actor,JULIUS_ASCENSION,a=>isJuliusDelayAbility(a,JULIUS_ASCENSION))?.instanceId===sourceId;
}
function paidDelay(s:GameState,actor:string,paymentKey:string|undefined):boolean {
 const r=s.abilityRuntime,sourceId=receiptSource(actor,DELAYED);
 if(!r||!paymentKey)return false;
 const rows=doEventsOfType(r.events,PAYMENT).filter(e=>e.type===PAYMENT&&e.playerId===actor&&
  e.sourceCardId===sourceId&&e.abilityId===JULIUS_DELAY&&e.details?.paymentKey===paymentKey&&e.details.nominal==='2'&&
  /^(0|1|2)$/.test(e.details.actualOwn??''));
 return rows.length===1;
}
export function recordJuliusDelayPayment(s:GameState,actor:string,sourceId:string,nominal:number,actualOwn:number):boolean {
 if(!juliusPendingActionDeployment(s,actor)||historicalGrantedMasterSource(s,actor,JULIUS_ASCENSION,a=>isJuliusDelayAbility(a,JULIUS_ASCENSION))?.instanceId!==sourceId||
   nominal!==2||!Number.isSafeInteger(actualOwn)||actualOwn<0||actualOwn>nominal)return false;
 const paymentKey=currentKey(s,actor,DELAYED)+':cost';
 if(paidDelay(s,actor,paymentKey))return false;
 s.abilityRuntime!.events.push({type:PAYMENT,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:sourceId,abilityId:JULIUS_DELAY,
   details:{epoch:String(currentEpoch(s)),paymentKey,nominal:String(nominal),actualOwn:String(actualOwn)}});
 return true;
}
export function establishJuliusDelay(s:GameState,actor:string,sourceId:string):boolean {
 const paymentKey=currentKey(s,actor,DELAYED)+':cost';
 if(!juliusPendingActionDeployment(s,actor)||historicalGrantedMasterSource(s,actor,JULIUS_ASCENSION,a=>isJuliusDelayAbility(a,JULIUS_ASCENSION))?.instanceId!==sourceId||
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

export function juliusActionStartOwed(s:GameState,actor:string):boolean {
  return s.round.activePhase==='action'&&!!source(s,actor)&&s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat)&&
    evidence(s,actor,SKIPPED).length===1&&(evidence(s,actor,DEPLOYED).length===1||evidence(s,actor,DELAYED).length===1)&&
    !doHasProcessedEvent(s.abilityRuntime!.processedEvents,'action-turn-start:'+s.round.roundNumber+':'+actor);
}
export function validJuliusStealthForRestore(s:GameState):boolean {
  const r=s.abilityRuntime;
  const keys=processedKeysWithPrefix(r?.processedEvents,PREFIX);
  const receipts=doEventsOfTypesInOrder(r?.events??[],[SKIPPED,DELAYED,DEPLOYED]);
  const payments=doEventsOfTypesInOrder(r?.events??[],[PAYMENT]);
  const relevant=s.players.filter(p=>p.status==='active'&&p.masterCardId===MASTER&&!p.locationId&&source(s,p.id));
  if(!keys.length&&!receipts.length&&!payments.length&&!relevant.length)return true;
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
    const index=r.events.indexOf(row), rowEpoch=(boundaries.get(round)??[]).filter(i=>i<index).length;
    if(index<0||row.details?.epoch!==String(rowEpoch))return false;
    const id=key(actor,round,rowEpoch,row.type);
    if(seen.has(id)||!keys.includes(id))return false;
    seen.add(id);
    if(row.type===DELAYED){
      const paymentKey=id+':cost',pays=payments.filter(p=>p.details?.paymentKey===paymentKey);
      if(!seen.has(key(actor,round,rowEpoch,SKIPPED))||row.details?.paymentKey!==paymentKey||paymentKeys.has(paymentKey)||
        historicalGrantedMasterSource(s,actor,JULIUS_ASCENSION,a=>isJuliusDelayAbility(a,JULIUS_ASCENSION))?.instanceId!==row.sourceCardId||
        pays.length!==1||r.events.indexOf(pays[0]!)>=index||pays[0]!.roundNumber!==round||pays[0]!.details?.epoch!==String(rowEpoch)||
        !paidDelay(s,actor,paymentKey))return false;
      paymentKeys.add(paymentKey);
    }
    if(row.type===DEPLOYED&&(!seen.has(key(actor,round,rowEpoch,SKIPPED))||!row.details.locationId))return false;
    if(round===s.round.roundNumber&&rowEpoch===epoch){
      if(row.type===DEPLOYED&&(!doHasProcessedEvent(r.processedEvents,'deploy-location:'+round+':'+actor)||
        r.deploymentHistoryThisRound?.round!==round||!r.deploymentHistoryThisRound.byPlayer[actor]?.includes(row.details.locationId!)))return false;
      if(row.type===SKIPPED&&!keys.includes(key(actor,round,rowEpoch,DEPLOYED))&&!keys.includes(key(actor,round,rowEpoch,DELAYED))&&
        doHasProcessedEvent(r.processedEvents,'action-turn-start:'+round+':'+actor))return false;
    }
  }
  // After the advance phase, an unplaced, still-live candidate cannot
  // silently lose both the skip receipt and its companion processed key.
  if(s.round.activePhase==='action'||s.round.activePhase==='battle'){
    for(const p of relevant)if(!seen.has(key(p.id,s.round.roundNumber,epoch,SKIPPED)))return false;
  }
  return seen.size===keys.length&&paymentKeys.size===payments.length;
}
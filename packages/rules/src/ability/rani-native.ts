import type {GameState} from '../schema/game';
import type {ExecutableCardDefinition,PendingDecision,RuleNode,SafeEvent} from './types';
import {isInnateMasterAbilityDefinition} from './native-master-contracts';
import {isActiveAbilitySource} from '../core/card-source-state';
import {doEventsOfType,doEventsOfTypesInOrder} from '../do-incremental-capture';
import {nativeRoundAttempt} from './round-attempt-event';
import {situationById,nonClimaxSituations} from '../core/match-situations';
import {sameOwnerDeckGrantValue as exact} from './owner-deck-grant';
import {commitOwnedMasterSkillDefinitionReturn} from './master-skill-definition-return';
import {clearTransientCardTransformStateCore} from './card-transient-cleanup';
import {liveGrantedMasterSource,historicalGrantedMasterSource} from './native-master-granted-source';
import {isClimaxRound} from '../core/rule-overrides';
import {listEventRuleCandidates} from './event-rule';
import {splicePhysicalEventDeck,type PhysicalDeckEvent} from './borrowed-event-identity';

import {RANI,RANI_ASTROLOGY,RANI_SURVIVAL,RANI_FIRST,RANI_RESEARCH,isRaniNativeMarker} from './rani-contract';
export {RANI,RANI_ASTROLOGY,RANI_SURVIVAL,RANI_FIRST,RANI_RESEARCH,RANI_MARKER,isRaniNativeMarker} from './rani-contract';
export const RANI_SITUATION_TARGET='rani-astrology-situation';
const ASTROLOGY='rani.astrology';
const INIT='rani_astrology_initial_pool', OFFER='rani_astrology_offer', SWAP='rani_astrology_swap';
const nativeOrdinary=new Set(nonClimaxSituations.map(s=>s.id));

export function raniAstrologySource(s:GameState,live=true){
  const r=s.abilityRuntime;
  const nativeCard=s.cards.find(c=>c.definitionId===RANI_ASTROLOGY&&c.instanceId===c.ownerPlayerId+'-'+RANI_ASTROLOGY&&!c.generatedBy);
  const owner=s.players.find(p=>live?p.masterCardId===RANI:p.id===nativeCard?.ownerPlayerId);
  const def=r?.pack.cards[RANI_ASTROLOGY] as ExecutableCardDefinition|undefined;
  const source=owner&&s.cards.find(c=>c.instanceId===owner.id+'-'+RANI_ASTROLOGY&&c.definitionId===RANI_ASTROLOGY&&c.ownerPlayerId===owner.id&&c.controllerPlayerId===owner.id&&!c.generatedBy);
  if(!r||!owner||!source||!isInnateMasterAbilityDefinition(def)||def?.ownerId!==RANI||def.initialZone!=='skill'||
    !def.abilities.some(a=>isRaniNativeMarker(a,RANI_ASTROLOGY)))return;
  if(live&&(owner.status!=='active'||source.zone!=='skill'||r.preventEffects||!isActiveAbilitySource(s,source.instanceId)))return;
  return {owner,source,r};
}
function twoOrdinary(value:unknown):value is string[]{return Array.isArray(value)&&value.length===2&&new Set(value).size===2&&value.every(x=>typeof x==='string'&&nativeOrdinary.has(x));}
function readArray(x:string|undefined):unknown{try{return JSON.parse(x??'null')}catch{return undefined}}
function sourceFact(e:SafeEvent,source:string,owner:string):boolean{return e.sourceCardId===source&&e.playerId===owner&&e.abilityId===ASTROLOGY&&e.visibility===owner;}

/** Called once after actual setup/runtime initialization. The actual two burned cards are the only initial authority. */
export function initializeRaniSituationPool(s:GameState):void {
  const n=raniAstrologySource(s,false);if(!n)return;
  const initial=s.burnedSituationCardIds;
  if(!twoOrdinary(initial)||!initial.every(id=>s.situationDiscardPile?.includes(id)&&!s.situationDeck?.includes(id)))throw Error('Invalid native Rani initial burn inventory');
  if(doEventsOfType(n.r.events,INIT).length)throw Error('Rani pool already initialized');
  n.r.events.push({type:INIT,playerId:n.owner.id,sourceCardId:n.source.instanceId,abilityId:ASTROLOGY,visibility:n.owner.id,roundNumber:1,details:{pool:JSON.stringify(initial)}});
}
/** Reconstruct the exact two-card pool from actual ordered exchange receipts. */
export function raniSituationPool(s:GameState):string[]|undefined {
  const n=raniAstrologySource(s,false);if(!n)return;
  const initial=doEventsOfType(n.r.events,INIT);
  if(initial.length!==1||!sourceFact(initial[0]!,n.source.instanceId,n.owner.id)||initial[0]!.roundNumber!==1)return;
  const originalPool=readArray(initial[0]!.details?.pool);if(!twoOrdinary(originalPool))return;
  let pool:string[]=[...originalPool];
  let pending:SafeEvent|undefined;const seen=new Set<string>();
  for(const e of doEventsOfTypesInOrder(n.r.events,[OFFER,SWAP])){
    const old=readArray(e.details?.pool),original=e.details?.original;
    if(!sourceFact(e,n.source.instanceId,n.owner.id)||!exact(old,pool)||!original||pool.includes(original)||!nativeOrdinary.has(original)||
      !Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>8||e.roundNumber!>s.round.roundNumber||
      e.triggerEventId!=='rani-situation:'+e.roundNumber+':'+nativeRoundAttempt(s,e.roundNumber,n.r.events.indexOf(e)))return;
    if(e.type===OFFER){
      if(pending||seen.has(e.triggerEventId!))return;
      pending=e;seen.add(e.triggerEventId!);continue;
    }
    const chosen=e.details?.chosen;
    if(!pending||pending.triggerEventId!==e.triggerEventId||pending.details?.original!==original||!chosen||!pool.includes(chosen))return;
    pool=[...pool.filter(x=>x!==chosen),original];pending=undefined;
  }
  if(!twoOrdinary(pool)||!pool.every(id=>s.burnedSituationCardIds?.filter(x=>x===id).length===1&&s.situationDiscardPile?.filter(x=>x===id).length===1&&
    !s.situationDeck?.includes(id)&&s.currentSituationCardId!==id&&!s.extraActiveSituationCardIds?.includes(id)))return;
  return pool;
}

function currentOffer(s:GameState):SafeEvent|undefined {
  const n=raniAstrologySource(s);if(!n)return;
  const id='rani-situation:'+s.round.roundNumber+':'+nativeRoundAttempt(s);
  if(doEventsOfType(n.r.events,SWAP).some(e=>e.triggerEventId===id))return;
  const offers=doEventsOfType(n.r.events,OFFER).filter(e=>e.triggerEventId===id);
  return offers.length===1?offers[0]:undefined;
}
export function raniSituationDecision(s:GameState):PendingDecision|undefined {
  const n=raniAstrologySource(s),pool=raniSituationPool(s),offer=currentOffer(s);
  const original=offer?.details?.original;
  if(!n||!pool||!offer||!sourceFact(offer,n.source.instanceId,n.owner.id)||!original||!nativeOrdinary.has(original)||pool.includes(original)||
    s.situationDeck?.includes(original)||s.situationDiscardPile?.includes(original)||s.currentSituationCardId||s.round.activePhase!=='round_start'||
    !exact(readArray(offer.details?.pool),pool)||!offer.triggerEventId)return;
  const target:RuleNode={id:RANI_SITUATION_TARGET,type:'choice',label:'占星术：选择一张已烧毁局势牌',visibility:'private_to_controller',options:pool.map(id=>({id,label:situationById.get(id)?.name??id})),count:{min:1,max:1}};
  return {id:offer.triggerEventId,controllerId:n.owner.id,context:{controllerId:n.owner.id,sourceCardId:n.source.instanceId,abilityId:ASTROLOGY,variables:{},selections:{}},target,candidates:[...pool],min:1,max:1,remainingEffects:[]};
}
/** `original` is the physical scheduled card already shifted by MatchSession. */
export function offerRaniSituation(s:GameState,original:string):boolean {
  const n=raniAstrologySource(s),pool=raniSituationPool(s);
  if(!n||!pool||s.round.roundNumber>8||!nativeOrdinary.has(original))return false;
  if(n.r.pendingDecision||pool.includes(original)||s.situationDeck?.includes(original)||s.situationDiscardPile?.includes(original))throw Error('Invalid Rani situation slot');
  const id='rani-situation:'+s.round.roundNumber+':'+nativeRoundAttempt(s);
  n.r.events.push({type:OFFER,playerId:n.owner.id,sourceCardId:n.source.instanceId,abilityId:ASTROLOGY,visibility:n.owner.id,roundNumber:s.round.roundNumber,triggerEventId:id,details:{original,pool:JSON.stringify(pool)}});
  const d=raniSituationDecision(s);if(!d)throw Error('Rani situation offer cannot be authenticated');n.r.pendingDecision=d;return true;
}
export function validRaniSituationDecision(s:GameState,d:PendingDecision):boolean{return exact(raniSituationDecision(s),d);}
export function chooseRaniSituation(s:GameState,d:PendingDecision,selected:readonly string[]):string|undefined {
  if(!validRaniSituationDecision(s,d)||selected.length!==1||!d.candidates.includes(selected[0]!))return;
  const n=raniAstrologySource(s)!,pool=raniSituationPool(s)!,offer=currentOffer(s)!,chosen=selected[0]!,original=offer.details!.original!;
  s.burnedSituationCardIds=s.burnedSituationCardIds!.filter(id=>id!==chosen).concat(original);
  s.situationDiscardPile=s.situationDiscardPile!.filter(id=>id!==chosen).concat(original);
  n.r.events.push({type:SWAP,playerId:n.owner.id,sourceCardId:n.source.instanceId,abilityId:ASTROLOGY,visibility:n.owner.id,roundNumber:s.round.roundNumber,triggerEventId:d.id,details:{original,chosen,pool:JSON.stringify(pool)}});
  delete n.r.pendingDecision;return chosen;
}
export function resolvedRaniSituation(s:GameState):string|undefined {
  const n=raniAstrologySource(s,false);if(!n||!raniSituationPool(s))return;
  const id='rani-situation:'+s.round.roundNumber+':'+nativeRoundAttempt(s);
  const matches=doEventsOfType(n.r.events,SWAP).filter(e=>e.triggerEventId===id);
  return matches.length===1&&sourceFact(matches[0]!,n.source.instanceId,n.owner.id)?matches[0]!.details?.chosen:undefined;
}
export const RANI_PREDICTION_TARGET='rani-prophecy-opponent';
const CYCLE='rani_prediction_cycle',CHOICE='rani_prediction_choice',BATCH='rani_elimination_batch',REWARD='rani_prediction_awarded';
const prophecyIds=[RANI_SURVIVAL,RANI_FIRST];
const abilityIds=['rani.survival','rani.first-elimination'];
function physicalProphecy(s:GameState,definitionId:string){
  const n=raniAstrologySource(s,false);if(!n)return;
  const d=n.r.pack.cards[definitionId] as ExecutableCardDefinition|undefined;
  const research=historicalGrantedMasterSource(s,n.owner.id,RANI_RESEARCH,a=>isRaniNativeMarker(a,RANI_RESEARCH));
  const cards=s.cards.filter(c=>c.definitionId===definitionId&&c.ownerPlayerId===n.owner.id&&c.controllerPlayerId===n.owner.id&&c.zone==='skill'&&
    (c.generatedBy===n.source.instanceId||!!research&&c.generatedBy===research.instanceId));
  if(cards.length!==1||!isInnateMasterAbilityDefinition(d)||d?.ownerId!==RANI||!d.abilities.some(a=>isRaniNativeMarker(a,definitionId)))return;
  const c=cards[0]!;
  const grantAbility=c.generatedBy===n.source.instanceId?ASTROLOGY:'rani.research';
  return doEventsOfType(n.r.events,'card_created').filter(e=>e.sourceCardId===c.generatedBy&&e.abilityId===grantAbility&&e.cardInstanceId===c.instanceId&&e.toZone==='skill'&&e.playerId===n.owner.id&&e.visibility===n.owner.id&&e.movedCount===1).length===1?c:undefined;
}
export function raniPredictionDecision(s:GameState):PendingDecision|undefined {
  const n=raniAstrologySource(s,false);if(!n||n.owner.status!=='active'||n.owner.masterCardId!==RANI)return;
  const cycle=doEventsOfType(n.r.events,CYCLE).slice(-1)[0];
  const producer=cycle?.details?.kind==='research'?researchSource(s):raniAstrologySource(s);
  if(!cycle?.triggerEventId||!producer||cycle.sourceCardId!==producer.source.instanceId||cycle.playerId!==n.owner.id||cycle.visibility!==n.owner.id||cycle.abilityId!==(cycle.details?.kind==='research'?'rani.research':ASTROLOGY))return;
  const choices=doEventsOfType(n.r.events,CHOICE).filter(e=>e.triggerEventId===cycle.triggerEventId);
  const index=choices.length;if(index>=2)return;
  const source=physicalProphecy(s,prophecyIds[index]!);if(!source)return;
  const ids=s.players.filter(p=>p.id!==n.owner.id&&p.status==='active').map(p=>p.id);
  if(!ids.length)return;
  return {id:cycle.triggerEventId+':'+index,controllerId:n.owner.id,context:{controllerId:n.owner.id,sourceCardId:source.instanceId,abilityId:abilityIds[index]!,variables:{},selections:{}},
    target:{id:RANI_PREDICTION_TARGET,type:'player',label:index===0?'天从人愿：选择对手':'一语成谶：选择对手',visibility:'private_to_controller',count:{min:1,max:1}},candidates:ids,min:1,max:1,remainingEffects:[]};
}
/** Both real triggers choose the same two physical prophecy cards; no duplicate grant. */
export function beginRaniPredictions(s:GameState,triggerId:string,kind:'round-four'|'research'):boolean {
  const n=kind==='research'?researchSource(s):raniAstrologySource(s);if(!n||n.r.pendingDecision)return false;
  const ability=kind==='research'?'rani.research':ASTROLOGY;
  if(doEventsOfType(n.r.events,CYCLE).some(e=>e.triggerEventId===triggerId))return false;
  for(const id of prophecyIds){
    if(!physicalProphecy(s,id)&&(!commitOwnedMasterSkillDefinitionReturn(s,n.owner.id,n.source.instanceId,ability,id,clearTransientCardTransformStateCore,n.owner.id)||!physicalProphecy(s,id)))throw Error('Native Rani prophecy grant failed');
  }
  n.r.events.push({type:CYCLE,playerId:n.owner.id,sourceCardId:n.source.instanceId,abilityId:ability,visibility:n.owner.id,roundNumber:s.round.roundNumber,triggerEventId:triggerId,details:{kind}});
  const d=raniPredictionDecision(s);if(d)n.r.pendingDecision=d;return !!d;
}
export function validRaniPredictionDecision(s:GameState,d:PendingDecision):boolean{return exact(raniPredictionDecision(s),d);}
export function chooseRaniPrediction(s:GameState,d:PendingDecision,selected:readonly string[]):boolean {
  if(!validRaniPredictionDecision(s,d)||selected.length!==1||!d.candidates.includes(selected[0]!))return false;
  const n=raniAstrologySource(s,false)!,cycle=doEventsOfType(n.r.events,CYCLE).slice(-1)[0]!;
  n.r.events.push({type:CHOICE,playerId:n.owner.id,sourceCardId:d.context.sourceCardId,abilityId:d.context.abilityId,visibility:n.owner.id,roundNumber:s.round.roundNumber,triggerEventId:cycle.triggerEventId!,details:{target:selected[0]}});
  delete n.r.pendingDecision;const next=raniPredictionDecision(s);if(next)n.r.pendingDecision=next;return true;
}
/** Only the authoritative, post-rescue standard elimination command calls this. */
export function settleRaniEliminationBatch(s:GameState,planned:readonly string[],eliminated:readonly string[],commit:(actor:string,amount:number,sourceId:string,abilityId:string,batchId:string)=>void):void {
  const n=raniAstrologySource(s,false);if(!n||!planned.length)return;
  const batchId='rani-elimination:'+s.round.roundNumber+':'+nativeRoundAttempt(s);
  const previous=doEventsOfType(n.r.events,BATCH);
  if(previous.some(e=>e.triggerEventId===batchId))return;
  const first=!previous.some(e=>((readArray(e.details?.eliminated) as string[]|undefined)?.length??0)>0);
  n.r.events.push({type:BATCH,playerId:n.owner.id,sourceCardId:n.source.instanceId,abilityId:ASTROLOGY,visibility:n.owner.id,roundNumber:s.round.roundNumber,triggerEventId:batchId,details:{planned:JSON.stringify(planned),eliminated:JSON.stringify(eliminated)}});
  if(n.owner.status!=='active'||n.owner.masterCardId!==RANI||n.r.preventEffects)return;
  const cycle=doEventsOfType(n.r.events,CYCLE).slice(-1)[0];if(!cycle?.triggerEventId)return;
  const choices=doEventsOfType(n.r.events,CHOICE).filter(e=>e.triggerEventId===cycle.triggerEventId);
  for(let index=0;index<2;index++){
    const source=physicalProphecy(s,prophecyIds[index]!);const choice=choices.find(e=>e.sourceCardId===source?.instanceId&&e.abilityId===abilityIds[index]);
    if(!source||!isActiveAbilitySource(s,source.instanceId)||!choice?.details?.target)continue;
    const target=choice.details.target;
    const amount=index===0&&s.players.some(p=>p.id===target&&p.status==='active')?2:index===1&&first&&eliminated.includes(target)?6:0;
    if(!amount)continue;
    commit(n.owner.id,amount,source.instanceId,abilityIds[index]!,batchId);
    n.r.events.push({type:REWARD,playerId:n.owner.id,sourceCardId:source.instanceId,abilityId:abilityIds[index]!,visibility:n.owner.id,roundNumber:s.round.roundNumber,triggerEventId:batchId,details:{target,amount:String(amount)}});
  }
}

export const RANI_EVENT_TARGET='rani-research-event';
const EVENT_OFFER='rani_research_event_offer',EVENT_CHOICE='rani_research_event_choice';
function researchSource(s:GameState){
  const n=raniAstrologySource(s,false);if(!n)return;
  const source=liveGrantedMasterSource(s,n.owner.id,RANI_RESEARCH,a=>isRaniNativeMarker(a,RANI_RESEARCH));
  return source?{...n,source}:undefined;
}
function eventDecisionId(s:GameState,slot:number):string{return 'rani-event:'+s.round.roundNumber+':'+nativeRoundAttempt(s)+':'+slot;}
function openingSlot(s:GameState):number|undefined {
  const opening=(s as GameState & {modeState?:{roundOpening?:{nextEvent?:number}}}).modeState?.roundOpening;
  return opening?.nextEvent;
}
function researchEventFact(e:SafeEvent,n:NonNullable<ReturnType<typeof researchSource>>):boolean{
  return e.sourceCardId===n.source.instanceId&&e.playerId===n.owner.id&&e.abilityId==='rani.research'&&e.visibility===n.owner.id;
}
export function raniEventDecision(s:GameState,slot=openingSlot(s)):PendingDecision|undefined{
  const n=researchSource(s);
  if(!n||slot===undefined||!isClimaxRound(s)||s.round.activePhase!=='round_start')return;
  const id=eventDecisionId(s,slot);
  const offers=doEventsOfType(n.r.events,EVENT_OFFER).filter(e=>e.triggerEventId===id);
  const options=listEventRuleCandidates(s,n.r.pack,['event_deck']);
  if(offers.length!==1||!researchEventFact(offers[0]!,n)||offers[0]!.roundNumber!==s.round.roundNumber||
    doEventsOfType(n.r.events,EVENT_CHOICE).some(e=>e.triggerEventId===id)||!options.length||
    !exact(readArray(offers[0]!.details?.candidates),options))return;
  const ids=options.map(x=>x.token);
  return {id,controllerId:n.owner.id,context:{controllerId:n.owner.id,sourceCardId:n.source.instanceId,abilityId:'rani.research',variables:{},selections:{}},
    target:{id:RANI_EVENT_TARGET,type:'choice',label:'阿特拉斯院科研：选择一张事件牌',visibility:'private_to_controller',options:options.map(x=>({id:x.token,label:n.r.pack.eventCatalog?.[x.eventCardId]?.name??x.eventCardId})),count:{min:1,max:1}},
    candidates:ids,min:1,max:1,remainingEffects:[]};
}
export function offerRaniEvent(s:GameState,slot:number,locationId:string,visibility:'public'|'hidden'):boolean {
  const n=researchSource(s);
  if(!n||!isClimaxRound(s)||!s.eventDeck?.length||n.r.pendingDecision)return false;
  const id=eventDecisionId(s,slot);
  if(doEventsOfType(n.r.events,EVENT_CHOICE).some(e=>e.triggerEventId===id))return false;
  const options=listEventRuleCandidates(s,n.r.pack,['event_deck']);
  if(!options.length)return false;
  n.r.events.push({type:EVENT_OFFER,playerId:n.owner.id,sourceCardId:n.source.instanceId,abilityId:'rani.research',visibility:n.owner.id,roundNumber:s.round.roundNumber,triggerEventId:id,details:{candidates:JSON.stringify(options),locationId,visibility}});
  const d=raniEventDecision(s,slot);if(!d)throw Error('Rani event offer cannot be authenticated');n.r.pendingDecision=d;return true;
}
export function validRaniEventDecision(s:GameState,d:PendingDecision):boolean{return exact(raniEventDecision(s),d);}
export function raniEventOfferMatchesSlot(s:GameState,slot:number,locationId:string,visibility:'public'|'hidden'):boolean{
  const r=s.abilityRuntime;
  const offers=r?doEventsOfType(r.events,EVENT_OFFER).filter(e=>e.triggerEventId===eventDecisionId(s,slot)):[];
  return offers.length===1&&offers[0]!.details?.locationId===locationId&&offers[0]!.details?.visibility===visibility;
}

export function chooseRaniEvent(s:GameState,d:PendingDecision,selected:readonly string[]):boolean{
  if(!validRaniEventDecision(s,d)||selected.length!==1||!d.candidates.includes(selected[0]!))return false;
  const n=researchSource(s)!;
  const option=listEventRuleCandidates(s,n.r.pack,['event_deck']).find(c=>c.token===selected[0]);
  if(!option)return false;
  const index=Number(option.token.split(':')[2]);
  const draw=splicePhysicalEventDeck(s,index,1)[0];if(!draw||draw.eventCardId!==option.eventCardId||draw.ruleInstanceId!==option.ruleInstanceId)throw Error('Rani physical event diverged');
  n.r.eventRuleZoneRevision++;
  n.r.events.push({type:EVENT_CHOICE,playerId:n.owner.id,sourceCardId:n.source.instanceId,abilityId:'rani.research',visibility:n.owner.id,roundNumber:s.round.roundNumber,triggerEventId:d.id,details:{token:option.token,eventCardId:draw.eventCardId,ruleInstanceId:draw.ruleInstanceId}});
  delete n.r.pendingDecision;return true;
}
export function resolvedRaniEvent(s:GameState,slot:number):(PhysicalDeckEvent&{selectionId:string})|undefined{
  const native=raniAstrologySource(s,false);if(!native)return;
  const source=historicalGrantedMasterSource(s,native.owner.id,RANI_RESEARCH,a=>isRaniNativeMarker(a,RANI_RESEARCH));if(!source)return;
  const n={...native,source};
  const id=eventDecisionId(s,slot),choices=doEventsOfType(n.r.events,EVENT_CHOICE).filter(e=>e.triggerEventId===id);
  if(choices.length!==1||!researchEventFact(choices[0]!,n)||choices[0]!.roundNumber!==s.round.roundNumber)return;
  const details=choices[0]!.details;if(!details?.eventCardId)return;
  return {selectionId:id,eventCardId:details.eventCardId,...(details.ruleInstanceId?{ruleInstanceId:details.ruleInstanceId}:{})};
}


function exactPlayers(value:unknown,s:GameState):value is string[]{
  return Array.isArray(value)&&new Set(value).size===value.length&&value.every(id=>typeof id==='string'&&s.players.some(p=>p.id===id));
}
/** Exact Rani-native state witnesses are validated in signed snapshots, independently of today's live eligibility. */
export function validRaniHistoryForRestore(s:GameState):boolean{
  const r=s.abilityRuntime;if(!r)return true;
  const kinds=[INIT,OFFER,SWAP,CYCLE,CHOICE,BATCH,REWARD,EVENT_OFFER,EVENT_CHOICE];
  const all=doEventsOfTypesInOrder(r.events,kinds);
  const n=raniAstrologySource(s,false);
  if(!n)return all.length===0;
  if(!raniSituationPool(s))return false;
  const unclosedSituations=doEventsOfType(r.events,OFFER).filter(e=>!doEventsOfType(r.events,SWAP).some(sw=>sw.triggerEventId===e.triggerEventId));
  if(unclosedSituations.length>1||unclosedSituations.length===1&&(r.pendingDecision?.target.id!==RANI_SITUATION_TARGET||r.pendingDecision.id!==unclosedSituations[0]!.triggerEventId))return false;
  const allCycles=doEventsOfType(r.events,CYCLE);
  const cycleIds=new Set<string>();let previous:SafeEvent|undefined;
  const choices=doEventsOfType(r.events,CHOICE);
  const validTargets=new Set(s.players.filter(p=>p.id!==n.owner.id).map(p=>p.id));
  const historicalGrant=historicalGrantedMasterSource(s,n.owner.id,RANI_RESEARCH,a=>isRaniNativeMarker(a,RANI_RESEARCH));
  for(const cycle of allCycles){
    if(!cycle.triggerEventId||cycleIds.has(cycle.triggerEventId)||cycle.playerId!==n.owner.id||cycle.visibility!==n.owner.id||
      !Number.isSafeInteger(cycle.roundNumber)||cycle.roundNumber!<1||cycle.roundNumber!>s.round.roundNumber)return false;
    if(cycle.details?.kind==='round-four'){
      if(cycle.roundNumber!==4||cycle.triggerEventId!=='rani-round-four:4'||!sourceFact(cycle,n.source.instanceId,n.owner.id))return false;
    }else if(cycle.details?.kind==='research'){
      if(!historicalGrant||cycle.sourceCardId!==historicalGrant.instanceId||cycle.abilityId!=='rani.research'||!cycle.triggerEventId.startsWith('master-ascension-unlocked')||
        !r.processedEvents.includes(cycle.triggerEventId))return false;
    }else return false;
    if(previous&&choices.filter(e=>e.triggerEventId===previous!.triggerEventId).length!==2)return false;
    previous=cycle;cycleIds.add(cycle.triggerEventId);
    const cs=choices.filter(e=>e.triggerEventId===cycle.triggerEventId);
    if(cs.length>2)return false;
    for(const [index,e] of cs.entries()){
      const source=physicalProphecy(s,prophecyIds[index]!);
      if(!source||e.sourceCardId!==source.instanceId||e.playerId!==n.owner.id||e.abilityId!==abilityIds[index]||
        e.visibility!==n.owner.id||e.roundNumber!==cycle.roundNumber||r.events.indexOf(e)<=r.events.indexOf(cycle)||!validTargets.has(e.details?.target??''))return false;
    }
  }
  const nativeProphecies=s.cards.filter(c=>prophecyIds.includes(c.definitionId)&&c.ownerPlayerId===n.owner.id);
  if(nativeProphecies.length!==0&&nativeProphecies.length!==2)return false;
  if((nativeProphecies.length===2)!==(allCycles.length>0))return false;
  if(nativeProphecies.length===2){
    const first=allCycles[0]!;
    for(const definitionId of prophecyIds){
      const source=physicalProphecy(s,definitionId);
      if(!source||source.generatedBy!==first.sourceCardId)return false;
      const grants=doEventsOfType(r.events,'card_created').filter(e=>e.cardInstanceId===source.instanceId&&e.sourceCardId===first.sourceCardId&&e.abilityId===first.abilityId);
      if(grants.length!==1||r.events.indexOf(grants[0]!)>=r.events.indexOf(first))return false;
    }
  }
  if(choices.some(e=>!cycleIds.has(e.triggerEventId??'')))return false;
  if(previous&&choices.filter(e=>e.triggerEventId===previous!.triggerEventId).length!==2&&r.pendingDecision?.target.id!==RANI_PREDICTION_TARGET)return false;
  const batches=new Map<string,SafeEvent>();const rewards=new Set<string>();
  for(const e of doEventsOfTypesInOrder(r.events,[BATCH,REWARD])){
    if(!e.triggerEventId||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!>s.round.roundNumber)return false;
    if(e.type===BATCH){
      const planned=readArray(e.details?.planned),eliminated=readArray(e.details?.eliminated);
      if(!sourceFact(e,n.source.instanceId,n.owner.id)||batches.has(e.triggerEventId)||
        e.triggerEventId!=='rani-elimination:'+e.roundNumber+':'+nativeRoundAttempt(s,e.roundNumber,r.events.indexOf(e))||
        !exactPlayers(planned,s)||!planned.length||!exactPlayers(eliminated,s)||eliminated.some(id=>!planned.includes(id)))return false;
      if(eliminated.some(id=>!r.processedEvents.includes('any-player-eliminated:'+e.roundNumber+':'+id)))return false;
      batches.set(e.triggerEventId,e);
    }else{
      const batch=batches.get(e.triggerEventId),key=e.triggerEventId+':'+e.abilityId,index=abilityIds.indexOf(e.abilityId??'');
      const source=physicalProphecy(s,prophecyIds[index]!);
      const cycle=allCycles.filter(c=>r.events.indexOf(c)<r.events.indexOf(batch!)).slice(-1)[0];
      const choice=cycle&&choices.find(c=>c.triggerEventId===cycle.triggerEventId&&c.abilityId===e.abilityId);
      if(!batch||!source||!choice||r.events.indexOf(choice)>r.events.indexOf(batch)||rewards.has(key)||e.roundNumber!==batch.roundNumber||e.playerId!==n.owner.id||e.visibility!==n.owner.id||
        e.sourceCardId!==source.instanceId||e.details?.target!==choice.details?.target||e.details?.amount!==String(index===0?2:6))return false;
      const target=choice.details!.target!,eliminatedThroughBatch=[...batches.values()].flatMap(row=>readArray(row.details?.eliminated) as string[]),
        currentEliminated=readArray(batch.details?.eliminated) as string[];
      if(index===0&&eliminatedThroughBatch.includes(target)||index===1&&(!currentEliminated.includes(target)||[...batches.values()].find(row=>(readArray(row.details?.eliminated) as string[]).length>0)!==batch))return false;
      const proof=doEventsOfTypesInOrder(r.events,['victory_points_adjusted','victory_points_committed']).filter(row=>row.triggerEventId===e.triggerEventId&&row.sourceCardId===source.instanceId&&row.abilityId===e.abilityId&&row.playerId===n.owner.id&&row.resource==='victory_points'&&row.requestedDelta===(index===0?2:6));
      if(proof.length!==1||r.events.indexOf(proof[0]!)<=r.events.indexOf(batch)||r.events.indexOf(proof[0]!)>=r.events.indexOf(e))return false;
      rewards.add(key);
    }
  }
  // Reverse direction: a native actual VP write is not authentic without its one corresponding private completion.
  for(const proof of doEventsOfTypesInOrder(r.events,['victory_points_adjusted','victory_points_committed'])){
    const index=abilityIds.indexOf(proof.abilityId??'');
    if(index===-1)continue;
    const source=physicalProphecy(s,prophecyIds[index]!);
    if(source&&proof.sourceCardId===source.instanceId&&proof.playerId===n.owner.id&&proof.resource==='victory_points'&&
      (!proof.triggerEventId||!rewards.has(proof.triggerEventId+':'+proof.abilityId)))return false;
  }
  const eventOffers=new Map<string,SafeEvent>();const consumed=new Set<string>();
  for(const e of doEventsOfTypesInOrder(r.events,[EVENT_OFFER,EVENT_CHOICE])){
    if(!historicalGrant||e.sourceCardId!==historicalGrant.instanceId||e.playerId!==n.owner.id||e.abilityId!=='rani.research'||e.visibility!==n.owner.id||
      !Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||!e.triggerEventId?.startsWith('rani-event:'+e.roundNumber+':'+nativeRoundAttempt(s,e.roundNumber,r.events.indexOf(e))+':'))return false;
    if(e.type===EVENT_OFFER){
      if(eventOffers.has(e.triggerEventId)||!Array.isArray(readArray(e.details?.candidates))||!e.details?.locationId||!['public','hidden'].includes(e.details?.visibility??''))return false;
      eventOffers.set(e.triggerEventId,e);
    }else{
      const offer=eventOffers.get(e.triggerEventId);
      const offered=readArray(offer?.details?.candidates);
      if(!offer||consumed.has(e.triggerEventId)||!Array.isArray(offered)||!offered.some(x=>x&&typeof x==='object'&&x.token===e.details?.token&&x.eventCardId===e.details?.eventCardId&&x.ruleInstanceId===e.details?.ruleInstanceId))return false;
      consumed.add(e.triggerEventId);
    }
  }
  const outstanding=[...eventOffers.keys()].filter(id=>!consumed.has(id));
  if(outstanding.length>1||outstanding.length===1&&(r.pendingDecision?.target.id!==RANI_EVENT_TARGET||r.pendingDecision.id!==outstanding[0]))return false;
  const pending=r.pendingDecision;
  if(pending?.target.id===RANI_PREDICTION_TARGET&&!validRaniPredictionDecision(s,pending))return false;
  if(pending?.target.id===RANI_SITUATION_TARGET&&!validRaniSituationDecision(s,pending))return false;
  if(pending?.target.id===RANI_EVENT_TARGET&&!validRaniEventDecision(s,pending))return false;
  return true;
}


/** Cross-check the private native history against the actual session's public round settlement and setup seed. */
export function validRaniSessionHistory(s:GameState,logs:readonly {type:string;round:number;message:string;payload?:Record<string,unknown>}[],initial?:readonly string[]):boolean{
  const n=raniAstrologySource(s,false);if(!n)return true;
  const receipt=doEventsOfType(n.r.events,INIT)[0];
  if(initial&&!exact(readArray(receipt?.details?.pool),initial))return false;
  const cycles=doEventsOfType(n.r.events,CYCLE);
  const fourth=logs.filter(e=>e.type==='standard_round_end_resolved'&&e.round===4);
  const fourthCycle=cycles.some(e=>e.details?.kind==='round-four');
  if(fourth.length>1||fourthCycle!==fourth.some(e=>e.payload?.raniRoundFourPredictionRequired===true)||
    fourth.some(e=>typeof e.payload?.raniRoundFourPredictionRequired!=='boolean'))return false;
  const choices=doEventsOfType(n.r.events,EVENT_CHOICE),offers=doEventsOfType(n.r.events,EVENT_OFFER);
  const draws=logs.filter(e=>e.type==='event_drawn'&&typeof e.payload?.raniSelectionId==='string');
  const placements=logs.filter(e=>e.type==='event_placed'&&typeof e.payload?.raniSelectionId==='string');
  if(draws.length!==choices.length||draws.some(e=>!choices.some(c=>c.triggerEventId===e.payload?.raniSelectionId)))return false;
  for(const choice of choices){
    const offer=offers.find(e=>e.triggerEventId===choice.triggerEventId);
    const drawn=draws.filter(e=>e.payload?.raniSelectionId===choice.triggerEventId);
    const placed=placements.filter(e=>e.payload?.raniSelectionId===choice.triggerEventId);
    if(!offer||drawn.length!==1||drawn[0]!.round!==choice.roundNumber||drawn[0]!.message!==choice.details?.eventCardId||
      drawn[0]!.payload?.raniRuleInstanceId!==choice.details?.ruleInstanceId||placed.length>1)return false;
    if(!placed.length){
      const active=(s as GameState & {modeState?:{matchReveal?:{kind?:string;originalId?:string;locationId?:string;round?:number}}}).modeState?.matchReveal;
      if(!active||active.kind!=='event'||active.round!==choice.roundNumber||active.originalId!==choice.details?.eventCardId||active.locationId!==offer.details?.locationId)return false;
      continue;
    }
    const row=placed[0]!,physical=row.payload?.placement as {eventCardId?:string;locationId?:string;visibility?:{scope?:string};ruleInstanceId?:string}|undefined;
    const replacement=row.payload?.raniChaldeasRevealId;
    if(row.round!==choice.roundNumber||!physical||physical.locationId!==offer.details?.locationId||
      physical.visibility?.scope!==(offer.details?.visibility==='public'?'public':'hidden_until_trigger'))return false;
    if(replacement!==undefined){
      if(typeof replacement!=='string'||!replacement.startsWith('chaldeas-reveal:'+row.round+':')||!n.r.processedEvents.includes(replacement)||physical.visibility?.scope!=='public')return false;
    }else if(physical.eventCardId!==choice.details?.eventCardId||choice.details?.ruleInstanceId!==undefined&&physical.ruleInstanceId!==choice.details.ruleInstanceId)return false;
  }
  if(placements.some(e=>!choices.some(c=>c.triggerEventId===e.payload?.raniSelectionId)))return false;
  const batches=doEventsOfType(n.r.events,BATCH);
  for(const batch of batches){
    const rows=logs.filter(e=>e.type==='standard_round_end_resolved'&&e.round===batch.roundNumber);
    if(rows.length!==1||!exact(readArray(batch.details?.planned),rows[0]!.payload?.raniPlannedEliminationIds)||
      !exact(readArray(batch.details?.eliminated),rows[0]!.payload?.eliminatedPlayerIds))return false;
  }
  return logs.filter(e=>e.type==='standard_round_end_resolved'&&Array.isArray(e.payload?.raniPlannedEliminationIds)&&e.payload.raniPlannedEliminationIds.length>0)
    .every(e=>batches.some(batch=>batch.roundNumber===e.round));
}

import type { GameState } from '../schema/game';
import { appendProcessedKey, doEventsOfType, doSomeEventOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import type { AbilityEvent, SafeEvent } from './types';
import { dropWitchEventBoost } from './witch-paid-event-power';
import type { CardInstance } from '../schema/card';
import { isActiveCardSource } from '../core/card-source-state';
import { twelveLaborsRetentionGrantFor } from './timed-attack-retention';
import { isHistoricalAmakusaCopiedSource } from './amakusa-linked-copy';
import { SHINJI_BOOK, SHINJI_BOOK_ABILITY, shinjiBookDoneKey } from './shinji-book-identity';

export const ATTACK_ENTRY_RECEIPT_PREFIX = 'neutral-attack-entry:';
type EntryKind = 'join' | 'activate';
const key = (kind:EntryKind,card:CardInstance) =>
  ATTACK_ENTRY_RECEIPT_PREFIX + JSON.stringify([kind,card.instanceId,card.definitionId,card.controllerPlayerId]);

/** Twelve Labors is settled from durable physical facts after the per-round
 * common attack-entry keys expire. This records only a genuine committed entry. */
export function recordTwelveLaborsAttackEntry(state:GameState,card:CardInstance,kind:EntryKind|'play'):void {
  const runtime=state.abilityRuntime;
  if(!runtime||card.zone!=='attack_area'||!/^servant\.herc\.skill\.sc-herc-[123]$/.test(card.definitionId))return;
  const temporary=runtime.cardState[card.instanceId]?.temporaryAttack;
  runtime.events.push({type:'twelve_labors_attack_entered',sourceCardId:card.instanceId,cardInstanceId:card.instanceId,
    controllerId:card.controllerPlayerId,playerId:card.controllerPlayerId,roundNumber:state.round.roundNumber,
    toZone:'attack_area',visibility:card.controllerPlayerId,details:{definitionId:card.definitionId,ownerId:card.ownerPlayerId,kind,
      ...(Number.isSafeInteger(runtime.cardState[card.instanceId]?.playedAtSequence)?{playSequence:String(runtime.cardState[card.instanceId]!.playedAtSequence)}:{}),
      ...(temporary?.copiedFrom?{copiedFrom:temporary.copiedFrom,producerId:temporary.sourceCardId}: {})}});
}
/** Read actual entry / uninterrupted retention witnesses in chronological order. */
export function twelveLaborsHistoricalAttackEntry(state:GameState,card:Pick<CardInstance,'instanceId'|'definitionId'|'controllerPlayerId'>,
  round:number,before=state.abilityRuntime?.events.length??0):SafeEvent|undefined {
  const events=state.abilityRuntime?.events??[];
  const matches=(e:SafeEvent)=>e.type==='twelve_labors_attack_entered'&&e.sourceCardId===card.instanceId&&
    e.cardInstanceId===card.instanceId&&e.controllerId===card.controllerPlayerId&&e.playerId===card.controllerPlayerId&&
    e.details?.definitionId===card.definitionId&&e.toZone==='attack_area';
  let prior:SafeEvent|undefined;
  for(let i=0;i<before;i++){
    const e=events[i]!;
    if((e.cardInstanceId===card.instanceId&&(e.toZone==='removed_from_game'||e.fromZone==='removed_from_game'||
         e.type==='twelve_labors_attack_exited'||e.type==='opponent_card_closed'||e.type==='opponent_card_closed_to_one'))||
        (e.sourceCardId===card.instanceId&&e.type==='attack_closed'))prior=undefined;
    if(!matches(e)||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!>round)continue;
    if(['play','join','activate'].includes(e.details?.kind??'')&&Number.isSafeInteger(e.roundNumber))prior=e;
    else if(e.details?.kind==='retained'){
      if(!prior||!prior.roundNumber||e.roundNumber!==prior.roundNumber+1||e.details?.retainedFromRound!==String(prior.roundNumber)||
          prior.details?.ownerId!==e.details?.ownerId||prior.details?.copiedFrom||e.details?.copiedFrom||
          !e.details?.grantMarkerId||twelveLaborsRetentionGrantFor(state,card,prior.roundNumber,i)?.details?.markerId!==e.details.grantMarkerId) prior=undefined;
      else prior=e;
    }
  }
  return prior?.roundNumber===round?prior:undefined;
}

/** Only the successful existing cleanup retention branch calls this; never
 * arm new retention or change attack state, or extend a temporary copy. */
export function recordTwelveLaborsAttackRetention(state:GameState,card:CardInstance):void {
  const runtime=state.abilityRuntime;
  if(!runtime||!/^servant\.herc\.skill\.sc-herc-[123]$/.test(card.definitionId)||card.zone!=='attack_area'||
      !isActiveCardSource(state,card.instanceId)||runtime.cardState[card.instanceId]?.temporaryAttack)return;
  const round=state.round.roundNumber;
  if(!hasTwelveLaborsLiveAttackEntry(state,card))return;
  const grant=twelveLaborsRetentionGrantFor(state,card,round,runtime.events.length,true);if(!grant?.details?.markerId)return;
  if(runtime.events.some(e=>e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===card.instanceId&&
      e.details?.kind==='retained'&&e.roundNumber===round+1))return;
  runtime.events.push({type:'twelve_labors_attack_entered',sourceCardId:card.instanceId,cardInstanceId:card.instanceId,
    controllerId:card.controllerPlayerId,playerId:card.controllerPlayerId,roundNumber:round+1,toZone:'attack_area',
    visibility:card.controllerPlayerId,details:{definitionId:card.definitionId,ownerId:card.ownerPlayerId,kind:'retained',retainedFromRound:String(round),grantMarkerId:grant.details.markerId}});
}

export function hasTwelveLaborsLiveAttackEntry(state:GameState,card:CardInstance):boolean {
  if(card.zone!=='attack_area'||!isActiveCardSource(state,card.instanceId))return false;
  const entry=twelveLaborsHistoricalAttackEntry(state,card,state.round.roundNumber);
  return !!entry&&(hasCurrentRoundAttackEntry(state,card,true)||entry.details?.kind==='retained'&&
    twelveLaborsRetentionGrantFor(state,card,state.round.roundNumber-1,state.abilityRuntime!.events.length,true)?.details?.markerId===entry.details.grantMarkerId);
}
/** Only actual removal from the attack zone can invalidate its prior entry. */
export function recordTwelveLaborsAttackExit(state:GameState,card:CardInstance,fromZone:string):void {
  if(!state.abilityRuntime||!/^servant\.herc\.skill\.sc-herc-[123]$/.test(card.definitionId)||fromZone!=='attack_area'||card.zone==='attack_area')return;
  state.abilityRuntime.events.push({type:'twelve_labors_attack_exited',cardInstanceId:card.instanceId,sourceCardId:card.instanceId,
    controllerId:card.controllerPlayerId,playerId:card.ownerPlayerId,roundNumber:state.round.roundNumber,fromZone,toZone:card.zone,
    visibility:card.ownerPlayerId,details:{definitionId:card.definitionId}});
}

/** A retained receipt must be linked to its actual grant even before a loss;
 * each still-active card must also prove its live entry at the restored round. */
export function validTwelveLaborsAttackHistoryForRestore(state:GameState):boolean {
  const r=state.abilityRuntime;if(!r)return true;
  const events=r.events;
  for(let i=0;i<events.length;i++){
    const e=events[i]!;
    if(e.type==='twelve_labors_attack_entered'&&e.details?.kind!=='retained'){
      const d=e.details;
      if(!d||!/^servant\.herc\.skill\.sc-herc-[123]$/.test(d.definitionId??'')||!['join','activate','play'].includes(d.kind??'')||
          !e.cardInstanceId||e.sourceCardId!==e.cardInstanceId||!e.controllerId||e.controllerId!==e.playerId||
          e.visibility!==e.controllerId||e.toZone!=='attack_area'||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||
          e.roundNumber!>state.round.roundNumber||!state.players.some(p=>p.id===e.controllerId)||!state.players.some(p=>p.id===d.ownerId)||
          Object.keys(d).some(k=>!['definitionId','ownerId','kind','playSequence','copiedFrom','producerId'].includes(k))||
          (d.playSequence!==undefined&&(!Number.isSafeInteger(Number(d.playSequence))||Number(d.playSequence)<1||String(Number(d.playSequence))!==d.playSequence))||
          ((d.copiedFrom===undefined)!==(d.producerId===undefined)))return false;
      const actual=state.cards.find(c=>c.instanceId===e.cardInstanceId);
      if(actual){
        if(actual.definitionId!==d.definitionId||actual.ownerPlayerId!==d.ownerId)return false;
        if(e.roundNumber===state.round.roundNumber&&actual.zone==='attack_area'&&isActiveCardSource(state,actual.instanceId)&&
            !hasCurrentRoundAttackEntry(state,{...actual,controllerPlayerId:e.controllerId},true))return false;
      } else if(!/^temporary-attack-[1-9][0-9]*$/.test(e.cardInstanceId)||!events.slice(i+1).some(p=>
          p.type==='temporary_attack_dissolved'&&p.sourceCardId===e.cardInstanceId&&p.details?.definitionId===d.definitionId&&
          p.details?.ownerPlayerId===d.ownerId))return false;
      continue;
    }
    if(e.type!=='twelve_labors_retention_granted'&&!(e.type==='twelve_labors_attack_entered'&&e.details?.kind==='retained'))continue;
    const card=state.cards.find(c=>c.instanceId===e.cardInstanceId&&c.definitionId===e.details?.definitionId);
    if(!card||!e.controllerId||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1)return false;
    const identity={instanceId:card.instanceId,definitionId:card.definitionId,controllerPlayerId:e.controllerId};
    if(e.type==='twelve_labors_retention_granted'){
      if(e.roundNumber!>state.round.roundNumber||twelveLaborsRetentionGrantFor(state,identity,e.roundNumber!)!==e)return false;
    } else if(e.roundNumber!>state.round.roundNumber+1||
        twelveLaborsHistoricalAttackEntry(state,identity,e.roundNumber!,i+1)!==e||
        events.slice(0,i).some(p=>p.type==='twelve_labors_attack_entered'&&p.details?.kind==='retained'&&p.cardInstanceId===e.cardInstanceId&&p.roundNumber===e.roundNumber))return false;
  }
  return state.cards.every(card=>{
    if(!/^servant\.herc\.skill\.sc-herc-[123]$/.test(card.definitionId)||card.zone!=='attack_area'||!isActiveCardSource(state,card.instanceId))return true;
    const currentRound=state.round.roundNumber;
    const current=twelveLaborsHistoricalAttackEntry(state,card,currentRound);
    const shared=hasCurrentRoundAttackEntry(state,card,true);
    const playedRound=r.cardState[card.instanceId]?.playedRound;
    // Historical control can change independently of entry (e.g. an already played
    // transferred entity); missing current authority never qualifies for its trigger.
    // When any current-entry evidence exists, both it and the shared fact must agree.
    if(current||shared||(playedRound!==undefined&&playedRound<currentRound))return hasTwelveLaborsLiveAttackEntry(state,card);
    // A real same-round entry under a previous controller can survive a transfer,
    // but it grants no active trigger to the new controller. Raw active never suffices.
    return events.some(e=>e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===card.instanceId&&e.roundNumber===currentRound&&
      e.controllerId!==card.controllerPlayerId&&!!e.controllerId&&hasCurrentRoundAttackEntry(state,{...card,controllerPlayerId:e.controllerId},true));
  });
}
/** Write only at an explicit successful join or activation, never at cleanup/relocation or projection. */
function recordAttackEntry(state:GameState,card:CardInstance,kind:EntryKind):void {
  const runtime=state.abilityRuntime;
  if (!runtime || card.zone!=='attack_area') return;
  recordTwelveLaborsAttackEntry(state,card,kind);
  if(!Object.keys(runtime.pack.eventRules??{}).length)return;
  dropWitchEventBoost(state,{attack:card.instanceId});
  runtime.abilityUsage[key(kind,card)]=state.round.roundNumber;
}

export function recordAttackActivation(state:GameState, card:CardInstance):void {
  recordAttackEntry(state,card,'activate');
}

/** Eligibility, costs, visibility and post-join effects belong to the original rule.
 * An existing mover may perform source-zone cleanup; special pools have their own prerequisites. */
type JoinOrigin = {sourceCardId:string;abilityId:string};
type AttackMover = (state:GameState,id:string,zone:'attack_area',origin?:JoinOrigin)=>number;
export function joinAttackArea(state:GameState, card:CardInstance,
  options:{controllerId?:string; move?:AttackMover; origin?:JoinOrigin}={}):number {
  if (card.zone==='attack_area' || !state.cards.includes(card) ||
      (options.controllerId!==undefined && !state.players.some(player=>player.id===options.controllerId))) return 0;
  if (options.move) {
    const {ownerPlayerId,controllerPlayerId,definitionId,instanceId}=card;
    const moved=options.move(state,instanceId,'attack_area',options.origin);
    if (!moved && (card as CardInstance).zone!=='attack_area') return 0;
    if (moved!==1 || state.cards.find(c=>c.instanceId===instanceId)!==card ||
        card.instanceId!==instanceId || card.definitionId!==definitionId || card.ownerPlayerId!==ownerPlayerId ||
        card.controllerPlayerId!==controllerPlayerId) throw new Error('Attack join mover changed physical identity or control');
    if ((card as CardInstance).zone!=='attack_area') throw new Error('Attack join mover did not enter the attack area');
  } else card.zone='attack_area';
  if (options.controllerId!==undefined) card.controllerPlayerId=options.controllerId;
  recordAttackEntry(state,card,'join');
  return 1;
}

/** A newly generated physical entity enters directly; never replay an existing entity's creation. */
export function joinGeneratedAttack(state:GameState, card:CardInstance):void {
  if (!card.generatedBy || !state.cards.some(c=>c.instanceId===card.generatedBy) || card.zone!=='attack_area' ||
      state.cards.some(c=>c.instanceId===card.instanceId))
    throw new Error('Invalid generated attack entry');
  state.cards.push(card);
  recordAttackEntry(state,card,'join');
}

export function hasCurrentRoundAttackEntry(state:GameState, card:CardInstance, allowActivation:boolean):boolean {
  const runtime=state.abilityRuntime;
  if (!runtime) return false;
  const round=state.round.roundNumber;
  return runtime.attackPlayFacts?.some(f=>f.round===round&&f.instanceId===card.instanceId&&
    f.definitionId===card.definitionId&&f.playerId===card.controllerPlayerId)===true ||
    runtime.abilityUsage[key('join',card)]===round ||
    allowActivation&&runtime.abilityUsage[key('activate',card)]===round;
}
// Native X costs are bound at formal play, never inferred from live cardState.
function printXRange(definitionId:unknown, amount:unknown):boolean {
  if(typeof amount!=='number'||!Number.isSafeInteger(amount))return false;
  if(definitionId==='servant.gil.skill.sc-gil-2')return amount>=0&&amount<=3;
  if(definitionId==='master.chaos.skill.s12')return amount>=1&&amount<=3;
  if(definitionId==='master.chaos.skill.s13')return amount>=0&&amount<=14;
  return false;
}
export function validPrintedXAttackCost(definitionId:string, cost:unknown, amount:unknown):boolean {
  if(!printXRange(definitionId,amount)||!cost||typeof cost!=='object'||Array.isArray(cost))return false;
  const row=cost as Record<string,unknown>, formula=row.formula;
  if(Object.keys(row).length!==2||row.printedExpression!=='X'||!formula||typeof formula!=='object'||Array.isArray(formula))return false;
  const expression=formula as Record<string,unknown>;
  return Object.keys(expression).length===1&&expression.var===(definitionId==='servant.gil.skill.sc-gil-2'?'play.selected_non_special_attribute_count':'beast.paid_x');
}
function matchesExactPlayRecord(row:Record<string,unknown>,expected:Record<string,unknown>):boolean {
  return Object.keys(row).length===Object.keys(expected).length&&
    Object.keys(expected).every(key=>Object.prototype.hasOwnProperty.call(row,key)&&Object.is(row[key],expected[key]));
}
export function validCommittedPrintedXFact(fact:unknown,cost:unknown):boolean {
  if(!fact||typeof fact!=='object'||Array.isArray(fact))return false;
  const row=fact as Record<string,unknown>;
  if(!Object.prototype.hasOwnProperty.call(row,'printedX'))return true;
  if(typeof row.definitionId!=='string'||!validPrintedXAttackCost(row.definitionId,cost,row.printedX))return false;
  const expected={instanceId:row.instanceId,definitionId:row.definitionId,playerId:row.playerId,round:row.round,faceDown:false,printedX:row.printedX};
  return matchesExactPlayRecord(row,expected)||matchesExactPlayRecord(row,{...expected,regularHand:true});
}
/** Match the full historical play record, not any current card-state bit.
 * Both shapes are the pre-existing exact native commitment contract. */
function matchesFaceUpAttackPlayFact(fact:unknown,expected:Record<string,unknown>):boolean {
  if(!fact||typeof fact!=='object'||Array.isArray(fact))return false;
  const row=fact as Record<string,unknown>;
  return matchesExactPlayRecord(row,expected)||
    (printXRange(expected.definitionId,row.printedX)&&matchesExactPlayRecord(row,{...expected,printedX:row.printedX}));
}
/** Historical event payload, not the current face state or an activation authorization.
 * The canonical PlayedCard event has exactly four fields. A prior face-up play cannot
 * substitute for a later face-down event, even on the same physical source. */
export function hasFaceUpAttackPlayEventFact(event:AbilityEvent,instanceId:string,controllerId:string,cardType:string):boolean {
  const expected={instanceId,controllerId,cardType,faceDown:false};
  return event.type==='on_card_played'&&event.sourceCardId===instanceId&&event.playerId===controllerId&&
    !!event.playedCards?.some(fact=>matchesFaceUpAttackPlayFact(fact,expected));
}
export function committedFaceUpAttackPlayIndex(s:GameState,source:Pick<CardInstance,'instanceId'|'definitionId'>,
  actor:string, exactIndex?:number):number|undefined {
  const played={instanceId:source.instanceId,definitionId:source.definitionId,playerId:actor,round:s.round.roundNumber,faceDown:false};
  const facts=s.abilityRuntime?.attackPlayFacts??[];
  for(let i=facts.length-1;i>=0;i--){
    if(exactIndex!==undefined&&i!==exactIndex)continue;
    if(matchesFaceUpAttackPlayFact(facts[i],played)||matchesFaceUpAttackPlayFact(facts[i],{...played,regularHand:true}))return i;
  }
}
export function hasCommittedFaceUpAttackPlayFact(s:GameState,source:CardInstance):boolean {
  return committedFaceUpAttackPlayIndex(s,source,source.controllerPlayerId)!==undefined;
}

/** Independent, append-only proof of the already committed X choice. Existing
 * attackPlayFacts remains the play authority; no source/card-state lookup supplies X. */
export const BABYLON_PRINTED_X_RECEIPT='babylon_printed_x_committed';
export const FRANK_FORMAL_PLAY_RECEIPT='frank_formal_attack_play_committed';
const FRANK_SKILL_IDS=[1,2,3].map(i=>'servant.frank.skill.sc-frank-'+i);
function frankReplacementSlots(s:GameState,actor:string,bookId:string,slotsValue:string|undefined,retired:boolean):string[]|undefined {
  try {
    const slots:unknown=JSON.parse(slotsValue??'null');
    if(!Array.isArray(slots)||slots.length!==FRANK_SKILL_IDS.length)return undefined;
    const ids:string[]=[];
    for(const [i,pair] of slots.entries()){
      if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||pair[1]!==FRANK_SKILL_IDS[i])return undefined;
      const entity=s.cards.find(c=>c.instanceId===pair[0]);
      if(!entity||entity.ownerPlayerId!==actor||entity.definitionId!==pair[1]||
        (retired?entity.generatedBy!==undefined||entity.instanceId!==actor+'-'+entity.definitionId:
          entity.generatedBy!==bookId||!/^servant-replace-skill-[1-9][0-9]*$/.test(entity.instanceId)))return undefined;
      ids.push(entity.instanceId);
    }
    return new Set(ids).size===FRANK_SKILL_IDS.length?ids:undefined;
  }catch{return undefined;}
}
/** Exact native Book transition, not an arbitrary generated skill. */
function frankBookReplacementEvents(s:GameState,actor:string):SafeEvent[] {
  const r=s.abilityRuntime;if(!r)return [];
  return doEventsOfType(r.events,'servant_replaced').filter(e=>{
    if(e.type!=='servant_replaced'||e.playerId!==actor||e.visibility!==actor||e.abilityId!==SHINJI_BOOK_ABILITY||!e.sourceCardId||
      typeof e.roundNumber!=='number'||!Number.isSafeInteger(e.roundNumber)||e.roundNumber<1||e.roundNumber>s.round.roundNumber||
      r.abilityUsage[shinjiBookDoneKey(e.sourceCardId)]!==e.roundNumber||
      !e.details||!e.details.servantDefinitionId||!e.details.previousServantDefinitionId||
      e.details.servantDefinitionId===e.details.previousServantDefinitionId)return false;
    const book=s.cards.find(c=>c.instanceId===e.sourceCardId);
    const setupId=actor+'-master.shinji.skill.useless-person';
    return !!book&&book.definitionId===SHINJI_BOOK&&book.ownerPlayerId===actor&&book.generatedBy===setupId&&
      s.cards.some(c=>c.instanceId===setupId&&c.ownerPlayerId===actor&&c.definitionId==='master.shinji.skill.useless-person'&&!c.generatedBy);
  });
}
/** Shared exact Book source/round/owner witness; every caller validates its own skill slots. */
export { frankBookReplacementEvents as exactBookReplacementEvents };
/** Starting physical Frank, exact native Book replacement, or genuinely
 * committed linked Amakusa copy; never a mere generated instance. */
export function isFrankFormalAttackSource(s:GameState,sourceId:string,actor:string,round:number,beforeIndex:number):boolean {
  const definitionId=FRANK_SKILL_IDS[2]!;
  const source=s.cards.find(c=>c.instanceId===sourceId),r=s.abilityRuntime;
  if(!source||!r||source.definitionId!==definitionId)return false;
  if(!source.generatedBy){
    if(source.instanceId!==actor+'-'+definitionId||source.ownerPlayerId!==actor)return false;
    if(s.servantOwnership?.['servant.frank']===actor&&s.players.some(p=>p.id===actor&&p.servantCardId==='servant.frank'))return true;
    if(s.servantOwnership?.['servant.frank']!==null)return false;
    const retirements=frankBookReplacementEvents(s,actor).filter(e=>e.details?.previousServantDefinitionId==='servant.frank'&&
      e.roundNumber!>=round&&r.events.indexOf(e)>beforeIndex&&
      frankReplacementSlots(s,actor,e.sourceCardId!,e.details.retiredFrankSkillInstances,true)?.includes(sourceId));
    return retirements.length===1;
  }
  if(source.ownerPlayerId===actor&&s.servantOwnership?.['servant.frank']===actor&&s.players.some(p=>p.id===actor&&p.servantCardId==='servant.frank')){
    const arrivals=frankBookReplacementEvents(s,actor).filter(e=>e.sourceCardId===source.generatedBy&&
      e.details?.servantDefinitionId==='servant.frank'&&e.roundNumber!<=round&&r.events.indexOf(e)<beforeIndex&&
      frankReplacementSlots(s,actor,e.sourceCardId!,e.details.skillInstances,false)?.includes(sourceId));
    if(arrivals.length===1)return true;
  }
  return isHistoricalAmakusaCopiedSource(s,actor,sourceId,definitionId,round,beforeIndex);
}
const exactKeys=(v:object,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const X_PROOF='committed-attack-proof:x:',FRANK_PROOF='committed-attack-proof:frank:';
function committedAttackProofKey(e:SafeEvent):string {
  const d=e.details??{};
  return (e.type===FRANK_FORMAL_PLAY_RECEIPT?FRANK_PROOF:X_PROOF)+JSON.stringify([
    e.type,e.roundNumber??null,e.playerId??null,e.sourceCardId??null,e.cardInstanceId??null,e.triggerEventId??null,
    d.definitionId??null,d.round??null,d.attackPlayIndex??null,d.playSequence??null,d.option??null,d.chosenX??null,
  ]);
}
/** Only the formal producer calls this while committing the source transition. */
export function appendCommittedAttackProof(s:GameState,e:SafeEvent):void {
  const r=s.abilityRuntime;if(!r)return;
  r.events.push(e);appendProcessedKey(r.processedEvents,committedAttackProofKey(e));
}
function exactProofInventory(s:GameState,receipts:SafeEvent[],prefix:string):boolean {
  const r=s.abilityRuntime;if(!r)return false;
  const keys=receipts.map(committedAttackProofKey),registered=processedKeysWithPrefix(r.processedEvents,prefix);
  return keys.length===registered.length&&new Set(keys).size===keys.length&&keys.every(k=>doHasProcessedEvent(r.processedEvents,k));
}
export function validFrankFormalPlayReceiptInventory(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return false;
  const receipts=doEventsOfType(r.events,FRANK_FORMAL_PLAY_RECEIPT).filter(e=>e.type===FRANK_FORMAL_PLAY_RECEIPT);
  return exactProofInventory(s,receipts,FRANK_PROOF)&&receipts.every(e=>
    exactKeys(e,['type','roundNumber','playerId','sourceCardId','cardInstanceId','triggerEventId','details'])&&
    typeof e.roundNumber==='number'&&Number.isSafeInteger(e.roundNumber)&&e.roundNumber>0&&e.roundNumber<=s.round.roundNumber&&
    typeof e.playerId==='string'&&typeof e.sourceCardId==='string'&&e.sourceCardId===e.cardInstanceId&&
    isFrankFormalAttackSource(s,e.sourceCardId,e.playerId,e.roundNumber,r.events.indexOf(e))&&
    typeof e.triggerEventId==='string'&&/^play-\d+$/.test(e.triggerEventId)&&!!e.details&&exactKeys(e.details,['definitionId','attackPlayIndex'])&&
    e.details.definitionId==='servant.frank.skill.sc-frank-3'&&indexValue(e.details.attackPlayIndex)!==undefined);
}
export function hasFrankFormalReceiptEvidence(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return false;
  return processedKeysWithPrefix(r.processedEvents,FRANK_PROOF).length>0||doSomeEventOfType(r.events,FRANK_FORMAL_PLAY_RECEIPT,e=>e.type===FRANK_FORMAL_PLAY_RECEIPT);
}
export function validFrankFormalPlayHistory(s:GameState,lastRestartIndex:number):boolean {
  const r=s.abilityRuntime;if(!r||!validFrankFormalPlayReceiptInventory(s))return false;
  const receipts=doEventsOfType(r.events,FRANK_FORMAL_PLAY_RECEIPT).filter(e=>e.type===FRANK_FORMAL_PLAY_RECEIPT);
  const indexes=new Set<number>();
  return receipts.every(e=>{
    if(e.roundNumber!==s.round.roundNumber||r.events.indexOf(e)<=lastRestartIndex)return true;
    const i=indexValue(e.details?.attackPlayIndex)!;
    if(indexes.has(i)||committedFaceUpAttackPlayIndex(s,{instanceId:e.cardInstanceId!,definitionId:e.details!.definitionId!},e.playerId!,i)!==i)return false;
    indexes.add(i);return true;
  });
}
const indexValue=(v:unknown):number|undefined=>typeof v==='string'&&/^(0|[1-9]\d*)$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):undefined;
function maskCost(v:unknown):number|undefined {
  if(typeof v!=='string'||!/^gil-babylon:[0-7]$/.test(v))return;
  const mask=Number(v.slice(-1));return (mask&1)+(mask>>1&1)+(mask>>2&1);
}
export function hasCommittedXReceiptEvidence(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return false;
  return processedKeysWithPrefix(r.processedEvents,X_PROOF).length>0||!!r.attackPlayFacts?.some(f=>f.printedX!==undefined)||doSomeEventOfType(r.events,BABYLON_PRINTED_X_RECEIPT,e=>e.type===BABYLON_PRINTED_X_RECEIPT)||
    doSomeEventOfType(r.events,'definition_side_deck_played',e=>e.type==='definition_side_deck_played'&&Object.prototype.hasOwnProperty.call(e.details??{},'attackPlayIndex'));
}
/** Callers provide the existing authenticated Nursery restart boundary.
 * Old receipts without an index predate X proof; they cannot supply X. */
export function validCommittedPrintedXHistory(s:GameState,lastRestartIndex:number):boolean {
  const r=s.abilityRuntime;if(!r)return false;
  const facts=r.attackPlayFacts??[],seen=new Set<number>(),sequences=new Set<number>();
  const receipts=[
    ...doEventsOfType(r.events,BABYLON_PRINTED_X_RECEIPT).filter(e=>e.type===BABYLON_PRINTED_X_RECEIPT),
    ...doEventsOfType(r.events,'definition_side_deck_played').filter(e=>e.type==='definition_side_deck_played'&&Object.prototype.hasOwnProperty.call(e.details??{},'attackPlayIndex')),
  ];
  if(!exactProofInventory(s,receipts,X_PROOF))return false;
  for(const e of receipts){
    const d=e.details,babylon=e.type===BABYLON_PRINTED_X_RECEIPT;
    if(!d||!e.playerId||!e.cardInstanceId||e.sourceCardId===undefined||
      !exactKeys(e,babylon?['type','roundNumber','playerId','sourceCardId','cardInstanceId','details']:['type','playerId','sourceCardId','cardInstanceId','details'])||
      !exactKeys(d,babylon?['definitionId','attackPlayIndex','playSequence','option']:['round','playSequence','chosenX','attackPlayIndex']))return false;
    const round=babylon?e.roundNumber:indexValue(d.round),
      idx=indexValue(d.attackPlayIndex), seq=indexValue(d.playSequence), amount=babylon?maskCost(d.option):indexValue(d.chosenX);
    if(typeof round!=='number'||!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||idx===undefined||seq===undefined||seq<1||amount===undefined)return false;
    const source=s.cards.find(c=>c.instanceId===e.cardInstanceId);
    if(!source||!s.players.some(p=>p.id===e.playerId))return false;
    if(babylon?(d.definitionId!==source.definitionId||e.sourceCardId!==e.cardInstanceId):
      !s.cards.some(c=>c.instanceId===e.sourceCardId&&c.ownerPlayerId===e.playerId&&['master.chaos.skill.s1','master.chaos.skill.s17'].includes(c.definitionId)))return false;
    if(!validPrintedXAttackCost(source.definitionId,r.pack.cards[source.definitionId]?.cardFace.cost,amount))return false;
    if(round!==s.round.roundNumber||r.events.indexOf(e)<=lastRestartIndex)continue;
    const fact=facts[idx];
    if(!fact||seen.has(idx)||sequences.has(seq)||fact.instanceId!==e.cardInstanceId||fact.definitionId!==source.definitionId||
      fact.playerId!==e.playerId||fact.round!==round||fact.printedX!==amount||
      !validCommittedPrintedXFact(fact,r.pack.cards[fact.definitionId]?.cardFace.cost))return false;
    seen.add(idx);sequences.add(seq);
  }
  return facts.every((f,i)=>f.printedX===undefined||seen.has(i));
}
export function hasFrankFormalPlayReceipt(s:GameState,sourceId:string,definitionId:string,actor:string,round:number,triggerEventId:string):boolean {
  const r=s.abilityRuntime;if(!r)return false;
  return doEventsOfType(r.events,FRANK_FORMAL_PLAY_RECEIPT).filter(e=>e.type===FRANK_FORMAL_PLAY_RECEIPT&&e.roundNumber===round&&
    e.playerId===actor&&e.cardInstanceId===sourceId&&e.sourceCardId===sourceId&&e.triggerEventId===triggerEventId&&
    !!e.details&&exactKeys(e.details,['definitionId','attackPlayIndex'])&&e.details.definitionId===definitionId&&indexValue(e.details.attackPlayIndex)!==undefined&&isFrankFormalAttackSource(s,sourceId,actor,round,r.events.indexOf(e))&&doHasProcessedEvent(r.processedEvents,committedAttackProofKey(e))).length===1;
}
/** Historical actual-play receipt only; current physical visibility is deliberately irrelevant. */
export function isFaceUpActualAttackPlayFact(fact:{faceDown:boolean}):boolean {
  return fact.faceDown===false;
}
/** A player's requested play mode, not a card's current rules or audience state. */
export function isFaceDownPlayIntent(intent:{faceDown?:boolean}):boolean {
  return intent.faceDown===true;
}

/** Explicit dark mode of a previously committed actual-play record, not current visibility. */
export function isFaceDownActualAttackPlayFact(fact:{faceDown:boolean}):boolean {
  return isFaceDownPlayIntent(fact);
}

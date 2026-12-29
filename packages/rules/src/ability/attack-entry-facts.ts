import type { GameState } from '../schema/game';
import { dropWitchEventBoost } from './witch-paid-event-power';
import type { CardInstance } from '../schema/card';
import type { SafeEvent } from './types';
import { isActiveCardSource } from '../core/card-source-state';
import { twelveLaborsRetentionGrantFor } from './timed-attack-retention';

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
/** Match the full historical play record, not any current card-state bit.
 * Both shapes are the pre-existing exact native commitment contract. */
function matchesFaceUpAttackPlayFact(fact:unknown,expected:Record<string,unknown>):boolean {
  if(!fact||typeof fact!=='object'||Array.isArray(fact))return false;
  const row=fact as Record<string,unknown>;
  return Object.keys(row).length===Object.keys(expected).length&&
    Object.keys(expected).every(key=>Object.prototype.hasOwnProperty.call(row,key)&&Object.is(row[key],expected[key]));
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

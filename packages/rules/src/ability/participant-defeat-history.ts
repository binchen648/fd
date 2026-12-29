import type {GameState} from '../schema/game';
import type {EffectContext,SafeEvent} from './types';
import {exactVerifiedNurseryRestartSource,exactVerifiedNurseryRestartReceipt} from './nursery-restart-source';
import {participantDisputeProducer} from './participant-dispute-contract';
import {historicalMasterDeckDrawBonus,provenMasterDeckDrawBonus} from './master-deck-draw-bonus';
import {sameOwnerDeckGrantValue as exactParticipantValue} from './owner-deck-grant';
import {doEventPositionsOfTypesInOrder} from '../do-incremental-capture';

/** A participant-scoped assignment has no battlefield, independently of later movement. */
export interface ParticipantEffectDefeat {
  assignmentId:string;round:number;controllerId:string;sourceCardId:string;sourceDefinitionId:string;abilityId:string;targetPlayerId:string;
}
export const PARTICIPANT_DEFEAT_AUTHORIZED='participant_effect_defeat_authorized';
export const PARTICIPANT_DEFEAT_ASSIGNED='participant_effect_defeat_assigned';
export const PARTICIPANT_DEFEAT_EPOCH_CLOSED='participant_effect_defeat_epoch_closed';
type ParticipantEpochReason='round_end'|'new_round';
const participantKinds=[PARTICIPANT_DEFEAT_AUTHORIZED,PARTICIPANT_DEFEAT_ASSIGNED,PARTICIPANT_DEFEAT_EPOCH_CLOSED,'round_restarted_from_preparation'] as const;
/** Internal future producer contract. No executable pack/loader registration or command is supplied by this module. */
function participantAuthority(state:GameState,e:SafeEvent):{fact:ParticipantEffectDefeat;cohort:string[]}|undefined {
  const details=e.details,owner=e.playerId,source=state.cards.find(c=>c.instanceId===e.sourceCardId),round=e.roundNumber;
  if(e.type!==PARTICIPANT_DEFEAT_AUTHORIZED||Object.keys(e).length!==9||!owner||e.controllerId!==owner||e.visibility!==owner||
     !Number.isSafeInteger(round)||round!<1||round!>state.round.roundNumber||!state.players.some(p=>p.id===owner)||
     !source||!e.abilityId||!e.resultId||details?.producer!=='self_dispute_decline_v1'||details.targetPlayerId!==owner||details.sourceDefinitionId!==source.definitionId||
     !/^participant-dispute-[1-9][0-9]*$/.test(details.episodeId??'')||e.resultId!=='participant-defeat:'+details.episodeId||Object.keys(details).length!==5||
     !historicalMasterDeckDrawBonus(state,source,owner)||!participantDisputeProducer(state.abilityRuntime?.pack.cards[source.definitionId]?.abilities.find(a=>a.id===e.abilityId)))return;
  let cohort:unknown;try{cohort=JSON.parse(details.cohort??'');}catch{return;}
  if(!Array.isArray(cohort)||cohort.length<3||!cohort.includes(source.instanceId)||new Set(cohort).size!==cohort.length||
     !cohort.every(id=>typeof id==='string'&&state.cards.some(c=>c.instanceId===id&&c.definitionId===source.definitionId&&historicalMasterDeckDrawBonus(state,c,owner))))return;
  return {fact:{assignmentId:e.resultId,round:round!,controllerId:owner,sourceCardId:source.instanceId,sourceDefinitionId:source.definitionId,abilityId:e.abilityId,targetPlayerId:owner},cohort};
}
function assignmentReceipt(f:ParticipantEffectDefeat):SafeEvent {
  return {type:PARTICIPANT_DEFEAT_ASSIGNED,playerId:f.targetPlayerId,controllerId:f.controllerId,visibility:f.targetPlayerId,
    sourceCardId:f.sourceCardId,abilityId:f.abilityId,roundNumber:f.round,resultId:f.assignmentId,details:{sourceDefinitionId:f.sourceDefinitionId,targetPlayerId:f.targetPlayerId}};
}
function epochReceipt(owner:string,round:number,reason:ParticipantEpochReason,assignmentIds:string[]):SafeEvent {
  return {type:PARTICIPANT_DEFEAT_EPOCH_CLOSED,playerId:owner,controllerId:owner,visibility:owner,roundNumber:round,details:{reason,assignmentIds:JSON.stringify(assignmentIds)}};
}
/** Preserve the same participant epoch only for a proven actual Nursery restart source. */
export function hasUnsupportedParticipantRestart(s:GameState,ctx?:EffectContext):boolean{return !!s.abilityRuntime?.participantEffectDefeats?.length&&!(ctx?.abilityId==='servant.nursery.skill.sc-nursery-1.restart-round-on-defeat'&&exactVerifiedNurseryRestartSource(s,ctx.controllerId,ctx.sourceCardId,s.round.roundNumber,s.abilityRuntime!.events.length));}
/** Reconstruct the current active set from exact append-only authority, assignment and closure order. */
function participantHistory(state:GameState,allowUnconsumed?:string):{active:ParticipantEffectDefeat[];assigned:Set<string>}|undefined {
  const r=state.abilityRuntime;if(!r)return {active:[],assigned:new Set()};
  const rows=doEventPositionsOfTypesInOrder(r.events,participantKinds),authority=new Map<string,ParticipantEffectDefeat>(),assigned=new Set<string>();
  let active:ParticipantEffectDefeat[]=[],lastRound=0;let pendingAuthority:string|undefined;let pendingAuthorityPosition=-1;
  for(const {position,value:e} of rows){
    if(pendingAuthority&&e.type!==PARTICIPANT_DEFEAT_ASSIGNED)return;
    if(e.type==='round_restarted_from_preparation'){
      if(!active.length)continue;
      if(!exactVerifiedNurseryRestartReceipt(state,e)||active.some(f=>f.round!==e.roundNumber))return;
      active=[];continue;
    }
    if(!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<lastRound||e.roundNumber!>state.round.roundNumber)return;
    lastRound=e.roundNumber!;
    if(e.type===PARTICIPANT_DEFEAT_AUTHORIZED){const proof=participantAuthority(state,e);if(!proof||authority.has(proof.fact.assignmentId))return;authority.set(proof.fact.assignmentId,proof.fact);pendingAuthority=proof.fact.assignmentId;pendingAuthorityPosition=position;continue;}
    if(e.type===PARTICIPANT_DEFEAT_ASSIGNED){const f=e.resultId&&authority.get(e.resultId);if(!f||pendingAuthority!==f.assignmentId||position!==pendingAuthorityPosition+1||assigned.has(f.assignmentId)||!exactParticipantValue(e,assignmentReceipt(f)))return;
      pendingAuthority=undefined;assigned.add(f.assignmentId);active.push(f);continue;}
    const owner=e.playerId,reason=e.details?.reason;
    if(!owner||!reason||!['round_end','new_round'].includes(reason)||reason==='new_round'&&e.roundNumber!>=state.round.roundNumber||reason==='round_end'&&e.roundNumber===state.round.roundNumber&&state.round.activePhase!=='round_end')return;
    const closing=active.filter(f=>f.targetPlayerId===owner&&f.round===e.roundNumber);
    if(!closing.length||!exactParticipantValue(e,epochReceipt(owner,e.roundNumber!,reason as ParticipantEpochReason,closing.map(f=>f.assignmentId))))return;
    active=active.filter(f=>!closing.includes(f));
  }
  if([...authority.keys()].some(id=>!assigned.has(id)&&id!==allowUnconsumed))return;
  if(r.participantEffectDefeats!==undefined&&!r.participantEffectDefeats.length)return;
  if(!exactParticipantValue(r.participantEffectDefeats??[],active))return;
  return {active,assigned};
}
/** Historical assignments remain authoritative after immunity or active epoch closure. Invalid receipt history is not proof of eligibility. */
export function validatedParticipantDefeatAssignmentHistory(state:GameState,owner:string,sourceDefinitionId:string,abilityId:string):boolean|undefined {
  const history=participantHistory(state),r=state.abilityRuntime;
  if(!history)return;
  if(!r)return false;
  return doEventPositionsOfTypesInOrder(r.events,[PARTICIPANT_DEFEAT_ASSIGNED]).some(({value:e})=>
    !!e.resultId&&history.assigned.has(e.resultId)&&e.playerId===owner&&e.details?.targetPlayerId===owner&&
    e.details.sourceDefinitionId===sourceDefinitionId&&e.abilityId===abilityId);
}
export function validParticipantEffectDefeatState(state:GameState):boolean {
  const h=participantHistory(state);return !!h&&h.active.every(f=>f.round===state.round.roundNumber);
}
/** Consume one exact already-established native producer authority; no arbitrary actor/target argument. */
export function appendParticipantEffectDefeat(state:GameState,assignmentId:string):ParticipantEffectDefeat|undefined {
  const r=state.abilityRuntime;if(!r||r.preventEffects)return;
  const history=participantHistory(state,assignmentId);if(!history||history.assigned.has(assignmentId)||history.active.some(f=>f.round!==state.round.roundNumber))return;
  const rows=doEventPositionsOfTypesInOrder(r.events,[PARTICIPANT_DEFEAT_AUTHORIZED]).filter(e=>e.value.resultId===assignmentId);
  if(rows.length!==1||rows[0]!.position!==r.events.length-1)return;
  const proof=participantAuthority(state,rows[0]!.value);if(!proof||proof.fact.round!==state.round.roundNumber||
    !state.players.some(p=>p.id===proof.fact.targetPlayerId&&p.status==='active')||
    !exactParticipantValue(proof.cohort,state.cards.filter(c=>c.zone==='hand'&&c.definitionId===proof.fact.sourceDefinitionId&&provenMasterDeckDrawBonus(state,c,proof.fact.targetPlayerId)).map(c=>c.instanceId)))return;
  (r.participantEffectDefeats??=[]).push(proof.fact);r.events.push(assignmentReceipt(proof.fact));return proof.fact;
}
/** The verified restart receipt is itself the epoch boundary. Preserve every assignment receipt. */
export function closeParticipantEffectDefeatAfterNativeRestart(state:GameState):void {
 const r=state.abilityRuntime,receipt=r?.events[r.events.length-1];if(!r?.participantEffectDefeats?.length)return;
 if(!receipt||state.round.activePhase!=='preparation'||receipt.roundNumber!==state.round.roundNumber||!exactVerifiedNurseryRestartReceipt(state,receipt))throw Error('Invalid verified participant restart closure');
 const old=r.participantEffectDefeats;delete r.participantEffectDefeats;
 if(!participantHistory(state)){r.participantEffectDefeats=old;throw Error('Invalid verified participant restart history');}
}
export function closeParticipantEffectDefeatEpoch(state:GameState,reason:ParticipantEpochReason):void {
  const r=state.abilityRuntime;if(!r?.participantEffectDefeats?.length)return;
  const h=participantHistory(state);if(!h||reason==='round_end'&&state.round.activePhase!=='round_end'||!['round_end','new_round'].includes(reason)||h.active.some(f=>reason==='new_round'?f.round>=state.round.roundNumber:f.round!==state.round.roundNumber))throw Error('Invalid participant defeat epoch');
  for(const owner of new Set(h.active.map(f=>f.targetPlayerId))){const rows=h.active.filter(f=>f.targetPlayerId===owner);r.events.push(epochReceipt(owner,rows[0]!.round,reason,rows.map(f=>f.assignmentId)));}
  delete r.participantEffectDefeats;
}

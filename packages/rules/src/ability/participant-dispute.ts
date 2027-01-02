import {validOrdinaryDrawCallbackState} from './ordinary-draw-callback-contract';
import {ordinaryDisputeParent} from './ordinary-draw-parent';
export {ordinaryDisputeParent} from './ordinary-draw-parent';
import {readRocheSacrifice} from './roche-ascension';
import type {GameState} from '../schema/game';
import type {EffectContext,ExecutableCardDefinition,PendingDecision,RuleNode,SafeEvent} from './types';
import {acceptedParticipantDisputeDefinition,PARTICIPANT_DISPUTE_EFFECT} from './participant-dispute-contract';
import {historicalMasterDeckDrawBonus,provenMasterDeckDrawBonus,readOrdinaryDrawChain,type OrdinaryDrawChain} from './master-deck-draw-bonus';
import {sameOwnerDeckGrantValue as exact} from './owner-deck-grant';
import {doEventPositionsOfTypesInOrder,doHasProcessedEvent,someProcessedKeyWithPrefix} from '../do-incremental-capture';
export const DISPUTE_TARGET='participant-dispute',DISPUTE_OPEN='participant_dispute_open',DISPUTE_DONE='participant_dispute_done',DISPUTE_PARENT_MOVE='participant_dispute_parent_move';
export const DISPUTE_HISTORY_PREFIX='participant-dispute-history:';
export const disputeHistoryKey=(episodeId:string)=>DISPUTE_HISTORY_PREFIX+episodeId;
const parentDefinition='servant.artoriac.skill.sc-artoriac-2',parentAbility='sc-artoriac-2.pay-x-look-x-plus-two';
export const disputeSuffix:RuleNode[]=[{type:'move_all_remaining',from:'looked_cards',excluding:['chosen_card'],to:{zone:'discard',owner:'controller'}}];
const parentEffects:RuleNode[]=[{type:'look_at_deck_top',owner:'controller',count:{op:'add',args:[{var:'X'},2]},resultZone:'looked_cards',visibility:'controller_private'},
 {type:'move_card',target:'chosen_card',to:{zone:'hand',owner:'controller'},optional:true},...disputeSuffix];
export function disputeParent(s:GameState,c:EffectContext,historical=false):boolean {
 const r=s.abilityRuntime,p=s.players.find(p=>p.id===c.controllerId),src=s.cards.find(x=>x.instanceId===c.sourceCardId);
 const a=r?.pack.cards[parentDefinition]?.abilities.find(x=>x.id===parentAbility);
 return !!p&&src?.definitionId===parentDefinition&&src.instanceId===p.id+'-'+parentDefinition&&src.generatedBy===undefined&&(historical||p.servantCardId==='servant.artoriac'&&src.ownerPlayerId===p.id&&src.controllerPlayerId===p.id)&&
  c.abilityId===parentAbility&&!c.event&&!c.branchTrace&&!!a&&a.kind==='phase_action'&&exact(a.effects,parentEffects)&&
  exact(a.activation,{phase:'action',opens:'controller_action_window',requiresSourceState:'active'})&&Number.isSafeInteger(c.variables.X)&&c.variables.X!>=0;
}
/** Exact native Caster return; this is a possession change, not a draw. */
export function disputeAttackReturnParent(s:GameState,c:EffectContext,round=s.round.roundNumber,historical=false):boolean {
 const r=s.abilityRuntime,p=s.players.find(p=>p.id===c.controllerId),src=s.cards.find(x=>x.instanceId===c.sourceCardId);
 const definition='servant.artoriac.skill.sc-artoriac-1',ability='sc-artoriac-1.return-current-round-attack';
 const a=r?.pack.cards[definition]?.abilities.find(x=>x.id===ability);
 const selected=c.selections?.target_attack;
 if(!r||!p||!src||src.definitionId!==definition||src.instanceId!==p.id+'-'+definition||src.generatedBy!==undefined||
    (!historical&&(p.servantCardId!=='servant.artoriac'||src.ownerPlayerId!==p.id||src.controllerPlayerId!==p.id||s.round.activePhase!=='battle'))||
    c.abilityId!==ability||c.event||c.branchTrace||!a||a.kind!=='phase_action'||
    !exact(a.activation,{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'})||
    !exact(a.effects,[{type:'move_card',target:'target_attack',to:{zone:'hand',owner:'controller'}}])||selected?.length!==1||!exact(c,{sourceCardId:src.instanceId,abilityId:ability,controllerId:p.id,variables:{},selections:{target_attack:selected},snapshotApplied:true}))return false;
 const returned=s.cards.find(x=>x.instanceId===selected[0]);
 return !!returned&&!!disputeFamily(s,returned.instanceId,p.id,historical)&&(historical||
   returned.ownerPlayerId===p.id&&returned.controllerPlayerId===p.id&&r.usedAbilities[src.instanceId+':'+ability]===round&&
   !!r.attackPlayFacts?.some(f=>f.round===round&&f.instanceId===returned.instanceId&&f.definitionId===returned.definitionId&&f.playerId===p.id));
}
export function disputeFamily(s:GameState,id:string,owner:string,historical=false):{sourceId:string;definitionId:string;abilityId:string}|undefined{
 if(!historical&&readRocheSacrifice(s,owner)!>=0)return;
 const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===id);if(!r||!c||!(historical?historicalMasterDeckDrawBonus(s,c,owner):provenMasterDeckDrawBonus(s,c,owner)))return;
 const cards=r.pack.cards as Record<string,ExecutableCardDefinition>,d=cards[c.definitionId],a=d?.abilities.find(a=>a.effects[0]?.type===PARTICIPANT_DISPUTE_EFFECT&&acceptedParticipantDisputeDefinition(a,d,cards));
 return a?{sourceId:id,definitionId:c.definitionId,abilityId:a.id}:undefined;
}
export function disputeCohort(s:GameState,owner:string,definitionId?:string):string[]{
 return s.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand'&&(!definitionId||c.definitionId===definitionId)&&!!disputeFamily(s,c.instanceId,owner)).map(c=>c.instanceId);
}
export function isDisputePrivateChoice(s:GameState,d:PendingDecision|undefined):boolean {
 return !!d&&(d.interaction?.kind==='participant_dispute_v1'||disputeParent(s,d.context)&&d.target.id==='chosen_card'&&!!s.abilityRuntime?.pack.characters?.[s.players.find(p=>p.id===d.controllerId)?.masterCardId??'']?.cardIds.some(id=>s.abilityRuntime?.pack.cards[id]?.abilities.some(a=>a.effects[0]?.type===PARTICIPANT_DISPUTE_EFFECT)));
}
export function disputeOptions(s:GameState,owner:string):string[]{return ((s.players.find(p=>p.id===owner) as ({commandSpells?:number})|undefined)?.commandSpells??3)>0?['pay','decline']:['decline'];}
export function disputeTarget(options:string[]):RuleNode{return {id:DISPUTE_TARGET,type:'choice',options:options.map(id=>({id,label:id==='pay'?'花费1枚令咒并洗回全部变节':'不花费，败北并弃置全部变节'})),count:{min:1,max:1}};}
export function openDisputeReceipt(s:GameState,d:PendingDecision,lookedIds:string[],before:number,after:number):SafeEvent{
 const m=d.interaction;if(m?.kind!=='participant_dispute_v1')throw Error('Invalid dispute metadata');
 return {type:DISPUTE_OPEN,playerId:d.controllerId,controllerId:d.controllerId,visibility:d.controllerId,sourceCardId:m.sourceCardInstanceId,abilityId:m.abilityId,roundNumber:s.round.roundNumber,resultId:m.episodeId,
  details:{phase:s.round.activePhase,decisionId:d.id,context:JSON.stringify(d.context),suffix:JSON.stringify(d.remainingEffects),cohort:JSON.stringify(m.cohort),lookedIds:JSON.stringify(lookedIds),before:String(before),after:String(after)}};
}
function validOpen(s:GameState,e:SafeEvent):{cohort:string[];lookedIds:string[];ctx:EffectContext;before:number;after:number;drawChain?:OrdinaryDrawChain;attackReturn?:true}|undefined{
 const owner=e.playerId,r=s.abilityRuntime;if(!r||!owner||e.controllerId!==owner||e.visibility!==owner||e.type!==DISPUTE_OPEN||!e.sourceCardId||!e.abilityId||!e.resultId||!/^participant-dispute-[1-9][0-9]*$/.test(e.resultId)||
  !Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||Object.keys(e).length!==9||!e.details||Object.keys(e.details).length!==8||!['advance','action','battle'].includes(e.details.phase??'')||!e.details.decisionId||!doHasProcessedEvent(r.processedEvents,disputeHistoryKey(e.resultId)))return;
 const family=disputeFamily(s,e.sourceCardId,owner,true);if(!family||family.abilityId!==e.abilityId)return;
 let cohort:string[],lookedIds:string[],ctx:EffectContext,suffix:unknown;try{cohort=JSON.parse(e.details.cohort!);lookedIds=JSON.parse(e.details.lookedIds!);ctx=JSON.parse(e.details.context!);suffix=JSON.parse(e.details.suffix!);}catch{return;}
 if(!Array.isArray(cohort)||cohort.length!==3||new Set(cohort).size!==3||!cohort.includes(e.sourceCardId)||!cohort.every(id=>disputeFamily(s,id,owner,true)?.definitionId===family.definitionId)||
  !Array.isArray(lookedIds)||new Set(lookedIds).size!==lookedIds.length||lookedIds.includes(e.sourceCardId)||!ctx||!Array.isArray(suffix))return;
 const before=Number(e.details.before),after=Number(e.details.after);if(!Number.isSafeInteger(before)||before<0||after!==Math.max(0,before-6))return;
 const vp=doEventPositionsOfTypesInOrder(r.events,['victory_points_committed']).filter(({value:v})=>v.triggerEventId===e.resultId&&v.sourceCardId===e.sourceCardId&&v.abilityId===e.abilityId&&v.playerId===owner&&v.visibility===owner&&v.resource==='victory_points'&&v.before===before&&v.after===after&&v.delta===after-before&&v.requestedDelta===-6);
 const open=doEventPositionsOfTypesInOrder(r.events,[DISPUTE_OPEN]).filter(({value:v})=>v===e);if(vp.length!==1||open.length!==1||vp[0]!.position!==open[0]!.position-1)return;
 const moves=doEventPositionsOfTypesInOrder(r.events,[DISPUTE_PARENT_MOVE]).filter(({value:v})=>v.resultId===e.resultId);if(moves.length!==1||moves[0]!.position!==vp[0]!.position-1)return;
  const m=moves[0]!.value;if(m.playerId!==owner||m.controllerId!==owner||m.visibility!==owner||m.sourceCardId!==ctx.sourceCardId||m.abilityId!==ctx.abilityId||m.roundNumber!==e.roundNumber||m.cardInstanceId!==e.sourceCardId||m.toZone!=='hand'||Object.keys(m).length!==12||Object.keys(m.details??{}).length!==2+Number(m.details?.drawingPlayerId!==undefined)+Number(m.details?.operation!==undefined)+Number(m.details?.parentTransactionId!==undefined))return;
 if(m.fromZone==='deck'){
  const claim:OrdinaryDrawChain={chain:m.details?.chain??'',baseRequested:Number(m.details?.baseRequested),...(m.details?.drawingPlayerId===undefined?{}:{drawingPlayerId:m.details.drawingPlayerId}),...(m.details?.operation==='hidden_attack_join'||m.details?.operation==='repeat_matching_basic'||m.details?.operation==='restricted_pool'||m.details?.operation==='battle_close_draw'||m.details?.operation==='arcueid_fantasy_draw'?{operation:m.details.operation}:{}),...(m.details?.parentTransactionId===undefined?{}:{parentTransactionId:m.details.parentTransactionId})};
  const settled=doEventPositionsOfTypesInOrder(r.events,[DISPUTE_DONE]).filter(({value:v,position})=>v.resultId===e.resultId&&position>open[0]!.position);
  const settledPosition=settled.length===1?settled[0]!.position:undefined;
  if((claim.drawingPlayerId??ctx.controllerId)!==owner||lookedIds.length||!ordinaryDisputeParent(s,ctx,suffix,claim,e.roundNumber!,true,e.details?.phase,settledPosition))return;
  const h=readOrdinaryDrawChain(s,owner,ctx.sourceCardId,ctx.abilityId,e.roundNumber!,claim);
  const draw=h?.draws.find(x=>x.position===moves[0]!.position-1);
  if(!draw||draw.value.cardInstanceId!==e.sourceCardId||draw.value.details?.grantsBonus!=='true')return;
  return {cohort,lookedIds,ctx,before,after,drawChain:claim};
 }
 if(m.fromZone==='attack_area'){
  if(e.details?.phase!=='battle'||ctx.controllerId!==owner||lookedIds.length||suffix.length||
    !disputeAttackReturnParent(s,ctx,e.roundNumber!,true)||!exact(ctx.selections.target_attack,[e.sourceCardId])||
    !exact(m.details,{returned:'true',playedRound:String(e.roundNumber)}))return;
  return {cohort,lookedIds,ctx,before,after,attackReturn:true};
 }
 if(e.details?.phase!=='action'||ctx.controllerId!==owner||m.fromZone!=='looked_cards'||m.details?.remaining!==JSON.stringify(lookedIds)||!disputeParent(s,ctx,true)||!exact(ctx.selections.chosen_card,[e.sourceCardId])||!exact(suffix,disputeSuffix))return;
 let original:string[];try{original=JSON.parse(m.details.original!);}catch{return;}if(!Array.isArray(original)||new Set(original).size!==original.length||!original.includes(e.sourceCardId)||original.length>ctx.variables.X!+2||!exact(original.filter(id=>id!==e.sourceCardId),lookedIds))return;
 return {cohort,lookedIds,ctx,before,after};
}
export function validDisputePending(s:GameState,d:PendingDecision,checkRevision=true):boolean {
 const r=s.abilityRuntime,m=d.interaction;if(!r||m?.kind!=='participant_dispute_v1'||d.target.id!==DISPUTE_TARGET||m.controllerId!==d.controllerId||m.continuationRef!==d.id+':continuation'||(checkRevision&&m.createdRevision!==r.revision)||
   m.visibility!=='owner_only'||m.cancelPolicy!=='forbidden'||m.template!=='target'||d.min!==1||d.max!==1||!exact(m.constraints,{kind:'target',targetKind:'choice',min:1,max:1,distinct:true}))return false;
 const rows=doEventPositionsOfTypesInOrder(r.events,[DISPUTE_OPEN,DISPUTE_DONE]).filter(({value:e})=>e.resultId===m.episodeId);if(rows.length!==1||rows[0]!.value.type!==DISPUTE_OPEN)return false;
 const e=rows[0]!.value,p=validOpen(s,e),opts=disputeOptions(s,d.controllerId);return !!p&&e.roundNumber===s.round.roundNumber&&e.details?.phase===s.round.activePhase&&e.details?.decisionId===d.id&&e.sourceCardId===m.sourceCardInstanceId&&e.abilityId===m.abilityId&&
    exact(m.drawChain,p.drawChain)&&exact(m.cohort,p.cohort)&&exact(disputeCohort(s,d.controllerId),p.cohort)&&exact(d.context,p.ctx)&&
  (p.drawChain?ordinaryDisputeParent(s,d.context,d.remainingEffects,p.drawChain,s.round.roundNumber)&&exact(JSON.parse(e.details!.suffix!),d.remainingEffects):p.attackReturn?disputeAttackReturnParent(s,d.context)&&d.remainingEffects.length===0:disputeParent(s,d.context)&&exact(d.remainingEffects,disputeSuffix)&&exact(s.cards.filter(c=>c.ownerPlayerId===d.controllerId&&c.zone==='looked_cards').map(c=>c.instanceId),p.lookedIds)&&r.usedAbilities[d.context.sourceCardId+':'+d.context.abilityId]===s.round.roundNumber)&&
  exact(d.candidates,opts)&&exact(d.target,disputeTarget(opts))&&s.players.find(p=>p.id===d.controllerId)?.vp===p.after;
}
export function validParticipantDisputeState(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 if(!validOrdinaryDrawCallbackState(s))return false;
 const rows=doEventPositionsOfTypesInOrder(r.events,[DISPUTE_OPEN,DISPUTE_DONE]),opened=new Map<string,{event:SafeEvent;position:number;proof:NonNullable<ReturnType<typeof validOpen>>}>(),closed=new Set<string>();
 const paymentRows=doEventPositionsOfTypesInOrder(r.events,['ability_cost_paid']).filter(({value:v})=>v.triggerEventId?.startsWith('participant-dispute-'));
 const assignmentRows=doEventPositionsOfTypesInOrder(r.events,['participant_effect_defeat_authorized','participant_effect_defeat_assigned']).filter(({value:v})=>v.resultId?.startsWith('participant-defeat:participant-dispute-'));
 for(const {position,value:e} of rows){if(!e.resultId)return false;if(e.type===DISPUTE_OPEN){const proof=validOpen(s,e);if(opened.has(e.resultId)||!proof)return false;opened.set(e.resultId,{event:e,position,proof});}else{
  const open=opened.get(e.resultId),choice=e.details?.choice;if(!open||closed.has(e.resultId)||!choice||!['pay','decline'].includes(choice)||Object.keys(e).length!==9||Object.keys(e.details??{}).length!==2||
    e.playerId!==open.event.playerId||e.controllerId!==open.event.controllerId||e.visibility!==e.playerId||e.sourceCardId!==open.event.sourceCardId||e.abilityId!==open.event.abilityId||e.roundNumber!==open.event.roundNumber||e.details?.cohort!==JSON.stringify(open.proof.cohort))return false;
  const paid=paymentRows.filter(({value:v})=>v.triggerEventId===e.resultId),assigned=assignmentRows.filter(({value:v})=>v.resultId==='participant-defeat:'+e.resultId);
  if(choice==='pay'){
   if(paid.length!==1||assigned.length)return false;const q=paid[0]!,v=q.value;
   if(q.position<=open.position||q.position>=position||v.playerId!==e.playerId||v.controllerId!==e.playerId||v.visibility!==e.playerId||v.sourceCardId!==e.sourceCardId||v.abilityId!==e.abilityId||v.resource!=='command_seals'||!Number.isSafeInteger(v.before)||v.before!<1||v.after!==v.before!-1||v.delta!==-1||v.details?.paymentKey!==e.resultId||v.details.round!==String(e.roundNumber))return false;
   const moves=doEventPositionsOfTypesInOrder(r.events,['visual_card_transition_committed']).filter(({value:m,position:i})=>i>q.position&&i<position&&m.sourceCardId===e.sourceCardId&&m.abilityId===e.abilityId&&m.playerId===e.playerId&&m.visibility===e.playerId&&m.fromZone==='hand'&&m.toZone==='deck'&&m.details?.transitionKind==='return_to_deck');
   if(!exact(moves.map(({value:m})=>m.cardInstanceId),open.proof.cohort))return false;
  }else if(paid.length||assigned.length!==2||assigned[0]!.position<=open.position||assigned[1]!.position>=position||assigned[0]!.value.playerId!==e.playerId||assigned[0]!.value.sourceCardId!==e.sourceCardId||assigned[0]!.value.abilityId!==e.abilityId||assigned[0]!.value.details?.cohort!==JSON.stringify(open.proof.cohort))return false;
  closed.add(e.resultId);
 }}
 for(const {value:e} of doEventPositionsOfTypesInOrder(r.events,[DISPUTE_PARENT_MOVE]))if(!e.resultId||!opened.has(e.resultId))return false;
 for(const {value:e} of paymentRows)if(!closed.has(e.triggerEventId!))return false;
 for(const {value:e} of assignmentRows)if(!closed.has(e.resultId!.slice('participant-defeat:'.length)))return false;
 const keys:string[]=[];someProcessedKeyWithPrefix(r.processedEvents,DISPUTE_HISTORY_PREFIX,key=>{keys.push(key);return false;});
 if(keys.length!==opened.size||new Set(keys).size!==keys.length||keys.some(key=>!opened.has(key.slice(DISPUTE_HISTORY_PREFIX.length))))return false;
 const pending=r.pendingDecision,live=[...opened.keys()].filter(id=>!closed.has(id));
 if(live.length){if(live.length!==1||!pending||pending.interaction?.kind!=='participant_dispute_v1'||pending.interaction.episodeId!==live[0]||!validDisputePending(s,pending))return false;}
 else if(pending?.interaction?.kind==='participant_dispute_v1')return false;
 return s.players.every(p=>disputeCohort(s,p.id).length<3||pending?.interaction?.kind==='participant_dispute_v1'&&pending.controllerId===p.id);
}
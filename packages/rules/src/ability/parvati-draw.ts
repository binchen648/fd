import type { GameState } from '../schema/game';
import type { AbilityEvent,AuthoringAbility,EffectContext,SafeEvent } from './types';
import { appendProcessedKey,doEventsOfType,doHasProcessedEvent,processedKeysWithPrefix } from '../do-incremental-capture';
import { committedFaceUpAttackPlayIndex,hasFaceUpAttackPlayEventFact } from './attack-entry-facts';
import { isActiveCardSource } from '../core/card-source-state';
import {isHistoricalParvatiSource} from './parvati-source';
import {nativeRoundAttempt} from './round-attempt-event';
import { DRAW_BONUS_FACT } from './master-deck-draw-bonus';

export const PARVATI_DRAW_SOURCE='servant.parvati.skill.sc-parvati-2';
export const PARVATI_DRAW='sc-parvati-2.on-play-draw';
export const PARVATI_DRAW_EFFECT='parvati_imaginary_draw_optional_discard';
export const PARVATI_DRAW_FINISH='parvati_imaginary_finish_draw';
const START='parvati_imaginary_draw_started',DONE='parvati_imaginary_draw_finished';
const DISCARD='parvati_imaginary_draw_discard_committed';
const FORMAL='parvati_imaginary_formal_play';
const PREFIX='parvati-imaginary-draw:';
const exactKeys=(v:object,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const rows=(s:GameState,type:string)=>doEventsOfType(s.abilityRuntime?.events??[],type).filter(e=>e.type===type);
function marker(e:SafeEvent){return PREFIX+JSON.stringify([e.type,e.playerId,e.sourceCardId,e.roundNumber,e.triggerEventId,e.details?.playSequence,e.details?.phase,e.details?.epoch,e.details?.outcome,e.details?.baseId,e.details?.settledZone,e.details?.settledController]);}
export function isParvatiDrawAbility(a:AuthoringAbility|undefined,definitionId:string):boolean{
 return definitionId===PARVATI_DRAW_SOURCE&&a?.id===PARVATI_DRAW&&a.kind==='forced_trigger'&&a.activation.trigger==='on_card_played'&&
 a.activation.requiresSourceState==='active'&&a.effects.length===1&&a.effects[0]?.type===PARVATI_DRAW_EFFECT&&exactKeys(a.effects[0],['type'])&&
 !a.targets.length&&!a.cost.length&&!a.conditions.length&&a.execution.mode==='automatic';
}
function genuineEvent(s:GameState,ctx:EffectContext):boolean {
 const e=ctx.event,r=s.abilityRuntime;
 return !!r&&ctx.abilityId===PARVATI_DRAW&&!ctx.eventSource&&!!e&&e.type==='on_card_played'&&e.playerId===ctx.controllerId&&e.sourceCardId===ctx.sourceCardId&&
 /^play-[1-9][0-9]*$/.test(e.id)&&doHasProcessedEvent(r.processedEvents,e.id)&&
 hasFaceUpAttackPlayEventFact(e,ctx.sourceCardId,ctx.controllerId,'servant_skill');
}
/** Written by the native formal-play callback before the forced on-play effect. */
export function recordParvatiFormalDrawPlay(s:GameState,event:AbilityEvent):void{
 const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===event.sourceCardId),actor=event.playerId;
 if(!r||!source||source.definitionId!==PARVATI_DRAW_SOURCE||!actor||!hasFaceUpAttackPlayEventFact(event,source.instanceId,actor,'servant_skill')||
   committedFaceUpAttackPlayIndex(s,source,actor)===undefined||!isActiveCardSource(s,source.instanceId))return;
 const sequence=r.cardState[source.instanceId]?.playedAtSequence;
 if(!Number.isSafeInteger(sequence))return;
 const proof:SafeEvent={type:FORMAL,playerId:actor,visibility:actor,sourceCardId:source.instanceId,abilityId:PARVATI_DRAW,roundNumber:s.round.roundNumber,
   triggerEventId:event.id,details:{playSequence:String(sequence),phase:s.round.activePhase,epoch:String(nativeRoundAttempt(s))}};
 r.events.push(proof);appendProcessedKey(r.processedEvents,marker(proof));
}
function validStart(s:GameState,e:SafeEvent):boolean{
 const r=s.abilityRuntime,seq=Number(e.details?.playSequence),eventNumber=Number(e.triggerEventId?.slice(5));
 if(!r||!exactKeys(e,['type','playerId','visibility','sourceCardId','abilityId','roundNumber','triggerEventId','details'])||
 !e.details||!exactKeys(e.details,['playSequence','phase','epoch'])||!['preparation','advance','action','battle','round_end'].includes(e.details.phase??'')||e.abilityId!==PARVATI_DRAW||!e.playerId||e.visibility!==e.playerId||
 !e.sourceCardId||!s.players.some(p=>p.id===e.playerId)||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||
 !Number.isSafeInteger(seq)||seq<1||seq>r.sequence||String(seq)!==e.details.playSequence||!/^play-[1-9][0-9]*$/.test(e.triggerEventId??'')||
 !Number.isSafeInteger(eventNumber)||eventNumber<=seq||eventNumber>r.sequence||!doHasProcessedEvent(r.processedEvents,e.triggerEventId!)||
 !doHasProcessedEvent(r.processedEvents,marker(e)))return false;
 const index=r.events.indexOf(e);if(index<0||e.details.epoch!==String(nativeRoundAttempt(s,e.roundNumber!,index))||!isHistoricalParvatiSource(s,e.sourceCardId,PARVATI_DRAW_SOURCE,e.playerId,e.roundNumber!,index))return false;
 const proof=rows(s,FORMAL).filter(row=>row.playerId===e.playerId&&row.sourceCardId===e.sourceCardId&&row.roundNumber===e.roundNumber&&row.triggerEventId===e.triggerEventId);
 if(proof.length!==1||proof[0]!.visibility!==e.playerId||proof[0]!.abilityId!==PARVATI_DRAW||proof[0]!.details?.playSequence!==e.details.playSequence||
    proof[0]!.details.phase!==e.details.phase||proof[0]!.details.epoch!==e.details.epoch||!doHasProcessedEvent(r.processedEvents,marker(proof[0]!))||r.events.indexOf(proof[0]!)>=index)return false;
 return r.events.slice(0,index).some(row=>row.type==='visual_card_transition_committed'&&row.playerId===e.playerId&&row.cardInstanceId===e.sourceCardId&&
   ['skill','hand','discard'].includes(row.fromZone??'')&&row.toZone==='attack_area');
}
function startFor(s:GameState,ctx:EffectContext,round:number):SafeEvent|undefined {
 if(!genuineEvent(s,ctx))return;
 const matches=rows(s,START).filter(e=>e.playerId===ctx.controllerId&&e.sourceCardId===ctx.sourceCardId&&e.roundNumber===round&&e.triggerEventId===ctx.event!.id);
 return matches.length===1&&validStart(s,matches[0]!)?matches[0]:undefined;
}
function matchingDone(s:GameState,start:SafeEvent):SafeEvent[]{
 return rows(s,DONE).filter(e=>e.playerId===start.playerId&&e.sourceCardId===start.sourceCardId&&e.roundNumber===start.roundNumber&&e.triggerEventId===start.triggerEventId);
}
export function beginParvatiDraw(s:GameState,ctx:EffectContext,a:AuthoringAbility):boolean {
 const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===ctx.sourceCardId),seq=r?.cardState[ctx.sourceCardId]?.playedAtSequence;
 if(!r||!source||source.controllerPlayerId!==ctx.controllerId||!isActiveCardSource(s,source.instanceId)||
 !isParvatiDrawAbility(a,source.definitionId)||!genuineEvent(s,ctx)||committedFaceUpAttackPlayIndex(s,source,ctx.controllerId)===undefined||
 !Number.isSafeInteger(seq)||rows(s,START).some(e=>e.triggerEventId===ctx.event!.id&&e.sourceCardId===source.instanceId))return false;
 const e:SafeEvent={type:START,playerId:ctx.controllerId,visibility:ctx.controllerId,sourceCardId:source.instanceId,abilityId:PARVATI_DRAW,
  roundNumber:s.round.roundNumber,triggerEventId:ctx.event!.id,details:{playSequence:String(seq),phase:s.round.activePhase,epoch:String(nativeRoundAttempt(s))}};
 r.events.push(e);appendProcessedKey(r.processedEvents,marker(e));return validStart(s,e);
}
export function validParvatiDrawParent(s:GameState,ctx:EffectContext,suffix:unknown,round:number,historical=false,phaseAtUse?:string):boolean{
 const start=startFor(s,ctx,round);
 return !!start&&Array.isArray(suffix)&&suffix.length===1&&suffix[0]?.type===PARVATI_DRAW_FINISH&&exactKeys(suffix[0],['type'])&&
 !ctx.branchTrace&&!Object.keys(ctx.selections).length&&!Object.keys(ctx.variables).length&&(!ctx.bindings||!Object.keys(ctx.bindings).length)&&
 (historical?phaseAtUse===start.details?.phase:s.round.activePhase===start.details?.phase&&start.details?.epoch===String(nativeRoundAttempt(s))&&matchingDone(s,start).length===0);
}
/** The printed option refers to the first actually drawn entity, not extra
 * bonus draws nor a reconstructed set of current hand cards. */
function firstDraw(s:GameState,start:SafeEvent):SafeEvent|undefined{
 const r=s.abilityRuntime!,at=r.events.indexOf(start),visual:SafeEvent[]=[],chain:SafeEvent[]=[];
 for(let i=at+1;i<r.events.length;i++){
  const e=r.events[i]!;
  if((e.type===START||e.type===DONE||e.type===FORMAL)&&e.sourceCardId===start.sourceCardId&&e.playerId===start.playerId)break;
  if(e.sourceCardId!==start.sourceCardId||e.playerId!==start.playerId||e.abilityId!==PARVATI_DRAW||e.visibility!==start.playerId||!e.cardInstanceId)continue;
  if(e.type==='visual_deck_draw_committed')visual.push(e);
  if(e.type===DRAW_BONUS_FACT)chain.push(e);
 }
 if(!chain.length)return visual.length===1?visual[0]:undefined;
 const base=chain.filter(e=>e.details?.kind==='base'&&e.details.baseRequested==='1'&&e.roundNumber===start.roundNumber);
 if(base.length!==1||chain.some(e=>e.triggerEventId!==base[0]!.triggerEventId)||visual.length!==chain.length||
    !chain.every((e,i)=>e.cardInstanceId===visual[i]?.cardInstanceId))return;
 return visual.find(e=>e.cardInstanceId===base[0]!.cardInstanceId);
}
export function pendingParvatiDrawnCard(s:GameState,ctx:EffectContext):string|undefined{
 const start=startFor(s,ctx,s.round.roundNumber);
 if(!start||matchingDone(s,start).length)return;
 const draw=firstDraw(s,start),c=s.cards.find(c=>c.instanceId===draw?.cardInstanceId);
 return c?.zone==='hand'&&c.controllerPlayerId===ctx.controllerId?c.instanceId:undefined;
}
export function finishParvatiDraw(s:GameState,ctx:EffectContext,outcome:'keep'|'discard'|'none'):boolean{
 const r=s.abilityRuntime,start=startFor(s,ctx,s.round.roundNumber);
 if(!r||!start||matchingDone(s,start).length)return false;
 const drawn=firstDraw(s,start),physical=s.cards.find(c=>c.instanceId===drawn?.cardInstanceId);
 if(outcome==='keep'&&(physical?.zone!=='hand'||physical.controllerPlayerId!==ctx.controllerId)||outcome==='discard'&&physical?.zone!=='discard'||outcome==='none'&&physical?.zone==='hand'&&physical.controllerPlayerId===ctx.controllerId)return false;
 if(outcome==='discard'){
   r.events.push({type:DISCARD,playerId:ctx.controllerId,visibility:ctx.controllerId,sourceCardId:ctx.sourceCardId,abilityId:PARVATI_DRAW,roundNumber:start.roundNumber!,triggerEventId:start.triggerEventId!,cardInstanceId:physical!.instanceId,fromZone:'hand',toZone:'discard'});
 }
 const e:SafeEvent={...start,type:DONE,details:{...start.details!,outcome,baseId:drawn?.cardInstanceId??'',settledZone:physical?.zone??'',settledController:physical?.controllerPlayerId??''}};
 r.events.push(e);appendProcessedKey(r.processedEvents,marker(e));return true;
}
export function validParvatiDrawHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const starts=rows(s,START),done=rows(s,DONE),formal=rows(s,FORMAL),keys=processedKeysWithPrefix(r.processedEvents,PREFIX);
 if(starts.length+done.length+formal.length!==keys.length||new Set(keys).size!==keys.length||
 new Set([...starts,...done,...formal].map(marker)).size!==keys.length||
 new Set(starts.map(e=>JSON.stringify([e.playerId,e.sourceCardId,e.triggerEventId]))).size!==starts.length||
 !starts.every(e=>validStart(s,e))||!formal.every(e=>e.abilityId===PARVATI_DRAW&&!!e.playerId&&!!e.sourceCardId&&e.visibility===e.playerId&&
  !!e.roundNumber&&!!e.triggerEventId&&!!e.details&&exactKeys(e.details,['playSequence','phase','epoch'])&&doHasProcessedEvent(r.processedEvents,marker(e))&&
  e.details.epoch===String(nativeRoundAttempt(s,e.roundNumber,r.events.indexOf(e)))&&
  isHistoricalParvatiSource(s,e.sourceCardId,PARVATI_DRAW_SOURCE,e.playerId,e.roundNumber,r.events.indexOf(e))))return false;
 for(const e of done){
  const start=starts.find(row=>row.playerId===e.playerId&&row.sourceCardId===e.sourceCardId&&row.roundNumber===e.roundNumber&&row.triggerEventId===e.triggerEventId);
  if(!start||!e.details||!exactKeys(e.details,['playSequence','phase','epoch','outcome','baseId','settledZone','settledController'])||e.details.playSequence!==start.details?.playSequence||e.details.phase!==start.details?.phase||e.details.epoch!==start.details?.epoch||
   !['keep','discard','none'].includes(e.details.outcome??'')||e.abilityId!==PARVATI_DRAW||e.visibility!==e.playerId||
   !exactKeys(e,Object.keys(start))||r.events.indexOf(e)<=r.events.indexOf(start)||!doHasProcessedEvent(r.processedEvents,marker(e)))return false;
  const drawn=firstDraw(s,start);
  if(e.details.baseId!==(drawn?.cardInstanceId??'')||e.details.outcome!=='none'&&!drawn||
    e.details.outcome==='keep'&&(e.details.settledZone!=='hand'||e.details.settledController!==e.playerId)||
    e.details.outcome==='discard'&&e.details.settledZone!=='discard'||e.details.outcome==='none'&&e.details.settledZone==='hand'&&e.details.settledController===e.playerId||
    !drawn&&(e.details.settledZone!==''||e.details.settledController!==''))return false;
  if(e.details.outcome==='none'&&drawn){
   const drawIndex=r.events.indexOf(drawn),doneIndex=r.events.indexOf(e);
   // An exact actual drawn card returned to the deck by an intervening resolution,
   // not a falsified 'none' declaration, accounts for the paid dispute branch.
   if(e.details.settledZone==='deck'&&!r.events.slice(drawIndex+1,doneIndex).some(move=>move.type==='visual_card_transition_committed'&&move.cardInstanceId===drawn.cardInstanceId&&move.playerId===e.playerId&&move.fromZone==='hand'&&move.toZone==='deck'))return false;
  }
  const discarded=rows(s,DISCARD).filter(f=>f.triggerEventId===e.triggerEventId&&f.sourceCardId===e.sourceCardId);
  if(e.details.outcome==='discard'){
   const proof=discarded[0];
   if(discarded.length!==1||!proof||proof.playerId!==e.playerId||proof.visibility!==e.playerId||proof.abilityId!==PARVATI_DRAW||proof.roundNumber!==e.roundNumber||proof.cardInstanceId!==drawn?.cardInstanceId||proof.fromZone!=='hand'||proof.toZone!=='discard'||r.events.indexOf(proof)!==r.events.indexOf(e)-1)return false;
  } else if(discarded.length)return false;
 }
 if(rows(s,DISCARD).some(f=>!done.some(e=>e.triggerEventId===f.triggerEventId&&e.sourceCardId===f.sourceCardId&&e.details?.outcome==='discard')))return false;
 // Reverse every actual draw to the nearest preceding formal callback, not any older play of the same physical skill.
 // A guarded or legally closed callback with no draw does not demand a START receipt.
 for(const draw of rows(s,'visual_deck_draw_committed').filter(e=>e.abilityId===PARVATI_DRAW)){
  const drawAt=r.events.indexOf(draw),predecessors=formal.filter(f=>f.playerId===draw.playerId&&f.sourceCardId===draw.sourceCardId&&r.events.indexOf(f)<drawAt);
  const proof=predecessors[predecessors.length-1];if(!proof)return false;
  const matching=starts.filter(start=>start.playerId===proof.playerId&&start.sourceCardId===proof.sourceCardId&&start.triggerEventId===proof.triggerEventId&&start.roundNumber===proof.roundNumber&&start.details?.epoch===proof.details?.epoch&&r.events.indexOf(start)>r.events.indexOf(proof)&&r.events.indexOf(start)<drawAt);
  if(matching.length!==1||matchingDone(s,matching[0]!).some(e=>r.events.indexOf(e)<drawAt))return false;
 }
 return starts.every(start=>{
  const completions=matchingDone(s,start);
  if(completions.length===1)return true;
  const pending=r.pendingDecision;
  return completions.length===0&&start.roundNumber===s.round.roundNumber&&pending?.context.abilityId===PARVATI_DRAW&&
    pending.context.controllerId===start.playerId&&pending.context.sourceCardId===start.sourceCardId&&pending.context.event?.id===start.triggerEventId;
 });
}

import type { GameState } from '../schema/game';
import type { AuthoringAbility,EffectContext,SafeEvent } from './types';
import { appendProcessedKey,doEventsOfType,doHasProcessedEvent,processedKeysWithPrefix } from '../do-incremental-capture';
import { committedFaceUpAttackPlayIndex,hasFaceUpAttackPlayEventFact } from './attack-entry-facts';
import { isActiveCardSource } from '../core/card-source-state';
import { readMeltCopyOrigin } from './meltryllis-copy-origin';
import { dissolvedTemporarySource } from './temporary-attacks';
import { DRAW_BONUS_FACT } from './master-deck-draw-bonus';

export const PARVATI_DRAW_SOURCE='servant.parvati.skill.sc-parvati-2';
export const PARVATI_DRAW='sc-parvati-2.on-play-draw';
export const PARVATI_DRAW_EFFECT='parvati_imaginary_draw_optional_discard';
export const PARVATI_DRAW_FINISH='parvati_imaginary_finish_draw';
const START='parvati_imaginary_draw_started',DONE='parvati_imaginary_draw_finished';
const PREFIX='parvati-imaginary-draw:';
const exactKeys=(v:object,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const rows=(s:GameState,type:string)=>doEventsOfType(s.abilityRuntime?.events??[],type).filter(e=>e.type===type);
function marker(e:SafeEvent){return PREFIX+JSON.stringify([e.type,e.playerId,e.sourceCardId,e.roundNumber,e.triggerEventId,e.details?.playSequence,e.details?.outcome]);}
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
function validStart(s:GameState,e:SafeEvent):boolean{
 const r=s.abilityRuntime,seq=Number(e.details?.playSequence),eventNumber=Number(e.triggerEventId?.slice(5));
 if(!r||!exactKeys(e,['type','playerId','visibility','sourceCardId','abilityId','roundNumber','triggerEventId','details'])||
 !e.details||!exactKeys(e.details,['playSequence','phase'])||!['preparation','advance','action','battle','round_end'].includes(e.details.phase??'')||e.abilityId!==PARVATI_DRAW||!e.playerId||e.visibility!==e.playerId||
 !e.sourceCardId||!s.players.some(p=>p.id===e.playerId)||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||
 !Number.isSafeInteger(seq)||seq<1||seq>r.sequence||String(seq)!==e.details.playSequence||!/^play-[1-9][0-9]*$/.test(e.triggerEventId??'')||
 !Number.isSafeInteger(eventNumber)||eventNumber<=seq||eventNumber>r.sequence||!doHasProcessedEvent(r.processedEvents,e.triggerEventId!)||
 !doHasProcessedEvent(r.processedEvents,marker(e)))return false;
 const source=s.cards.find(c=>c.instanceId===e.sourceCardId),dissolved=dissolvedTemporarySource(s,e.sourceCardId);
 if(source?.definitionId!==PARVATI_DRAW_SOURCE&&readMeltCopyOrigin(s,e.sourceCardId,e.playerId,e.roundNumber!,true)?.definitionId!==PARVATI_DRAW_SOURCE&&
 !(dissolved?.controllerId===e.playerId&&dissolved.details?.definitionId===PARVATI_DRAW_SOURCE))return false;
 const index=r.events.indexOf(e);if(index<0)return false;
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
  roundNumber:s.round.roundNumber,triggerEventId:ctx.event!.id,details:{playSequence:String(seq),phase:s.round.activePhase}};
 r.events.push(e);appendProcessedKey(r.processedEvents,marker(e));return validStart(s,e);
}
export function validParvatiDrawParent(s:GameState,ctx:EffectContext,suffix:unknown,round:number,historical=false,phaseAtUse?:string):boolean{
 const start=startFor(s,ctx,round);
 return !!start&&Array.isArray(suffix)&&suffix.length===1&&suffix[0]?.type===PARVATI_DRAW_FINISH&&exactKeys(suffix[0],['type'])&&
 !ctx.branchTrace&&!Object.keys(ctx.selections).length&&!Object.keys(ctx.variables).length&&(!ctx.bindings||!Object.keys(ctx.bindings).length)&&
 (historical?phaseAtUse===start.details?.phase:s.round.activePhase===start.details?.phase&&matchingDone(s,start).length===0);
}
/** The printed option refers to the first actually drawn entity, not extra
 * bonus draws nor a reconstructed set of current hand cards. */
function firstDraw(s:GameState,start:SafeEvent):SafeEvent|undefined{
 const r=s.abilityRuntime!,at=r.events.indexOf(start),visual:SafeEvent[]=[],chain:SafeEvent[]=[];
 for(let i=at+1;i<r.events.length;i++){
  const e=r.events[i]!;
  if((e.type===START||e.type===DONE)&&e.sourceCardId===start.sourceCardId&&e.playerId===start.playerId)break;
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
 const e:SafeEvent={...start,type:DONE,details:{...start.details!,outcome}};
 r.events.push(e);appendProcessedKey(r.processedEvents,marker(e));return true;
}
export function validParvatiDrawHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const starts=rows(s,START),done=rows(s,DONE),keys=processedKeysWithPrefix(r.processedEvents,PREFIX);
 if(starts.length+done.length!==keys.length||new Set(keys).size!==keys.length||
 new Set([...starts,...done].map(marker)).size!==keys.length||
 new Set(starts.map(e=>JSON.stringify([e.playerId,e.sourceCardId,e.triggerEventId]))).size!==starts.length||
 !starts.every(e=>validStart(s,e)))return false;
 for(const e of done){
  const start=starts.find(row=>row.playerId===e.playerId&&row.sourceCardId===e.sourceCardId&&row.roundNumber===e.roundNumber&&row.triggerEventId===e.triggerEventId);
  if(!start||!e.details||!exactKeys(e.details,['playSequence','phase','outcome'])||e.details.playSequence!==start.details?.playSequence||e.details.phase!==start.details?.phase||
   !['keep','discard','none'].includes(e.details.outcome??'')||e.abilityId!==PARVATI_DRAW||e.visibility!==e.playerId||
   !exactKeys(e,Object.keys(start))||r.events.indexOf(e)<=r.events.indexOf(start)||!doHasProcessedEvent(r.processedEvents,marker(e)))return false;
  if(e.details.outcome!=='none'&&!firstDraw(s,start))return false;
 }
 return starts.every(start=>{
  const completions=matchingDone(s,start);
  if(completions.length===1)return true;
  const pending=r.pendingDecision;
  return completions.length===0&&start.roundNumber===s.round.roundNumber&&pending?.context.abilityId===PARVATI_DRAW&&
    pending.context.controllerId===start.playerId&&pending.context.sourceCardId===start.sourceCardId&&pending.context.event?.id===start.triggerEventId;
 });
}

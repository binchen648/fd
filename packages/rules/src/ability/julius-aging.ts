import type { GameState } from '../schema/game';
import type { AuthoringAbility,EffectContext,ExecutableCardDefinition } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { exactKeys,isInnateMasterAbilityDefinition } from './native-master-contracts';
import { doHasProcessedEvent, appendProcessedKey, doEventsOfType, doEventsOfTypesInOrder, processedKeysWithPrefix } from '../do-incremental-capture';
import { JULIUS_AGING_SOURCE,JULIUS_AGING,JULIUS_AGING_EFFECT,isJuliusAgingAbility,JULIUS_AGING_MODE,JULIUS_AGING_DISCARD,JULIUS_AGING_REMOVE,JULIUS_AGING_RANDOM } from './julius-aging-contract';

function canonicalJuliusAgingSource(s:GameState,ctx:EffectContext,a:AuthoringAbility,historical=false):boolean {
 const r=s.abilityRuntime,actor=ctx.controllerId;
 const c=s.cards.find(c=>c.instanceId===ctx.sourceCardId),event=ctx.event;
 const d=r?.pack.cards[JULIUS_AGING_SOURCE] as ExecutableCardDefinition|undefined;
 return !!r&&ctx.abilityId===JULIUS_AGING&&
  isJuliusAgingAbility(a,JULIUS_AGING_SOURCE)&&d?.ownerId==='master.julius'&&isInnateMasterAbilityDefinition(d)&&d.initialZone==='skill'&&
  s.players.some(p=>p.id===actor&&(historical||p.status==='active')&&p.masterCardId==='master.julius')&&
  !!c&&c.instanceId===actor+'-'+JULIUS_AGING_SOURCE&&c.definitionId===JULIUS_AGING_SOURCE&&c.ownerPlayerId===actor&&(historical||c.controllerPlayerId===actor)&&
  !c.generatedBy&&!!event&&exactKeys(event,['id','type'])&&event.type==='round_end'&&
  /^phase-[1-9][0-9]*$/.test(event.id)&&doHasProcessedEvent(r.processedEvents,event.id);
}
export function juliusAgingInventory(s:GameState,actor:string) {
 const discard=s.cards.filter(c=>c.zone==='discard'&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor).map(c=>c.instanceId);
 const hand=s.cards.filter(c=>c.zone==='hand'&&c.controllerPlayerId===actor).map(c=>c.instanceId);
 const modes=[...(discard.length>=2?[JULIUS_AGING_REMOVE]:[]),...(hand.length?[JULIUS_AGING_RANDOM]:[])];
 return {discard,hand,modes};
}
export function juliusAgingMode(s:GameState,ctx:EffectContext):string|undefined {
 const selected=ctx.selections[JULIUS_AGING_MODE];
 const {modes}=juliusAgingInventory(s,ctx.controllerId);
 if(selected!==undefined)return selected.length===1&&modes.includes(selected[0]!)?selected[0]:undefined;
 return modes.length===1?modes[0]:undefined;
}
export function juliusAgingDiscardSelection(s:GameState,ctx:EffectContext):string[]|undefined {
 const selected=ctx.selections[JULIUS_AGING_DISCARD];
 const {discard}=juliusAgingInventory(s,ctx.controllerId);
 return selected?.length===2&&new Set(selected).size===2&&selected.every(id=>discard.includes(id))?selected:undefined;
}

const START='julius_aging_started',FALLBACK='julius_aging_fallback_started',DONE='julius_aging_settled';
const PREFIX='julius-aging:';
const marker=(round:number,actor:string,eventId:string,type:string)=>PREFIX+round+':'+actor+':'+eventId+':'+type;
function proof(s:GameState,ctx:EffectContext,type:string,round=s.round.roundNumber):boolean {
 const r=s.abilityRuntime,id=ctx.event?.id;
 if(!r||!id)return false;
 const rows=doEventsOfType(r.events,type).filter(e=>e.type===type&&e.roundNumber===round&&e.playerId===ctx.controllerId&&e.sourceCardId===ctx.sourceCardId&&e.abilityId===JULIUS_AGING&&e.triggerEventId===id);
 return rows.length===1&&doHasProcessedEvent(r.processedEvents,marker(round,ctx.controllerId,id,type));
}
function record(s:GameState,ctx:EffectContext,type:string,details?:Record<string,string>):void {
 const r=s.abilityRuntime!,eventId=ctx.event!.id;
 appendProcessedKey(r.processedEvents,marker(s.round.roundNumber,ctx.controllerId,eventId,type));
 r.events.push({type,roundNumber:s.round.roundNumber,playerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,abilityId:JULIUS_AGING,triggerEventId:eventId,...(details?{details}:{})});
}
export function validJuliusAgingSource(s:GameState,ctx:EffectContext,a:AuthoringAbility):boolean {
 if(s.round.activePhase!=='round_end'||!canonicalJuliusAgingSource(s,ctx,a)||proof(s,ctx,DONE))return false;
 if(proof(s,ctx,START))return true;
 const c=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
 return !s.abilityRuntime!.preventEffects&&c?.zone==='skill'&&isActiveAbilitySource(s,c.instanceId);
}
export function beginJuliusAging(s:GameState,ctx:EffectContext,a:AuthoringAbility):boolean {
 if(!validJuliusAgingSource(s,ctx,a))return false;
 if(!proof(s,ctx,START))record(s,ctx,START);
 return true;
}
export function juliusAgingFallbackStarted(s:GameState,ctx:EffectContext):boolean {
 return proof(s,ctx,FALLBACK);
}
export function startJuliusAgingFallback(s:GameState,ctx:EffectContext):boolean {
 const inventory=juliusAgingInventory(s,ctx.controllerId);
 if(!proof(s,ctx,START)||proof(s,ctx,FALLBACK)||inventory.modes.length||Object.keys(ctx.selections).length)return false;
 record(s,ctx,FALLBACK,{handCount:String(inventory.hand.length),discardCount:String(inventory.discard.length)});return true;
}
export function settleJuliusAging(s:GameState,ctx:EffectContext,mode:string,ids:string[]):boolean {
 if(!proof(s,ctx,START)||proof(s,ctx,DONE))return false;
 record(s,ctx,DONE,{mode,ids:JSON.stringify(ids)});return true;
}
export function juliusAgingDrawParent(s:GameState,ctx:EffectContext,a:AuthoringAbility,suffix:unknown,round:number,historical:boolean,phaseAtUse?:string):boolean {
 if((historical?phaseAtUse:s.round.activePhase)!=='round_end'||!canonicalJuliusAgingSource(s,ctx,a,historical)||!Array.isArray(suffix)||
    suffix.length!==1||suffix[0]?.type!==JULIUS_AGING_EFFECT||Object.keys(suffix[0]).length!==1||
    Object.keys(ctx.selections).length||Object.keys(ctx.variables).length||ctx.branchTrace||ctx.bindings&&Object.keys(ctx.bindings).length)return false;
 return proof(s,ctx,START,round)&&proof(s,ctx,FALLBACK,round)&&(historical||!proof(s,ctx,DONE,round));
}
export function validJuliusAgingForRestore(s:GameState):boolean {
 const r=s.abilityRuntime;
 const rows=doEventsOfTypesInOrder(r?.events??[],[START,FALLBACK,DONE]);
 const moves=doEventsOfTypesInOrder(r?.events??[],['visual_card_transition_committed','random_hand_discard','visual_deck_draw_committed']).filter(e=>e.abilityId===JULIUS_AGING);
 const keys=processedKeysWithPrefix(r?.processedEvents,PREFIX);
 if(!rows.length&&!keys.length)return moves.length===0;
 if(!r||rows.length!==keys.length||new Set(keys).size!==keys.length)return false;
 const seen=new Set<string>(),claimedMoves=new Set<unknown>();
 for(const e of rows){
  const actor=e.playerId,round=e.roundNumber,eventId=e.triggerEventId;
  if(!actor||!Number.isSafeInteger(round)||round!<1||round!>s.round.roundNumber||!eventId||!/^phase-[1-9][0-9]*$/.test(eventId)||
    e.sourceCardId!==actor+'-'+JULIUS_AGING_SOURCE||e.abilityId!==JULIUS_AGING||!s.players.some(p=>p.id===actor&&p.masterCardId==='master.julius')||
    !s.cards.some(c=>c.instanceId===e.sourceCardId&&c.definitionId===JULIUS_AGING_SOURCE&&c.ownerPlayerId===actor&&!c.generatedBy))return false;
  if(!doHasProcessedEvent(r.processedEvents,eventId))return false;
  const fields=['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId'];
  if(!exactKeys(e,e.type===START?fields:[...fields,'details']))return false;
  if(e.type===FALLBACK&&(!exactKeys(e.details,['handCount','discardCount'])||e.details?.handCount!=='0'||!['0','1'].includes(e.details?.discardCount??'')))return false;
  if(e.type===DONE&&!exactKeys(e.details,['mode','ids']))return false;
  const id=marker(round!,actor,eventId,e.type);
  if(seen.has(id)||!keys.includes(id))return false;
  if(e.type!==START&&!seen.has(marker(round!,actor,eventId,START)))return false;
  if(e.type===DONE){
   const mode=e.details?.mode,raw=e.details?.ids;
   let ids:unknown;try{ids=JSON.parse(raw??'');}catch{return false;}
   if(!Array.isArray(ids)||new Set(ids).size!==ids.length||!ids.every(i=>typeof i==='string'&&s.cards.some(c=>c.instanceId===i)))return false;
   if(mode===JULIUS_AGING_REMOVE?ids.length!==2:mode===JULIUS_AGING_RANDOM?ids.length!==1:mode==='unavailable'?ids.length!==0||!seen.has(marker(round!,actor,eventId,FALLBACK)):true)return false;
   const start=rows.find(row=>row.type===START&&row.roundNumber===round&&row.playerId===actor&&row.triggerEventId===eventId);
   const ownMoves=moves.filter(row=>row.sourceCardId===e.sourceCardId&&row.playerId===actor&&r.events.indexOf(row)>r.events.indexOf(start!)&&r.events.indexOf(row)<r.events.indexOf(e));
   const fallback=rows.find(row=>row.type===FALLBACK&&row.roundNumber===round&&row.playerId===actor&&row.triggerEventId===eventId);
   const draws=ownMoves.filter(row=>row.type==='visual_deck_draw_committed');
   if(draws.length>1||draws.length&&(!fallback||r.events.indexOf(draws[0]!)<r.events.indexOf(fallback)))return false;
   const committed=ownMoves.filter(row=>mode===JULIUS_AGING_REMOVE?row.type==='visual_card_transition_committed'&&row.fromZone==='discard'&&row.toZone==='removed_from_game':
       mode===JULIUS_AGING_RANDOM?row.type==='random_hand_discard'&&row.fromZone==='hand'&&row.toZone==='discard':false);
   if(committed.length!==ids.length||!committed.every(row=>ids.includes(row.cardInstanceId)))return false;
   for(const row of ownMoves){if(claimedMoves.has(row))return false;claimedMoves.add(row);}
  }
  seen.add(id);
 }
 if(moves.some(move=>!claimedMoves.has(move)&&!rows.some(e=>e.type===START&&e.sourceCardId===move.sourceCardId&&r.pendingDecision?.context.event?.id===e.triggerEventId&&r.events.indexOf(move)>r.events.indexOf(e))))return false;
 return rows.filter(e=>e.type===START).every(e=>seen.has(marker(e.roundNumber!,e.playerId!,e.triggerEventId!,DONE))||
   e.roundNumber===s.round.roundNumber&&s.round.activePhase==='round_end'&&(
    r.pendingDecision?.context.abilityId===JULIUS_AGING&&r.pendingDecision.context.sourceCardId===e.sourceCardId&&r.pendingDecision.context.event?.id===e.triggerEventId||
    r.responseWindows.some(w=>w.event.id===e.triggerEventId&&w.choices.some(c=>c.cardInstanceId===e.sourceCardId&&c.abilityId===JULIUS_AGING&&c.controllerId===e.playerId))));
}
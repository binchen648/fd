import { hasNativeRoundAttemptMarker } from './round-attempt-event';
import {exactVerifiedNurseryRestartReceipt} from './nursery-restart-source';
import {bonusRefillActualCount,readOrdinaryDrawChain} from './master-deck-draw-bonus';
import type { GameState } from '../schema/game';
import type { AuthoringAbility, ExecutableCardDefinition, PendingDecision, SafeEvent } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { doEventsOfTypesInOrder } from '../do-incremental-capture';
import { isAcceptedAutomaticRecycleKeepGainCounterAbility } from './deck-recycle-replay-growth-capability';
import { acceptedShiftedRefillDefinition,SHIFT_REFILL } from './deferred-refill-contract';

export const SHIFT_SKIP='deferred_ordinary_refill_skip', SHIFT_START='deferred_ordinary_refill_start',
 SHIFT_PAUSE='deferred_ordinary_refill_pause', SHIFT_COMPLETE='deferred_ordinary_refill_complete';
const kinds=[SHIFT_SKIP,SHIFT_START,SHIFT_PAUSE,SHIFT_COMPLETE] as const;
type Kind=(typeof kinds)[number];
type Claim={ownerId:string; sourceId:string; abilityId:string; round:number; key:string};
type Facts={claim:Claim;skip:SafeEvent;start?:SafeEvent;pauses:SafeEvent[];complete?:SafeEvent};
const keyOf=(round:number,ownerId:string,sourceId:string,abilityId:string)=>'deferred-refill:'+JSON.stringify([round,ownerId,sourceId,abilityId]);
const num=(x:unknown):number=>typeof x==='string'&&/^(0|[1-9][0-9]*)$/.test(x)?Number(x):-1;
export const ordinaryHandSize=(s:GameState,owner:string)=>s.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand').length;
function nativeSource(s:GameState,ownerId:string,sourceId:string,abilityId:string):AuthoringAbility|undefined {
 const r=s.abilityRuntime,p=s.players.find(x=>x.id===ownerId),c=s.cards.find(x=>x.instanceId===sourceId);
 if(!r||!p||!c||c.ownerPlayerId!==ownerId||c.controllerPlayerId!==ownerId||c.generatedBy!==undefined||
  c.instanceId!==ownerId+'-'+c.definitionId||!r.pack.characters?.[p.masterCardId]?.cardIds.includes(c.definitionId))return;
 const d=r.pack.cards[c.definitionId] as ExecutableCardDefinition|undefined;
 const a=d?.abilities.find(a=>a.id===abilityId);
 return a&&d?.ownerId===p.masterCardId&&acceptedShiftedRefillDefinition(a,d)?a:undefined;
}
export function liveShiftedRefillSource(s:GameState,ownerId:string):{sourceId:string;abilityId:string}|undefined {
 const r=s.abilityRuntime,p=s.players.find(x=>x.id===ownerId&&x.status==='active');
 if(!r||!p||r.preventEffects)return;
 const ids=r.pack.characters?.[p.masterCardId]?.cardIds??[];
 for(const id of ids){
   const sourceId=ownerId+'-'+id;
   const d=r.pack.cards[id];
   for(const a of d?.abilities??[]){
     if(!acceptedShiftedRefillDefinition(a,d as ExecutableCardDefinition))continue;
     if(nativeSource(s,ownerId,sourceId,a.id)&&s.cards.find(c=>c.instanceId===sourceId)?.zone==='skill'&&isActiveAbilitySource(s,sourceId))
       return {sourceId,abilityId:a.id};
   }
 }
}
function eventRows(s:GameState):SafeEvent[] {
 const r=s.abilityRuntime;if(!r)return [];
 return doEventsOfTypesInOrder(r.events,kinds);
}
function claimOf(e:SafeEvent):Claim|undefined {
 if(Object.keys(e).length!==9||!e.playerId||!e.sourceCardId||!e.abilityId||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||
   e.controllerId!==e.playerId||e.visibility!==e.playerId||
   e.triggerEventId!==keyOf(e.roundNumber!,e.playerId,e.sourceCardId,e.abilityId))return;
 return {ownerId:e.playerId,sourceId:e.sourceCardId,abilityId:e.abilityId,round:e.roundNumber!,key:e.triggerEventId};
}
function facts(s:GameState):Facts[]|undefined {
 const rows=eventRows(s),groups=new Map<string,SafeEvent[]>();
 for(const e of rows){const c=claimOf(e);if(!c||c.round>s.round.roundNumber||!nativeSource(s,c.ownerId,c.sourceId,c.abilityId))return;
   const entries=groups.get(c.key)??[];entries.push(e);groups.set(c.key,entries);}
 const out:Facts[]=[];
 for(const group of groups.values()){
  const skip=group.filter(e=>e.type===SHIFT_SKIP),start=group.filter(e=>e.type===SHIFT_START),
   pauses=group.filter(e=>e.type===SHIFT_PAUSE),complete=group.filter(e=>e.type===SHIFT_COMPLETE);
  if(skip.length!==1||start.length>1||complete.length>1||(!start.length&&(pauses.length||complete.length)))return;
  const chronology=[...skip,...start,...pauses,...complete];
  if(chronology.some((event,index)=>event!==group[index]))return;
  const c=claimOf(skip[0]!)!,cursor=num(skip[0]!.details?.cursor);
  const details=skip[0]!.details,startSeat=num(details?.startingSeat);
  let order:unknown;try{order=JSON.parse(details?.order??'');}catch{return;}
  if(!Array.isArray(order)||!order.every(id=>typeof id==='string'&&s.players.some(p=>p.id===id))||new Set(order).size!==order.length||
     cursor<1||cursor>order.length*2||cursor%2!==1||order[(cursor-1)/2]!==c.ownerId||!s.players.some(p=>p.seat===startSeat)||
     Object.keys(details??{}).length!==3)return;
  const sorted=s.players.filter(p=>order.includes(p.id)).sort((a,b)=>Number(a.seat<startSeat)-Number(b.seat<startSeat)||a.seat-b.seat).map(p=>p.id);
  if(JSON.stringify(sorted)!==JSON.stringify(order))return;
  if(c.round===s.round.roundNumber&&s.round.activePhase==='round_start'&&
     (startSeat!==(s.round.startingSeat??1)||order.length!==s.players.filter(p=>p.status==='active').length||
      order.some(id=>!s.players.some(p=>p.id===id&&p.status==='active'))))return;
  const consumed=(s as GameState&{modeState?:{roundOpening?:{drawCursor?:number}}}).modeState?.roundOpening?.drawCursor;
  if(c.round===s.round.roundNumber&&s.round.activePhase==='round_start'&&consumed!==undefined&&consumed<cursor)return;
  const x=start[0],done=complete[0];
  if(x&&(num(x.details?.requested)<0||num(x.details?.requested)>3||
   num(x.details?.initialHand)<0||num(x.details?.initialHand)>s.cards.length||num(x.details?.requested)!==Math.max(0,3-num(x.details?.initialHand))||Object.keys(x.details??{}).length!==2))return;
  const extra=done?bonusRefillActualCount(s,c.ownerId,c.sourceId,c.abilityId,c.round,num(x!.details?.requested)):undefined;
  if(done&&(num(done.details?.finalHand)<0||Object.keys(done.details??{}).length!==1||(extra===undefined&&num(done.details?.finalHand)<num(x!.details?.initialHand))||
    (extra===undefined?num(done.details?.finalHand)-num(x!.details?.initialHand)>num(x!.details?.requested):extra!==num(done.details?.finalHand)-num(x!.details?.initialHand))))return;
  let previous=Number.POSITIVE_INFINITY;
  const seen=new Set<string>();
  for(const p of pauses){
    const id=p.details?.decisionId,amount=num(p.details?.remaining);
    if(!id||!/^((automatic-recycle-keep)|(participant-dispute-choice))-[1-9][0-9]*$/.test(id)||seen.has(id)||amount<1||amount>num(x!.details?.requested)+(id.startsWith('participant-dispute-choice-')||p.details?.providerSource===c.sourceId?1:0)||(id.startsWith('participant-dispute-choice-')||p.details?.providerSource===c.sourceId?amount>previous:amount>=previous)||
      !p.details?.providerSource||!p.details.providerAbility||Object.keys(p.details).length!==4)return;
    seen.add(id);previous=amount;
  }
  if(c.round<s.round.roundNumber&&!done)return;
  out.push({claim:c,skip:skip[0]!,...(x?{start:x}:{}),pauses,...(done?{complete:done}:{})});
 }
 if(new Set(out.map(f=>JSON.stringify([f.claim.round,f.claim.ownerId]))).size!==out.length)return;
 return out;
}
function emit(s:GameState,c:Claim,type:Kind,details:Record<string,string>){
 s.abilityRuntime!.events.push({type,playerId:c.ownerId,controllerId:c.ownerId,visibility:c.ownerId,
   sourceCardId:c.sourceId,abilityId:c.abilityId,roundNumber:c.round,triggerEventId:c.key,details});
}
export function skipShiftedOrdinaryRefill(s:GameState,ownerId:string,source:{sourceId:string;abilityId:string},cursor:number):void {
 const round=s.round.roundNumber,c={ownerId,...source,round,key:keyOf(round,ownerId,source.sourceId,source.abilityId)};
 const live=liveShiftedRefillSource(s,ownerId),existing=facts(s);
 const opening=(s as GameState&{modeState?:{roundOpening?:{drawCursor?:number}}}).modeState?.roundOpening;
 if(s.round.activePhase!=='round_start'||opening?.drawCursor!==cursor||live?.sourceId!==source.sourceId||live.abilityId!==source.abilityId||
    cursor%2!==1||cursor<1||cursor>s.players.length*2||!existing||existing.some(f=>f.claim.round===round&&f.claim.ownerId===ownerId))
   throw new Error('Invalid deferred ordinary refill skip');
 const startingSeat=s.round.startingSeat??1;
 const order=s.players.filter(p=>p.status==='active').sort((a,b)=>Number(a.seat<startingSeat)-Number(b.seat<startingSeat)||a.seat-b.seat).map(p=>p.id);
 if(order[(cursor-1)/2]!==ownerId)throw Error('Deferred refill does not own ordinary opening slot');
 emit(s,c,SHIFT_SKIP,{cursor:String(cursor),startingSeat:String(startingSeat),order:JSON.stringify(order)});
}
/** Avoid history scans on ordinary production rosters with no declared shifted refill. */
function hasShiftedRefillRole(s:GameState):boolean{
 const pack=s.abilityRuntime?.pack;
 return !!pack&&s.players.some(p=>pack.characters?.[p.masterCardId]?.cardIds.some(id=>
   pack.cards[id]?.abilities.some(a=>a.effects[0]?.type===SHIFT_REFILL)));
}
export function pendingShiftedRefills(s:GameState):Claim[]{
 if(!hasShiftedRefillRole(s))return [];
 return (facts(s)??[]).filter(f=>f.claim.round===s.round.roundNumber&&!f.complete).map(f=>f.claim);
}
export function beginShiftedRefill(s:GameState,c:Claim):void {
 const f=facts(s)?.find(f=>f.claim.key===c.key);
 if(!f||f.start||f.complete||s.round.activePhase!=='action'||c.round!==s.round.roundNumber)throw Error('Invalid deferred ordinary refill start');
 const initialHand=ordinaryHandSize(s,c.ownerId);
 emit(s,c,SHIFT_START,{initialHand:String(initialHand),requested:String(Math.max(0,3-initialHand))});
}
function refillPendingAmount(s:GameState,c:Claim,d:PendingDecision):number|undefined {
 const m=d.interaction;
 if(m?.kind==='automatic_recycle_keep_v1'&&!m.drawChain)return m.remainingDraws;
 if((m?.kind!=='participant_dispute_v1'&&m?.kind!=='automatic_recycle_keep_v1')||!m.drawChain||d.context.sourceCardId!==c.sourceId||d.context.abilityId!==c.abilityId||d.controllerId!==c.ownerId||d.context.controllerId!==c.ownerId||d.remainingEffects.length||c.round!==s.round.roundNumber||s.round.activePhase!=='action')return;
 const h=readOrdinaryDrawChain(s,c.ownerId,c.sourceId,c.abilityId,c.round,m.drawChain);
 if(h&&h.base+h.bonus>0&&nativeSource(s,c.ownerId,c.sourceId,c.abilityId)&&(m.kind!=='automatic_recycle_keep_v1'||m.remainingDraws===h.base+h.bonus))return h.base+h.bonus;
}
function validPendingShape(s:GameState,c:Claim,d:PendingDecision):boolean {
 const m=d.interaction,r=s.abilityRuntime;
 if(m?.kind==='participant_dispute_v1'||m?.kind==='automatic_recycle_keep_v1'&&m.drawChain)return refillPendingAmount(s,c,d)!>0;
 if(c.round!==s.round.roundNumber||s.round.activePhase!=='action'||m?.kind!=='automatic_recycle_keep_v1'||
  d.controllerId!==c.ownerId||d.context.controllerId!==c.ownerId||m.controllerId!==c.ownerId||
  d.context.sourceCardId!==m.sourceCardInstanceId||d.context.abilityId!==m.abilityId||
  d.context.event!==undefined||Object.keys(d.context.selections).length||Object.keys(d.context.variables).length||
  d.remainingEffects.length!==0||m.remainingDraws!==Math.max(0,3-ordinaryHandSize(s,c.ownerId)))return false;
 const source=s.cards.find(x=>x.instanceId===m.sourceCardInstanceId&&x.ownerPlayerId===c.ownerId&&x.controllerPlayerId===c.ownerId&&x.zone==='skill');
 return !!source&&!!r?.pack.cards[source.definitionId]?.abilities.some(a=>a.id===m.abilityId&&isAcceptedAutomaticRecycleKeepGainCounterAbility(a));
}
export function pauseShiftedRefill(s:GameState,c:Claim):void {
 const f=facts(s)?.find(f=>f.claim.key===c.key),d=s.abilityRuntime?.pendingDecision;
 if(!f?.start||f.complete||!d||!validPendingShape(s,c,d)||refillPendingAmount(s,c,d)===undefined||
    f.pauses.some(p=>p.details?.decisionId===d.id))throw Error('Invalid deferred ordinary refill continuation');
 emit(s,c,SHIFT_PAUSE,{decisionId:d.id,remaining:String(refillPendingAmount(s,c,d)),providerSource:d.context.sourceCardId,providerAbility:d.context.abilityId});
}
export function activeShiftedRefillPending(s:GameState,d:PendingDecision|undefined):Claim|undefined {
 if(!d)return;
 const f=facts(s)?.find(f=>f.claim.round===s.round.roundNumber&&!f.complete&&f.start&&f.pauses[f.pauses.length-1]?.details?.decisionId===d.id);
 if(!f||!validPendingShape(s,f.claim,d)||refillPendingAmount(s,f.claim,d)===undefined)return;
 const p=f.pauses[f.pauses.length-1]!;
 if(num(p.details?.remaining)!==refillPendingAmount(s,f.claim,d)||p.details?.providerSource!==d.context.sourceCardId||p.details?.providerAbility!==d.context.abilityId)return;
 return f.claim;
}
export function hasShiftedRefillInProgress(s:GameState):boolean{
 if(!hasShiftedRefillRole(s))return false;
 return !!facts(s)?.some(f=>f.claim.round===s.round.roundNumber&&f.start&&!f.complete);
}
export function finishShiftedRefill(s:GameState,c:Claim):void {
 const f=facts(s)?.find(f=>f.claim.key===c.key);
 if(!f?.start||f.complete||s.abilityRuntime?.pendingDecision||s.abilityRuntime?.responseWindows.length||
   s.abilityRuntime?.hostRequests.length)throw Error('Invalid deferred ordinary refill completion');
 const finalHand=ordinaryHandSize(s,c.ownerId);
 emit(s,c,SHIFT_COMPLETE,{finalHand:String(finalHand)});
}
/** Even missing receipts cannot turn a native pre-action ordinary-refill pending into a generic draw. */
function requiresShiftedRefillClaim(s:GameState,d:PendingDecision|undefined):boolean {
 const m=d?.interaction,r=s.abilityRuntime;
 if(d&&m?.kind==='participant_dispute_v1'&&m.drawChain&&nativeSource(s,d.controllerId,d.context.sourceCardId,d.context.abilityId))return !!r?.pack.cards[s.cards.find(c=>c.instanceId===d.context.sourceCardId)?.definitionId??'']?.abilities.some(a=>a.id===d.context.abilityId&&a.effects[0]?.type===SHIFT_REFILL);
 if(!d||m?.kind!=='automatic_recycle_keep_v1'||!r||s.round.activePhase!=='action'||
   hasNativeRoundAttemptMarker(s,'action-reveal-settled')||d.remainingEffects.length!==0||d.context.event!==undefined)return false;
 const owner=d.controllerId,p=s.players.find(p=>p.id===owner);
 if(!p)return false;
 const native=(r.pack.characters?.[p.masterCardId]?.cardIds??[]).some(id=>r.pack.cards[id]?.abilities.some(a=>nativeSource(s,owner,owner+'-'+id,a.id)));
 if(!native)return false;
 const provider=s.cards.find(c=>c.instanceId===m.sourceCardInstanceId&&c.ownerPlayerId===owner&&c.controllerPlayerId===owner);
 return !!provider&&!!r.pack.cards[provider.definitionId]?.abilities.some(a=>a.id===m.abilityId&&isAcceptedAutomaticRecycleKeepGainCounterAbility(a));
}
export function validShiftedRefillState(s:GameState):boolean{
 const all=facts(s);if(!all)return false;
 const active=all.filter(f=>f.claim.round===s.round.roundNumber);
  if(active.some(f=>f.start&&['round_start','preparation','advance'].includes(s.round.activePhase)&&!(f.complete&&s.abilityRuntime?.events.some((e,i,rows)=>i>rows.indexOf(f.complete!)&&e.roundNumber===f.claim.round&&exactVerifiedNurseryRestartReceipt(s,e)))))return false;
 if(active.some(f=>!f.complete&&['battle','cleanup','round_end'].includes(s.round.activePhase)))return false;
 if(active.some(f=>!f.complete)&&s.round.activePhase==='action'&&hasNativeRoundAttemptMarker(s,'action-reveal-settled'))return false;
 const pending=active.filter(f=>f.start&&!f.complete);
 const d=s.abilityRuntime?.pendingDecision;
 if(requiresShiftedRefillClaim(s,d)&&!activeShiftedRefillPending(s,d))return false;
 return pending.length===0||(pending.length===1&&!!activeShiftedRefillPending(s,d));
}

export function shiftedRefillAwaitingEntry(s:GameState):boolean{
 const r=s.abilityRuntime;return s.round.activePhase==='action'&&!!r&&!r.pendingDecision&&!r.responseWindows.length&&!r.hostRequests.length&&pendingShiftedRefills(s).length>0;
}

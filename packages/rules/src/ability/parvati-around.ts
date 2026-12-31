import type {GameState} from '../schema/game';
import type {EffectContext,SafeEvent} from './types';
import {normalizeColorTokenAttribute} from './color-token';
import {appendProcessedKey,doEventsOfType,doHasProcessedEvent,processedKeysWithPrefix} from '../do-incremental-capture';
import {nativeRoundAttempt} from './round-attempt-event';
import {isHistoricalParvatiSource} from './parvati-source';
export const PARVATI_AROUND='sc-parvati-2.imaginary-around';
const SOURCE='servant.parvati.skill.sc-parvati-2',RECEIPT='parvati_around_recycled',KEY='parvati-around:';
export type AroundBranch='movement'|'power'|'none';
export function normalizeParvatiAroundAttributes(attributes:readonly string[]):string[]{
 return [...new Set(attributes.filter(Boolean).map(attr=>normalizeColorTokenAttribute(attr)??attr))].sort();
}
/** Owner-confirmed: any common effective attribute across all three means same;
 * pairwise disjoint means all different; partial overlap means neither. */
export function parvatiAroundBranch(input:readonly (readonly string[])[]):AroundBranch{
 const sets=input.map(normalizeParvatiAroundAttributes);
 if(sets.length!==3||sets.some(s=>!s.length))return 'none';
 if(sets[0]!.some(a=>sets[1]!.includes(a)&&sets[2]!.includes(a)))return 'movement';
 return sets.every((a,i)=>sets.every((b,j)=>i===j||!a.some(attr=>b.includes(attr))))?'power':'none';
}
type AttributeRow={id:string;attrs:string[]};
const rows=(s:GameState)=>doEventsOfType(s.abilityRuntime?.events??[],RECEIPT).filter(e=>e.type===RECEIPT);
const marker=(e:SafeEvent)=>KEY+JSON.stringify([e.playerId,e.sourceCardId,e.roundNumber,e.details]);
export function recordParvatiAroundRecycle(s:GameState,ctx:EffectContext,selected:readonly string[]):SafeEvent|undefined{
 const r=s.abilityRuntime;if(!r||ctx.abilityId!==PARVATI_AROUND||selected.length!==3||new Set(selected).size!==3)return;
 const actual=doEventsOfType(r.events,'visual_card_transition_committed').filter(e=>e.type==='visual_card_transition_committed'&&e.playerId===ctx.controllerId&&e.sourceCardId===ctx.sourceCardId&&e.abilityId===PARVATI_AROUND&&e.fromZone==='discard'&&e.toZone==='deck').slice(-3);
 if(actual.length!==3||selected.some(id=>!actual.some(e=>e.cardInstanceId===id)))return;
 const snapshot:AttributeRow[]=[];
 for(const row of actual){try{const attrs:unknown=JSON.parse(row.details?.parvatiRecycleAttributes??'null');if(!row.cardInstanceId||!Array.isArray(attrs)||!attrs.every(a=>typeof a==='string')||JSON.stringify(attrs)!==JSON.stringify(normalizeParvatiAroundAttributes(attrs)))return;snapshot.push({id:row.cardInstanceId,attrs});}catch{return;}}
 snapshot.sort((a,b)=>a.id.localeCompare(b.id));
 const e:SafeEvent={type:RECEIPT,playerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,abilityId:PARVATI_AROUND,roundNumber:s.round.roundNumber,
  details:{epoch:String(nativeRoundAttempt(s)),attributes:JSON.stringify(snapshot),branch:parvatiAroundBranch(snapshot.map(row=>row.attrs))}};
 r.events.push(e);appendProcessedKey(r.processedEvents,marker(e));return e;
}
function read(e:SafeEvent):AttributeRow[]|undefined{
 try{const snapshot:unknown=JSON.parse(e.details?.attributes??'null');
 if(!Array.isArray(snapshot)||snapshot.length!==3||snapshot.some(row=>!row||typeof row.id!=='string'||!Array.isArray(row.attrs)||!row.attrs.every((a:unknown)=>typeof a==='string')||JSON.stringify(row.attrs)!==JSON.stringify(normalizeParvatiAroundAttributes(row.attrs))))return;
 if(new Set(snapshot.map(row=>row.id)).size!==3)return;
 return snapshot as AttributeRow[];}catch{return;}
}
function valid(s:GameState,e:SafeEvent):boolean{
 const r=s.abilityRuntime,attrs=read(e),at=r?.events.indexOf(e)??-1;
 if(!r||!attrs||!e.playerId||!e.sourceCardId||!e.roundNumber||at<0||e.abilityId!==PARVATI_AROUND||e.details?.epoch!==String(nativeRoundAttempt(s,e.roundNumber,at))||
  !isHistoricalParvatiSource(s,e.sourceCardId,SOURCE,e.playerId,e.roundNumber,at)||!doHasProcessedEvent(r.processedEvents,marker(e))||e.details.branch!==parvatiAroundBranch(attrs.map(row=>row.attrs)))return false;
 let previous=-1;for(let i=at-1;i>=0;i--){const row=r.events[i]!;if(row.type===RECEIPT&&row.sourceCardId===e.sourceCardId&&row.playerId===e.playerId){previous=i;break;}}
 const actual=r.events.slice(previous+1,at).filter(row=>row.type==='visual_card_transition_committed'&&row.sourceCardId===e.sourceCardId&&row.abilityId===PARVATI_AROUND&&row.playerId===e.playerId&&row.fromZone==='discard'&&row.toZone==='deck');
 return actual.length===3&&attrs.every(row=>actual.some(move=>move.cardInstanceId===row.id&&move.details?.parvatiRecycleAttributes===JSON.stringify(row.attrs)));
}
export function validCurrentParvatiMovement(s:GameState,ctx:EffectContext,selected:readonly string[]):boolean{
 const candidates=rows(s).filter(e=>e.playerId===ctx.controllerId&&e.sourceCardId===ctx.sourceCardId&&e.roundNumber===s.round.roundNumber&&e.details?.epoch===String(nativeRoundAttempt(s)));
 return candidates.length===1&&candidates[0]!.details?.branch==='movement'&&valid(s,candidates[0]!)&&JSON.stringify(read(candidates[0]!)!.map(row=>row.id).sort())===JSON.stringify([...selected].sort());
}
export function validParvatiAroundHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const entries=rows(s),keys=processedKeysWithPrefix(r.processedEvents,KEY);
 const moves=doEventsOfType(r.events,'visual_card_transition_committed').filter(e=>e.type==='visual_card_transition_committed'&&e.abilityId===PARVATI_AROUND&&e.fromZone==='discard'&&e.toZone==='deck');
 return moves.length===entries.length*3&&entries.length===keys.length&&new Set(keys).size===keys.length&&new Set(entries.map(marker)).size===entries.length&&entries.every(e=>valid(s,e));
}
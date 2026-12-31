import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AuthoringAbility, PendingAfterPlayBatch, SafeEvent } from './types';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { nativeRoundAttempt } from './round-attempt-event';
import { sameColorTokenAttribute } from './color-token';
import { isActiveCardSource } from '../core/card-source-state';
import { isFaceUpActualAttackPlayFact,isFaceDownPlayIntent } from './attack-entry-facts';
import { sameOwnerDeckGrantValue } from './owner-deck-grant';
import { readMeltCopyOrigin } from './meltryllis-copy-origin';

export const PARVATI_TRISHULA='servant.parvati.skill.sc-parvati-3';
export const PARVATI_PLAY='sc-parvati-3.trishula-play';
export const PARVATI_DEFEAT='sc-parvati-3.trishula-defeat';
const RECEIPT='parvati_trishula_magic_batch';
const PREFIX='parvati-trishula-magic:';
const LEGACY_COUNTER='parvati_trishula_defeat_round';
const exactKeys=(v:object,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
function int(v:unknown,min:number):number|undefined{
 if(typeof v!=='string'||!/^\d+$/.test(v))return;
 const n=Number(v);return Number.isSafeInteger(n)&&n>=min&&String(n)===v?n:undefined;
}
export function isParvatiTrishulaPlay(a:AuthoringAbility|undefined,definitionId:string):boolean{
 return definitionId===PARVATI_TRISHULA&&a?.id===PARVATI_PLAY&&a.kind==='phase_action'&&a.activation.phase==='action'&&
 a.activation.opens==='controller_action_window'&&a.activation.requiresSourceState==='active'&&a.effects.length===1&&
 a.effects[0]?.type==='parvati_trishula_play'&&exactKeys(a.effects[0],['type'])&&!a.targets.length&&!a.cost.length;
}
export function liveParvatiPlaySource(s:GameState,source:CardInstance,actor:string):boolean{
 const r=s.abilityRuntime;
 return !!r&&!r.preventEffects&&s.round.activePhase==='action'&&source.controllerPlayerId===actor&&
 source.zone==='attack_area'&&isActiveCardSource(s,source.instanceId)&&
 s.players.some(p=>p.id===actor&&p.status==='active')&&
 isParvatiTrishulaPlay(r.pack.cards[source.definitionId]?.abilities.find(a=>a.id===PARVATI_PLAY),source.definitionId);
}
type BatchFact=NonNullable<NonNullable<GameState['abilityRuntime']>['attackPlayFacts']>[number];
type Row={fact:BatchFact;sequence:number;attributes:string[]};
function marker(e:SafeEvent):string{
 const d=e.details??{};
 return PREFIX+JSON.stringify([e.playerId,e.sourceCardId,e.roundNumber,d.epoch,d.batchId,d.start,d.end,d.plays]);
}
function receipts(s:GameState){return doEventsOfType(s.abilityRuntime?.events??[],RECEIPT).filter(e=>e.type===RECEIPT);}
function readRows(e:SafeEvent):Row[]|undefined{
 try{
  const value:unknown=JSON.parse(e.details?.plays??'');
  if(!Array.isArray(value)||value.length!==3)return;
  if(value.some(row=>!row||typeof row!=='object'||!exactKeys(row,['fact','sequence','attributes'])||
   !row.fact||typeof row.fact!=='object'||typeof row.fact.instanceId!=='string'||typeof row.fact.definitionId!=='string'||
   row.fact.playerId!==e.playerId||row.fact.round!==e.roundNumber||!isFaceUpActualAttackPlayFact(row.fact)||
   !Number.isSafeInteger(row.sequence)||row.sequence<1||!Array.isArray(row.attributes)||
   !row.attributes.every((a:unknown)=>typeof a==='string')||!row.attributes.some((a:string)=>sameColorTokenAttribute(a,'\u9b54\u672f'))))return;
  if(new Set(value.map(row=>row.fact.instanceId)).size!==3||new Set(value.map(row=>row.sequence)).size!==3)return;
  return value as Row[];
 }catch{return;}
}
/** The only producer is the real selected effect batch before individual on-play callbacks.
 * The original source need not be native-owned: legal copied/stolen active sources may use their own physical receipt. */
export function recordParvatiMagicBatch(s:GameState,sourceId:string,batch:PendingAfterPlayBatch,attributes:(id:string)=>string[]):boolean {
 const r=s.abilityRuntime, source=s.cards.find(c=>c.instanceId===sourceId);
 if(!r||!source||source.definitionId!==PARVATI_TRISHULA||source.controllerPlayerId!==batch.actorId||
   batch.round!==s.round.roundNumber||r.usedAbilities[sourceId+':'+PARVATI_PLAY]!==batch.round)return false;
 if(batch.playedCards.length!==3)return true;
 const facts=(r.attackPlayFacts??[]).slice(batch.attackFactStart,batch.attackFactEnd);
 if(facts.length!==3||batch.playedCards.some((c,i)=>isFaceDownPlayIntent(c)||c.cardType!=='basic_attack'||c.controllerId!==batch.actorId||
    facts[i]?.instanceId!==c.instanceId||facts[i]?.definitionId!==c.definitionId||facts[i]?.playerId!==batch.actorId||!isFaceUpActualAttackPlayFact(facts[i]!)))return false;
 const rows:Row[]=batch.playedCards.map((c,i)=>({fact:structuredClone(facts[i]!),sequence:c.playedAtSequence,attributes:attributes(c.instanceId)}));
 if(rows.some(row=>!row.attributes.some(a=>sameColorTokenAttribute(a,'\u9b54\u672f'))))return true;
 const event:SafeEvent={type:RECEIPT,playerId:batch.actorId,sourceCardId:sourceId,abilityId:PARVATI_PLAY,roundNumber:batch.round,
   details:{epoch:String(nativeRoundAttempt(s)),batchId:batch.id,start:String(batch.attackFactStart),end:String(batch.attackFactEnd),plays:JSON.stringify(rows)}};
 if(receipts(s).some(e=>e.playerId===event.playerId&&e.sourceCardId===sourceId&&e.roundNumber===batch.round&&e.details?.epoch===event.details?.epoch))return false;
 r.events.push(event);appendProcessedKey(r.processedEvents,marker(event));return true;
}
function validReceipt(s:GameState,e:SafeEvent):boolean{
 const r=s.abilityRuntime;if(!r||!e.details||!e.playerId||!e.sourceCardId||!e.roundNumber)return false;
 const d=e.details,index=r.events.indexOf(e),rows=readRows(e),start=int(d.start,0),end=int(d.end,3),epoch=int(d.epoch,0);
 if(!rows||index<0||!exactKeys(e,['type','playerId','sourceCardId','abilityId','roundNumber','details'])||
 !exactKeys(d,['epoch','batchId','start','end','plays'])||e.abilityId!==PARVATI_PLAY||!Number.isSafeInteger(e.roundNumber)||
 e.roundNumber<1||e.roundNumber>s.round.roundNumber||!s.players.some(p=>p.id===e.playerId)||
 start===undefined||end!==start+3||epoch===undefined||epoch!==nativeRoundAttempt(s,e.roundNumber,index)||
 d.batchId!=='after-card-batch-'+Math.max(...rows.map(row=>row.sequence))||rows.some(row=>row.sequence>r.sequence)||
 !doHasProcessedEvent(r.processedEvents,marker(e)))return false;
 const source=s.cards.find(c=>c.instanceId===e.sourceCardId);
 if(source?.definitionId!==PARVATI_TRISHULA&&readMeltCopyOrigin(s,e.sourceCardId,e.playerId,e.roundNumber,true)?.definitionId!==PARVATI_TRISHULA)return false;
 // Live attempt also has the original formal-play inventory; earlier attempts retain the frozen receipt.
 if(e.roundNumber===s.round.roundNumber&&epoch===nativeRoundAttempt(s)){
  if(!rows.every((row,i)=>sameOwnerDeckGrantValue(row.fact,r.attackPlayFacts?.[start+i])))return false;
  if(r.usedAbilities[e.sourceCardId+':'+PARVATI_PLAY]!==e.roundNumber)return false;
 }
 return rows.every(row=>r.events.slice(0,index).some(move=>move.type==='visual_card_transition_committed'&&
  move.playerId===e.playerId&&move.cardInstanceId===row.fact.instanceId&&move.fromZone==='hand'&&move.toZone==='attack_area'));
}
export function parvatiTrishulaArmed(s:GameState,sourceId:string,actor:string):boolean{
 const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===sourceId);
 if(!r||!c||c.definitionId!==PARVATI_TRISHULA||c.controllerPlayerId!==actor||c.zone!=='attack_area'||
 c.visibility.scope!=='public'||isFaceDownPlayIntent(r.cardState[sourceId]??{}))return false;
 const found=receipts(s).filter(e=>e.playerId===actor&&e.sourceCardId===sourceId&&e.roundNumber===s.round.roundNumber&&
 e.details?.epoch===String(nativeRoundAttempt(s)));
 return found.length===1&&validReceipt(s,found[0]!);
}
export function validParvatiTrishulaHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 if(Object.values(r.structuredPlayerFlagsByPlayer??{}).some(flags=>flags[LEGACY_COUNTER]!==undefined))return false;
 const rows=receipts(s),keys=processedKeysWithPrefix(r.processedEvents,PREFIX);
 if(rows.length!==keys.length||new Set(keys).size!==keys.length||new Set(rows.map(marker)).size!==rows.length||
 new Set(rows.map(e=>JSON.stringify([e.playerId,e.sourceCardId,e.roundNumber,e.details?.epoch]))).size!==rows.length||
 !rows.every(e=>validReceipt(s,e)))return false;
 return (r.effectDefeats??[]).filter(f=>f.abilityId===PARVATI_DEFEAT).every(f=>
  rows.some(e=>e.playerId===f.controllerId&&e.sourceCardId===f.sourceCardId&&e.roundNumber===f.round&&e.details?.epoch===String(nativeRoundAttempt(s))));
}

import { liveMoriartyNativeCopy,historicalMoriartyDelegatedCopy,MORIARTY_S3 } from './moriarty-abilities';
import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AuthoringAbility, PendingAfterPlayBatch, PendingDecision, SafeEvent } from './types';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { nativeRoundAttempt } from './round-attempt-event';
import { sameColorTokenAttribute } from './color-token';
import { isActiveCardSource } from '../core/card-source-state';
import { isFaceUpActualAttackPlayFact,isFaceDownPlayIntent } from './attack-entry-facts';
import { sameOwnerDeckGrantValue } from './owner-deck-grant';
import { isHistoricalParvatiSource } from './parvati-source';

export const PARVATI_TRISHULA='servant.parvati.skill.sc-parvati-3';
export const PARVATI_PLAY='sc-parvati-3.trishula-play';
export const PARVATI_HAND_PLAY_SPEC = { sourceZones: ['hand'], max: 3 } as const;
export const PARVATI_DEFEAT='sc-parvati-3.trishula-defeat';
const RECEIPT='parvati_trishula_magic_batch';
const PREFIX='parvati-trishula-magic:';
const DECLARED='parvati_trishula_declared',SELECTED='parvati_trishula_selected',ACTUAL='parvati_trishula_attack_committed';
const AUTH='parvati-trishula-authority:';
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
export function liveParvatiPlaySource(s:GameState,source:CardInstance,actor:string,suppressed?:(s:GameState,id:string)=>boolean):boolean{
 const r=s.abilityRuntime;
 return !!r&&!r.preventEffects&&s.round.activePhase==='action'&&source.controllerPlayerId===actor&&
 source.zone==='attack_area'&&isActiveCardSource(s,source.instanceId)&&
 s.players.some(p=>p.id===actor&&p.status==='active')&&
 (isParvatiTrishulaPlay(r.pack.cards[source.definitionId]?.abilities.find(a=>a.id===PARVATI_PLAY),source.definitionId)||
  !!liveMoriartyNativeCopy(s,source.instanceId,actor,PARVATI_TRISHULA,PARVATI_PLAY,suppressed)&&
  isParvatiTrishulaPlay(r.pack.cards[PARVATI_TRISHULA]?.abilities.find(a=>a.id===PARVATI_PLAY),PARVATI_TRISHULA));
}
const authRows=(s:GameState,type:string)=>doEventsOfType(s.abilityRuntime?.events??[],type).filter(e=>e.type===type);
const authKey=(e:SafeEvent)=>AUTH+JSON.stringify([e.type,e.playerId,e.sourceCardId,e.roundNumber,e.cardInstanceId,e.details]);
function appendAuthority(s:GameState,e:SafeEvent):void{const r=s.abilityRuntime!;r.events.push(e);appendProcessedKey(r.processedEvents,authKey(e));}
function sameUse(s:GameState,e:SafeEvent,sourceId:string,actor:string):boolean{
 return e.playerId===actor&&e.sourceCardId===sourceId&&e.roundNumber===s.round.roundNumber&&e.details?.epoch===String(nativeRoundAttempt(s));
}
function validTrishulaDeclarationIdentity(s:GameState,use:SafeEvent):boolean{
 const r=s.abilityRuntime,src=s.cards.find(c=>c.instanceId===use.sourceCardId);if(!r||!src||!use.playerId||!use.roundNumber)return false;
 const at=r.events.indexOf(use);if(at<0)return false;
 if(src.definitionId===MORIARTY_S3)return !!use.details?.copyReceiptId&&exactKeys(use.details,['epoch','phase','sequence','copyReceiptId'])&&
  historicalMoriartyDelegatedCopy(s,src.instanceId,use.playerId,PARVATI_PLAY,use.details.copyReceiptId,use.roundNumber,at);
 return use.details?.copyReceiptId===undefined&&isHistoricalParvatiSource(s,src.instanceId,PARVATI_TRISHULA,use.playerId,use.roundNumber,at);
}
export function recordParvatiTrishulaDeclaration(s:GameState,sourceId:string,actor:string,suppressed?:(s:GameState,id:string)=>boolean):boolean{
 const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===sourceId);
 if(!r||!source||!liveParvatiPlaySource(s,source,actor,suppressed)||authRows(s,DECLARED).some(e=>sameUse(s,e,sourceId,actor)))return false;
 const copy=liveMoriartyNativeCopy(s,sourceId,actor,PARVATI_TRISHULA,PARVATI_PLAY,suppressed);
 if(!copy&&!isHistoricalParvatiSource(s,sourceId,PARVATI_TRISHULA,actor,s.round.roundNumber,r.events.length))return false;
 appendAuthority(s,{type:DECLARED,playerId:actor,sourceCardId:sourceId,abilityId:PARVATI_PLAY,roundNumber:s.round.roundNumber,
   details:{epoch:String(nativeRoundAttempt(s)),phase:'action',sequence:String(r.sequence),...(copy?{copyReceiptId:copy.receiptId}:{})}});return true;
}
export function recordParvatiTrishulaSelection(s:GameState,sourceId:string,actor:string,selected:readonly string[]):boolean{
 const declarations=authRows(s,DECLARED).filter(e=>sameUse(s,e,sourceId,actor));
 if(declarations.length!==1||authRows(s,SELECTED).some(e=>sameUse(s,e,sourceId,actor))||selected.length>PARVATI_HAND_PLAY_SPEC.max||new Set(selected).size!==selected.length)return false;
 appendAuthority(s,{type:SELECTED,playerId:actor,visibility:actor,sourceCardId:sourceId,abilityId:PARVATI_PLAY,roundNumber:s.round.roundNumber,
  details:{epoch:String(nativeRoundAttempt(s)),selected:JSON.stringify(selected)}});return true;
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
export function recordParvatiCommittedAttacks(s:GameState,sourceId:string,batch:PendingAfterPlayBatch,attributes:(id:string)=>string[]):boolean {
 const r=s.abilityRuntime, source=s.cards.find(c=>c.instanceId===sourceId);
 if(!r||!source||source.controllerPlayerId!==batch.actorId||
   batch.round!==s.round.roundNumber||r.usedAbilities[sourceId+':'+PARVATI_PLAY]!==batch.round||
   !authRows(s,DECLARED).some(e=>sameUse(s,e,sourceId,batch.actorId)&&validTrishulaDeclarationIdentity(s,e)))return false;
 const selection=authRows(s,SELECTED).find(e=>sameUse(s,e,sourceId,batch.actorId));
 if(!selection||selection.details?.selected!==JSON.stringify(batch.playedCards.map(c=>c.instanceId)))return false;
 const facts=(r.attackPlayFacts??[]).slice(batch.attackFactStart,batch.attackFactEnd);
 if(facts.length!==batch.playedCards.length||batch.playedCards.some((c,i)=>isFaceDownPlayIntent(c)||c.cardType!=='basic_attack'||c.controllerId!==batch.actorId||
    facts[i]?.instanceId!==c.instanceId||facts[i]?.definitionId!==c.definitionId||facts[i]?.playerId!==batch.actorId||!isFaceUpActualAttackPlayFact(facts[i]!)))return false;
 const rows:Row[]=batch.playedCards.map((c,i)=>({fact:structuredClone(facts[i]!),sequence:c.playedAtSequence,attributes:attributes(c.instanceId)}));
 for(let i=0;i<rows.length;i++){
  const row=rows[i]!;
  appendAuthority(s,{type:ACTUAL,playerId:batch.actorId,sourceCardId:sourceId,abilityId:PARVATI_PLAY,roundNumber:batch.round,cardInstanceId:row.fact.instanceId,details:{epoch:String(nativeRoundAttempt(s)),batchId:batch.id,index:String(batch.attackFactStart+i),row:JSON.stringify(row)}});
 }
 return true;
}
/** A distinct consumer derives the entitlement only from the immutable real committed attack facts. */
export function recordParvatiMagicBatch(s:GameState,sourceId:string,batch:PendingAfterPlayBatch):boolean{
 const r=s.abilityRuntime;if(!r)return false;
 const witnesses=authRows(s,ACTUAL).filter(e=>sameUse(s,e,sourceId,batch.actorId)&&e.details?.batchId===batch.id);
 if(witnesses.length!==batch.playedCards.length)return false;
 const rows:Row[]=[];
 for(let i=0;i<witnesses.length;i++){
   const e=witnesses[i]!,physical=batch.playedCards[i]!;if(e.cardInstanceId!==physical.instanceId||e.details?.index!==String(batch.attackFactStart+i)||!doHasProcessedEvent(r.processedEvents,authKey(e)))return false;
   try{const row:unknown=JSON.parse(e.details?.row??'null');if(!row||typeof row!=='object'||!sameOwnerDeckGrantValue((row as Row).fact,r.attackPlayFacts?.[batch.attackFactStart+i])||(row as Row).sequence!==physical.playedAtSequence||!Array.isArray((row as Row).attributes))return false;rows.push(row as Row);}catch{return false;}
 }
 if(rows.length!==3||rows.some(row=>!row.attributes.some(a=>sameColorTokenAttribute(a,'\u9b54\u672f'))))return true;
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
 const declaration=authRows(s,DECLARED).find(x=>x.sourceCardId===e.sourceCardId&&x.playerId===e.playerId&&x.roundNumber===e.roundNumber&&x.details?.epoch===d.epoch);
 if(!declaration||r.events.indexOf(declaration)>=index||!validTrishulaDeclarationIdentity(s,declaration))return false;
 const committed=authRows(s,ACTUAL).filter(row=>row.playerId===e.playerId&&row.sourceCardId===e.sourceCardId&&row.roundNumber===e.roundNumber&&row.details?.epoch===d.epoch&&row.details?.batchId===d.batchId);
 if(committed.length!==3||!rows.every((row,i)=>committed[i]?.cardInstanceId===row.fact.instanceId&&committed[i]?.details?.index===String(start+i)&&committed[i]?.details?.row===JSON.stringify(row)&&r.events.indexOf(committed[i]!)<index))return false;
 // Live attempt also has the original formal-play inventory; earlier attempts retain the frozen receipt.
 if(e.roundNumber===s.round.roundNumber&&epoch===nativeRoundAttempt(s)){
  if(!rows.every((row,i)=>sameOwnerDeckGrantValue(row.fact,r.attackPlayFacts?.[start+i])))return false;
  if(r.usedAbilities[e.sourceCardId+':'+PARVATI_PLAY]!==e.roundNumber)return false;
 }
 return rows.every(row=>r.events.slice(0,index).some(move=>move.type==='visual_card_transition_committed'&&
  move.playerId===e.playerId&&move.cardInstanceId===row.fact.instanceId&&move.fromZone==='hand'&&move.toZone==='attack_area'));
}
export function parvatiTrishulaArmed(s:GameState,sourceId:string,actor:string,suppressed?:(s:GameState,id:string)=>boolean):boolean{
 const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===sourceId);
 if(!r||!c||(c.definitionId!==PARVATI_TRISHULA&&!liveMoriartyNativeCopy(s,sourceId,actor,PARVATI_TRISHULA,PARVATI_DEFEAT,suppressed))||c.controllerPlayerId!==actor||c.zone!=='attack_area'||!isActiveCardSource(s,sourceId)||
 c.visibility.scope!=='public')return false;
 const found=receipts(s).filter(e=>e.playerId===actor&&e.sourceCardId===sourceId&&e.roundNumber===s.round.roundNumber&&
 e.details?.epoch===String(nativeRoundAttempt(s)));
 if(c.definitionId===MORIARTY_S3){
   const copy=liveMoriartyNativeCopy(s,sourceId,actor,PARVATI_TRISHULA,PARVATI_DEFEAT,suppressed);
   if(!copy||!authRows(s,DECLARED).some(e=>sameUse(s,e,sourceId,actor)&&e.details?.copyReceiptId===copy.receiptId))return false;
 }
 return found.length===1&&validReceipt(s,found[0]!);
}

const COPY_DEFEAT='moriarty_parvati_defeat_committed',COPY_DEFEAT_PROOF='moriarty-parvati-defeat-proof:';
const copiedDefeatKey=(e:SafeEvent)=>COPY_DEFEAT_PROOF+JSON.stringify([e.playerId,e.sourceCardId,e.abilityId,e.roundNumber,e.battlefieldId,e.details]);
/** Called only after the common effect-defeat writer has committed the selected actual target. */
export function recordCopiedParvatiDefeat(s:GameState,sourceId:string,actor:string,battlefieldId:string,targets:readonly string[],
  suppressed:(s:GameState,id:string)=>boolean):boolean{
 const r=s.abilityRuntime,copy=liveMoriartyNativeCopy(s,sourceId,actor,PARVATI_TRISHULA,PARVATI_DEFEAT,suppressed);
 if(!r||!copy||targets.length!==1||!parvatiTrishulaArmed(s,sourceId,actor,suppressed))return false;
 const receipt=receipts(s).find(x=>sameUse(s,x,sourceId,actor));
 if(!receipt?.details?.batchId)return false;
 const e:SafeEvent={type:COPY_DEFEAT,playerId:actor,sourceCardId:sourceId,abilityId:PARVATI_DEFEAT,roundNumber:s.round.roundNumber,
   battlefieldId,details:{epoch:String(copy.attempt),copyReceiptId:copy.receiptId,batchId:receipt.details.batchId,targetId:targets[0]!}};
 if(doHasProcessedEvent(r.processedEvents,copiedDefeatKey(e)))return false;
 r.events.push(e);appendProcessedKey(r.processedEvents,copiedDefeatKey(e));return true;
}
function provenCopiedParvatiDefeat(s:GameState,e:SafeEvent):boolean{
 const r=s.abilityRuntime;if(!r||!e.sourceCardId||!e.playerId||!e.roundNumber||!e.battlefieldId||e.abilityId!==PARVATI_DEFEAT||
   !e.details?.copyReceiptId||!e.details.batchId||!e.details.targetId||e.details.targetId===e.playerId||
   !exactKeys(e,['type','playerId','sourceCardId','abilityId','roundNumber','battlefieldId','details'])||
   !exactKeys(e.details,['epoch','copyReceiptId','batchId','targetId'])||!doHasProcessedEvent(r.processedEvents,copiedDefeatKey(e)))return false;
 const at=r.events.indexOf(e);if(at<0||e.details.epoch!==String(nativeRoundAttempt(s,e.roundNumber,at)))return false;
 const decl=authRows(s,DECLARED).find(x=>x.sourceCardId===e.sourceCardId&&x.playerId===e.playerId&&x.roundNumber===e.roundNumber&&
   x.details?.epoch===e.details!.epoch&&x.details?.copyReceiptId===e.details!.copyReceiptId);
 const receipt=receipts(s).find(x=>x.sourceCardId===e.sourceCardId&&x.playerId===e.playerId&&x.roundNumber===e.roundNumber&&
   x.details?.epoch===e.details!.epoch&&x.details?.batchId===e.details!.batchId);
 return !!decl&&!!receipt&&r.events.indexOf(decl)<r.events.indexOf(receipt)&&r.events.indexOf(receipt)<at&&validReceipt(s,receipt);
}
export function validCopiedParvatiDefeat(s:GameState,fact:{sourceCardId:string;sourceDefinitionId:string;controllerId:string;abilityId:string;round:number;
  battlefieldId:string;targetPlayerIds:string[]}):boolean {
 const r=s.abilityRuntime;return !!r&&fact.sourceDefinitionId===MORIARTY_S3&&fact.abilityId===PARVATI_DEFEAT&&fact.targetPlayerIds.length===1&&
  doEventsOfType(r.events,COPY_DEFEAT).some(e=>e.type===COPY_DEFEAT&&e.sourceCardId===fact.sourceCardId&&e.playerId===fact.controllerId&&
   e.roundNumber===fact.round&&e.battlefieldId===fact.battlefieldId&&e.details?.targetId===fact.targetPlayerIds[0]&&
   e.details?.epoch===String(nativeRoundAttempt(s))&&provenCopiedParvatiDefeat(s,e));
}
/** A real Trishula declaration may still be awaiting its original card choice
 * while a server-owned effect-play payment temporarily wraps that decision.
 * The referenced parent is not authority by itself: the caller must validate
 * the complete suspended command and receipts through canonical replay. */
function pendingTrishulaSelection(s:GameState,use:SafeEvent,verifySharedDecision?: (d:PendingDecision)=>boolean):boolean {
 if(use.roundNumber!==s.round.roundNumber||use.details?.epoch!==String(nativeRoundAttempt(s)))return false;
 const current=s.abilityRuntime?.pendingDecision;
 const matches=(d:PendingDecision|undefined)=>!!d&&!d.sharedAttackPayment&&d.target?.id==='parvati-trishula-hand'&&
   d.controllerId===use.playerId&&d.context?.controllerId===use.playerId&&
   d.context.sourceCardId===use.sourceCardId&&d.context.abilityId===PARVATI_PLAY;
 if(matches(current))return true;
 const parent=current?.sharedAttackPayment?.previousDecision;
 return !!current&&matches(parent)&&verifySharedDecision?.(current)===true;
}
export function validParvatiTrishulaHistory(s:GameState,verifySharedDecision?: (d:PendingDecision)=>boolean):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 if(Object.values(r.structuredPlayerFlagsByPlayer??{}).some(flags=>flags[LEGACY_COUNTER]!==undefined))return false;
 const rows=receipts(s),keys=processedKeysWithPrefix(r.processedEvents,PREFIX);
 const declarations=authRows(s,DECLARED),selections=authRows(s,SELECTED),actual=authRows(s,ACTUAL),auth=processedKeysWithPrefix(r.processedEvents,AUTH);
 const all=[...declarations,...selections,...actual];
 const resolved=doEventsOfType(r.events,'effect_resolved').filter(e=>e.type==='effect_resolved'&&e.abilityId===PARVATI_PLAY);
 const sourceKey=(e:SafeEvent)=>JSON.stringify([e.playerId,e.sourceCardId]);
 if(resolved.length!==declarations.length||resolved.some(e=>resolved.filter(a=>sourceKey(a)===sourceKey(e)).length!==declarations.filter(a=>sourceKey(a)===sourceKey(e)).length))return false;
 if(all.length!==auth.length||new Set(auth).size!==auth.length||new Set(all.map(authKey)).size!==auth.length||!all.every(e=>doHasProcessedEvent(r.processedEvents,authKey(e))))return false;
 const same=(a:SafeEvent,b:SafeEvent)=>a.playerId===b.playerId&&a.sourceCardId===b.sourceCardId&&a.roundNumber===b.roundNumber&&a.details?.epoch===b.details?.epoch;
 for(const use of declarations){
  const at=r.events.indexOf(use),choices=selections.filter(e=>same(use,e)),plays=actual.filter(e=>same(use,e)),magic=rows.filter(e=>same(use,e));
  if(!use.playerId||!use.sourceCardId||!use.roundNumber||use.abilityId!==PARVATI_PLAY||use.details?.phase!=='action'||use.details.epoch!==String(nativeRoundAttempt(s,use.roundNumber,at))||!validTrishulaDeclarationIdentity(s,use)||choices.length>1)return false;
  if(!choices.length){if(plays.length||magic.length||!pendingTrishulaSelection(s,use,verifySharedDecision))return false;continue;}
  const choice=choices[0]!;let ids:unknown;try{ids=JSON.parse(choice.details?.selected??'null');}catch{return false;}
  if(choice.visibility!==choice.playerId||choice.abilityId!==PARVATI_PLAY||!Array.isArray(ids)||ids.length>PARVATI_HAND_PLAY_SPEC.max||new Set(ids).size!==ids.length||ids.length!==plays.length||!plays.every((e,i)=>e.cardInstanceId===ids[i]&&r.events.indexOf(e)>r.events.indexOf(choice))||r.events.indexOf(choice)<=at)return false;
  const phaseSequence=int(use.details.sequence,0),choiceAt=r.events.indexOf(choice);
  if(phaseSequence===undefined||phaseSequence>r.sequence)return false;
  const playedRows:Row[]=[];
  for(const e of plays){
   const index=int(e.details?.index,0),eventAt=r.events.indexOf(e);let row:Row;
   try{row=JSON.parse(e.details?.row??'null') as Row;}catch{return false;}
   if(!row||!row.fact||!exactKeys(row,['fact','sequence','attributes'])||!Array.isArray(row.attributes)||!row.attributes.every(a=>typeof a==='string')||
    row.fact.instanceId!==e.cardInstanceId||row.fact.playerId!==use.playerId||row.fact.round!==use.roundNumber||!isFaceUpActualAttackPlayFact(row.fact)||
    r.pack.cards[row.fact.definitionId]?.cardType!=='basic_attack'||!Number.isSafeInteger(row.sequence)||row.sequence<=phaseSequence||row.sequence>r.sequence||index===undefined||
    e.abilityId!==PARVATI_PLAY||!r.events.slice(choiceAt+1,eventAt).some(move=>move.type==='visual_card_transition_committed'&&move.cardInstanceId===e.cardInstanceId&&move.playerId===use.playerId&&move.fromZone==='hand'&&move.toZone==='attack_area'))return false;
   if(use.roundNumber===s.round.roundNumber&&use.details.epoch===String(nativeRoundAttempt(s))&&!sameOwnerDeckGrantValue(row.fact,r.attackPlayFacts?.[index]))return false;
   playedRows.push(row);
  }
  if(playedRows.length&&(!plays.every((e,i)=>e.details?.batchId==='after-card-batch-'+Math.max(...playedRows.map(row=>row.sequence))&&Number(e.details?.index)===Number(plays[0]?.details?.index)+i)||new Set(playedRows.map(row=>row.sequence)).size!==playedRows.length))return false;
  const magicBatch=playedRows.length===3&&playedRows.every(row=>row.attributes.some(a=>sameColorTokenAttribute(a,'\u9b54\u672f')));
  if(magic.length!==Number(magicBatch))return false;
 }
 if([...selections,...actual,...rows].some(e=>declarations.filter(d=>same(d,e)).length!==1))return false;
 if(rows.length!==keys.length||new Set(keys).size!==keys.length||new Set(rows.map(marker)).size!==rows.length||
 new Set(rows.map(e=>JSON.stringify([e.playerId,e.sourceCardId,e.roundNumber,e.details?.epoch]))).size!==rows.length||
 !rows.every(e=>validReceipt(s,e)))return false;
 const copied=doEventsOfType(r.events,COPY_DEFEAT).filter(e=>e.type===COPY_DEFEAT),copyKeys=processedKeysWithPrefix(r.processedEvents,COPY_DEFEAT_PROOF);
 if(copied.length!==copyKeys.length||new Set(copied.map(copiedDefeatKey)).size!==copied.length||
  new Set(copied.map(e=>e.details?.copyReceiptId)).size!==copied.length||copied.some(e=>!provenCopiedParvatiDefeat(s,e)))return false;
 for(const e of copied)if(e.roundNumber===s.round.roundNumber&&e.details?.epoch===String(nativeRoundAttempt(s))&&
   !r.effectDefeats?.some(f=>f.sourceDefinitionId===MORIARTY_S3&&f.sourceCardId===e.sourceCardId&&f.controllerId===e.playerId&&
    f.abilityId===PARVATI_DEFEAT&&f.round===e.roundNumber&&f.battlefieldId===e.battlefieldId&&f.targetPlayerIds.length===1&&
    f.targetPlayerIds[0]===e.details!.targetId))return false;
 return (r.effectDefeats??[]).filter(f=>f.abilityId===PARVATI_DEFEAT).every(f=>
  rows.some(e=>e.playerId===f.controllerId&&e.sourceCardId===f.sourceCardId&&e.roundNumber===f.round&&e.details?.epoch===String(nativeRoundAttempt(s))));
}

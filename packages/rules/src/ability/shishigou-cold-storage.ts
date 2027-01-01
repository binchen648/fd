import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { isActiveAbilitySource, physicalCardFaceStateMatches } from '../core/card-source-state';
import {historicalGrantedMasterSource,liveGrantedMasterSource} from './native-master-granted-source';
import { appendProcessedKey, doEventsOfType, doFindEventOfType, doSomeEventOfType, doEventsOfTypesInOrder, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import {isInnateMasterAbilityDefinition} from './native-master-contracts';
import {isFaceUpActualAttackPlayFact} from './attack-entry-facts';
import type { AuthoringAbility, ExecutableCardDefinition, PendingDecision, RuleNode, SafeEvent, ShishigouColdStorageLifecycle } from './types';
import { sameColorTokenAttribute } from './color-token';
import { isAcceptedConditionalRevealedAttributeMarkerAbility } from './revealed-card-mechanics';

export const COLD_MASTER='master.shishigou';
export const COLD_SOURCE=COLD_MASTER+'.skill.s1';
export const COLD_STORE='shishigou.cold-storage.combat';
export const COLD_EFFECT='shishigou_cold_storage_remove';
export const COLD_TARGET='shishigou-cold-storage-choice';
export const COLD_RECEIPT='shishigou_cold_storage_private';
export const COLD_PUBLIC='shishigou_cold_storage_committed';
export const COLD_REVEAL='shishigou.cold-storage.action';
export const COLD_REVEAL_EFFECT='shishigou_cold_storage_reveal';
export const COLD_REVEAL_SLOT='shishigou-cold-storage-reveal';
export const COLD_ATTRIBUTE='shishigou-cold-storage-attribute';
export const COLD_DESTINATION='shishigou-cold-storage-destination';
export const COLD_POWER_TARGET='shishigou-cold-storage-power-target';
export const COLD_REVEALED='shishigou_cold_storage_revealed';
export const COLD_CAST='shishigou_necromancy_committed';
const REVEAL_PROOF='shishigou-reveal-proof:';
const CAST_PROOF='shishigou-cast-proof:';
export type ColdSpell=NonNullable<ShishigouColdStorageLifecycle['spell']>;
const PROOF='shishigou-cold-proof:';
const INTERNAL='shishigou-cold-storage-internal';
const exact=(v:unknown,keys:string[]):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
export type ColdAgilityProof=NonNullable<ShishigouColdStorageLifecycle['agilityProof']>;

/** The native combat clause only: no general hidden-removal route. */
export function isColdStorageAbility(a:unknown,cardId:string):boolean {
  if(!a||typeof a!=='object')return false;
  const b=a as RuleNode,activation=b.activation as RuleNode|undefined,execution=b.execution as RuleNode|undefined;
  const effects=Array.isArray(b.effects)?b.effects:[];
  const reveal=b.id===COLD_REVEAL,phase=reveal?'action':'combat',opens=reveal?'controller_action_window':'controller_combat_action_window';
  return cardId===COLD_SOURCE&&(b.id===COLD_STORE||reveal)&&b.kind==='phase_action'&&
    exact(activation,['phase','opens','requiresSourceState'])&&activation.phase===phase&&activation.opens===opens&&activation.requiresSourceState==='active'&&
    effects.length===1&&exact(effects[0],['type'])&&effects[0]!.type===(reveal?COLD_REVEAL_EFFECT:COLD_EFFECT)&&execution?.mode==='automatic'&&
    (execution.allowedOperations===undefined||Array.isArray(execution.allowedOperations)&&execution.allowedOperations.length===0)&&
    ['targets','conditions','cost','creates','ruleModifiers','bindings'].every(k=>b[k]===undefined||Array.isArray(b[k])&&(b[k] as unknown[]).length===0)&&
    b.sourceEligibility===undefined&&['lifecycle','limit','visibility'].every(k=>b[k]===undefined||exact(b[k],[]))&&
    (b.responseWindow===undefined||exact(b.responseWindow,[])||exact(b.responseWindow,['order','passBehavior'])&&b.responseWindow.order==='turn_order'&&b.responseWindow.passBehavior==='decline_this_window');
}
export function isColdStorageLifecycle(value:unknown):value is ShishigouColdStorageLifecycle {
  if(!value||typeof value!=='object')return false;
  const v=value as Record<string,unknown>;
  const keys=['controllerId','sourceCardId','originalOwner','definitionId','storedRound','playedRound','locationId','wasFaceDown','status'];
  if(v.status==='revealed'||v.status==='consumed')keys.push('revealedRound','revealedAttributes','revealedPrintedAttributes');
  if(v.status==='consumed'){keys.push('spell');if(v.spell==='agility')keys.push('agilityProof');}
  if(!exact(v,keys)||!['controllerId','sourceCardId','originalOwner','definitionId'].every(k=>typeof v[k]==='string'&&!!v[k])||
    !Number.isSafeInteger(v.storedRound)||Number(v.storedRound)<1||!Number.isSafeInteger(v.playedRound)||Number(v.playedRound)<1||Number(v.playedRound)>Number(v.storedRound)||
    v.locationId!=='magic_workshop'||v.wasFaceDown!==true)return false;
  if(v.status==='hidden')return true;
  return (v.status==='revealed'||v.status==='consumed')&&Number.isSafeInteger(v.revealedRound)&&Number(v.revealedRound)>=Number(v.storedRound)&&
    [v.revealedAttributes,v.revealedPrintedAttributes].every(a=>Array.isArray(a)&&a.every(v=>typeof v==='string')&&new Set(a).size===a.length)&&
    (v.status==='revealed'||['strength','agility','magic','special','none'].includes(String(v.spell)))&&
    (v.spell!=='agility'||isColdAgilityProof(v.agilityProof));
}
function historicalNativeSource(s:GameState,id:string,actor:string):CardInstance|undefined {
  const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===id),def=r?.pack.cards[COLD_SOURCE];
  if(!r||!source||source.instanceId!==actor+'-'+COLD_SOURCE||source.definitionId!==COLD_SOURCE||source.generatedBy||
    source.ownerPlayerId!==actor||!def||!isInnateMasterAbilityDefinition(def as ExecutableCardDefinition)||
    !def.abilities.some(a=>a.id===COLD_STORE&&isColdStorageAbility(a,COLD_SOURCE))||!s.players.some(p=>p.id===actor))return;
  const master=r.pack.characters?.[COLD_MASTER];
  if(!('ownerId' in def)||def.ownerId!==COLD_MASTER||master?.kind!=='master'||!master.cardIds.includes(COLD_SOURCE))return;
  return source;
}
function nativeSource(s:GameState,id:string,actor:string):CardInstance|undefined {
  const source=historicalNativeSource(s,id,actor);
  return source?.controllerPlayerId===actor&&source.zone==='skill'&&s.players.some(p=>p.id===actor&&p.masterCardId===COLD_MASTER)?source:undefined;
}
function publicKey(e:SafeEvent):string{return JSON.stringify([e.playerId,e.sourceCardId,e.roundNumber,e.abilityId]);}
function key(e:SafeEvent):string {return PROOF+JSON.stringify([e.playerId,e.sourceCardId,e.roundNumber,e.cardInstanceId,e.details?.definitionId,e.details?.previousOwner,e.details?.locationId,e.details?.wasFaceDown,e.details?.playedRound]);}
function rows(s:GameState):SafeEvent[]{return doEventsOfType(s.abilityRuntime?.events??[],COLD_RECEIPT).filter(e=>e.type===COLD_RECEIPT);}
/** Current legal controlled dark entities, in stable physical order. A card
 * owned by another player is not excluded merely because ownership differs. */
export function coldStorageCandidates(s:GameState,id:string,actor:string,isAttack:(c:CardInstance)=>boolean):CardInstance[] {
  const r=s.abilityRuntime,p=s.players.find(p=>p.id===actor&&p.status==='active');
  if(!r||r.preventEffects||s.round.activePhase!=='battle'||p?.locationId!=='magic_workshop'||!nativeSource(s,id,actor)||!isActiveAbilitySource(s,id))return [];
  const consumed=new Set(rows(s).flatMap(e=>e.cardInstanceId?[e.cardInstanceId]:[]));
  return s.cards.filter(c=>{
    return c.zone==='attack_area'&&c.controllerPlayerId===actor&&physicalCardFaceStateMatches(s,c.instanceId,true)&&
      !consumed.has(c.instanceId)&&!r.cardState[c.instanceId]?.shishigouColdStorage&&!r.cardState[c.instanceId]?.temporaryAttack&&isAttack(c);
  });
}
/** Capture before the atomic move; no inferred historical ownership or location. */
export function captureColdStorageLifecycle(s:GameState,sourceId:string,actor:string,physical:CardInstance,isAttack:(c:CardInstance)=>boolean):ShishigouColdStorageLifecycle|undefined {
  if(!coldStorageCandidates(s,sourceId,actor,isAttack).some(c=>c===physical))return;
  const playedRound=s.abilityRuntime!.cardState[physical.instanceId]!.playedRound;
  const value:ShishigouColdStorageLifecycle={controllerId:actor,sourceCardId:sourceId,originalOwner:physical.ownerPlayerId,definitionId:physical.definitionId,storedRound:s.round.roundNumber,playedRound,locationId:'magic_workshop',wasFaceDown:true,status:'hidden'};
  return isColdStorageLifecycle(value)?value:undefined;
}
/** Internal evidence is tied to the exact previously controlled physical card.
 * This is recorded only after the same authenticated command hid the entity. */
export function recordColdStorage(s:GameState,sourceId:string,actor:string,physical:CardInstance,lifecycle:ShishigouColdStorageLifecycle):boolean {
  const r=s.abilityRuntime,cs=r?.cardState[physical.instanceId],p=s.players.find(p=>p.id===actor);
  if(!r||!cs||cs.shishigouColdStorage||!physicalCardFaceStateMatches(s,physical.instanceId,true)||p?.locationId!=='magic_workshop'||s.round.activePhase!=='battle'||!nativeSource(s,sourceId,actor)||physical.zone!=='removed_from_game'||physical.visibility.scope!=='hidden_until_trigger'||
    physical.controllerPlayerId!==actor||rows(s).some(e=>e.cardInstanceId===physical.instanceId)||!isColdStorageLifecycle(lifecycle)||
    lifecycle.controllerId!==actor||lifecycle.sourceCardId!==sourceId||lifecycle.originalOwner!==physical.ownerPlayerId||lifecycle.definitionId!==physical.definitionId||lifecycle.storedRound!==s.round.roundNumber||lifecycle.playedRound!==cs.playedRound)return false;
  const e:SafeEvent={type:COLD_RECEIPT,playerId:actor,visibility:INTERNAL,sourceCardId:sourceId,abilityId:COLD_STORE,
    cardInstanceId:physical.instanceId,roundNumber:s.round.roundNumber,fromZone:'attack_area',toZone:'removed_from_game',
    details:{definitionId:physical.definitionId,previousOwner:physical.ownerPlayerId,locationId:'magic_workshop',wasFaceDown:'true',playedRound:String(cs.playedRound)}};
  cs.shishigouColdStorage=lifecycle;
  r.events.push(e);appendProcessedKey(r.processedEvents,key(e));
  r.events.push({type:COLD_PUBLIC,playerId:actor,sourceCardId:sourceId,roundNumber:s.round.roundNumber,abilityId:COLD_STORE,movedCount:1});
  return true;
}
export function validColdStorageForRestore(s:GameState,verifiedEntryContinuation?:(d:PendingDecision)=>boolean):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const events=rows(s),keys=processedKeysWithPrefix(r.processedEvents,PROOF);
  if(events.length!==keys.length||new Set(keys).size!==keys.length||new Set(events.map(key)).size!==events.length||new Set(events.map(e=>e.cardInstanceId)).size!==events.length)return false;
  // An entry payment may suspend an established strength spell. Only an
  // interpreter-verified replay of the shared continuation can expose its
  // prior decision to this history gate; an unverified nested DTO is not authority.
  const live=r.pendingDecision, prior=live?.sharedAttackPayment?.previousDecision;
  const pending=live&&prior?.target.id===COLD_DESTINATION&&verifiedEntryContinuation?.(live)?prior:live;
  if(!validColdRevealHistory(s,pending)||!validAscensionHistory(s,pending))return false;
  const physicalRows=Object.entries(r.cardState).filter(([,cs])=>cs.shishigouColdStorage!==undefined);
  if(physicalRows.length!==events.length||physicalRows.some(([id,cs])=>!isColdStorageLifecycle(cs.shishigouColdStorage)||!events.some(e=>e.cardInstanceId===id)))return false;
  const publicEvents=doEventsOfType(r.events,COLD_PUBLIC).filter(e=>e.type===COLD_PUBLIC);
  if(publicEvents.length!==events.length||!publicEvents.every(validColdPublicReceiptShape)||
    JSON.stringify(events.map(publicKey))!==JSON.stringify(publicEvents.map(publicKey)))return false;
  return events.every(e=>validStoredColdReceipt(s,e));
}

function validColdPublicReceiptShape(event:SafeEvent):boolean {
  return exact(event,['type','playerId','sourceCardId','roundNumber','abilityId','movedCount'])&&event.movedCount===1;
}
function validStoredColdReceipt(s:GameState,e:SafeEvent):boolean {
    const r=s.abilityRuntime;if(!r)return false;
    const physical=s.cards.find(c=>c.instanceId===e.cardInstanceId);
    const lifecycle=e.cardInstanceId?r.cardState[e.cardInstanceId]?.shishigouColdStorage:undefined;
    return isColdStorageLifecycle(lifecycle)&&lifecycle.controllerId===e.playerId&&lifecycle.sourceCardId===e.sourceCardId&&lifecycle.storedRound===e.roundNumber&&lifecycle.originalOwner===e.details?.previousOwner&&lifecycle.definitionId===e.details?.definitionId&&String(lifecycle.playedRound)===e.details?.playedRound&&
      exact(e,['type','playerId','visibility','sourceCardId','abilityId','cardInstanceId','roundNumber','fromZone','toZone','details'])&&
      exact(e.details,['definitionId','previousOwner','locationId','wasFaceDown','playedRound'])&&e.details.locationId===lifecycle.locationId&&e.details.wasFaceDown==='true'&&e.visibility===INTERNAL&&e.abilityId===COLD_STORE&&!!e.playerId&&!!e.sourceCardId&&
      !!historicalNativeSource(s,e.sourceCardId,e.playerId)&&Number.isSafeInteger(e.roundNumber)&&e.roundNumber!>=1&&e.roundNumber!<=s.round.roundNumber&&
      e.fromZone==='attack_area'&&e.toZone==='removed_from_game'&&!!physical&&physical.definitionId===e.details.definitionId&&physical.ownerPlayerId===e.details.previousOwner&&
      physical.zone==='removed_from_game'&&physical.visibility.scope===(lifecycle.status==='hidden'?'hidden_until_trigger':'public')&&r.cardState[physical.instanceId]?.active===false&&physicalCardFaceStateMatches(s,physical.instanceId,lifecycle.status==='hidden')&&r.cardState[physical.instanceId]?.playedRound===lifecycle.playedRound&&doHasProcessedEvent(r.processedEvents,key(e));
}

/** The public storage receipt contains no card identity. Reuse the same
 * native lifecycle proof as authenticated restore before publishing a durable
 * observation; raw or private receipts cannot create a public journal row. */
export function isCommittedColdStoragePublicEvent(s:GameState,event:SafeEvent):boolean {
  const r=s.abilityRuntime;
  if(!r||event.type!==COLD_PUBLIC||!validColdPublicReceiptShape(event)||
    event.abilityId!==COLD_STORE||!Number.isSafeInteger(event.roundNumber)||event.roundNumber!<1||
    event.roundNumber!>s.round.roundNumber||!event.playerId||!event.sourceCardId||
    !historicalNativeSource(s,event.sourceCardId,event.playerId))return false;
  const matchingPublic=doEventsOfType(r.events,COLD_PUBLIC).filter(e=>e.type===COLD_PUBLIC&&publicKey(e)===publicKey(event));
  const matchingPrivate=rows(s).filter(e=>publicKey(e)===publicKey(event));
  return matchingPublic.length>0&&matchingPublic.length===matchingPrivate.length&&
    matchingPublic.every(validColdPublicReceiptShape)&&
    new Set(matchingPrivate.map(key)).size===matchingPrivate.length&&matchingPrivate.every(e=>validStoredColdReceipt(s,e));
}
function revealKey(e:SafeEvent):string{return REVEAL_PROOF+JSON.stringify([e.playerId,e.sourceCardId,e.cardInstanceId,e.roundNumber,e.details?.definitionId,e.details?.attributes,e.details?.spells]);}
function castKey(e:SafeEvent,agilityProof?:ColdAgilityProof):string{return CAST_PROOF+JSON.stringify([e.playerId,e.sourceCardId,e.cardInstanceId,e.roundNumber,e.details?.spell,e.details?.target,e.details?.from,e.details?.outcome,agilityProof]);}
function hasRevealSource(s:GameState,sourceId:string,actor:string):boolean {
  return !!historicalNativeSource(s,sourceId,actor)&&!!s.abilityRuntime?.pack.cards[COLD_SOURCE]?.abilities.some(a=>a.id===COLD_REVEAL&&isColdStorageAbility(a,COLD_SOURCE));
}
/** Slots remain blind: current printed or effective attributes are never filters. */
export function coldRevealCandidates(s:GameState,sourceId:string,actor:string):CardInstance[] {
  const r=s.abilityRuntime;
  if(!r||r.preventEffects||s.round.activePhase!=='action'||!s.players.some(p=>p.id===actor&&p.status==='active')||!nativeSource(s,sourceId,actor)||!isActiveAbilitySource(s,sourceId)||!hasRevealSource(s,sourceId,actor)||!validColdStorageForRestore(s))return [];
  return s.cards.filter(c=>{
    const l=r.cardState[c.instanceId]?.shishigouColdStorage;
    return l?.status==='hidden'&&l.sourceCardId===sourceId&&l.controllerId===actor&&c.zone==='removed_from_game'&&c.visibility.scope==='hidden_until_trigger';
  });
}
const spellAttributes=[['strength','力量'],['agility','迅捷'],['magic','魔术'],['special','特殊']] as const;
export function coldSpellOptions(attributes:readonly string[]):ColdSpell[] {
  return spellAttributes.filter(([,attr])=>attributes.some(value=>sameColorTokenAttribute(value,attr))).map(([spell])=>spell);
}
function validSpellOptions(spells:readonly unknown[],attributes:readonly unknown[]):spells is readonly ColdSpell[] {
  return attributes.every(a=>typeof a==='string')&&
    (spells.length>0||(attributes as string[]).some(a=>sameColorTokenAttribute(a,'宝具')))&&
    JSON.stringify(coldSpellOptions(attributes as string[]))===JSON.stringify(spells);
}
function spellOptions(e:SafeEvent):ColdSpell[]|undefined {
  try {const values:unknown=JSON.parse(e.details?.spells??''),attributes:unknown=JSON.parse(e.details?.attributes??'');return Array.isArray(values)&&Array.isArray(attributes)&&validSpellOptions(values,attributes)?values:undefined;} catch{return;}
}
/** Internal writer: reveal only an exact member of the just authorized blind-slot set. */
export function commitColdReveal(s:GameState,sourceId:string,actor:string,physical:CardInstance,spells:readonly ColdSpell[],attributes:readonly string[]):boolean {
  const r=s.abilityRuntime,cs=r?.cardState[physical.instanceId],l=cs?.shishigouColdStorage;
  if(!r||!cs||!l||!coldRevealCandidates(s,sourceId,actor).some(c=>c===physical)||!validSpellOptions(spells,attributes))return false;
  const printed=r.pack.cards[physical.definitionId]?.cardFace.attributes;
  if(!Array.isArray(printed)||!printed.every(a=>typeof a==='string'))return false;
  physical.visibility={scope:'public'};cs.faceDown=false;l.status='revealed';l.revealedRound=s.round.roundNumber;
  l.revealedAttributes=[...new Set(attributes)];l.revealedPrintedAttributes=[...new Set(printed as string[])];
  const e:SafeEvent={type:COLD_REVEALED,playerId:actor,sourceCardId:sourceId,abilityId:COLD_REVEAL,cardInstanceId:physical.instanceId,roundNumber:s.round.roundNumber,details:{definitionId:physical.definitionId,attributes:JSON.stringify(l.revealedAttributes),spells:JSON.stringify(spells)}};
  r.events.push(e);appendProcessedKey(r.processedEvents,revealKey(e));return true;
}
/** Already revealed obligations use historical source, not current active source. */
export function currentColdReveal(s:GameState,sourceId:string,actor:string,id:string):CardInstance|undefined {
  const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===id),l=r?.cardState[id]?.shishigouColdStorage;
  if(!r||!c||!l||l.status!=='revealed'||l.sourceCardId!==sourceId||l.controllerId!==actor||l.revealedRound!==s.round.roundNumber||c.zone!=='removed_from_game'||c.visibility.scope!=='public'||!hasRevealSource(s,sourceId,actor))return;
  const events=doEventsOfType(r.events,COLD_REVEALED).filter(e=>e.type===COLD_REVEALED&&e.cardInstanceId===id);
  return events.length===1&&events[0]!.sourceCardId===sourceId&&events[0]!.playerId===actor&&events[0]!.roundNumber===l.revealedRound&&doHasProcessedEvent(r.processedEvents,revealKey(events[0]!))?c:undefined;
}
export function coldRevealSpells(s:GameState,sourceId:string,actor:string,id:string):ColdSpell[]|undefined {
  if(!currentColdReveal(s,sourceId,actor,id))return;
  const e=doFindEventOfType(s.abilityRuntime!.events,COLD_REVEALED,e=>e.type===COLD_REVEALED&&e.cardInstanceId===id);
  return e?spellOptions(e):undefined;
}
export function commitColdCast(s:GameState,sourceId:string,actor:string,id:string,spell:ColdSpell,movement?:{from:string;to:string},agilityProof?:ColdAgilityProof,specialTarget?:string):boolean {
  const r=s.abilityRuntime,c=currentColdReveal(s,sourceId,actor,id),l=r?.cardState[id]?.shishigouColdStorage;
  const options=coldRevealSpells(s,sourceId,actor,id);
  if(!r||!c||!l||!options||!(spell==='none'?options.length===0:options.includes(spell)))return false;
  if(movement&&(spell!=='strength'||movement.from===movement.to||s.players.find(p=>p.id===actor)?.locationId!==movement.to))return false;
  if(specialTarget&&(spell!=='special'||!s.cards.some(c=>c.instanceId===specialTarget&&c.controllerPlayerId===actor&&c.zone==='attack_area'&&isActiveAbilitySource(s,c.instanceId))))return false;
  if(spell==='agility'?(!agilityProof||!isColdAgilityProof(agilityProof)||!currentAgilityProof(s,actor,agilityProof)):agilityProof!==undefined)return false;
  l.status='consumed';l.spell=spell;
  if(agilityProof)l.agilityProof=agilityProof;
  const e:SafeEvent={type:COLD_CAST,playerId:actor,sourceCardId:sourceId,abilityId:COLD_REVEAL,cardInstanceId:id,roundNumber:s.round.roundNumber,details:{spell,...(movement?{from:movement.from,target:movement.to}:spell==='strength'?{outcome:'skipped'}:{}),...(specialTarget?{target:specialTarget}:spell==='special'?{outcome:'skipped'}:{}),...(agilityProof?{outcome:agilityProof.kind==='played'?'played':'skipped',...(agilityProof.kind==='played'?{target:agilityProof.topInstanceId}:{})}:{})}};
  r.events.push(e);appendProcessedKey(r.processedEvents,castKey(e,agilityProof));return true;
}
function isColdAgilityProof(value:unknown):value is ColdAgilityProof {
  if(!value||typeof value!=='object')return false;
  const v=value as Record<string,unknown>;
  if(v.kind==='empty')return exact(v,['kind']);
  if(typeof v.topInstanceId!=='string'||!v.topInstanceId||typeof v.definitionId!=='string'||!v.definitionId)return false;
  if(v.kind==='blocked')return exact(v,['kind','topInstanceId','definitionId','reason'])&&typeof v.reason==='string'&&/^[a-z_]+$/.test(v.reason);
  return v.kind==='played'&&exact(v,['kind','topInstanceId','definitionId','playedAtSequence','paidMana','wasAttack'])&&Number.isSafeInteger(v.playedAtSequence)&&Number(v.playedAtSequence)>0&&Number.isSafeInteger(v.paidMana)&&Number(v.paidMana)>=0&&typeof v.wasAttack==='boolean';
}
function currentAgilityProof(s:GameState,actor:string,proof:ColdAgilityProof):boolean {
  const r=s.abilityRuntime;if(!r)return false;
  if(proof.kind==='empty')return !s.cards.some(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='deck');
  const c=s.cards.find(c=>c.instanceId===proof.topInstanceId);
  if(!c||c.definitionId!==proof.definitionId)return false;
  if(proof.kind==='blocked')return c===s.cards.find(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='deck');
  const cs=r.cardState[proof.topInstanceId];
  return !!cs&&cs.playedRound===s.round.roundNumber&&cs.playedAtSequence===proof.playedAtSequence&&cs.paidManaOnPlay===proof.paidMana&&
    (!proof.wasAttack||!!r.attackPlayFacts?.some(f=>f.instanceId===c.instanceId&&f.definitionId===c.definitionId&&f.playerId===actor&&f.round===s.round.roundNumber&&isFaceUpActualAttackPlayFact(f)));
}
function validColdAgilityCast(s:GameState,e:SafeEvent):boolean {
  const r=s.abilityRuntime,l=e.cardInstanceId?r?.cardState[e.cardInstanceId]?.shishigouColdStorage:undefined,proof=l?.agilityProof;
  if(e.details?.spell!=='agility')return proof===undefined;
  if(!r||!isColdAgilityProof(proof))return false;
  if(proof.kind==='empty')return e.details.outcome==='skipped';
  const c=s.cards.find(c=>c.instanceId===proof.topInstanceId);
  if(!c||c.definitionId!==proof.definitionId||!r.pack.cards[proof.definitionId])return false;
  if(proof.kind==='blocked')return e.details.outcome==='skipped';
  if(e.details.outcome!=='played'||e.details.target!==proof.topInstanceId||proof.playedAtSequence>r.sequence)return false;
  if(e.roundNumber===s.round.roundNumber){
    const cs=r.cardState[c.instanceId];
    if(cs?.playedRound===e.roundNumber&&cs.playedAtSequence===proof.playedAtSequence&&cs.paidManaOnPlay!==proof.paidMana)return false;
    if(proof.wasAttack&&!r.attackPlayFacts?.some(f=>f.instanceId===c.instanceId&&f.definitionId===c.definitionId&&f.playerId===e.playerId&&f.round===e.roundNumber&&isFaceUpActualAttackPlayFact(f)))return false;
  }
  return true;
}
function validColdCastDetails(value:unknown):value is Record<string,string> {
  if(!value||typeof value!=='object')return false;
  const row=value as Record<string,unknown>;
  if(row.spell==='strength')return row.outcome==='skipped'&&exact(row,['spell','outcome'])||exact(row,['spell','from','target'])&&typeof row.from==='string'&&typeof row.target==='string'&&!!row.from&&!!row.target&&row.from!==row.target;
  if(row.spell==='special')return row.outcome==='skipped'&&exact(row,['spell','outcome'])||exact(row,['spell','target'])&&typeof row.target==='string'&&!!row.target;
  if(row.spell==='agility')return row.outcome==='skipped'&&exact(row,['spell','outcome'])||row.outcome==='played'&&exact(row,['spell','outcome','target'])&&typeof row.target==='string'&&!!row.target;
  return exact(row,['spell'])&&(row.spell==='magic'||row.spell==='none');
}
function validFrozenColdAttributes(s:GameState,e:SafeEvent):boolean {
  const r=s.abilityRuntime,l=e.cardInstanceId?r?.cardState[e.cardInstanceId]?.shishigouColdStorage:undefined;
  const def=l&&r?.pack.cards[l.definitionId],attrs=def?.cardFace.attributes;
  if(!l||!def||l.status==='hidden'||!Array.isArray(attrs)||!attrs.every(a=>typeof a==='string')||l.definitionId!==e.details?.definitionId||
    JSON.stringify(l.revealedAttributes)!==e.details?.attributes||JSON.stringify(l.revealedPrintedAttributes)!==JSON.stringify([...new Set(attrs)]))return false;
  // An ordinary basic card outside play no longer has its transient transforms.
  // A genuine authored conditional derived grant may still be historical;
  // preserve its actual frozen snapshot instead of recomputing it later.
  if(def.cardType==='basic_attack'&&!def.abilities.some(isAcceptedConditionalRevealedAttributeMarkerAbility)&&JSON.stringify(l.revealedAttributes)!==JSON.stringify(l.revealedPrintedAttributes))return false;
  return true;
}
function validColdRevealHistory(s:GameState,pending:PendingDecision|undefined):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const revealed=doEventsOfType(r.events,COLD_REVEALED).filter(e=>e.type===COLD_REVEALED),casts=doEventsOfType(r.events,COLD_CAST).filter(e=>e.type===COLD_CAST);
  const revealedKeys=processedKeysWithPrefix(r.processedEvents,REVEAL_PROOF),castKeys=processedKeysWithPrefix(r.processedEvents,CAST_PROOF);
  const storedRows=Object.entries(r.cardState).filter(([,cs])=>cs.shishigouColdStorage!==undefined);
  if(revealed.length!==revealedKeys.length||casts.length!==castKeys.length||new Set(revealed.map(e=>e.cardInstanceId)).size!==revealed.length||new Set(casts.map(e=>e.cardInstanceId)).size!==casts.length||
    new Set(revealedKeys).size!==revealedKeys.length||new Set(castKeys).size!==castKeys.length||revealed.length!==storedRows.filter(([,cs])=>cs.shishigouColdStorage?.status!=='hidden').length||casts.length!==storedRows.filter(([,cs])=>cs.shishigouColdStorage?.status==='consumed').length)return false;
  const matches=(e:SafeEvent)=>{
    const l=e.cardInstanceId?r.cardState[e.cardInstanceId]?.shishigouColdStorage:undefined;
    return isColdStorageLifecycle(l)&&l.status!=='hidden'&&!!e.playerId&&!!e.sourceCardId&&l.controllerId===e.playerId&&l.sourceCardId===e.sourceCardId&&l.revealedRound===e.roundNumber&&l.revealedRound!<=s.round.roundNumber&&e.abilityId===COLD_REVEAL&&hasRevealSource(s,e.sourceCardId,e.playerId);
  };
  if(!revealed.every(e=>matches(e)&&exact(e,['type','playerId','sourceCardId','abilityId','cardInstanceId','roundNumber','details'])&&exact(e.details,['definitionId','attributes','spells'])&&spellOptions(e)!==undefined&&validFrozenColdAttributes(s,e)&&doHasProcessedEvent(r.processedEvents,revealKey(e))))return false;
  if(!casts.every(e=>matches(e)&&r.cardState[e.cardInstanceId!]!.shishigouColdStorage!.status==='consumed'&&exact(e,['type','playerId','sourceCardId','abilityId','cardInstanceId','roundNumber','details'])&&
    validColdCastDetails(e.details)&&
    revealed.some(a=>a.cardInstanceId===e.cardInstanceId&&(e.details!.spell==='none'?spellOptions(a)?.length===0:spellOptions(a)?.includes(e.details!.spell as ColdSpell)))&&e.details.spell===r.cardState[e.cardInstanceId!]!.shishigouColdStorage!.spell&&validColdAgilityCast(s,e)&&doHasProcessedEvent(r.processedEvents,castKey(e,r.cardState[e.cardInstanceId!]!.shishigouColdStorage!.agilityProof))))return false;
  // A receipt must follow actual storage, then exactly one public reveal, then cast.
  const progression=new Map<string,number>();
  const pendingReveals=new Map<string,string>(),moves=new Map<string,SafeEvent>();
  for(const e of doEventsOfTypesInOrder(r.events,[COLD_RECEIPT,COLD_REVEALED,COLD_CAST,'ability_player_moved'])) {
    const actorSource=JSON.stringify([e.playerId,e.sourceCardId]);
    if(e.type==='ability_player_moved'){
      if(e.abilityId!==COLD_REVEAL)continue;
      const id=pendingReveals.get(actorSource);
      if(!id||moves.has(id))return false;
      moves.set(id,e);continue;
    }
    if(!e.cardInstanceId)return false;
    const expected=e.type===COLD_RECEIPT?0:e.type===COLD_REVEALED?1:2;
    if((progression.get(e.cardInstanceId)??0)!==expected)return false;
    if(e.type===COLD_REVEALED){if(pendingReveals.has(actorSource))return false;pendingReveals.set(actorSource,e.cardInstanceId);}
    if(e.type===COLD_CAST){
      if(pendingReveals.get(actorSource)!==e.cardInstanceId)return false;
      const movement=moves.get(e.cardInstanceId);
      if(e.details?.spell==='strength'&&e.details.outcome!=='skipped'?(!movement||movement.details?.fromLocationId!==e.details.from||movement.details?.locationId!==e.details.target||!s.map.locations.some(l=>l.id===e.details?.target)):movement!==undefined)return false;
      if(e.details?.spell==='special'&&e.details.outcome!=='skipped'&&!s.cards.some(c=>c.instanceId===e.details?.target))return false;
      pendingReveals.delete(actorSource);moves.delete(e.cardInstanceId);
    }
    progression.set(e.cardInstanceId,expected+1);
  }
  // During a live round, the committed magic spell and actual exact terrain
  // write are mutually required. Earlier round history survives expiry.
  const magic=casts.filter(e=>e.roundNumber===s.round.roundNumber&&e.details?.spell==='magic');
  const raw=(s as {modeState?:{terrainMultipliers?:unknown}}).modeState?.terrainMultipliers;
  const allWrites=(Array.isArray(raw)?raw:[]).filter(e=>!!e&&typeof e==='object'&&e.abilityId===COLD_REVEAL);
  if(!allWrites.every(e=>exact(e,['playerId','multiplier','sourceCardId','abilityId','duration','expiresAtRound'])&&e.multiplier===2&&e.duration==='this_round'&&Number.isSafeInteger(e.expiresAtRound)&&casts.some(c=>c.details?.spell==='magic'&&c.playerId===e.playerId&&c.sourceCardId===e.sourceCardId&&Number(c.roundNumber)+1===e.expiresAtRound)))return false;
  const baseRaw=(s as {modeState?:{terrainBonuses?:unknown}}).modeState?.terrainBonuses;
  const strengthWrites=(Array.isArray(baseRaw)?baseRaw:[]).filter(e=>!!e&&typeof e==='object'&&e.abilityId===COLD_REVEAL);
  const strength=casts.filter(e=>e.details?.spell==='strength'&&e.details.outcome!=='skipped');
  if(!strengthWrites.every(e=>exact(e,['playerId','bonus','layer','locationId','sourceCardId','abilityId','duration','expiresAtRound'])&&e.bonus===2&&e.layer==='base'&&e.duration==='this_round'&&Number.isSafeInteger(e.expiresAtRound)&&strength.some(c=>c.playerId===e.playerId&&c.sourceCardId===e.sourceCardId&&c.details?.target===e.locationId&&Number(c.roundNumber)+1===e.expiresAtRound)))return false;
  const expectedStrength=strength.filter(e=>e.roundNumber===s.round.roundNumber).map(e=>JSON.stringify([e.playerId,e.sourceCardId,e.details?.target])).sort();
  const currentStrength=strengthWrites.filter(e=>e.expiresAtRound===s.round.roundNumber+1).map(e=>JSON.stringify([e.playerId,e.sourceCardId,e.locationId])).sort();
  if(JSON.stringify(expectedStrength)!==JSON.stringify(currentStrength))return false;
  const writes=allWrites.filter(e=>e.expiresAtRound===s.round.roundNumber+1);
  const expectedWrites=magic.map(e=>JSON.stringify([e.playerId,e.sourceCardId])).sort();
  if(JSON.stringify(writes.map(e=>JSON.stringify([e.playerId,e.sourceCardId])).sort())!==JSON.stringify(expectedWrites))return false;
  return storedRows.every(([id,cs])=>{
    const l=cs.shishigouColdStorage!;
    if(l.status!=='revealed')return true;
    const d=pending;return !!d&&d.context.abilityId===COLD_REVEAL&&d.controllerId===l.controllerId&&d.context.sourceCardId===l.sourceCardId&&l.revealedRound===s.round.roundNumber&&d.context.selections.coldStorageRevealedId?.[0]===id&&typeof d.target.id==='string'&&[COLD_ATTRIBUTE,COLD_DESTINATION,COLD_POWER_TARGET].includes(d.target.id);
  });
}
export function shishigouSpecialApplied(s:GameState,id:string):boolean {
  return isActiveAbilitySource(s,id)&&doEventsOfTypesInOrder(s.abilityRuntime?.events??[],[COLD_CAST,ASC_FINISH]).some(e=>e.roundNumber===s.round.roundNumber&&e.details?.spell==='special'&&e.details?.target===id);
}

export const ASC_SOURCE=COLD_MASTER+'.skill.ascension';
export const ASC_MARKER='shishigou.necromancy.ascension';
export const ASC_MARKER_EFFECT='shishigou_ascension_marker';
export const ASC_CAST='shishigou.necromancy.basic';
export const ASC_EFFECT='shishigou_ascension_spell';
const ASC_START='shishigou_ascension_spell_declared';
export const ASC_FINISH='shishigou_ascension_spell_committed';
const ASC_PUBLIC='shishigou_ascension_spell_result';
export function isShishigouReferenceAbility(a:unknown,cardId:string):boolean {
  if(!a||typeof a!=='object')return false;
  const b=a as RuleNode,ids=cardId===COLD_MASTER+'.skill.s2'?['shishigou.reference.strength','shishigou.reference.agility']:cardId===COLD_MASTER+'.skill.s3'?['shishigou.reference.magic','shishigou.reference.special']:[];
  return ids.includes(String(b.id))&&b.kind==='passive'&&exact(b.activation,['trigger'])&&b.activation.trigger==='while_active'&&Array.isArray(b.effects)&&b.effects.length===1&&exact(b.effects[0],['type'])&&b.effects[0].type==='shishigou_spell_reference'&&(b.execution as RuleNode)?.mode==='automatic'&&['targets','conditions','cost','creates','ruleModifiers','bindings'].every(k=>b[k]===undefined||Array.isArray(b[k])&&(b[k] as unknown[]).length===0);
}
export function isShishigouAscensionMarker(a:unknown,cardId:string):boolean {
  if(!a||typeof a!=='object')return false;
  const b=a as RuleNode;
  return cardId===ASC_SOURCE&&b.id===ASC_MARKER&&b.kind==='passive'&&exact(b.activation,['trigger'])&&b.activation.trigger==='while_active'&&Array.isArray(b.effects)&&b.effects.length===1&&exact(b.effects[0],['type'])&&b.effects[0].type===ASC_MARKER_EFFECT&&(b.execution as RuleNode)?.mode==='automatic'&&
    ['targets','conditions','cost','creates','ruleModifiers','bindings'].every(k=>b[k]===undefined||Array.isArray(b[k])&&(b[k] as unknown[]).length===0);
}
export function shishigouAscensionProvider(s:GameState,id:string):CardInstance|undefined {
  const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===id),p=s.players.find(p=>p.id===c?.controllerPlayerId&&p.masterCardId===COLD_MASTER&&p.status==='active');
  if(!r||!c||!p||c.ownerPlayerId!==p.id||c.zone!=='attack_area'||r.cardState[id]?.temporaryAttack||r.pack.cards[c.definitionId]?.cardType!=='basic_attack'||!isActiveAbilitySource(s,id))return;
  return liveGrantedMasterSource(s,p.id,ASC_SOURCE,b=>isShishigouAscensionMarker(b,ASC_SOURCE));
}
export function shishigouAscensionGrantedAbility():AuthoringAbility {
  return {id:ASC_CAST,kind:'phase_action',printedClause:'行动阶段：花费3点魔力，根据此牌属性激活【死灵魔术】。',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},conditions:[],targets:[],effects:[{type:ASC_EFFECT}],cost:[{type:'pay_mana',amount:3}],creates:[],ruleModifiers:[],lifecycle:{},limit:{},responseWindow:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}};
}
const ascStarts=(s:GameState)=>doEventsOfType(s.abilityRuntime?.events??[],ASC_START).filter(e=>e.type===ASC_START);
const ascFinishes=(s:GameState)=>doEventsOfType(s.abilityRuntime?.events??[],ASC_FINISH).filter(e=>e.type===ASC_FINISH);
function ascPayment(s:GameState,e:SafeEvent):boolean {
  const key=e.details?.paymentKey;
  const payments=doEventsOfType(s.abilityRuntime?.events??[],'ability_cost_paid').filter(p=>p.type==='ability_cost_paid'&&p.details?.paymentKey===key);
  return typeof key==='string'&&key.startsWith('cost:'+e.roundNumber+':'+e.playerId+':'+e.sourceCardId+':'+ASC_CAST+':')&&payments.length===1&&payments.every(p=>p.playerId===e.playerId&&p.sourceCardId===e.sourceCardId&&p.abilityId===ASC_CAST&&p.resource==='mana'&&p.roundNumber===e.roundNumber&&Number.isSafeInteger(p.delta)&&p.delta!<=0&&Number.isSafeInteger(p.before)&&Number.isSafeInteger(p.after)&&p.after!>=0&&p.after!-p.before! === p.delta&&/^[0-9]+$/.test(p.details?.nominalMana??'')&&Number.isSafeInteger(Number(p.details?.nominalMana))&&-p.delta!<=Number(p.details?.nominalMana));
}
function meaningfulAscStart(s:GameState,e:SafeEvent):boolean {
  const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===e.sourceCardId),provider=e.playerId&&historicalGrantedMasterSource(s,e.playerId,ASC_SOURCE,b=>isShishigouAscensionMarker(b,ASC_SOURCE));
  return !!r&&!!c&&!!provider&&provider.instanceId===e.details?.provider&&r.pack.cards[c.definitionId]?.cardType==='basic_attack'&&e.abilityId===ASC_CAST&&Number.isSafeInteger(e.roundNumber)&&e.roundNumber!>0&&e.roundNumber!<=s.round.roundNumber&&exact(e.details,['paymentKey','provider','attributes','spells'])&&spellOptions(e)!==undefined&&ascPayment(s,e);
}
export function startAscSpell(s:GameState,sourceId:string,actor:string,key:string,providerId:string,attributes:string[]):boolean {
  const r=s.abilityRuntime,provider=shishigouAscensionProvider(s,sourceId);
  if(!r||s.round.activePhase!=='action'||!provider||provider.instanceId!==providerId||provider.controllerPlayerId!==actor||ascStarts(s).some(e=>e.details?.paymentKey===key))return false;
  const attributeSnapshot=[...new Set(attributes)],spells=coldSpellOptions(attributeSnapshot);
  const e:SafeEvent={type:ASC_START,playerId:actor,sourceCardId:sourceId,abilityId:ASC_CAST,roundNumber:s.round.roundNumber,details:{paymentKey:key,provider:providerId,attributes:JSON.stringify(attributeSnapshot),spells:JSON.stringify(spells)}};
  if(!meaningfulAscStart(s,e))return false;
  r.events.push(e);return true;
}
export function ascPendingSpells(s:GameState,sourceId:string,actor:string,key:string):ColdSpell[]|undefined {
  const rows=ascStarts(s).filter(e=>e.details?.paymentKey===key&&e.sourceCardId===sourceId&&e.playerId===actor&&e.roundNumber===s.round.roundNumber);
  return rows.length===1&&meaningfulAscStart(s,rows[0]!)&&!ascFinishes(s).some(e=>e.details?.paymentKey===key)?spellOptions(rows[0]!):undefined;
}
export function hasPendingAscSpell(s:GameState,sourceId:string):boolean {
  if(!s.players.some(p=>p.masterCardId===COLD_MASTER))return false;
  return ascStarts(s).some(e=>e.sourceCardId===sourceId&&e.playerId&&e.details?.paymentKey&&ascPendingSpells(s,sourceId,e.playerId,e.details.paymentKey)!==undefined);
}
export function commitAscSpell(s:GameState,sourceId:string,actor:string,key:string,spell:ColdSpell,movement?:{from:string;to:string},agilityProof?:ColdAgilityProof,specialTarget?:string):boolean {
  const r=s.abilityRuntime,options=ascPendingSpells(s,sourceId,actor,key);
  if(!r||!options||!(spell==='none'?options.length===0:options.includes(spell))||movement&&(spell!=='strength'||s.players.find(p=>p.id===actor)?.locationId!==movement.to||movement.from===movement.to)||specialTarget&&(spell!=='special'||!s.cards.some(c=>c.instanceId===specialTarget&&c.controllerPlayerId===actor&&c.zone==='attack_area'&&isActiveAbilitySource(s,c.instanceId)))||(!agilityProof)!==(spell!=='agility'))return false;
  if(agilityProof&&(!isColdAgilityProof(agilityProof)||!currentAgilityProof(s,actor,agilityProof)))return false;
  const e:SafeEvent={type:ASC_FINISH,visibility:INTERNAL,playerId:actor,sourceCardId:sourceId,abilityId:ASC_CAST,roundNumber:s.round.roundNumber,details:{paymentKey:key,spell,...(movement?{from:movement.from,target:movement.to}:spell==='strength'?{outcome:'skipped'}:{}),...(specialTarget?{target:specialTarget}:spell==='special'?{outcome:'skipped'}:{}),...(agilityProof?{outcome:agilityProof.kind==='played'?'played':'skipped',...(agilityProof.kind==='played'?{target:agilityProof.topInstanceId}:{}),agilityProof:JSON.stringify(agilityProof)}:{})}};
  r.events.push(e);const {agilityProof:privateProof,...publicDetails}=e.details!;
  r.events.push({type:ASC_PUBLIC,playerId:actor,sourceCardId:sourceId,abilityId:ASC_CAST,roundNumber:s.round.roundNumber,details:publicDetails});return true;
}
function validAscensionHistory(s:GameState,pending:PendingDecision|undefined):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const starts=ascStarts(s),finishes=ascFinishes(s),keys=starts.map(e=>e.details?.paymentKey),done=finishes.map(e=>e.details?.paymentKey);
  if(new Set(keys).size!==keys.length||new Set(done).size!==done.length||!starts.every(e=>meaningfulAscStart(s,e)))return false;
  const paid=doEventsOfType(r.events,'ability_cost_paid').filter(e=>e.type==='ability_cost_paid'&&e.abilityId===ASC_CAST);
  if(paid.length!==starts.length||!paid.every(p=>keys.includes(p.details?.paymentKey)))return false;
  const publicRows=doEventsOfType(r.events,ASC_PUBLIC).filter(e=>e.type===ASC_PUBLIC);
  if(publicRows.length!==finishes.length||!finishes.every((e,i)=>{const {agilityProof,...details}=e.details??{};const pub=publicRows[i];return !!pub&&pub.playerId===e.playerId&&pub.sourceCardId===e.sourceCardId&&pub.abilityId===ASC_CAST&&pub.roundNumber===e.roundNumber&&JSON.stringify(pub.details)===JSON.stringify(details);}))return false;
  for(const e of finishes){
    const start=starts.find(a=>a.details?.paymentKey===e.details?.paymentKey&&a.playerId===e.playerId&&a.sourceCardId===e.sourceCardId&&a.roundNumber===e.roundNumber);
    if(!start||e.abilityId!==ASC_CAST||!e.details||e.visibility!==INTERNAL)return false;
    const {paymentKey,agilityProof,...details}=e.details;
    if(!validColdCastDetails(details)||!(details.spell==='none'?spellOptions(start)?.length===0:spellOptions(start)?.includes(details.spell as ColdSpell)))return false;
    if(details.spell==='agility'){
      try{const proof:unknown=JSON.parse(agilityProof??'');if(!isColdAgilityProof(proof)||details.outcome!==(proof.kind==='played'?'played':'skipped')||proof.kind==='played'&&details.target!==proof.topInstanceId)return false;}catch{return false;}
    }else if(agilityProof!==undefined)return false;
    if(details.spell==='special'&&details.outcome!=='skipped'&&!s.cards.some(c=>c.instanceId===details.target))return false;
    if(details.spell==='strength'&&details.outcome!=='skipped'&&!doSomeEventOfType(r.events,'ability_player_moved',m=>m.type==='ability_player_moved'&&m.abilityId===ASC_CAST&&m.sourceCardId===e.sourceCardId&&m.playerId===e.playerId&&m.details?.fromLocationId===details.from&&m.details?.locationId===details.target))return false;
  }
  const ordered=doEventsOfTypesInOrder(r.events,[ASC_START,ASC_FINISH]),open=new Set<string>();
  for(const e of ordered){const key=e.details?.paymentKey;if(!key)return false;if(e.type===ASC_START){if(open.has(key))return false;open.add(key);}else if(!open.delete(key))return false;}
  if(open.size>1)return false;
  if(open.size){const d=pending,key=[...open][0],start=starts.find(e=>e.details?.paymentKey===key);if(!d||d.context.abilityId!==ASC_CAST||d.context.sourceCardId!==start?.sourceCardId||d.controllerId!==start?.playerId||start.roundNumber!==s.round.roundNumber||d.context.selections.coldStorageRevealedId?.[0]!==key||![COLD_ATTRIBUTE,COLD_DESTINATION,COLD_POWER_TARGET].includes(String(d.target.id)))return false;}
  const mode=(s as {modeState?:{terrainBonuses?:Record<string,unknown>[];terrainMultipliers?:Record<string,unknown>[]}}).modeState;
  const actual=(rows:Record<string,unknown>[]|undefined)=>Array.isArray(rows)?rows.filter(e=>e.abilityId===ASC_CAST):[];
  const expected=(kind:string)=>finishes.filter(e=>e.details?.spell===kind&&e.roundNumber===s.round.roundNumber&&e.details.outcome!=='skipped');
  const pairs=(rows:Record<string,unknown>[],loc:boolean)=>rows.filter(e=>e.expiresAtRound===s.round.roundNumber+1).map(e=>JSON.stringify([e.playerId,e.sourceCardId,...loc?[e.locationId]:[]])).sort();
  const expectedPairs=(kind:string,loc:boolean)=>expected(kind).map(e=>JSON.stringify([e.playerId,e.sourceCardId,...loc?[e.details?.target]:[]])).sort();
  return actual(mode?.terrainMultipliers).every(e=>e.multiplier===2&&e.duration==='this_round')&&actual(mode?.terrainBonuses).every(e=>e.bonus===2&&e.layer==='base'&&e.duration==='this_round')&&JSON.stringify(pairs(actual(mode?.terrainMultipliers),false))===JSON.stringify(expectedPairs('magic',false))&&JSON.stringify(pairs(actual(mode?.terrainBonuses),true))===JSON.stringify(expectedPairs('strength',true));
}

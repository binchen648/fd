import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { isActiveAbilitySource } from '../core/card-source-state';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import type { RuleNode, SafeEvent, ShishigouColdStorageLifecycle } from './types';

export const COLD_MASTER='master.shishigou';
export const COLD_SOURCE=COLD_MASTER+'.skill.s1';
export const COLD_STORE='shishigou.cold-storage.combat';
export const COLD_EFFECT='shishigou_cold_storage_remove';
export const COLD_TARGET='shishigou-cold-storage-choice';
export const COLD_RECEIPT='shishigou_cold_storage_private';
export const COLD_PUBLIC='shishigou_cold_storage_committed';
const PROOF='shishigou-cold-proof:';
const INTERNAL='shishigou-cold-storage-internal';
const exact=(v:unknown,keys:string[]):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));

/** The native combat clause only: no general hidden-removal route. */
export function isColdStorageAbility(a:unknown,cardId:string):boolean {
  if(!a||typeof a!=='object')return false;
  const b=a as RuleNode,activation=b.activation as RuleNode|undefined,execution=b.execution as RuleNode|undefined;
  const effects=Array.isArray(b.effects)?b.effects:[];
  return cardId===COLD_SOURCE&&b.id===COLD_STORE&&b.kind==='phase_action'&&
    exact(activation,['phase','opens','requiresSourceState'])&&activation.phase==='combat'&&activation.opens==='controller_combat_action_window'&&activation.requiresSourceState==='active'&&
    effects.length===1&&exact(effects[0],['type'])&&effects[0]!.type===COLD_EFFECT&&execution?.mode==='automatic'&&
    (execution.allowedOperations===undefined||Array.isArray(execution.allowedOperations)&&execution.allowedOperations.length===0)&&
    ['targets','conditions','cost','creates','ruleModifiers','bindings'].every(k=>b[k]===undefined||Array.isArray(b[k])&&(b[k] as unknown[]).length===0)&&
    b.sourceEligibility===undefined&&['lifecycle','limit','visibility'].every(k=>b[k]===undefined||exact(b[k],[]))&&
    (b.responseWindow===undefined||exact(b.responseWindow,[])||exact(b.responseWindow,['order','passBehavior'])&&b.responseWindow.order==='turn_order'&&b.responseWindow.passBehavior==='decline_this_window');
}
export function isColdStorageLifecycle(value:unknown):value is ShishigouColdStorageLifecycle {
  return exact(value,['controllerId','sourceCardId','originalOwner','definitionId','storedRound','playedRound','locationId','wasFaceDown','status'])&&
    ['controllerId','sourceCardId','originalOwner','definitionId'].every(k=>typeof value[k]==='string'&&!!value[k])&&
    Number.isSafeInteger(value.storedRound)&&Number(value.storedRound)>=1&&Number.isSafeInteger(value.playedRound)&&Number(value.playedRound)>=1&&Number(value.playedRound)<=Number(value.storedRound)&&
    value.locationId==='magic_workshop'&&value.wasFaceDown===true&&value.status==='hidden';
}
function historicalNativeSource(s:GameState,id:string,actor:string):CardInstance|undefined {
  const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===id),def=r?.pack.cards[COLD_SOURCE];
  if(!r||!source||source.instanceId!==actor+'-'+COLD_SOURCE||source.definitionId!==COLD_SOURCE||source.generatedBy||
    source.ownerPlayerId!==actor||def?.cardType!=='master_skill'||def.playTiming?.mode!=='ability_only'||
    !def.abilities.some(a=>isColdStorageAbility(a,COLD_SOURCE))||!s.players.some(p=>p.id===actor))return;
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
    return c.zone==='attack_area'&&c.controllerPlayerId===actor&&r.cardState[c.instanceId]?.faceDown===true&&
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
  if(!r||!cs||cs.shishigouColdStorage||cs.faceDown!==true||p?.locationId!=='magic_workshop'||s.round.activePhase!=='battle'||!nativeSource(s,sourceId,actor)||physical.zone!=='removed_from_game'||physical.visibility.scope!=='hidden_until_trigger'||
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
export function validColdStorageForRestore(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const events=rows(s),keys=processedKeysWithPrefix(r.processedEvents,PROOF);
  if(events.length!==keys.length||new Set(keys).size!==keys.length||new Set(events.map(key)).size!==events.length||new Set(events.map(e=>e.cardInstanceId)).size!==events.length)return false;
  const physicalRows=Object.entries(r.cardState).filter(([,cs])=>cs.shishigouColdStorage!==undefined);
  if(physicalRows.length!==events.length||physicalRows.some(([id,cs])=>!isColdStorageLifecycle(cs.shishigouColdStorage)||!events.some(e=>e.cardInstanceId===id)))return false;
  const publicEvents=doEventsOfType(r.events,COLD_PUBLIC).filter(e=>e.type===COLD_PUBLIC);
  if(publicEvents.length!==events.length||!publicEvents.every(e=>exact(e,['type','playerId','sourceCardId','roundNumber','abilityId','movedCount'])&&e.movedCount===1)||
    JSON.stringify(events.map(publicKey))!==JSON.stringify(publicEvents.map(publicKey)))return false;
  return events.every(e=>{
    const physical=s.cards.find(c=>c.instanceId===e.cardInstanceId);
    const lifecycle=e.cardInstanceId?r.cardState[e.cardInstanceId]?.shishigouColdStorage:undefined;
    return isColdStorageLifecycle(lifecycle)&&lifecycle.controllerId===e.playerId&&lifecycle.sourceCardId===e.sourceCardId&&lifecycle.storedRound===e.roundNumber&&lifecycle.originalOwner===e.details?.previousOwner&&lifecycle.definitionId===e.details?.definitionId&&String(lifecycle.playedRound)===e.details?.playedRound&&
      exact(e,['type','playerId','visibility','sourceCardId','abilityId','cardInstanceId','roundNumber','fromZone','toZone','details'])&&
      exact(e.details,['definitionId','previousOwner','locationId','wasFaceDown','playedRound'])&&e.details.locationId===lifecycle.locationId&&e.details.wasFaceDown==='true'&&e.visibility===INTERNAL&&e.abilityId===COLD_STORE&&!!e.playerId&&!!e.sourceCardId&&
      !!historicalNativeSource(s,e.sourceCardId,e.playerId)&&Number.isSafeInteger(e.roundNumber)&&e.roundNumber!>=1&&e.roundNumber!<=s.round.roundNumber&&
      e.fromZone==='attack_area'&&e.toZone==='removed_from_game'&&!!physical&&physical.definitionId===e.details.definitionId&&physical.ownerPlayerId===e.details.previousOwner&&
      physical.zone==='removed_from_game'&&physical.visibility.scope==='hidden_until_trigger'&&r.cardState[physical.instanceId]?.active===false&&r.cardState[physical.instanceId]?.faceDown===true&&r.cardState[physical.instanceId]?.playedRound===lifecycle.playedRound&&doHasProcessedEvent(r.processedEvents,key(e));
  });
}

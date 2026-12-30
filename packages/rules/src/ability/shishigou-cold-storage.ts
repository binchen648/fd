import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { isActiveAbilitySource } from '../core/card-source-state';
import { appendProcessedKey, doEventsOfType, doEventsOfTypesInOrder, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import type { RuleNode, SafeEvent, ShishigouColdStorageLifecycle } from './types';
import { sameColorTokenAttribute } from './color-token';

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
  if(v.status==='revealed'||v.status==='consumed')keys.push('revealedRound');
  if(v.status==='consumed')keys.push('spell');
  if(!exact(v,keys)||!['controllerId','sourceCardId','originalOwner','definitionId'].every(k=>typeof v[k]==='string'&&!!v[k])||
    !Number.isSafeInteger(v.storedRound)||Number(v.storedRound)<1||!Number.isSafeInteger(v.playedRound)||Number(v.playedRound)<1||Number(v.playedRound)>Number(v.storedRound)||
    v.locationId!=='magic_workshop'||v.wasFaceDown!==true)return false;
  if(v.status==='hidden')return true;
  return (v.status==='revealed'||v.status==='consumed')&&Number.isSafeInteger(v.revealedRound)&&Number(v.revealedRound)>=Number(v.storedRound)&&
    (v.status==='revealed'||['strength','agility','magic','special','none'].includes(String(v.spell)));
}
function historicalNativeSource(s:GameState,id:string,actor:string):CardInstance|undefined {
  const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===id),def=r?.pack.cards[COLD_SOURCE];
  if(!r||!source||source.instanceId!==actor+'-'+COLD_SOURCE||source.definitionId!==COLD_SOURCE||source.generatedBy||
    source.ownerPlayerId!==actor||def?.cardType!=='master_skill'||def.playTiming?.mode!=='ability_only'||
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
  if(!validColdRevealHistory(s))return false;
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
      physical.zone==='removed_from_game'&&physical.visibility.scope===(lifecycle.status==='hidden'?'hidden_until_trigger':'public')&&r.cardState[physical.instanceId]?.active===false&&r.cardState[physical.instanceId]?.faceDown===(lifecycle.status==='hidden')&&r.cardState[physical.instanceId]?.playedRound===lifecycle.playedRound&&doHasProcessedEvent(r.processedEvents,key(e));
  });
}

function revealKey(e:SafeEvent):string{return REVEAL_PROOF+JSON.stringify([e.playerId,e.sourceCardId,e.cardInstanceId,e.roundNumber,e.details?.definitionId,e.details?.attributes,e.details?.spells]);}
function castKey(e:SafeEvent):string{return CAST_PROOF+JSON.stringify([e.playerId,e.sourceCardId,e.cardInstanceId,e.roundNumber,e.details?.spell,e.details?.target]);}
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
  physical.visibility={scope:'public'};cs.faceDown=false;l.status='revealed';l.revealedRound=s.round.roundNumber;
  const e:SafeEvent={type:COLD_REVEALED,playerId:actor,sourceCardId:sourceId,abilityId:COLD_REVEAL,cardInstanceId:physical.instanceId,roundNumber:s.round.roundNumber,details:{definitionId:physical.definitionId,attributes:JSON.stringify(attributes),spells:JSON.stringify(spells)}};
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
  const e=doEventsOfType(s.abilityRuntime!.events,COLD_REVEALED).find(e=>e.type===COLD_REVEALED&&e.cardInstanceId===id);
  return e?spellOptions(e):undefined;
}
export function commitColdCast(s:GameState,sourceId:string,actor:string,id:string,spell:'magic'|'none'):boolean {
  const r=s.abilityRuntime,c=currentColdReveal(s,sourceId,actor,id),l=r?.cardState[id]?.shishigouColdStorage;
  const options=coldRevealSpells(s,sourceId,actor,id);
  if(!r||!c||!l||!options||!(spell==='magic'&&options.includes('magic')||spell==='none'&&options.length===0))return false;
  l.status='consumed';l.spell=spell;
  const e:SafeEvent={type:COLD_CAST,playerId:actor,sourceCardId:sourceId,abilityId:COLD_REVEAL,cardInstanceId:id,roundNumber:s.round.roundNumber,details:{spell}};
  r.events.push(e);appendProcessedKey(r.processedEvents,castKey(e));return true;
}
function validColdRevealHistory(s:GameState):boolean {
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
  if(!revealed.every(e=>matches(e)&&exact(e,['type','playerId','sourceCardId','abilityId','cardInstanceId','roundNumber','details'])&&exact(e.details,['definitionId','attributes','spells'])&&spellOptions(e)!==undefined&&e.details.definitionId===r.cardState[e.cardInstanceId!]!.shishigouColdStorage!.definitionId&&doHasProcessedEvent(r.processedEvents,revealKey(e))))return false;
  if(!casts.every(e=>matches(e)&&r.cardState[e.cardInstanceId!]!.shishigouColdStorage!.status==='consumed'&&exact(e,['type','playerId','sourceCardId','abilityId','cardInstanceId','roundNumber','details'])&&
    exact(e.details,['spell'])&&(e.details.spell==='magic'||e.details.spell==='none')&&
    revealed.some(a=>a.cardInstanceId===e.cardInstanceId&&(e.details!.spell==='none'?spellOptions(a)?.length===0:spellOptions(a)?.includes(e.details!.spell as ColdSpell)))&&e.details.spell===r.cardState[e.cardInstanceId!]!.shishigouColdStorage!.spell&&doHasProcessedEvent(r.processedEvents,castKey(e))))return false;
  // A receipt must follow actual storage, then exactly one public reveal, then cast.
  const progression=new Map<string,number>();
  for(const e of doEventsOfTypesInOrder(r.events,[COLD_RECEIPT,COLD_REVEALED,COLD_CAST])) {
    if(!e.cardInstanceId)return false;
    const expected=e.type===COLD_RECEIPT?0:e.type===COLD_REVEALED?1:2;
    if((progression.get(e.cardInstanceId)??0)!==expected)return false;
    progression.set(e.cardInstanceId,expected+1);
  }
  // During a live round, the committed magic spell and actual exact terrain
  // write are mutually required. Earlier round history survives expiry.
  const magic=casts.filter(e=>e.roundNumber===s.round.roundNumber&&e.details?.spell==='magic');
  const raw=(s as {modeState?:{terrainMultipliers?:unknown}}).modeState?.terrainMultipliers;
  const allWrites=(Array.isArray(raw)?raw:[]).filter(e=>!!e&&typeof e==='object'&&e.abilityId===COLD_REVEAL);
  if(!allWrites.every(e=>exact(e,['playerId','multiplier','sourceCardId','abilityId','duration','expiresAtRound'])&&e.multiplier===2&&e.duration==='this_round'&&Number.isSafeInteger(e.expiresAtRound)&&casts.some(c=>c.details?.spell==='magic'&&c.playerId===e.playerId&&c.sourceCardId===e.sourceCardId&&Number(c.roundNumber)+1===e.expiresAtRound)))return false;
  const writes=allWrites.filter(e=>e.expiresAtRound===s.round.roundNumber+1);
  const expectedWrites=magic.map(e=>JSON.stringify([e.playerId,e.sourceCardId])).sort();
  if(JSON.stringify(writes.map(e=>JSON.stringify([e.playerId,e.sourceCardId])).sort())!==JSON.stringify(expectedWrites))return false;
  return storedRows.every(([id,cs])=>{
    const l=cs.shishigouColdStorage!;
    if(l.status!=='revealed')return true;
    const d=r.pendingDecision;return !!d&&d.context.abilityId===COLD_REVEAL&&d.controllerId===l.controllerId&&d.context.sourceCardId===l.sourceCardId&&l.revealedRound===s.round.roundNumber&&d.context.selections.coldStorageRevealedId?.[0]===id&&typeof d.target.id==='string'&&[COLD_ATTRIBUTE,COLD_DESTINATION,COLD_POWER_TARGET].includes(d.target.id);
  });
}
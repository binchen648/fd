import type { GameState } from '../schema/game';
import type { AbilityEvent } from './types';
import { appendProcessedKey, doHasProcessedEvent, processedKeysWithPrefix, doEventsOfType, doSomeEventOfType } from '../do-incremental-capture';
import { isActiveCardSource } from '../core/card-source-state';
import { getEnabledLocations } from '../core/map-engine';
import { groupLocation } from './moon-merge';
import { workshopActive } from './taiga-stamps';
import { installStatus, registerStatus, removeStatuses, statusesOf, type ActiveStatus } from './status';

export { ROMULUS_DISARM, ROMULUS_ROME } from './romulus-contract';
import { ROMULUS_S1, ROMULUS_S2, ROMULUS_DISARM, ROMULUS_ROME, ROMULUS_DISARM_ABILITY, ROMULUS_GRANT_ABILITY, isRomulusCapability } from './romulus-contract';

registerStatus({id:ROMULUS_DISARM,reader:'romulus-state.ts#disarmedByRomulus',cleanup:'expire_at_round_end',stacking:'refresh',description:'Disarmed at entry until leaving or source close, at most this round.'});
registerStatus({id:ROMULUS_ROME,reader:'romulus-state.ts#hasRome',cleanup:'manual',stacking:'ignore',description:'Permanent Rome identity granted by a trusted victory.'});

export function liveRomulusSource(s:GameState,id:string,definitionId:string,abilityId:string) {
  const physical=s.cards.find(c=>c.instanceId===id);
  const a=s.abilityRuntime?.pack.cards[definitionId]?.abilities.find(a=>a.id===abilityId);
  return physical && physical.definitionId===definitionId && a && isRomulusCapability(definitionId,a) &&
    physical.ownerPlayerId===physical.controllerPlayerId && id===physical.ownerPlayerId+'-'+definitionId &&
    s.players.some(p=>p.id===physical.controllerPlayerId&&p.status==='active'&&p.servantCardId==='servant.romulus') &&
    isActiveCardSource(s,id) ? physical : undefined;
}
function currentField(s:GameState,playerId:string) {
  const p=s.players.find(p=>p.id===playerId&&p.status==='active');
  if(!p?.locationId) return undefined;
  const field=groupLocation(s,p.locationId);
  return getEnabledLocations(s.map,s.locationConfig).some(l=>l.id===field&&(l.tags.includes('battlefield')||workshopActive(s,l.id)))?field:undefined;
}
const GRANT='romulus:grant:', ENTRY='romulus:entry:', RELEASE='romulus:release:';
const WIN_SOURCE='romulus:win-source:', NATIVE_ENTRY='romulus:native-entry:', RELEASE_CAUSE='romulus:release-cause:';
const winSourceKey=(round:number,source:string,event:string)=>key(WIN_SOURCE,[round,source,event]);
const nativeEntryKey=(round:number,target:string,event:string,index:number,to:string)=>key(NATIVE_ENTRY,[round,target,event,index,to]);
const hasKey=(s:GameState,id:string)=>doHasProcessedEvent(s.abilityRuntime?.processedEvents,id);
function observeKey(s:GameState,id:string):void {
  const ledger=s.abilityRuntime?.processedEvents;
  if(ledger&&!hasKey(s,id))appendProcessedKey(ledger,id);
}
/** Recorded by the canonical dispatch before the status writer, not synthesized on restore. */
export function observeRomulusNativeEntry(s:GameState,event:AbilityEvent):void {
  if(event.type!=='after_controller_enters_location'||event.locationChanged!==true||!event.playerId||!event.locationId||
    !s.cards.some(c=>c.definitionId===ROMULUS_S1&&liveRomulusSource(s,c.instanceId,ROMULUS_S1,ROMULUS_DISARM_ABILITY)))return;
  const move=latestMovement(s,event.playerId);
  if(movementAt(s,s.round.roundNumber,event.playerId,move,event.locationId) &&
    !processedKeysWithPrefix(s.abilityRuntime?.processedEvents,NATIVE_ENTRY).some(id=>{
      try {const x=JSON.parse(id.slice(NATIVE_ENTRY.length));return x[0]===s.round.roundNumber&&x[1]===event.playerId&&x[3]===move;}
      catch{return false;}
    }))
    observeKey(s,nativeEntryKey(s.round.roundNumber,event.playerId,event.id,move,event.locationId));
}
/** Only the trusted victory consumer can witness the live native grant source. */
export function observeRomulusWinSource(s:GameState,sourceId:string,eventId:string):void {
  const src=liveRomulusSource(s,sourceId,ROMULUS_S2,ROMULUS_GRANT_ABILITY);
  if(!src||!hasKey(s,eventId))return;
  const suffix=':win:'+src.controllerPlayerId;
  if(!eventId.endsWith(suffix))return;
  const result=s.abilityRuntime?.trustedBattleResultSnapshots?.[eventId.slice(0,-suffix.length)];
  if(result?.battlePhaseResolutionId==='battle-phase:'+s.round.roundNumber&&result.winners.includes(src.controllerPlayerId))
    observeKey(s,winSourceKey(s.round.roundNumber,sourceId,eventId));
}
type Grant = [number,string,string,string,string];
type Entry = [number,string,string,string,string,number,string];
const key=(prefix:string,tuple:readonly unknown[])=>prefix+JSON.stringify(tuple);
function receiptTuple<T extends Grant|Entry>(s:GameState,id:string,prefix:string,length:number):T|undefined {
  try {
    const tuple=JSON.parse(id.slice(prefix.length));
    if(!id.startsWith(prefix)||!Array.isArray(tuple)||tuple.length!==length||id!==key(prefix,tuple)||
      !Number.isSafeInteger(tuple[0])||tuple[0]<1||tuple[0]>s.round.roundNumber||
      !tuple.slice(1,5).every((v:unknown)=>typeof v==='string'&&v.length>0))return undefined;
    const sourceDef=prefix===GRANT?ROMULUS_S2:ROMULUS_S1;
    const controller=tuple[1].slice(0,-sourceDef.length-1);
    if(tuple[1]!==controller+'-'+sourceDef||controller===tuple[2]||!s.players.some(p=>p.id===controller)||!s.players.some(p=>p.id===tuple[2]))return undefined;
    return tuple as T;
  } catch{return undefined;}
}
function grantProof(s:GameState,x:Grant):boolean {
  const controller=x[1].slice(0,-ROMULUS_S2.length-1),suffix=':win:'+controller;
  if(!x[3].endsWith(suffix)||!hasKey(s,winSourceKey(x[0],x[1],x[3])))return false;
  const id=x[3].slice(0,-suffix.length),result=s.abilityRuntime?.trustedBattleResultSnapshots?.[id];
  return !!result&&result.resultId===id&&result.battlePhaseResolutionId==='battle-phase:'+x[0]&&
    result.battlefieldId===x[4]&&result.winners.includes(controller)&&result.loserIds.includes(x[2])&&
    result.battleParticipantIds.includes(x[2])&&!result.winners.includes(x[2]);
}
function matchingReceipt(s:GameState,row:ActiveStatus,prefix:string):string|undefined {
  return processedKeysWithPrefix(s.abilityRuntime?.processedEvents,prefix).find(id=>{
    const x=receiptTuple(s,id,prefix,prefix===GRANT?5:7);
    return !!x&&x[0]===row.appliedRound&&x[1]===row.sourceCardId&&x[2]===row.targetPlayerId&&x[3]===row.sourceEventId&&
      (prefix===GRANT?grantProof(s,x as Grant):x[4]===row.locationId&&hasKey(s,nativeEntryKey(x[0],x[2],x[3],(x as Entry)[5],(x as Entry)[6])));
  });
}
function receiptEvent(s:GameState,id:string) {
  const release=id.startsWith(RELEASE),raw=release?id.slice(RELEASE.length):id;
  const grant=raw.startsWith(GRANT),tuple=receiptTuple(s,raw,grant?GRANT:ENTRY,grant?5:7);
  if(!tuple||release&&grant)return undefined;
  const sourceId=tuple[1],sourceDef=grant?ROMULUS_S2:ROMULUS_S1;
  return {type:release?'romulus_disarm_released':grant?'romulus_rome_granted':'romulus_disarm_granted',playerId:tuple[2],
    controllerId:sourceId.slice(0,-sourceDef.length-1),sourceCardId:sourceId,abilityId:grant?ROMULUS_GRANT_ABILITY:ROMULUS_DISARM_ABILITY,
    triggerEventId:tuple[3],battlefieldId:tuple[4],details:{receipt:id,round:String(tuple[0])}};
}
function recordReceipt(s:GameState,id:string):boolean {
  const r=s.abilityRuntime,observation=receiptEvent(s,id);
  if(!r||!observation||doHasProcessedEvent(r.processedEvents,id))return false;
  appendProcessedKey(r.processedEvents,id);
  r.events.push(observation);
  return true;
}
function receiptObserved(s:GameState,id:string):boolean {
  const wanted=receiptEvent(s,id);
  if(!wanted||!s.abilityRuntime)return false;
  const matches=doEventsOfType(s.abilityRuntime.events,wanted.type).filter(e=>e.type===wanted.type&&e.details?.receipt===id);
  return matches.length===1&&matches.every(e=>e.playerId===wanted.playerId&&e.controllerId===wanted.controllerId&&e.sourceCardId===wanted.sourceCardId&&
    e.abilityId===wanted.abilityId&&e.triggerEventId===wanted.triggerEventId&&e.battlefieldId===wanted.battlefieldId&&e.details?.round===wanted.details.round);
}
function latestMovement(s:GameState,target:string):number {
  for(let i=s.log.length-1;i>=0;i--)if(s.log[i]?.type==='movement'&&s.log[i]?.payload?.playerId===target)return i;
  return -1;
}
function movementAt(s:GameState,round:number,target:string,index:number,to:string):boolean {
  const log=s.log[index],p=log?.payload;
  return Number.isSafeInteger(index)&&index>=0&&log?.type==='movement'&&p?.roundNumber===round&&p.playerId===target&&
    typeof p.from==='string'&&p.from!==to&&p.to===to;
}
/** Permanent identity requires the actual source execution witness, not just a copied status row. */
export function hasRome(s:GameState,playerId:string):boolean {
  return statusesOf(s).some(row=>row.id===ROMULUS_ROME&&row.targetPlayerId===playerId&&
    row.sourceAbilityId===ROMULUS_GRANT_ABILITY&&row.expiresAtRound===undefined&&!!matchingReceipt(s,row,GRANT));
}
function liveDisarm(s:GameState,row:ActiveStatus):boolean {
  return row.id===ROMULUS_DISARM && !!row.sourceCardId && !!row.targetPlayerId &&
    row.sourceAbilityId===ROMULUS_DISARM_ABILITY &&
    row.appliedRound===s.round.roundNumber && row.expiresAtRound===s.round.roundNumber+1 &&
    liveRomulusSource(s,row.sourceCardId,ROMULUS_S1,ROMULUS_DISARM_ABILITY)?.controllerPlayerId===row.sourceControllerId &&
    currentField(s,row.targetPlayerId)===row.locationId && currentField(s,row.sourceControllerId)===row.locationId &&
    !!row.locationId && !hasRome(s,row.targetPlayerId);
}
export function disarmedByRomulus(s:GameState,playerId:string):boolean {
  return statusesOf(s).some(row=>{
    const receipt=matchingReceipt(s,row,ENTRY);
    return row.targetPlayerId===playerId&&liveDisarm(s,row)&&!!receipt&&!doHasProcessedEvent(s.abilityRuntime?.processedEvents,RELEASE+receipt);
  });
}
export function pruneRomulusDisarm(s:GameState):void {
  const stale=statusesOf(s).filter(row=>row.id===ROMULUS_DISARM&&!liveDisarm(s,row));
  for(const row of stale) {
    const receipt=matchingReceipt(s,row,ENTRY);
    if(receipt&&row.appliedRound===s.round.roundNumber) {
      // The invalidation is observed independently of the status removal receipt.
      // No released row can be restored solely by adding a release receipt.
      const source=s.cards.find(c=>c.instanceId===row.sourceCardId);
      const reason=!source||!liveRomulusSource(s,row.sourceCardId!,ROMULUS_S1,ROMULUS_DISARM_ABILITY)?'source-exit':
        hasRome(s,row.targetPlayerId!)?'rome-granted':'field-exit';
      observeKey(s,key(RELEASE_CAUSE,[receipt,reason]));
      recordReceipt(s,RELEASE+receipt);
    }
  }
  if(stale.length)removeStatuses(s,row=>row.id===ROMULUS_DISARM&&!liveDisarm(s,row));
}
/** Actual movement log and trusted entry event must both exist; a generic processed event cannot mint a status. */
export function establishRomulusDisarm(s:GameState,sourceId:string,playerId:string,eventId:string,to:string):boolean {
  const src=liveRomulusSource(s,sourceId,ROMULUS_S1,ROMULUS_DISARM_ABILITY);
  const field=src&&currentField(s,src.controllerPlayerId);
  if(!src||!field||src.controllerPlayerId===playerId||hasRome(s,playerId)||disarmedByRomulus(s,playerId)||!eventId||
    !doHasProcessedEvent(s.abilityRuntime?.processedEvents,eventId)||currentField(s,playerId)!==field||
    s.players.find(p=>p.id===playerId)?.locationId!==to)return false;
  const move=latestMovement(s,playerId);
  if(!movementAt(s,s.round.roundNumber,playerId,move,to)||
    !hasKey(s,nativeEntryKey(s.round.roundNumber,playerId,eventId,move,to)))return false;
  const used=processedKeysWithPrefix(s.abilityRuntime?.processedEvents,ENTRY).some(id=>{
    const x=receiptTuple<Entry>(s,id,ENTRY,7);return x?.[0]===s.round.roundNumber&&x[1]===sourceId&&x[2]===playerId&&x[5]===move;
  });
  if(used||!recordReceipt(s,key(ENTRY,[s.round.roundNumber,sourceId,playerId,eventId,field,move,to])))return false;
  installStatus(s,{id:ROMULUS_DISARM,controllerId:src.controllerPlayerId,targetPlayerId:playerId,sourceCardId:sourceId,
    sourceAbilityId:ROMULUS_DISARM_ABILITY,sourceEventId:eventId,locationId:field,duration:'this_round'});
  return true;
}
/** Genuine execution with an active native S2 installs a durable grant bound to the authoritative result. */
export function establishRome(s:GameState,sourceId:string,loserId:string,eventId:string):boolean {
  const src=liveRomulusSource(s,sourceId,ROMULUS_S2,ROMULUS_GRANT_ABILITY);
  if(!src||hasRome(s,loserId)||s.round.activePhase!=='battle'||!doHasProcessedEvent(s.abilityRuntime?.processedEvents,eventId)||
    !hasKey(s,winSourceKey(s.round.roundNumber,sourceId,eventId))) return false;
  const suffix=':win:'+src.controllerPlayerId;
  if(!eventId.endsWith(suffix))return false;
  const resultId=eventId.slice(0,-suffix.length);
  const proof=s.abilityRuntime?.trustedBattleResultSnapshots?.[resultId];
  if(!proof||proof.resultId!==resultId||proof.battlePhaseResolutionId!=='battle-phase:'+s.round.roundNumber||
    !proof.winners.includes(src.controllerPlayerId)||!proof.loserIds.includes(loserId)||
    !proof.battleParticipantIds.includes(loserId)||proof.winners.includes(loserId)||
    !recordReceipt(s,key(GRANT,[s.round.roundNumber,sourceId,loserId,eventId,proof.battlefieldId])))return false;
  installStatus(s,{id:ROMULUS_ROME,controllerId:src.controllerPlayerId,targetPlayerId:loserId,sourceCardId:sourceId,
    sourceAbilityId:ROMULUS_GRANT_ABILITY,sourceEventId:eventId,duration:'manual'});
  pruneRomulusDisarm(s);
  return true;
}

export function allOpponentsAreRome(s:GameState,controllerId:string,participants:readonly string[]):boolean {
  if(!participants.includes(controllerId))return false;
  const others=[...new Set(participants)].filter(id=>id!==controllerId);
  return others.length>0&&others.every(id=>hasRome(s,id));
}

/** Read-only restore boundary for these two exact new targeted statuses. Existing targeted statuses keep their existing validation. */
export function validRomulusStatusRow(s:GameState,value:unknown):boolean {
  if (!value || typeof value!=='object'||Array.isArray(value))return false;
  const row=value as ActiveStatus;
  if (row.id!==ROMULUS_DISARM&&row.id!==ROMULUS_ROME)return false;
  const keys=['id','sourceControllerId','targetPlayerId','sourceCardId','sourceAbilityId','sourceEventId','appliedRound','startsAtRound','stacks'];
  if(row.id===ROMULUS_DISARM)keys.push('expiresAtRound','locationId');
  if(Object.keys(row).length!==keys.length||Object.keys(row).some(k=>!keys.includes(k))||
    typeof row.sourceControllerId!=='string'||typeof row.targetPlayerId!=='string'||row.sourceControllerId===row.targetPlayerId||
    !s.players.some(p=>p.id===row.sourceControllerId)||!s.players.some(p=>p.id===row.targetPlayerId)||
    !Number.isSafeInteger(row.appliedRound)||row.appliedRound<1||row.appliedRound>s.round.roundNumber||
    row.startsAtRound!==row.appliedRound||row.stacks!==1||typeof row.sourceEventId!=='string'||!row.sourceEventId)return false;
  if(row.id===ROMULUS_DISARM) {
    const receipt=matchingReceipt(s,row,ENTRY);
    return liveDisarm(s,row)&&!!receipt&&!doHasProcessedEvent(s.abilityRuntime?.processedEvents,RELEASE+receipt);
  }
  return !!matchingReceipt(s,row,GRANT)&&row.sourceAbilityId===ROMULUS_GRANT_ABILITY && row.sourceCardId===row.sourceControllerId+'-'+ROMULUS_S2 &&
    s.abilityRuntime?.pack.cards[ROMULUS_S2]?.abilities.some(a=>a.id===ROMULUS_GRANT_ABILITY&&isRomulusCapability(ROMULUS_S2,a))===true;
}

/** Every durable witness must be well-formed; every live/permanent witness has exactly one row and vice versa. */
export function validRomulusLedger(s:GameState):boolean {
  const ledger=s.abilityRuntime?.processedEvents;
  const rows=statusesOf(s).filter(r=>r.id===ROMULUS_ROME||r.id===ROMULUS_DISARM);
  if(rows.some(row=>!validRomulusStatusRow(s,row)))return false;
  const grants=processedKeysWithPrefix(ledger,GRANT),entries=processedKeysWithPrefix(ledger,ENTRY),releases=processedKeysWithPrefix(ledger,RELEASE);
  const targets=new Set<string>();
  for(const id of grants){const x=receiptTuple<Grant>(s,id,GRANT,5);if(!x||!x[3].startsWith('battle-phase:'+x[0]+':battle:'+x[4]+':')||!grantProof(s,x)||targets.has(x[2])||rows.filter(row=>row.id===ROMULUS_ROME&&matchingReceipt(s,row,GRANT)===id).length!==1)return false;targets.add(x[2]);}
  const moves=new Set<string>();
  for(const id of entries){const x=receiptTuple<Entry>(s,id,ENTRY,7);if(!x||typeof x[6]!=='string'||!movementAt(s,x[0],x[2],x[5],x[6])||!doHasProcessedEvent(ledger,x[3])||!hasKey(s,nativeEntryKey(x[0],x[2],x[3],x[5],x[6])))return false;
    const move=JSON.stringify([x[0],x[1],x[2],x[5]]);if(moves.has(move))return false;moves.add(move);
    const count=rows.filter(row=>row.id===ROMULUS_DISARM&&matchingReceipt(s,row,ENTRY)===id).length;
    if(count!==(x[0]===s.round.roundNumber&&!doHasProcessedEvent(ledger,RELEASE+id)?1:0))return false;
  }
  if(new Set(releases).size!==releases.length||releases.some(id=>!entries.includes(id.slice(RELEASE.length))||
    ['source-exit','rome-granted','field-exit'].filter(reason=>hasKey(s,key(RELEASE_CAUSE,[id.slice(RELEASE.length),reason]))).length!==1))return false;
  const causes=processedKeysWithPrefix(ledger,RELEASE_CAUSE);
  if(causes.length!==releases.length)return false;
  const ids=[...grants,...entries,...releases];
  if(ids.some(id=>!receiptObserved(s,id)))return false;
  for(const type of ['romulus_rome_granted','romulus_disarm_granted','romulus_disarm_released'])if(
    s.abilityRuntime&&doSomeEventOfType(s.abilityRuntime.events,type,e=>e.type===type&&(!e.details?.receipt||!ids.includes(e.details.receipt)||receiptEvent(s,e.details.receipt)?.type!==type)))return false;
  return true;
}

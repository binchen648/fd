import { isActiveCardSource } from '../core/card-source-state';
import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';
import type { AuthoringCard, SafeEvent } from './types';
import { appendProcessedKey, doEventsOfType, doSomeEventOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { committedFaceUpAttackPlayIndex } from './attack-entry-facts';
import { exactVerifiedNurseryRestartReceipt } from './nursery-restart-source';
import { ALTERA_ORBITAL, ALTERA_PLACEMENT, ALTERA_SWORD, ALTERA_TEAR, isAlteraTearCard } from './altera-tear';

/** A special battlefield entry never widens the card's ordinary play permission. */
export function isSupportedAbilityOnlyBattleAttackDefinition(definition:AuthoringCard|undefined):boolean {
  return isAlteraTearCard(definition);
}

/** A relocation is a later physical placement effect, not a new play or first placement. */
export const ALTERA_TEAR_RELOCATED='altera_tear_relocated';
const RELOCATION_PROOF='altera-tear-relocation-proof:';
type TearAnchor={placedRound:number;locationId:string;lastRound:number};
const exactKeys=(value:object,keys:string[])=>Object.keys(value).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(value,k));
function canonicalInt(value:unknown,min:number):number|undefined {
  if(typeof value!=='string'||!/^\d+$/.test(value))return;
  const n=Number(value);return Number.isSafeInteger(n)&&n>=min&&String(n)===value?n:undefined;
}
const mapLocation=(s:GameState,id:string|undefined)=>!!id&&s.map.locations.some(l=>l.id===id);
const proofKey=(e:SafeEvent)=>RELOCATION_PROOF+JSON.stringify([e.playerId,e.sourceCardId,e.cardInstanceId,e.roundNumber,e.details?.placedRound,e.details?.fromLocationId,e.details?.locationId,e.details?.attackPlayIndex,e.details?.playSequence]);

function historicalNativeSword(s:GameState,card:CardInstance,sourceId:string|undefined):CardInstance|undefined {
  return s.cards.find(c=>c.instanceId===sourceId&&c.instanceId===card.ownerPlayerId+'-'+ALTERA_SWORD&&c.definitionId===ALTERA_SWORD&&
    c.ownerPlayerId===card.ownerPlayerId&&c.generatedBy===undefined);
}
function relocationMatchesAnchor(s:GameState,card:CardInstance,e:SafeEvent,anchor:TearAnchor):boolean {
  const r=s.abilityRuntime;if(!r||!e.details)return false;
  const d=e.details,round=e.roundNumber,playIndex=canonicalInt(d.attackPlayIndex,0),sequence=canonicalInt(d.playSequence,1);
  if(!exactKeys(e,['type','playerId','sourceCardId','abilityId','cardInstanceId','fromZone','toZone','roundNumber','details'])||
    !exactKeys(d,['placedRound','fromLocationId','locationId','attackPlayIndex','playSequence'])||
    e.type!==ALTERA_TEAR_RELOCATED||e.playerId!==card.ownerPlayerId||e.cardInstanceId!==card.instanceId||
    e.abilityId!==ALTERA_PLACEMENT||e.fromZone!=='field'||e.toZone!=='field'||
    card.instanceId!==card.ownerPlayerId+'-'+ALTERA_TEAR||card.generatedBy!==undefined||!historicalNativeSword(s,card,e.sourceCardId)||
    !Number.isSafeInteger(round)||round!<anchor.lastRound||round!>s.round.roundNumber||
    d.placedRound!==String(anchor.placedRound)||d.fromLocationId!==anchor.locationId||!mapLocation(s,d.locationId)||d.locationId===anchor.locationId||
    playIndex===undefined||sequence===undefined||sequence>r.sequence||!doHasProcessedEvent(r.processedEvents,proofKey(e)))return false;
  // The ordinary attack-play ledger is round-limited; a committed migration proof
  // remains authoritative after that ledger expires or after a verified restart.
  if(round===s.round.roundNumber&&!r.events.some((row,i)=>i>r.events.indexOf(e)&&row.roundNumber===round&&exactVerifiedNurseryRestartReceipt(s,row))){
    if(committedFaceUpAttackPlayIndex(s,{instanceId:e.sourceCardId!,definitionId:ALTERA_SWORD},card.ownerPlayerId,playIndex)!==playIndex)return false;
    // Match the actual current physical use when it is still the latest play.
    // A subsequent real play can replace the ordinal, while closing/removing the
    // old attack normally preserves it. Never equate a replay to an earlier use.
    const source=historicalNativeSword(s,card,e.sourceCardId)!,current=r.cardState[source.instanceId];
    const laterPlay=(r.attackPlayFacts??[]).slice(playIndex+1).some(f=>f.instanceId===source.instanceId&&
      f.definitionId===ALTERA_SWORD&&f.playerId===card.ownerPlayerId&&f.round===round);
    if(current?.playedRound===round&&Number.isSafeInteger(current.playedAtSequence)){
      if(laterPlay?sequence>=current.playedAtSequence!:sequence!==current.playedAtSequence)return false;
    } else if(source.zone==='attack_area')return false;
  }
  return true;
}

/** Reconstruct the physical anchor only from its last real placement and exact intervening moves. */
export function readAlteraPlacementAnchor(s:GameState,card:CardInstance,before=s.abilityRuntime?.events.length??0):TearAnchor|undefined {
  const r=s.abilityRuntime;
  if(!r||!isSupportedAbilityOnlyBattleAttackDefinition(r.pack.cards[card.definitionId]))return;
  let start=-1;
  for(let i=before-1;i>=0;i--){const e=r.events[i]!;if(e.type==='card_placed'&&e.cardInstanceId===card.instanceId){start=i;break;}}
  if(start<0)return;
  const placed=r.events[start]!,round=canonicalInt(placed.details?.round,1),locationId=placed.details?.locationId;
  if(round===undefined||round>s.round.roundNumber||!mapLocation(s,locationId)||placed.playerId!==card.ownerPlayerId||
    placed.abilityId!==ALTERA_PLACEMENT||placed.toZone!=='field'||!s.cards.some(source=>source.instanceId===placed.sourceCardId&&
      source.definitionId===ALTERA_SWORD&&source.ownerPlayerId===card.ownerPlayerId))return;
  const anchor:TearAnchor={placedRound:round,locationId:locationId!,lastRound:round};
  for(let i=start+1;i<before;i++){
    const e=r.events[i]!;if(e.cardInstanceId!==card.instanceId)continue;
    if(e.type==='altera_orbital_strike_entered'||e.fromZone==='field'&&e.toZone!==undefined&&e.toZone!=='field')return; // the anchor was consumed or left the field
    if(e.type!==ALTERA_TEAR_RELOCATED)continue;
    if(!relocationMatchesAnchor(s,card,e,anchor))return;
    anchor.locationId=e.details!.locationId!;anchor.lastRound=e.roundNumber!;
  }
  return anchor;
}

/** Live migration eligibility is used by both the offer and the committed effect. */
export function planAlteraTearRelocation(s:GameState,target:CardInstance,source:CardInstance,locationId:string):SafeEvent|undefined {
  const r=s.abilityRuntime,face=r?.cardState[target.instanceId],sourceState=r?.cardState[source.instanceId];
  if(!r||r.preventEffects||s.round.activePhase!=='battle'||target.zone!=='field'||target.visibility.scope!=='public'||
    target.controllerPlayerId!==target.ownerPlayerId||target.instanceId!==target.ownerPlayerId+'-'+ALTERA_TEAR||target.generatedBy!==undefined||
    !isActiveCardSource(s,target.instanceId)||!sourceState||source.zone!=='attack_area'||source.visibility.scope!=='public'||
    source.controllerPlayerId!==target.ownerPlayerId||sourceState.playedRound!==s.round.roundNumber||!isActiveCardSource(s,source.instanceId)||
    !historicalNativeSword(s,target,source.instanceId)||!mapLocation(s,locationId)||
    !s.players.some(p=>p.id===target.ownerPlayerId&&p.status==='active'&&p.locationId===locationId))return;
  const anchor=readAlteraPlacementAnchor(s,target),playIndex=committedFaceUpAttackPlayIndex(s,source,target.ownerPlayerId),sequence=sourceState.playedAtSequence;
  if(!anchor||face?.playedRound!==anchor.placedRound||face.boardLocationId!==anchor.locationId||locationId===anchor.locationId||
    playIndex===undefined||!Number.isSafeInteger(sequence)||sequence!<1||sequence!>r.sequence||
    doSomeEventOfType(r.events,ALTERA_TEAR_RELOCATED,e=>e.type===ALTERA_TEAR_RELOCATED&&e.sourceCardId===source.instanceId&&e.details?.playSequence===String(sequence)))return;
  return {type:ALTERA_TEAR_RELOCATED,playerId:target.ownerPlayerId,sourceCardId:source.instanceId,abilityId:ALTERA_PLACEMENT,
    cardInstanceId:target.instanceId,fromZone:'field',toZone:'field',roundNumber:s.round.roundNumber,
    details:{placedRound:String(anchor.placedRound),fromLocationId:anchor.locationId,locationId,attackPlayIndex:String(playIndex),playSequence:String(sequence)}};
}
export function commitAlteraTearRelocation(s:GameState,target:CardInstance,source:CardInstance,locationId:string):boolean {
  const proof=planAlteraTearRelocation(s,target,source,locationId),r=s.abilityRuntime;
  if(!proof||!r)return false;
  r.cardState[target.instanceId]!.boardLocationId=locationId;
  r.events.push(proof);appendProcessedKey(r.processedEvents,proofKey(proof));
  return true;
}

/** Inventory validation includes retired/closed cards; no orphan or duplicate move proof survives restore. */
export function validAlteraRelocationHistory(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const rows=doEventsOfType(r.events,ALTERA_TEAR_RELOCATED).filter(e=>e.type===ALTERA_TEAR_RELOCATED),registered=processedKeysWithPrefix(r.processedEvents,RELOCATION_PROOF);
  const keys=rows.map(proofKey),uses=rows.map(e=>JSON.stringify([e.sourceCardId,e.details?.playSequence]));
  if(keys.length!==registered.length||new Set(keys).size!==keys.length||new Set(uses).size!==uses.length||!keys.every(k=>registered.includes(k)))return false;
  return rows.every(e=>{
    const target=s.cards.find(c=>c.instanceId===e.cardInstanceId);
    const anchor=target&&readAlteraPlacementAnchor(s,target,r.events.indexOf(e));
    return !!target&&!!anchor&&relocationMatchesAnchor(s,target,e,anchor);
  });
}
/** Historical entry is bound to the actual prior physical placement, even after closing. */
export function hasHistoricalAlteraOrbitalEntry(state:GameState, card:CardInstance, locationId:string, round:number, expectedPlacedRound?:number):boolean {
  const r=state.abilityRuntime;
  if (!r || !isSupportedAbilityOnlyBattleAttackDefinition(r.pack.cards[card.definitionId]) ||
      !Number.isSafeInteger(round) || round<2 || round>state.round.roundNumber ||
      !state.map.locations.some(l=>l.id===locationId && l.tags.includes('battlefield'))) return false;
  let index=-1;
  for (let i=0;i<r.events.length;i++) {
    const candidate=r.events[i]!;
    if (candidate.type!=='altera_orbital_strike_entered' || candidate.cardInstanceId!==card.instanceId ||
        candidate.details?.round!==String(round)) continue;
    if (index!==-1) return false;
    index=i;
  }
  if (index===-1) return false;
  const e=r.events[index]!;
  if (e.sourceCardId!==card.instanceId || e.abilityId!==ALTERA_ORBITAL || e.playerId!==card.ownerPlayerId ||
      e.fromZone!=='field' || e.toZone!=='attack_area' || e.details?.locationId!==locationId) return false;
  const anchor=readAlteraPlacementAnchor(state,card,index);
  return !!anchor&&anchor.placedRound<round&&anchor.lastRound<=round&&anchor.locationId===locationId&&
    (expectedPlacedRound===undefined||anchor.placedRound===expectedPlacedRound);
}

export function hasCurrentAlteraOrbitalEntry(state:GameState, card:CardInstance, locationId:string):boolean {
  return hasHistoricalAlteraOrbitalEntry(state,card,locationId,state.round.roundNumber);
}

/** Native special entries need physical activation and a real current-battle receipt.
 * Ordinary classifications are supplied by the caller to preserve legacy and
 * effective-definition policy; neither branch makes an ability-only card playable.
 */
export function qualifiesAsBattleAttack(state:GameState, card:CardInstance, locationId:string, ordinaryAttack:boolean):boolean {
  if (ordinaryAttack) return true;
  const r=state.abilityRuntime;
  const face=r?.cardState[card.instanceId];
  return !!r && card.zone==='attack_area' && card.visibility.scope==='public' && isActiveCardSource(state,card.instanceId) &&
    face?.boardLocationId===locationId && card.ownerPlayerId===card.controllerPlayerId &&
    state.players.some(p=>p.status==='active' && p.id===card.controllerPlayerId && p.locationId===locationId) &&
    hasCurrentAlteraOrbitalEntry(state,card,locationId);
}

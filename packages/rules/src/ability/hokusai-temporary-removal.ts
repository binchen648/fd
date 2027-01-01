import type { GameState } from '../schema/game';
import type { SafeEvent } from './types';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent } from '../do-incremental-capture';
import { physicalCardFaceStateMatches } from '../core/card-source-state';
import { nativeRoundAttempt } from './round-attempt-event';
import { isHistoricalServantSource } from './servant-source-provenance';

const HOKUSAI='servant.hokusai';
const SLOTS=[1,2,3].map(n=>`${HOKUSAI}.skill.sc-hokusai-${n}`);
const SWAP=SLOTS[0]+'.swap-in-foreigner';
const FOREIGNER=HOKUSAI+'.skill.sc-hokusai-4';
const EVENT='card_temporarily_removed_and_replaced';
const PREFIX='hokusai:temporary-removal:';

function proofKey(event:SafeEvent,index:number):string {
  const d=event.details;
  return PREFIX+JSON.stringify([index,event.roundNumber,d?.attempt,event.playerId,event.sourceCardId,event.abilityId,
    event.cardInstanceId,d?.removedCardId,d?.removedDefinitionId,d?.removedOwnerPlayerId,d?.removedControllerPlayerId,d?.returnZone]);
}

/** Only the real native temporary-replacement writer supplies this occurrence. */
export function recordHokusaiTemporaryRemoval(s:GameState,event:SafeEvent):void {
  const r=s.abilityRuntime!;
  const index=r.events.length;
  const committed:SafeEvent={...event,roundNumber:s.round.roundNumber,
    details:{...event.details,attempt:String(nativeRoundAttempt(s,s.round.roundNumber,index))}};
  r.events.push(committed);
  if(committed.type===EVENT&&committed.abilityId===SWAP)appendProcessedKey(r.processedEvents,proofKey(committed,index));
}

/** Temporary exile remains a physical attachment relation, not permanent removal.
 * The receipt may be from an earlier attempt of the same round: its scheduled
 * round-end return is not a newly granted ability after a restart. */
export function hasCommittedHokusaiTemporaryRemoval(s:GameState,targetId:string,afterIndex:number):boolean {
  const r=s.abilityRuntime,target=s.cards.find(c=>c.instanceId===targetId),flags=r?.cardState[targetId];
  const marker=flags?.temporaryRemovedUntilRoundEnd;
  if(!r||!target||target.zone!=='removed_from_game'||target.controllerPlayerId!==target.ownerPlayerId||
      flags?.active!==false||!physicalCardFaceStateMatches(s,targetId,false)||
      !marker||Object.keys(marker).length!==2||marker.round!==s.round.roundNumber||marker.returnZone!=='skill'||!Number.isSafeInteger(afterIndex)||afterIndex<0)return false;
  const rows=doEventsOfType(r.events,EVENT).filter(e=>e.type===EVENT&&e.roundNumber===marker.round&&e.details?.removedCardId===targetId);
  if(rows.length!==1)return false;
  const e=rows[0]!,d=e.details!,index=r.events.indexOf(e);
  if(index<=afterIndex||!e.playerId||!e.sourceCardId||e.abilityId!==SWAP||e.movedCount!==1||!e.cardInstanceId||
      d.attempt!==String(nativeRoundAttempt(s,marker.round,index))||d.removedDefinitionId!==target.definitionId||
      d.removedOwnerPlayerId!==target.ownerPlayerId||!s.players.some(p=>p.id===d.removedControllerPlayerId)||
      d.returnZone!==marker.returnZone||e.cardInstanceId===targetId||!doHasProcessedEvent(r.processedEvents,proofKey(e,index)))return false;
  if(!isHistoricalServantSource(s,e.sourceCardId,SLOTS[0]!,e.playerId,marker.round,index,HOKUSAI,SLOTS)||
      !r.pack.cards[SLOTS[0]!]?.abilities.some(a=>a.id===SWAP&&a.effects.some(effect=>effect.type==='temporarily_remove_attack_and_place_hand_card')))return false;
  return s.cards.some(c=>c.instanceId===e.cardInstanceId&&c.definitionId===FOREIGNER);
}

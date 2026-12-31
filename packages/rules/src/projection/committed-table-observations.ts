import type { SafeEvent } from '../ability/types';
import type { GameState } from '../schema/game';
import { currentIndiaCycle } from '../ability/peperoncino-era-cycle';
import { COLD_PUBLIC, isCommittedColdStoragePublicEvent } from '../ability/shishigou-cold-storage';

export type CommittedTableObservation =
  | { kind:'true_name_revealed' | 'true_name_hidden'; actor:string }
  | { kind:'ruler_seal_spent'; actor:string; players:[string] }
  | { kind:'waver_investigation_topdeck'; actor:string; players:[string]; count:1 }
  | { kind:'cards_exchanged'; actor:string; players:[string,string]; count:1 }
  | { kind:'cold_storage_card_removed'; actor:string; count:1 }
  | { kind:'india_rock_event_removed'; actor:string; locationId:'miyama_town'|'shinto'|'moon_holy_grail'; count:1 }
  | { kind:'random_hand_discard'; actor:string; target:string; cardName:string; sourceName?:string }
  | { kind:'reaction_counter_changed'; actor:string; deltas:[{player:string;resource:'reaction';amount:number}] };

// Read only committed consequences. Never copy a selection, source instance,
// binding identifier, or triggering player from these internal receipts.
export function committedTableObservation(state:GameState,event:SafeEvent):CommittedTableObservation|undefined {
  const player=event.playerId;
  if (!player || !state.players.some(p=>p.id===player) ||
      (event.visibility!==undefined && event.visibility!=='public')) return;
  if (event.type==='servant_package_revealed' && state.abilityRuntime?.revealedServants.includes(player)) {
    return {kind:'true_name_revealed',actor:player};
  }
  if (event.type==='servant_true_name_hidden' && event.details?.transition==='revealed_to_hidden') {
    return {kind:'true_name_hidden',actor:player};
  }
  if (event.type==='waver_investigation_topdeck' && event.visibility==='public' && event.movedCount===1) {
    const targets=event.qualifyingPlayerIds;
    if(targets?.length===1 && state.players.some(p=>p.id===targets[0]))
      return {kind:'waver_investigation_topdeck',actor:player,players:[targets[0]!],count:1};
  }
  if (event.type===COLD_PUBLIC && isCommittedColdStoragePublicEvent(state,event)) {
    return {kind:'cold_storage_card_removed',actor:player,count:1};
  }
  if (event.type==='india_rock_event_removed') {
    const location=event.battlefieldId, round=state.round.roundNumber, cycle=currentIndiaCycle(state);
    if ((location!=='miyama_town'&&location!=='shinto'&&location!=='moon_holy_grail') ||
        event.details?.round!==String(round) || cycle?.controllerId!==player || cycle.rockReserve?.round!==round ||
        !cycle.cards.some(c=>c.kind==='rock'&&c.zone==='removed'&&c.round===round&&c.locationId===location) ||
        !state.players.some(p=>p.id===player&&p.masterCardId==='master.peperoncino') ||
        !state.cards.some(c=>c.instanceId===event.sourceCardId&&c.definitionId==='master.peperoncino.skill.s1'&&
          c.ownerPlayerId===player&&c.controllerPlayerId===player)) return;
    // The removed event may have been face-down. Only the already public place,
    // controller and count survive this committed observation.
    return {kind:'india_rock_event_removed',actor:player,locationId:location,count:1};
  }
  if (event.type==='chiron_cards_exchanged' && event.movedCount===1) {
    const participants=event.qualifyingPlayerIds;
    if (participants?.length===2 && participants[0]===player && participants[1]!==player &&
        state.players.some(p=>p.id===participants[1]))
      return {kind:'cards_exchanged', actor:player, players:[player,participants[1]!], count:1};
  }
  if (event.type==='ruler_seal_spent' && event.details?.settlement==='committed_binding') {
    const issuer=event.controllerId;
    if (issuer && issuer!==player && state.players.some(p=>p.id===issuer))
      return {kind:'ruler_seal_spent',actor:issuer,players:[player]};
  }
  if (event.type==='random_hand_discard' && event.visibility==='public' && event.movedCount===1 &&
      typeof event.details?.cardName==='string' && event.details.cardName) {
    const actor=event.controllerId && state.players.some(p=>p.id===event.controllerId) ? event.controllerId : player;
    const sourceName=typeof event.details.sourceName==='string' && event.details.sourceName ? event.details.sourceName : undefined;
    return {kind:'random_hand_discard',actor,target:player,cardName:event.details.cardName,...(sourceName?{sourceName}:{})};
  }
  if ((event.type==='reaction_counter_gained' || event.type==='reaction_counter_halved_after_battle') &&
      event.details?.counterKey==='xiangyu.reaction') {
    const {before,after,delta}=event;
    if (typeof before!=='number'||typeof after!=='number'||typeof delta!=='number'||
        !Number.isSafeInteger(before)||!Number.isSafeInteger(after)||!Number.isSafeInteger(delta)||
        before<0||after<0||after-before!==delta) return;
    if (event.type==='reaction_counter_gained' ? delta<=0 : delta>=0||after!==Math.floor(before/2)) return;
    return {kind:'reaction_counter_changed',actor:player,deltas:[{player,resource:'reaction',amount:delta}]};
  }
}

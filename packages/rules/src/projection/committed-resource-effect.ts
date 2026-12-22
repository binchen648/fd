import type { GameState } from '../schema/game';
import type { SafeEvent } from '../ability/types';

/** Signed, non-zero terrain delta for one resolved, publicly played Supporting Fire. */
export function committedTerrainEffect(event:SafeEvent) {
  const {before,after,delta}=event;
  if(event.type!=='support_shot_terrain_committed'||event.abilityId!=='support-shot.suppress'||!event.sourceCardId||
     !event.playerId||event.controllerId!==event.playerId||typeof before!=='number'||typeof after!=='number'||
     !Number.isSafeInteger(before)||!Number.isSafeInteger(after)||delta!==after-before||!Number.isSafeInteger(delta)||delta===0)return;
  return {player:event.playerId,amount:delta,resource:'terrain' as const};
}

// A balance audit can be an effect, a cost, or a request. The event itself
// must prove a nonzero signed movement. Source attribution and visibility belong
// to the caller; this never associates the event with a command by proximity.
const legacyKind:Readonly<Record<string,SafeEvent['resource']>>={
  mana_adjusted:'mana',vp_adjusted:'victory_points',victory_points_adjusted:'victory_points',
  command_seals_adjusted:'command_seals',chaos_scramble_win_reward:'victory_points',
};
const costEvents=new Set([
  'ability_cost_paid','command_seals_card_cost_paid','amakusa_voluntary_entry_seal_paid',
  'akiha_mana_contributed','amakusa_mana_contributed','carmilla_bloodbath_paid',
]);
export function committedResourceEffect(event:SafeEvent) {
  // The terminal audit repeats the applied balance delta; the resource ledger already emitted it.
  if (event.type==='battle_end_mobile_players_reward_settled') return;
  const implicit=Object.prototype.hasOwnProperty.call(legacyKind,event.type) ? legacyKind[event.type] : undefined;
  const resource=event.resource??implicit;
  if (!event.playerId || !resource || (implicit && event.resource && implicit!==event.resource) ||
      costEvents.has(event.type) || event.details?.reason==='cost' || event.details?.kind==='cost' ||
      event.details?.vpSemantic==='cost') return;
  const {before,after,delta}=event;
  if (typeof before!=='number' || typeof after!=='number' || typeof delta!=='number' ||
      !Number.isSafeInteger(before) || !Number.isSafeInteger(after) || !Number.isSafeInteger(delta) ||
      delta===0 || after-before!==delta) return;
  // Generic anonymous debits are also emitted when charging a command.
  if (delta<0 && (event.type==='mana_adjusted'||event.type==='command_seals_adjusted') && !event.sourceCardId) return;
  let amount=delta;
  if (resource==='victory_points'&&delta>0&&event.details?.vpSemantic==='ability'&&event.details.vpVisibleDelta!==undefined) {
    amount=Number(event.details.vpVisibleDelta);
    if (!Number.isSafeInteger(amount)||amount<1||amount>delta) return;
  }
  return {player:event.playerId,resource,amount};
}

export function committedRoundPowerEffect(event:SafeEvent) {
 // Caren's private power adjustment uses the signed ledger, which can go below zero.
 const privateAdjustment=event.type==='bound_opponent_round_rule_applied'&&event.abilityId==='caren.s3.bind-opponent'&&
   typeof event.before==='number'&&typeof event.after==='number'&&event.delta===event.after-event.before
     ? {before:event.before,after:event.after} : undefined;
 const proof=event.roundPower??privateAdjustment;
 if (!proof || !event.playerId || !Number.isSafeInteger(proof.before) || !Number.isSafeInteger(proof.after)) return;
 const amount=proof.after-proof.before;
 if (!Number.isSafeInteger(amount) || amount===0) return;
 return {player:event.playerId,amount,resource:'power' as const};
}

export function committedEffectDefeat(state:GameState,event:SafeEvent) {
 if (!event.playerId || !event.controllerId || !event.sourceCardId || !event.abilityId || !event.battlefieldId) return;
 if (event.type==='presence_concealment_defeat_committed') {
   const {playerId,battlefieldId,roundNumber}=event;
   if (roundNumber!==state.round.roundNumber || event.resultId!==`battle-result:${roundNumber}:${battlefieldId}` ||
       !state.battleResults.some(b=>b.battlefieldId===battlefieldId && b.presenceConcealmentDefeatedPlayerIds?.includes(playerId))) return;
   return {player:playerId,location:battlefieldId};
 }
 if (event.type!=='player_defeated_by_mana_overflow' && event.type!=='effect_defeat_applied') return;
 const fact=state.abilityRuntime?.effectDefeats?.find(row=>row.round===state.round.roundNumber &&
   row.battlefieldId===event.battlefieldId && row.controllerId===event.controllerId && row.sourceCardId===event.sourceCardId &&
   row.abilityId===event.abilityId && row.targetPlayerIds.includes(event.playerId!));
 if (!fact) return;
 return {player:event.playerId,location:fact.battlefieldId};
}

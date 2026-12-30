import { isActiveCardSource } from '../core/card-source-state';
import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';
import type { AuthoringCard } from './types';
import { ALTERA_ORBITAL, isAlteraTearCard } from './altera-tear';

/** A special battlefield entry never widens the card's ordinary play permission. */
export function isSupportedAbilityOnlyBattleAttackDefinition(definition:AuthoringCard|undefined):boolean {
  return isAlteraTearCard(definition);
}

/** Historical entry can still be verified after the attack is closed. */
export function hasCurrentAlteraOrbitalEntry(state:GameState, card:CardInstance, locationId:string):boolean {
  const r=state.abilityRuntime;
  return !!r && isSupportedAbilityOnlyBattleAttackDefinition(r.pack.cards[card.definitionId]) &&
    r.events.some(e=>e.type==='altera_orbital_strike_entered' && e.cardInstanceId===card.instanceId &&
      e.sourceCardId===card.instanceId && e.abilityId===ALTERA_ORBITAL && e.playerId===card.ownerPlayerId &&
      e.details?.round===String(state.round.roundNumber) && e.details?.locationId===locationId);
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

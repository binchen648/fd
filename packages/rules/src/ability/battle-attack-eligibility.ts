import { isActiveCardSource } from '../core/card-source-state';
import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';
import type { AuthoringCard } from './types';
import { ALTERA_ORBITAL, ALTERA_PLACEMENT, ALTERA_SWORD, isAlteraTearCard } from './altera-tear';

/** A special battlefield entry never widens the card's ordinary play permission. */
export function isSupportedAbilityOnlyBattleAttackDefinition(definition:AuthoringCard|undefined):boolean {
  return isAlteraTearCard(definition);
}

/** Historical entry is bound to the actual prior physical placement, even after closing. */
export function hasHistoricalAlteraOrbitalEntry(state:GameState, card:CardInstance, locationId:string, round:number):boolean {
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
  let placement:typeof e|undefined;
  for (let i=index-1;i>=0;i--) {
    const candidate=r.events[i]!;
    if(candidate.type==='card_placed' && candidate.cardInstanceId===card.instanceId){placement=candidate;break;}
  }
  const placedRound=Number(placement?.details?.round);
  return !!placement && placement.playerId===card.ownerPlayerId && placement.abilityId===ALTERA_PLACEMENT &&
    placement.toZone==='field' && placement.details?.locationId===locationId && Number.isSafeInteger(placedRound) &&
    placedRound>=1 && placedRound<round && placement.details?.round===String(placedRound) &&
    state.cards.some(source=>source.instanceId===placement.sourceCardId && source.definitionId===ALTERA_SWORD &&
      source.ownerPlayerId===card.ownerPlayerId);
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

import type { SafeEvent } from '../ability/types';
import type { GameState } from '../schema/game';
import { HILDR_RECALL_ABILITY } from '../ability/hildr-exact-recall';

/** A board close may be observable even while its payment continuation remains private. */
export function committedPublicVolunteerSkillClose(event: SafeEvent, beforePublic: ReadonlySet<string>) {
  const {cardInstanceId, sourceCardId, abilityId, playerId, controllerId, battlefieldId, visibility} = event;
  if (event.type !== 'opponent_card_closed' || event.details?.closeKind !== 'volunteer_funded_skill' ||
      !cardInstanceId || !sourceCardId || !abilityId || !playerId || !controllerId ||
      (visibility !== undefined && visibility !== 'public') ||
      !beforePublic.has(cardInstanceId) || !beforePublic.has(sourceCardId)) return;
  const name = event.details.publicClosedCardName;
  const cardName = typeof name === 'string' && name.trim() === name && name.length > 0 && name.length <= 128 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(name) ? name : undefined;
  return {cardInstanceId, sourceCardId, abilityId, playerId, controllerId, battlefieldId, cardName};
}

// Only the P05 close producers audited here participate. The old internal
// events remain available for validators and rule triggers.
const p05AlterEgoCloseAbilities = new Set([
  'sc-mechaeli-3.alter-ego-transform', 'sc-meltryllis-3.alter-ego-transform',
  'sc-passionlip-1.alter-ego-transform', 'sc-muramasa-3.alter-ego-transform',
]);
export function committedPublicP05SelfClose(
  state: GameState, event: SafeEvent, beforePublic: ReadonlySet<string>,
) {
  const {sourceCardId, abilityId, playerId, visibility} = event;
  if (!sourceCardId || !abilityId || !playerId || !beforePublic.has(sourceCardId) ||
      (visibility !== undefined && visibility !== 'public')) return;
  const alterEgo = event.type === 'source_card_closed' && !!event.resultId && p05AlterEgoCloseAbilities.has(abilityId);
  const hildr = event.type === 'attack_closed' && abilityId === HILDR_RECALL_ABILITY;
  if (!alterEgo && !hildr) return;
  const physical = state.cards.find(c => c.instanceId === sourceCardId && c.controllerPlayerId === playerId);
  const def = physical && state.abilityRuntime?.pack.cards[physical.definitionId];
  if (!def || !def.abilities.some(a => a.id === abilityId)) return;
  return {cardInstanceId:sourceCardId, sourceCardId, abilityId, playerId, controllerId:playerId,
    cardName:def.name, battlefieldId:event.battlefieldId};
}

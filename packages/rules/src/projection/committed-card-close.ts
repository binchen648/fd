import type { SafeEvent } from '../ability/types';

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

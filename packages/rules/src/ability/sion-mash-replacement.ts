import type { ExecutableCardPack } from './executable-card-pack';

/** The paired card replaces Guard in its actual starting zone; it is never a general Sion grant. */
export function sionMashStartingReplacement(
  pack: ExecutableCardPack, masterId: string, servantId: string, originalId: string,
): string | undefined {
  if (masterId !== 'master.sion' || servantId !== 'servant.mash' || originalId !== 'servant.mash.skill.sc-mash-4')
    return undefined;
  const guard=pack.cards[originalId];
  const black=pack.cards['master.sion.skill.s17'];
  if (!guard || !['servant_skill','servant_deck_card'].includes(guard.cardType) || guard.ownerId !== servantId ||
      !black || black.cardType !== 'master_skill' || black.ownerId !== masterId ||
      black.initialZone !== undefined || !black.abilities.some(a => a.id==='sion.s17.aether' && a.effects.some(e=>e.type==='sion_aether_resolution')))
    return undefined;
  return black.id;
}

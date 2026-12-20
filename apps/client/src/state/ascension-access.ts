/** A candidate may be recognized to withhold it, never to grant it. */
export function reservedAscensionIdentity(definitionId: string | undefined, instanceId = ''): boolean {
  return instanceId.startsWith('master-ascension:') ||
    (definitionId?.startsWith('master.') === true && definitionId.endsWith('.skill.ascension'));
}

type ProjectedFace = {
  ownerPlayerId: string;
  zone: string;
  definitionId?: string;
  faceDown?: boolean;
  publiclyVisible?: boolean;
  masterAscension?: { name: string; printedText: string };
};
export function canShowGrantedAscension(card: ProjectedFace | undefined, viewerId: string | undefined): boolean {
  return !!card?.definitionId && !!card.masterAscension && card.zone !== 'outside_game' && card.faceDown !== true &&
    (card.ownerPlayerId === viewerId || card.publiclyVisible === true);
}

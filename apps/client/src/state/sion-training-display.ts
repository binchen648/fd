export interface SionTrainingCoverDisplay {
  coveredInstanceId: string;
  experience: number;
}

/** Keep the already permission-filtered projection intact; never infer a cover from a card name. */
export function projectedSionTrainingCover(card: {
  definitionId?: string; zone: string; trainingCover?: SionTrainingCoverDisplay;
} | undefined, visible: boolean): { trainingCover?: SionTrainingCoverDisplay } {
  const cover = card?.trainingCover;
  if (!visible || !card?.definitionId || card.zone !== 'skill' || !cover ||
      !cover.coveredInstanceId || !Number.isSafeInteger(cover.experience) || cover.experience < 0) return {};
  return { trainingCover: { coveredInstanceId: cover.coveredInstanceId, experience: cover.experience } };
}

export function projectedSionTrainingTitle(window: {
  id: string; kind: string; controllerId: string; title: string;
}, pending: { id: string; trainingCoverName?: string } | undefined, viewerId?: string): string {
  const name = pending?.trainingCoverName;
  return viewerId && window.controllerId === viewerId && window.kind === 'target' &&
    pending?.id === window.id && name ? `实战训练：选择${name}要覆盖的从者技能` : window.title;
}
import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { resolveCardImageUrl } from './fd-asset-registry';
import type { InspectableCard } from './playtest-fixture-loader';

export interface SionTrainingCoverDisplay {
  coveredInstanceId: string;
  experience: number;
  trainingRewardCount?: number;
  nextRewardAt?: number;
  trainingSummary?: string;
  preparationAbilityId?: string;
}

/** Keep the already permission-filtered projection intact; never infer a cover from a card name. */
export function projectedSionTrainingCover(card: {
  definitionId?: string; zone: string; trainingCover?: SionTrainingCoverDisplay;
} | undefined, visible: boolean): { trainingCover?: SionTrainingCoverDisplay } {
  const cover = card?.trainingCover;
  if (!visible || !card?.definitionId || card.zone !== 'skill' || !cover ||
      !cover.coveredInstanceId || !Number.isSafeInteger(cover.experience) || cover.experience < 0) return {};
  return { trainingCover: {
    coveredInstanceId: cover.coveredInstanceId, experience: cover.experience,
    ...(cover.trainingRewardCount !== undefined ? {trainingRewardCount:cover.trainingRewardCount} : {}),
    ...(cover.nextRewardAt !== undefined ? {nextRewardAt:cover.nextRewardAt} : {}),
    ...(cover.trainingSummary ? {trainingSummary:cover.trainingSummary} : {}),
    ...(cover.preparationAbilityId ? {preparationAbilityId:cover.preparationAbilityId} : {}),
  } };
}

export function projectedSionTrainingTitle(window: {
  id: string; kind: string; controllerId: string; title: string;
}, pending: { id: string; trainingCoverName?: string } | undefined, viewerId?: string): string {
  const name = pending?.trainingCoverName;
  return viewerId && window.controllerId === viewerId && window.kind === 'target' &&
    pending?.id === window.id && name ? `实战训练：选择${name}要覆盖的从者技能` : window.title;
}
const SION_SCHOOL_NAMES: ReadonlyMap<string, string> = new Map([
  ['迦勒底·图书馆','master.sion.skill.s2'],
  ['迦勒底·食堂','master.sion.skill.s3'],
  ['迦勒底·体育馆','master.sion.skill.s4'],
]);

export interface SionOpeningTrainingPreview {
  name: string;
  rulesZh: string;
  imageUrl?: string;
}

/** This is a definition preview before the server creates a physical cover. Never treat it as a playable card. */
export function projectedSionTrainingPreview(window: {
  id: string; kind: string; controllerId: string;
}, pending: { id: string; trainingCoverName?: string } | undefined, viewerId: string | undefined,
hasMatchingCatalog: boolean): SionOpeningTrainingPreview | undefined {
  const name = pending?.trainingCoverName;
  if (!hasMatchingCatalog || !viewerId || window.controllerId !== viewerId || window.kind !== 'target' ||
      pending?.id !== window.id || !name) return;
  const definitionId = SION_SCHOOL_NAMES.get(name);
  if (!definitionId) return;
  const face = contentLibrary.cards.find(c => c.id === definitionId && c.name === name);
  if (!face?.printedText) return;
  return {name,rulesZh:face.printedText,imageUrl:resolveCardImageUrl({definitionId,cardType:'master_skill'})};
}

/** Display only names of the exact faces already made available for inspection. */
const SION_SCHOOLS = new Set(['master.sion.skill.s2','master.sion.skill.s3','master.sion.skill.s4']);

export function withSionTrainingDetails(cards: InspectableCard[]): InspectableCard[] {
  // Historical embedded catalogs may still carry an erroneous play cost for these ability-only exact faces.
  if (!cards.some(c => c.trainingCover || SION_SCHOOLS.has(c.definitionId))) return cards;
  const ownFaces = new Map(cards.filter(c => ['公开', '仅本人'].includes(c.visibility) &&
    c.name !== c.definitionId && c.name !== c.instanceId).map(c => [c.instanceId, c.name]));
  return cards.map(input => {
    const card = SION_SCHOOLS.has(input.definitionId) ? { ...input } : input;
    if (card !== input) {
      delete card.cost;
      delete card.currentManaCost;
    }
    const training = card.trainingCover;
    if (!training || !ownFaces.has(card.instanceId)) return card;
    const original = ownFaces.get(training.coveredInstanceId);
    const details = [
      ...(original ? ['覆盖原技能：'+original] : []),
      '累计经验：'+training.experience,
      ...(training.trainingSummary ? ['训练预览：'+training.trainingSummary] : []),
      ...(training.nextRewardAt !== undefined && training.nextRewardAt > training.experience ?
        ['下一档：'+training.nextRewardAt+' 点经验'] : []),
      ...(training.preparationAbilityId ? ['准备阶段可训练'] : []),
    ];
    return { ...card, rulesSummaryZh: [card.rulesSummaryZh, ...details].filter(Boolean).join('\n') };
  });
}
export interface SionExperienceCue { key: string; delta: number }

/** Call with only fresh, already authorized logs from the current presentation cursor. */
export function sionExperienceCues(logs: readonly {id: string; payload?: unknown}[], viewerId?: string) {
  const cues = new Map<string, SionExperienceCue>();
  const seen = new Set<string>();
  if (!viewerId) return cues;
  for (const log of logs) {
    const facts = (log.payload as { automaticFacts?: unknown } | undefined)?.automaticFacts;
    if (!Array.isArray(facts)) continue;
    for (const fact of facts) {
      const change = fact?.change;
      const id = fact?.source?.id;
      if (fact?.audience !== 'owner' || fact?.playerId !== viewerId || fact?.sourceOwnerPlayerId !== viewerId || fact?.source?.kind !== 'ability' ||
          typeof fact.id !== 'string' || seen.has(fact.id) ||
          typeof id !== 'string' || change?.kind !== 'sion_experience' ||
          !Number.isSafeInteger(change.before) || !Number.isSafeInteger(change.after) ||
          !Number.isSafeInteger(change.delta) || change.delta <= 0 || change.after - change.before !== change.delta) continue;
      seen.add(fact.id);
      const previous = cues.get(id);
      cues.set(id, {key:fact.id,delta:(previous?.delta ?? 0)+change.delta});
    }
  }
  return cues;
}
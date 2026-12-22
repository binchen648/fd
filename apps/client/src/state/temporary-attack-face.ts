import type { MatchRoomProjection } from '@fd/rules/match-room';
import { resolveCardImageUrl } from './fd-asset-registry';
import type { InspectableCard } from './playtest-fixture-loader';

type TemporaryFace = NonNullable<NonNullable<MatchRoomProjection['match']>['view']['cards'][number]['temporaryAttack']>;

export function inspectableTemporaryAttack(face: TemporaryFace): Pick<
  InspectableCard, 'name' | 'power' | 'cost' | 'keywords' | 'rulesSummaryZh' | 'imageUrl' | 'temporaryAttack'
> {
  const expiry = face.expiresAt === 'until_closed' ? '残留，关闭时消解。'
    : face.expiresAt === 'round_end' ? '关闭或回合结束时消解。'
    : face.expiresAt === 'source_inactive' ? '关闭或来源失效时消解。' : '';
  const text = face.printedText || `临时攻击 · ${face.attributes.join(' / ')} · 基础威力 ${face.basePower ?? '动态'}`;
  return {
    temporaryAttack: face,
    name: face.name,
    power: face.basePower,
    cost: face.cost,
    keywords: [...face.attributes],
    rulesSummaryZh: [text, expiry].filter(Boolean).join('\n'),
    // A synthetic attack may have a placeholder definitionId in the rules pack.
    imageUrl: face.artDefinitionId ? resolveCardImageUrl({definitionId:face.artDefinitionId}) : undefined,
  };
}

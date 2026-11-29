import type { MatchRoomProjection } from '@fd/rules/match-room';
import type { InspectableCard } from './playtest-fixture-loader';

type TemporaryFace = NonNullable<NonNullable<MatchRoomProjection['match']>['view']['cards'][number]['temporaryAttack']>;

export function inspectableTemporaryAttack(face: TemporaryFace): Pick<
  InspectableCard, 'name' | 'power' | 'cost' | 'keywords' | 'rulesSummaryZh' | 'imageUrl'
> {
  return {
    name: face.name,
    power: face.basePower,
    cost: face.cost,
    keywords: [...face.attributes],
    rulesSummaryZh: face.printedText || `临时攻击 · ${face.attributes.join(' / ')} · 基础威力 ${face.basePower ?? '动态'}；关闭或回合结束时消失。`,
    imageUrl: undefined,
  };
}

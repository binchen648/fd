import type { InspectableCard } from './playtest-fixture-loader';

export function genericRulerSealInspection(card: { definitionId?: string; ownerPlayerId: string; faceDown?: boolean } | undefined, viewerId?: string):
  Pick<InspectableCard, 'definitionId' | 'name' | 'cardType' | 'cardRole' | 'imageUrl' | 'rulesSummaryZh'> | undefined {
  // This ID must come from the authorized projection, never the archived Oberon proxy.
  if (!viewerId || card?.ownerPlayerId !== viewerId || card.faceDown || card.definitionId !== 'rule.ruler-seal') return;
  return {
    definitionId: card.definitionId,
    name: '裁决者令咒',
    cardType: '裁决者令咒',
    cardRole: 'skill_effect',
    imageUrl: '/assets/fd/placeholders/command-spell.svg',
    rulesSummaryZh: '行动阶段：仅有使用权的玩家可使用尚未消耗的裁决者令咒。通常选择一项：令被束缚者移动至深山町或新都；令其本回合无法移动；或允许其免费打出一张手牌，无论是否打出，若其获胜，你获得 2 点战果。实际可选效果及费用以对局提示为准。',
  };
}

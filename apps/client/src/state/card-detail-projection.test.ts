import { createMatchSession } from '@fd/rules/match-session';
import { describe, expect, it } from 'vitest';
import { projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';

const ids = ['ibaraki', 'muramasa', 'oberon', 'xiangyu', 'medea', 'achilles', 'artoriac'].map(id => 'servant.' + id);

function details(servantId: string, suffix: string) {
  const session = createMatchSession({ startingServantIds: ids, humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7'], seed: 20261130 });
  session.runUntilHumanInputOrRoundEnd();
  const pairing = session.pairings.find(p => p.servant.id === servantId)!;
  const fixture = projectSevenAuthoringSessionFixture(session, pairing.playerId);
  const card = fixture.cards.find(c => c.definitionId === servantId + '.skill.' + suffix);
  expect(card, servantId + suffix).toBeDefined();
  return card!;
}

describe('complete production card detail text', () => {
  it('preserves the Mana Burn printed eligibility instead of just its activation summary', () => {
    const card = details('servant.ibaraki','sc-ibaraki-2');
    expect(card.rulesSummaryZh).toContain('魔力少于8点时才可打出此牌');
    expect(card.rulesSummaryZh).toContain('额外失去1点战果');
  });
  it('explains Muramasa X and the once-per-game limit without object coercion', () => {
    const card = details('servant.muramasa','sc-muramasa-1');
    expect(card.power).toBe('X');
    expect(card.rulesSummaryZh).toContain('每局游戏限一次');
    expect(card.rulesSummaryZh).toContain('X等于你本局游戏中通过【试斩】移除的所有牌的基本威力之和');
    expect(card.rulesSummaryZh).toContain('本回合打出唯一的一张牌');
  });
  it('preserves the true-name marking and precise Pretender X definition', () => {
    expect(details('servant.oberon','sc-oberon-1').rulesSummaryZh).toContain('【真名解放】');
    expect(details('servant.oberon','sc-oberon-2').rulesSummaryZh).toContain('你以伪装者作为从者时的回合数');
  });
  it('lists every Tactical Body response condition', () => {
    const text = details('servant.xiangyu','sc-xiangyu-1').rulesSummaryZh;
    for (const clause of ['每打出一张技能','每使用一枚令咒','移动至你所在的战场','霸王之武','向上取整']) expect(text).toContain(clause);
  });
  it('does not repeat Medea recovery six times or omit the true-name marking', () => {
    const text = details('servant.medea','sc-medea-1').rulesSummaryZh;
    expect(text).toContain('【真名解放】');
    expect(text.split('若你在战斗中失败')).toHaveLength(2);
  });
});

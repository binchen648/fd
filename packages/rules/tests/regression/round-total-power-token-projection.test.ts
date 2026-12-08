import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';

describe('round total power adjustment token projection', () => {
  it('projects positive, negative, combined ongoing + ledger, and zero/expired round total power bonuses as player tokens', () => {
    const session = createMatchSession({
      seed: 20260905,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
    });
    const rt = session.state.abilityRuntime!;
    const round = session.state.round.roundNumber;

    // Baseline: no bonus -> no round.total_power_bonus token
    const baselineTokens = session.getPlayerView('p1').players.find((p) => p.id === 'p1')?.tokens ?? [];
    expect(baselineTokens.some((t) => t.id === 'round.total_power_bonus')).toBe(false);

    // Positive ongoing battle.totalPower (e.g. Boudica advance +5) -> buff token x5
    rt.ongoingEffects.push({
      id: 'test-boudica-oath',
      controllerId: 'p1',
      sourceCardId: 'card-test',
      abilityId: 'test.oath',
      starts: 'immediate',
      duration: 'this_round',
      startRound: round,
      expiresAtRound: round + 1,
      cleanup: '',
      sourceMustRemainActive: false,
      publicZones: [],
      ruleModifiers: [
        {
          controllerId: 'p1',
          sourceCardId: 'card-test',
          definition: { rule: 'battle.totalPower', operation: 'add', value: 5, scope: { subject: 'controller' } },
        },
      ],
    });

    const afterOngoing = session.getPlayerView('p1').players.find((p) => p.id === 'p1')?.tokens ?? [];
    expect(afterOngoing.find((t) => t.id === 'round.total_power_bonus')).toMatchObject({
      id: 'round.total_power_bonus',
      labelZh: '合计威力+',
      stacks: 5,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: round,
      summaryZh: '本回合合计威力 +5',
      iconKey: 'power',
    });

    // Combined with ledger adjustment (+6) -> total +11
    rt.roundTotalPowerAdjustments = { round, byPlayer: { p1: 6, p2: -2 } };
    const viewP1 = session.getPlayerView('p1');
    expect(viewP1.players.find((p) => p.id === 'p1')?.tokens?.find((t) => t.id === 'round.total_power_bonus')).toMatchObject({
      stacks: 11,
      tone: 'buff',
      summaryZh: '本回合合计威力 +11',
    });
    // Negative adjustment on p2 -> debuff token x2 (publicly visible)
    expect(viewP1.players.find((p) => p.id === 'p2')?.tokens?.find((t) => t.id === 'round.total_power_bonus')).toMatchObject({
      labelZh: '合计威力-',
      stacks: 2,
      tone: 'debuff',
      summaryZh: '本回合合计威力 -2',
    });

    // Stale ledger round + zero ongoing -> no token
    rt.ongoingEffects = rt.ongoingEffects.filter((o) => o.id !== 'test-boudica-oath');
    rt.roundTotalPowerAdjustments = { round: round - 1, byPlayer: { p1: 5 } };
    const afterExpire = session.getPlayerView('p1').players.find((p) => p.id === 'p1')?.tokens ?? [];
    expect(afterExpire.some((t) => t.id === 'round.total_power_bonus')).toBe(false);
  });
});

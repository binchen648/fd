import { describe, expect, it } from 'vitest';

import { deriveArcaneTableViewModel } from './arcane-table-adapter';
import { loadPlaytestClientFixture, type PlaytestClientFixture } from './playtest-fixture-loader';

describe('arcane-table-adapter', () => {
  it('shortens only the three Moonback dual seal button labels without changing their commands', () => {
    const base = loadPlaytestClientFixture();
    const entries = [
      ['command-spell.moonback-pair:command-spell.gain-mana+command-spell.power-victory', '加战和回魔'],
      ['command-spell.moonback-pair:command-spell.power-victory+command-spell.free-move', '加战和移动'],
      ['command-spell.moonback-pair:command-spell.gain-mana+command-spell.free-move', '回魔和移动'],
      ['command-spell.gain-mana', '原按钮'],
    ] as const;
    const actions: PlaytestClientFixture['availableActions'] = entries.map(([abilityId], i) => ({
      actionId: 'seal-action:' + i,
      kind: 'respond',
      ownerPlayerId: base.match.priorityPlayerId,
      label: '原按钮',
      abilityLabel: '原按钮',
      backendCommand: { type: 'activate_ability', cardInstanceId: 'seal', abilityId },
    }));
    const model = deriveArcaneTableViewModel({
      fixture: { ...base, availableActions: actions },
      usingNonPriorityView: false,
      dismissedAbilityPrompts: {},
      canAdjudicate: false,
    });
    expect(model.availableActions.map(a => a.label)).toEqual(entries.map(([, label]) => label));
    expect(model.availableActions.map(a => a.abilityLabel)).toEqual(entries.map(([, label]) => label));
    expect(model.availableActions.map(a => a.backendCommand)).toEqual(actions.map(a => a.backendCommand));
    expect(model.availableActions[3]).toBe(actions[3]);
    expect(actions.every(a => a.label === '原按钮')).toBe(true);
  });

  it('distinguishes unprovided totalPower from an explicit zero totalPower', () => {
    const base = loadPlaytestClientFixture();
    const withZeroAndUnprovided: PlaytestClientFixture = {
      ...base,
      players: base.players.map((player, index) => ({
        ...player,
        totalPower: index === 0 ? 0 : undefined,
      })),
    };

    const model = deriveArcaneTableViewModel({
      fixture: withZeroAndUnprovided,
      usingNonPriorityView: false,
      dismissedAbilityPrompts: {},
      canAdjudicate: false,
    });

    expect(model.seats[0]?.totalPower).toEqual({ kind: 'known', value: 0 });
    expect(model.seats[1]?.totalPower).toEqual({ kind: 'unprovided' });
  });

  it('keeps choose_target out of direct dock buttons and synthesizes manual target selection window', () => {
    const base = loadPlaytestClientFixture();
    const targetFixture: PlaytestClientFixture = {
      ...base,
      interactionWindows: [],
      availableActions: [
        {
          actionId: 'target:demo',
          kind: 'respond',
          ownerPlayerId: base.match.priorityPlayerId,
          label: '选择 1 个目标',
          targetCandidates: ['player-2', 'own-card-1'],
          minTargets: 1,
          maxTargets: 1,
          backendCommand: {
            type: 'choose_target',
            decisionId: 'target:win:1',
            selectedIds: [],
          },
        },
      ],
    };

    const model = deriveArcaneTableViewModel({
      fixture: targetFixture,
      usingNonPriorityView: false,
      dismissedAbilityPrompts: {},
      canAdjudicate: false,
    });

    expect(model.dockActions).toHaveLength(0);
    expect(model.interactionWindows).toHaveLength(1);
    expect(model.interactionWindows[0]?.kind).toBe('target');
    expect(model.interactionWindows[0]?.candidates?.map((c) => c.id)).toEqual([
      'player-2',
      'own-card-1',
    ]);
  });

  it('tracks face-down state, staged attacks, and authorized deck bottom visibility accurately', () => {
    const base = loadPlaytestClientFixture();
    const firstCard = base.cards[0]!;
    const hiddenCard = {
      ...firstCard,
      instanceId: 'opp-hidden',
      name: '暗置卡',
      visibility: '暗置' as const,
      rulesSummaryZh: '暗置信息，仅后端持有。',
    };
    const enhancedFixture: PlaytestClientFixture = {
      ...base,
      cards: [...base.cards, hiddenCard],
      self: {
        ...base.self,
        stagedAttackArea: [firstCard.instanceId],
      },
      zones: [
        { id: 'event_deck', label: '事件牌库', cardIds: [], count: 14, status: 'enabled' },
        {
          id: 'situation_deck',
          label: '局势牌库',
          cardIds: [],
          count: 5,
          status: 'enabled',
          bottomCard: { id: 'situation.bottom', name: '转机' },
        },
      ],
    };

    const model = deriveArcaneTableViewModel({
      fixture: enhancedFixture,
      usingNonPriorityView: false,
      dismissedAbilityPrompts: {},
      canAdjudicate: true,
    });

    expect(model.cardStates.get('opp-hidden')?.faceDown).toBe(true);
    expect(model.cardStates.get(firstCard.instanceId)?.staged).toBe(true);
    expect(model.eventDeck?.bottomCard).toEqual({ kind: 'unprovided' });
    expect(model.situationDeck?.bottomCard).toEqual({
      kind: 'known',
      value: { id: 'situation.bottom', name: '转机' },
    });
    expect(model.prAReady).toMatchObject({
      canAdjudicate: true,
      protocolBaseline: 'origin-main-a6dc94de',
    });
  });
});

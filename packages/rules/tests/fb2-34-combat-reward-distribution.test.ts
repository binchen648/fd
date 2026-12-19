import { describe, expect, it } from 'vitest';
import * as rules from '../src/index';
import { createSeededGameState } from '../src/tools/seeded-state';
import type { AbilityDefinitionPack, AuthoringAbility, RuleNode } from '../src/ability/types';

function rewardModifier(overrides: Record<string, unknown> = {}): RuleNode {
  return {
    id: 'full-reward-each', printedClause: 'synthetic full reward distribution',
    operation: 'replace', rule: 'combat_reward_distribution',
    scope: { subject: 'controller', whenControllerWins: true, mode: 'full_reward_each' },
    ...overrides,
  };
}

function rewardAbility(modifier: RuleNode = rewardModifier(), overrides: Partial<AuthoringAbility> = {}): AuthoringAbility {
  return {
    id: 'reward-distribution', kind: 'passive', printedClause: 'synthetic full reward distribution',
    activation: {}, conditions: [], targets: [], effects: [], cost: [], ruleModifiers: [modifier], creates: [],
    lifecycle: {}, responseWindow: {}, limit: {}, visibility: {},
    execution: { mode: 'automatic', allowedOperations: [] },
    ...overrides,
  };
}

function archive(ability: AuthoringAbility = rewardAbility()) {
  return {
    schemaVersion: 'fd-card-authoring-v1', id: 'master.synthetic', name: 'synthetic', cards: [{
      id: 'skill.reward-source', name: 'reward source', cardType: 'master_skill',
      cardFace: { typeLabel: 'passive', cost: 0, basePower: 0, attributes: [], requirement: { type: 'none' } },
      playTiming: { phase: 'action', window: 'controller_play_card_window' }, playRequirements: [], abilities: [ability],
    }],
  };
}

function setup(options: {
  modifierController?: 'p1' | 'p2' | 'p3';
  active?: boolean;
  faceDown?: boolean;
  duplicateWinnerModifier?: boolean;
  remoteOperation?: boolean;
  malformedAbility?: AuthoringAbility;
} = {}) {
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  state.round.activePhase = 'battle';
  for (const player of state.players) {
    if (['p1', 'p2', 'p3'].includes(player.id)) player.locationId = 'miyama_town';
  }
  const location = state.map.locations.find((entry) => entry.id === 'miyama_town');
  if (!location) throw new Error('missing miyama_town');
  location.vpRewardRules = { ...(location.vpRewardRules ?? {}), battle: 1, competition: 2, location: 6 };
  state.eventPlacements = [{
    eventCardId: 'event.synthetic.reward', locationId: 'miyama_town', victoryPoints: 4,
    visibility: { scope: 'public' },
  }];
  state.cards = [];

  const cards: AbilityDefinitionPack['cards'] = {};
  const addModifierSource = (controllerId: string, suffix: string, ability = rewardAbility()) => {
    const definitionId = `skill.reward-${suffix}`;
    const compiledAbility = {
      ...ability,
      responseWindow: { order: 'turn_order', passBehavior: 'decline_this_window' },
      execution: { mode: 'automatic', allowedOperations: ability.execution.allowedOperations },
    } as AuthoringAbility;
    cards[definitionId] = {
      id: definitionId, name: 'reward source', cardType: 'master_skill', cardFace: { cost: 0, basePower: 0, attributes: [] },
      playTiming: {}, playRequirements: [], abilities: [compiledAbility], mode: 'automatic', playKind: 'support', destinationZone: 'field',
    } as any;
    state.cards.push({
      instanceId: `source-${suffix}`, definitionId, ownerPlayerId: controllerId, controllerPlayerId: controllerId,
      zone: 'field', visibility: { scope: 'public' },
    });
  };

  if (options.modifierController) addModifierSource(options.modifierController, 'a', options.malformedAbility ?? rewardAbility());
  if (options.duplicateWinnerModifier) addModifierSource('p2', 'b');
  if (options.remoteOperation) {
    state.cards.push({
      instanceId: 'remote-operation', definitionId: 'basic.preparation', ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'attack_area', visibility: { scope: 'public' },
    });
  }

  rules.initializeAbilityRuntime(state, { cards }, { seed: 20260920 });

  // Register the actual production declaration; assertions remain unchanged.

  Object.assign(state.abilityRuntime!.pack.cards, Object.fromEntries(

    Object.entries(rules.createMatchSession({ seed: 20260904 }).state.abilityRuntime!.pack.cards)

      .filter(([id]) => ['basic.preparation'].includes(id)),

  ));
  for (const card of state.cards) {
    state.abilityRuntime!.cardState[card.instanceId] = {
      active: card.instanceId.startsWith('source-') ? options.active !== false : true,
      faceDown: card.instanceId.startsWith('source-') ? options.faceDown === true : false,
      playedRound: state.round.roundNumber,
    };
  }
  if (options.remoteOperation) {
    state.round.prioritySeat = state.players[0]!.seat;
    const declaration = rules.dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability', cardInstanceId: 'remote-operation', abilityId: 'basic.preparation.win-bonus',
    });
    expect(declaration.ok, JSON.stringify(declaration)).toBe(true);
  }
  return state;
}

function resolve(state: ReturnType<typeof setup>, powers: [number, number, number] = [10, 10, 5]) {
  return rules.resolveBattlefield(state, {
    battlefieldId: 'miyama_town',
    participants: [
      { playerId: 'p1', totalPower: powers[0] },
      { playerId: 'p2', totalPower: powers[1] },
      { playerId: 'p3', totalPower: powers[2] },
    ],
  }).nextState;
}

function result(state: ReturnType<typeof setup>, powers?: [number, number, number]) {
  const resolved = resolve(state, powers);
  const battle = resolved.battleResults.at(-1)!;
  const scored = rules.applyBattleScoring(resolved).nextState;
  return { battle, scored };
}

describe('P3-FB2-34 combat reward distribution', () => {
  const optionalContainers = ['activation', 'lifecycle', 'limit', 'visibility'] as const;

  it.each(optionalContainers)('rejects malformed compiled %s container at admission', (field) => {
    const state = setup({ modifierController: 'p1' });
    const ability = state.abilityRuntime!.pack.cards['skill.reward-a']!.abilities[0]!;
    (ability as unknown as RuleNode)[field] = [{ unexpected: true }];
    expect(rules.isAcceptedStaticCombatRewardDistributionAbility(ability as unknown as RuleNode, 'compiled')).toBe(false);
  });

  it.each(optionalContainers)('preserves ordinary reward progression for malformed compiled %s container', (field) => {
    const state = setup({ modifierController: 'p1' });
    const ability = state.abilityRuntime!.pack.cards['skill.reward-a']!.abilities[0]!;
    (ability as unknown as RuleNode)[field] = [{ unexpected: true }];
    const ordinary = result(setup());
    const actual = result(state);
    expect(actual.battle).toMatchObject({ winnerPlayerIds: ['p1', 'p2'], vpReward: 2, baseVpPerWinner: 3, eventVpPool: 4, competitionVpPool: 2 });
    expect(actual.battle.vpAdjustments).toEqual(ordinary.battle.vpAdjustments);
    expect(actual.scored.players.map(player => ({ id: player.id, vp: player.vp }))).toEqual(ordinary.scored.players.map(player => ({ id: player.id, vp: player.vp })));
    expect(actual.scored.battleResults).toEqual(ordinary.scored.battleResults);
  });

  it('preserves absent optional containers and canonical compiled objects', () => {
    const state = setup({ modifierController: 'p1' });
    const ability = state.abilityRuntime!.pack.cards['skill.reward-a']!.abilities[0]!;
    expect(rules.isAcceptedStaticCombatRewardDistributionAbility(ability as unknown as RuleNode, 'compiled')).toBe(true);
    for (const field of optionalContainers) delete (ability as unknown as RuleNode)[field];
    expect(rules.isAcceptedStaticCombatRewardDistributionAbility(ability as unknown as RuleNode, 'compiled')).toBe(true);
    expect(result(setup({ modifierController: 'p1' })).battle).toMatchObject({ vpReward: 4, baseVpPerWinner: 6 });
    const raw = rewardAbility() as unknown as RuleNode;
    for (const field of optionalContainers) delete raw[field];
    expect(rules.isAcceptedStaticCombatRewardDistributionAbility(raw, 'authoring')).toBe(true);
    const loaded = rules.loadAuthoringJson(archive(raw as unknown as AuthoringAbility));
    expect(loaded.report).toEqual([]);
    expect(rules.isAcceptedStaticCombatRewardDistributionAbility(loaded.cards['skill.reward-source']!.abilities[0]! as unknown as RuleNode, 'compiled')).toBe(true);
  });
  it('loader accepts only the exact static passive full_reward_each envelope', () => {
    expect(rules.loadAuthoringJson(archive()).report).toEqual([]);

    const malformed: AuthoringAbility[] = [
      rewardAbility(rewardModifier({ operation: 'set' })),
      rewardAbility(rewardModifier({ scope: { subject: 'all_players', whenControllerWins: true, mode: 'full_reward_each' } })),
      rewardAbility(rewardModifier({ scope: { subject: 'controller', whenControllerWins: false, mode: 'full_reward_each' } })),
      rewardAbility(rewardModifier({ scope: { subject: 'controller', whenControllerWins: true, mode: 'split' } })),
      rewardAbility(rewardModifier({ scope: { subject: 'controller', whenControllerWins: true, mode: 'full_reward_each', extra: true } })),
      rewardAbility(rewardModifier({ lifecycle: { duration: 'this_round' } })),
      rewardAbility(rewardModifier({ installation: 'effect' })),
      rewardAbility(rewardModifier(), { activation: { trigger: 'while_active' } }),
      rewardAbility(rewardModifier(), { lifecycle: { duration: 'this_round' } }),
      rewardAbility(rewardModifier(), { ruleModifiers: [rewardModifier(), { operation: 'ignore', rule: 'netherworld_protection' }] }),
      rewardAbility(rewardModifier(), { kind: 'residual' }),
    ];
    for (const ability of malformed) {
      const loaded = rules.loadAuthoringJson(archive(ability));
      expect(loaded.report.length).toBeGreaterThan(0);
      expect(loaded.cards['skill.reward-source']!.abilities[0]!.execution.mode).toBe('unsupported');
    }
  });

  it('preserves the exact semantic through loadAuthoringJson into the compiled runtime pack', () => {
    const raw = archive() as any;
    raw.cards[0].abilities[0].execution = { mode: 'automatic' };
    const loaded = rules.loadAuthoringJson(raw);
    expect(loaded.report).toEqual([]);
    const compiledAbility = loaded.cards['skill.reward-source']!.abilities[0]!;
    expect(compiledAbility.responseWindow).toEqual({ order: 'turn_order', passBehavior: 'decline_this_window' });
    expect(compiledAbility.execution.allowedOperations).toEqual(rules.hostOperations);
    expect(rules.isAcceptedStaticCombatRewardDistributionAbility(compiledAbility as any, 'compiled')).toBe(true);

    const state = createSeededGameState({ activeSeats: [1, 2, 3] });
    state.round.activePhase = 'battle';
    for (const player of state.players) {
      if (['p1', 'p2', 'p3'].includes(player.id)) player.locationId = 'miyama_town';
    }
    const location = state.map.locations.find((entry) => entry.id === 'miyama_town');
    if (!location) throw new Error('missing miyama_town');
    location.vpRewardRules = { ...(location.vpRewardRules ?? {}), battle: 1, competition: 2, location: 6 };
    state.eventPlacements = [{
      eventCardId: 'event.synthetic.reward', locationId: 'miyama_town', victoryPoints: 4,
      visibility: { scope: 'public' },
    }];
    state.cards = [{
      instanceId: 'compiled-source', definitionId: 'skill.reward-source', ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'field', visibility: { scope: 'public' },
    }];
    rules.initializeAbilityRuntime(state, loaded, { seed: 20260920 });
    // Register the actual production declaration; assertions remain unchanged.
    Object.assign(state.abilityRuntime!.pack.cards, Object.fromEntries(
      Object.entries(rules.createMatchSession({ seed: 20260904 }).state.abilityRuntime!.pack.cards)
        .filter(([id]) => ['basic.preparation'].includes(id)),
    ));
    state.abilityRuntime!.cardState['compiled-source'] = { active: true, faceDown: false, playedRound: 1 };

    const battle = rules.resolveBattlefield(state, {
      battlefieldId: 'miyama_town',
      participants: [
        { playerId: 'p1', totalPower: 10 },
        { playerId: 'p2', totalPower: 10 },
        { playerId: 'p3', totalPower: 5 },
      ],
    }).nextState.battleResults.at(-1)!;
    expect(battle).toMatchObject({ vpReward: 4, baseVpPerWinner: 6, eventVpPool: 4, competitionVpPool: 2 });
    expect(battle.vpAdjustments).toEqual(expect.arrayContaining([
      expect.objectContaining({ playerId: 'p1', delta: 2, source: 'competition_vp' }),
      expect.objectContaining({ playerId: 'p2', delta: 6, source: 'location_vp' }),
    ]));
  });

  it('replaces winner-count splitting with full event, competition, and location rewards', () => {
    const ordinary = result(setup());
    expect(ordinary.battle.winnerPlayerIds).toEqual(['p1', 'p2']);
    expect(ordinary.battle).toMatchObject({ vpReward: 2, baseVpPerWinner: 3, eventVpPool: 4, competitionVpPool: 2 });
    expect(ordinary.battle.vpAdjustments).toEqual(expect.arrayContaining([
      expect.objectContaining({ playerId: 'p1', delta: 1, source: 'competition_vp' }),
      expect.objectContaining({ playerId: 'p2', delta: 1, source: 'competition_vp' }),
      expect.objectContaining({ playerId: 'p1', delta: 3, source: 'location_vp' }),
      expect.objectContaining({ playerId: 'p2', delta: 3, source: 'location_vp' }),
    ]));

    const full = result(setup({ modifierController: 'p1' }));
    expect(full.battle.winnerPlayerIds).toEqual(ordinary.battle.winnerPlayerIds);
    expect(full.battle).not.toHaveProperty('militaryAdjustments');
    expect(ordinary.battle).not.toHaveProperty('militaryAdjustments');
    expect(full.battle.participantBreakdowns).toEqual(ordinary.battle.participantBreakdowns);
    expect(full.battle).toMatchObject({ vpReward: 4, baseVpPerWinner: 6, eventVpPool: 4, competitionVpPool: 2 });
    expect(full.battle.vpAdjustments).toEqual(expect.arrayContaining([
      expect.objectContaining({ playerId: 'p1', delta: 2, source: 'competition_vp' }),
      expect.objectContaining({ playerId: 'p2', delta: 2, source: 'competition_vp' }),
      expect.objectContaining({ playerId: 'p1', delta: 6, source: 'location_vp' }),
      expect.objectContaining({ playerId: 'p2', delta: 6, source: 'location_vp' }),
    ]));
    expect(full.scored.players.find((p) => p.id === 'p1')?.vp).toBe(12);
    expect(full.scored.players.find((p) => p.id === 'p2')?.vp).toBe(12);
  });

  it('does not alter distribution for a losing, inactive, or face-down source', () => {
    for (const state of [
      setup({ modifierController: 'p3' }),
      setup({ modifierController: 'p1', active: false }),
      setup({ modifierController: 'p1', faceDown: true }),
    ]) {
      const { battle } = result(state);
      expect(battle.vpReward).toBe(2);
      expect(battle.baseVpPerWinner).toBe(3);
      expect(battle.vpAdjustments).toEqual(expect.arrayContaining([
        expect.objectContaining({ playerId: 'p1', delta: 1, source: 'competition_vp' }),
        expect.objectContaining({ playerId: 'p1', delta: 3, source: 'location_vp' }),
      ]));
    }
  });

  it('is neutral for a sole winner', () => {
    const ordinary = result(setup(), [10, 8, 5]);
    const full = result(setup({ modifierController: 'p1' }), [10, 8, 5]);
    expect(full.battle.winnerPlayerIds).toEqual(['p1']);
    expect(full.battle.vpReward).toBe(ordinary.battle.vpReward);
    expect(full.battle.baseVpPerWinner).toBe(ordinary.battle.baseVpPerWinner);
    expect(full.battle.vpAdjustments).toEqual(ordinary.battle.vpAdjustments);
  });

  it('is idempotent across duplicate winning modifiers and does not multiply Remote Operation', () => {
    const one = result(setup({ modifierController: 'p1', remoteOperation: true }));
    const duplicate = result(setup({ modifierController: 'p1', duplicateWinnerModifier: true, remoteOperation: true }));
    expect(duplicate.battle.vpReward).toBe(one.battle.vpReward);
    expect(duplicate.battle.baseVpPerWinner).toBe(one.battle.baseVpPerWinner);
    expect(duplicate.battle.vpAdjustments).toEqual(one.battle.vpAdjustments);
    expect(duplicate.battle.vpAdjustments?.filter((entry) => entry.playerId === 'p1' && entry.label === 'basic.preparation.win_bonus')).toHaveLength(1);
    expect(duplicate.battle.vpAdjustments).toEqual(expect.arrayContaining([
      expect.objectContaining({ playerId: 'p1', delta: 2, label: 'basic.preparation.win_bonus' }),
    ]));
    expect(duplicate.scored.players.find((p) => p.id === 'p1')?.vp).toBe(14);
    expect(duplicate.scored.players.find((p) => p.id === 'p2')?.vp).toBe(12);
  });

  it('fails closed at runtime for a malformed near-match even if injected outside the loader', () => {
    const malformed = rewardAbility(rewardModifier({ scope: { subject: 'controller', whenControllerWins: true, mode: 'full_reward_each', extra: true } }));
    const { battle } = result(setup({ modifierController: 'p1', malformedAbility: malformed }));
    expect(battle.vpReward).toBe(2);
    expect(battle.baseVpPerWinner).toBe(3);
  });
});

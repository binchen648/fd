import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const scathachS1Id = 'fixture.scathach.wisdom.defeat';
const defeatAbilityId = 'fixture.scathach.wisdom.defeat-higher-tied';
const basicPowerId = (power: number) => `fixture.basic.power.${power}`;
const luckImmuneId = 'fixture.luck.immune';

function makeArchive() {
  const common = {
    cost: [],
    creates: [],
    lifecycle: {},
    responseWindow: {},
    limit: {},
    visibility: {},
    execution: { mode: 'automatic' },
  };
  const stored = { formulaRef: 'card.storedValue', id: 'selected-mode' };
  return {
    schemaVersion: 'fd-card-authoring-v1',
    id: 'fixture.scathach.s1.defeat',
    name: 'Scathach S1 Defeat Fixture',
    class: 'Lancer',
    cards: [
      {
        id: scathachS1Id,
        name: '魔境的智慧',
        cardType: 'servant_skill',
        cardFace: { cost: 0, basePower: 0, attributes: [] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: 'remember-mode',
            kind: 'forced_trigger',
            printedClause: '打出时：选择模式',
            activation: { trigger: 'on_card_played', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            ruleModifiers: [],
            effects: [{ type: 'store_card_value', id: 'selected-mode', value: 3 }],
          },
          {
            ...common,
            id: defeatAbilityId,
            kind: 'forced_trigger',
            printedClause: '战斗阶段：战力结算后，如果与你位于同一战场的对手有两名及以上，威力高于你的玩家中不包含战力不同的，使他们【败北】。',
            activation: { phase: 'combat', trigger: 'after_battle_power_calculated', requiresSourceState: 'active' },
            conditions: [
              { type: 'gt', left: stored, right: 2 },
              { type: 'lte', left: stored, right: 3 },
            ],
            targets: [
              {
                id: 'higher_tied_opponents',
                type: 'player',
                selector: 'higher_power_tied_battle_opponents',
                selection: 'all',
                count: { min: 0, max: 10 },
                constraints: [],
              },
            ],
            effects: [{ type: 'apply_defeat_status', targetRef: 'higher_tied_opponents' }],
            ruleModifiers: [],
          },
        ],
      },
      ...[4, 5, 6, 8, 10].map((power) => ({
        id: basicPowerId(power),
        name: `基础攻击${power}`,
        cardType: 'basic_attack',
        cardFace: { cost: 0, basePower: power, attributes: ['力量'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      })),
      {
        id: luckImmuneId,
        name: '幸运免疫测试卡',
        cardType: 'servant_skill',
        cardFace: { cost: 0, basePower: 0, attributes: ['幸运'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${luckImmuneId}.immune`,
            kind: 'passive',
            printedClause: '免疫效果败北',
            activation: { trigger: 'while_active', requiresSourceState: 'active' },
            lifecycle: { duration: 'while_active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                id: `${luckImmuneId}.immune.mod`,
                operation: 'add',
                rule: 'immune_to_defeat',
                scope: { controller: 'self' },
                lifecycle: { duration: 'while_active' },
              },
            ],
          },
        ],
      },
    ],
  };
}

function runBattleScenario(options: {
  selectedMode: number;
  useOfficial?: boolean;
  withSasaki?: boolean;
  participants: Array<{ playerId: string; power: number; immuneToDefeat?: boolean }>;
}) {
  const playerIds = options.participants.map((p) => p.playerId);
  const session = rules.createMatchSession({
    startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: playerIds,
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  const participantSet = new Set(playerIds);
  state.players.forEach((player) => {
    player.locationId = participantSet.has(player.id) ? 'miyama_town' : 'magic_workshop';
  });

  state.cards = [
    {
      instanceId: 'sca-s1',
      definitionId: options.useOfficial ? 'servant.scathach.skill.sc-scathach-1' : scathachS1Id,
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'field',
      visibility: { scope: 'public' },
    },
  ];
  for (const participant of options.participants) {
    state.cards.push({
      instanceId: `atk-${participant.playerId}`,
      definitionId: basicPowerId(participant.power),
      ownerPlayerId: participant.playerId,
      controllerPlayerId: participant.playerId,
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    if (participant.immuneToDefeat) {
      state.cards.push({
        instanceId: `immune-${participant.playerId}`,
        definitionId: luckImmuneId,
        ownerPlayerId: participant.playerId,
        controllerPlayerId: participant.playerId,
        zone: 'field',
        visibility: { scope: 'public' },
      });
    }
  }

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  state.abilityRuntime!.cardState['sca-s1'] = {
    active: true,
    faceDown: false,
    playedRound: 1,
    values: { 'selected-mode': options.selectedMode },
  };
  for (const participant of options.participants) {
    state.abilityRuntime!.cardState[`atk-${participant.playerId}`] = { active: true, faceDown: false, playedRound: 1 };
    if (participant.immuneToDefeat) {
      state.abilityRuntime!.cardState[`immune-${participant.playerId}`] = { active: true, faceDown: false, playedRound: 1 };
    }
  }

  if (options.withSasaki) {
    const secondBlade = {
      instanceId: 'official-second-blade',
      definitionId: 'servant.sasaki.skill.sc-sasaki-2',
      ownerPlayerId: 'p2',
      controllerPlayerId: 'p2',
      zone: 'attack_area' as const,
      visibility: { scope: 'public' as const },
    };
    state.cards.push(secondBlade);
    state.abilityRuntime!.cardState[secondBlade.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    state.round.activePhase = 'action';
    state.round.prioritySeat = state.players.find(p => p.id === 'p2')!.seat;
    rules.initializeActionTurns(state);
    expect(rules.dispatchAbilityCommand(state, 'p2', {
      type: 'activate_ability', cardInstanceId: secondBlade.instanceId,
      abilityId: 'sc-sasaki-2.same-battlefield-silence',
    }).ok).toBe(true);
    state.round.activePhase = 'battle';
    state.round.prioritySeat = state.players.find(p => p.id === 'p1')!.seat;
  }

  const resolution = rules.resolveBattlefield(state, { battlefieldId: 'miyama_town' });
  const latestResult = resolution.nextState.battleResults.at(-1)!;
  return { session, nextState: resolution.nextState, battleResult: latestResult };
}

describe('A-SCA-S1-01: higher_power_tied_battle_opponents selector + apply_defeat_status', () => {
  it('defeats all tied higher-power opponents when >=2 opponents are at the same battlefield and preserves restore validity', () => {
    const { session, nextState, battleResult } = runBattleScenario({
      selectedMode: 3,
      participants: [
        { playerId: 'p1', power: 6 },
        { playerId: 'p2', power: 10 },
        { playerId: 'p3', power: 10 },
      ],
    });
    expect(battleResult.winnerPlayerIds).toEqual(['p1']);
    expect(nextState.abilityRuntime!.effectDefeats?.[0]?.targetPlayerIds).toEqual(['p2', 'p3']);

    // Verify restore contract accepts the resulting effectDefeats entry
    session.state = nextState;
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(restored.state.abilityRuntime!.effectDefeats?.[0]?.targetPlayerIds).toEqual(['p2', 'p3']);
  });

  it('defeats the sole higher-power opponent when another same-battlefield opponent is lower (no differing powers among higher players)', () => {
    const { nextState, battleResult } = runBattleScenario({
      selectedMode: 3,
      participants: [
        { playerId: 'p1', power: 6 },
        { playerId: 'p2', power: 10 },
        { playerId: 'p3', power: 4 },
      ],
    });
    expect(battleResult.winnerPlayerIds).toEqual(['p1']);
    expect(nextState.abilityRuntime!.effectDefeats?.[0]?.targetPlayerIds).toEqual(['p2']);
  });

  it('inherits immune_to_defeat (【幸运】) automatically via apply_defeat_status', () => {
    const { nextState, battleResult } = runBattleScenario({
      selectedMode: 3,
      participants: [
        { playerId: 'p1', power: 6 },
        { playerId: 'p2', power: 10, immuneToDefeat: true },
        { playerId: 'p3', power: 10 },
      ],
    });
    expect(nextState.abilityRuntime!.effectDefeats?.[0]?.targetPlayerIds).toEqual(['p2','p3']);
    expect(hasEffectDefeat(nextState,'p2')).toBe(false);
    expect(hasEffectDefeat(nextState,'p3')).toBe(true);
    expect(battleResult.winnerPlayerIds).toEqual(['p2']);
  });

  it('defeats no one when higher-power opponents have different powers', () => {
    const { nextState, battleResult } = runBattleScenario({
      selectedMode: 3,
      participants: [
        { playerId: 'p1', power: 6 },
        { playerId: 'p2', power: 10 },
        { playerId: 'p3', power: 8 },
      ],
    });
    expect(nextState.abilityRuntime!.effectDefeats ?? []).toEqual([]);
    expect(battleResult.winnerPlayerIds).toEqual(['p2']);
  });

  it('defeats no one when fewer than 2 opponents are at the same battlefield', () => {
    const { nextState, battleResult } = runBattleScenario({
      selectedMode: 3,
      participants: [
        { playerId: 'p1', power: 6 },
        { playerId: 'p2', power: 10 },
      ],
    });
    expect(nextState.abilityRuntime!.effectDefeats ?? []).toEqual([]);
    expect(battleResult.winnerPlayerIds).toEqual(['p2']);
  });

  it('does not trigger when another stored mode is selected', () => {
    const { nextState, battleResult } = runBattleScenario({
      selectedMode: 1,
      participants: [
        { playerId: 'p1', power: 6 },
        { playerId: 'p2', power: 10 },
        { playerId: 'p3', power: 10 },
      ],
    });
    expect(nextState.abilityRuntime!.effectDefeats ?? []).toEqual([]);
    expect(battleResult.winnerPlayerIds).toEqual(['p2', 'p3']);
  });
});

describe('formal Scathach S1 third mode is a voluntary post-power response', () => {
  const ability = 'sc-scathach-1.defeat-higher-tied';
  const field = 'miyama_town';
  const participants = (p2: number, p3: number) => [
    { playerId: 'p1', power: 6 }, { playerId: 'p2', power: p2 }, { playerId: 'p3', power: p3 },
  ];
  const fixture = (p2 = 10, p3 = 10, withSasaki = false) =>
    runBattleScenario({ selectedMode: 3, useOfficial: true, withSasaki, participants: participants(p2, p3) }).nextState;
  const wins = (state: ReturnType<typeof fixture>) =>
    rules.resolveBattlefield(state, { battlefieldId: field }).nextState.battleResults.at(-1)?.winnerPlayerIds;

  it('waits for the owner to activate before applying defeat', () => {
    const pending = fixture();
    expect(pending.battleResults).toHaveLength(0);
    expect(pending.abilityRuntime!.effectDefeats ?? []).toEqual([]);
    const action = rules.getLegalActions(pending, 'p1').find(a => a.type === 'resolve_response' && a.abilityId === ability);
    expect(action).toBeDefined();
    expect(rules.getLegalActions(pending, 'p2').some(a => a.type === 'resolve_response')).toBe(false);
    expect(rules.dispatchAbilityCommand(pending, 'p1', action!).ok).toBe(true);
    expect(wins(pending)).toEqual(['p1']);
  });
  it('keeps the original winners when the owner declines', () => {
    const pending = fixture();
    expect(pending.battleResults).toHaveLength(0);
    const action = rules.getLegalActions(pending, 'p1').find(a => a.type === 'decline_this_window');
    expect(action).toBeDefined();
    expect(rules.dispatchAbilityCommand(pending, 'p1', action!).ok).toBe(true);
    expect(wins(pending)).toEqual(['p2', 'p3']);
  });
  it('does not offer a response with different higher powers', () => {
    const settled = fixture(10, 8);
    expect(settled.abilityRuntime!.responseWindows).toHaveLength(0);
    expect(settled.battleResults.at(-1)?.winnerPlayerIds).toEqual(['p2']);
  });
  it('does not open a response under the official same-battlefield Second Blade', () => {
    const settled = fixture(5, 10, true);
    expect(settled.abilityRuntime!.responseWindows).toHaveLength(0);
    expect(settled.battleResults.at(-1)?.winnerPlayerIds).toEqual(['p2', 'p3']);
  });
});

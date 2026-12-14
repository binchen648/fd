import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const nurS1Id = 'servant.nursery.skill.sc-nursery-1';
const nurRestartAbilityId = `${nurS1Id}.restart-round-on-defeat`;

function makeNurseryArchive() {
  const common = {
    cost: [],
    creates: [],
    lifecycle: {},
    responseWindow: {},
    limit: {},
    visibility: {},
    execution: { mode: 'automatic' },
  };
  return {
    schemaVersion: 'fd-card-authoring-v1',
    id: 'servant.nursery.s1.restart.fixture',
    name: 'Nursery Rhyme S1 Restart Fixture',
    class: 'Caster',
    cards: [
      {
        id: nurS1Id,
        name: '永久少女·机关帝国',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.nursery' },
        printedText: '【真名解放】 <每局游戏限一次> 残留：当你即将战败时，关闭此牌和场上所有的非残留攻击，然后将所有玩家从桌面移除游戏并从准备阶段开始重新进行本回合。',
        cardFace: { typeLabel: '魔术/宝具', attributes: ['魔术', '宝具'], cost: 5, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: nurRestartAbilityId,
            kind: 'forced_trigger',
            printedClause: '残留：当你即将战败时，关闭此牌和场上所有的非残留攻击，然后将所有玩家从桌面移除游戏并从准备阶段开始重新进行本回合。',
            activation: { trigger: 'before_controller_loses_battle', requiresSourceState: 'active' },
            lifecycle: { duration: 'while_active', starts: 'immediate', cleanup: 'remain_active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'restart_round_from_preparation' }],
            ruleModifiers: [],
            limit: { type: 'per_game', uses: 1, scope: 'this_card' },
            visibility: { revealTiming: 'on_use_declared' },
          },
        ],
      },
      {
        id: 'fixture.p1.basic',
        name: '非残留基础攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 0, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.opp.strong',
        name: '对手强力非残留技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 3, basePower: 8 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.opp.weak',
        name: '对手弱基础攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.opp.residual',
        name: '对手残留技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 2, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: 'fixture.opp.residual.stay',
            kind: 'residual',
            printedClause: '残留。',
            activation: {},
            lifecycle: { duration: 'while_active', starts: 'immediate', cleanup: 'remain_active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [],
          },
        ],
      },
    ],
  };
}

function setup(p1Loses = true) {
  const session = rules.createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261127,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeNurseryArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach((p, idx) => {
    p.locationId = idx < 2 ? 'miyama_town' : 'shinto';
    p.vp = 0;
  });

  state.cards = [
    { instanceId: 'c-nur-s1', definitionId: nurS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'c-p1-basic', definitionId: 'fixture.p1.basic', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'c-p2-atk', definitionId: p1Loses ? 'fixture.opp.strong' : 'fixture.opp.weak', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    ...(p1Loses ? [{ instanceId: 'c-p2-residual', definitionId: 'fixture.opp.residual', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area' as const, visibility: { scope: 'public' as const } }] : []),
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  for (const c of state.cards) {
    state.abilityRuntime!.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
  }
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('A-NUR-S1-RESTART: Nursery Rhyme S1 restart round from preparation before losing battle', () => {
  it('intercepts defeat before scoring, closes source and all non-residual attacks, keeps other residual cards, removes all players from board, restarts round 1 at preparation, resets per_round usage while preserving per_game limit, allows re-running battle in restarted round 1, and survives restore', () => {
    const { session, state } = setup(true);
    // Seed a per_round usage key (B2) and an unrelated per_game key to verify restart resets only per_round
    state.abilityRuntime!.abilityUsage['c-p2-atk:some-ability:round:1'] = 1;
    state.abilityRuntime!.abilityUsage['c-p2-atk:some-per-game-ability'] = 1;
    state.abilityRuntime!.movementDistanceThisRound.p1 = 2;

    // Run real MatchSession battle resolution
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();

    // Round restarted at round 1 preparation without awarding battle VP
    expect(state.round.roundNumber).toBe(1);
    expect(state.round.activePhase).toBe('preparation');
    expect(state.players[1]!.vp).toBe(0);
    expect(state.battleResults).toEqual([]);

    // B2 & F1: per_round key cleared, per_game keys preserved, movementDistance reset
    expect(state.abilityRuntime!.abilityUsage['c-p2-atk:some-ability:round:1']).toBeUndefined();
    expect(state.abilityRuntime!.abilityUsage['c-p2-atk:some-per-game-ability']).toBe(1);
    expect(state.abilityRuntime!.abilityUsage[`c-nur-s1:${nurRestartAbilityId}`]).toBe(1);
    expect(state.abilityRuntime!.movementDistanceThisRound).toEqual({});

    // All players removed from board
    expect(state.players.every(p => p.locationId === undefined)).toBe(true);

    // Source sc-nursery-1 closed to skill; non-residual attacks closed/discarded; other residual card stays active
    expect(state.cards.find(c => c.instanceId === 'c-nur-s1')!.zone).toBe('skill');
    expect(state.abilityRuntime!.cardState['c-nur-s1']?.active).toBe(false);
    expect(state.cards.find(c => c.instanceId === 'c-p1-basic')!.zone).toBe('discard');
    expect(state.cards.find(c => c.instanceId === 'c-p2-atk')!.zone).toBe('skill');
    expect(state.cards.find(c => c.instanceId === 'c-p2-residual')!.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['c-p2-residual']?.active).toBe(true);
    expect(state.abilityRuntime!.events.some(e => e.type === 'round_restarted_from_preparation' && e.sourceCardId === 'c-nur-s1')).toBe(true);

    // Restore roundtrip succeeds cleanly after round restart
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(restored.state.round.roundNumber).toBe(1);
    expect(restored.state.round.activePhase).toBe('preparation');

    // B1: Re-entering and resolving battle at miyama_town in the restarted round 1 actually resolves & awards VP!
    restored.state.players[0]!.locationId = 'miyama_town';
    restored.state.players[1]!.locationId = 'miyama_town';
    restored.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
    (restored as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(restored.state.players[1]!.vp).toBeGreaterThan(0);
  });

  it('does not restart when controller wins the battle', () => {
    const { session, state } = setup(false);

    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();

    expect(state.abilityRuntime!.events.some(e => e.type === 'round_restarted_from_preparation')).toBe(false);
    expect(state.players[0]!.vp).toBeGreaterThan(0);
  });

  it('rejects restart_round_from_preparation when paired with unsupported trigger or extra unknown field in loader', () => {
    const badTrigger = makeNurseryArchive();
    badTrigger.cards[0]!.abilities[0]!.activation = { trigger: 'on_card_played', requiresSourceState: 'active' };
    expect(rules.loadAuthoringJson(badTrigger).report.length).toBeGreaterThan(0);

    const badField = makeNurseryArchive();
    (badField.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).amount = 1;
    expect(rules.loadAuthoringJson(badField).report.length).toBeGreaterThan(0);
  });
});

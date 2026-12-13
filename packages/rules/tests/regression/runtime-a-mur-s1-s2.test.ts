import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const murS1Id = 'servant.muramasa.skill.sc-muramasa-1';
const murS2Id = 'servant.muramasa.skill.sc-muramasa-2';
const counterKey = 'muramasa_tameshigiri_power';

function makeMuramasaArchive() {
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
    id: 'servant.muramasa.s1-s2.fixture',
    name: 'Muramasa S1/S2 Fixture',
    class: 'Saber',
    cards: [
      {
        id: murS1Id,
        name: '无元剑制',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.muramasa' },
        printedText: '【真名解放】 <每局游戏限一次> 此牌不能同其他牌一起打出，是你本回合打出唯一的一张牌。X等于你本局游戏中通过【试斩】移除的所有牌的基本威力之和。',
        cardFace: {
          typeLabel: '宝具',
          attributes: ['力量', '宝具'],
          cost: 6,
          basePower: { op: 'var', var: `controller.counter.${counterKey}` },
        },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [{ type: 'sole_play_this_round' }],
        abilities: [
          {
            ...common,
            id: `${murS1Id}.per-game-limit`,
            kind: 'declaration_reveal',
            printedClause: '【真名解放】 <每局游戏限一次>',
            activation: { trigger: 'on_use_declared', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [],
            limit: { type: 'per_game', uses: 1, scope: 'this_card' },
            visibility: { revealTiming: 'on_use_declared' },
          },
        ],
      },
      {
        id: murS2Id,
        name: '试斩',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.muramasa' },
        printedText: '【真名解放】 战斗阶段：将至多3张手牌移除游戏，此牌获得移除牌基本威力之和的威力。',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 2, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${murS2Id}.tameshigiri`,
            kind: 'phase_action',
            printedClause: '战斗阶段：将至多3张手牌移除游戏，此牌获得移除牌基本威力之和的威力。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'removed_hand',
                type: 'card_instance',
                scope: { zone: 'hand', owner: 'controller', controller: 'self' },
                count: { min: 0, max: 3 },
              },
            ],
            effects: [
              {
                type: 'remove_selected_cards_and_accumulate_base_power',
                target: 'removed_hand',
                counterKey,
                grantSourcePower: true,
              },
            ],
            ruleModifiers: [],
            visibility: { revealTiming: 'on_use_declared' },
          },
        ],
      },
      {
        id: 'fixture.basic.p2',
        name: '基础2',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.basic.p3',
        name: '基础3',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 0, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.basic.p4',
        name: '基础4',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 0, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup() {
  const session = rules.createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261127,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeMuramasaArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach((p, idx) => {
    p.locationId = idx < 2 ? 'miyama_town' : 'shinto';
    p.mana = 10;
  });

  state.cards = [
    { instanceId: 'c-mur-s1', definitionId: murS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'c-mur-s2', definitionId: murS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'c-h1', definitionId: 'fixture.basic.p2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'c-h2', definitionId: 'fixture.basic.p3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'c-h3', definitionId: 'fixture.basic.p4', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'c-h4', definitionId: 'fixture.basic.p2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.abilityRuntime!.cardState['c-mur-s2'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 2, revealedByFaceUpPlay: true };
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('A-MUR-S1-S2: Muramasa S2 Tameshigiri remove+accumulate X & S1 Tsumukari Muramasa sole play + dynamic X power', () => {
  it('removes up to 3 hand cards, boosts S2 by sum of basePower, accumulates across rounds, powers S1 via controller.counter.<key>, and survives restore', () => {
    const { session, state } = setup();

    // Before Tameshigiri: S1 basePower X = 0
    expect(rules.calculateCardPower(state, 'c-mur-s1').value).toBe(0);

    // Round 1 combat: activate S2 Tameshigiri, choose c-h1 (2) + c-h3 (4) => +6 power (S2: 3 + 6 = 9), counter = 6
    const act1 = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-mur-s2', abilityId: `${murS2Id}.tameshigiri` });
    expect(act1.ok, JSON.stringify(act1.rejection)).toBe(true);
    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(d1).toBeDefined();
    const pick1 = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['c-h1', 'c-h3'] });
    expect(pick1.ok, JSON.stringify(pick1.rejection)).toBe(true);

    expect(state.cards.find(c => c.instanceId === 'c-h1')!.zone).toBe('removed_from_game');
    expect(state.cards.find(c => c.instanceId === 'c-h3')!.zone).toBe('removed_from_game');
    expect(rules.calculateCardPower(state, 'c-mur-s2').value).toBe(9);
    expect(rules.calculateCardPower(state, 'c-mur-s1').value).toBe(6);

    // Restore roundtrip preserves accumulated counter
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    const state2 = restored.state;
    expect(rules.calculateCardPower(state2, 'c-mur-s1').value).toBe(6);

    // Round 2 combat: activate S2 again, remove c-h2 (3) => S2: 3 + 3 = 6, cumulative counter = 9 => S1 power = 9
    rules.advanceAbilityPhase(state2, 'action', 2);
    rules.advanceAbilityPhase(state2, 'battle', 2);
    state2.round = { roundNumber: 2, activePhase: 'battle', prioritySeat: 1 };
    state2.abilityRuntime!.cardState['c-mur-s2'] = { active: true, faceDown: false, playedRound: 2, paidManaOnPlay: 2, revealedByFaceUpPlay: true };

    const act2 = restored.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-mur-s2', abilityId: `${murS2Id}.tameshigiri` });
    expect(act2.ok, JSON.stringify(act2.rejection)).toBe(true);
    const d2 = state2.abilityRuntime!.pendingDecision!;
    const pick2 = restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d2.id, selectedIds: ['c-h2'] });
    expect(pick2.ok, JSON.stringify(pick2.rejection)).toBe(true);

    expect(rules.calculateCardPower(state2, 'c-mur-s2').value).toBe(6);
    expect(rules.calculateCardPower(state2, 'c-mur-s1').value).toBe(9);
  });

  it('enforces sole_play_this_round on S1: rejects simultaneous play with another card, rejects after another play, and blocks subsequent plays after S1', () => {
    const { session, state } = setup();
    rules.advanceAbilityPhase(state, 'action', 2);
    state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 2, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    state.cards.find(c => c.instanceId === 'c-mur-s2')!.zone = 'skill';
    state.abilityRuntime!.cardState['c-mur-s2']!.active = false;

    // 1. Simultaneous batch [S1, c-h1] is rejected via stage_attack_card
    const s1Stage = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-mur-s1' });
    expect(s1Stage.ok, JSON.stringify(s1Stage.rejection)).toBe(true);
    const h1WithS1 = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-h1' });
    expect(h1WithS1.ok).toBe(false);

    // 2. Confirming S1 alone succeeds
    const confirmS1 = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(confirmS1.ok, JSON.stringify(confirmS1.rejection)).toBe(true);
    expect(state.cards.find(c => c.instanceId === 'c-mur-s1')!.zone).toBe('attack_area');

    // 3. Playing any other card later in the same round after S1 is rejected even if regularPlay is still pending (F1)
    state.modeState = { actionTurns: { version: 1, round: 2, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    const afterS1Attempt = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-h1' });
    expect(afterS1Attempt.ok).toBe(false);
    expect(afterS1Attempt.rejection?.code).toBe('sole_play_this_round_active');

    // 4. Playing S1 alone succeeds even when hand.length <= 2 (mandatory hand-card path, B1)
    const lowHand = setup();
    rules.advanceAbilityPhase(lowHand.state, 'action', 2);
    lowHand.state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1 };
    lowHand.state.modeState = { actionTurns: { version: 1, round: 2, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    lowHand.state.cards.find(c => c.instanceId === 'c-mur-s2')!.zone = 'skill';
    lowHand.state.abilityRuntime!.cardState['c-mur-s2']!.active = false;
    lowHand.state.cards = lowHand.state.cards.filter(c => !['c-h3', 'c-h4'].includes(c.instanceId));
    expect(lowHand.state.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'hand').length).toBe(2);
    const lowHandStage = lowHand.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-mur-s1' });
    expect(lowHandStage.ok, JSON.stringify(lowHandStage.rejection)).toBe(true);
    const lowHandConfirm = lowHand.session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(lowHandConfirm.ok, JSON.stringify(lowHandConfirm.rejection)).toBe(true);
    expect(lowHand.state.cards.find(c => c.instanceId === 'c-mur-s1')!.zone).toBe('attack_area');

    // 5. In a fresh round, playing c-h1 + c-h2 first blocks playing S1 in that same round
    const fresh = setup();
    rules.advanceAbilityPhase(fresh.state, 'action', 2);
    fresh.state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1 };
    fresh.state.modeState = { actionTurns: { version: 1, round: 2, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    fresh.state.cards.find(c => c.instanceId === 'c-mur-s2')!.zone = 'skill';
    fresh.state.abilityRuntime!.cardState['c-mur-s2']!.active = false;
    expect(fresh.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-h1' }).ok).toBe(true);
    expect(fresh.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-h2' }).ok).toBe(true);
    expect(fresh.session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(rules.getLegalActions(fresh.state, 'p1').some(a => (a.type === 'play_card' || a.type === 'stage_attack_card') && a.cardInstanceId === 'c-mur-s1')).toBe(false);
  });

  it('rejects malformed remove_selected_cards_and_accumulate_base_power in loader', () => {
    const bad = makeMuramasaArchive();
    (bad.cards[1]!.abilities[0]!.effects[0] as Record<string, unknown>).counterKey = '';
    expect(rules.loadAuthoringJson(bad).report.length).toBeGreaterThan(0);
  });
});

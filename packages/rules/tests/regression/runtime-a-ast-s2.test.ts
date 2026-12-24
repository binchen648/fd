import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const astS2Id = 'servant.astolfo.skill.sc-astolfo-2';
const astAbilityId = `${astS2Id}.combat-close-or-pay`;

function makeAstolfoS2Archive() {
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
    id: 'servant.astolfo.s2.fixture',
    name: 'Astolfo S2 Fixture',
    class: 'Rider',
    cards: [
      {
        id: astS2Id,
        name: '一碰就倒！',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.astolfo' },
        printedText: '战斗阶段：将所有与你交战对手的力量和迅捷属性的攻击关闭。每张受此影响的牌，其持有者可以获得其魔力消耗+1的魔力或花费3点魔力防止关闭。',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 4, basePower: 6 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: astAbilityId,
            kind: 'phase_action',
            printedClause: '战斗阶段：将所有与你交战对手的力量和迅捷属性的攻击关闭。每张受此影响的牌，其持有者可以获得其魔力消耗+1的魔力或花费3点魔力防止关闭。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [
              {
                type: 'close_engaged_opponent_attacks_with_pay_or_refund',
                attributes: ['力量', '迅捷'],
                preventManaCost: 3,
                refundManaBonus: 1,
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.opp.str.cost2',
        name: '2费力量攻击',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 2, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.opp.qck.cost4',
        name: '4费迅捷攻击',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 4, basePower: 6 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.opp.mag.cost3',
        name: '3费魔术攻击',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 3, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup(p2Mana = 5, p3Mana = 1) {
  const session = rules.createMatchSession({
    startingMasterIds: referenceSevenMasters,
    startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeAstolfoS2Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach((p, idx) => {
    p.locationId = idx < 3 ? 'miyama_town' : 'shinto';
    p.mana = 5;
  });
  state.players[1]!.mana = p2Mana;
  state.players[2]!.mana = p3Mana;

  state.cards = [
    { instanceId: 'ast-s2', definitionId: astS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p2-str', definitionId: 'fixture.opp.str.cost2', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p2-mag', definitionId: 'fixture.opp.mag.cost3', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p3-qck', definitionId: 'fixture.opp.qck.cost4', ownerPlayerId: 'p3', controllerPlayerId: 'p3', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p4-str-other', definitionId: 'fixture.opp.str.cost2', ownerPlayerId: 'p4', controllerPlayerId: 'p4', zone: 'attack_area', visibility: { scope: 'public' } },
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  for (const c of state.cards) {
    state.abilityRuntime!.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: 1 };
  }
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('A-AST-S2-01: Astolfo S2 per-card opponent binary choice (close+refund manaCost+1 OR pay 3 mana to prevent)', () => {
  it('queues only engaged opponents 力量/迅捷 attacks, lets p2 pay 3 mana to prevent close, survives mid-queue restore, and forces close+refund for p3 with <3 mana', () => {
    const { session, state } = setup(5, 1);

    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'ast-s2', abilityId: astAbilityId });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // First decision is for p2's p2-str (p2 has 5 mana >= 3 -> both options available)
    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(d1.controllerId).toBe('p2');
    expect(d1.interaction?.kind).toBe('close_or_pay_choice_v1');
    expect(d1.candidates).toEqual(['close_and_refund', 'pay_to_prevent']);

    // p1 cannot answer p2's decision
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['close_and_refund'] }).ok).toBe(false);

    // p2 pays 3 mana to prevent close -> p2-str stays active, p2 mana 5 -> 2
    const r1 = session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: d1.id, selectedIds: ['pay_to_prevent'] });
    expect(r1.ok, JSON.stringify(r1.rejection)).toBe(true);
    expect(state.players[1]!.mana).toBe(2);
    expect(state.cards.find(c => c.instanceId === 'p2-str')?.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['p2-str']?.active).toBe(true);

    // Next decision is for p3's p3-qck (p3 has 1 mana < 3 -> ONLY close_and_refund available!)
    // Verify mid-queue restore roundtrip works cleanly!
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    const d2 = restored.state.abilityRuntime!.pendingDecision!;
    expect(d2.controllerId).toBe('p3');
    expect(d2.candidates).toEqual(['close_and_refund']);

    // Submitting pay_to_prevent when mana < 3 is rejected atomically
    expect(restored.dispatchPlayerAction('p3', { type: 'choose_target', decisionId: d2.id, selectedIds: ['pay_to_prevent'] }).ok).toBe(false);

    // p3 closes p3-qck (cost 4) and gains 4 + 1 = 5 mana (1 -> 6)
    const r2 = restored.dispatchPlayerAction('p3', { type: 'choose_target', decisionId: d2.id, selectedIds: ['close_and_refund'] });
    expect(r2.ok, JSON.stringify(r2.rejection)).toBe(true);
    expect(restored.state.cards.find(c => c.instanceId === 'p3-qck')?.zone).toBe('skill');
    expect(restored.state.abilityRuntime!.cardState['p3-qck']?.active).toBe(false);
    expect(restored.state.players[2]!.mana).toBe(6);

    // Queue complete; p2-mag (魔术) and p4-str-other (different battlefield) were untouched
    expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(restored.state.abilityRuntime!.pendingCloseOrPayChoices).toBeUndefined();
    expect(restored.state.cards.find(c => c.instanceId === 'p2-mag')?.zone).toBe('attack_area');
    expect(restored.state.cards.find(c => c.instanceId === 'p4-str-other')?.zone).toBe('attack_area');
  });

  it('rejects malformed close_engaged_opponent_attacks_with_pay_or_refund in loader', () => {
    const bad = makeAstolfoS2Archive();
    (bad.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).attributes = [];
    expect(rules.loadAuthoringJson(bad).report.length).toBeGreaterThan(0);
  });

  it('rejects stale close_or_pay_choice_v1 payment without deducting mana if target left attack_area', () => {
    const session = rules.createMatchSession({
      startingMasterIds: referenceSevenMasters,
      startingServantIds: referenceSevenServants,
      restorePackKind: 'trusted_authoring_fixture',
      seed: 20261126,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2', 'p3'],
    });
    const state = session.state;
    const loaded = rules.loadAuthoringJson(makeAstolfoS2Archive());
    expect(loaded.report).toEqual([]);
    const basePack = state.abilityRuntime!.pack;
    state.players.forEach((p, idx) => {
      p.locationId = idx < 3 ? 'miyama_town' : 'shinto';
      p.mana = idx === 1 ? 5 : 1;
    });
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
    state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
    state.cards = [
      { instanceId: 'ast-s2', definitionId: astS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'p2-str', definitionId: 'fixture.opp.str.cost2', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    state.abilityRuntime!.cardState['ast-s2'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['p2-str'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };

    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'ast-s2', abilityId: astAbilityId }).ok).toBe(true);
    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(d1.controllerId).toBe('p2');

    // Target card leaves attack_area before p2 submits pay_to_prevent
    state.cards.find(c => c.instanceId === 'p2-str')!.zone = 'discard';
    const stalePay = session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: d1.id, selectedIds: ['pay_to_prevent'] });
    expect(stalePay.ok).toBe(false);
    expect(state.players[1]!.mana).toBe(5);
  });
});

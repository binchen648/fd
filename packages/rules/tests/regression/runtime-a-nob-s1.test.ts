import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const nobS1Id = 'servant.nobunaga.skill.sc-nobunaga-1';

function makeNobS1Archive() {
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
    id: 'servant.nobunaga.s1.fixture',
    name: 'Nobunaga S1 Demon King of the Sixth Heaven Fixture',
    class: 'Avenger',
    cards: [
      {
        id: nobS1Id,
        name: '第六天魔王波旬',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.nobunaga' },
        printedText: '地狱之火-残留：准备阶段，你需花费2点魔力，否则关闭此牌。每当一名玩家【败北】或淘汰时，此牌+1威力直至游戏结束（至多+7）。\n亵渎-战斗阶段：令你战斗中所有控制【幸运】的玩家【败北】，然后关闭他们的所有【幸运】。',
        cardFace: { typeLabel: '宝具', attributes: ['宝具'], cost: 4, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${nobS1Id}.hellfire-upkeep`,
            kind: 'forced_trigger',
            printedClause: '地狱之火-残留：准备阶段，你需花费2点魔力，否则关闭此牌。',
            activation: { trigger: 'round_start', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'optional_pay_mana_or_close_source', manaCost: 2 }],
            ruleModifiers: [],
          },
          {
            ...common,
            id: `${nobS1Id}.hellfire-growth`,
            kind: 'forced_trigger',
            printedClause: '每当一名玩家【败北】或淘汰时，此牌+1威力直至游戏结束（至多+7）。',
            activation: { trigger: 'on_any_player_defeated_or_eliminated', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'increment_source_permanent_power', amount: 1, maxBonus: 7 }],
            ruleModifiers: [],
          },
          {
            ...common,
            id: `${nobS1Id}.blasphemy`,
            kind: 'phase_action',
            printedClause: '亵渎-战斗阶段：令你战斗中所有控制【幸运】的玩家【败北】，然后关闭他们的所有【幸运】。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'defeat_and_close_attribute_controllers_at_battlefield', attribute: '幸运' }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.luck.basic',
        name: '幸运基础',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '幸运', attributes: ['幸运'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: 'fixture.luck.basic.immune',
            kind: 'passive',
            printedClause: '免疫败北',
            activation: { trigger: 'while_active', requiresSourceState: 'active' },
            lifecycle: { duration: 'while_card_active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [{ rule: 'immune_to_defeat', operation: 'add', value: true, scope: { subject: 'controller' } }],
          },
        ],
      },
      {
        id: 'fixture.str.basic',
        name: '力量基础',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 4 },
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
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeNobS1Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;
  const prevRev = state.abilityRuntime!.revision;
  state.players.forEach((p, idx) => {
    p.locationId = idx < 3 ? 'miyama_town' : 'shinto';
    p.mana = 5;
    p.vp = 3;
  });
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.abilityRuntime!.revision = prevRev;
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('A-NOB-S1-01: Nobunaga S1 permanent power cap +7, defeat+close Luck controllers, and voluntary upkeep close', () => {
  it('increments permanent power on any player defeated/eliminated up to +7, persists across rounds and restore', () => {
    const { session, state } = setup();
    state.cards = [
      { instanceId: 'c-nob-s1', definitionId: nobS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    state.abilityRuntime!.cardState['c-nob-s1'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };

    // Real battle defeat via after_battle_result_determined triggers on_any_player_defeated_or_eliminated
    rules.processAbilityEvent(state, {
      id: 'battle-res:1:miyama',
      type: 'after_battle_result_determined',
      battleResult: {
        id: 'br-1',
        round: 1,
        battlefieldId: 'miyama_town',
        participants: [
          { playerId: 'p1', basePower: 10, environmentalPower: 0, totalPower: 10 },
          { playerId: 'p2', basePower: 2, environmentalPower: 0, totalPower: 2 },
        ],
        winners: ['p1'],
        loserIds: ['p2'],
        victoryPointsAwarded: { p1: 2 },
      },
    });
    expect(state.abilityRuntime!.cardState['c-nob-s1']!.permanentPowerBonus).toBe(1);

    for (let i = 2; i <= 9; i += 1) {
      rules.processAbilityEvent(state, { id: `defeat-ev:${i}`, type: 'on_any_player_defeated_or_eliminated', playerId: `p${(i % 6) + 2}` });
    }
    expect(state.abilityRuntime!.cardState['c-nob-s1']!.permanentPowerBonus).toBe(7);
    expect(rules.calculateCardPower(state, 'c-nob-s1').value).toBe(11); // 4 base + 7 permanent

    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.abilityRuntime!.cardState['c-nob-s1']!.permanentPowerBonus).toBe(7);
    expect(rules.calculateCardPower(restored.state, 'c-nob-s1').value).toBe(11);
  });

  it('Blasphemy closes all Luck cards of players at battlefield and defeats them (bypassing Luck own immunity), leaving non-Luck players untouched', () => {
    const { session, state } = setup();
    state.cards = [
      { instanceId: 'c-nob-s1', definitionId: nobS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-p2-luck', definitionId: 'fixture.luck.basic', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-p3-str', definitionId: 'fixture.str.basic', ownerPlayerId: 'p3', controllerPlayerId: 'p3', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    state.abilityRuntime!.cardState['c-nob-s1'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-p2-luck'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-p3-str'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };

    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-nob-s1',
      abilityId: `${nobS1Id}.blasphemy`,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    expect(state.abilityRuntime!.cardState['c-p2-luck']!.active).toBe(false);
    expect(state.abilityRuntime!.cardState['c-p3-str']!.active).toBe(true);
    expect((state.abilityRuntime!.effectDefeats ?? []).flatMap(d => d.targetPlayerIds)).toEqual(['p2']);

    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect((restored.state.abilityRuntime!.effectDefeats ?? []).flatMap(d => d.targetPlayerIds)).toEqual(['p2']);
  });

  it('upkeep allows controller with >= 2 mana to voluntarily decline and close source (and auto-closes when mana < 2)', () => {
    // Voluntary decline when mana >= 2 (with restore mid-choice)
    const s1 = setup();
    s1.state.cards = [
      { instanceId: 'c-nob-s1', definitionId: nobS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    s1.state.abilityRuntime!.cardState['c-nob-s1'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    rules.processAbilityEvent(s1.state, { id: 'rs:2', type: 'round_start' });
    const d1 = s1.state.abilityRuntime!.pendingDecision!;
    expect(d1.interaction?.kind).toBe('upkeep_pay_or_close_v1');
    const restored1 = rules.restoreMatchSession(JSON.parse(JSON.stringify(s1.session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    // Wrong player cannot submit upkeep decision
    expect(restored1.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: d1.id, selectedIds: ['close'] }).ok).toBe(false);
    expect(restored1.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['close'] }).ok).toBe(true);
    expect(restored1.state.players[0]!.mana).toBe(5);
    expect(restored1.state.abilityRuntime!.cardState['c-nob-s1']!.active).toBe(false);

    // Voluntary pay keeps card active and spends 2 mana
    const s2 = setup();
    s2.state.cards = [
      { instanceId: 'c-nob-s1', definitionId: nobS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    s2.state.abilityRuntime!.cardState['c-nob-s1'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    rules.processAbilityEvent(s2.state, { id: 'rs:2b', type: 'round_start' });
    expect(s2.session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: s2.state.abilityRuntime!.pendingDecision!.id, selectedIds: ['pay'] }).ok).toBe(true);
    expect(s2.state.players[0]!.mana).toBe(3);
    expect(s2.state.abilityRuntime!.cardState['c-nob-s1']!.active).toBe(true);

    // Auto-close when mana < 2
    const s3 = setup();
    s3.state.players[0]!.mana = 1;
    s3.state.cards = [
      { instanceId: 'c-nob-s1', definitionId: nobS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    s3.state.abilityRuntime!.cardState['c-nob-s1'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    rules.processAbilityEvent(s3.state, { id: 'rs:2c', type: 'round_start' });
    expect(s3.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(s3.state.abilityRuntime!.cardState['c-nob-s1']!.active).toBe(false);
  });

  it('rejects malformed Nobunaga S1 effects in loader', () => {
    const bad1 = makeNobS1Archive();
    (bad1.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).manaCost = 0;
    expect(rules.loadAuthoringJson(bad1).report.length).toBeGreaterThan(0);

    const bad2 = makeNobS1Archive();
    (bad2.cards[0]!.abilities[1]!.effects[0] as Record<string, unknown>).maxBonus = 0;
    expect(rules.loadAuthoringJson(bad2).report.length).toBeGreaterThan(0);

    const bad3 = makeNobS1Archive();
    (bad3.cards[0]!.abilities[2]!.effects[0] as Record<string, unknown>).attribute = '';
    expect(rules.loadAuthoringJson(bad3).report.length).toBeGreaterThan(0);
  });
});

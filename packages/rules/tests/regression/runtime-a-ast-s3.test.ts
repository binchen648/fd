import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const astS3Id = 'servant.astolfo.skill.sc-astolfo-3';
const astS3AbilityId = `${astS3Id}.casseur-de-logistille`;

function makeAstolfoS3Archive() {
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
    id: 'servant.astolfo.s3.fixture',
    name: 'Astolfo S3 Fixture',
    class: 'Rider',
    cards: [
      {
        id: astS3Id,
        name: '破却宣言',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.astolfo' },
        printedText: '【真名解放】 破咒一击-战斗阶段：花费其魔力消耗，选择并关闭一张与你位于同一地点的技能牌。你可以令其他自愿的玩家帮助你花费魔力并令其获得1点战果（每名其他玩家最多花费1点）。',
        cardFace: { typeLabel: '特殊/宝具', attributes: ['特殊', '宝具'], cost: 4, basePower: 6 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: astS3AbilityId,
            kind: 'phase_action',
            printedClause: '破咒一击-战斗阶段：花费其魔力消耗，选择并关闭一张与你位于同一地点的技能牌。你可以令其他自愿的玩家帮助你花费魔力并令其获得1点战果（每名其他玩家最多花费1点）。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'same_loc_skill',
                type: 'card_instance',
                scope: { zone: 'attack_area', owner: 'any', controller: 'any' },
                constraints: [{ type: 'card_active' }],
                count: { min: 1, max: 1 },
              },
            ],
            effects: [
              {
                type: 'close_same_location_skill_with_volunteer_mana',
                target: 'same_loc_skill',
                maxHelperManaPerPlayer: 1,
                helperRewardVp: 1,
              },
            ],
            ruleModifiers: [],
            visibility: { revealTiming: 'on_use_declared' },
          },
        ],
      },
      {
        id: 'fixture.opp.skill.cost4',
        name: '对手4费技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 4, basePower: 7 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.opp.basic.cost0',
        name: '对手基础攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup(p1Mana = 2, p2Mana = 3, p3Mana = 3) {
  const session = rules.createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261127,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeAstolfoS3Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach((p, idx) => {
    p.locationId = idx < 2 ? 'miyama_town' : 'shinto';
    p.mana = idx === 0 ? p1Mana : idx === 1 ? p2Mana : idx === 2 ? p3Mana : 0;
    p.vp = 0;
  });

  state.cards = [
    { instanceId: 'c-ast-s3', definitionId: astS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'c-p2-skill', definitionId: 'fixture.opp.skill.cost4', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'c-p2-basic', definitionId: 'fixture.opp.basic.cost0', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'c-p3-skill', definitionId: 'fixture.opp.skill.cost4', ownerPlayerId: 'p3', controllerPlayerId: 'p3', zone: 'attack_area', visibility: { scope: 'public' } },
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  for (const c of state.cards) {
    state.abilityRuntime!.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
  }
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('A-AST-S3-01: Astolfo S3 Casseur de Logistille (close same-location skill with volunteer mana)', () => {
  it('filters to same-location skill cards, collects volunteer mana pledges across players with mid-queue restore, and atomically deducts mana, grants 1 VP per helper, and closes target', () => {
    const { session, state } = setup(2, 3, 3);

    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-ast-s3', abilityId: astS3AbilityId });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // Step 1: pick same-location skill card — excludes c-p2-basic (not skill) and c-p3-skill (different location)
    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(d1.candidates).toContain('c-p2-skill');
    expect(d1.candidates).not.toContain('c-p2-basic');
    expect(d1.candidates).not.toContain('c-p3-skill');

    const pickTarget = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['c-p2-skill'] });
    expect(pickTarget.ok, JSON.stringify(pickTarget.rejection)).toBe(true);

    // Step 2: p2 is asked to volunteer 1 mana for +1 VP
    const d2 = state.abilityRuntime!.pendingDecision!;
    expect(d2.controllerId).toBe('p2');
    expect(d2.interaction?.kind).toBe('volunteer_mana_choice_v1');
    expect(d2.candidates).toEqual(['decline', 'pay_1']);
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: d2.id, selectedIds: ['pay_1'] }).ok).toBe(true);

    // Mid-queue restore roundtrip before p3 answers!
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    const rState = restored.state;

    // Step 3: p3 is asked to volunteer 1 mana for +1 VP
    const d3 = rState.abilityRuntime!.pendingDecision!;
    expect(d3.controllerId).toBe('p3');
    expect(restored.dispatchPlayerAction('p3', { type: 'choose_target', decisionId: d3.id, selectedIds: ['pay_1'] }).ok).toBe(true);

    // Atomic settlement: totalCost 4 = p1 (2) + p2 (1) + p3 (1); p2 & p3 each gain 1 VP; c-p2-skill closed to skill!
    expect(rState.players[0]!.mana).toBe(0);
    expect(rState.players[1]!.mana).toBe(2);
    expect(rState.players[2]!.mana).toBe(2);
    expect(rState.players[1]!.vp).toBe(1);
    expect(rState.players[2]!.vp).toBe(1);
    expect(rState.cards.find(c => c.instanceId === 'c-p2-skill')!.zone).toBe('skill');
    expect(rState.abilityRuntime!.cardState['c-p2-skill']?.active).toBe(false);
    expect(rState.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(rState.abilityRuntime!.pendingVolunteerMana).toBeUndefined();
  });

  it('aborts atomically with zero mana/VP mutation if volunteers decline and controller lacks remaining mana', () => {
    const { session, state } = setup(2, 3, 3);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-ast-s3', abilityId: astS3AbilityId }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['c-p2-skill'] }).ok).toBe(true);

    // p2 pledges pay_1, p3 declines -> total available = 2 + 1 = 3 < 4 => atomic abort!
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['pay_1'] }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p3', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['decline'] }).ok).toBe(true);

    // Zero mana spent, zero VP granted, target remains active in attack_area!
    expect(state.players[0]!.mana).toBe(2);
    expect(state.players[1]!.mana).toBe(3);
    expect(state.players[1]!.vp).toBe(0);
    expect(state.cards.find(c => c.instanceId === 'c-p2-skill')!.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['c-p2-skill']?.active).toBe(true);
  });

  it('lets controller choose pay_alone when affordable without granting opponents VP (F2)', () => {
    const { session, state } = setup(5, 3, 3);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-ast-s3', abilityId: astS3AbilityId }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['c-p2-skill'] }).ok).toBe(true);

    const optIn = state.abilityRuntime!.pendingDecision!;
    expect(optIn.controllerId).toBe('p1');
    expect(optIn.candidates).toEqual(['pay_alone', 'ask_volunteers']);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: optIn.id, selectedIds: ['pay_alone'] }).ok).toBe(true);

    expect(state.players[0]!.mana).toBe(1);
    expect(state.players[1]!.mana).toBe(3);
    expect(state.players[1]!.vp).toBe(0);
    expect(state.cards.find(c => c.instanceId === 'c-p2-skill')!.zone).toBe('skill');
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
  });

  it('rejects malformed close_same_location_skill_with_volunteer_mana in loader (including maxHelperManaPerPlayer > 1, F1)', () => {
    const bad = makeAstolfoS3Archive();
    (bad.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).maxHelperManaPerPlayer = 2;
    expect(rules.loadAuthoringJson(bad).report.length).toBeGreaterThan(0);
  });

  it('rejects stale volunteer_mana_choice_v1 pledge without mutating mana if target left attack_area', () => {
    const { session, state } = setup(2, 3, 3);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-ast-s3', abilityId: astS3AbilityId }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['c-p2-skill'] }).ok).toBe(true);

    const d = state.abilityRuntime!.pendingDecision!;
    state.cards.find(c => c.instanceId === 'c-p2-skill')!.zone = 'skill';
    const stale = session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: d.id, selectedIds: ['pay_1'] });
    expect(stale.ok).toBe(false);
    expect(state.players[1]!.mana).toBe(3);
  });
});

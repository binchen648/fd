import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const barS1Id = 'servant.barghest.skill.sc-barghest-1';
const wildRuleAbilityId = `${barS1Id}.wild-rule`;
const oppActionAtkId = 'fixture.opp.action-atk';
const oppCombatAtkId = 'fixture.opp.combat-atk';
const oppPlainAtkId = 'fixture.opp.plain-atk';
const moveHelperId = 'fixture.move.any-location';

function makeBarghestS1Archive() {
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
    id: 'servant.barghest.s1.fixture',
    name: 'Barghest S1 Fixture',
    class: 'Saber',
    cards: [
      {
        id: barS1Id,
        name: '魔性束缚',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.barghest' },
        printedText: '故土难离-被动：你无法从魔术工房或深山町移动至新都，或是从新都移动至魔术工房或深山町。\n野性法则-战斗阶段：将与你位于同一战场的对手控制的，被使用了行动或战斗阶段能力的攻击威力设为0。',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 3, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${barS1Id}.homeland-bound`,
            kind: 'passive',
            printedClause: '故土难离-被动：你无法从魔术工房或深山町移动至新都，或是从新都移动至魔术工房或深山町。',
            activation: { trigger: 'while_active', requiresSourceState: 'active' },
            lifecycle: { duration: 'while_active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                id: `${barS1Id}.homeland-bound.mod`,
                operation: 'forbid',
                rule: 'movement.forbid_edges',
                scope: { subject: 'controller' },
                fromLocationIds: ['magic_workshop', 'miyama_town'],
                toLocationIds: ['shinto'],
                bidirectional: true,
                lifecycle: { duration: 'while_active' },
              },
            ],
          },
          {
            ...common,
            id: wildRuleAbilityId,
            kind: 'phase_action',
            printedClause: '野性法则-战斗阶段：将与你位于同一战场的对手控制的，被使用了行动或战斗阶段能力的攻击威力设为0。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                id: `${barS1Id}.wild-rule.mod`,
                type: 'combat_power_modifier',
                operation: 'set',
                rule: 'attack.currentPower',
                scope: {
                  controller: 'engaged_opponents_same_battlefield',
                  object: 'attack_card',
                  constraints: [{ type: 'card_used_ability_in_phase', phases: ['action', 'combat'] }],
                },
                value: 0,
                lifecycle: { duration: 'this_round' },
              },
            ],
          },
        ],
      },
      {
        id: oppActionAtkId,
        name: '对手行动能力攻击',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 7 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${oppActionAtkId}.act`,
            kind: 'phase_action',
            printedClause: '行动阶段：获得1点魔力。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: oppCombatAtkId,
        name: '对手战斗能力攻击',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 0, basePower: 6 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${oppCombatAtkId}.combat`,
            kind: 'phase_action',
            printedClause: '战斗阶段：获得1点魔力。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: oppPlainAtkId,
        name: '对手无能力攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: moveHelperId,
        name: '箭头移动测试卡',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '被动', attributes: [], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${moveHelperId}.arrow`,
            kind: 'phase_action',
            printedClause: '行动阶段：沿箭头移动至多1步。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'dest',
                type: 'location',
                count: { min: 1, max: 1 },
                constraints: [{ type: 'reachable_along_arrows', maxSteps: 1 }],
              },
            ],
            effects: [{ type: 'move_player', player: 'controller', to: 'dest' }],
            ruleModifiers: [],
          },
          {
            ...common,
            id: `${moveHelperId}.arrow2`,
            kind: 'phase_action',
            printedClause: '行动阶段：沿箭头移动至多2步。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'dest2',
                type: 'location',
                count: { min: 1, max: 1 },
                constraints: [{ type: 'reachable_along_arrows', maxSteps: 2 }],
              },
            ],
            effects: [{ type: 'move_player', player: 'controller', to: 'dest2' }],
            ruleModifiers: [],
          },
          {
            ...common,
            id: `${moveHelperId}.literal-shinto`,
            kind: 'phase_action',
            printedClause: '行动阶段：直接移动至新都。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'move_player', player: 'controller', to: 'shinto' }],
            ruleModifiers: [],
          },
        ],
      },
    ],
  };
}

function setup() {
  const session = rules.createMatchSession({
    startingMasterIds: ['master.darnic', 'master.iliya', 'master.shirou-emiya', 'master.akasha', 'master.caules-yggdmillennia', 'master.kiritsugu', 'master.caren'],
    startingServantIds: ['servant.achilles', 'servant.tomoe', 'servant.ereshkigal', 'servant.drake', 'servant.kintoki', 'servant.artoriac', 'servant.artoria-alt'],
    preserveRosterOrder: true,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeBarghestS1Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach(p => { p.locationId = 'recon'; p.mana = 10; });
  state.players[0]!.locationId = 'miyama_town';
  state.players[1]!.locationId = 'miyama_town';
  state.players[2]!.locationId = 'shinto';

  state.cards = [
    { instanceId: 'bar-s1', definitionId: barS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p1-arrow', definitionId: moveHelperId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'field', visibility: { scope: 'public' } },
    { instanceId: 'p2-act', definitionId: oppActionAtkId, ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p2-cbt', definitionId: oppCombatAtkId, ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p2-plain', definitionId: oppPlainAtkId, ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p3-act', definitionId: oppActionAtkId, ownerPlayerId: 'p3', controllerPlayerId: 'p3', zone: 'attack_area', visibility: { scope: 'public' } },
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  for (const id of ['bar-s1', 'p1-arrow', 'p2-act', 'p2-cbt', 'p2-plain', 'p3-act']) {
    state.abilityRuntime!.cardState[id] = { active: true, faceDown: false, playedRound: 1 };
  }
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: {} } };
  return { session, state };
}

describe('A-BAR-S1-01-02: Barghest S1 movement.forbid_edges & card_used_ability_in_phase', () => {
  it('blocks forbidden bidirectional edges for Barghest across normal_move and arrow movement without restricting opponents, and lifts when S1 closes', () => {
    const { session, state } = setup();
    // Unengage p1 at miyama_town by moving p2 to recon
    state.players[1]!.locationId = 'recon';

    // From miyama_town: shinto is forbidden for p1
    expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'normal_move' && a.locationId === 'shinto')).toBe(false);

    // Arrow movement (1-step AND 2-step) from miyama_town has 0 legal destinations (cannot hop through forbidden shinto edge)
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-arrow', abilityId: `${moveHelperId}.arrow` }).ok).toBe(false);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-arrow', abilityId: `${moveHelperId}.arrow2` }).ok).toBe(false);
    // Literal move_player to shinto is also rejected with no location mutation
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-arrow', abilityId: `${moveHelperId}.literal-shinto` }).ok).toBe(false);
    expect(state.players[0]!.locationId).toBe('miyama_town');

    // From magic_workshop: shinto is forbidden for p1, miyama_town is allowed (both normal_move and arrow movement)
    state.players[0]!.locationId = 'magic_workshop';
    expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'normal_move' && a.locationId === 'shinto')).toBe(false);
    expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'normal_move' && a.locationId === 'miyama_town')).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-arrow', abilityId: `${moveHelperId}.arrow` }).ok).toBe(true);
    const arrowDecision = state.abilityRuntime!.pendingDecision!;
    expect(arrowDecision.candidates).toContain('miyama_town');
    expect(arrowDecision.candidates).not.toContain('shinto');
    delete state.abilityRuntime!.pendingDecision;

    // From shinto (bidirectional): both miyama_town and magic_workshop are forbidden for p1
    state.players[0]!.locationId = 'shinto';
    state.players[2]!.locationId = 'recon';
    expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'normal_move' && a.locationId === 'miyama_town')).toBe(false);
    expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'normal_move' && a.locationId === 'magic_workshop')).toBe(false);

    // Opponent p2 at miyama_town is NOT restricted by p1's controller-scoped modifier
    state.players[1]!.locationId = 'miyama_town';
    state.round.prioritySeat = 2;
    expect(rules.getLegalActions(state, 'p2').some(a => a.type === 'normal_move' && a.locationId === 'shinto')).toBe(true);

    // When bar-s1 is inactive/closed, p1 CAN move from miyama_town to shinto
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'recon';
    state.abilityRuntime!.cardState['bar-s1']!.active = false;
    state.round.prioritySeat = 1;
    expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'normal_move' && a.locationId === 'shinto')).toBe(true);
  });

  it('sets same-battlefield opponent attacks that used an action or combat phase ability this round to 0 power while leaving unused and other-battlefield attacks intact, and survives restore', () => {
    const { session, state } = setup();

    // p2 uses action ability on p2-act; p3 uses action ability on p3-act (different battlefield)
    state.round.prioritySeat = 2;
    expect(session.dispatchPlayerAction('p2', { type: 'activate_ability', cardInstanceId: 'p2-act', abilityId: `${oppActionAtkId}.act` }).ok).toBe(true);
    state.round.prioritySeat = 3;
    expect(session.dispatchPlayerAction('p3', { type: 'activate_ability', cardInstanceId: 'p3-act', abilityId: `${oppActionAtkId}.act` }).ok).toBe(true);

    // Enter combat phase: p2 uses combat ability on p2-cbt; p1 activates Wild Rule
    state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 2 };
    expect(session.dispatchPlayerAction('p2', { type: 'activate_ability', cardInstanceId: 'p2-cbt', abilityId: `${oppCombatAtkId}.combat` }).ok).toBe(true);
    state.round.prioritySeat = 1;
    const wild = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bar-s1', abilityId: wildRuleAbilityId });
    expect(wild.ok, JSON.stringify(wild.rejection)).toBe(true);

    // Same-battlefield p2 attacks that used action/combat abilities -> 0; unused p2-plain -> 5; other-battlefield p3-act -> 7
    expect(rules.calculateCardPower(state, 'p2-act').value).toBe(0);
    expect(rules.calculateCardPower(state, 'p2-cbt').value).toBe(0);
    expect(rules.calculateCardPower(state, 'p2-plain').value).toBe(5);
    expect(rules.calculateCardPower(state, 'p3-act').value).toBe(7);

    // Restore roundtrip preserves Wild Rule zeroing
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(rules.calculateCardPower(restored.state, 'p2-act').value).toBe(0);
    expect(rules.calculateCardPower(restored.state, 'p2-cbt').value).toBe(0);
    expect(rules.calculateCardPower(restored.state, 'p2-plain').value).toBe(5);

    // Next round: round-1 usedAbilities no longer match in round 2
    state.round = { roundNumber: 2, activePhase: 'battle', prioritySeat: 1 };
    expect(rules.calculateCardPower(state, 'p2-act').value).toBe(7);
  });

  it('rejects malformed movement.forbid_edges and card_used_ability_in_phase shapes in loader', () => {
    const badEdge = makeBarghestS1Archive();
    (badEdge.cards[0]!.abilities[0]!.ruleModifiers[0] as unknown as Record<string, unknown>).toLocationIds = ['unknown_place'];
    expect(rules.loadAuthoringJson(badEdge).report.length).toBeGreaterThan(0);

    const badPhase = makeBarghestS1Archive();
    (badPhase.cards[0]!.abilities[1]!.ruleModifiers[0]!.scope as unknown as { constraints: Array<Record<string, unknown>> }).constraints[0]!.phases = ['action', 'action'];
    expect(rules.loadAuthoringJson(badPhase).report.length).toBeGreaterThan(0);
  });
});

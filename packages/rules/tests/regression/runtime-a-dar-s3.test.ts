import { describe, expect, it } from 'vitest';
import {
  createMatchSession,
  initializeAbilityRuntime,
  loadAuthoringJson,
  playAbilityCardBatch,
} from '../../src/index';
import * as rules from '../../src/ability/interpreter';
import { dissolveTemporaryAttacks, validTemporaryAttackState } from '../../src/ability/temporary-attacks';

const dariusS2Id = 'servant.darius.skill.sc-darius-2';
const dariusS3Id = 'servant.darius.skill.sc-darius-3';
const immortalId = 'servant.darius.skill.sc-darius-4';

function makeDariusArchive() {
  return {
    schemaVersion: 'fd-card-authoring-v1',
    archiveType: 'servant_skill_card_archive',
    id: 'servant.darius.fixture',
    name: 'Darius III Fixture',
    class: 'Berserker',
    cards: [
      {
        id: dariusS2Id,
        name: '巴比伦之门',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.darius' },
        printedText: '打开冥府之门-行动阶段：你控制的【不死兵】获得+1威力且于本回合不会被关闭。',
        cardFace: { typeLabel: '特殊/宝具', attributes: ['特殊', '宝具'], cost: 4, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: 'open-underworld-gate',
            kind: 'phase_action',
            printedClause: '行动阶段：你控制的【不死兵】获得+1威力且于本回合不会被关闭。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [{ type: 'source_active' }],
            targets: [],
            effects: [],
            cost: [],
            creates: [],
            ruleModifiers: [
              {
                id: 'undead-power-plus-one',
                operation: 'add',
                rule: 'card.currentPower',
                scope: { controller: 'self', constraints: [{ type: 'has_card_id', cardId: immortalId }] },
                value: 1,
                lifecycle: { duration: 'this_round' },
              },
              {
                id: 'undead-cannot-close',
                operation: 'forbid',
                rule: 'card_close',
                scope: { controller: 'self', constraints: [{ type: 'has_card_id', cardId: immortalId }] },
                lifecycle: { duration: 'this_round' },
              },
            ],
            lifecycle: { duration: 'this_round' },
            responseWindow: {},
            limit: { type: 'per_round', uses: 1, scope: 'this_card' },
            visibility: {},
            execution: { mode: 'automatic' },
          },
        ],
      },
      {
        id: dariusS3Id,
        name: '不死的万名骑兵',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.darius' },
        printedText: '【真名解放】行动阶段：创造并激活5张临时的，基本威力为2且为特殊属性的【不死兵】。',
        cardFace: { typeLabel: '特殊/宝具', attributes: ['特殊', '宝具'], cost: 4, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: 'sc-darius-3.summon-immortals',
            kind: 'phase_action',
            printedClause: '行动阶段：创造并激活5张临时的【不死兵】。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [
              {
                type: 'create_temporary_attack',
                count: 5,
                basePower: 2,
                attribute: '特殊',
                basic: false,
                cardId: immortalId,
                residual: true,
              },
            ],
            cost: [],
            creates: [],
            ruleModifiers: [],
            lifecycle: {},
            responseWindow: {},
            limit: { type: 'per_round', uses: 1, scope: 'this_card' },
            visibility: {},
            execution: { mode: 'automatic' },
          },
        ],
      },
      {
        id: immortalId,
        name: '不死兵',
        cardType: 'servant_attack',
        owner: { type: 'servant', id: 'servant.darius' },
        printedText: '残留。唯一：战斗阶段结束后，若你处于交战状态，关闭你一半数量的【不死兵】（向上取整）。',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: 'sc-darius-4.half-close-after-battle',
            kind: 'residual',
            printedClause: '残留。唯一：战斗阶段结束后，若你处于交战状态，关闭你一半数量的【不死兵】（向上取整）。',
            activation: { phase: 'combat', trigger: 'after_battle_ended', requiresSourceState: 'active' },
            conditions: [{ type: 'source_active' }, { type: 'controller_engaged_in_battle' }],
            targets: [],
            effects: [
              {
                type: 'close_cards',
                cardId: immortalId,
                ratio: 'half_ceil',
              },
            ],
            cost: [],
            creates: [],
            ruleModifiers: [],
            lifecycle: { duration: 'while_active', starts: 'immediate', cleanup: 'remain_active' },
            responseWindow: {},
            limit: { type: 'per_round', uses: 1, scope: 'definition' },
            visibility: {},
            execution: { mode: 'automatic' },
          },
        ],
      },
    ],
  };
}

function setup() {
  const session = createMatchSession({ restorePackKind: 'trusted_authoring_fixture', seed: 20261125, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'] });
  const state = session.state;
  const loaded = loadAuthoringJson(makeDariusArchive());
  expect(loaded.report).toEqual([]);
  const pack = state.abilityRuntime!.pack;
  state.players[0]!.mana = 12;
  state.players[0]!.locationId = 'miyama_town';
  state.players[1]!.mana = 10;
  state.players[1]!.locationId = 'miyama_town';
  state.cards = [
    { instanceId: 'dar-s2', definitionId: dariusS2Id, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'dar-s3', definitionId: dariusS3Id, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
  ];
  delete state.abilityRuntime;
  initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  state.modeState = {};
  playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'dar-s3' }]);
  return { session, state };
}

describe('A-DAR-S3-01: named residual temporary attacks (不死兵) and half_ceil close_cards', () => {
  it('creates 5 named residual temporary 【不死兵】, closes ceil(5/2)=3 once after engaged battle, persists remaining 2 across round_end, and passes restore validation', () => {
    const { session, state } = setup();
    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'dar-s3',
      abilityId: 'sc-darius-3.summon-immortals',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    const immortalsR1 = state.cards.filter(c => c.definitionId === immortalId && c.zone === 'attack_area');
    expect(immortalsR1).toHaveLength(5);
    expect(rules.calculateCardPower(state, immortalsR1[0]!.instanceId).value).toBe(2);

    // After engaged battle in round 1: 唯一 triggers once -> ceil(5/2) = 3 closed & dissolved -> 2 remain active
    state.round.activePhase = 'battle';
    rules.processAbilityEvent(state, {
      id: 'battle-end-r1',
      type: 'after_battle_ended',
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p1', 'p2'],
    });
    const afterBattleR1 = state.cards.filter(c => c.definitionId === immortalId && c.zone === 'attack_area' && state.abilityRuntime!.cardState[c.instanceId]?.active);
    expect(afterBattleR1).toHaveLength(2);

    // Survive round_end and round 2 transition
    state.round.activePhase = 'round_end';
    dissolveTemporaryAttacks(state);
    expect(state.cards.filter(c => c.definitionId === immortalId)).toHaveLength(2);
    state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1 };
    state.abilityRuntime!.attackPlayFacts = [];
    dissolveTemporaryAttacks(state);
    expect(state.cards.filter(c => c.definitionId === immortalId)).toHaveLength(2);
    expect(validTemporaryAttackState(state)).toBe(true);

    // Round 2 engaged battle: ceil(2/2) = 1 closed -> 1 remains active
    state.round.activePhase = 'battle';
    rules.processAbilityEvent(state, {
      id: 'battle-end-r2',
      type: 'after_battle_ended',
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p1', 'p2'],
    });
    const afterBattleR2 = state.cards.filter(c => c.definitionId === immortalId && c.zone === 'attack_area' && state.abilityRuntime!.cardState[c.instanceId]?.active);
    expect(afterBattleR2).toHaveLength(1);
  });

  it('does not close any 【不死兵】 after battle when controller was not engaged', () => {
    const { session, state } = setup();
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: 'dar-s3',
        abilityId: 'sc-darius-3.summon-immortals',
      }).ok,
    ).toBe(true);
    state.round.activePhase = 'battle';
    rules.processAbilityEvent(state, {
      id: 'battle-end-unengaged',
      type: 'after_battle_ended',
      battlefieldId: 'shinto',
      battleParticipantIds: ['p2', 'p3'],
    });
    expect(state.cards.filter(c => c.definitionId === immortalId && state.abilityRuntime!.cardState[c.instanceId]?.active)).toHaveLength(5);
  });

  it('does not close any 【不死兵】 when controller is alone at a battlefield (even if other players fought on another battlefield)', () => {
    const { session, state } = setup();
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'shinto';
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: 'dar-s3',
        abilityId: 'sc-darius-3.summon-immortals',
      }).ok,
    ).toBe(true);
    state.round.activePhase = 'battle';
    // Case 1: solo battlefield battleParticipantIds only contains p1.
    rules.processAbilityEvent(state, {
      id: 'battle-end-solo-1',
      type: 'after_battle_ended',
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p1'],
    });
    expect(state.cards.filter(c => c.definitionId === immortalId && state.abilityRuntime!.cardState[c.instanceId]?.active)).toHaveLength(5);

    // Case 2: full terminal event with battleOutcomes where p1 was solo at miyama_town while p2 & p3 engaged at shinto.
    rules.processAbilityEvent(state, {
      id: 'battle-phase:1:after_battle_ended',
      type: 'after_battle_ended',
      battlePhaseResolutionId: 'battle-phase:1',
      battleParticipantIds: ['p1', 'p2', 'p3'],
      battleOutcomes: [
        { battlefieldId: 'miyama_town', participantPlayerIds: ['p1'], winnerPlayerIds: ['p1'] },
        { battlefieldId: 'shinto', participantPlayerIds: ['p2', 'p3'], winnerPlayerIds: ['p2'] },
      ],
    });
    expect(state.cards.filter(c => c.definitionId === immortalId && state.abilityRuntime!.cardState[c.instanceId]?.active)).toHaveLength(5);
  });

  it('interacts with sc-darius-2 (巴比伦之门): has_card_id grants +1 power and card_close forbid prevents closing any 【不死兵】', () => {
    const { session, state } = setup();
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: 'dar-s3',
        abilityId: 'sc-darius-3.summon-immortals',
      }).ok,
    ).toBe(true);
    playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'dar-s2' }]);
    const gate = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'dar-s2',
      abilityId: 'open-underworld-gate',
    });
    expect(gate.ok, JSON.stringify(gate.rejection)).toBe(true);

    const immortals = state.cards.filter(c => c.definitionId === immortalId);
    expect(immortals).toHaveLength(5);
    expect(rules.calculateCardPower(state, immortals[0]!.instanceId).value).toBe(3);

    // Engaged battle end: card_close forbid protects all 5 【不死兵】
    state.round.activePhase = 'battle';
    rules.processAbilityEvent(state, {
      id: 'battle-end-protected',
      type: 'after_battle_ended',
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p1', 'p2'],
    });
    expect(state.cards.filter(c => c.definitionId === immortalId && state.abilityRuntime!.cardState[c.instanceId]?.active)).toHaveLength(5);
  });

  it('rejects malformed proportional close_cards ratio in loader', () => {
    const bad = makeDariusArchive();
    bad.cards[2]!.abilities[0]!.effects = [{ type: 'close_cards', cardId: immortalId, ratio: 'quarter' } as never];
    const loaded = loadAuthoringJson(bad);
    expect(loaded.report.length).toBeGreaterThan(0);
  });

  it('dissolves non-residual temporary attacks at round_end and rejects forged residual flag in validTemporaryAttackState', () => {
    const archive = makeDariusArchive();
    archive.cards[1]!.abilities[0]!.effects = [
      { type: 'create_temporary_attack', count: 1, basePower: 2, attribute: '特殊', basic: false },
    ];
    const session = createMatchSession({ restorePackKind: 'trusted_authoring_fixture', seed: 20261125, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'] });
    const state = session.state;
    const loaded = loadAuthoringJson(archive);
    expect(loaded.report).toEqual([]);
    const pack = state.abilityRuntime!.pack;
    state.players[0]!.mana = 12;
    state.players[0]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'dar-s3', definitionId: dariusS3Id, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
    state.modeState = {};
    playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'dar-s3' }]);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: 'dar-s3',
        abilityId: 'sc-darius-3.summon-immortals',
      }).ok,
    ).toBe(true);
    const temp = state.cards.find(c => c.generatedBy === 'dar-s3')!;
    expect(temp).toBeDefined();
    expect(validTemporaryAttackState(state)).toBe(true);

    // Forged residual: true on non-residual producer must be rejected
    state.abilityRuntime!.cardState[temp.instanceId]!.temporaryAttack!.residual = true;
    expect(validTemporaryAttackState(state)).toBe(false);
    delete state.abilityRuntime!.cardState[temp.instanceId]!.temporaryAttack!.residual;

    // Non-residual temporary attack still dissolves at round_end
    state.round.activePhase = 'round_end';
    dissolveTemporaryAttacks(state);
    expect(state.cards.some(c => c.instanceId === temp.instanceId)).toBe(false);
  });
});

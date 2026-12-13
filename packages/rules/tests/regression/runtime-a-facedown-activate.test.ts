import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const leoS3Id = 'servant.leonidas.skill.sc-leonidas-3';
const kotS2Id = 'servant.kotarou.skill.sc-kotarou-2';
const kotS3Id = 'servant.kotarou.skill.sc-kotarou-3';
const hijS3Id = 'servant.hijikata.skill.sc-hijikata-3';
const berserkerTokenId = 'card.x-berserker';

function makeFacedownArchive() {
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
    id: 'servant.facedown.family.fixture',
    name: 'Facedown Activate / Stratagem / Law Family Fixture',
    class: 'Assassin',
    cards: [
      {
        id: leoS3Id,
        name: '殿军的矜持',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.leonidas' },
        printedText: '战斗阶段：花费一张你控制的暗置攻击三倍消耗的魔力将其激活，你可以使用它的行动阶段能力。',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 3, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${leoS3Id}.activate-3x`,
            kind: 'phase_action',
            printedClause: '战斗阶段：花费一张你控制的暗置攻击三倍消耗的魔力将其激活，你可以使用它的行动阶段能力。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'facedown_own',
                type: 'card_instance',
                scope: { zone: 'attack_area', owner: 'controller', controller: 'self' },
                constraints: [{ type: 'card_face_down' }],
                count: { min: 1, max: 1 },
              },
            ],
            effects: [
              {
                type: 'activate_facedown_attack_in_combat',
                target: 'facedown_own',
                costMultiplier: 3,
                actionAbilityUses: 1,
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: kotS2Id,
        name: '不灭的混沌旅团',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.kotarou' },
        printedText: '草木皆兵-战斗阶段：花费2点魔力，激活你的一张暗置攻击，使用至多两次其【行动阶段】效果。',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 3, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${kotS2Id}.activate-2mana-2uses`,
            kind: 'phase_action',
            printedClause: '草木皆兵-战斗阶段：花费2点魔力，激活你的一张暗置攻击，使用至多两次其【行动阶段】效果。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'facedown_own',
                type: 'card_instance',
                scope: { zone: 'attack_area', owner: 'controller', controller: 'self' },
                constraints: [{ type: 'card_face_down' }],
                count: { min: 1, max: 1 },
              },
            ],
            effects: [
              {
                type: 'activate_facedown_attack_in_combat',
                target: 'facedown_own',
                fixedManaCost: 2,
                actionAbilityUses: 2,
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: kotS3Id,
        name: '破坏工作〔忍术〕',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.kotarou' },
        printedText: '战斗阶段：激活你战斗中所有的【策】，偷取所有【策】的威力（若没有【策】，视为0）低于你的【策】其他玩家的2点战果，然后弃置所有【策】。',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 3, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${kotS3Id}.settle-stratagems`,
            kind: 'phase_action',
            printedClause: '战斗阶段：激活你战斗中所有的【策】，偷取所有【策】的威力低于你的【策】其他玩家的2点战果，然后弃置所有【策】。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'settle_facedown_stratagems', stealVpAmount: 2 }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: hijS3Id,
        name: '局中法度',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hijikata' },
        printedText: '法度：和-被动：当你控制两张不具有相同属性的基础攻击时，违背此法度。被动：当你违背法度时，将记载该法度的技能牌移除游戏并将所有手牌替换为两张游戏外的力量属性3/7的【狂战士】。',
        cardFace: { typeLabel: '被动', attributes: ['特殊'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${hijS3Id}.law-of-harmony`,
            kind: 'forced_trigger',
            printedClause: '当你违背法度时，将记载该法度的技能牌移除游戏并将所有手牌替换为两张游戏外的力量属性3/7的【狂战士】。',
            activation: { trigger: 'after_controller_action_turn_ended' },
            conditions: [
              { type: 'source_card_in_zone', zone: 'skill' },
              { type: 'controller_has_two_distinct_attribute_basic_attacks' },
            ],
            targets: [],
            effects: [
              {
                type: 'remove_source_and_replace_hand_with_cards',
                cardId: berserkerTokenId,
                count: 2,
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: berserkerTokenId,
        name: '狂战士',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 3, basePower: 7 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.hidden.action.cost2',
        name: '暗置2费行动技攻击',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 2, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: 'fixture.hidden.action.cost2.gain-vp',
            kind: 'phase_action',
            printedClause: '行动阶段：获得1点战果。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_victory_points', player: 'controller', amount: 1 }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.basic.str.p5',
        name: '力量5',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.basic.qck.p3',
        name: '迅捷3',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 0, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup() {
  const session = rules.createMatchSession({ startingMasterIds: referenceSevenMasters,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261127,startingServantIds:['servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki','servant.gil','servant.saber'],
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeFacedownArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;
  state.players.forEach((p, idx) => {
    p.locationId = idx < 3 ? 'miyama_town' : 'shinto';
    p.mana = 10;
    p.vp = 3;
  });
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('A-FACEDOWN-ACTIVATE: Leonidas S3, Kotarou S2/S3, Hijikata S2/S3 primitives', () => {
  it('Leonidas S3 (3x cost, 1 use) & Kotarou S2 (2 mana, 2 uses): activate face-down attack in combat and allow action-phase ability in combat with restore roundtrip', () => {
    // Leonidas S3: 3x cost (3 * 2 = 6 mana), 1 action-ability use in combat
    const leo = setup();
    leo.state.cards = [
      { instanceId: 'c-leo-s3', definitionId: leoS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-fd', definitionId: 'fixture.hidden.action.cost2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    leo.state.abilityRuntime!.cardState['c-leo-s3'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    leo.state.abilityRuntime!.cardState['c-fd'] = { active: false, faceDown: true, playedRound: 1 };

    expect(leo.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-leo-s3', abilityId: `${leoS3Id}.activate-3x` }).ok).toBe(true);
    const d1 = leo.state.abilityRuntime!.pendingDecision!;
    expect(leo.session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['c-fd'] }).ok).toBe(true);

    // Paid 6 mana (10 -> 4), c-fd is now active face-up with facedownActivatedInCombatRound = 1
    expect(leo.state.players[0]!.mana).toBe(4);
    expect(leo.state.abilityRuntime!.cardState['c-fd']?.active).toBe(true);
    expect(leo.state.abilityRuntime!.cardState['c-fd']?.faceDown).toBe(false);
    expect(leo.state.abilityRuntime!.cardState['c-fd']?.facedownActivatedInCombatRound).toBe(1);

    // Restore roundtrip preserves combat activation permission
    const restoredLeo = rules.restoreMatchSession(JSON.parse(JSON.stringify(leo.session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    // Use c-fd's action-phase ability in combat: 1st use succeeds (vp 3 -> 4), 2nd use blocked
    const use1 = restoredLeo.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-fd', abilityId: 'fixture.hidden.action.cost2.gain-vp' });
    expect(use1.ok, JSON.stringify(use1.rejection)).toBe(true);
    expect(restoredLeo.state.players[0]!.vp).toBe(4);
    expect(restoredLeo.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-fd', abilityId: 'fixture.hidden.action.cost2.gain-vp' }).ok).toBe(false);

    // Kotarou S2: fixed 2 mana, 2 uses of action-phase ability in combat!
    const kot = setup();
    kot.state.cards = [
      { instanceId: 'c-kot-s2', definitionId: kotS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-fd', definitionId: 'fixture.hidden.action.cost2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    kot.state.abilityRuntime!.cardState['c-kot-s2'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    kot.state.abilityRuntime!.cardState['c-fd'] = { active: false, faceDown: true, playedRound: 1 };

    expect(kot.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-kot-s2', abilityId: `${kotS2Id}.activate-2mana-2uses` }).ok).toBe(true);
    expect(kot.session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: kot.state.abilityRuntime!.pendingDecision!.id, selectedIds: ['c-fd'] }).ok).toBe(true);
    expect(kot.state.players[0]!.mana).toBe(8);
    expect(kot.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-fd', abilityId: 'fixture.hidden.action.cost2.gain-vp' }).ok).toBe(true);
    expect(kot.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-fd', abilityId: 'fixture.hidden.action.cost2.gain-vp' }).ok).toBe(true);
    expect(kot.state.players[0]!.vp).toBe(5);
    expect(kot.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-fd', abilityId: 'fixture.hidden.action.cost2.gain-vp' }).ok).toBe(false);
  });

  it('Kotarou S3 settles native Stratagem selections only, steals up to 2 VP from each weaker local opponent, and discards local Stratagems', () => {
    const { session, state } = setup();
    const archive = JSON.parse(readFileSync('data/authoring/servants/servant.kotarou.playtest.json', 'utf8'));
    const loaded = rules.loadAuthoringJson(archive);
    expect(loaded.report).toEqual([]);
    state.abilityRuntime!.pack.cards[kotS3Id] = loaded.cards[kotS3Id]!;
    state.players[0]!.servantCardId = 'servant.kotarou';
    state.currentSituationModifiers = [];
    state.eventPlacements = [];
    state.modeState = {};
    state.players[0]!.vp = 0;
    state.players[1]!.vp = 3;
    state.players[2]!.vp = 1;
    state.players[3]!.vp = 5;
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };

    const hand = (instanceId: string, definitionId: string, playerId: string) =>
      ({ instanceId, definitionId, ownerPlayerId: playerId, controllerPlayerId: playerId, zone: 'hand' as const,
        visibility: { scope: 'owner_only' as const, ownerPlayerId: playerId } });
    state.cards = [
      { ...hand('c-kot-s3', kotS3Id, 'p1'), zone: 'skill' },
      hand('c-pair', 'fixture.basic.qck.p3', 'p1'),
      hand('c-p1-plan', 'fixture.basic.str.p5', 'p1'),
      hand('c-p1-spare', 'fixture.basic.qck.p3', 'p1'),
      hand('c-p2-plan', 'fixture.basic.qck.p3', 'p2'),
      hand('c-p3-pass', 'fixture.basic.qck.p3', 'p3'),
      hand('c-p4-plan', 'fixture.basic.qck.p3', 'p4'),
      { ...hand('c-ordinary-hidden', 'fixture.basic.str.p5', 'p2'), zone: 'attack_area' },
    ];
    state.abilityRuntime!.cardState['c-ordinary-hidden'] = { active: false, faceDown: true, playedRound: 1 };
    rules.initializeActionTurns(state);
    const act = (playerId: string, command: Parameters<typeof session.dispatchPlayerAction>[1]) => {
      const result = session.dispatchPlayerAction(playerId, command);
      expect(result.ok, JSON.stringify({ rejection: result.rejection, command, diagnostics: result.view.playDiagnostics })).toBe(true);
    };
    act('p1', { type: 'skip_normal_move' });
    act('p1', { type: 'stage_attack_card', cardInstanceId: 'c-kot-s3' });
    act('p1', { type: 'stage_attack_card', cardInstanceId: 'c-pair' });
    act('p1', { type: 'confirm_staged_attack' });
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
    act('p1', { type: 'activate_ability', cardInstanceId: 'c-kot-s3', abilityId: 'sc-kotarou-3.offer-stratagem' });
    for (const [chooser, selection] of [['p1', ['c-p1-plan']], ['p2', ['c-p2-plan']], ['p3', []], ['p4', ['c-p4-plan']]] as const) {
      const decision = state.abilityRuntime!.pendingDecision!;
      expect(decision?.controllerId).toBe(chooser);
      act(chooser, { type: 'choose_target', decisionId: decision.id, selectedIds: [...selection] });
    }
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(state.abilityRuntime!.cardState['c-p1-plan']?.faceDown).toBe(true);

    state.round.activePhase = 'battle';
    state.round.prioritySeat = 1;
    act('p1', { type: 'activate_ability', cardInstanceId: 'c-kot-s3', abilityId: `${kotS3Id}.settle-stratagems` });
    expect(state.players.slice(0, 4).map(player => player.vp)).toEqual([3, 1, 0, 5]);
    const zone = (id: string) => state.cards.find(card => card.instanceId === id)?.zone;
    expect(zone('c-p1-plan')).toBe('discard');
    expect(zone('c-p2-plan')).toBe('discard');
    expect(zone('c-p3-pass')).toBe('hand');
    expect(zone('c-p4-plan')).toBe('attack_area');
    expect(zone('c-ordinary-hidden')).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['c-ordinary-hidden']?.faceDown).toBe(true);
  });

  it('Hijikata S3: detects distinct-attribute basic attacks, removes source skill, replaces all hand cards with 2 out-of-game Berserker cards, and survives restore', () => {
    const { session, state } = setup();
    state.cards = [
      { instanceId: 'c-hij-s3', definitionId: hijS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'c-atk-str', definitionId: 'fixture.basic.str.p5', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-atk-qck', definitionId: 'fixture.basic.qck.p3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-old-hand', definitionId: 'fixture.basic.str.p5', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    state.abilityRuntime!.cardState['c-hij-s3'] = { active: false, faceDown: false, playedRound: 0 };
    state.abilityRuntime!.cardState['c-atk-str'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-atk-qck'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };

    rules.processAbilityEvent(state, { id: 'turn-end:1:p1', type: 'after_controller_action_turn_ended', playerId: 'p1' });

    expect(state.cards.find(c => c.instanceId === 'c-hij-s3')!.zone).toBe('removed_from_game');
    expect(state.cards.find(c => c.instanceId === 'c-old-hand')!.zone).toBe('removed_from_game');
    const newHand = state.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'hand');
    expect(newHand.map(c => c.definitionId)).toEqual([berserkerTokenId, berserkerTokenId]);

    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'hand').length).toBe(2);
  });

  it('rejects malformed facedown/stratagem/law effects in loader', () => {
    const bad = makeFacedownArchive();
    (bad.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).costMultiplier = 0;
    expect(rules.loadAuthoringJson(bad).report.length).toBeGreaterThan(0);

    const badBoth = makeFacedownArchive();
    (badBoth.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).fixedManaCost = 2;
    expect(rules.loadAuthoringJson(badBoth).report.length).toBeGreaterThan(0);

    const badLaw = makeFacedownArchive();
    (badLaw.cards[3]!.abilities[0]!.effects[0] as Record<string, unknown>).count = 0;
    expect(rules.loadAuthoringJson(badLaw).report.length).toBeGreaterThan(0);
  });

  it('negative/boundary: insufficient mana blocks facedown activation; same-attribute basics do not violate Hijikata law; round advance clears facedown combat flags', () => {
    // Insufficient mana for Leonidas S3 (needs 3 * 2 = 6, has 5)
    const leo = setup();
    leo.state.players[0]!.mana = 5;
    leo.state.cards = [
      { instanceId: 'c-leo-s3', definitionId: leoS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-fd', definitionId: 'fixture.hidden.action.cost2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    leo.state.abilityRuntime!.cardState['c-leo-s3'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    leo.state.abilityRuntime!.cardState['c-fd'] = { active: false, faceDown: true, playedRound: 1 };
    expect(leo.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-leo-s3', abilityId: `${leoS3Id}.activate-3x` }).ok).toBe(false);

    // Hijikata S3 negative: two basic attacks with SAME attribute do NOT violate law
    const hij = setup();
    hij.state.cards = [
      { instanceId: 'c-hij-s3', definitionId: hijS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'c-atk-str-1', definitionId: 'fixture.basic.str.p5', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-atk-str-2', definitionId: 'fixture.basic.str.p5', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-old-hand', definitionId: 'fixture.basic.str.p5', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    hij.state.abilityRuntime!.cardState['c-hij-s3'] = { active: false, faceDown: false, playedRound: 0 };
    hij.state.abilityRuntime!.cardState['c-atk-str-1'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    hij.state.abilityRuntime!.cardState['c-atk-str-2'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    rules.processAbilityEvent(hij.state, { id: 'turn-end:same-attr:p1', type: 'after_controller_action_turn_ended', playerId: 'p1' });
    expect(hij.state.cards.find(c => c.instanceId === 'c-hij-s3')!.zone).toBe('skill');
    expect(hij.state.cards.find(c => c.instanceId === 'c-old-hand')!.zone).toBe('hand');

    // Round advance clears facedownActivatedInCombatRound & facedownActionUsesInCombat
    const adv = setup();
    adv.state.cards = [
      { instanceId: 'c-fd', definitionId: 'fixture.hidden.action.cost2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    adv.state.abilityRuntime!.cardState['c-fd'] = { active: true, faceDown: false, playedRound: 1, facedownActivatedInCombatRound: 1, facedownActionUsesInCombat: 2 };
    rules.advanceAbilityPhase(adv.state, 'round_start', 2);
    expect(adv.state.abilityRuntime!.cardState['c-fd']?.facedownActivatedInCombatRound).toBeUndefined();
    expect(adv.state.abilityRuntime!.cardState['c-fd']?.facedownActionUsesInCombat).toBeUndefined();
  });
});

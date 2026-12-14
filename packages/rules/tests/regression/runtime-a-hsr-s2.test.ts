import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const hsrS2Id = 'servant.hassanser.skill.sc-hassanser-2';

function makeHsrS2Archive() {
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
    id: 'servant.hassanser.s2.fixture',
    name: 'HassanSer S2 Kiss of Death Fixture',
    class: 'Assassin',
    cards: [
      {
        id: hsrS2Id,
        name: '妄想毒身',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hassanser' },
        printedText: '死亡之吻-战斗阶段：关闭此战场的一张基础牌，你和该牌的拥有者各失去1点战果。',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 2, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${hsrS2Id}.kiss-of-death`,
            kind: 'phase_action',
            printedClause: '死亡之吻-战斗阶段：关闭此战场的一张基础牌，你和该牌的拥有者各失去1点战果。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'same_bf_basic',
                type: 'card_instance',
                scope: { zone: 'attack_area', owner: 'any', controller: 'any' },
                constraints: [],
                count: { min: 1, max: 1 },
              },
            ],
            effects: [
              {
                type: 'close_same_battlefield_basic_and_both_lose_vp',
                target: 'same_bf_basic',
                vpLoss: 1,
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.basic.str',
        name: '力量基础',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.skill.other',
        name: '非基础技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 2, basePower: 4 },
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
  const loaded = rules.loadAuthoringJson(makeHsrS2Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;
  const prevRev = state.abilityRuntime!.revision;
  state.players.forEach((p, idx) => {
    p.locationId = idx < 2 ? 'miyama_town' : 'shinto';
    p.mana = 5;
    p.vp = 3;
  });
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.abilityRuntime!.revision = prevRev;
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('A-HSR-S2-01: HassanSer S2 Kiss of Death close same-battlefield basic card & both lose 1 VP', () => {
  it('closes an opponent active basic_attack at the same battlefield, deducts 1 VP from controller and card owner, ignores non-basic/other-battlefield cards, and survives restore', () => {
    const { session, state } = setup();
    state.cards = [
      { instanceId: 'c-hsr-s2', definitionId: hsrS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-p2-basic', definitionId: 'fixture.basic.str', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-p2-skill', definitionId: 'fixture.skill.other', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-p3-basic', definitionId: 'fixture.basic.str', ownerPlayerId: 'p3', controllerPlayerId: 'p3', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    state.abilityRuntime!.cardState['c-hsr-s2'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-p2-basic'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-p2-skill'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-p3-basic'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };

    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-hsr-s2',
      abilityId: `${hsrS2Id}.kiss-of-death`,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const d = state.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toEqual(['c-p2-basic']);

    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d.id, selectedIds: ['c-p2-basic'] }).ok).toBe(true);
    expect(state.abilityRuntime!.cardState['c-p2-basic']!.active).toBe(false);
    expect(state.players[0]!.vp).toBe(2);
    expect(state.players[1]!.vp).toBe(2);
    expect(state.players[2]!.vp).toBe(3);

    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.players[0]!.vp).toBe(2);
    expect(restored.state.players[1]!.vp).toBe(2);
  });

  it('allows closing controller own basic_attack (deducts controller VP once) and rejects malformed vpLoss in loader', () => {
    const { session, state } = setup();
    state.cards = [
      { instanceId: 'c-hsr-s2', definitionId: hsrS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-p1-basic', definitionId: 'fixture.basic.str', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    state.abilityRuntime!.cardState['c-hsr-s2'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-p1-basic'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };

    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-hsr-s2', abilityId: `${hsrS2Id}.kiss-of-death` }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['c-p1-basic'] }).ok).toBe(true);
    expect(state.abilityRuntime!.cardState['c-p1-basic']!.active).toBe(false);
    expect(state.players[0]!.vp).toBe(2);

    const bad = makeHsrS2Archive();
    (bad.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).vpLoss = 0;
    expect(rules.loadAuthoringJson(bad).report.length).toBeGreaterThan(0);
  });
});

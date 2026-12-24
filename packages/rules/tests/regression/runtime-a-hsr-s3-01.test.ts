import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const hsrS3Id = 'servant.hassanser.skill.sc-hassanser-3';
const hsrS2Id = 'servant.hassanser.skill.sc-hassanser-2';
const workshopForbidId = `${hsrS3Id}.combat-next-round-workshop-forbid`;
const s2ActionId = `${hsrS2Id}.poison-body-action`;
const vpGainCardId = 'fixture.gain.mana.vp';

function makeHassanSerS3Archive() {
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
    id: 'servant.hassanser.s3.01.fixture',
    name: 'Hassan of Serenity S3-01 Fixture',
    class: 'Assassin',
    cards: [
      {
        id: hsrS3Id,
        name: '静谧之舞',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hassanser' },
        printedText: '【真名解放】本回合你可以使用两次【妄想毒身】的能力。战斗阶段：下回合所有玩家位于魔术工房时，不能获得战果或魔力。',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 3, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${hsrS3Id}.double-poison-body-uses`,
            kind: 'passive',
            printedClause: '本回合你可以使用两次【妄想毒身】的能力。',
            activation: { trigger: 'while_active', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [],
            lifecycle: { duration: 'this_round' },
            ruleModifiers: [
              {
                operation: 'set',
                rule: 'card.ability_uses_per_round',
                scope: { subject: 'controller', cardId: hsrS2Id },
                value: 2,
                lifecycle: { duration: 'this_round' },
              },
            ],
          },
          {
            ...common,
            id: workshopForbidId,
            kind: 'phase_action',
            printedClause: '战斗阶段：下回合所有玩家位于魔术工房时，不能获得战果或魔力。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [],
            lifecycle: { duration: 'next_round' },
            ruleModifiers: [
              {
                operation: 'forbid',
                rule: 'location.resource_gain',
                scope: { subject: 'all_players', locationId: 'magic_workshop' },
                resources: ['mana', 'vp'],
                lifecycle: { duration: 'next_round' },
              },
            ],
          },
        ],
      },
      {
        id: hsrS2Id,
        name: '妄想毒身',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hassanser' },
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 1, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: s2ActionId,
            kind: 'phase_action',
            printedClause: '行动阶段：获得1点魔力。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_mana', amount: 1 }],
            limit: { type: 'per_round', uses: 1, scope: 'this_card' },
            ruleModifiers: [],
          },
        ],
      },
      {
        id: vpGainCardId,
        name: '资源测试牌',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${vpGainCardId}.gain`,
            kind: 'phase_action',
            printedClause: '行动阶段：获得2点魔力和2点战果。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [
              { type: 'adjust_mana', amount: 2 },
              { type: 'adjust_victory_points', amount: 2 },
            ],
            ruleModifiers: [],
          },
          {
            ...common,
            id: `${vpGainCardId}.lose`,
            kind: 'phase_action',
            printedClause: '行动阶段：失去1点战果。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_victory_points', amount: -1 }],
            ruleModifiers: [],
          },
        ],
      },
    ],
  };
}

function setup(withS3Active = true) {
  const session = rules.createMatchSession({
    startingMasterIds: referenceSevenMasters,
    startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeHassanSerS3Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach(p => { p.locationId = 'miyama_town'; p.mana = 5; p.vp = 5; });
  state.cards = [
    { instanceId: 'hsr-s3', definitionId: hsrS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: withS3Active ? 'attack_area' : 'skill', visibility: { scope: 'public' } },
    { instanceId: 'hsr-s2', definitionId: hsrS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p1-gain', definitionId: vpGainCardId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p2-gain', definitionId: vpGainCardId, ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.abilityRuntime!.cardState['hsr-s3'] = { active: withS3Active, faceDown: false, playedRound: 1 };
  state.abilityRuntime!.cardState['hsr-s2'] = { active: true, faceDown: false, playedRound: 1 };
  state.abilityRuntime!.cardState['p1-gain'] = { active: true, faceDown: false, playedRound: 1 };
  state.abilityRuntime!.cardState['p2-gain'] = { active: true, faceDown: false, playedRound: 1 };
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  return { session, state };
}

describe('A-HSR-S3-01: Hassan of Serenity S3 double Poison Body uses and next-round magic_workshop resource gain forbid', () => {
  it('allows using target card ability twice this round when card.ability_uses_per_round=2 is active, blocking a 3rd use and reverting to 1 when inactive', () => {
    const { session, state } = setup(true);
    // Use 1 & Use 2 succeed (mana 5 -> 6 -> 7)
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'hsr-s2', abilityId: s2ActionId }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'hsr-s2', abilityId: s2ActionId }).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(7);

    // Use 3 in the same round is rejected
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'hsr-s2', abilityId: s2ActionId }).ok).toBe(false);
    expect(state.players[0]!.mana).toBe(7);

    // Without hsr-s3 active, hsr-s2 is limited to 1 use per round
    const without = setup(false);
    expect(without.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'hsr-s2', abilityId: s2ActionId }).ok).toBe(true);
    expect(without.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'hsr-s2', abilityId: s2ActionId }).ok).toBe(false);
  });

  it('forbids mana and VP gain for ALL players at magic_workshop in round N+1 only (not round N, not non-workshop, not VP loss, expires round N+2)', () => {
    const { session, state } = setup(true);
    state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'hsr-s3', abilityId: workshopForbidId });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // Round 1 (current round): NOT yet active -> p1 at magic_workshop still gains mana & VP
    state.players[0]!.locationId = 'magic_workshop';
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-gain', abilityId: `${vpGainCardId}.gain` }).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(7);
    expect(state.players[0]!.vp).toBe(7);

    // Round 2 (next round): ACTIVE -> p1 & p2 at magic_workshop CANNOT gain mana or VP (including grantMana), while VP loss still applies and p2 at miyama_town CAN gain
    rules.advanceAbilityPhase(state, 'action', 2);
    state.players[0]!.locationId = 'magic_workshop';
    state.players[1]!.locationId = 'miyama_town';
    state.round.prioritySeat = 1;
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-gain', abilityId: `${vpGainCardId}.gain` }).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(7); // blocked!
    expect(state.players[0]!.vp).toBe(7);   // blocked!

    // VP loss at magic_workshop is NOT blocked
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-gain', abilityId: `${vpGainCardId}.lose` }).ok).toBe(true);
    expect(state.players[0]!.vp).toBe(6);

    // p2 at miyama_town still gains mana & VP normally
    state.round.prioritySeat = 2;
    expect(session.dispatchPlayerAction('p2', { type: 'activate_ability', cardInstanceId: 'p2-gain', abilityId: `${vpGainCardId}.gain` }).ok).toBe(true);
    expect(state.players[1]!.mana).toBe(7);
    expect(state.players[1]!.vp).toBe(7);

    // Restore roundtrip in round 2 preserves the workshop forbid
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(rules.grantMana(restored.state, 'p1', 3, { source: 'generic' }).actualAmount).toBe(0);

    // Round 3: expired -> p1 at magic_workshop can gain mana & VP again
    rules.advanceAbilityPhase(state, 'action', 3);
    state.round.prioritySeat = 1;
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-gain', abilityId: `${vpGainCardId}.gain` }).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(9);
    expect(state.players[0]!.vp).toBe(8);
  });

  it('retains next-round workshop forbid after hsr-s3 returns to skill at round_end and blocks deployment mana at magic_workshop', () => {
    const { session, state } = setup(true);
    state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'hsr-s3', abilityId: workshopForbidId });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // Simulate round_end cleanup returning hsr-s3 from attack_area to skill (active=false)
    const s3Card = state.cards.find(c => c.instanceId === 'hsr-s3')!;
    s3Card.zone = 'skill';
    state.abilityRuntime!.cardState['hsr-s3']!.active = false;
    rules.advanceAbilityPhase(state, 'round_end', 1);

    // Round 2 advance phase: p2 deploys to magic_workshop -> receives 0 mana (blocked by Serenity NP)
    rules.advanceAbilityPhase(state, 'advance', 2);
    state.players[1]!.locationId = undefined;
    state.round.prioritySeat = 2;
    const manaBeforeDeploy = state.players[1]!.mana;
    const deployRes = session.dispatchPlayerAction('p2', { type: 'deploy_player', locationId: 'magic_workshop', slotIndex: 0 });
    expect(deployRes.ok, JSON.stringify(deployRes.rejection)).toBe(true);
    expect(state.players[1]!.mana).toBe(manaBeforeDeploy);
  });

  it('rejects malformed card.ability_uses_per_round and location.resource_gain in loader', () => {
    const bad1 = makeHassanSerS3Archive();
    delete (bad1.cards[0]!.abilities[0]!.ruleModifiers[0]!.scope as Record<string, unknown>).cardId;
    expect(rules.loadAuthoringJson(bad1).report.length).toBeGreaterThan(0);

    const bad2 = makeHassanSerS3Archive();
    (bad2.cards[0]!.abilities[1]!.ruleModifiers[0] as Record<string, unknown>).resources = ['invalid_res'];
    expect(rules.loadAuthoringJson(bad2).report.length).toBeGreaterThan(0);
  });
});

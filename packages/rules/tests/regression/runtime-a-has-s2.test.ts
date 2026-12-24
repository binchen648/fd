import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const hasS2Id = 'servant.hassan.skill.sc-hassan-2';
const playHideAbilityId = `${hasS2Id}.on-play-hide-and-vp`;
const elimGrowAbilityId = `${hasS2Id}.engaged-opponent-eliminated-power`;

function makeHassanS2Archive() {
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
    id: 'servant.hassan.s2.fixture',
    name: 'Hassan S2 Fixture',
    class: 'Assassin',
    cards: [
      {
        id: hasS2Id,
        name: '自我改造',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hassan' },
        printedText: '打出时：隐藏真名并获得2点战果。残留：若与你进行交战的玩家本回合被淘汰时，此牌获得威力+1。',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 1, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: playHideAbilityId,
            kind: 'forced_trigger',
            printedClause: '打出时：隐藏真名并获得2点战果。',
            activation: { trigger: 'on_card_played', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [
              { type: 'hide_servant_true_name' },
              { type: 'adjust_victory_points', amount: 2 },
            ],
            ruleModifiers: [],
          },
          {
            ...common,
            id: elimGrowAbilityId,
            kind: 'forced_trigger',
            printedClause: '残留：若与你进行交战的玩家本回合被淘汰时，此牌获得威力+1。',
            activation: { trigger: 'on_engaged_opponent_eliminated', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [],
            lifecycle: { duration: 'while_active' },
            ruleModifiers: [
              {
                operation: 'add',
                rule: 'attack.currentPower',
                scope: { object: 'source_card' },
                value: 1,
                lifecycle: { duration: 'while_active' },
              },
            ],
          },
        ],
      },
    ],
  };
}

function setup() {
  const session = rules.createMatchSession({
    startingMasterIds: referenceSevenMasters,
    startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeHassanS2Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach(p => { p.locationId = 'miyama_town'; p.mana = 10; p.vp = 5; });
  state.cards = [
    { instanceId: 'has-s2', definitionId: hasS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.abilityRuntime!.revealedServants = ['p1'];
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
  return { session, state };
}

describe('A-HAS-S2-02: Hassan S2 hide_servant_true_name consumer and engaged-opponent-eliminated +1 power', () => {
  it('hides controller true name on play, grants +2 VP, stays hidden after round advance and restore', () => {
    const { session, state } = setup();
    expect(state.abilityRuntime!.revealedServants).toContain('p1');

    // Stage and confirm has-s2 from skill zone
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'has-s2' }).ok).toBe(true);
    const commit = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(commit.ok, JSON.stringify(commit.rejection)).toBe(true);

    // True name is hidden and +2 VP granted
    expect(state.abilityRuntime!.revealedServants).not.toContain('p1');
    expect(state.players[0]!.vp).toBe(7);
    expect(state.abilityRuntime!.events.some(e => e.type === 'servant_true_name_hidden' && e.playerId === 'p1')).toBe(true);

    // Advancing to round 2 does NOT re-reveal p1, and restore preserves hidden state
    rules.advanceAbilityPhase(state, 'round_start', 2);
    expect(state.abilityRuntime!.revealedServants).not.toContain('p1');
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(restored.state.abilityRuntime!.revealedServants).not.toContain('p1');
  });

  it('grants +1 power when an engaged opponent is eliminated at round end, ignoring non-engaged eliminated players', () => {
    const { session, state } = setup();
    // Place has-s2 active on attack_area in round 8 (first standard elimination round)
    const card = state.cards.find(c => c.instanceId === 'has-s2')!;
    card.zone = 'attack_area';
    card.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState['has-s2'] = { active: true, faceDown: false, playedRound: 1 };
    state.round = { roundNumber: 8, activePhase: 'round_end', prioritySeat: 1 };

    // Record battle snapshot: p1 engaged with p2 at miyama_town; p3 fought separately at shinto
    state.abilityRuntime!.trustedBattleResultSnapshots = {
      'r8-miyama': {
        battlePhaseResolutionId: 'battle-phase:8',
        battleId: 'battle:8:miyama_town',
        resultId: 'r8-miyama',
        battlefieldId: 'miyama_town',
        battleParticipantIds: ['p1', 'p2'],
        winners: ['p1'],
        loserIds: ['p2'],
      },
      'r8-shinto': {
        battlePhaseResolutionId: 'battle-phase:8',
        battleId: 'battle:8:shinto',
        resultId: 'r8-shinto',
        battlefieldId: 'shinto',
        battleParticipantIds: ['p3', 'p4'],
        winners: ['p4'],
        loserIds: ['p3'],
      },
    };

    // Baseline power is 2
    expect(rules.calculateCardPower(state, 'has-s2').value).toBe(2);

    // Non-engaged p3 eliminated -> no power increase
    rules.processAbilityEvent(state, { id: 'player-eliminated:8:p3', type: 'on_engaged_opponent_eliminated', playerId: 'p3' });
    expect(rules.calculateCardPower(state, 'has-s2').value).toBe(2);

    // Engaged p2 eliminated -> +1 power (2 -> 3)
    rules.processAbilityEvent(state, { id: 'player-eliminated:8:p2', type: 'on_engaged_opponent_eliminated', playerId: 'p2' });
    expect(rules.calculateCardPower(state, 'has-s2').value).toBe(3);

    // Duplicate event id is idempotent (still 3)
    rules.processAbilityEvent(state, { id: 'player-eliminated:8:p2', type: 'on_engaged_opponent_eliminated', playerId: 'p2' });
    expect(rules.calculateCardPower(state, 'has-s2').value).toBe(3);

    // Second engaged opponent p4 eliminated in round 9 stacks (+1 -> 4) and survives restore
    rules.advanceAbilityPhase(state, 'round_end', 9);
    state.abilityRuntime!.trustedBattleResultSnapshots!['r9-miyama'] = {
      battlePhaseResolutionId: 'battle-phase:9',
      battleId: 'battle:9:miyama_town',
      resultId: 'r9-miyama',
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p1', 'p4'],
      winners: ['p1'],
      loserIds: ['p4'],
    };
    rules.processAbilityEvent(state, { id: 'player-eliminated:9:p4', type: 'on_engaged_opponent_eliminated', playerId: 'p4' });
    expect(rules.calculateCardPower(state, 'has-s2').value).toBe(4);

    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(rules.calculateCardPower(restored.state, 'has-s2').value).toBe(4);

    // Closing has-s2 cleans up while_active power bonuses
    card.zone = 'skill';
    state.abilityRuntime!.cardState['has-s2'] = { active: false, faceDown: false };
    rules.advanceAbilityPhase(state, 'round_start', 10);
    expect(state.abilityRuntime!.ongoingEffects.some(o => o.sourceCardId === 'has-s2')).toBe(false);
  });

  it('triggers on_engaged_opponent_eliminated automatically from MatchSession finalizeStandardRoundEnd', () => {
    const { session, state } = setup();
    const card = state.cards.find(c => c.instanceId === 'has-s2')!;
    card.zone = 'attack_area';
    card.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState['has-s2'] = { active: true, faceDown: false, playedRound: 1 };

    // Round 8 (keep 4 of 7): p2, p6, p7 have lowest VP (0, 1, 2); p1 fought p2 at miyama_town
    state.players.forEach((p, idx) => { p.vp = idx === 1 ? 0 : idx >= 5 ? idx - 4 : 20 + idx; });
    state.round = { roundNumber: 8, activePhase: 'round_end', prioritySeat: 1 };
    state.abilityRuntime!.trustedBattleResultSnapshots = {
      'r8-miyama': {
        battlePhaseResolutionId: 'battle-phase:8',
        battleId: 'battle:8:miyama_town',
        resultId: 'r8-miyama',
        battlefieldId: 'miyama_town',
        battleParticipantIds: ['p1', 'p2'],
        winners: ['p1'],
        loserIds: ['p2'],
      },
    };

    // finalizeStandardRoundEnd via runUntilHumanInputOrRoundEnd eliminates p2, p6, p7 -> only engaged p2 grants +1 power (2 -> 3)
    session.runUntilHumanInputOrRoundEnd();
    expect(state.players[1]!.status).toBe('eliminated');
    expect(state.players[5]!.status).toBe('eliminated');
    expect(rules.calculateCardPower(state, 'has-s2').value).toBe(3);
  });

  it('rejects unknown extra fields on hide_servant_true_name in loader', () => {
    const bad = makeHassanS2Archive();
    (bad.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).extra = true;
    const loaded = rules.loadAuthoringJson(bad);
    expect(loaded.report.length).toBeGreaterThan(0);
  });

  it('preserves active temporary concealment for the current round without re-revealing at round end, and is idempotent when already hidden', () => {
    const { session, state } = setup();
    // p1 is temporarily concealed (with prior revealed = 1)
    state.abilityRuntime!.structuredPlayerFlagsByPlayer = {
      p1: {
        __fd_servant_concealment_round: 1,
        __fd_servant_concealment_reveal_prior: 1,
      },
    };
    state.abilityRuntime!.revealedServants = [];

    // Playing has-s2 while already hidden and temporarily concealed
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'has-s2' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(state.abilityRuntime!.revealedServants).not.toContain('p1');
    // Temporary concealment round marker remains active for the rest of round 1, while prior-reveal flag is cleared
    expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.__fd_servant_concealment_round).toBe(1);
    expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.__fd_servant_concealment_reveal_prior).toBeUndefined();

    // Advancing to round 2 expires temporary concealment WITHOUT re-revealing p1
    rules.advanceAbilityPhase(state, 'round_start', 2);
    expect(state.abilityRuntime!.revealedServants).not.toContain('p1');
    expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.__fd_servant_concealment_round).toBeUndefined();
  });
});

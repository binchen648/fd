import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import {finishOpening} from '../acceptance/seven-roster-test-helpers';
import {reactionCounterValue, setReactionCounterValue} from '../../src/ability/reaction-counter-capability';

const OWNER = 'servant.xiangyu';
const SC2 = OWNER + '.skill.sc-xiangyu-2';
const SC3 = OWNER + '.skill.sc-xiangyu-3';
const COUNTER = 'xiangyu.reaction';

function setup(mana = 14) {
  const raw = JSON.parse(readFileSync('packages/rules/tests/fixtures/b24-xiangyu.json', 'utf8'));
  const loaded = rules.loadAuthoringJson(raw);
  expect(loaded.report.filter((entry) => entry.status === 'unsupported')).toEqual([]);
  expect(Object.keys(loaded.cards)).toEqual([SC2, SC3]);
  // Exact historical seed seats before the master catalog grew; keep this isolated contract independent of roster order.
  const session = rules.createMatchSession({seed:20261120, humanPlayerIds:['p1','p2'],restorePackKind:'trusted_authoring_fixture',preserveRosterOrder:true,
    startingMasterIds:['master.darnic','master.kiritsugu','master.fiore','master.dan','master.sion','master.iliya','master.celenike'],
    startingServantIds:['servant.kintoki','servant.altera','servant.gil','servant.cu','servant.artoria-alt','servant.mordred','servant.gilles']});
  finishOpening(session);
  const state = session.state;
  const controller = state.players[0]!;
  Object.assign(controller, { servantCardId: OWNER, locationId: 'shinto', mana });
  for (const other of state.players.slice(1)) delete other.locationId;
  state.servantOwnership = { ...state.servantOwnership, [OWNER]: 'p1' };
  const servant = { id: OWNER, name: raw.name, kind: 'servant' as const, class: 'Berserker', cardIds: [SC2, SC3], publicInformation: {} };
  session.pairings = session.pairings.map((pairing) => pairing.playerId === 'p1' ? { ...pairing, servant } : pairing);
  const pack = state.abilityRuntime!.pack;
  expect(pack.cards[SC2]?.id).toBe(SC2);
  expect(pack.cards[SC3]?.id).toBe(SC3);
  state.cards = [];
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  state.modeState = {};
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: controller.seat, startingSeat: controller.seat };
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
  for (const [id, definitionId, zone] of [
    [SC2, SC2, 'skill'],
    [SC3, SC3, 'skill'],
    ['deck-basic', 'basic.surveil', 'deck'],
    ['hand-basic', 'basic.agility.1', 'hand'],
  ] as const) {
    expect(state.abilityRuntime!.pack.cards[definitionId]).toBeDefined();
    state.cards.push({ instanceId: id, definitionId, zone, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } });
  }
  return session;
}

function activate(session: ReturnType<typeof setup>, cardInstanceId: string, abilityId: string) {
  return session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId, abilityId });
}

function gain(session: ReturnType<typeof setup>) {
  return activate(session, SC3, 'sc-xiangyu-3.gain-reaction');
}

function balance(session: ReturnType<typeof setup>) {
  return reactionCounterValue(session.state, 'p1', COUNTER);
}

describe('B24 isolated Xiang Yu Reaction candidates', () => {
  it('earns two Reaction with the skill, spends it on legal combat movement and rejects an unaffordable follow-up', () => {
    const session = setup(3);
    expect(gain(session).ok).toBe(true);
    expect(session.state.players[0]!.mana).toBe(2);
    expect(balance(session)).toBe(2);
    rules.advanceAbilityPhase(session.state, 'battle');
    const stage = activate(session, SC2, 'sc-xiangyu-2.backward-one');
    expect(stage.ok, JSON.stringify(stage.rejection)).toBe(true);
    expect(session.state.players[0]!.locationId).toBe('miyama_town');
    expect(balance(session)).toBe(1);
    expect(session.state.abilityRuntime!.movementDistanceThisRound.p1).toBe(1);
    expect(activate(session, SC2, 'sc-xiangyu-2.forward-one').ok).toBe(false);
    expect(session.state.players[0]!.locationId).toBe('miyama_town');
    expect(balance(session)).toBe(1);
  });

  it('spends 4 Reaction on a paid deck attack and 7 on a selected free hand attack', () => {
    const session = setup();
    const state = session.state;
    rules.advanceAbilityPhase(state, 'battle');
    setReactionCounterValue(state, 'p1', COUNTER, 11);
    const availableMana = state.players[0]!.mana;
    const cost = rules.cardManaCost(state, 'deck-basic');
    expect(cost).toBeGreaterThan(0);
    const top = activate(session, SC2, 'sc-xiangyu-2.play-top');
    expect(top.ok, JSON.stringify(top.rejection)).toBe(true);
    expect(balance(session)).toBe(7);
    expect(state.cards.find((card) => card.instanceId === 'deck-basic')?.zone).toBe('attack_area');
    expect(state.players[0]!.mana).toBe(availableMana - cost);
    const hand = activate(session, SC2, 'sc-xiangyu-2.play-hand-free');
    expect(hand.ok, JSON.stringify(hand.rejection)).toBe(true);
    const decisionId = state.abilityRuntime!.pendingDecision!.id;
    const prior = state.players[0]!.mana;
    const chosen = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId, selectedIds: ['hand-basic'] });
    expect(chosen.ok, JSON.stringify(chosen.rejection)).toBe(true);
    expect(balance(session)).toBe(0);
    expect(state.cards.find((card) => card.instanceId === 'hand-basic')?.zone).toBe('attack_area');
    expect(state.players[0]!.mana).toBe(prior);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId, selectedIds: ['hand-basic'] }).ok).toBe(false);
    expect(balance(session)).toBe(0);
  });

  // XIANGYU-B24-SC3-REVEAL: preserve the printed passive-phase disclosure guard.
  it('keeps the true-name disclosure on the passive-phase use itself', () => {
    const session = setup();
    expect(gain(session).ok).toBe(true);
    expect(balance(session)).toBe(2);
    expect(session.state.abilityRuntime!.revealedServants).toContain('p1');
  });

  // XIANGYU-B24-SC3-LIMIT: the existing counter exemption is broader than rule 11.2.
  it('rejects a second Reaction conversion in the same action phase', () => {
    const session = setup();
    expect(gain(session).ok).toBe(true);
    const second = gain(session);
    expect({ accepted: second.ok, reaction: balance(session), mana: session.state.players[0]!.mana })
      .toEqual({ accepted: false, reaction: 2, mana: 13 });
  });
  it('reveals on a physical play and doubles the active source after three paid steps', () => {
    const session = setup();
    const state = session.state;
    for (const cardInstanceId of [SC3, 'hand-basic']) {
      const staged = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId, faceDown: false });
      expect(staged.ok, JSON.stringify(staged.rejection)).toBe(true);
    }
    const played = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(played.ok, JSON.stringify(played.rejection)).toBe(true);
    expect(state.abilityRuntime!.revealedServants).toContain('p1');
    expect(rules.calculateCardPower(state, SC3).value).toBe(7);

    setReactionCounterValue(state, 'p1', COUNTER, 4);
    rules.advanceAbilityPhase(state, 'battle');
    const double = 'sc-xiangyu-3.unstoppable-force';
    expect(activate(session, SC3, double).ok).toBe(false);
    for (const direction of ['backward-one', 'backward-one', 'forward-one']) {
      const moved = activate(session, SC2, 'sc-xiangyu-2.' + direction);
      expect(moved.ok, JSON.stringify(moved.rejection)).toBe(true);
    }
    expect(state.abilityRuntime!.movementDistanceThisRound.p1).toBe(3);
    expect(balance(session)).toBe(0);
    const doubled = activate(session, SC3, double);
    expect(doubled.ok, JSON.stringify(doubled.rejection)).toBe(true);
    expect(rules.calculateCardPower(state, SC3).value).toBe(14);
    state.abilityRuntime!.cardState[SC3]!.active = false;
    expect(rules.calculateCardPower(state, SC3).value).toBe(7);
  });
});

it('credits each opponent once at action end, including after restore', () => {
  const session = setup();
  const state = session.state;
  const runtime = state.abilityRuntime!;
  const source = runtime.pack.cards[SC3]!;
  const gain = source.abilities.find(ability => ability.id.endsWith('.gain-reaction'))!;
  const arm = {...gain, id: 'arm-reaction-fixture', effects: [{type: 'arm_opponent_action_reaction_counter',
    counterKey: COUNTER, skillPlayGain: 1, commandSealUseGain: 1,
    moveToControllerBattlefieldGain: 1, moveAwardOncePerPlayerPerRound: true}]};
  source.abilities.push(arm);
  expect(activate(session, SC3, arm.id).ok).toBe(true);
  for (const actor of ['p2', 'p3']) {
    const id = `skill-${actor}`;
    state.cards.push({instanceId: id, definitionId: SC2, zone: 'attack_area', ownerPlayerId: actor,
      controllerPlayerId: actor, visibility: {scope: 'public'}});
    state.round.prioritySeat = state.players.find(player => player.id === actor)!.seat;
    rules.processAbilityEvent(state, {id: `on-play-${actor}`, type: 'on_card_played', playerId: actor, sourceCardId: id});
    rules.processAbilityEvent(state, {id: `movement-${actor}`, type: 'after_controller_enters_location', playerId: actor, locationId: 'shinto'});
    expect(reactionCounterValue(state, 'p1', COUNTER)).toBe(actor === 'p2' ? 0 : 2);
    const bounded = rules.createMatchSession({humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture'});
    bounded.state = state; bounded.logs = []; bounded.replay = []; bounded.replaySnapshots = []; bounded.battleHistory = [];
    rules.initializeActionTurns(state);
    const restored = rules.restoreMatchSession(bounded.serializeSession(), {restorePackKind: 'trusted_authoring_fixture'});
    Object.assign(state, restored.state);
    const after = rules.completePlayerActionTurn(state, actor);
    expect(after.ok, after.message).toBe(true);
    expect(rules.completePlayerActionTurn(state, actor).ok).toBe(true);
    expect(reactionCounterValue(state, 'p1', COUNTER)).toBe(actor === 'p2' ? 2 : 4);
  }
});

it('prevents the Reaction effect without awarding or consuming resources', () => {
  const session = setup(3);
  session.state.abilityRuntime!.preventEffects = true;
  const result = gain(session);
  expect(result.ok).toBe(true);
  expect(balance(session)).toBe(0);
  expect(session.state.players[0]!.mana).toBe(3);
  expect(session.state.abilityRuntime!.revealedServants).not.toContain('p1');
});

it('keeps empty reaction private to Xiang Yu and publishes gains', () => {
  const session = setup();
  const token = (viewer: string) => rules.projectAbilityState(session.state, viewer).players
    .find(p => p.id === 'p1')?.tokens?.find(t => t.id === COUNTER);
  expect(token('p1')).toMatchObject({ stacks: 0, visibility: 'owner_only' });
  expect(token('p2')).toBeUndefined();
  gain(session);
  expect(token('p2')).toMatchObject({ stacks: 2, visibility: 'public' });
});

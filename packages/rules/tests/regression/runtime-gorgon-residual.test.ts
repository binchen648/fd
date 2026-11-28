import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import * as rules from '../../src/index';
import { applyDefeatStatus } from '../../src/phases/battle-phase';
import { immuneToEffectDefeat } from '../../src/ability/effect-defeat';
import { createSeededGameState } from '../../src/tools/seeded-state';

const GORGON = 'servant.gorgon.skill.sc-gorgon-2';
const INSTANCE = 'gorgon-s2';
const LOCATION = 'miyama_town';
const fixture = () => JSON.parse(readFileSync('packages/rules/tests/fixtures/b14-gorgon-s2.json', 'utf8'));

function setup(opponents = 2, tied = false) {
  const pack = rules.loadAuthoringJson(fixture());
  expect(pack.report).toEqual([]);
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  state.cards = [{ instanceId: INSTANCE, definitionId: GORGON, zone: 'hand', ownerPlayerId: 'p1',
    controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } }];
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  state.players.forEach((p, index) => {
    p.mana = 10;
    p.locationId = index <= opponents ? LOCATION : 'shinto';
  });
  rules.initializeAbilityRuntime(state, pack, { seed: 20261120 });
  const add = (owner: string, id: string, zone: 'hand' | 'attack_area', basePower = 0) => {
    const definitionId = `fixture.${id}`;
    state.abilityRuntime!.pack.cards[definitionId] = {
      ...structuredClone(pack.cards[GORGON]!), id: definitionId, cardType: 'basic_attack', cardFace: {cost: 0, basePower, attributes: ['鍔涢噺']},
      playRequirements: [], abilities: [],
    };
    state.cards.push({ instanceId: id, definitionId, zone, ownerPlayerId: owner, controllerPlayerId: owner, visibility: { scope: 'public' } });
    state.abilityRuntime!.cardState[id] = { active: zone === 'attack_area', faceDown: false, playedRound: state.round.roundNumber };
  };
  add('p1', 'also-in-hand', 'hand');
  if (tied) {
    add('p2', 'tied-p2', 'attack_area', 1);
    add('p3', 'tied-p3', 'attack_area', 1);
  }
  return state;
}

function play(state: ReturnType<typeof setup>) {
  const action = rules.getLegalActions(state, 'p1').find(a => a.type === 'play_card' && a.cardInstanceId === INSTANCE);
  expect(action).toBeDefined();
  expect(rules.dispatchAbilityCommand(state, 'p1', action!)).toMatchObject({ok: true});
  expect(state.abilityRuntime!.cardState[INSTANCE]?.active).toBe(true);
}

function session(state: ReturnType<typeof setup>) {
  const session = rules.createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'trusted_authoring_fixture' });
  session.state = state;
  session.rawCards.set(GORGON, state.abilityRuntime!.pack.cards[GORGON]!);
  session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
  state.round.activePhase = 'battle';
  return session;
}

function settle(s: ReturnType<typeof session>) {
  (s as unknown as {resolveBattlePhase(): void}).resolveBattlePhase();
}

describe('Gorgon B14-RGP-02 frozen residual contract', () => {
  it('strictly compiles the frozen skill and preserves its exact semantics', () => {
    const library = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {
      workspaceRoot: process.cwd(),
    })).library;
    const raw = fixture();
    const skill = raw.cards[0];
    // The strict role gate expects three skills. Only the frozen S2 is under test.
    raw.cards.push(...[1, 3].map(number => ({...structuredClone(skill), id: `fixture.gorgon.skill-${number}`, abilities: []})));
    raw.deck = [{cardId: 'card.carda1', count: 12}];
    library.rules.archives.push(raw);
    const compiled = compileExecutableCardPack(library).cards[GORGON]!;
    for (const [index, ability] of compiled.abilities.entries()) {
      expect(ability.activation).toEqual(skill.abilities[index].activation);
      expect(ability.ruleModifiers).toEqual(skill.abilities[index].ruleModifiers);
    }
  });

  it('accepts exact fields and rejects widening the selector', () => {
    expect(rules.loadAuthoringJson(fixture()).report).toEqual([]);
    for (const alter of [
      (raw: ReturnType<typeof fixture>) => raw.cards[0].abilities[0].ruleModifiers[0].scope.cards.definitionIds.push('another'),
      (raw: ReturnType<typeof fixture>) => raw.cards[0].abilities[0].ruleModifiers[0].scope.cards.definitionIds = ['another'],
      (raw: ReturnType<typeof fixture>) => raw.cards[0].abilities[1].ruleModifiers[0].scope.subject = 'all_players',
      (raw: ReturnType<typeof fixture>) => raw.cards[0].abilities[2].conditions[2].count = 1,
    ]) {
      const raw = fixture(); alter(raw);
      expect(rules.loadAuthoringJson(raw).report.length).toBeGreaterThan(0);
    }
  });

  it('rejects a mixed play before mutation and allows a real solo play', () => {
    const state = setup();
    const before = structuredClone(state);
    expect(() => rules.playAbilityCardBatch(state, 'p1', [{cardInstanceId: INSTANCE}, {cardInstanceId: 'also-in-hand'}])).toThrow(/played alone/);
    expect(state).toEqual(before);
    play(state);
    expect(state.players[0]!.mana).toBe(9);
    expect(immuneToEffectDefeat(state, 'p1', LOCATION)).toBe(true);
    expect(immuneToEffectDefeat(state, 'p2', LOCATION)).toBe(false);
  });

  it('stages a legal solo attack and hides a conflicting second card', () => {
    const state = setup();
    expect(rules.dispatchAbilityCommand(state, 'p1', {type: 'stage_attack_card', cardInstanceId: INSTANCE}).ok).toBe(true);
    expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'stage_attack_card' && a.cardInstanceId === 'also-in-hand')).toBe(false);
    const before = structuredClone(state);
    expect(rules.dispatchAbilityCommand(state, 'p1', {type: 'stage_attack_card', cardInstanceId: 'also-in-hand'}).ok).toBe(false);
    expect(state).toEqual(before);
    expect(rules.dispatchAbilityCommand(state, 'p1', {type: 'confirm_staged_attack'}).ok).toBe(true);
  });

  it('rejects an effect-play mixture transactionally and permits a separate solo effect play', () => {
    const state = setup();
    const source = state.cards.find(card => card.instanceId === 'also-in-hand')!;
    const effectSource = structuredClone(source);
    effectSource.instanceId = 'effect-source';
    effectSource.definitionId = 'fixture.effect-source';
    effectSource.zone = 'field';
    state.cards.push(effectSource);
    state.abilityRuntime!.cardState[effectSource.instanceId] = {
      active: true, faceDown: false, playedRound: state.round.roundNumber,
    };
    const raw = fixture();
    raw.cards[0].id = effectSource.definitionId;
    raw.cards[0].abilities = [{
      id: 'effect-play', kind: 'phase_action', printedClause: 'Play up to two attacks',
      activation: {phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active'},
      targets: [{id: 'attacks', type: 'card_instance', scope: {zone: 'hand', owner: 'controller'},
        constraints: [{type: 'is_attack'}], count: {min: 1, max: 2}}],
      effects: [{type: 'play_selected_cards', target: 'attacks', face: 'face_up'}], execution: {mode: 'automatic'},
    }];
    const pack = rules.loadAuthoringJson(raw);
    expect(pack.report).toEqual([]);
    Object.assign(state.abilityRuntime!.pack.cards, pack.cards);
    expect(rules.dispatchAbilityCommand(state, 'p1', {type: 'activate_ability',
      cardInstanceId: effectSource.instanceId, abilityId: 'effect-play'}).ok).toBe(true);
    const decision = rules.getLegalActions(state, 'p1').find(action => action.type === 'choose_target')!;
    expect(decision.candidates).toEqual(expect.arrayContaining([INSTANCE, source.instanceId]));
    const before = structuredClone(state);
    expect(rules.dispatchAbilityCommand(state, 'p1', {type: 'choose_target',
      decisionId: decision.decisionId, selectedIds: [INSTANCE, source.instanceId]}).ok).toBe(false);
    expect(state).toEqual(before);
    const solo = rules.dispatchAbilityCommand(state, 'p1', {type: 'choose_target',
      decisionId: decision.decisionId, selectedIds: [INSTANCE]});
    expect(solo, JSON.stringify(solo)).toMatchObject({ok: true});
    expect(state.cards.find(card => card.instanceId === INSTANCE)?.zone).toBe('attack_area');
  });

  it.each([0, 1])('keeps the residual through a real terminal with %s opponent', (opponents) => {
    const state = setup(opponents);
    play(state);
    const s = rules.restoreMatchSession(session(state).serializeSession(), {restorePackKind: 'trusted_authoring_fixture'});
    settle(s);
    expect(s.state.abilityRuntime!.cardState[INSTANCE]?.active).toBe(true);
    expect(applyDefeatStatus(s.state, 'p1').log.at(-1)?.type).toBe('defeat_status_immune');
  });

  it('ignores a fabricated terminal and closes exactly once after a real tied crowded battle and restore', () => {
    const state = setup(2, true);
    play(state);
    expect(rules.collectTriggeredAbilities(state, {id: 'battle-phase:1:after_battle_ended', type: 'after_battle_ended',
      battlePhaseResolutionId: 'battle-phase:1', battleParticipantIds: ['p1', 'p2', 'p3'],
      battleOutcomes: [{battlefieldId: LOCATION, participantPlayerIds: ['p1', 'p2', 'p3'], winnerPlayerIds: ['p1', 'p2', 'p3']}] })).toEqual([]);
    const restored = rules.restoreMatchSession(session(state).serializeSession(), {restorePackKind: 'trusted_authoring_fixture'});
    settle(restored);
    const result = restored.battleHistory.find(battle => battle.battlefieldId === LOCATION)!;
    expect(result.winnerPlayerIds.length).toBeGreaterThan(1);
    expect(restored.state.abilityRuntime!.cardState[INSTANCE]?.active).toBe(false);
    expect(restored.state.cards.find(card => card.instanceId === INSTANCE)?.zone).toBe('skill');
    expect(applyDefeatStatus(restored.state, 'p1').log.at(-1)?.type).toBe('defeat_status_applied');
    const again = rules.restoreMatchSession(restored.serializeSession(), {restorePackKind: 'trusted_authoring_fixture'});
    expect(again.state.abilityRuntime!.processedEvents.filter(id => id.endsWith(':after_battle_ended'))).toHaveLength(1);
  });
});

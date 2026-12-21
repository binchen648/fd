import { expect, it, vi } from 'vitest';
import { HeuristicPolicy } from '../../src/ai/heuristic-policy';
import type { AiDecisionInput } from '../../src/ai/types';
import { createMatchRoom, restoreMatchRoom } from '../../src/match-room';
import { validLogicalDayCycleState } from '../../src/ability/logical-day-cycle';
import { clearTransientCardTransformState } from '../../src/ability/card-instance-state';

const masterIds = ['master.olga-marie', 'master.kayneth', 'master.shinji', 'master.bazett',
  'master.maiya', 'master.gatou', 'master.irisviel'];
const servantIds = ['servant.atalanta', 'servant.medea', 'servant.tezcat', 'servant.cu',
  'servant.morgan', 'servant.hokusai', 'servant.shuten'];
const swordDefinition = 'master.bazett.skill.s2';
const cycleKey = 'p4:bazett.lost-in-time';
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

it('retires the actual face-up Fragarach on first-round cleanup and restores the signed seven-seat room and checkpoints', () => {
  const room = createMatchRoom({ roomId: 'bazett-round-end', hostClientId: 'host',
    seed: 72, eventPoolId: 'event-set.midsummer', manualAiSteps: true, preserveRosterOrder: true,
    persistenceSecret: 'bazett-regression-fixture-room',
    startingMasterIds: masterIds, startingServantIds: servantIds });
  room.selectSeat('host', 7);
  room.manageBotSeat('host', 'fill_all');
  room.startMatch('host');
  const s = room.session!, auth = room.getPersistenceContext();
  const restore = (snapshot: ReturnType<typeof room.serializeRoom>, context = auth) =>
    restoreMatchRoom(json(snapshot), context, true, 'parsed_http_json');
  const opening = room.serializeRoom();
  expect(restore(opening).session!.state.round.roundNumber).toBe(1);
  expect(() => restore(opening, { ...auth, persistenceSecret: 'wrong-test-room-secret' })).toThrow();

  // Choose the real face-up play explicitly. The regression protects round
  // cleanup and signed restore, not whether the current bot favours Fragarach.
  const decide = HeuristicPolicy.prototype.decide;
  let p4Action = 0;
  const p4Prelude = ['move', 'refill', 'basic', 'sword', 'confirm', 'seal', 'pass'] as const;
  const policy = vi.spyOn(HeuristicPolicy.prototype, 'decide').mockImplementation(function (this: HeuristicPolicy, input: AiDecisionInput) {
    if (input.playerId === 'p2' && input.view.phase === 'action') {
      const move = input.view.legalActions.find(a => a.type === 'normal_move' && a.locationId === 'shinto');
      if (move) return { command: move, reasonCode: 'fixture.bazett-opponent', score: 1 };
    }
    if (input.playerId !== 'p4') return decide.call(this, input);
    const legal = input.view.legalActions;
    if (input.view.phase === 'advance') {
      const command = legal.find(a => a.type === 'deploy_player' && a.locationId === 'magic_workshop');
      if (command) return { command, reasonCode: 'fixture.bazett', score: 1 };
    }
    if (input.view.phase !== 'action' || p4Action >= p4Prelude.length) return decide.call(this, input);
    const step = p4Prelude[p4Action++];
    if (step === 'pass') return { command: { type: 'pass_turn' }, reasonCode: 'fixture.bazett', score: 1 };
    const sword = input.view.cards.find(c => c.definitionId === swordDefinition && c.ownerPlayerId === 'p4');
    const command = legal.find(a => {
      switch (step) {
        case 'move': return a.type === 'normal_move' && a.locationId === 'shinto';
        case 'refill': return a.type === 'activate_ability' && a.abilityId === 'command-spell.gain-mana';
        case 'basic': return a.type === 'stage_attack_card' && !a.faceDown && a.cardInstanceId === 'p4-card.carda1-1';
        case 'sword': return a.type === 'stage_attack_card' && !a.faceDown && a.cardInstanceId === sword?.instanceId;
        case 'confirm': return a.type === 'confirm_staged_attack';
        case 'seal': return a.type === 'play_card' && a.cardInstanceId === 'p4-master.bazett.command-spell';
      }
    });
    expect(command, step).toBeDefined();
    return { command: command!, reasonCode: 'fixture.bazett', score: 1 };
  });
  try {
    expect(s.runFullMatch({ maxRounds: 1 })).toBe('round_end');
  } finally {
    policy.mockRestore();
  }
  expect(s.battleHistory.length).toBeGreaterThan(0);
  expect(s.logs.some(e => e.type === 'ai_decision')).toBe(true);
  const sword = s.state.cards.find(c => c.definitionId === swordDefinition)!;
  const rt = s.state.abilityRuntime!;
  const proof = rt.events.find(e => e.type === 'bazett_counter_armed' && e.sourceCardId === sword.instanceId);
  expect(proof).toMatchObject({ playerId: 'p4', abilityId: 'bazett.s2.ultimate-counter', details: { round: '1' } });
  expect(rt.attackPlayFacts).toContainEqual({ instanceId: sword.instanceId, definitionId: swordDefinition,
    playerId: 'p4', round: 1, faceDown: false });
  expect(rt.cardState[sword.instanceId]).toMatchObject({ active: false, faceDown: false, playedRound: 1, paidManaOnPlay: 1 });
  expect(sword.zone).toBe('skill');
  expect(rt.logicalDayCycles?.[cycleKey]).toMatchObject({ lastAdvancedRound: 1, pendingResetDueRound: 2,
    roundEndSnapshot: { round: 1, day: 1 }, awake: false });
  expect(s.state.ruleOverrides?.logicalDayByPlayer?.p4).toBe(2);

  const stored = room.serializeRoom();
  // Run real restoration before checking the internal structure, so this catches the user-facing release regression.
  const loaded = restore(stored);
  expect(validLogicalDayCycleState(s.state)).toBe(true);
  expect(rt.logicalDayCounterArms?.[sword.instanceId]).toBeUndefined();
  // A real earlier checkpoint contains this same, still live arm.
  const active = stored.session!.replaySnapshots.find(cp => cp.state.abilityRuntime!.logicalDayCounterArms?.[sword.instanceId])!;
  expect(active).toBeDefined();
  const inPlay = json(active.state);
  const arm = inPlay.abilityRuntime!.logicalDayCounterArms![sword.instanceId]!;
  expect(arm).toMatchObject({ armedRound: 1, controllerId: 'p4' });
  expect(inPlay.cards.find(c => c.instanceId === sword.instanceId)!.zone).toBe('attack_area');
  const other = inPlay.cards.find(c => c.instanceId !== sword.instanceId && c.zone === 'attack_area');
  if (other) clearTransientCardTransformState(inPlay, other.instanceId);
  clearTransientCardTransformState(inPlay, sword.instanceId);
  expect(inPlay.abilityRuntime!.logicalDayCounterArms![sword.instanceId]).toEqual(arm);
  expect(validLogicalDayCycleState(inPlay)).toBe(true);

  for (const makeInert of [
    (v: typeof inPlay) => { v.cards.find(c => c.instanceId === sword.instanceId)!.zone = 'skill';
      v.abilityRuntime!.cardState[sword.instanceId]!.active = false; },
    (v: typeof inPlay) => { v.abilityRuntime!.cardState[sword.instanceId]!.faceDown = true; },
  ]) {
    const inert = json(inPlay);
    makeInert(inert);
    // A truly invalid arm must still fail the unchanged validation contract.
    expect(validLogicalDayCycleState(inert)).toBe(false);
    clearTransientCardTransformState(inert, sword.instanceId);
    expect(validLogicalDayCycleState(inert)).toBe(true);
    expect(inert.abilityRuntime!.events).toContainEqual(proof);
  }

  const points = stored.session!.replaySnapshots.filter(cp => cp.state.round.activePhase === 'round_end' &&
    cp.state.cards.some(c => c.instanceId === sword.instanceId && c.zone === 'skill'));
  expect(points.length).toBeGreaterThanOrEqual(2);
  for (const cp of points.slice(-2)) {
    expect(validLogicalDayCycleState(cp.state)).toBe(true);
  }
  expect(loaded.restoreToReplayCheckpoint('host', points.at(-1)!.checkpointId)).toBe(true);
  expect(loaded.session!.state.abilityRuntime!.logicalDayCounterArms?.[sword.instanceId]).toBeUndefined();
  expect(loaded.session!.state.abilityRuntime!.events).toContainEqual(proof);
  expect(loaded.stepSoloAi('host')).toMatchObject({ acted: true, actionType: 'start_round' });
  const second = restore(loaded.serializeRoom()).session!;
  expect(second.state.round).toMatchObject({ roundNumber: 2, activePhase: 'preparation' });
  expect(second.state.ruleOverrides?.logicalDayByPlayer?.p4).toBe(1);
  expect(second.state.abilityRuntime!.logicalDayCounterArms?.[sword.instanceId]).toBeUndefined();
  expect(second.state.abilityRuntime!.events).toContainEqual(proof);

  const bad = json(stored);
  bad.session!.state.players[3]!.mana++;
  expect(() => restore(bad)).toThrow();
}, 70000);

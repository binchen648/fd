import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns, resolveTargetCandidates } from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const selector = { type: 'player', selector: 'opponents_encountered_on_battlefield_this_round' };
const restorePackKind = 'trusted_authoring_fixture' as const;

it('selects actual same-round battlefield encounters after separation and restore', () => {
  let session = createMatchSession({ seed: 751, humanPlayerIds: ['p1', 'p2', 'p3'] });
  const state = session.state;
  state.round.activePhase = 'action';
  state.round.prioritySeat = 2;
  state.currentSituationModifiers = [];
  state.eventPlacements = [];
  state.modeState = {};
  for (const player of state.players) {
    player.locationId = 'magic_workshop';
    player.mana = 12;
  }
  state.players[0]!.locationId = 'miyama_town';
  initializeActionTurns(state);
  const move = session.dispatchPlayerAction('p2', { type: 'normal_move', locationId: 'miyama_town' });
  expect(move.rejection).toBeUndefined();

  state.round.prioritySeat = 1;
  state.ruleOverrides = { ...state.ruleOverrides, ignoreEngagementForMovementPlayerIds: ['p1'] };
  const separate = session.dispatchPlayerAction('p1', { type: 'normal_move', locationId: 'shinto' });
  expect(separate.rejection).toBeUndefined();
  state.round.prioritySeat = 3;
  const laterVisit = session.dispatchPlayerAction('p3', { type: 'normal_move', locationId: 'miyama_town' });
  expect(laterVisit.rejection).toBeUndefined();

  const snapshot = session.serializeSession();
  const forged = structuredClone(snapshot);
  forged.state.abilityRuntime!.battlefieldEncountersThisRound!.round++;
  expect(() => restoreMatchSession(forged, { restorePackKind })).toThrow();
  session = restoreMatchSession(snapshot, { restorePackKind });
  const before = session.getState();
  expect(resolveTargetCandidates(session.state, 'p1', '', selector)).toEqual(['p2']);
  expect(session.getState()).toEqual(before);
  advanceAbilityPhase(session.state, 'battle', state.round.roundNumber + 1);
  expect(resolveTargetCandidates(session.state, 'p1', '', selector)).toEqual([]);
});

it('records an actual deployment encounter before either player moves away', () => {
  const session = createMatchSession({ seed: 752, humanPlayerIds: ['p1', 'p2'] });
  const state = session.state;
  state.round.activePhase = 'advance';
  state.round.prioritySeat = 2;
  state.currentSituationModifiers = [];
  state.eventPlacements = [];
  state.modeState = {};
  for (const player of state.players) {
    player.locationId = 'magic_workshop';
    player.mana = 12;
  }
  state.players[0]!.locationId = 'miyama_town';
  delete state.players[1]!.locationId;
  const deployed = session.dispatchPlayerAction('p2', { type: 'deploy_player', locationId: 'miyama_town' });
  expect(deployed.rejection).toBeUndefined();
  advanceAbilityPhase(state, 'action');
  initializeActionTurns(state);
  state.round.prioritySeat = 1;
  state.ruleOverrides = { ...state.ruleOverrides, ignoreEngagementForMovementPlayerIds: ['p1'] };
  const separate = session.dispatchPlayerAction('p1', { type: 'normal_move', locationId: 'shinto' });
  expect(separate.rejection).toBeUndefined();
  expect(resolveTargetCandidates(state, 'p1', '', selector)).toEqual(['p2']);
  expect(resolveTargetCandidates(state, 'p2', '', selector)).toEqual(['p1']);
});
import { beforeAll, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, currentEffectiveServantId, initializeActionTurns } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import {
  ARASH,
  ARASH_CLAIRVOYANCE,
  ARASH_DEVOTION,
  ARASH_DEVOTION_ABILITY,
  ARASH_STELLA,
  isArashServantDead,
  isHistoricalArashSource,
} from '../../src/ability/arash-stella';
import { finishOpening, humans, dispatch, playPair } from '../acceptance/seven-roster-test-helpers';
import { targetNativeLateServant } from '../acceptance/late-servant-seed';

const auth = { persistenceSecret: 'arash-book-native-history', persistenceScope: 'arash-book-native-history' };

function action(room: ReturnType<typeof createMatchSession>, round: number) {
  const s = room.state;
  advanceAbilityPhase(s, 'action', round);
  s.round.prioritySeat = 1;
  s.round.startingSeat = 1;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
  s.currentSituationCardId = 'situation.turning_point';
  delete s.currentSituationColorToken;
  refreshDerivedCardPlayForbids(s);
  for (const p of s.players) {
    p.vp = p.id === 'p2' ? 35 : 13;
    p.locationId = 'magic_workshop';
  }
  s.players[0]!.locationId = 'miyama_town';
  s.players[0]!.mana = 20;
  if (round === 7) s.players[0]!.commandSpells = 1;
  initializeActionTurns(s);
}

function settle(room: ReturnType<typeof createMatchSession>) {
  const s = room.state;
  Object.assign(s.round, { activePhase: 'battle', startingSeat: 1, prioritySeat: 7 });
  for (const p of s.players) p.locationId = 'magic_workshop';
  expect(room.passPriority('p7').ok).toBe(true);
  expect(room.state.round.activePhase).toBe('round_end');
}

let replaced: ReturnType<ReturnType<typeof createMatchSession>['serializeSession']>;

beforeAll(() => {
  const r = targetNativeLateServant(ARASH, 77, seed => {
    const room = createMatchSession({
      ...auth,
      seed,
      preserveRosterOrder: true,
      randomizeInitialSeats: false,
      humanPlayerIds: humans,
      startingMasterIds: ['master.shinji', 'master.sakura', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
      startingServantIds: ['servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.tomoe', 'servant.kintoki', 'servant.jeanne', 'servant.medea'],
    });
    finishOpening(room);
    action(room, 7);
    dispatch(room, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'p1-master.shinji.command-spell',
      abilityId: 'command-spell.gain-mana',
    });
    return room;
  }, settle);
  expect(r.state.players[0]!.servantCardId).toBe(ARASH);
  replaced = r.serializeSession();
});

it('authenticates genuine Book replacement into Arash for S1 Sacred Devotion and rejects forged skill slots', () => {
  const r = restoreMatchSession(replaced, auth);
  const s1 = r.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === ARASH_DEVOTION)!;
  expect(s1.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);
  expect(s1.zone).toBe('skill');

  const actual = r.state.abilityRuntime!.events.find(e => e.type === 'servant_replaced' && e.details?.servantDefinitionId === ARASH)!;
  expect(actual).toBeDefined();
  expect(isHistoricalArashSource(r.state, s1.instanceId, ARASH_DEVOTION, 'p1', 8, r.state.abilityRuntime!.events.length)).toBe(true);
  expect(isHistoricalArashSource(r.state, s1.instanceId, ARASH_DEVOTION, 'p2', 8, r.state.abilityRuntime!.events.length)).toBe(false);

  const bad = structuredClone(r.state);
  const forged = bad.abilityRuntime!.events.find(e => e.type === 'servant_replaced' && e.details?.servantDefinitionId === ARASH)!;
  const slots = JSON.parse(forged.details!.skillInstances!);
  slots[0][0] = 'servant-replace-skill-999999';
  forged.details!.skillInstances = JSON.stringify(slots);
  expect(isHistoricalArashSource(bad, s1.instanceId, ARASH_DEVOTION, 'p1', 8, bad.abilityRuntime!.events.length)).toBe(false);

  advanceAbilityPhase(r.state, 'preparation', 8);
  r.state.round.prioritySeat = 1;
  r.state.eventPlacements = [];
  r.state.currentSituationModifiers = [];
  r.state.currentSituationCardId = 'situation.turning_point';
  delete r.state.currentSituationColorToken;
  refreshDerivedCardPlayForbids(r.state);
  for (const p of r.state.players) p.vp = 10;
  r.state.players[0]!.vp = 20;

  const res = r.dispatchPlayerAction('p1', {
    type: 'activate_ability',
    cardInstanceId: s1.instanceId,
    abilityId: ARASH_DEVOTION_ABILITY,
  });
  expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
  expect(r.state.players[0]!.vp).toBe(21); // non-climax round 8 -> +1 VP
});

it('genuine Book-replaced Arash can play Stella, trigger death & unified exile, and restore across rounds', () => {
  const r = restoreMatchSession(replaced, auth);
  const s1 = r.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === ARASH_DEVOTION)!;
  const s2 = r.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === ARASH_CLAIRVOYANCE)!;
  const s3 = r.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === ARASH_STELLA)!;
  expect(s3.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);

  action(r, 8);
  r.state.players[0]!.locationId = 'miyama_town';
  r.state.players[1]!.locationId = 'miyama_town';
  dispatch(r, 'p1', { type: 'skip_normal_move' });
  playPair(r, 'p1', s3.instanceId);

  r.state.round.activePhase = 'battle';
  (r as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  for (let i = 0; i < 20; i++) {
    const rt = r.state.abilityRuntime!;
    if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
    const step = rt.pendingDecision
      ? r.dispatchPlayerAction(rt.pendingDecision.controllerId, {
          type: 'choose_target',
          decisionId: rt.pendingDecision.id,
          selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
        })
      : r.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
          type: 'decline_this_window',
          windowId: rt.responseWindows[0]!.id,
        });
    expect(step.ok, JSON.stringify(step.rejection)).toBe(true);
  }

  expect(isArashServantDead(r.state, 'p1')).toBe(true);
  expect(currentEffectiveServantId(r.state, 'p1')).toBeUndefined();
  expect(r.state.cards.find(c => c.instanceId === s1.instanceId)!.zone).toBe('skill');
  expect(r.state.cards.find(c => c.instanceId === s2.instanceId)!.zone).toBe('removed_from_game');
  expect(r.state.cards.find(c => c.instanceId === s3.instanceId)!.zone).toBe('removed_from_game');

  // Same-round restore succeeds for Book-replaced Stella death
  const restoredSameRound = restoreMatchSession(r.serializeSession(), auth);
  expect(isArashServantDead(restoredSameRound.state, 'p1')).toBe(true);

  // Cross-round restore (round 9 preparation) also succeeds and S1 remains usable
  advanceAbilityPhase(restoredSameRound.state, 'preparation', 9);
  restoredSameRound.state.round.prioritySeat = 1;
  const restoredNextRound = restoreMatchSession(restoredSameRound.serializeSession(), auth);
  expect(isArashServantDead(restoredNextRound.state, 'p1')).toBe(true);
  expect(currentEffectiveServantId(restoredNextRound.state, 'p1')).toBeUndefined();
}, 15_000);

it('restores cleanly when Shinji+Arash dies via Stella and later replaces servant via genuine Book of False Attendant', () => {
  const room = createMatchSession({
    ...auth,
    seed: 20261291,
    preserveRosterOrder: true,
    randomizeInitialSeats: false,
    humanPlayerIds: humans,
    startingMasterIds: ['master.shinji', 'master.sakura', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: ['servant.arash', 'servant.drake', 'servant.achilles', 'servant.tomoe', 'servant.kintoki', 'servant.jeanne', 'servant.medea'],
  });
  finishOpening(room);
  action(room, 6);
  room.state.players[0]!.locationId = 'miyama_town';
  room.state.players[1]!.locationId = 'miyama_town';
  const s3 = room.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === ARASH_STELLA)!;
  dispatch(room, 'p1', { type: 'skip_normal_move' });
  playPair(room, 'p1', s3.instanceId);

  room.state.round.activePhase = 'battle';
  (room as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  for (let i = 0; i < 20; i++) {
    const rt = room.state.abilityRuntime!;
    if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
    const step = rt.pendingDecision
      ? room.dispatchPlayerAction(rt.pendingDecision.controllerId, {
          type: 'choose_target',
          decisionId: rt.pendingDecision.id,
          selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
        })
      : room.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
          type: 'decline_this_window',
          windowId: rt.responseWindows[0]!.id,
        });
    expect(step.ok, JSON.stringify(step.rejection)).toBe(true);
  }
  expect(isArashServantDead(room.state, 'p1')).toBe(true);
  expect(currentEffectiveServantId(room.state, 'p1')).toBeUndefined();

  // Round 7: Shinji spends last command spell -> Book replaces dead Arash with a new live servant
  action(room, 7);
  dispatch(room, 'p1', {
    type: 'activate_ability',
    cardInstanceId: 'p1-master.shinji.command-spell',
    abilityId: 'command-spell.gain-mana',
  });
  settle(room);
  const newServantId = room.state.players[0]!.servantCardId;
  expect(newServantId).not.toBe(ARASH);
  expect(currentEffectiveServantId(room.state, 'p1')).toBe(newServantId);

  // Restore after death + Book replacement must succeed and preserve the new live servant identity
  const restored = restoreMatchSession(room.serializeSession(), auth);
  expect(restored.state.players[0]!.servantCardId).toBe(newServantId);
  expect(currentEffectiveServantId(restored.state, 'p1')).toBe(newServantId);
}, 15_000);

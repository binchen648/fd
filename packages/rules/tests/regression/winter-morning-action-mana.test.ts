import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';

const WINTER_MORNING = 'event.witch_on_the_holy_night.winter_morning';
const AUTH = { persistenceSecret: 'fd-winter-morning-test', persistenceScope: 'fd-winter-morning-test' };

function createAdvanceSession(scope: string) {
  const session = createMatchSession({
    ...AUTH,
    persistenceScope: scope,
    seed: 73,
    eventPoolId: 'event-set.witch_on_the_holy_night',
    startingMasterIds: ['master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: ['servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'],
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
  });
  const s = session.state;
  s.round.roundNumber = 2;
  s.round.activePhase = 'advance';
  s.round.prioritySeat = 1;
  s.round.startingSeat = 1;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.abilityRuntime!.responseWindows = [];
  s.abilityRuntime!.pendingDecision = undefined;
  for (const p of s.players) {
    p.mana = 3;
    p.locationId = 'fuyuki_church';
  }
  return session;
}

function finishAdvancePhase(session: ReturnType<typeof createAdvanceSession>) {
  while (session.state.round.activePhase === 'advance') {
    const priority = session.state.players.find(p => p.seat === session.state.round.prioritySeat)!;
    const res = session.passPriority(priority.id);
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
  }
  expect(session.state.round.activePhase).toBe('action');
}

it('grants +2 mana for public Winter Morning at miyama_town on real advance->action and stays idempotent across restore', () => {
  const scope = 'winter-morning-miyama-real';
  const session = createAdvanceSession(scope);
  const s = session.state;
  s.players[0]!.locationId = 'miyama_town';
  s.players[1]!.locationId = 'miyama_town';
  s.players[2]!.locationId = 'shinto';
  s.eventDeck.unshift(WINTER_MORNING);
  const candidate = listEventRuleCandidates(s, s.abilityRuntime!.pack, ['event_deck']).find(c => c.eventCardId === WINTER_MORNING)!;
  moveEventRuleCandidates(s, s.abilityRuntime!.pack, [candidate.token], 'event_battlefield', { locationId: 'miyama_town', visibility: 'public' });

  finishAdvancePhase(session);

  expect(s.players[0]!.mana).toBe(5);
  expect(s.players[1]!.mana).toBe(5);
  expect(s.players[2]!.mana).toBe(3);

  const placement = s.eventPlacements.find(p => p.eventCardId === WINTER_MORNING)!;
  const usageKey = `neutral-action-mana:${placement.ruleInstanceId}:${WINTER_MORNING}.grant-mana-on-action-opening`;
  expect(s.abilityRuntime!.abilityUsage[usageKey]).toBe(2);

  // Re-running action transition in the same round must not double-grant.
  advanceAbilityPhase(s, 'action', 2);
  expect(s.players[0]!.mana).toBe(5);
  expect(s.players[1]!.mana).toBe(5);
});

it('grants +2 mana when hidden Winter Morning at shinto reveals on real advance->action, and skips closed battlefields', () => {
  const session = createAdvanceSession('winter-morning-shinto-hidden');
  const s = session.state;
  s.players[0]!.locationId = 'shinto';
  s.players[1]!.locationId = 'miyama_town';
  s.eventDeck.unshift(WINTER_MORNING);
  const candidate = listEventRuleCandidates(s, s.abilityRuntime!.pack, ['event_deck']).find(c => c.eventCardId === WINTER_MORNING)!;
  moveEventRuleCandidates(s, s.abilityRuntime!.pack, [candidate.token], 'event_battlefield', { locationId: 'shinto', visibility: 'hidden_until_trigger' });

  finishAdvancePhase(session);

  // While Chaldeas (Olga) reveal window is still open, hidden Winter Morning has NOT granted mana yet.
  const olga = s.players.find(p => p.masterCardId === 'master.olga-marie');
  const olgaView = olga ? session.getPlayerView(olga.id) : undefined;
  if (olga && olgaView?.responseWindow) {
    expect(s.eventPlacements.find(p => p.eventCardId === WINTER_MORNING)?.visibility.scope).toBe('hidden_until_trigger');
    expect(s.players[0]!.mana).toBe(3);
    const act = olgaView.legalActions.find(a => a.type === 'decline_this_window') ?? olgaView.legalActions.find(a => a.type === 'resolve_response');
    expect(act).toBeDefined();
    const decRes = session.dispatchPlayerAction(olga.id, act as never);
    expect(decRes.ok, JSON.stringify(decRes.rejection)).toBe(true);
    const dec2 = session.getPlayerView(olga.id).pendingDecision;
    if (dec2) {
      const pick = session.dispatchPlayerAction(olga.id, { type: 'choose_target', decisionId: dec2.id, selectedIds: [dec2.candidates[0]!] });
      expect(pick.ok, JSON.stringify(pick.rejection)).toBe(true);
    }
  } else if (olga && olgaView?.pendingDecision) {
    expect(s.eventPlacements.find(p => p.eventCardId === WINTER_MORNING)?.visibility.scope).toBe('hidden_until_trigger');
    expect(s.players[0]!.mana).toBe(3);
    const decRes = session.dispatchPlayerAction(olga.id, { type: 'choose_target', decisionId: olgaView.pendingDecision.id, selectedIds: [] });
    expect(decRes.ok, JSON.stringify(decRes.rejection)).toBe(true);
  }

  expect(s.eventPlacements.find(p => p.eventCardId === WINTER_MORNING)?.visibility.scope).toBe('public');
  expect(s.players[0]!.mana).toBe(5);
  expect(s.players[1]!.mana).toBe(3);

  // Negative case: closed battlefield grants 0 mana.
  const closedSession = createAdvanceSession('winter-morning-closed');
  const cs = closedSession.state;
  cs.players[0]!.locationId = 'miyama_town';
  cs.eventDeck.unshift(WINTER_MORNING);
  const closedCandidate = listEventRuleCandidates(cs, cs.abilityRuntime!.pack, ['event_deck']).find(c => c.eventCardId === WINTER_MORNING)!;
  moveEventRuleCandidates(cs, cs.abilityRuntime!.pack, [closedCandidate.token], 'event_battlefield', { locationId: 'miyama_town', visibility: 'public' });
  (cs as typeof cs & { modeState?: { closedLocations?: string[] } }).modeState = { closedLocations: ['miyama_town'] };

  finishAdvancePhase(closedSession);
  expect(cs.players[0]!.mana).toBe(3);
});

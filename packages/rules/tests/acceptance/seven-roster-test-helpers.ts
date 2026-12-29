import { historicalFixtureRoster, scenarioFixtureOptions, finishOpeningSession, type ScenarioOverrides } from '../../../../e2e/support/fixed-roster-fixture';
import { createMatchRoom, type MatchRoom, type MatchRoomProjection, type MatchRoomConfig } from '../../src/match-room';
import { chooseFullMatchDecision } from '../../../../e2e/support/full-seven-player-driver';
import { expect } from 'vitest';
import { createMatchSession, listPlayableStartingServantIds, type MatchSessionConfig } from '../../src/match-session';
import type { AbilityCommand, LegalAction } from '../../src/ability/types';

// Historical fixtures assert specific master/servant combinations for their seeds.
export const referenceSevenMasters = [
  'master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie',
] as const;
export const referenceSevenServants = [
  'servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt',
  'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki',
] as const;

export const humans = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
export type Session = ReturnType<typeof createMatchSession>;

/** Finish real opening choices before constructing a bounded later-phase state. */
export function finishOpening(session: Session) {
  finishOpeningSession(session);
}

/** The production-servant art oracle alone needs dynamic complete catalog coverage.
 * The fixed masters/seed are the observed successful ca9eacbc baseline (seed 20261130).
 * Callers cannot choose a subset, alter the roster, or inject session settings. */
export function* createProductionServantArtCatalogSessions(): Generator<Session> {
  const ids = listPlayableStartingServantIds();
  for (let offset = 0; offset < ids.length; offset += 7) {
    const group = ids.slice(offset, offset + 7);
    for (const id of ids) { if (group.length === 7) break; if (!group.includes(id)) group.push(id); }
    yield createMatchSession({ humanPlayerId: 'p1', startingMasterIds: ['master.sieg','master.gatou','master.dan','master.olga-marie','master.alice','master.amakusa','master.fiore'], startingServantIds: group, preserveRosterOrder: true, seed: 20261130 });
  }
}

/** Fixed historical seat assignments for later-phase regression tests; actual opening always completes. */
export function createHistoricalFixtureSession(options: Parameters<typeof createMatchSession>[0] = {}, completeOpening = true) {
  const session = createMatchSession(historicalFixtureRoster(options));
  if (completeOpening) finishOpening(session);
  return session;
}

/** Explicitly select a fixed scenario and whether its real opening is pending or complete. */
export function createScenarioSession(id:string, version:number, opening:'complete'|'pending', options:ScenarioOverrides<MatchSessionConfig>={}) {
  if(opening!=='complete'&&opening!=='pending') throw new Error('Explicit scenario opening mode required');
  const session=createMatchSession(scenarioFixtureOptions<MatchSessionConfig>(id,version,options));
  if(opening==='complete')finishOpening(session);
  return session;
}
/** A fixed lobby, not an artificially started match. The test launches it and
 * calls finishOpeningMatchRoom only when its scenario requires a finished opening. */
export function createScenarioRoom(id:string,version:number,opening:'lobby',options:ScenarioOverrides<MatchRoomConfig>={}) {
  if(opening!=='lobby')throw new Error('Fixed room begins at the real lobby');
  return createMatchRoom(scenarioFixtureOptions<MatchRoomConfig>(id,version,options));
}

type RandomPurpose='catalog-admission'|'random-roster'|'seat-shuffle'|'draft';
function requireRandomPurpose(purpose:RandomPurpose, options:MatchSessionConfig) {
  if(!['catalog-admission','random-roster','seat-shuffle','draft'].includes(purpose))throw new Error('Explicit intentional random scenario purpose required');
  if(purpose!=='seat-shuffle'&&(options.startingMasterIds!==undefined||options.startingServantIds!==undefined||options.preserveRosterOrder===true))
    throw new Error('Full catalog random scenario must not fix a roster');
}
export function createIntentionalRandomSession(purpose:Exclude<RandomPurpose,'draft'>,options:MatchSessionConfig={}) {
  if((purpose as RandomPurpose)==='draft')throw new Error('Draft requires the room route');
  requireRandomPurpose(purpose,options);return createMatchSession(options);
}
export function createIntentionalRandomRoom(purpose:RandomPurpose,options:MatchRoomConfig={}) {
  requireRandomPurpose(purpose,options);return createMatchRoom(options);
}
/** Only for tests explicitly exploring the random production roster/seed mechanism. */
export function createRandomRosterSession(options?: Parameters<typeof createMatchSession>[0]) {
  return createMatchSession(options);
}

/** Intentionally random production draft: find an actually offered master, never mock the choices. */
export function draftOfferingMaster(masterId: string, seedStart = 20261227): MatchRoom {
  for (let offset = 0; offset < 256; offset++) {
    const room = createMatchRoom({ seed: seedStart + offset, hostClientId: 'host', emptySeats: true });
    room.manageBotSeat('host', 'fill_all');
    room.startDraft('host', { mode: 'saint_quartz_3x' });
    if (room.getProjection('host').draft?.myDraft?.masterChoices.includes(masterId)) return room;
  }
  throw new Error('No real 3X draft offered ' + masterId + ' within 256 fixed seeds');
}
export function createPostOpeningSession(options?: Parameters<typeof createMatchSession>[0]) {
  const session = createMatchSession({ ...options, startingMasterIds: options?.startingMasterIds ?? referenceSevenMasters, startingServantIds: options?.startingServantIds ?? referenceSevenServants });
  finishOpening(session);
  return session;
}

/** Bounded Gate B fixture, NOT a naturally reached seven-player match. Definitions
 * are the unmodified production pack. Only starting phase/resources/zones change. */
export function fixture(definitionId: string) {
  const session = createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260907, humanPlayerIds: humans });
  finishOpening(session);
  const source = session.state.cards.find(c => c.definitionId === definitionId)!;
  expect(source, definitionId).toBeDefined();
  const playerId = source.controllerPlayerId;
  const runtime = session.state.abilityRuntime!;
  session.state.round.activePhase = 'action';
  session.state.round.prioritySeat = session.state.players.find(p => p.id === playerId)!.seat;
  session.state.eventPlacements = [];
  session.state.currentSituationModifiers = [];
  Object.assign((session.state as any).modeState, { cardPlayForbids: [], closedLocations: [] });
  runtime.hostRequests = [];
  runtime.responseWindows = [];
  delete runtime.pendingDecision;
  for (const p of session.state.players) { p.mana = 12; p.locationId = 'magic_workshop'; }
  session.state.players.find(p => p.id === playerId)!.locationId = 'miyama_town';
  expect(session.dispatchPlayerAction(playerId, { type: 'skip_normal_move' }).ok).toBe(true);
  return { session, playerId, sourceId: source.instanceId };
}

export function player(session: Session, id: string) { return session.state.players.find(p => p.id === id)!; }
export function card(session: Session, id: string) { return session.state.cards.find(c => c.instanceId === id)!; }
export function active(session: Session, id: string) {
  card(session, id).zone = 'attack_area';
  card(session, id).visibility = { scope: 'public' };
  session.state.abilityRuntime!.cardState[id] = { active: true, faceDown: false, playedRound: session.state.round.roundNumber };
}
export function dispatch(session: Session, id: string, command: AbilityCommand) {
  const result = session.dispatchPlayerAction(id, command);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  return result;
}
export function activate(session: Session, id: string, sourceId: string, abilityId: string) {
  return dispatch(session, id, { type: 'activate_ability', cardInstanceId: sourceId, abilityId });
}
export function choose(session: Session, id: string, selectedIds: string[]) {
  const decision = session.getPlayerView(id).pendingDecision!;
  expect(decision).toBeDefined();
  return dispatch(session, id, { type: 'choose_target', decisionId: decision.id, selectedIds });
}
export function playPair(session: Session, id: string, sourceId: string) {
  dispatch(session, id, { type: 'stage_attack_card', cardInstanceId: sourceId });
  const supplement = session.getPlayerView(id).legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown);
  expect(supplement).toBeDefined();
  dispatch(session, id, supplement! as AbilityCommand);
  dispatch(session, id, { type: 'confirm_staged_attack' });
}
export function rejectAtomically(session: Session, id: string, command: AbilityCommand) {
  session.getPlayerView(id);
  const before = structuredClone(session.state);
  const result = session.dispatchPlayerAction(id, command);
  expect(result.ok).toBe(false);
  // Ability refusals can return no emissions. The Session deployment protocol
  // can instead return prior history, without its internal VFX receipts.
  if (result.events.length > 0) {
    const internalVisualReceiptTypes = new Set([
      'visual_deck_draw_committed',
      'visual_side_deck_draw_committed',
      'visual_discard_return_committed',
      'visual_card_transition_committed',
      'master_ascension_used',
    ]);
    expect(result.events).toEqual(
      before.abilityRuntime!.events.filter(event => !internalVisualReceiptTypes.has(event.type)),
    );
  }
  expect(session.state).toEqual(before);
}

export const isInteraction = (action: LegalAction) =>
  action.type === 'choose_target' || action.type === 'decline_this_window' || action.type === 'resolve_response';

// Keep seat order and the driver's interaction-before-priority policy.
export function routeSevenSeatDecision(session: Session, first: MatchRoomProjection,
  project: (clientId: string) => MatchRoomProjection, previous?: MatchRoomProjection) {
  const seats = [...first.seats].sort((a, b) => a.seat - b.seat);
  const selected = seats.find(seat => {
    const cached = seat.clientId === first.viewer.clientId ? first
      : seat.clientId === previous?.viewer.clientId ? previous : undefined;
    return cached ? cached.match!.view.legalActions.some(isInteraction)
      : session.hasProjectedInteraction(seat.playerId);
  }) ?? seats.find(seat => seat.playerId === first.match!.priorityPlayerId);
  if (!selected?.clientId) throw new Error('No projected decision owner');
  const owner = selected.clientId === first.viewer.clientId ? first : project(selected.clientId);
  return chooseFullMatchDecision(owner === first ? [first] : [first, owner]);
}

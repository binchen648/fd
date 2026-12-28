import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createMatchRoom, restoreMatchRoom, type MatchRoom } from '../../src/match-room';
import { canViewFaceDownEvents } from '../../src/core/rule-overrides';
import { indiaEventCatalogue } from '../../src/ability/peperoncino-era-cycle';
import { createMatchSession } from '../../src/match-session';
import { afterRoomKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';

const host = 'seat-1';
const watcher = 'j04-watcher';
const abilityId = 'chaldeas.swap-before-resolve';
const legacyPool = 'event-set.waxing_moon_ritual';

function body(room: MatchRoom, clientId: string) {
  return room.getProjection(clientId).match!;
}

function references(value: unknown, needle: string, path = ''): string[] {
  if (typeof value === 'string') return value.includes(needle) ? [path] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => references(child, needle, path + '.' + key));
}

function shintoPlacementLog(room: MatchRoom) {
  return room.session!.logs.find(row => row.type === 'event_placed' &&
    (row.payload?.placement as {locationId?: string} | undefined)?.locationId === 'shinto')!;
}

function setup(branch: string) {
  const room = createMatchRoom({
    roomId: 'j04-event-' + branch, seed: 20260907, hostClientId: host, manualAiSteps: true, eventPoolId: legacyPool,
    startingMasterIds: ['master.irisviel','master.olga-marie','master.gatou','master.shinji','master.waver','master.kiritsugu','master.kayneth'],
    startingServantIds: ['servant.hassanser','servant.hijikata','servant.diarmuid','servant.bedivere','servant.izou','servant.valkyrie','servant.hassan'],
    preserveRosterOrder: true,
  });
  for (let seat = 1; seat <= 7; seat++) {
    const clientId = 'seat-' + seat;
    if (clientId !== host) room.joinRoom({ clientId, displayName: clientId });
    room.selectSeat(clientId, seat);
  }
  room.joinRoom({ clientId: watcher, displayName: 'Watcher', role: 'spectator' });
  room.startMatch(host);
  afterRoomKiritsuguSetup(room);
  const session = room.session!;
  const seatFor = (id: string) => 'seat-' + session.state.players.find(row => row.masterCardId === id)!.seat;
  const peeker = seatFor('master.waver'), actor = seatFor('master.olga-marie'), opponent = seatFor('master.kayneth');
  const playerId = (clientId: string) => room.getProjection(clientId).seats.find(seat => seat.clientId === clientId)!.playerId;
  expect(canViewFaceDownEvents(session.state, playerId(peeker))).toBe(true);
  expect(canViewFaceDownEvents(session.state, playerId(opponent))).toBe(false);
  for (let cursor = 0; session.state.round.activePhase === 'round_start' && cursor < 12; cursor++) {
    const command = body(room, actor).view.legalActions.find(action => action.type === 'decline_this_window');
    expect(command).toBeDefined();
    expect(room.dispatchClientCommand(actor, command!).ok).toBe(true);
  }
  expect(session.state.round.activePhase).toBe('preparation');
  const dark = session.state.eventPlacements.find(row => row.locationId === 'shinto' && row.visibility.scope === 'hidden_until_trigger')!;
  expect(dark).toBeDefined();
  const original = dark.eventCardId;
  const originalLog = shintoPlacementLog(room);
  expect(originalLog.message).toContain(original);
  expect(body(room, peeker).zones.find(zone => zone.id === 'event_placements')?.cardIds).toContain(original);
  expect(body(room, peeker).peekedHiddenEvents).toContainEqual(expect.objectContaining({
    definitionId: original, locationId: 'shinto', key: expect.any(String),
  }));
  for (const clientId of [opponent, watcher]) {
    const snapshot = room.getProjection(clientId);
    expect(JSON.stringify(snapshot)).not.toContain(original);
    expect(snapshot.match!.pendingReveal).toBeUndefined();
    expect(snapshot.match!.peekedHiddenEvents).toBeUndefined();
  }

  // Same bounded phase entry as the existing Chaldeas acceptance suite. The placement
  // came from the real round start; neither it nor its reveal/replace receipt is seeded.
  session.state.round.activePhase = 'advance';
  session.state.round.prioritySeat = 7;
  session.advanceToNextDecision();
  const replacement = session.state.eventDeck!.at(-1)!;
  expect(replacement).not.toBe(original);
  for (const clientId of [peeker, actor, opponent, watcher]) {
    expect(body(room, clientId).pendingReveal).toMatchObject({ kind: 'event', locationId: 'shinto', id: original });
  }
  expect(session.state.eventPlacements.find(row => row.locationId === 'shinto')?.visibility.scope).toBe('hidden_until_trigger');
  return { room, actor, peeker, opponent, original, replacement, originalLog };
}

it('keeps the historical dark placement private after a real Chaldeas replacement and signed room reconnect', () => {
  const { room, actor, peeker, opponent, original, replacement, originalLog } = setup('swap');
  const context = room.getPersistenceContext();
  const preSwap = restoreMatchRoom(room.serializeRoom(), context);
  const command = body(preSwap, actor).view.legalActions.find(action =>
    action.type === 'resolve_response' && action.abilityId === abilityId);
  expect(command).toBeDefined();
  expect(preSwap.dispatchClientCommand(actor, command!).ok).toBe(true);
  expect(preSwap.session!.state.eventDeck?.at(-1)).toBe(original);
  expect(preSwap.session!.state.eventPlacements.find(row => row.locationId === 'shinto')).toMatchObject({
    eventCardId: replacement, visibility: { scope: 'public' },
  });
  const actualReveal = preSwap.session!.logs.find(row => row.type === 'event_revealed')!;
  expect(actualReveal.payload).toMatchObject({ placement: { eventCardId: replacement } });

  const outcomes = [preSwap, restoreMatchRoom(preSwap.serializeRoom(), context)];
  for (const [index, candidate] of outcomes.entries()) {
    for (const clientId of [opponent, watcher, peeker]) {
      if (index === 1) {
        candidate.disconnect(clientId);
        const credential = candidate.getIssuedCredential(clientId);
        candidate.authenticateClient(clientId, credential);
        expect(candidate.reconnect(credential).id).toBe(clientId);
      }
      const snapshot = candidate.getProjection(clientId);
      const match = snapshot.match!;
      if (clientId === opponent || clientId === watcher) {
        expect(references(snapshot, original), clientId + ' must not see the replaced dark face in any raw field').toEqual([]);
        expect(JSON.stringify(snapshot).includes(original)).toBe(false);
      }
      expect(match.pendingReveal).toBeUndefined();
      expect(match.peekedHiddenEvents?.some(row => row.locationId === 'shinto') ?? false).toBe(false);
      expect(match.logs.filter(entry => entry.type === 'event_drawn').every(entry => entry.message === 'event drawn')).toBe(true);
      expect(match.currentEventPlacements).toContainEqual(expect.objectContaining({ definitionId: replacement, visibility: 'public' }));
      expect(match.logs.find(entry => entry.id === actualReveal.id)?.payload).toMatchObject({
        placement: { eventCardId: replacement, visibility: { scope: 'public' } },
      });
      expect(match.logs.find(entry => entry.id === originalLog.id)?.payload?.placement).toEqual({
        locationId: 'shinto', hidden: true, visibility: { scope: 'hidden_until_trigger' },
      });
      const opening = match.logs.find(entry => entry.type === 'round_start');
      expect(opening?.payload?.events).toContainEqual({
        locationId: 'shinto', hidden: true, visibility: { scope: 'hidden_until_trigger' },
      });
      expect(JSON.stringify(opening?.payload?.events).includes(replacement)).toBe(false);
      expect(match.zones.find(zone => zone.id === 'event_placements')?.cardIds).not.toContain(original);
    }
  }
});

it('preserves the real public reveal without changing the earlier dark placement receipt', () => {
  const { room, actor, peeker, opponent, original, originalLog } = setup('keep');
  const command = body(room, actor).view.legalActions.find(action => action.type === 'decline_this_window');
  expect(command).toBeDefined();
  expect(room.dispatchClientCommand(actor, command!).ok).toBe(true);
  for (const clientId of [opponent, watcher]) {
    const view = body(room, clientId);
    expect(JSON.stringify(view.logs.find(entry => entry.id === originalLog.id))).not.toContain(original);
    expect(view.logs.find(entry => entry.type === 'event_revealed')?.payload).toMatchObject({
      placement: { eventCardId: original, visibility: { scope: 'public' } },
    });
    expect(view.currentEventPlacements).toContainEqual(expect.objectContaining({ definitionId: original, visibility: 'public' }));
  }

  // The peeker's private row clears on actual reveal, including signed reconnect.
  const postReveal = restoreMatchRoom(room.serializeRoom(), room.getPersistenceContext());
  for (const candidate of [room, postReveal]) {
    for (const clientId of [peeker, opponent, watcher]) {
      const view = body(candidate, clientId);
      expect(view.peekedHiddenEvents?.some(row => row.locationId === 'shinto') ?? false).toBe(false);
      expect(view.currentEventPlacements).toContainEqual(expect.objectContaining({
        definitionId: original, locationId: 'shinto', visibility: 'public',
      }));
    }
  }

  // Hold the original committed receipt fixed and introduce a later dark copy to
  // isolate the visibility boundary; this is not a second settled gameplay play.
  room.session!.state.eventPlacements.push({
    locationId: 'shinto', eventCardId: original, visibility: { scope: 'hidden_until_trigger' }, battleModifiers: [],
  });
  for (const clientId of [opponent, watcher]) {
    const view = body(room, clientId);
    const historicalReveal = view.logs.find(entry => entry.type === 'event_revealed');
    expect(historicalReveal?.payload).toMatchObject({
      placement: { eventCardId: original, visibility: { scope: 'public' } },
    });
    expect(historicalReveal?.payload).not.toHaveProperty('historicalSameDefinitionHidden');
    expect(JSON.stringify(view.logs.find(entry => entry.id === originalLog.id))).not.toContain(original);
    expect(view.currentEventPlacements.filter(placement => placement.definitionId === original)).toHaveLength(1);
  }
});

it('projects the authoritative printed clauses for every expansion event copy only after public reveal', () => {
  const archive = JSON.parse(readFileSync('data/authoring/masters/master.peperoncino.playtest.json', 'utf8')) as {
    cards: { id: string; printedText: string }[];
  };
  const source = archive.cards.find(card => card.id === 'master.peperoncino.skill.s4')!;
  const descriptors = new Map(source.printedText.split('\n').map(line => {
    const match = /^【([^】]+)】战果(?:\d+|X)，数量(\d+)：(.+)$/u.exec(line);
    if (!match) throw new Error('Missing expansion card print evidence: ' + line);
    return [match[1]!, { copies: Number(match[2]), clause: match[3]! }] as const;
  }));
  const catalogue = indiaEventCatalogue();
  expect(catalogue).toHaveLength([...descriptors.values()].reduce((n, card) => n + card.copies, 0));
  for (const [name, { copies }] of descriptors) {
    expect(catalogue.filter(card => card.name === name)).toHaveLength(copies);
  }
  const session = createMatchSession({ seed: 20261219, humanPlayerIds: ['p1', 'p2'] });
  session.state.eventPlacements = catalogue.map(card => ({
    eventCardId: card.id, locationId: 'miyama_town', visibility: { scope: 'hidden_until_trigger' },
    victoryPoints: card.printedReward ?? 4,
  }));
  const viewers = ['p1', 'p2', 'spectator:expansion-text'];
  for (const viewer of viewers) {
    const concealed = session.projectToClientState(viewer).currentEventPlacements ?? [];
    expect(concealed.every(row => row.visibility === 'hidden')).toBe(true);
    for (const card of catalogue) {
      expect(JSON.stringify(concealed)).not.toContain(card.id);
      expect(JSON.stringify(concealed)).not.toContain(descriptors.get(card.name)!.clause);
    }
  }
  const original = structuredClone(session.state.eventPlacements);
  for (const placement of session.state.eventPlacements) placement.visibility = { scope: 'public' };
  for (const viewer of viewers) {
    const placements = session.projectToClientState(viewer).currentEventPlacements ?? [];
    expect(placements.filter(row => row.visibility === 'public')).toHaveLength(catalogue.length);
    for (const card of catalogue) {
      expect(placements).toContainEqual(expect.objectContaining({
        visibility: 'public', definitionId: card.id, name: card.name,
        rulesText: descriptors.get(card.name)!.clause,
        poolVp: card.printedReward ?? 4,
      }));
    }
  }
  expect(session.state.eventPlacements.map(({ eventCardId, locationId, victoryPoints }) => ({ eventCardId, locationId, victoryPoints })))
    .toEqual(original.map(({ eventCardId, locationId, victoryPoints }) => ({ eventCardId, locationId, victoryPoints })));
});

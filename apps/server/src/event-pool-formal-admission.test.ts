import { expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createMatchRoom, createMatchSession, restoreMatchRoom, restoreMatchSession } from '@fd/rules';
import type { EventPoolsHttpResponse, RoomHttpResponse, ServerRoomMessage } from '@fd/rules/match-room-protocol';
import { effectiveEventPlacementVp } from '../../../packages/rules/src/ability/event-challenge';
import { createMatchServer } from './match-server';

const legacy = 'event-set.waxing_moon_ritual';
const moon = 'event-set.moon_holy_grail';
const witch = 'event-set.witch_on_the_holy_night';
const summer = 'event-set.midsummer';

it('offers only the three native event pools through the formal HTTP directory and new-room endpoint', async () => {
  const server = createMatchServer();
  const base = 'http://127.0.0.1:' + await server.listen(0);
  const create = (roomId: string, eventPoolId?: string) => fetch(base + '/rooms', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ roomId, eventPoolId }),
  });
  try {
    const response = await fetch(base + '/event-pools');
    expect(response.status).toBe(200);
    const directory = await response.json() as EventPoolsHttpResponse;
    expect(directory.defaultEventPoolId).toBe(moon);
    expect(directory.eventPools.map(pool => [pool.id, pool.cardCount])).toEqual([[moon, 20], [witch, 20], [summer, 20]]);
    expect(directory.eventPools.every(pool => !('cardIds' in pool))).toBe(true);

    const implicit = await create('j07-http-default');
    expect(implicit.status).toBe(201);
    const { projection } = await implicit.json() as RoomHttpResponse;
    expect(projection.eventPool).toMatchObject({ selectedId: moon, options: directory.eventPools });
    for (const [index, id] of [moon, witch, summer].entries()) {
      const selected = await create('j07-http-option-' + index, id);
      expect(selected.status).toBe(201);
      expect((await selected.json() as RoomHttpResponse).projection.eventPool?.selectedId).toBe(id);
    }
  } finally {
    await server.close();
  }
});

it('rejects creating a formal room on the compatibility-only pool', async () => {
  const server = createMatchServer();
  const port = await server.listen(0);
  const create = (roomId: string, eventPoolId: string) => fetch('http://127.0.0.1:' + port + '/rooms', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ roomId, eventPoolId }),
  });
  try {
    const rejected = await create('j07-no-legacy', legacy);
    expect(rejected.status).toBe(400);
    expect(server.hub.hasRoom('j07-no-legacy')).toBe(false);
    expect((await create('j07-unknown', 'event-set.unknown')).status).toBe(400);
  } finally {
    await server.close();
  }
});

it('rejects selecting the compatibility-only pool through the formal host WebSocket', async () => {
  const server = createMatchServer();
  const port = await server.listen(0);
  const create = (roomId: string, eventPoolId?: string) => fetch('http://127.0.0.1:' + port + '/rooms', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ roomId, eventPoolId }),
  });
  let socket: WebSocket | undefined;
  try {
    const response = await create('j07-ws-host', witch);
    expect(response.status).toBe(201);
    const room = await response.json() as RoomHttpResponse;
    socket = new WebSocket('ws://127.0.0.1:' + port + '/rooms/' + room.roomId + '?' + new URLSearchParams({
      clientId: room.clientId, reconnectToken: room.reconnectToken,
    }));
    const messages: ServerRoomMessage[] = [];
    socket.on('message', data => messages.push(JSON.parse(String(data)) as ServerRoomMessage));
    await expect.poll(() => messages.some(message => message.type === 'server:projection')).toBe(true);
    socket.send(JSON.stringify({ type: 'client:select_event_pool', requestId: 'legacy-selection', eventPoolId: legacy }));
    await expect.poll(() => messages.some(message => message.type === 'server:error' && message.requestId === 'legacy-selection')).toBe(true);
    expect(server.hub.getRoom(room.roomId).getProjection(room.clientId).eventPool?.selectedId).toBe(witch);
    socket.send(JSON.stringify({ type: 'client:select_event_pool', requestId: 'native-selection', eventPoolId: summer }));
    await expect.poll(() => messages.some(message =>
      message.type === 'server:projection' && message.projection.eventPool?.selectedId === summer)).toBe(true);
  } finally {
    socket?.close();
    await server.close();
  }
});

it('launches the local room on real Moon Holy Grail cards and signs the new default explicitly', () => {
  const room = createMatchRoom({ roomId: 'j07-local-default', seed: 20260905, manualAiSteps: true });
  expect(room.getProjection('host').eventPool?.selectedId).toBe(moon);
  expect(room.serializeRoom().eventPoolId).toBe(moon);
  room.startMatch('host');
  expect(room.session?.eventPoolId).toBe(moon);
  const snapshot = room.serializeRoom();
  const session = snapshot.session!;
  const pool = [...session.state.eventDeck!, ...session.state.eventPlacements.map(event => event.eventCardId)];
  expect(pool).toHaveLength(20);
  expect(new Set(pool).size).toBe(15);
  expect(pool.every(id => id.startsWith('event.moon_holy_grail.'))).toBe(true);
  expect(session.logs.find(entry => entry.type === 'session_start')?.payload?.eventPoolId).toBe(moon);
  const context = room.getPersistenceContext();
  expect(restoreMatchRoom(snapshot, context).session?.eventPoolId).toBe(moon);
  const { eventPoolId, ...unmarked } = snapshot;
  expect(eventPoolId).toBe(moon);
  expect(() => restoreMatchRoom(unmarked, context)).toThrow('Restored event pool does not match');
});

it('restores historical V1 lobby and signed match omissions as Waxing Moon Ritual, without publishing it as a new option', () => {
  const existing = createMatchRoom({ roomId: 'j07-existing-legacy', seed: 20260905, eventPoolId: legacy, manualAiSteps: true });
  const context = existing.getPersistenceContext();
  const lobby = existing.serializeRoom();
  expect(lobby).not.toHaveProperty('eventPoolId');
  expect(restoreMatchRoom(lobby, context).getProjection('host').eventPool?.selectedId).toBe(legacy);

  existing.startMatch('host');
  const snapshot = existing.serializeRoom();
  expect(snapshot).not.toHaveProperty('eventPoolId');
  expect(snapshot.session?.logs.find(entry => entry.type === 'session_start')?.payload).not.toHaveProperty('eventPoolId');
  const resumed = restoreMatchRoom(snapshot, context);
  expect(resumed.session?.eventPoolId).toBe(legacy);
  expect(resumed.session?.state.eventDeck).toEqual(existing.session?.state.eventDeck);
  expect(resumed.session?.state.eventDeck?.every(id => id.startsWith('event.waxing_moon_ritual.'))).toBe(true);
  expect(resumed.session?.getClientProjection('p1').contentPack).toEqual(existing.session?.getClientProjection('p1').contentPack);
  expect(restoreMatchRoom({ ...snapshot, eventPoolId: legacy }, context).session?.eventPoolId).toBe(legacy);
  expect(() => restoreMatchRoom({ ...snapshot, eventPoolId: witch }, context)).toThrow('Restored event pool does not match');
});

it('retains the low-level historical Session path for fixtures and legacy imports', () => {
  const persistenceSecret = 'j07-historical-session-only-test-secret';
  const persistenceScope = 'j07-historical-session';
  const options = { persistenceSecret, persistenceScope };
  const legacySession = createMatchSession(options);
  expect(legacySession.eventPoolId).toBe(legacy);
  const snapshot = legacySession.serializeSession();
  expect(snapshot.logs.find(entry => entry.type === 'session_start')?.payload).not.toHaveProperty('eventPoolId');
  expect(restoreMatchSession(snapshot, options).eventPoolId).toBe(legacy);
});

it('keeps the formal pool policy on unsigned online lobby restore while accepting an existing legacy lobby', async () => {
  const server = createMatchServer();
  const base = 'http://127.0.0.1:' + await server.listen(0);
  const post = (path: string, body: unknown) => fetch(base + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const restore = (room: ReturnType<typeof createMatchRoom>, snapshot = room.serializeRoom()) => post('/rooms/' + room.roomId + '/restore', {
    clientId: room.hostClientId, reconnectToken: room.getIssuedCredential(room.hostClientId), snapshot,
  });
  try {
    expect((await post('/rooms', { roomId: 'j07-current-lobby', eventPoolId: moon })).status).toBe(201);
    const lobby = server.hub.getRoom('j07-current-lobby');
    const snapshot = lobby.serializeRoom();
    const { eventPoolId, ...unmarked } = snapshot;
    expect(eventPoolId).toBe(moon);
    expect((await restore(lobby, unmarked)).status).toBe(400);
    expect((await restore(lobby, { ...snapshot, eventPoolId: legacy })).status).toBe(400);
    expect(server.hub.getRoom(lobby.roomId).getProjection(lobby.hostClientId).eventPool?.selectedId).toBe(moon);
    expect((await restore(lobby, snapshot)).status).toBe(200);

    server.hub.createRoom({ roomId: 'j07-original-lobby', eventPoolId: legacy });
    const original = server.hub.getRoom('j07-original-lobby');
    expect(original.serializeRoom()).not.toHaveProperty('eventPoolId');
    expect((await restore(original)).status).toBe(200);
    expect(server.hub.getRoom(original.roomId).getProjection(original.hostClientId).eventPool?.selectedId).toBe(legacy);
  } finally {
    await server.close();
  }
});

it('authenticates signed HTTP legacy resume without admitting that pool to fresh rooms', async () => {
  const server = createMatchServer();
  const base = 'http://127.0.0.1:' + await server.listen(0);
  try {
    server.hub.createRoom({ roomId: 'j07-legacy-wire', eventPoolId: legacy, manualAiSteps: true });
    const original = server.hub.getRoom('j07-legacy-wire');
    original.startMatch(original.hostClientId);
    const snapshot = original.serializeRoom();
    expect(snapshot).not.toHaveProperty('eventPoolId');
    const restore = (roomSnapshot: typeof snapshot) => fetch(base + '/rooms/j07-legacy-wire/restore', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        clientId: original.hostClientId, reconnectToken: original.getIssuedCredential(original.hostClientId), snapshot: roomSnapshot,
      }),
    });
    expect((await restore({ ...snapshot, eventPoolId: moon })).status).toBe(400);
    const resumed = await restore(snapshot);
    expect(resumed.status, await resumed.clone().text()).toBe(200);
    expect((await resumed.json() as RoomHttpResponse).projection.eventPool?.selectedId).toBe(legacy);
    expect(server.hub.getRoom(original.roomId).session?.state.eventDeck).toEqual(original.session?.state.eventDeck);
  } finally {
    await server.close();
  }
});

it('resumes Gawain’s pending real event challenge in a fresh default room', async () => {
  const server = createMatchServer();
  const base = 'http://127.0.0.1:' + await server.listen(0);
  const post = (path: string, body: unknown) => fetch(base + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  try {
    // Keep the original Gawain response fixture independent of future roster growth.
    const createRoom = server.hub.createRoom.bind(server.hub);
    vi.spyOn(server.hub, 'createRoom').mockImplementationOnce(config => createRoom({
      ...config, preserveRosterOrder: true,
      startingMasterIds: ['master.bazett','master.sion','master.amakusa','master.alice','master.fou','master.maiya','master.darnic'],
      startingServantIds: ['servant.gawain','servant.boudica','servant.ereshkigal','servant.napoleon','servant.tomoe','servant.medusa','servant.atalanta'],
    }));
    const created = await post('/rooms', { roomId: 'j07-gawain', seed: 683129967, emptySeats: true });
    expect(created.status).toBe(201);
    const { roomId, clientId, reconnectToken } = await created.json() as RoomHttpResponse;
    server.hub.startMatch(roomId, clientId);
    const originalRoom = server.hub.getRoom(roomId);
    expect(originalRoom.getProjection(clientId).match!.view.legalActions.some(command => command.type === 'resolve_response' && command.abilityId === 'sc-gawain-1.challenge')).toBe(true);
    const snapshot = originalRoom.serializeRoom();
    const response = await post('/rooms/' + roomId + '/restore', { clientId, reconnectToken, snapshot });
    expect(response.status, await response.clone().text()).toBe(200);
    const restored = server.hub.getRoom(roomId);
    const event = () => restored.session?.state.eventPlacements.find(row => row.eventCardId === 'event.moon_holy_grail.showdown');
    const initial = event();
    expect(initial?.visibility.scope).toBe('public');
    if (!initial) throw new Error('Missing real default-pool public event');
    const before = effectiveEventPlacementVp(initial);
    const view = () => restored.getProjection(clientId).match!.view;
    const challenge = view().legalActions.find(command => command.type === 'resolve_response' && command.abilityId === 'sc-gawain-1.challenge');
    if (challenge?.type !== 'resolve_response') throw new Error('Missing restored Gawain challenge window');
    expect(restored.dispatchClientCommand(clientId, challenge).ok).toBe(true);
    const choice = view().legalActions.find(command => command.type === 'choose_target');
    if (choice?.type !== 'choose_target') throw new Error('Missing native challenge payment');
    expect(choice.candidates.length).toBeGreaterThan(0);
    expect(restored.dispatchClientCommand(clientId, { type: 'choose_target', decisionId: choice.decisionId, selectedIds: [choice.candidates[0]!] }).ok).toBe(true);
    expect(event()?.challengedByPlayerIds).toEqual(['p1']);
    expect(effectiveEventPlacementVp(event()!)).toBe(before + 3);
  } finally {
    await server.close();
  }
});

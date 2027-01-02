import { afterEach, expect, it, vi } from 'vitest';
import { createMatchRoomHub, type RoomHttpResponse } from '@fd/rules';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import { createCipheriv, randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { WebSocket } from 'ws';
import { createMatchServer, type MatchServerHandle } from './match-server';
import { RoomStore } from './room-store';
import { decodeStoredRooms, encodeStoredRooms, type StoredRooms } from './room-store-codec';

const directories: string[] = [];
const servers: MatchServerHandle[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) await server.close();
  for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function stateFile() {
  const dir = mkdtempSync(join(tmpdir(), 'fd-recovery-')); directories.push(dir);
  return join(dir, 'rooms.json');
}
function start(file: string) {
  const server = createMatchServer({ stateFile: file } as Parameters<typeof createMatchServer>[0]);
  servers.push(server); return server;
}
async function post(port: number, path: string, body: unknown) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  expect(response.ok).toBe(true); return response.json() as Promise<RoomHttpResponse>;
}
async function connect(port: number, id: string, token: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/rooms/restart?clientId=${id}&reconnectToken=${token}`);
  const inbox: any[] = [];
  ws.on('message', data => inbox.push(JSON.parse(data.toString())));
  await new Promise<void>((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  async function next(predicate: (m: any) => boolean) {
    await expect.poll(() => inbox.findIndex(predicate)).toBeGreaterThanOrEqual(0);
    return inbox.splice(inbox.findIndex(predicate), 1)[0];
  }
  await next(m => m.type === 'server:projection');
  return { ws, next };
}

it('restores the mandatory Kiritsugu opening through authenticated sockets without repeating the replacement', async () => {
  const file = stateFile();
  const server = start(file);
  const port = await server.listen(0);
  // Keep the original seven-master draw for this Kiritsugu-specific recovery test.
  // The production default roster is intentionally free to grow.
  const hostClientId = 'host';
  server.hub.createRoom({
    roomId: 'restart',
    hostClientId,
    seed: 20260904,
    startingMasterIds: [
      'master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya',
      'master.gatou', 'master.irisviel', 'master.olga-marie',
    ],
  });
  const hostToken = server.hub.getRoom('restart').getIssuedCredential(hostClientId);
  const owner = await post(port, '/rooms/restart/join', { clientId: 'kiritsugu', displayName: 'Seat 6' });
  const spectator = await post(port, '/rooms/restart/join', { clientId: 'watch', displayName: 'Watch', role: 'spectator' });
  const h = await connect(port, hostClientId, hostToken);
  const c = await connect(port, owner.clientId, owner.reconnectToken);
  h.ws.send(JSON.stringify({ type: 'client:select_seat', seat: 1 }));
  await h.next(m => m.type === 'server:projection' && m.projection.viewer.playerId === 'p1');
  c.ws.send(JSON.stringify({ type: 'client:select_seat', seat: 6 }));
  await c.next(m => m.type === 'server:projection' && m.projection.viewer.playerId === 'p6');
  h.ws.send(JSON.stringify({ type: 'client:start_match' }));
  const initial = (await c.next(m => m.type === 'server:projection' && m.projection.match)).projection.match;
  expect(server.hub.getRoom('restart').session?.state.players.find(player => player.id === 'p6')?.masterCardId).toBe('master.kiritsugu');
  expect(initial.phase).toBe('round_start');
  const pending = initial.view.pendingDecision;
  expect(pending).toMatchObject({ abilityId: 'magus-killer.setup', min: 1, max: 1 });
  expect(pending.candidates).toHaveLength(12);
  expect(initial.view.players.every((p: { handCount: number }) => p.handCount === 0)).toBe(true);
  const selected = pending.candidates[0];
  await server.close();
  servers.splice(servers.indexOf(server), 1);

  const restored = start(file);
  const restoredPort = await restored.listen(0);
  const readCurrent = async (client: Awaited<ReturnType<typeof connect>>) => {
    client.ws.send(JSON.stringify({ type: 'client:request_projection' }));
    return (await client.next(msg => msg.type === 'server:projection')).projection.match;
  };
  const privateClient = await connect(restoredPort, owner.clientId, owner.reconnectToken);
  const publicClient = await connect(restoredPort, hostClientId, hostToken);
  const watcher = await connect(restoredPort, spectator.clientId, spectator.reconnectToken);
  const reopened = await readCurrent(privateClient);
  expect(reopened.view.pendingDecision).toEqual(pending);
  for (const reader of [publicClient, watcher]) {
    const publicView = await readCurrent(reader);
    expect(publicView.view.pendingDecision).toBeUndefined();
    expect(JSON.stringify(publicView)).not.toContain(selected);
  }
  const revision = reopened.view.revision;
  const choose = (requestId: string, selectedIds: string[]) => JSON.stringify({
    type: 'client:dispatch_command', requestId, expectedRevision: revision,
    command: { type: 'choose_target', decisionId: pending.id, selectedIds },
  });
  privateClient.ws.send(choose('empty', []));
  await privateClient.next(m => m.type === 'server:error' && m.requestId === 'empty');
  expect((await readCurrent(privateClient)).view.pendingDecision).toEqual(pending);
  privateClient.ws.send(choose('choose', [selected]));
  const settled = (await privateClient.next(m => m.type === 'server:projection' && m.projection.match?.view.revision > revision)).projection.match;
  expect(settled.view.pendingDecision).toBeUndefined();
  expect(settled.view.players.find((p: { id: string }) => p.id === 'p6')).toMatchObject({ handCount: 3, deckCount: 9 });
  privateClient.ws.send(choose('retry', [selected]));
  expect((await privateClient.next(m => m.type === 'server:error' && m.requestId === 'retry')).message).toContain('Stale');
  await restored.close();
  servers.splice(servers.indexOf(restored), 1);

  const completed = start(file);
  const completedPort = await completed.listen(0);
  const returning = await connect(completedPort, owner.clientId, owner.reconnectToken);
  const final = await readCurrent(returning);
  expect(final.view.pendingDecision).toBeUndefined();
  expect(final.logs.filter((entry: { message: string }) => entry.message === 'replace_one_deck_card_with_origin_bullet')).toHaveLength(1);
  expect(completed.hub.getRoom('restart').session!.state.cards.filter(c =>
    c.ownerPlayerId === 'p6' && c.definitionId === 'master.kiritsugu.deck.origin-bullet')).toHaveLength(1);
}, 20_000);


it('durably restores seven real identities and rejects stale/duplicate commands after a new server instance', async () => {
  const file = stateFile(); const server = start(file); const port = await server.listen();
  const credentials: any[] = [];
  for (let seat = 1; seat <= 7; seat++) {
    const credential = await post(port, seat === 1 ? '/rooms' : '/rooms/restart/join', seat === 1
      ? { roomId: 'restart', hostClientId: 's1', seed: 20260904 }
      : { clientId: `s${seat}`, displayName: `Seat ${seat}` });
    credentials.push(credential);
    const c = await connect(port, credential.clientId, credential.reconnectToken);
    c.ws.send(JSON.stringify({ type: 'client:select_seat', seat }));
    await c.next(m => m.type === 'server:projection' && m.projection.viewer.playerId === `p${seat}`); c.ws.close();
  }
  const lobbySeats = server.hub.project('restart', 's1').seats.map(({ seat, playerId, clientId }) => ({ seat, playerId, clientId }));
  expect(lobbySeats).toEqual(credentials.map((credential, index) => ({ seat: index + 1, playerId: `p${index + 1}`, clientId: credential.clientId })));
  const host = credentials[0]; const c = await connect(port, host.clientId, host.reconnectToken);
  c.ws.send(JSON.stringify({ type: 'client:start_match' }));
  await c.next(m => m.type === 'server:projection' && m.projection.status === 'running');
  // Preserve the original preparation/end-turn contract by completing new
  // opening decisions through authenticated sockets first.
  for (let i = 0; server.hub.getRoom('restart').session!.state.round.activePhase === 'round_start' && i < 12; i++) {
    // A private opening decision may belong to a seat other than the phase priority.
    const responders = credentials.map(credential => ({ credential, match: server.hub.project('restart', credential.clientId).match! }))
      .filter(({ match }) => match.view.legalActions.some(action => action.type === 'choose_target' || action.type === 'decline_this_window'));
    expect(responders).toHaveLength(1);
    const { credential, match } = responders[0]!;
    const responder = await connect(port, credential.clientId, credential.reconnectToken);
    const target = match.view.legalActions.find(action => action.type === 'choose_target');
    const command = target
      ? { type: 'choose_target', decisionId: target.decisionId, selectedIds: target.candidates.slice(0, target.min) }
      : match.view.legalActions.find(action => action.type === 'decline_this_window');
    expect(command).toBeDefined();
    responder.ws.send(JSON.stringify({ type: 'client:dispatch_command', expectedRevision: match.view.revision, command }));
    await responder.next(m => m.type === 'server:projection' && m.projection.match.view.revision > match.view.revision);
    responder.ws.close();
  }
  expect(server.hub.project('restart', 's1').match!.phase).toBe('preparation');
  const beforeProjection = server.hub.project('restart', 's1');
  const before = beforeProjection.match!;
  const beforeSeats = beforeProjection.seats.map(({ seat, playerId, clientId }) => ({ seat, playerId, clientId }));
  const roster = (roomHub: typeof server.hub) => roomHub.getRoom('restart').session!.state.players.map(({ id, seat, masterCardId, servantCardId }) => ({ id, seat, masterCardId, servantCardId }));
  const beforeRoster = roster(server.hub);
  expect(beforeSeats.map(s => s.seat)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  expect(beforeSeats.every(s => lobbySeats.some(lobby => lobby.playerId === s.playerId && lobby.clientId === s.clientId))).toBe(true);
  expect(new Set(beforeSeats.map(s => s.playerId)).size).toBe(7);
  expect(beforeSeats.map(({ playerId, seat }) => ({ playerId, seat }))).toEqual(beforeRoster.map(({ id, seat }) => ({ playerId: id, seat })).sort((a, b) => a.seat - b.seat));
  expect(beforeSeats).not.toEqual(lobbySeats);
  expect(beforeProjection.viewer).toMatchObject({ clientId: 's1', playerId: 'p1', isHost: true });
  await server.close(); servers.splice(servers.indexOf(server), 1);
  const restored = start(file); const newPort = await restored.listen();
  expect(restored.hub.hasRoom('restart')).toBe(true);
  const afterProjection = restored.hub.project('restart', 's1');
  expect(afterProjection.seats.map(({ seat, playerId, clientId }) => ({ seat, playerId, clientId }))).toEqual(beforeSeats);
  expect(roster(restored.hub)).toEqual(beforeRoster);
  expect(afterProjection.viewer).toEqual(beforeProjection.viewer);
  for (const credential of credentials) {
    expect(restored.hub.getRoom('restart').getIssuedCredential(credential.clientId)).toBe(credential.reconnectToken);
  }
  const after = afterProjection.match!;
  expect(after.round).toBe(before.round); expect(after.phase).toBe(before.phase);
  expect(after.view.legalActions).toEqual(before.view.legalActions);
  expect(restored.hub.project('restart', 's1').clients.every(c => !c.connected)).toBe(true);
  await expect(connect(newPort, host.clientId, 'wrong-token')).rejects.toThrow('401');
  await expect(connect(newPort, 's2', host.reconnectToken)).rejects.toThrow('401');
  expect(after.priorityPlayerId).toBe(before.priorityPlayerId);
  expect(after.priorityPlayerId).not.toBe('p1');
  const actorSeat = beforeSeats.find(seat => seat.playerId === after.priorityPlayerId)!;
  const actor = credentials.find(credential => credential.clientId === actorSeat.clientId)!;
  const hostSocket = await connect(newPort, host.clientId, host.reconnectToken);
  const revision = restored.hub.project('restart', actor.clientId).match!.view.revision;
  hostSocket.ws.send(JSON.stringify({ type: 'client:end_turn', expectedRevision: revision, requestId: 'wrong-priority' }));
  await hostSocket.next(m => m.type === 'server:error' && m.requestId === 'wrong-priority');
  expect(restored.hub.project('restart', actor.clientId).match!.view.revision).toBe(revision);
  hostSocket.ws.close();
  const socket = await connect(newPort, actor.clientId, actor.reconnectToken);
  socket.ws.send(JSON.stringify({ type: 'client:end_turn', expectedRevision: revision, requestId: 'accepted' }));
  await socket.next(m => m.type === 'server:projection' && m.projection.match.view.revision > revision);
  const accepted = structuredClone(restored.hub.serialize());
  socket.ws.send(JSON.stringify({ type: 'client:end_turn', expectedRevision: revision, requestId: 'duplicate' }));
  expect((await socket.next(m => m.type === 'server:error' && m.requestId === 'duplicate')).message).toContain('Stale');
  expect(restored.hub.serialize()).toEqual(accepted);
  const publicText = JSON.stringify(restored.hub.project('restart', 's2'));
  expect(publicText).not.toContain(host.reconnectToken); expect(publicText).not.toContain('persistenceSecret');
  for (const card of restored.hub.project('restart', 's1').match!.view.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'hand')) {
    expect(publicText).not.toContain(card.instanceId);
  }
  const disk = readFileSync(file, 'utf8'); expect(disk).not.toContain(host.reconnectToken); expect(disk).not.toContain('persistenceSecret');
  expect(JSON.parse(disk).version).toBe(2);
  expect(Buffer.byteLength(disk)).toBeLessThan(Buffer.byteLength(JSON.stringify(restored.hub.serialize())) / 3);
  socket.ws.close();
});

it('refuses a corrupt durable file instead of silently starting an empty hub', () => {
  const file = stateFile(); writeFileSync(file, '{broken');
  expect(() => start(file)).toThrow(/store|state|persist|JSON|key/i);
  expect(readFileSync(file, 'utf8')).toBe('{broken');
});

it('loads an authenticated v1 file and upgrades to compressed v2 on the next confirmed operation', async () => {
  const file = stateFile(); const server = start(file); const port = await server.listen();
  const host = await post(port, '/rooms', { roomId: 'restart', hostClientId: 'host' });
  const snapshot = server.hub.serialize();
  const contexts = snapshot.rooms.map(r => [r.roomId, server.hub.getRoom(r.roomId).getPersistenceContext()]);
  // Build the original format independently, including its original AAD.
  const iv = randomBytes(12); const legacy = createCipheriv('aes-256-gcm', readFileSync(`${file}.key`), iv);
  legacy.setAAD(Buffer.from('fd-room-store-v1'));
  const data = Buffer.concat([legacy.update(JSON.stringify({ version: 1, snapshot, contexts }), 'utf8'), legacy.final()]);
  await server.close(); servers.splice(servers.indexOf(server), 1);
  writeFileSync(file, JSON.stringify({ version: 1, iv: iv.toString('base64'), tag: legacy.getAuthTag().toString('base64'), data: data.toString('base64') }));
  const restored = start(file); const newPort = await restored.listen();
  expect(restored.hub.getRoom('restart').getIssuedCredential('host')).toBe(host.reconnectToken);
  await post(newPort, '/rooms/restart/join', { clientId: 'new', displayName: 'New' });
  expect(JSON.parse(readFileSync(file, 'utf8')).version).toBe(2);
});

it('rejects concurrent writers and authenticated ciphertext corruption, preserving disk evidence', async () => {
  const file = stateFile(); const server = start(file); const port = await server.listen();
  await post(port, '/rooms', { roomId: 'restart', hostClientId: 'host' });
  expect(() => start(file)).toThrow('active writer');
  await server.close(); servers.splice(servers.indexOf(server), 1);
  const original = JSON.parse(readFileSync(file, 'utf8'));
  const bytes = Buffer.from(original.data, 'base64'); bytes[0] = bytes[0]! ^ 1; original.data = bytes.toString('base64');
  writeFileSync(file, JSON.stringify(original)); const broken = readFileSync(file, 'utf8');
  expect(() => start(file)).toThrow('could not be validated'); expect(readFileSync(file, 'utf8')).toBe(broken);
});

it('does not acknowledge failed saves and blocks later mutations until restart from last durable state', async () => {
  const file = stateFile(); const server = start(file); const port = await server.listen();
  const host = await post(port, '/rooms', { roomId: 'restart', hostClientId: 'host' });
  const before = readFileSync(file, 'utf8');
  const received = new Promise<void>(done => server.server.once('request', () => done()));
  let pending!: ReturnType<typeof httpRequest>;
  const pendingResponse = new Promise<{ status: number; text: string }>(done => {
    pending = httpRequest(`http://127.0.0.1:${port}/rooms/restart/join`, { method: 'POST', headers: { 'content-type': 'application/json' } }, response => {
      let text = ''; response.on('data', part => { text += part; }); response.on('end', () => done({ status: response.statusCode!, text }));
    });
    pending.write('{"clientId":"pending",');
  });
  await received;
  const save = vi.spyOn(RoomStore.prototype, 'save').mockImplementation(() => { throw new Error('simulated disk failure'); });
  try {
    for (const id of ['failed', 'blocked']) {
      const r = await fetch(`http://127.0.0.1:${port}/rooms/restart/join`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId: id, displayName: id }) });
      expect(r.status).toBe(400); expect(await r.text()).toContain('storage unavailable');
    }
    expect((await fetch(`http://127.0.0.1:${port}/health`)).status).toBe(503);
    pending.end('"displayName":"Pending"}');
    expect(await pendingResponse).toMatchObject({ status: 400 });
    expect(server.hub.project('restart', 'host').clients.some(c => c.id === 'pending')).toBe(false);
    expect(server.hub.project('restart', 'host').clients.some(c => c.id === 'blocked')).toBe(false);
    expect(readFileSync(file, 'utf8')).toBe(before);
  } finally { save.mockRestore(); }
  await server.close(); servers.splice(servers.indexOf(server), 1);
  const recovered = start(file); await recovered.listen();
  expect(recovered.hub.project('restart', 'host').clients.map(c => c.id)).toEqual(['host']);
  expect(recovered.hub.getRoom('restart').getIssuedCredential('host')).toBe(host.reconnectToken);
});


it('round-trips exact signed bytes and only references unchanged same-room replay packs', () => {
  const hub = createMatchRoomHub();
  for (const roomId of ['pack-a', 'pack-b']) {
    hub.createRoom({ roomId, hostClientId: 'pack-host', seed: roomId === 'pack-a' ? 20260904 : 20260907 });
    hub.selectSeat(roomId, 'pack-host', 1);
    hub.startMatch(roomId, 'pack-host');
  }
  const snapshot = hub.serialize(false);
  const stored: StoredRooms = { version: 1, snapshot, contexts: snapshot.rooms.map(room =>
    [room.roomId, hub.getRoom(room.roomId).getPersistenceContext()]) };
  const before = JSON.stringify(stored);
  const compact = encodeStoredRooms(stored);
  const wire = JSON.parse(compact);
  expect(wire.version).toBe(2);
  expect(wire.replayPackRefs.map((entry: [string, number[]]) => entry[0])).toEqual(['pack-a', 'pack-b']);
  expect(JSON.stringify(decodeStoredRooms(compact))).toBe(before);
  expect(JSON.stringify(stored)).toBe(before);
  expect(compact.length).toBeLessThan(before.length);
  expect(JSON.stringify(decodeStoredRooms(before))).toBe(before);
  wire.replayPackRefs[0][1].push(wire.replayPackRefs[0][1][0]);
  expect(() => decodeStoredRooms(JSON.stringify(wire))).toThrow('Invalid durable replay pack index');

  // A prior hot-swapped pack is retained by value instead of borrowing the
  // current pack. The codec does not decide if that state is legal on restore.
  const altered = structuredClone(stored);
  const runtime = altered.snapshot.rooms[0]!.session!.replaySnapshots[0]!.state.abilityRuntime!;
  runtime.pack = { ...runtime.pack, cards: Object.fromEntries(Object.entries(runtime.pack.cards).slice(1)) };
  const encoded = encodeStoredRooms(altered);
  const rehydrated = decodeStoredRooms(encoded);
  expect(rehydrated.snapshot.rooms[0]!.session!.replaySnapshots[0]!.state.abilityRuntime!.pack.cards).toEqual(runtime.pack.cards);
  expect(JSON.stringify(rehydrated)).toBe(JSON.stringify(altered));
});

it('reads pre-optimization compressed storage with full signed replay history', async () => {
  const file = stateFile();
  const server = start(file);
  await server.listen();
  const { hub } = server;
  const roomId = 'restart';
  hub.createRoom({ roomId, hostClientId: 'host', seed: 20260907 });
  hub.selectSeat(roomId, 'host', 1);
  hub.startMatch(roomId, 'host');
  const room = hub.getRoom(roomId);
  const credential = room.getIssuedCredential('host');
  const before = hub.serialize(false);
  const contexts = [[roomId, room.getPersistenceContext()]];
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', readFileSync(file + '.key'), iv);
  cipher.setAAD(Buffer.from('fd-room-store-v2'));
  const data = Buffer.concat([cipher.update(gzipSync(JSON.stringify({ version: 1, snapshot: before, contexts }), { level: 1 })), cipher.final()]);
  writeFileSync(file, JSON.stringify({ version: 2, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') }));
  await server.close(); servers.splice(servers.indexOf(server), 1);
  const recovered = start(file);
  await recovered.listen();
  const nextRoom = recovered.hub.getRoom(roomId);
  expect(nextRoom.getIssuedCredential('host')).toBe(credential);
  expect(nextRoom.session!.replay).toEqual(room.session!.replay);
  expect(nextRoom.session!.replaySnapshots).toEqual(room.session!.replaySnapshots);
});
it('sends sync only to its viewer without rewriting the durable state', async () => {
  const file = stateFile(); const server = start(file); const port = await server.listen();
  const host = await post(port, '/rooms', { roomId: 'restart', hostClientId: 'host' });
  const guest = await post(port, '/rooms/restart/join', { clientId: 'watch', displayName: 'Watch', role: 'spectator' });
  const h = await connect(port, host.clientId, host.reconnectToken);
  const w = await connect(port, guest.clientId, guest.reconnectToken);
  const peer = vi.fn(); h.ws.on('message', peer);
  const save = vi.spyOn(RoomStore.prototype, 'save');
  try {
    w.ws.send(JSON.stringify({ type: 'client:request_projection', requestId: 'sync' }));
    const result = await w.next(msg => msg.type === 'server:projection' && msg.requestId === 'sync');
    expect(result.projection.viewer.clientId).toBe('watch');
    expect(save).not.toHaveBeenCalled();
    expect(peer).not.toHaveBeenCalled();
  } finally { save.mockRestore(); h.ws.close(); w.ws.close(); }
});

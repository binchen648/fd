import { randomInt } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { RoomStore, type RoomWriteProfile } from './room-store';
import {
  createMatchRoomHub,
  DEFAULT_EVENT_POOL_ID,
  LEGACY_IMPLICIT_EVENT_POOL_ID,
  listMatchEventPools,
  validateFormalMatchEventPoolId,
  resolveMatchRoomId,
  type ClientRoomMessage,
  type CreateRoomHttpRequest,
  type EventPoolsHttpResponse,
  type JoinRoomHttpRequest,
  type MatchRoomHub,
  type MatchRoom,
  type MatchRoomProjection,
  type PersistedRoomHttpRequest,
  type RoomHttpResponse,
  type ServerRoomMessage,
} from '@fd/rules';

interface ClientSocket {
  roomId: string;
  clientId: string;
  socket: WebSocket;
  room: MatchRoom;
}

export interface MatchServerHandle {
  hub: MatchRoomHub;
  server: Server;
  wss: WebSocketServer;
  listen(port?: number): Promise<number>;
  close(): Promise<void>;
}

function deepEqualJsonValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqualJsonValue(a[i], b[i])) return false;
    }
    return true;
  }
  if (Array.isArray(b)) return false;
  const recA = a as Record<string, unknown>;
  const recB = b as Record<string, unknown>;
  const keysA = Object.keys(recA);
  const keysB = Object.keys(recB);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const key = keysA[i]!;
    if (key !== keysB[i] || !deepEqualJsonValue(recA[key], recB[key])) return false;
  }
  return true;
}

function skipUtf8JsonString(buf: Buffer, startQuote: number): number {
  let i = startQuote + 1;
  while (i < buf.length) {
    const ch = buf[i]!;
    if (ch === 92 /* \ */) {
      i += 2;
      continue;
    }
    if (ch === 34 /* " */) return i + 1;
    i++;
  }
  return -1;
}

const REPLAY_SNAPSHOTS_MARKER_BUF = Buffer.from('"replaySnapshots":', 'utf8');
const REPLAY_SNAPSHOTS_SENTINEL = '__fd_replay_snapshots_sentinel__';
const REPLAY_SNAPSHOTS_SENTINEL_BUF = Buffer.from(REPLAY_SNAPSHOTS_SENTINEL, 'utf8');

function parseLargeRestoreBodyDedupingPacks(buf: Buffer): unknown {
  const markerIdx = buf.indexOf(REPLAY_SNAPSHOTS_MARKER_BUF);
  if (markerIdx === -1 || buf.indexOf(REPLAY_SNAPSHOTS_MARKER_BUF, markerIdx + REPLAY_SNAPSHOTS_MARKER_BUF.length) !== -1) {
    return JSON.parse(buf.toString('utf8'));
  }
  let pos = markerIdx + REPLAY_SNAPSHOTS_MARKER_BUF.length;
  while (pos < buf.length && (buf[pos] === 32 || buf[pos] === 9 || buf[pos] === 10 || buf[pos] === 13)) pos++;
  if (buf[pos] !== 91 /* [ */) return JSON.parse(buf.toString('utf8'));
  const arrayStart = pos;
  pos++;
  const elementRanges: Array<[number, number]> = [];
  let depth = 0;
  let elemStart = -1;
  let arrayEnd = -1;
  while (pos < buf.length) {
    const ch = buf[pos]!;
    if (ch === 34 /* " */) {
      if (elemStart === -1) elemStart = pos;
      const next = skipUtf8JsonString(buf, pos);
      if (next === -1) return JSON.parse(buf.toString('utf8'));
      pos = next;
      continue;
    }
    if (ch === 123 /* { */ || ch === 91 /* [ */) {
      if (elemStart === -1) elemStart = pos;
      depth++;
      pos++;
      continue;
    }
    if (ch === 125 /* } */) {
      depth--;
      if (depth < 0) return JSON.parse(buf.toString('utf8'));
      pos++;
      continue;
    }
    if (ch === 93 /* ] */) {
      if (depth === 0) {
        if (elemStart === -1 && elementRanges.length > 0) return JSON.parse(buf.toString('utf8'));
        if (elemStart !== -1) elementRanges.push([elemStart, pos]);
        arrayEnd = pos;
        break;
      }
      depth--;
      pos++;
      continue;
    }
    if (ch === 44 /* , */ && depth === 0) {
      if (elemStart === -1) return JSON.parse(buf.toString('utf8'));
      elementRanges.push([elemStart, pos]);
      elemStart = -1;
      pos++;
      continue;
    }
    if (elemStart === -1 && ch !== 32 && ch !== 9 && ch !== 10 && ch !== 13) {
      elemStart = pos;
    }
    pos++;
  }
  if (arrayEnd === -1 || elementRanges.length < 2) return JSON.parse(buf.toString('utf8'));
  if (buf.indexOf(REPLAY_SNAPSHOTS_SENTINEL_BUF) !== -1) return JSON.parse(buf.toString('utf8'));
  const outer = JSON.parse(
    buf.subarray(0, arrayStart).toString('utf8') +
      JSON.stringify(REPLAY_SNAPSHOTS_SENTINEL) +
      buf.subarray(arrayEnd + 1).toString('utf8'),
  ) as {
    snapshot?: { session?: { replaySnapshots?: unknown } };
  };
  if (outer?.snapshot?.session?.replaySnapshots !== REPLAY_SNAPSHOTS_SENTINEL) {
    return JSON.parse(buf.toString('utf8'));
  }
  const target: unknown[] = [];
  outer.snapshot.session.replaySnapshots = target;
  let lastPack: unknown;
  for (const [start, end] of elementRanges) {
    const item = JSON.parse(buf.subarray(start, end).toString('utf8')) as {
      state?: { abilityRuntime?: { pack?: unknown } };
    };
    const pack = item?.state?.abilityRuntime?.pack;
    if (pack && typeof pack === 'object' && !Array.isArray(pack)) {
      if (lastPack !== undefined && deepEqualJsonValue(pack, lastPack)) {
        item.state!.abilityRuntime!.pack = lastPack;
      } else {
        lastPack = pack;
      }
    }
    target.push(item);
  }
  return outer;
}

function readBody(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        const buf = chunks.length === 1 ? chunks[0]! : Buffer.concat(chunks);
        chunks.length = 0;
        resolve(buf.byteLength > 1_000_000 ? parseLargeRestoreBodyDedupingPacks(buf) : JSON.parse(buf.toString('utf8')) as unknown);
      } catch (error) {
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

function sendJson(response: ServerResponse, status: number, payload: unknown): void {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'content-type',
  });
  response.end(JSON.stringify(payload));
}

function roomResponse(hub: MatchRoomHub, projection: MatchRoomProjection): RoomHttpResponse {
  const client = projection.clients.find((candidate) => candidate.id === projection.viewer.clientId);
  if (!client) throw new Error(`Projection is missing viewer client ${projection.viewer.clientId}`);
  return {
    roomId: projection.roomId,
    clientId: client.id,
    reconnectToken: hub.getRoom(projection.roomId).getIssuedCredential(client.id),
    projection,
  };
}

function parseRoomPath(pathname: string): { roomId: string; action: 'join' | 'restore' } | undefined {
  const match = pathname.match(/^\/rooms\/([^/]+)\/(join|restore)$/);
  if (!match) return undefined;
  return { roomId: decodeURIComponent(match[1]!), action: match[2] as 'join' | 'restore' };
}

export interface RoomActionProfile {
  action: string;
  round: number | undefined;
  engineMs: number;
  persistMs: number;
  storage?: RoomWriteProfile;
  broadcastMs: number;
  projectionCount: number;
  totalProjectionBytes: number;
  maxProjectionBytes: number;
}

export function createMatchServer(input: {
  hub?: MatchRoomHub;
  stateFile?: string;
  onActionProfile?: (profile: RoomActionProfile) => void;
} = {}): MatchServerHandle {
  const hub = input.hub ?? createMatchRoomHub();
  const store = input.stateFile ? new RoomStore(input.stateFile) : undefined;
  try { store?.restore(hub); } catch (error) { store?.close(); throw error; }
  const sockets = new Set<ClientSocket>();
  let storageFailed = false;
  const assertStorage = () => { if (storageFailed) throw new Error('Durable storage unavailable; server restart required'); };
  const persist = (measure = false) => {
    assertStorage();
    try { return store?.save(hub, measure); } catch {
      storageFailed = true;
      for (const client of sockets) client.socket.close(1011, 'Durable storage unavailable');
      throw new Error('Durable storage unavailable; server restart required');
    }
  };

  const broadcastRoom = (roomId: string, event: string, actorProjection?: MatchRoomProjection, ack?: { socket: WebSocket; requestId: string | undefined }) => {
    let projectionCount = 0, totalProjectionBytes = 0, maxProjectionBytes = 0;
    for (const clientSocket of sockets) {
      if (clientSocket.roomId !== roomId || clientSocket.socket.readyState !== WebSocket.OPEN) continue;
      if (hub.getRoom(roomId) !== clientSocket.room) {
        clientSocket.socket.close(1008, 'Room replaced; reconnect required');
        continue;
      }
      // Reuse only the current command's actor view. Other recipients still get
      // their independently masked projection, including other seats in the room.
      const projection = actorProjection?.roomId === roomId && actorProjection.viewer.clientId === clientSocket.clientId
        ? actorProjection : hub.project(roomId, clientSocket.clientId);
      const bytes = sendSocket(clientSocket.socket, {
        type: 'server:projection',
        roomId,
        version: hub.version(roomId),
        projection,
        ...(ack?.socket === clientSocket.socket && ack.requestId ? { requestId:ack.requestId } : {}),
      }, !!input.onActionProfile);
      projectionCount++;
      totalProjectionBytes += bytes;
      maxProjectionBytes = Math.max(maxProjectionBytes, bytes);
      sendSocket(clientSocket.socket, {
        type: 'server:room_event',
        roomId,
        version: hub.version(roomId),
        event,
      });
    }
    return { projectionCount, totalProjectionBytes, maxProjectionBytes };
  };

  // Costs are measured before the callback. Do not leak recipient state or let
  // an observation callback interfere with an already committed action.
  const persistAndBroadcast = (roomId: string, event: string, engineStart: number,
    actorProjection?: MatchRoomProjection, action = event, ack?: { socket: WebSocket; requestId: string | undefined }) => {
    const profile = input.onActionProfile;
    if (!profile) {
      persist();
      broadcastRoom(roomId, event, actorProjection, ack);
      return;
    }
    const persistStart = performance.now();
    const storage = persist(true);
    const broadcastStart = performance.now();
    const bytes = broadcastRoom(roomId, event, actorProjection, ack);
    const broadcastEnd = performance.now();
    try {
      profile({
        action, round: hub.getRoom(roomId).session?.state.round.roundNumber,
        engineMs: persistStart - engineStart, persistMs: broadcastStart - persistStart,
        broadcastMs: broadcastEnd - broadcastStart, ...(storage ? { storage } : {}), ...bytes,
      });
    } catch { /* performance observations never alter an acknowledged game action */ }
  };

  // The timer itself is the generation token. No client-supplied step or actor
  // projection; every committed transition goes through persistence and the
  // same per-viewer redaction as any other authoritative command.
  const beats = new Map<string, ReturnType<typeof setTimeout>>();
  let closing = false;
  function cancelBeat(roomId: string) {
    clearTimeout(beats.get(roomId));
    beats.delete(roomId);
  }
  function canAdvance(room: MatchRoom) {
    if (closing || storageFailed || room.status !== 'running' || !room.manualAiSteps ||
        !room.session || room.session.humanPlayerIds.length !== 1 ||
        !hub.hasRoom(room.roomId) || hub.getRoom(room.roomId) !== room) return false;
    const human = room.seats.find(seat => seat.controller === 'human' && seat.playerId === room.session!.humanPlayerId);
    return !!human && room.seats.filter(seat => seat.controller === 'ai' && seat.aiConfig).length === 6 &&
      [...sockets].some(c => c.room === room && c.clientId === human.clientId && c.socket.readyState === WebSocket.OPEN);
  }
  function schedule(room: MatchRoom, delay = 280) {
    const {roomId} = room;
    if (!canAdvance(room) || beats.has(roomId)) return;
    const timer = setTimeout(() => {
      if (beats.get(roomId) !== timer) return;
      beats.delete(roomId);
      if (!canAdvance(room)) return;
      try {
        const start = input.onActionProfile ? performance.now() : 0;
        const result = hub.stepServerSolo(roomId);
        if (!result.acted && result.pauseReason !== 'match_complete') return;
        persistAndBroadcast(roomId, 'command_dispatched', start, undefined, `ai:${result.actionType ?? 'complete'}`);
        const play = result.actionType === 'confirm_staged_attack' || result.actionType === 'play_card';
        schedule(room, play ? 1300 : 280);
      } catch {
        // No automatic retry after a persistence, transport or simulation fault.
        for (const c of sockets) if (c.room === room) c.socket.close(1011, 'Room advancement unavailable');
      }
    }, delay);
    beats.set(roomId, timer);
    timer.unref();
  }
  for (const entry of hub.listRooms()) hub.getRoom(entry.roomId).enableSoloPacingOnLaunch();

  const server = createServer(async (request, response) => {
    try {
      if (request.method === 'OPTIONS') {
        sendJson(response, 204, {});
        return;
      }
      const requestUrl = new URL(request.url ?? '/', 'http://127.0.0.1');
      if (request.method === 'GET' && requestUrl.pathname === '/health') {
        sendJson(response, storageFailed ? 503 : 200, { ok: !storageFailed });
        return;
      }
      assertStorage();
      if (request.method === 'GET' && requestUrl.pathname === '/rooms') {
        assertStorage();
        sendJson(response, 200, { rooms: hub.listRooms() });
        return;
      }
      if (request.method === 'GET' && requestUrl.pathname === '/event-pools') {
        sendJson(response,200,{defaultEventPoolId:DEFAULT_EVENT_POOL_ID,eventPools:listMatchEventPools()} satisfies EventPoolsHttpResponse);
        return;
      }
      if (request.method === 'POST' && requestUrl.pathname === '/rooms') {
        const body = await readBody(request) as CreateRoomHttpRequest;
        assertStorage();
        const projection = hub.createRoom({
          roomId: resolveMatchRoomId(body),
          seed: body.seed ?? randomInt(1, 2 ** 32),
          randomizeInitialSeats: true,
          ...(body.eventPoolId !== undefined ? { eventPoolId: validateFormalMatchEventPoolId(body.eventPoolId) } : {}),
          ...(body.roomName ? { roomName: body.roomName } : {}),
          ...(body.emptySeats !== undefined ? { emptySeats: body.emptySeats } : {}),
          ...(body.hostClientId ? { hostClientId: body.hostClientId } : {}),
          ...(body.hostName ? { hostName: body.hostName } : {}),
        });
        persist();
        hub.getRoom(projection.roomId).enableSoloPacingOnLaunch();
        sendJson(response, 201, roomResponse(hub, projection));
        return;
      }
      const roomPath = parseRoomPath(requestUrl.pathname);
      if (request.method === 'POST' && roomPath?.action === 'join') {
        const body = await readBody(request) as JoinRoomHttpRequest;
        assertStorage();
        const projection = hub.joinRoom(roomPath.roomId, body);
        persist();
        sendJson(response, 200, roomResponse(hub, projection));
        broadcastRoom(roomPath.roomId, 'client_joined');
        return;
      }
      if (request.method === 'POST' && roomPath?.action === 'restore') {
        const body = await readBody(request) as PersistedRoomHttpRequest;
        assertStorage();
        const room = hub.getRoom(roomPath.roomId);
        room.authenticateClient(body.clientId, body.reconnectToken);
        if (body.clientId !== room.hostClientId || body.snapshot?.hostClientId !== body.clientId
          || body.snapshot.clients.find(client => client.id === body.clientId)?.reconnectToken !== body.reconnectToken) {
          throw new Error('Authenticated host and matching snapshot credentials required');
        }
        // An unsigned lobby/draft restore can't introduce a legacy pool into a formal room.
        // Existing legacy rooms and authenticated match sessions keep their historical choice.
        if (!body.snapshot.session && room.eventPoolId !== LEGACY_IMPLICIT_EVENT_POOL_ID) {
          validateFormalMatchEventPoolId(body.snapshot.eventPoolId === undefined
            ? LEGACY_IMPLICIT_EVENT_POOL_ID : body.snapshot.eventPoolId);
        }
        // A host's unsigned lobby snapshot cannot replace the room's launch policy.
        // Running snapshots keep their authenticated engine seating unchanged.
        if (!body.snapshot.session &&
            ((body.snapshot.randomizeInitialSeats !== undefined && typeof body.snapshot.randomizeInitialSeats !== 'boolean') ||
             (body.snapshot.randomizeInitialSeats === true) !== room.randomizesInitialSeatsOnLaunch)) {
          throw new Error('Restored initial seat policy does not match the server-owned room');
        }
        // readBody returns this untouched graph directly from JSON.parse.
        const projection = hub.restoreRoom(roomPath.roomId, body.snapshot, 'parsed_http_json');
        persist();
        sendJson(response, 200, roomResponse(hub, projection));
        cancelBeat(roomPath.roomId);
        hub.getRoom(roomPath.roomId).enableSoloPacingOnLaunch();
        broadcastRoom(roomPath.roomId, 'room_restored');
        return;
      }
      sendJson(response, 404, { code: 'not_found', message: 'Unknown route' });
    } catch (error) {
      sendJson(response, 400, {
        code: 'bad_request',
        message: error instanceof Error ? error.message : 'Request failed',
      });
    }
  });

  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    try {
      assertStorage();
      const requestUrl = new URL(request.url ?? '/', 'http://127.0.0.1');
      const match = requestUrl.pathname.match(/^\/rooms\/([^/]+)$/);
      if (!match) throw new Error('Unknown websocket route');
      const roomId = decodeURIComponent(match[1]!);
      const clientId = requestUrl.searchParams.get('clientId');
      const reconnectToken = requestUrl.searchParams.get('reconnectToken');
      if (!clientId) throw new Error('clientId is required');
      if (!reconnectToken) throw new Error('reconnectToken is required');
      hub.getRoom(roomId).authenticateClient(clientId, reconnectToken);
      wss.handleUpgrade(request, socket, head, (websocket) => {
        wss.emit('connection', websocket, request, roomId, clientId, reconnectToken);
      });
    } catch (error) {
      socket.write(`HTTP/1.1 401 Unauthorized\r\n\r\n${error instanceof Error ? error.message : 'Unauthorized'}`);
      socket.destroy();
    }
  });

  wss.on('connection', (socket: WebSocket, _request: IncomingMessage, roomId: string, clientId: string, reconnectToken: string) => {
    // Reconnect and registration share one synchronous boundary after authentication.
    const room = hub.getRoom(roomId);
    try {
      assertStorage();
      room.authenticateClient(clientId, reconnectToken);
      hub.reconnect(roomId, reconnectToken);
    } catch {
      socket.close(1008, 'Authentication failed');
      return;
    }
    const clientSocket = { roomId, clientId, socket, room };
    sockets.add(clientSocket);
    sendSocket(socket, {
      type: 'server:projection',
      roomId,
      version: hub.version(roomId),
      projection: hub.project(roomId, clientId),
    });

    const humanSocket = () => room.seats.some(seat => seat.controller === 'human' && seat.clientId === clientId);
    if (humanSocket()) schedule(room);
    socket.on('message', (raw) => {
      const message = parseSocketMessage(raw);
      if (!message) {
        sendSocket(socket, { type: 'server:error', roomId, code: 'bad_message', message: 'Invalid JSON message' });
        return;
      }
      try {
        assertStorage();
        if (hub.getRoom(roomId) !== room) throw new Error('Room replaced; authenticated reconnect required');
        room.authenticateClient(clientId, reconnectToken);
        // A sync request changes no durable state. Return the authenticated
        // viewer's existing bounded projection without writing or fanning out.
        if (message.type === 'client:request_projection') {
          sendSocket(socket, {
            type: 'server:projection', roomId, version: hub.version(roomId),
            projection: hub.project(roomId, clientId),
            ...(message.requestId !== undefined ? { requestId: message.requestId } : {}),
          });
          return;
        }
        const start = input.onActionProfile ? performance.now() : 0;
        const actorProjection = handleClientMessage(hub, roomId, clientId, message);
        persistAndBroadcast(roomId, message.type, start, actorProjection,
          message.type === 'client:dispatch_command' ? message.command.type : message.type, { socket,requestId:message.requestId });
        if (message.type === 'client:restore_replay') cancelBeat(roomId);
        if (['client:start_draft','client:draft_pick_servant','client:start_match','client:end_turn',
             'client:dispatch_command','client:consume_directive','client:restore_replay'].includes(message.type)) schedule(room);
      } catch (error) {
        sendSocket(socket, {
          type: 'server:error',
          ...(message.requestId ? { requestId: message.requestId } : {}),
          roomId,
          code: 'command_failed',
          message: error instanceof Error ? error.message : 'Command failed',
        });
      }
    });

    socket.on('close', () => {
      sockets.delete(clientSocket);
      if ([...sockets].some((candidate) => candidate.roomId === roomId && candidate.clientId === clientId)) return;
      try {
        if (hub.getRoom(roomId) !== room) return;
        if (humanSocket()) cancelBeat(roomId);
        hub.disconnect(roomId, clientId);
        broadcastRoom(roomId, 'client_disconnected');
      } catch {
        // The room may have been restored or removed while the socket was open.
      }
    });
  });

  const draftSweepTimer = setInterval(() => {
    if (storageFailed) return;
    try {
      assertStorage();
      const transitioned = hub.sweepExpiredDrafts(Date.now());
      if (transitioned.length > 0) {
        persist();
        for (const roomId of transitioned) {
          broadcastRoom(roomId, 'draft_timeout_started');
          schedule(hub.getRoom(roomId));
        }
      }
    } catch {
      // Ignore transient sweep errors during shutdown/storage failure.
    }
  }, 1000);
  draftSweepTimer.unref?.();

  return {
    hub,
    server,
    wss,
    listen(port = 0) {
      return new Promise((resolve) => {
        server.listen(port, '127.0.0.1', () => {
          const address = server.address();
          resolve(typeof address === 'object' && address ? address.port : port);
        });
      });
    },
    close() {
      closing = true;
      for (const roomId of beats.keys()) cancelBeat(roomId);
      clearInterval(draftSweepTimer);
      return new Promise((resolve, reject) => {
        for (const socket of sockets) socket.socket.close();
        wss.close((wssError) => {
          if (wssError) {
            reject(wssError);
            return;
          }
          server.close((serverError) => {
            store?.close();
            if (serverError) reject(serverError);
            else resolve();
          });
        });
      });
    },
  };
}

function handleClientMessage(hub: MatchRoomHub, roomId: string, clientId: string, message: ClientRoomMessage): MatchRoomProjection | undefined {
  if (message.type === 'client:select_seat') {
    hub.selectSeat(roomId, clientId, message.seat);
    return;
  }
  if (message.type === 'client:leave_seat') {
    hub.leaveSeat(roomId, clientId);
    return;
  }
  if (message.type === 'client:set_ready') {
    hub.setSeatReady(roomId, clientId, message.ready);
    return;
  }
  if (message.type === 'client:manage_bot') {
    hub.manageBotSeat(roomId, clientId, message.action, message.seat);
    return;
  }
  if (message.type === 'client:select_event_pool') {
    hub.selectEventPool(roomId,clientId,message.eventPoolId);
    return;
  }
  if (message.type === 'client:set_ai_personality') {
    hub.setAiPersonality(roomId,clientId,message.seat,message.archetype);
    return;
  }
  if (message.type === 'client:set_ai_difficulty') {
    hub.setAllAiDifficulty(roomId,clientId,message.difficulty);
    return;
  }
  if (message.type === 'client:set_ai_seat_config') {
    hub.setAiSeatConfig(roomId,clientId,message.seat,message.aiConfig);
    return;
  }
  if (message.type === 'client:start_draft') {
    hub.startDraft(roomId, clientId, {
      ...(message.mode !== undefined ? { mode: message.mode } : {}),
      ...(message.masterChoiceCount !== undefined ? { masterChoiceCount: message.masterChoiceCount } : {}),
      ...(message.servantChoiceCount !== undefined ? { servantChoiceCount: message.servantChoiceCount } : {}),
      ...(message.durationMs !== undefined ? { durationMs: message.durationMs } : {}),
    });
    return;
  }
  if (message.type === 'client:draft_pick_master') {
    hub.pickDraftMaster(roomId, clientId, message.masterId);
    return;
  }
  if (message.type === 'client:draft_pick_servant') {
    hub.pickDraftServant(roomId, clientId, message.servantId);
    return;
  }
  if (message.type === 'client:buy_saint_quartz_option') {
    hub.buySaintQuartzOption(roomId, clientId, message.option);
    return;
  }
  if (message.type === 'client:start_match') {
    hub.startMatch(roomId, clientId);
    return;
  }
  if (message.type === 'client:end_turn') {
    const { result, projection } = hub.endTurn(roomId, clientId, message.expectedRevision);
    if (!result.ok) throw new Error(result.rejection?.message ?? 'End turn rejected');
    return projection;
  }
  if (message.type === 'client:dispatch_command') {
    const { result, projection } = hub.dispatchCommand(roomId, clientId, message.command, message.expectedRevision);
    if (!result.ok) throw new Error(result.rejection?.message ?? 'Command rejected');
    return projection;
  }
  if (message.type === 'client:consume_directive') {
    hub.consumeDirective(roomId, clientId, message.directiveId);
    return;
  }
  if (message.type === 'client:restore_replay') {
    hub.restoreReplay(roomId, clientId, message.checkpointId);
    return;
  }
  if (message.type !== 'client:request_projection') throw new Error('Unsupported room command');
}

function parseSocketMessage(raw: RawData): ClientRoomMessage | undefined {
  try {
    const text = Array.isArray(raw) ? Buffer.concat(raw).toString('utf8') : Buffer.from(raw as Buffer).toString('utf8');
    return JSON.parse(text) as ClientRoomMessage;
  } catch {
    return undefined;
  }
}

function sendSocket(socket: WebSocket, message: ServerRoomMessage, measure = false): number {
  if (socket.readyState !== WebSocket.OPEN) return 0;
  const payload = JSON.stringify(message);
  socket.send(payload);
  return measure ? Buffer.byteLength(payload) : 0;
}

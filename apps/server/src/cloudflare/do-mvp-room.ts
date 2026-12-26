import { Buffer } from 'node:buffer';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { createMatchRoom, restoreMatchRoom, type MatchRoom, type MatchRoomConfig, type MatchRoomProjection, type MatchRoomSnapshot, type PersistedRoomClient, type RoomDirectoryEntry } from '@fd/rules/match-room';
import { validateFormalMatchEventPoolId } from '@fd/rules/match-session';
import type { ClientRoomMessage, RoomHttpResponse, ServerRoomMessage } from '@fd/rules/match-room-protocol';
import { AuthenticatedCodec, sha256 } from './codec';
import { DoArchiveReader } from './do-execution-seal';
import { DoIncrementalRoomAdapter } from './do-incremental-room-adapter';
import { DurableRoomStore } from './durable-room-store';
import { applyDoMvpLobbyCommand, fenceDoMvpDirectives, parseDoMvpDirective } from './do-mvp-room-commands';
import type { AtomicStorage } from './sql';

const DIRECTORY = 'fd-mvp-directory-v1';
const CONTROL_ID = 'room-control-v1';
const MAX_INBOUND_BYTES = 128 * 1024;
const MAX_JOURNAL_ROWS = 100;
const MAX_IDENTITIES = 64;
const AI_BEAT_MS = 280;
const MAX_AI_STEPS_PER_ALARM = 6;
// Wall-clock guard for the batch loop (includes synchronous SQLite latency); the hard step cap bounds CPU work.
const AI_BATCH_TIME_BUDGET_MS = 80;
const ALARM_ERROR_BACKOFF_MS = 10_000;
const MIN_ALARM_DELAY_MS = 250;
const MAX_NOOP_ALARMS = 3;
const HOST_GRACE_MS = 60_000;
const EMPTY_LOBBY_GRACE_MS = 60_000;
const EMPTY_RUNNING_GRACE_MS = 3 * 60_000;
const DIRECTORY_HEARTBEAT_MS = 4 * 60_000;
const IDLE_MS = 2 * 60 * 60_000;
const END_LIFETIME_MS = 15 * 60_000;
const object = (body: unknown): body is Record<string, unknown> => !!body && typeof body === 'object' && !Array.isArray(body);
export function isStorageQuotaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /exceeded allowed rows written|allowed rows written|storage (?:limit|quota)|sqlite_full|too many rows written/i.test(message);
}
function errorMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error ?? '')).slice(0, 300);
}
type WireSocket = WebSocket & { serializeAttachment(value: unknown): void; deserializeAttachment(): unknown };
type SocketPair = new () => { 0: WireSocket; 1: WireSocket };
type Storage = AtomicStorage & {
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
  deleteAll(): Promise<void>;
};
interface RoomContext {
  id: { toString(): string };
  storage: Storage;
  acceptWebSocket(ws: WireSocket): void;
  getWebSockets(): WireSocket[];
}
interface DirectoryNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}
export interface DoMvpRoomEnvironment {
  FD_MVP_DIRECTORY: DirectoryNamespace;
  FD_MVP_SECRET: string;
}
interface Route { roomId: string; generation: string }
interface Attachment extends Route { clientId: string; proof: string }
interface Control extends Route {
  lobby: MatchRoomSnapshot;
  clients: PersistedRoomClient[];
  uiEvents: number;
  humanActivity: number;
  hostExpires: number | null;
  lastCommitAt: number;
  nativeSequence: number;
  pendingNativeAt: number | null;
  endedAt: number | null;
  aiAt: number | null;
  closed: boolean;
  emptySince?: number | null;
  emptyExpires?: number | null;
  noOpAlarms?: number;
  directorySyncAt?: number | null;
  retireAttempts?: number;
}
interface RoomState {
  control: Control;
  room: MatchRoom;
  store: DurableRoomStore;
  codec: AuthenticatedCodec;
  key: Uint8Array;
  adapter?: DoIncrementalRoomAdapter;
}
interface NativeIntent {
  control: Control;
  head: ReturnType<DurableRoomStore['head']>;
  room: MatchRoom;
  session: MatchRoom['session'];
  adapter: DoIncrementalRoomAdapter | undefined;
}
class RoomHttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function routeFor(req: Request): Route {
  const roomId = req.headers.get('x-fd-room-id') ?? '';
  const generation = req.headers.get('x-fd-room-generation') ?? '';
  if (!roomId || roomId.length > 96 || roomId.includes('/') || !/^[a-zA-Z0-9_-]{1,128}$/.test(generation)) {
    throw new RoomHttpError(404, 'Unknown room');
  }
  return { roomId, generation };
}
function textField(value: unknown, label: string, limit: number, optional?: false): string;
function textField(value: unknown, label: string, limit: number, optional: true): string | undefined;
function textField(value: unknown, label: string, limit: number, optional = false): string | undefined {
  if (optional && value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw new RoomHttpError(400, 'Invalid ' + label);
  return value;
}
function clientsOf(room: MatchRoom): PersistedRoomClient[] {
  return room.clients.map(client => ({ ...client, reconnectToken: room.getIssuedCredential(client.id) }));
}
function replica(room: MatchRoom, snapshot: MatchRoomSnapshot): MatchRoom {
  if (snapshot.session || !['lobby','draft'].includes(snapshot.status)) throw new Error('Invalid pre-match boundary');
  return restoreMatchRoom(snapshot, room.getPersistenceContext(), false);
}
function safeProjection(state: RoomState, clientId: string): MatchRoomProjection {
  const view = state.room.getProjection(clientId);
  const projection = state.adapter ? fenceDoMvpDirectives(view,state.control.generation,state.control.nativeSequence) : view;
  // Limit already filtered journal rows only. Never recompute visibility here.
  if (projection.match && projection.match.logs.length > MAX_JOURNAL_ROWS) {
    return { ...projection, match: { ...projection.match, logs: projection.match.logs.slice(-MAX_JOURNAL_ROWS) } };
  }
  return projection;
}
async function parseBody(req: Request): Promise<Record<string, unknown>> {
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_INBOUND_BYTES) throw new RoomHttpError(413, 'Request too large');
  if (!req.body) return {};
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const row = await reader.read();
      if (row.done) break;
      size += row.value.byteLength;
      if (size > MAX_INBOUND_BYTES) { await reader.cancel(); throw new RoomHttpError(413, 'Request too large'); }
      chunks.push(row.value);
    }
  } finally { reader.releaseLock(); }
  let body: unknown;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new RoomHttpError(400, 'Invalid JSON'); }
  if (!object(body)) throw new RoomHttpError(400, 'Invalid request');
  return body;
}
function wireMessage(raw: string | ArrayBuffer): ClientRoomMessage {
  if ((typeof raw === 'string' ? raw.length : raw.byteLength) > MAX_INBOUND_BYTES) throw new RoomHttpError(413, 'Message too large');
  const binary = typeof raw === 'string' ? Buffer.from(raw) : new Uint8Array(raw);
  if (binary.byteLength > MAX_INBOUND_BYTES) throw new RoomHttpError(413, 'Message too large');
  let body: unknown;
  try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(binary)); } catch { throw new RoomHttpError(400, 'Invalid JSON message'); }
  if (!object(body) || typeof body.type !== 'string' ||
      (body.requestId !== undefined && (typeof body.requestId !== 'string' || !body.requestId || body.requestId.length > 128))) {
    throw new RoomHttpError(400, 'Invalid room command');
  }
  return body as unknown as ClientRoomMessage;
}
const send = (socket: WireSocket, payload: ServerRoomMessage) => {
  if (socket.readyState === 1) socket.send(JSON.stringify(payload));
};

export class FdMvpRoom {
  private current: RoomState | undefined;
  private queue: Promise<void> = Promise.resolve();
  constructor(private readonly ctx: RoomContext, private readonly env: DoMvpRoomEnvironment) {}

  private run<T>(fn: () => Promise<T>): Promise<T> {
    const task = this.queue.then(fn);
    this.queue = task.then(() => {}, () => {});
    return task;
  }
  private derive(route: Route, domain: string): Buffer {
    if (!/^[0-9a-fA-F]{64}$/.test(this.env.FD_MVP_SECRET ?? '')) throw new Error('Missing durable room secret configuration');
    return createHmac('sha256', Buffer.from(this.env.FD_MVP_SECRET, 'hex')).update(JSON.stringify([
      'fd-do/mvp-room/v1', domain, this.ctx.id.toString(), route.roomId, route.generation,
    ])).digest();
  }
  private crypto(route: Route) {
    const key = this.derive(route, 'storage');
    const roomScope = route.roomId + ':' + route.generation;
    return { key, roomScope, codec: new AuthenticatedCodec(key, roomScope),
      persistenceSecret: 'fb2-49-persistence-secret:' + this.derive(route, 'execution').toString('hex'),
      persistenceScope: 'fb2-49-persistence-scope:' + this.derive(route, 'initial-scope').toString('hex') };
  }
  private readRow() {
    // A late hibernating socket-close or alarm may arrive after deleteAll().
    // Reads must not recreate durable storage for the retired generation.
    const exists=[...this.ctx.storage.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='fd_mvp_control'")];
    if (!exists.length) return undefined;
    return [...this.ctx.storage.sql.exec<{ room_id: string; generation: string; data: ArrayBuffer | Uint8Array }>(
      'SELECT room_id,generation,data FROM fd_mvp_control WHERE id=1')][0];
  }
  private put(state: RoomState, control: Control) {
    const sealed = state.codec.seal(CONTROL_ID, control);
    this.ctx.storage.sql.exec('INSERT INTO fd_mvp_control VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
      control.roomId, control.generation, sealed);
    state.control = control;
  }
  private load(expected?: Route): RoomState {
    if (this.current) {
      if (expected && (expected.roomId !== this.current.control.roomId || expected.generation !== this.current.control.generation)) throw new RoomHttpError(404, 'Unknown room');
      return this.current;
    }
    const loadStarted = performance.now();
    const row = this.readRow();
    if (!row || (expected && (expected.roomId !== row.room_id || expected.generation !== row.generation))) throw new RoomHttpError(404, 'Unknown room');
    const route = { roomId: row.room_id, generation: row.generation }, derived = this.crypto(route);
    const control = derived.codec.open<Control>(CONTROL_ID, new Uint8Array(row.data));
    if (control.roomId !== route.roomId || control.generation !== route.generation || control.lobby.roomId !== route.roomId || control.lobby.session) {
      throw new Error('Invalid durable room control boundary');
    }
    const persistence = { persistenceSecret: derived.persistenceSecret, persistenceScope: derived.persistenceScope };
    const room = restoreMatchRoom(control.lobby, persistence, false);
    const store = new DurableRoomStore(this.ctx.storage, derived.key, derived.roomScope);
    const initialHead = control.closed ? undefined : store.head();
    let adapter: DoIncrementalRoomAdapter | undefined;
    if (!control.closed && initialHead) {
      adapter = DoIncrementalRoomAdapter.open(room, store, route.generation,
        new DoArchiveReader(this.ctx.storage, derived.key, derived.roomScope));
    }
    room.restoreClients(control.clients);
    const state: RoomState = { control, room, store, key: derived.key, codec: derived.codec, ...(adapter ? {adapter} : {}) };
    if (adapter && initialHead && initialHead.sequence > control.nativeSequence) {
      const committedAt = control.pendingNativeAt ?? control.lastCommitAt;
      this.put(state,this.attachAi(state,{...control,lastCommitAt:committedAt,pendingNativeAt:null,
        nativeSequence:initialHead.sequence},committedAt));
    }
    this.current = state;
    console.log(JSON.stringify({
      event: 'fd.do.cold_load', roomId: route.roomId, generation: route.generation,
      historySequence: initialHead?.sequence ?? 0, loadMs: Math.round((performance.now() - loadStarted) * 10) / 10,
      hasAdapter: !!adapter,
    }));
    return state;
  }

  private connectedHumanCount(state: RoomState): number {
    return state.room.clients.filter(client => this.socketFor(state, client.id)).length;
  }

  private directoryEntry(state: RoomState, now = Date.now()): RoomDirectoryEntry {
    const connectedHumans = this.connectedHumanCount(state);
    const emptyExpires = state.control.emptyExpires;
    const emptySince = state.control.emptySince;
    return {
      ...state.room.getDirectoryEntry(),
      connectedHumans,
      lastActiveAt: now,
      ...(typeof emptyExpires === 'number' && typeof emptySince === 'number'
        ? {
            emptySince,
            emptyGraceMs: state.room.status === 'running' ? EMPTY_RUNNING_GRACE_MS : EMPTY_LOBBY_GRACE_MS,
          }
        : {}),
    };
  }

  private async directory(route: Route, path: 'register' | 'remove', summary?: RoomDirectoryEntry) {
    const binding = this.env.FD_MVP_DIRECTORY;
    return binding.get(binding.idFromName(DIRECTORY)).fetch(new Request('https://fd-directory.internal/internal/' + path, {
      method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({
        ...summary, roomId:route.roomId, generation:route.generation,
      }),
    }));
  }
  private publishDirectory(state: RoomState, now = Date.now()) {
    const control = { ...state.control, directorySyncAt: now };
    this.put(state, control);
    return this.directory(control, 'register', this.directoryEntry(state, now)).then(() => {}, () => {});
  }
  private maybeHeartbeatDirectory(state: RoomState, now = Date.now()) {
    const last = state.control.directorySyncAt ?? state.control.lastCommitAt ?? now;
    if (now - last < DIRECTORY_HEARTBEAT_MS) return Promise.resolve();
    return this.publishDirectory(state, now);
  }
  private version(state: RoomState): number { return state.control.uiEvents + (state.store.head()?.sequence ?? 0); }
  private response(state: RoomState, clientId: string): RoomHttpResponse {
    return { roomId:state.room.roomId, clientId, reconnectToken:state.room.getIssuedCredential(clientId),
      projection:safeProjection(state,clientId) };
  }
  private projection(state: RoomState, socket: WireSocket, clientId: string, requestId?: string) {
    send(socket, { type:'server:projection', roomId:state.room.roomId, version:this.version(state),
      projection:safeProjection(state,clientId), ...(requestId !== undefined ? {requestId} : {}) });
  }
  private authorize(state: RoomState, socket: WireSocket): { clientId: string; token: string } {
    const stored = socket.deserializeAttachment() as Attachment | null;
    if (!stored || stored.roomId !== state.room.roomId || stored.generation !== state.control.generation ||
        typeof stored.clientId !== 'string' || typeof stored.proof !== 'string' || !/^[0-9a-f]{64}$/.test(stored.proof)) {
      throw new RoomHttpError(401, 'Authentication failed');
    }
    const token = state.room.getIssuedCredential(stored.clientId);
    const proof = this.socketProof(state.control, stored.clientId, token);
    if (!timingSafeEqual(Buffer.from(stored.proof,'hex'), Buffer.from(proof,'hex'))) throw new RoomHttpError(401, 'Authentication failed');
    state.room.authenticateClient(stored.clientId,token);
    return {clientId:stored.clientId,token};
  }
  private socketProof(route: Route, clientId: string, token: string): string {
    return createHmac('sha256',this.derive(route,'socket-proof')).update(JSON.stringify([clientId, token])).digest('hex');
  }
  private broadcast(state: RoomState, event: string, actor?: WireSocket, requestId?: string, skip?: WireSocket) {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === skip || ws.readyState !== 1) continue;
      try {
        const {clientId} = this.authorize(state,ws);
        this.projection(state,ws,clientId,ws === actor ? requestId : undefined);
        send(ws,{type:'server:room_event',roomId:state.room.roomId,version:this.version(state),event});
      } catch { try { ws.close(1008, 'Authentication failed'); } catch { /* closed */ } }
    }
  }
  private socketFor(state: RoomState, clientId: string, except?: WireSocket): boolean {
    return this.ctx.getWebSockets().some(ws => {
      if (ws === except || ws.readyState !== 1) return false;
      try { return this.authorize(state,ws).clientId === clientId; } catch { return false; }
    });
  }
  private canStep(state: RoomState) {
    return !!state.adapter && state.room.status === 'running' && state.room.seats.some(seat =>
      seat.controller === 'human' && !!seat.clientId && this.socketFor(state,seat.clientId));
  }
  private async arm(state: RoomState, recoveryAt?: number) {
    const c = state.control;
    const now = Date.now();
    if (c.closed) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const breakerTripped = (c.noOpAlarms ?? 0) >= MAX_NOOP_ALARMS;
    const draftDeadline = !breakerTripped && state.room.status === 'draft' && typeof c.lobby.draft?.deadlineAt === 'number'
      ? [c.lobby.draft.deadlineAt]
      : [];
    const aiDeadline = !breakerTripped && c.aiAt !== null && state.room.status === 'running'
      ? [c.aiAt]
      : [];
    const directoryDeadline = state.room.status !== 'ended' && this.connectedHumanCount(state) > 0
      ? [((c.directorySyncAt ?? c.lastCommitAt) ?? now) + DIRECTORY_HEARTBEAT_MS]
      : [];
    const deadlines = [
      c.humanActivity + IDLE_MS,
      ...(recoveryAt !== undefined ? [recoveryAt] : []),
      ...(c.hostExpires === null ? [] : [c.hostExpires]),
      ...(typeof c.emptyExpires === 'number' ? [c.emptyExpires] : []),
      ...(state.room.status === 'ended' ? [(c.endedAt ?? c.lastCommitAt) + END_LIFETIME_MS] : []),
      ...directoryDeadline,
      ...draftDeadline,
      ...aiDeadline,
    ];
    // Never schedule an alarm in the past or tighter than MIN_ALARM_DELAY_MS.
    const nextAt = Math.max(now + MIN_ALARM_DELAY_MS, Math.min(...deadlines));
    await this.ctx.storage.setAlarm(nextAt);
  }
  private expired(state: RoomState, now: number): boolean {
    const c = state.control;
    const emptyExpired = typeof c.emptyExpires === 'number' && now >= c.emptyExpires && this.connectedHumanCount(state) === 0;
    return (c.hostExpires !== null && now >= c.hostExpires) || emptyExpired || now >= c.humanActivity + IDLE_MS ||
      (state.room.status === 'ended' && now >= (c.endedAt ?? c.lastCommitAt) + END_LIFETIME_MS);
  }
  private async beginNative(state: RoomState, now: number, scheduleRecovery = true): Promise<NativeIntent> {
    if (scheduleRecovery) await this.arm(state, now + AI_BEAT_MS);
    const prior = {control:state.control,head:state.store.head(),room:state.room,
      session:state.room.session,adapter:state.adapter};
    this.put(state,{...prior.control,pendingNativeAt:now});
    return prior;
  }
  private finishNative(state: RoomState, control: Control, now: number, armAi = true) {
    this.put(state,this.attachAi(state,{...control,nativeSequence:state.store.head()!.sequence,
      lastCommitAt:now,pendingNativeAt:null},now,armAi));
  }
  private abortNative(state: RoomState, prior: NativeIntent) {
    // Keep the hot object only when the authenticated head and all native
    // object identities agree and restoration of control was durable.
    // Otherwise a native commit may have succeeded before the sidecar failed.
    try {
      const head=state.store.head();
      if (state.room===prior.room && state.room.session===prior.session && state.adapter===prior.adapter &&
          head?.sequence===prior.head?.sequence && head?.tip===prior.head?.tip &&
          head?.hotDigest===prior.head?.hotDigest && head?.packId===prior.head?.packId &&
          head?.version===prior.head?.version) {
        this.put(state,prior.control);
        return;
      }
    } catch { /* either read or restoration unavailable: reload cold */ }
    this.current=undefined;
  }
  private attachAi(state: RoomState, control: Control, now: number, armAi = true): Control {
    return { ...control, aiAt: armAi && this.canStep(state) ? (control.aiAt ?? (now+AI_BEAT_MS)) : null,
      endedAt: state.room.status === 'ended' ? (control.endedAt ?? now) : null };
  }
  private async create(route: Route, request: Request) {
    if (this.readRow()) throw new RoomHttpError(409, 'Room already exists');
    const body = await parseBody(request), derived = this.crypto(route);
    const seed = body.seed === undefined ? ((crypto.getRandomValues(new Uint32Array(1))[0] ?? 1) || 1) : body.seed;
    if (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed >= 2**32 ||
        (body.emptySeats !== undefined && typeof body.emptySeats !== 'boolean')) throw new RoomHttpError(400,'Invalid room settings');
    const roomName=textField(body.roomName,'room name',100,true);
    const hostClientId=textField(body.hostClientId,'host client ID',128,true);
    const hostName=textField(body.hostName,'host name',100,true);
    const input: MatchRoomConfig = {
      roomId:route.roomId, seed, manualAiSteps:true, autoSkipAiHostDirectives:true,
      randomizeInitialSeats:true,
      soloDefaultAiConfig:{difficulty:'standard'},
      persistenceSecret:derived.persistenceSecret, persistenceScope:derived.persistenceScope,
      ...(roomName !== undefined ? {roomName} : {}), ...(hostClientId !== undefined ? {hostClientId} : {}),
      ...(hostName !== undefined ? {hostName} : {}),
      ...(typeof body.emptySeats === 'boolean' ? {emptySeats:body.emptySeats} : {}),
      ...(body.eventPoolId !== undefined ? {eventPoolId:validateFormalMatchEventPoolId(body.eventPoolId)} : {}),
    };
    const room=createMatchRoom(input);
    this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS fd_mvp_control (id INTEGER PRIMARY KEY CHECK(id=1), room_id TEXT NOT NULL, generation TEXT NOT NULL, data BLOB NOT NULL)');
    const now=Date.now();
    const control:Control={ ...route,lobby:room.serializeRoom(false),clients:clientsOf(room),uiEvents:1,
      humanActivity:now,hostExpires:null,lastCommitAt:now,nativeSequence:0,pendingNativeAt:null,endedAt:null,aiAt:null,closed:false,
      emptySince:now,emptyExpires:now+EMPTY_LOBBY_GRACE_MS,directorySyncAt:now };
    const state:RoomState={control,room,codec:derived.codec,key:derived.key,
      store:new DurableRoomStore(this.ctx.storage,derived.key,derived.roomScope)};
    this.put(state,control);
    this.current=state;
    await this.arm(state);
    const registered=await this.directory(route,'register',this.directoryEntry(state,now));
    if (!registered.ok) throw new RoomHttpError(503,'Room directory unavailable');
    return Response.json(this.response(state,room.hostClientId),{status:201});
  }
  private async join(state: RoomState, request: Request) {
    if (state.room.clients.length >= MAX_IDENTITIES) throw new RoomHttpError(409,'Room identities at capacity');
    const body=await parseBody(request);
    const clientId=textField(body.clientId,'client ID',128);
    const displayName=textField(body.displayName,'display name',100);
    const role=body.role;
    if (role !== undefined && role !== 'player' && role !== 'spectator') throw new RoomHttpError(400,'Invalid client role');
    const old=state.control.clients;
    try {
      state.room.joinRoom({clientId,displayName,...(role ? {role} : {})});
      state.room.disconnect(clientId); // authenticated sockets determine live presence
      const control = {...state.control,clients:clientsOf(state.room),uiEvents:state.control.uiEvents+1,humanActivity:Date.now(),
        ...(!state.room.session ? {lobby:state.room.serializeRoom(false)} : {})};
      this.put(state,control);
    } catch (error) { state.room.restoreClients(old); throw error; }
    await this.arm(state);
    this.broadcast(state,'client_joined');
    await this.publishDirectory(state);
    return Response.json(this.response(state,clientId));
  }
  private async upgrade(state: RoomState, request: Request) {
    const url = new URL(request.url);
    const clientId=url.searchParams.get('clientId') ?? '', token=url.searchParams.get('reconnectToken') ?? '';
    try { state.room.authenticateClient(clientId,token); } catch { throw new RoomHttpError(401,'Authentication failed'); }
    const pair = new (globalThis as unknown as {WebSocketPair:SocketPair}).WebSocketPair();
    const peer = pair[1];
    this.ctx.acceptWebSocket(peer);
    peer.serializeAttachment({roomId:state.room.roomId,generation:state.control.generation,clientId,
      proof:this.socketProof(state.control,clientId,token)} satisfies Attachment);
    try {
      state.room.reconnect(token);
      const now=Date.now(), previous = state.control;
      const next=this.attachAi(state,{...previous, clients:clientsOf(state.room),uiEvents:previous.uiEvents+1,
        humanActivity:now, hostExpires:clientId === state.room.hostClientId ? null : previous.hostExpires,
        emptySince:null, emptyExpires:null,
        ...(!state.room.session ? {lobby:state.room.serializeRoom(false)} : {})},now);
      this.put(state,next);
      await this.arm(state);
      await this.publishDirectory(state,now);
      this.projection(state,peer,clientId);
      this.broadcast(state,'client_connected',undefined,undefined,peer);
      return new Response(null,{status:101,webSocket:pair[0]} as ResponseInit);
    } catch (error) {
      try { peer.close(1011,'Room connection unavailable'); } catch { /* closed */ }
      this.current=undefined;
      throw error;
    }
  }
  fetch(request: Request): Promise<Response> {
    return this.run(async () => {
      try {
        const route=routeFor(request), path=new URL(request.url).pathname;
        if (path === '/internal/create' && request.method === 'POST') return await this.create(route,request);
        const publicPath='/rooms/'+encodeURIComponent(route.roomId);
        const state=this.load(route);
        if (state.control.closed || this.expired(state,Date.now())) {
          await this.retire(state);
          throw new RoomHttpError(410,'Room closed');
        }
        if (path === publicPath+'/join' && request.method === 'POST') return await this.join(state,request);
        if (path === publicPath && request.method === 'GET' && request.headers.get('upgrade')?.toLowerCase() === 'websocket') {
          return await this.upgrade(state,request);
        }
        throw new RoomHttpError(404,'Unknown room route');
      } catch (error) {
        if (isStorageQuotaError(error)) {
          console.error(JSON.stringify({event:'fd.do.fetch_error', code:'quota_exceeded', message:errorMessage(error)}));
          return Response.json({code:'quota_exceeded', message:'Room service storage quota exceeded'},{status:503});
        }
        return Response.json({code:'room_error', message:error instanceof Error ? error.message : 'Room request failed'},
          {status:error instanceof RoomHttpError ? error.status : 400});
      }
    });
  }

  private async preMatch(state: RoomState, mutate: (room: MatchRoom) => void, activity: number, resetNoOp = true) {
    const candidate=replica(state.room,state.control.lobby);
    candidate.restoreClients(state.control.clients);
    mutate(candidate);
    const control={...state.control,clients:clientsOf(candidate),humanActivity:activity,uiEvents:state.control.uiEvents+1,
      ...(resetNoOp ? {noOpAlarms:0} : {})};
    if (candidate.session) {
      // Pre-match snapshot stays separate. A crash after genesis can restore
      // it and then recover the authenticated committed running boundary.
      if (candidate.status !== 'running') throw new Error('Invalid match launch');
      const now=Date.now(), prior=await this.beginNative(state,now);
      try {
        const adapter=DoIncrementalRoomAdapter.initialize(candidate,state.store,control.generation);
        state.room=candidate; state.adapter=adapter;
        this.finishNative(state,control,now);
      } catch (error) { this.abortNative(state,prior); throw error; }
    } else {
      control.lobby=candidate.serializeRoom(false);
      this.put(state,control);
      state.room=candidate;
    }
    await this.arm(state);
    await this.publishDirectory(state);
  }
  webSocketMessage(socket: WireSocket, raw: string | ArrayBuffer): Promise<void> {
    return this.run(async () => {
      let requestId: string | undefined;
      let roomId: string | undefined;
      try {
        const state=this.load(); roomId=state.room.roomId;
        if(state.control.closed || this.expired(state,Date.now())) {
          await this.retire(state);
          socket.close(1000,'Room closed'); return;
        }
        const {clientId,token}=this.authorize(state,socket);
        const message=wireMessage(raw); requestId=message.requestId;
        if(message.type==='client:request_projection'){this.projection(state,socket,clientId,requestId);return;}
        if(message.type==='client:dissolve_room'){
          if(clientId!==state.room.hostClientId)throw new RoomHttpError(403,'Host permission required');
          await this.retire(state);
          return;
        }
        const now=Date.now();
        if (message.type==='client:dispatch_command' || message.type==='client:end_turn' || message.type==='client:consume_directive') {
          if (!state.adapter) throw new Error('Match has not started');
          if (message.type==='client:consume_directive' && clientId!==state.room.hostClientId) throw new RoomHttpError(403,'Host permission required');
          if (message.type==='client:dispatch_command' && (!object(message.command) || typeof message.command.type!=='string'))
            throw new Error('Invalid match command');
          const {expectedRevision,action}=message.type==='client:consume_directive'
            ? parseDoMvpDirective(state.control.generation,message.directiveId)
            : {expectedRevision:message.expectedRevision,action:message.type==='client:end_turn' ? {kind:'end_turn' as const} : {kind:'command' as const,command:message.command}};
          if (!Number.isSafeInteger(expectedRevision) || expectedRevision<0) throw new Error('Invalid expected revision');
          const stable=requestId ?? 'compat-'+sha256(JSON.stringify([expectedRevision,action]));
          const prior=await this.beginNative(state,now);
          let outcome;
          try {
            outcome=state.adapter.submit({ generation:state.control.generation,clientId,reconnectToken:token,
              requestId:stable,expectedRevision,action });
            if (outcome.duplicate) this.put(state,prior.control);
            else this.finishNative(state,{...prior.control,humanActivity:now,noOpAlarms:0},now);
          } catch (error) { this.abortNative(state,prior); throw error; }
          await this.arm(state);
          if(outcome.duplicate) this.projection(state,socket,clientId,requestId);
          else {
            this.broadcast(state,'command_dispatched',socket,requestId);
            if(state.room.status==='ended') await this.publishDirectory(state,now);
            else await this.maybeHeartbeatDirectory(state,now);
          }
          return;
        }
        if (state.room.session) throw new Error('Unsupported command after match start');
        await this.preMatch(state,candidate=>{
          if(message.type==='client:start_match')candidate.startMatch(clientId);
          else applyDoMvpLobbyCommand(candidate,clientId,message);
        },now);
        this.broadcast(state,message.type,socket,requestId);
      } catch(error) {
        const code=error instanceof RoomHttpError && error.status===413 ? 'payload_too_large' : 'command_failed';
        send(socket,{type:'server:error',code,message:error instanceof Error ? error.message : 'Room command failed',
          ...(roomId ? {roomId} : {}),...(requestId !== undefined ? {requestId} : {})});
        if (code==='payload_too_large') socket.close(1009,'Message too large');
      }
    });
  }
  webSocketClose(socket: WireSocket): Promise<void> {
    return this.run(async()=>{
      if(!this.readRow())return;
      const state=this.load();
      if(state.control.closed)return;
      let clientId: string;
      try { clientId=this.authorize(state,socket).clientId; } catch { return; }
      if(this.socketFor(state,clientId,socket))return;
      state.room.disconnect(clientId);
      const now=Date.now();
      const connectedHumans=this.connectedHumanCount(state);
      const hostExpires=clientId===state.room.hostClientId ? now+HOST_GRACE_MS : state.control.hostExpires;
      const emptyGraceMs=state.room.status==='running' ? EMPTY_RUNNING_GRACE_MS : EMPTY_LOBBY_GRACE_MS;
      const emptySince=connectedHumans===0 ? (state.control.emptySince ?? now) : null;
      const emptyExpires=connectedHumans===0 ? (state.control.emptyExpires ?? (now+emptyGraceMs)) : null;
      const next=this.attachAi(state,{...state.control,hostExpires,emptySince,emptyExpires,
        clients:clientsOf(state.room),uiEvents:state.control.uiEvents+1,
        ...(!state.room.session ? {lobby:state.room.serializeRoom(false)} : {})},now);
      this.put(state,next);
      await this.arm(state);
      await this.publishDirectory(state,now);
      this.broadcast(state,'client_disconnected');
    }).catch(()=>{this.current=undefined;});
  }
  webSocketError(socket: WireSocket): Promise<void> { return this.webSocketClose(socket); }

  private async retire(state: RoomState): Promise<void> {
    const route = { roomId: state.control.roomId, generation: state.control.generation };
    // Stop any future alarm before attempting writes that can fail under a storage quota.
    await this.ctx.storage.deleteAlarm();
    if(!state.control.closed) {
      // Write the local tombstone before notifying any viewer. The directory
      // keeps generation identity, so no future old-token route can recreate it.
      try {
        this.put(state,{...state.control,closed:true,aiAt:null,uiEvents:state.control.uiEvents+1});
      } catch (error) {
        console.warn(JSON.stringify({
          event:'fd.do.retire_tombstone_failed', roomId:route.roomId, generation:route.generation,
          message:errorMessage(error),
        }));
      }
      for(const ws of this.ctx.getWebSockets()) {
        try {
          send(ws,{type:'server:room_event',roomId:state.room.roomId,version:this.version(state),event:'ROOM_CLOSED'});
          ws.close(1000,'ROOM_CLOSED');
        } catch { /* viewer already disconnected */ }
      }
    }
    try { await this.ctx.storage.deleteAll(); }
    catch (error) {
      console.warn(JSON.stringify({
        event:'fd.do.retire_storage_delete_failed', roomId:route.roomId, generation:route.generation,
        message:errorMessage(error),
      }));
    }
    this.current=undefined;
    try { await this.directory(route,'remove'); }
    catch (error) {
      console.warn(JSON.stringify({
        event:'fd.do.retire_directory_remove_failed', roomId:route.roomId, generation:route.generation,
        message:errorMessage(error),
      }));
    }
  }
  alarm(): Promise<void> {
    return this.run(async()=>{
      try {
        let state:RoomState;
        try{state=this.load();}catch(error){
          if(error instanceof RoomHttpError && error.status===404){await this.ctx.storage.deleteAlarm();return;}
          throw error;
        }
        const now=Date.now();
        if(state.control.closed || this.expired(state,now)){
          await this.retire(state);return;
        }
        await this.maybeHeartbeatDirectory(state, now);
        const control=state.control;
        if(state.room.status==='draft' && typeof control.lobby.draft?.deadlineAt === 'number' && now>=control.lobby.draft.deadlineAt) {
          let locked = false;
          await this.preMatch(state,candidate=>{locked=candidate.autoLockExpiredDraft(now);},control.humanActivity,false);
          if (locked && state.room.status !== 'draft') {
            if ((state.control.noOpAlarms ?? 0) !== 0) this.put(state,{...state.control,noOpAlarms:0});
            this.broadcast(state,'draft_expired');
            return;
          }
          const noOpAlarms = (state.control.noOpAlarms ?? 0) + 1;
          this.put(state,{...state.control,noOpAlarms});
          await this.arm(state);
          return;
        }
        if(control.aiAt!==null && now>=control.aiAt){
          if((control.noOpAlarms ?? 0) >= MAX_NOOP_ALARMS) {
            this.put(state,{...control,aiAt:null});
          } else if(this.canStep(state) && state.adapter && state.room.session){
            const prior=await this.beginNative(state,now,false);
            let steps=0, stoppedByNoAction=false;
            const batchStarted=performance.now();
            try {
              for(let i=0;i<MAX_AI_STEPS_PER_ALARM;i++){
                if(!this.canStep(state) || !state.adapter || !state.room.session){stoppedByNoAction=true;break;}
                if(i>0 && performance.now()-batchStarted>=AI_BATCH_TIME_BUDGET_MS)break;
                const seq=state.store.head()!.sequence, revision=state.room.session.state.abilityRuntime!.revision;
                const step=state.adapter.stepAi({generation:control.generation,requestId:'ai:'+seq,expectedRevision:revision});
                if(!step || step.duplicate){stoppedByNoAction=true;break;}
                steps++;
                if(state.room.status==='ended'){stoppedByNoAction=true;break;}
              }
              if(steps>0){
                this.finishNative(state,{...prior.control,aiAt:null,noOpAlarms:0},now,!stoppedByNoAction);
              } else {
                const noOpAlarms = (prior.control.noOpAlarms ?? 0) + 1;
                this.put(state,{...prior.control,aiAt:null,noOpAlarms});
              }
            } catch (error) { this.abortNative(state,prior); throw error; }
            if(steps>0){
              console.log(JSON.stringify({
                event:'fd.do.ai_batch', roomId:state.control.roomId, generation:state.control.generation,
                steps, batchMs:Math.round((performance.now()-batchStarted)*10)/10, stoppedByNoAction,
              }));
              this.broadcast(state,'command_dispatched');
              if(state.room.status==='ended')await this.publishDirectory(state,now);
            }
          } else {
            this.put(state,{...control,aiAt:null});
          }
        }
        await this.arm(state);
      } catch (error) {
        const quota = isStorageQuotaError(error);
        const current = this.current;
        console.error(JSON.stringify({
          event: 'fd.do.alarm_error', roomId: current?.control.roomId ?? null,
          generation: current?.control.generation ?? null, quota,
          code: quota ? 'storage_quota' : 'alarm_error', message: errorMessage(error),
        }));
        this.current = undefined;
        if (quota) return;
        try {
          const state = this.load();
          const attempts = Math.min((state.control.noOpAlarms ?? 0) + 1, MAX_NOOP_ALARMS);
          this.put(state,{...state.control,aiAt:null,noOpAlarms:attempts});
          if (attempts >= MAX_NOOP_ALARMS) await this.ctx.storage.deleteAlarm();
          else await this.arm(state, Date.now() + ALARM_ERROR_BACKOFF_MS);
        } catch { this.current = undefined; }
      }
    });
  }
}

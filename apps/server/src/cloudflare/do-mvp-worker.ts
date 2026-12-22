import { createHmac } from 'node:crypto';
import { resolveMatchRoomId } from '@fd/rules/match-room';
import { DEFAULT_EVENT_POOL_ID, listMatchEventPools, validateFormalMatchEventPoolId } from '@fd/rules/match-session';
import {
  FD_MVP_DIRECTORY_ID, FdMvpDirectory, MVP_MAX_INBOUND_BYTES, MVP_ROOM_ID,
  type MvpNamespace, type MvpFetchBinding,
} from './do-mvp-directory';

export { FdMvpDirectory };
import { FdMvpRoom, isStorageQuotaError } from './do-mvp-room';
export { FdMvpRoom };

interface Env {
  FD_MVP_ROOMS: MvpNamespace;
  FD_MVP_DIRECTORY: MvpNamespace;
  FD_MVP_SECRET?: string;
  ASSETS: MvpFetchBinding;
}

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
const bad = (message: string) => new HttpError(400, 'bad_request', message);
const unknown = () => Response.json({ code: 'not_found', message: 'Unknown route' }, { status: 404 });
const directory = (env: Env) => env.FD_MVP_DIRECTORY.get(env.FD_MVP_DIRECTORY.idFromName(FD_MVP_DIRECTORY_ID));
function messageOf(error: unknown): string {
  return (error instanceof Error ? error.message : String(error ?? '')).slice(0, 300);
}
function errorLog(event: string, fields: Record<string, unknown>): void {
  console.error(JSON.stringify({ event, ...fields }));
}
async function guardDoResponse(response: Response): Promise<Response> {
  if (response.status === 101) return response;
  if (response.status >= 500) {
    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.includes('application/json')) {
      let text = '';
      try { text = await response.text(); } catch { /* platform error body unavailable */ }
      if (/exceeded allowed rows written|allowed rows written/i.test(text)) {
        return Response.json({ code: 'quota_exceeded', message: 'Room service storage quota exceeded' }, { status: 503 });
      }
      return Response.json({ code: 'service_unavailable', message: 'Room service unavailable' }, { status: 503 });
    }
  }
  return response;
}
function directoryRequest(path: string, value?: object): Request {
  return new Request(new URL(path, 'https://directory.internal'), value === undefined ? {} : {
    method: 'POST', body: JSON.stringify(value), headers: { 'Content-Type': 'application/json' },
  });
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const tooLarge = () => new HttpError(413, 'payload_too_large', 'Request exceeds 128 KiB');
  const advertised = request.headers.get('content-length');
  if (advertised !== null && Number(advertised) > MVP_MAX_INBOUND_BYTES) throw tooLarge();
  if (!request.body) throw bad('JSON object required');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MVP_MAX_INBOUND_BYTES) {
        // Do not await peer-controlled upload termination before sending 413.
        void reader.cancel().catch(() => {});
        throw tooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let value: unknown;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw bad('Invalid JSON'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad('JSON object required');
  return value as Record<string, unknown>;
}

function optionalString(body: Record<string, unknown>, key: string): string | undefined {
  const value = body[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length < 1 || value.length > 128 || !value.trim()) throw bad('Invalid ' + key);
  return value;
}

function roomIdFromPath(raw: string): string {
  let id: string;
  try { id = decodeURIComponent(raw); } catch { throw bad('Invalid room id'); }
  if (!MVP_ROOM_ID.test(id) || id === '.' || id === '..') throw bad('Invalid room id');
  return id;
}

function roomRequest(source: Request, roomId: string, generation: string, path?: string, body?: object): Request {
  const headers = new Headers(source.headers);
  headers.set('x-fd-room-id', roomId);
  headers.set('x-fd-room-generation', generation);
  if (body === undefined && path === undefined) return new Request(source, { headers });
  headers.delete('content-length');
  headers.delete('content-encoding');
  headers.set('Content-Type', 'application/json');
  const url = new URL(source.url);
  if (path !== undefined) url.pathname = path;
  return new Request(url, { method: source.method, headers, body: JSON.stringify(body) });
}

async function create(request: Request, env: Env, secret: string): Promise<Response> {
  const body = await readJson(request);
  const { seed: inputSeed, emptySeats } = body;
  if (inputSeed !== undefined && (typeof inputSeed !== 'number' || !Number.isSafeInteger(inputSeed) || inputSeed < 0 || inputSeed > 0xffffffff)) throw bad('Invalid seed');
  if (emptySeats !== undefined && typeof emptySeats !== 'boolean') throw bad('Invalid emptySeats');
  const seed = inputSeed ?? crypto.getRandomValues(new Uint32Array(1))[0]!;
  const requestedId = optionalString(body, 'roomId');
  const roomId = resolveMatchRoomId(requestedId !== undefined ? { roomId: requestedId, seed } : { seed });
  if (!MVP_ROOM_ID.test(roomId) || roomId === '.' || roomId === '..') throw bad('Invalid room id');
  const eventPool = optionalString(body, 'eventPoolId');
  let eventPoolId: string;
  try { eventPoolId = eventPool === undefined ? DEFAULT_EVENT_POOL_ID : validateFormalMatchEventPoolId(eventPool); }
  catch { throw bad('Invalid or unavailable event pool'); }
  const data = { roomId, seed, eventPoolId, emptySeats, roomName: optionalString(body, 'roomName'),
    hostClientId: optionalString(body, 'hostClientId'), hostName: optionalString(body, 'hostName') };
  const generation = crypto.randomUUID();
  const index = directory(env);
  const visitor = createHmac('sha256', secret).update('fd-mvp/lobby-rate/v1:').update(request.headers.get('cf-connecting-ip') ?? 'local').digest('hex');
  const reserved = await index.fetch(directoryRequest('/internal/reserve', { roomId, generation, visitor }));
  if (!reserved.ok) return reserved;
  try {
    const stub = env.FD_MVP_ROOMS.get(env.FD_MVP_ROOMS.idFromName(roomId + ':' + generation));
    const response = await stub.fetch(roomRequest(request, roomId, generation, '/internal/create', data));
    if (response.ok) return response;
    await index.fetch(directoryRequest('/internal/remove', { roomId, generation }));
    return response;
  } catch (error) {
    await index.fetch(directoryRequest('/internal/remove', { roomId, generation }));
    throw error;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    let route = '';
    try {
      const { pathname } = new URL(request.url);
      route = pathname;
      const method = request.method;
      const upgraded = request.headers.get('upgrade')?.toLowerCase() === 'websocket';
      const configured = typeof env.FD_MVP_SECRET === 'string' && /^[a-fA-F0-9]{64}$/.test(env.FD_MVP_SECRET);
      if (pathname === '/api/health' || pathname === '/health') {
        return method === 'GET' && !upgraded ? Response.json({ ok: configured }, { status: configured ? 200 : 503 }) : unknown();
      }
      if (pathname === '/event-pools') {
        return method === 'GET' && !upgraded ? Response.json({ defaultEventPoolId: DEFAULT_EVENT_POOL_ID, eventPools: listMatchEventPools() }) : unknown();
      }
      if (pathname === '/rooms' || pathname.startsWith('/rooms/')) {
        if (!configured) throw new HttpError(503, 'not_configured', 'Room storage is not configured');
        if (pathname === '/rooms') {
          if (upgraded) return unknown();
          if (method === 'GET') return await guardDoResponse(await directory(env).fetch(directoryRequest('/internal/rooms')));
          if (method === 'POST') return await guardDoResponse(await create(request, env, env.FD_MVP_SECRET!));
          return unknown();
        }
        const hit = /^\/rooms\/([^/]+)(\/join)?$/.exec(pathname);
        if (!hit || (hit[2] ? method !== 'POST' || upgraded : method !== 'GET' || !upgraded)) return unknown();
        const roomId = roomIdFromPath(hit[1]!);
        let body: object | undefined;
        if (hit[2]) {
          const input = await readJson(request);
          const clientId = optionalString(input, 'clientId'), displayName = optionalString(input, 'displayName'), { role } = input;
          if (!clientId || !displayName || (role !== undefined && role !== 'player' && role !== 'spectator' && role !== 'host')) throw bad('Invalid join request');
          body = { clientId, displayName, role };
        }
        const found = await guardDoResponse(await directory(env).fetch(directoryRequest('/internal/room?roomId=' + encodeURIComponent(roomId))));
        if (!found.ok) return found;
        const { generation } = await found.json() as { generation: string };
        const stub = env.FD_MVP_ROOMS.get(env.FD_MVP_ROOMS.idFromName(roomId + ':' + generation));
        return await guardDoResponse(await stub.fetch(roomRequest(request, roomId, generation, undefined, body)));
      }
      if (upgraded || pathname === '/api' || pathname.startsWith('/api/') || pathname.startsWith('/internal/')) return unknown();
      return await env.ASSETS.fetch(request);
    } catch (error) {
      if (isStorageQuotaError(error)) {
        errorLog('fd.worker_error', { route, code: 'quota_exceeded', message: messageOf(error) });
        return Response.json({ code: 'quota_exceeded', message: 'Room service storage quota exceeded' }, { status: 503 });
      }
      if (error instanceof HttpError) return Response.json({ code: error.code, message: error.message }, { status: error.status });
      errorLog('fd.worker_error', { route, code: 'service_unavailable', message: messageOf(error) });
      return Response.json({ code: 'service_unavailable', message: 'Room service unavailable' }, { status: 503 });
    }
  },
};

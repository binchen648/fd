import { toMatchSocketBaseUrl, type RemoteRoomConnection } from '../../state/match-room-client';

export type RoomCredentials = Pick<RemoteRoomConnection, 'roomId' | 'clientId' | 'reconnectToken'>;
export interface RemoteRoomEntry {
  roomId?: string;
  credentials?: RoomCredentials;
  oldEntry?: true;
}

const legacyParams = ['clientId', 'token', 'reconnectToken', 'http', 'ws', 'remote'];
export const ONLINE_STORAGE_PREFIX = 'fd:online:';
export const REMOTE_SEAT_KEY = `${ONLINE_STORAGE_PREFIX}seat`;
const REMOTE_RETRY_KEY = `${ONLINE_STORAGE_PREFIX}retry-seat`;
const LEGACY_REMOTE_SEAT_KEY = 'fd.v3.remote-seat';
const LEGACY_REMOTE_RETRY_KEY = 'fd.v3.retry-seat';

function bounded(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
}

function validRoomId(value: unknown): value is string {
  return bounded(value, 128) && value !== '.' && value !== '..' && !/[/\\]/.test(value);
}

function readCredentials(value: unknown): RoomCredentials | undefined {
  if (!value || typeof value !== 'object') return;
  const { roomId, clientId, reconnectToken } = value as Partial<RoomCredentials>;
  if (validRoomId(roomId) && bounded(clientId, 128) && bounded(reconnectToken, 2048)) {
    return { roomId, clientId, reconnectToken };
  }
}

export function planRemoteRoomEntry(url: URL, stored: string | null): RemoteRoomEntry {
  const params = url.searchParams;
  const rawRoomId = params.get('roomId');
  const roomId = validRoomId(rawRoomId) ? rawRoomId : undefined;
  const hint = roomId ? { roomId } : {};
  if (legacyParams.some((key) => params.has(key))) {
    const credentials = readCredentials({
      roomId, clientId: params.get('clientId'), reconnectToken: params.get('token') ?? params.get('reconnectToken'),
    });
    // Endpoints are never taken from the link. Only reuse legacy credentials
    // when any endpoint hints describe this exact origin.
    const sameOrigin = (['http', 'ws', 'server'] as const).every((key) => {
      const expected = key === 'ws' ? toMatchSocketBaseUrl(url.origin) : url.origin;
      return params.getAll(key).every((value) => value.replace(/\/+$/, '') === expected);
    });
    return credentials && sameOrigin ? { ...hint, credentials } : { ...hint, oldEntry: true };
  }
  try {
    const credentials = readCredentials(stored === null ? null : JSON.parse(stored));
    if (credentials && (rawRoomId === null || roomId === credentials.roomId)) return { roomId: credentials.roomId, credentials };
  } catch { /* A stale tab entry is not authority to enter a room. */ }
  return hint;
}

export function cleanRemoteRoomEntryUrl(url: URL, allowDeveloperServer = false): string {
  const clean = new URL(url);
  if (!allowDeveloperServer || legacyParams.some((key) => url.searchParams.has(key))) clean.searchParams.delete('server');
  for (const key of legacyParams) clean.searchParams.delete(key);
  if (!validRoomId(clean.searchParams.get('roomId'))) clean.searchParams.delete('roomId');
  return clean.pathname + clean.search + clean.hash;
}

export function loadRemoteRoomEntry(): RemoteRoomEntry {
  if (typeof window === 'undefined') return {};
  let saved: string | null = null;
  const url = new URL(window.location.href);
  try {
    saved = window.sessionStorage.getItem(REMOTE_SEAT_KEY);
    if (saved === null) {
      const legacySaved = window.sessionStorage.getItem(LEGACY_REMOTE_SEAT_KEY);
      if (legacySaved !== null) {
        saved = legacySaved;
        window.sessionStorage.setItem(REMOTE_SEAT_KEY, legacySaved);
        window.sessionStorage.removeItem(LEGACY_REMOTE_SEAT_KEY);
      }
    }
    let retry = window.sessionStorage.getItem(REMOTE_RETRY_KEY);
    if (retry === null) {
      const legacyRetry = window.sessionStorage.getItem(LEGACY_REMOTE_RETRY_KEY);
      if (legacyRetry !== null) {
        retry = legacyRetry;
        window.sessionStorage.setItem(REMOTE_RETRY_KEY, legacyRetry);
        window.sessionStorage.removeItem(LEGACY_REMOTE_RETRY_KEY);
      }
    }
    if (!url.searchParams.has('remote') && retry && url.searchParams.has('roomId')) {
      const pending = planRemoteRoomEntry(url, retry);
      if (pending.credentials) return pending;
    }
  } catch { /* Private mode may deny storage. */ }
  return planRemoteRoomEntry(url, saved);
}

export function saveRemoteSeat(credentials?: RoomCredentials): void {
  try {
    window.sessionStorage.removeItem(REMOTE_RETRY_KEY);
    window.sessionStorage.removeItem(LEGACY_REMOTE_RETRY_KEY);
    window.sessionStorage.removeItem(LEGACY_REMOTE_SEAT_KEY);
    if (credentials) window.sessionStorage.setItem(REMOTE_SEAT_KEY, JSON.stringify(credentials));
    else window.sessionStorage.removeItem(REMOTE_SEAT_KEY);
  } catch { /* A storage quota/private-mode failure must not interrupt live play. */ }
}

export function saveRemoteRetrySeat(credentials: RoomCredentials): void {
  try {
    window.sessionStorage.removeItem(LEGACY_REMOTE_RETRY_KEY);
    window.sessionStorage.setItem(REMOTE_RETRY_KEY, JSON.stringify(credentials));
  } catch { /* Retry remains available in memory. */ }
}
let preparedRoomEntry: RemoteRoomEntry | undefined;

// Called before React starts importing page assets that could receive a Referer.
// React's StrictMode reads twice before committing; consume only from the effect.
export function prepareRemoteRoomEntry(allowDeveloperServer = false): void {
  const url = new URL(window.location.href);
  const clean = cleanRemoteRoomEntryUrl(url, allowDeveloperServer);
  if (clean === url.pathname + url.search + url.hash) return;
  const entry = loadRemoteRoomEntry();
  preparedRoomEntry = entry;
  if (entry.credentials) saveRemoteRetrySeat(entry.credentials);
  window.history.replaceState(window.history.state, '', clean);
}

export function peekPreparedRoomEntry(): RemoteRoomEntry | undefined {
  return preparedRoomEntry;
}

export function takePreparedRoomEntry(): RemoteRoomEntry | undefined {
  const entry = preparedRoomEntry;
  preparedRoomEntry = undefined;
  return entry;
}
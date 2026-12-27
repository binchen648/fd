import { RemoteTelemetry } from '../session/remote-telemetry';
import type {
  ClientRoomMessage,
  CreateRoomHttpRequest,
  JoinRoomHttpRequest,
  RoomDirectoryHttpResponse,
  RoomHttpResponse,
  ServerRoomMessage,
} from '@fd/rules/match-room-protocol';
import type { MatchRoomProjection, RoomDirectoryEntry } from '@fd/rules/match-room';

export interface RemoteRoomConnection {
  httpBaseUrl: string;
  wsBaseUrl: string;
  roomId: string;
  clientId: string;
  reconnectToken: string;
}

const NON_BROWSER_SERVER = 'http://127.0.0.1:8787';

export function resolveMatchServerBaseUrl(
  location: Pick<Location, 'search' | 'origin'> | null = typeof window === 'undefined' ? null : window.location,
  configured = import.meta.env?.VITE_MATCH_SERVER_URL as string | undefined,
): string {
  const explicit = location ? new URLSearchParams(location.search).get('server')?.trim() : undefined;
  const sameOrigin = location?.origin === 'null' ? undefined : location?.origin;
  return (explicit || configured?.trim() || sameOrigin || NON_BROWSER_SERVER).replace(/\/+$/, '');
}

export function toMatchSocketBaseUrl(httpBaseUrl: string): string {
  return httpBaseUrl.trim().replace(/\/+$/, '').replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
}

export type RemoteRoomListener = (message: ServerRoomMessage) => void;

export class RemoteMatchRoomClient {
  projection: MatchRoomProjection | null = null;
  connected = false;
  private authenticatedGeneration = 0;

  // A reconnect can deliver the same revision when the old request was lost.
  // Advance exactly once, only when the new socket has a trusted projection.
  get connectionGeneration() { return this.authenticatedGeneration; }
  private socket: WebSocket | null = null;
  private listeners = new Set<RemoteRoomListener>();
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryAttempt = 0;
  private stopped = true;

  private readonly telemetry: RemoteTelemetry;
  constructor(private connection: RemoteRoomConnection) {
    this.telemetry = new RemoteTelemetry(connection.roomId, connection.clientId);
  }

  connect(): void {
    this.telemetry.disconnect();
    this.stopped = false;
    clearTimeout(this.retryTimer);
    const previous = this.socket;
    this.socket = null;
    previous?.close();
    this.connected = false;
    const url = `${this.connection.wsBaseUrl}/rooms/${encodeURIComponent(this.connection.roomId)}?clientId=${encodeURIComponent(this.connection.clientId)}&reconnectToken=${encodeURIComponent(this.connection.reconnectToken)}`;
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.addEventListener('close', (event) => {
      if (this.socket !== socket || this.stopped) return;
      this.connected = false;
      if (event.code === 1008) { this.stopped = true; return; }
      this.retryTimer = setTimeout(() => this.connect(), Math.min(500 * 2 ** Math.min(this.retryAttempt++, 4), 8000));
    });
    socket.addEventListener('message', (event) => {
      if (this.socket !== socket || this.stopped) return;
      const message = JSON.parse(String(event.data)) as ServerRoomMessage;
      if (message.type === 'server:room_event' && message.event === 'ROOM_CLOSED') {
        if (message.roomId !== this.connection.roomId) return;
        this.projection = null;
        this.close();
      }
      if (message.type === 'server:projection') {
        if (!this.connected) this.authenticatedGeneration++;
        this.projection = message.projection;
        this.connected = true;
        this.retryAttempt = 0;
      }
      this.telemetry.receive(message);
      for (const listener of this.listeners) listener(message);
    });
  }

  close(): void {
    this.telemetry.disconnect();
    this.stopped = true;
    clearTimeout(this.retryTimer);
    this.connected = false;
    const socket = this.socket;
    this.socket = null;
    socket?.close();
  }

  send(message: ClientRoomMessage): void {
    const emitLocalError = (code: string, text: string) => {
      const errorMessage: ServerRoomMessage = {
        type: 'server:error',
        ...(message.requestId ? { requestId: message.requestId } : {}),
        roomId: this.connection.roomId,
        code,
        message: text,
      };
      for (const listener of this.listeners) listener(errorMessage);
    };
    if (!this.connected || this.socket?.readyState !== 1) {
      emitLocalError('TRANSPORT_NOT_READY', '连接未就绪，请稍后重试');
      return;
    }
    if ((message.type === 'client:dispatch_command' || message.type === 'client:end_turn')
      && (!Number.isSafeInteger(message.expectedRevision) || message.expectedRevision < 0)) {
      emitLocalError('INVALID_EXPECTED_REVISION', '对局版本无效，请等待状态同步');
      return;
    }
    try {
      const outbound = this.projection?.viewer?.telemetryTraceId && !message.requestId &&
        typeof globalThis.crypto?.randomUUID === 'function' &&
        (message.type === 'client:draft_pick_servant' || message.type === 'client:dispatch_command' ||
          message.type === 'client:end_turn')
        ? { ...message, requestId: globalThis.crypto.randomUUID() } : message;
      this.socket.send(JSON.stringify(outbound));
      this.telemetry.sent(outbound);
    } catch {
      emitLocalError('TRANSPORT_SEND_FAILED', '发送指令失败，请重试');
    }
  }

  subscribe(listener: RemoteRoomListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export class RemoteRoomHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
    this.name = 'RemoteRoomHttpError';
  }
}

export function remoteRoomErrorCode(error: unknown): string | undefined {
  return error instanceof RemoteRoomHttpError ? error.code : undefined;
}

export function isRemoteQuotaExceeded(error: unknown): boolean {
  return remoteRoomErrorCode(error) === 'quota_exceeded';
}

async function remoteRoomHttpError(response: Response): Promise<RemoteRoomHttpError> {
  const text = await response.text();
  let code: string | undefined;
  let message = text;
  try {
    const parsed = JSON.parse(text) as { code?: unknown; message?: unknown };
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.code === 'string') code = parsed.code;
      if (typeof parsed.message === 'string' && parsed.message.trim()) message = parsed.message;
    }
  } catch { /* non-JSON error body */ }
  return new RemoteRoomHttpError(response.status, code, message || `HTTP ${response.status}`);
}

export async function listRemoteRooms(httpBaseUrl: string): Promise<RoomDirectoryEntry[]> {
  const response = await fetch(`${httpBaseUrl}/rooms`, { method: 'GET' });
  if (!response.ok) throw await remoteRoomHttpError(response);
  const data = (await response.json()) as RoomDirectoryHttpResponse;
  return Array.isArray(data.rooms) ? data.rooms : [];
}

export async function createRemoteRoom(httpBaseUrl: string, request: CreateRoomHttpRequest): Promise<RoomHttpResponse> {
  return postJson(`${httpBaseUrl}/rooms`, request);
}

export async function joinRemoteRoom(httpBaseUrl: string, roomId: string, request: JoinRoomHttpRequest): Promise<RoomHttpResponse> {
  return postJson(`${httpBaseUrl}/rooms/${encodeURIComponent(roomId)}/join`, request);
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await remoteRoomHttpError(response);
  return response.json() as Promise<T>;
}

import type {
  ClientRoomMessage,
  CreateRoomHttpRequest,
  JoinRoomHttpRequest,
  RoomHttpResponse,
} from '@fd/rules/match-room-protocol';
import type { MatchRoomProjection, RoomDirectoryEntry } from '@fd/rules/match-room';
import {
  RemoteMatchRoomClient,
  createRemoteRoom,
  isRemoteQuotaExceeded,
  joinRemoteRoom,
  listRemoteRooms,
  remoteRoomErrorCode,
  resolveMatchServerBaseUrl,
  toMatchSocketBaseUrl,
  type RemoteRoomConnection,
} from '../state/match-room-client';
import type {
  RoomConnectionState,
  RoomSession,
  RoomSessionEvent,
  RoomSessionListener,
} from './room-session';

export {
  isRemoteQuotaExceeded,
  listRemoteRooms,
  remoteRoomErrorCode,
  resolveMatchServerBaseUrl,
  toMatchSocketBaseUrl,
  type RemoteRoomConnection,
  type RoomDirectoryEntry,
};

export interface RemoteRoomSessionHandle {
  session: RemoteRoomSession;
  credentials: {
    roomId: string;
    clientId: string;
    reconnectToken: string;
  };
  initialProjection: MatchRoomProjection | null;
}

/**
 * Cloud multiplayer room driver.
 * Strictly server-authoritative: sends player intent via ClientRoomMessage and
 * consumes server-broadcast MatchRoomProjection snapshots. Never imports local
 * rules engine or AI runtime modules.
 */
export class RemoteRoomSession implements RoomSession {
  readonly mode = 'remote' as const;
  readonly roomId: string;
  readonly clientId: string;

  private readonly client: RemoteMatchRoomClient;
  private readonly listeners = new Set<RoomSessionListener>();
  private _connectionState: RoomConnectionState = 'connecting';
  private _projection: MatchRoomProjection | null;
  private unsubscribeClient: (() => void) | null = null;
  private destroyed = false;

  constructor(
    connection: RemoteRoomConnection,
    initialProjection: MatchRoomProjection | null = null,
    client?: RemoteMatchRoomClient,
  ) {
    this.roomId = connection.roomId;
    this.clientId = connection.clientId;
    this._projection = initialProjection;
    this.client = client ?? new RemoteMatchRoomClient(connection);
  }

  get connectionState(): RoomConnectionState {
    if (this.destroyed) return 'closed';
    if (this.client.connected) return 'connected';
    return this._connectionState === 'connected' ? 'reconnecting' : this._connectionState;
  }

  get connectionGeneration(): number {
    return this.client.connectionGeneration;
  }

  get projection(): MatchRoomProjection | null {
    return this.client.projection ?? this._projection;
  }

  /** Exposed only for legacy callers/tests that inspect underlying client state. */
  get underlyingClient(): RemoteMatchRoomClient {
    return this.client;
  }

  async connect(): Promise<void> {
    if (this.destroyed) return;
    this.setConnectionState(this._connectionState === 'connected' ? 'reconnecting' : 'connecting');
    this.unsubscribeClient?.();
    this.unsubscribeClient = this.client.subscribe((message) => {
      if (this.destroyed) return;
      if (message.type === 'server:projection') {
        this._projection = message.projection;
        this.setConnectionState('connected');
        this.emit({
          type: 'projection',
          requestId: message.requestId,
          roomId: message.roomId,
          version: message.version,
          projection: message.projection,
        });
        return;
      }
      if (message.type === 'server:room_event') {
        if (message.event === 'ROOM_CLOSED' && message.roomId === this.roomId) {
          this._projection = null;
          this.setConnectionState('closed');
        }
        this.emit({
          type: 'room_event',
          roomId: message.roomId,
          version: message.version,
          event: message.event,
        });
        return;
      }
      if (message.type === 'server:error') {
        this.emit({
          type: 'error',
          requestId: message.requestId,
          roomId: message.roomId,
          code: message.code,
          message: message.message,
        });
      }
    });
    this.client.connect();
  }

  dispatch(message: ClientRoomMessage): void {
    if (this.destroyed) return;
    this.client.send(message);
  }

  subscribe(listener: RoomSessionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribeClient?.();
    this.unsubscribeClient = null;
    this.client.close();
    this.setConnectionState('closed');
    this.listeners.clear();
  }

  private setConnectionState(next: RoomConnectionState): void {
    if (this._connectionState === next) return;
    this._connectionState = next;
    this.emit({
      type: 'connection',
      state: next,
      generation: this.client.connectionGeneration,
    });
  }

  private emit(event: RoomSessionEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

export async function createRemoteRoomSession(
  httpBaseUrl: string,
  request: CreateRoomHttpRequest,
): Promise<RemoteRoomSessionHandle> {
  const res: RoomHttpResponse = await createRemoteRoom(httpBaseUrl, request);
  const connection: RemoteRoomConnection = {
    httpBaseUrl,
    wsBaseUrl: toMatchSocketBaseUrl(httpBaseUrl),
    roomId: res.roomId,
    clientId: res.clientId,
    reconnectToken: res.reconnectToken,
  };
  return {
    session: new RemoteRoomSession(connection, res.projection),
    credentials: {
      roomId: res.roomId,
      clientId: res.clientId,
      reconnectToken: res.reconnectToken,
    },
    initialProjection: res.projection,
  };
}

export async function joinRemoteRoomSession(
  httpBaseUrl: string,
  roomId: string,
  request: JoinRoomHttpRequest,
): Promise<RemoteRoomSessionHandle> {
  const res: RoomHttpResponse = await joinRemoteRoom(httpBaseUrl, roomId, request);
  const connection: RemoteRoomConnection = {
    httpBaseUrl,
    wsBaseUrl: toMatchSocketBaseUrl(httpBaseUrl),
    roomId: res.roomId,
    clientId: res.clientId,
    reconnectToken: res.reconnectToken,
  };
  return {
    session: new RemoteRoomSession(connection, res.projection),
    credentials: {
      roomId: res.roomId,
      clientId: res.clientId,
      reconnectToken: res.reconnectToken,
    },
    initialProjection: res.projection,
  };
}

export function resumeRemoteRoomSession(
  httpBaseUrl: string,
  credentials: { roomId: string; clientId: string; reconnectToken: string },
): RemoteRoomSessionHandle {
  const connection: RemoteRoomConnection = {
    httpBaseUrl,
    wsBaseUrl: toMatchSocketBaseUrl(httpBaseUrl),
    roomId: credentials.roomId,
    clientId: credentials.clientId,
    reconnectToken: credentials.reconnectToken,
  };
  return {
    session: new RemoteRoomSession(connection, null),
    credentials,
    initialProjection: null,
  };
}

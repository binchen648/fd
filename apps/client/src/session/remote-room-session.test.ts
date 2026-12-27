import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import type { ServerRoomMessage } from '@fd/rules/match-room-protocol';
import { RemoteRoomSession } from './remote-room-session';
import type { RoomSessionEvent } from './room-session';
import {
  ONLINE_STORAGE_PREFIX,
  REMOTE_SEAT_KEY,
  saveRemoteSeat,
} from '../prototype/peripheral/remote-room-entry';
import { LOCAL_STORAGE_PREFIX } from './local-room-storage';

class FakeSocket {
  static instances: FakeSocket[] = [];
  readyState = 1;
  sent: string[] = [];
  private listeners = new Map<string, Set<(event: unknown) => void>>();

  constructor(public readonly url: string) {
    FakeSocket.instances.push(this);
  }

  addEventListener(type: string, fn: (event: unknown) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(fn);
    this.listeners.set(type, set);
  }

  send(payload: string): void {
    this.sent.push(payload);
  }

  close(code = 1000): void {
    this.readyState = 3;
    for (const fn of this.listeners.get('close') ?? []) {
      fn({ code });
    }
  }

  emitMessage(payload: ServerRoomMessage): void {
    for (const fn of this.listeners.get('message') ?? []) {
      fn({ data: JSON.stringify(payload) });
    }
  }
}

function makeStubProjection(roomId: string, clientId: string): MatchRoomProjection {
  return {
    roomId,
    roomName: '云端联机房',
    status: 'lobby',
    hostClientId: clientId,
    viewer: { clientId, role: 'host', isHost: true, playerId: 'p1' },
    clients: [{ id: clientId, displayName: '房主', role: 'host', connected: true }],
    seats: [],
    draft: null,
    match: null,
  };
}

describe('RemoteRoomSession (cloud multiplayer isolation & backward compatibility)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.instances = [];
    vi.stubGlobal('WebSocket', FakeSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('adds missing request IDs only for rooms advertising a private trace ID', async () => {
    const session = new RemoteRoomSession({
      httpBaseUrl:'https://example.test', wsBaseUrl:'wss://example.test',
      roomId:'room', clientId:'me', reconnectToken:'test-token',
    });
    await session.connect();
    const socket = FakeSocket.instances[0]!;
    const projection = makeStubProjection('room','me');
    const message = {type:'client:end_turn' as const,expectedRevision:2};
    socket.emitMessage({type:'server:projection',roomId:'room',version:1,projection});
    session.dispatch(message);
    expect.soft(JSON.parse(socket.sent[0]!)).toEqual(message);
    projection.viewer.telemetryTraceId = 'trace-12345678-1234-1234-1234-123456789012';
    socket.emitMessage({type:'server:projection',roomId:'room',version:2,projection});
    session.dispatch(message);
    session.dispatch({...message, requestId:'caller'});
    expect(JSON.parse(socket.sent[1]!)).toEqual({...message,requestId:expect.any(String)});
    expect(JSON.parse(socket.sent[2]!)).toEqual({...message,requestId:'caller'});
    session.destroy();
  });

  it('sends player intents, consumes server projections, and reconnects without downgrading to local', async () => {
    const session = new RemoteRoomSession({
      httpBaseUrl: 'https://example.test',
      wsBaseUrl: 'wss://example.test',
      roomId: 'FD-CLOUD-1',
      clientId: 'host-1',
      reconnectToken: 'secret-token',
    });

    const events: RoomSessionEvent[] = [];
    session.subscribe((e) => events.push(e));
    await session.connect();

    expect(session.mode).toBe('remote');
    expect(FakeSocket.instances).toHaveLength(1);

    const firstSocket = FakeSocket.instances[0]!;
    const projection = makeStubProjection('FD-CLOUD-1', 'host-1');
    firstSocket.emitMessage({
      type: 'server:projection',
      roomId: 'FD-CLOUD-1',
      version: 1,
      projection,
    });

    expect(session.connectionState).toBe('connected');
    expect(session.connectionGeneration).toBe(1);
    expect(session.projection?.roomId).toBe('FD-CLOUD-1');

    session.dispatch({ type: 'client:set_ready', requestId: 'r-1', ready: true });
    expect(firstSocket.sent).toHaveLength(1);
    expect(JSON.parse(firstSocket.sent[0]!)).toEqual({
      type: 'client:set_ready',
      requestId: 'r-1',
      ready: true,
    });

    // Simulate network drop -> must schedule WebSocket reconnect, never switch mode
    firstSocket.close(1006);
    expect(session.mode).toBe('remote');
    expect(session.connectionState).not.toBe('connected');

    vi.advanceTimersByTime(600);
    expect(FakeSocket.instances).toHaveLength(2);
    const secondSocket = FakeSocket.instances[1]!;
    secondSocket.emitMessage({
      type: 'server:projection',
      roomId: 'FD-CLOUD-1',
      version: 2,
      projection,
    });
    expect(session.connectionState).toBe('connected');
    expect(session.connectionGeneration).toBe(2);

    session.destroy();
    expect(session.connectionState).toBe('closed');
  });

  it('keeps online credentials strictly under fd:online:* and separate from fd:local:*', () => {
    expect(ONLINE_STORAGE_PREFIX).toBe('fd:online:');
    expect(LOCAL_STORAGE_PREFIX).toBe('fd:local:');
    expect(REMOTE_SEAT_KEY.startsWith(ONLINE_STORAGE_PREFIX)).toBe(true);
    expect(REMOTE_SEAT_KEY.startsWith(LOCAL_STORAGE_PREFIX)).toBe(false);

    saveRemoteSeat({
      roomId: 'FD-CLOUD-9',
      clientId: 'p-1',
      reconnectToken: 'tok-9',
    });
    expect(window.sessionStorage.getItem(REMOTE_SEAT_KEY)).toContain('FD-CLOUD-9');
    saveRemoteSeat();
    expect(window.sessionStorage.getItem(REMOTE_SEAT_KEY)).toBeNull();
  });
});

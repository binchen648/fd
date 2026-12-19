import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RemoteMatchRoomClient, resolveMatchServerBaseUrl, toMatchSocketBaseUrl } from './match-room-client';

class FakeSocket extends EventTarget {
  static sockets: FakeSocket[] = [];
  readyState = 0; sent: string[] = [];
  constructor(public url: string) { super(); FakeSocket.sockets.push(this); }
  send(data: string) { this.sent.push(data); }
  close(code = 1000) { this.readyState = 3; this.dispatchEvent(Object.assign(new Event('close'), { code })); }
  open() { this.readyState = 1; this.dispatchEvent(new Event('open')); }
  project() { this.emit({ type: 'server:projection', projection: { roomId: 'r' } }); }
  emit(message: unknown) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) })); }
}
const connection = { httpBaseUrl: 'http://localhost', wsBaseUrl: 'ws://localhost', roomId: 'r', clientId: 'c', reconnectToken: 'private-token' };
beforeEach(() => { vi.useFakeTimers(); FakeSocket.sockets = []; vi.stubGlobal('WebSocket', FakeSocket); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
it('reconnects without replay and waits for a fresh authenticated projection before sending', () => {
  const client = new RemoteMatchRoomClient(connection); client.connect();
  const first = FakeSocket.sockets[0]!; first.open(); first.project();
  expect(client.connectionGeneration).toBe(1);
  first.project(); expect(client.connectionGeneration).toBe(1);
  client.send({ type: 'client:end_turn', expectedRevision: 1 }); expect(first.sent).toHaveLength(1);
  first.close(1006); expect(client.connected).toBe(false);
  vi.advanceTimersByTime(500); expect(FakeSocket.sockets).toHaveLength(2);
  const second = FakeSocket.sockets[1]!; second.open();
  client.send({ type: 'client:end_turn', expectedRevision: 1 }); expect(second.sent).toEqual([]);
  expect(client.connectionGeneration).toBe(1);
  second.project(); expect(client.connected).toBe(true);
  expect(client.connectionGeneration).toBe(2);
  first.close(1006); expect(client.connected).toBe(true);
  client.send({ type: 'client:end_turn', expectedRevision: 2 }); expect(second.sent).toHaveLength(1);
  client.close(); vi.advanceTimersByTime(60000); expect(FakeSocket.sockets).toHaveLength(2);
});
it('stops retrying after authentication rejection and cancels pending retries on intentional close', () => {
  const client = new RemoteMatchRoomClient(connection); client.connect(); FakeSocket.sockets[0]!.close(1008);
  vi.advanceTimersByTime(60000); expect(FakeSocket.sockets).toHaveLength(1);
  client.connect(); FakeSocket.sockets[1]!.close(1006); client.close();
  vi.advanceTimersByTime(60000); expect(FakeSocket.sockets).toHaveLength(2);
});

it('resolves explicit server > Vite URL > browser origin, retaining a non-browser fallback', () => {
  const origin = 'https://fd.example';
  expect(resolveMatchServerBaseUrl({search:'?server=https%3A%2F%2Finvite.example%2F',origin},'http://configured/')).toBe('https://invite.example');
  expect(resolveMatchServerBaseUrl({search:'?server=%20',origin},'http://configured/')).toBe('http://configured');
  expect(resolveMatchServerBaseUrl({search:'',origin},'')).toBe(origin);
  expect(resolveMatchServerBaseUrl(null,'')).toBe('http://127.0.0.1:8787');
  expect(toMatchSocketBaseUrl(origin)).toBe('wss://fd.example');
  expect(toMatchSocketBaseUrl('http://configured/')).toBe('ws://configured');
});

it('ignores foreign/stale ROOM_CLOSED, clears current projection and never retries terminal close', () => {
  const client=new RemoteMatchRoomClient(connection);
  const seen=vi.fn();client.subscribe(seen);
  client.connect();const old=FakeSocket.sockets[0]!;old.open();old.project();
  client.connect();const current=FakeSocket.sockets[1]!;current.open();current.project();
  const closed=(roomId:string)=>({type:'server:room_event',event:'ROOM_CLOSED',roomId,version:4});
  old.emit(closed('r'));current.emit(closed('another'));
  expect(client.connected).toBe(true);
  expect(client.projection).not.toBeNull();
  expect(seen).toHaveBeenCalledTimes(2);
  current.emit(closed('r'));
  expect(client.connected).toBe(false);
  expect(client.projection).toBeNull();
  expect(seen).toHaveBeenLastCalledWith(closed('r'));
  current.project();
  vi.advanceTimersByTime(60000);
  expect(FakeSocket.sockets).toHaveLength(2);
  expect(seen).toHaveBeenCalledTimes(3);
});

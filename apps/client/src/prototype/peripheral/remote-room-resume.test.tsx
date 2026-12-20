import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import { FdPeripheralApp } from './FdPeripheralApp';
import { REMOTE_SEAT_KEY } from './remote-room-entry';

const seat = { roomId: 'FD-RESUME', clientId: 'owner', reconnectToken: 'synthetic-test-token' };

class Socket extends EventTarget {
  static latest: Socket;
  readyState = 1;
  constructor(readonly url: string) { super(); Socket.latest = this; }
  close() { this.readyState = 3; }
  send() {}
  deliver(msg: unknown) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(msg) })); }
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.removeItem(REMOTE_SEAT_KEY);
  window.history.replaceState(null, '', '/');
});

function startRestore() {
  vi.stubGlobal('WebSocket', Socket);
  const requests = vi.fn(async (_url: string, _opts?: RequestInit) => ({ ok: true, json: async () => ({ rooms: [] }) }));
  vi.stubGlobal('fetch', requests);
  sessionStorage.setItem(REMOTE_SEAT_KEY, JSON.stringify(seat));
  vi.useFakeTimers();
  render(<FdPeripheralApp />);
  act(() => vi.advanceTimersByTime(0));
  return requests;
}

describe('V3 seat recovery', () => {
  it('keeps credentials through transient timeout and resumes the same seat on explicit retry', async () => {
    const requests = startRestore();
    const original = Socket.latest;
    await act(async () => { await vi.advanceTimersByTimeAsync(6100); });
    expect(screen.getByText(/暂时未能恢复原座位/)).toBeVisible();
    expect(screen.getByLabelText('输入房间号加入')).toHaveValue(seat.roomId);
    expect(sessionStorage.getItem(REMOTE_SEAT_KEY)).toContain(seat.reconnectToken);
    fireEvent.click(screen.getByRole('button', { name: '重试原座位' }));
    expect(Socket.latest).not.toBe(original);
    expect(Socket.latest.url).toBe(original.url);
    const room = createMatchRoom({ roomId: seat.roomId, emptySeats: true, hostClientId: seat.clientId });
    act(() => Socket.latest.deliver({ type: 'server:projection', projection: room.getProjection(seat.clientId) }));
    expect(screen.getByLabelText('房间准备界面')).toBeVisible();
    expect(requests.mock.calls.every(([, opts]) => (opts as RequestInit | undefined)?.method !== 'POST')).toBe(true);
  });

  it('drops retry and saved credentials on explicit room-closed response', () => {
    startRestore();
    act(() => Socket.latest.deliver({ type: 'server:room_event', event: 'ROOM_CLOSED', roomId: seat.roomId }));
    expect(screen.getByText('房间已关闭，已返回大厅。')).toBeVisible();
    expect(screen.queryByRole('button', { name: '重试原座位' })).toBeNull();
    expect(sessionStorage.getItem(REMOTE_SEAT_KEY)).toBeNull();
  });
});

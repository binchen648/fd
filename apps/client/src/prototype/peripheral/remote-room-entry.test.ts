import { describe, expect, it } from 'vitest';
import { planRemoteRoomEntry, cleanRemoteRoomEntryUrl, prepareRemoteRoomEntry, takePreparedRoomEntry, peekPreparedRoomEntry, saveRemoteSeat } from './remote-room-entry';

describe('V3 room entry migration', () => {
  const credentials = { roomId: 'FD-1234', clientId: 'host-abc', reconnectToken: 'test-token' };

  it('accepts a same-origin old room credential without exposing it in the visible route', () => {
    const url = new URL('https://example.com/?remote=1&roomId=FD-1234&clientId=host-abc&token=test-token&http=https%3A%2F%2Fexample.com&ws=wss%3A%2F%2Fexample.com&prototype=peripheral-ui');
    expect(planRemoteRoomEntry(url, null)).toEqual({ roomId: 'FD-1234', credentials });
    expect(cleanRemoteRoomEntryUrl(url)).toBe('/?roomId=FD-1234&prototype=peripheral-ui');
  });

  it('never uses cross-origin or incomplete legacy credentials', () => {
    const url = new URL('https://example.com/?remote=1&roomId=FD-1234&clientId=host-abc&token=test-token&server=https%3A%2F%2Fother.example');
    expect(planRemoteRoomEntry(url, null)).toEqual({ roomId: 'FD-1234', oldEntry: true });
    expect(planRemoteRoomEntry(new URL('https://example.com/?remote=1'), null)).toEqual({ oldEntry: true });
    expect(cleanRemoteRoomEntryUrl(url)).toBe('/?roomId=FD-1234');
  });

  it('restores this tab’s last authenticated seat only if no other room was requested', () => {
    const saved = JSON.stringify(credentials);
    expect(planRemoteRoomEntry(new URL('https://example.com/'), saved)).toEqual({ roomId: 'FD-1234', credentials });
    expect(planRemoteRoomEntry(new URL('https://example.com/?roomId=FD-OTHER'), saved)).toEqual({ roomId: 'FD-OTHER' });
    expect(planRemoteRoomEntry(new URL('https://example.com/'), '{"roomId":3}')).toEqual({});
    expect(planRemoteRoomEntry(new URL('https://example.com/?roomId=FD-1234'), null)).toEqual({ roomId: 'FD-1234' });
  });
});

it('scrubs URL synchronously while retaining only the validated retry candidate', () => {
  try {
    window.history.replaceState(null, '', '/?remote=1&roomId=FD-1234&clientId=owner&token=only-test');
    prepareRemoteRoomEntry();
    expect(window.location.search).toBe('?roomId=FD-1234');
    expect(peekPreparedRoomEntry()?.credentials?.reconnectToken).toBe('only-test');
    expect(peekPreparedRoomEntry()?.roomId).toBe('FD-1234');
    expect(takePreparedRoomEntry()?.roomId).toBe('FD-1234');
    expect(peekPreparedRoomEntry()).toBeUndefined();
  } finally {
    takePreparedRoomEntry();
    saveRemoteSeat();
    window.history.replaceState(null, '', '/');
  }
});
it('retains the endpoint only for an ordinary developer peripheral route', () => {
  const url = new URL('http://localhost:5173/?prototype=peripheral-ui&server=http%3A%2F%2F127.0.0.1%3A8787');
  expect(cleanRemoteRoomEntryUrl(url, true)).toContain('server=');
  expect(cleanRemoteRoomEntryUrl(url)).not.toContain('server=');
  url.searchParams.set('remote', '1');
  expect(cleanRemoteRoomEntryUrl(url, true)).not.toContain('server=');
  url.searchParams.delete('remote');
  url.searchParams.set('token', 'synthetic');
  expect(cleanRemoteRoomEntryUrl(url, true)).not.toContain('server=');
});
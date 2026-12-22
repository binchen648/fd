import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FdPeripheralApp } from './FdPeripheralApp';

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
}

async function flush(): Promise<void> {
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
}

async function advance(ms: number): Promise<void> {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setHidden(false);
});

describe('remote lobby room polling', () => {
  it('backs off 3s -> 6s -> 12s -> 30s while /rooms returns 503', async () => {
    vi.useFakeTimers();
    setHidden(false);
    const requests = vi.fn(async () => ({ ok: false, status: 503, text: async () => 'unavailable' }) as Response);
    vi.stubGlobal('fetch', requests);
    render(<FdPeripheralApp />);
    fireEvent.click(screen.getByRole('button', { name: /联机大厅/ }));
    await advance(140);
    expect(requests).toHaveBeenCalledTimes(1);

    await advance(2999);
    expect(requests).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(requests).toHaveBeenCalledTimes(2);

    await advance(5999);
    expect(requests).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(requests).toHaveBeenCalledTimes(3);

    await advance(11999);
    expect(requests).toHaveBeenCalledTimes(3);
    await advance(1);
    expect(requests).toHaveBeenCalledTimes(4);

    await advance(29999);
    expect(requests).toHaveBeenCalledTimes(4);
    await advance(1);
    expect(requests).toHaveBeenCalledTimes(5);
  });

  it('shows a friendly local-offline hint when /rooms returns quota_exceeded', async () => {
    vi.useFakeTimers();
    setHidden(false);
    const requests = vi.fn(async () => ({
      ok: false,
      status: 503,
      text: async () => JSON.stringify({ code: 'quota_exceeded', message: 'Room service storage quota exceeded' }),
    }) as Response);
    vi.stubGlobal('fetch', requests);
    render(<FdPeripheralApp />);
    fireEvent.click(screen.getByRole('button', { name: /联机大厅/ }));
    await advance(140);
    expect(screen.getByText('今日联机额度已满，可先游玩本地离线模式。')).toBeVisible();
  });

  it('suspends polling while document.hidden and resumes immediately when visible', async () => {
    vi.useFakeTimers();
    setHidden(false);
    const requests = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ rooms: [] }) }) as unknown as Response);
    vi.stubGlobal('fetch', requests);
    render(<FdPeripheralApp />);
    fireEvent.click(screen.getByRole('button', { name: /联机大厅/ }));
    await advance(140);
    expect(requests).toHaveBeenCalledTimes(1);

    setHidden(true);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await advance(3100);
    expect(requests).toHaveBeenCalledTimes(1);

    setHidden(false);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await flush();
    expect(requests).toHaveBeenCalledTimes(2);

    await advance(2999);
    expect(requests).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(requests).toHaveBeenCalledTimes(3);
  });
});

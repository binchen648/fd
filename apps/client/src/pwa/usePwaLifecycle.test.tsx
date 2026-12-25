import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePwaLifecycle } from './usePwaLifecycle';

function PwaProbe() {
  const pwa = usePwaLifecycle();
  return (
    <div>
      <span data-testid="can-install">{String(pwa.canInstall)}</span>
      <span data-testid="standalone">{String(pwa.isStandalone)}</span>
      <span data-testid="need-refresh">{String(pwa.needRefresh)}</span>
      <span data-testid="update-status">{pwa.updateCheckStatus}</span>
      {pwa.canInstall && (
        <button type="button" onClick={() => void pwa.promptInstall()}>
          安装桌面应用
        </button>
      )}
      <button type="button" onClick={() => void pwa.checkForUpdates()}>
        检查更新
      </button>
      <button type="button" onClick={() => void pwa.applyUpdate()}>
        立即更新
      </button>
    </div>
  );
}

describe('usePwaLifecycle', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows install action on beforeinstallprompt and hides after acceptance', async () => {
    render(<PwaProbe />);
    expect(screen.getByTestId('can-install').textContent).toBe('false');

    const promptSpy = vi.fn().mockResolvedValue(undefined);
    const installEvent = new Event('beforeinstallprompt') as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
    installEvent.prompt = promptSpy;
    installEvent.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

    act(() => {
      window.dispatchEvent(installEvent);
    });

    expect(screen.getByTestId('can-install').textContent).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '安装桌面应用' }));

    await waitFor(() => {
      expect(promptSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('can-install').textContent).toBe('false');
    });
  });

  it('hides install button once appinstalled fires', () => {
    render(<PwaProbe />);
    const installEvent = new Event('beforeinstallprompt') as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
    installEvent.prompt = vi.fn().mockResolvedValue(undefined);
    installEvent.userChoice = Promise.resolve({ outcome: 'dismissed', platform: 'web' });

    act(() => {
      window.dispatchEvent(installEvent);
    });
    expect(screen.getByTestId('can-install').textContent).toBe('true');

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(screen.getByTestId('can-install').textContent).toBe('false');
    expect(screen.getByTestId('standalone').textContent).toBe('true');
  });

  it('reports up_to_date when manual checkForUpdates finds no waiting service worker', async () => {
    const updateSpy = vi.fn().mockResolvedValue(undefined);
    const fakeReg = {
      update: updateSpy,
      installing: null,
      waiting: null,
    } as unknown as ServiceWorkerRegistration;
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue(fakeReg),
      },
    });

    render(<PwaProbe />);
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('update-status').textContent).toBe('up_to_date');
      expect(screen.getByTestId('need-refresh').textContent).toBe('false');
    });
  });

  it('marks update available when manual checkForUpdates detects a waiting worker', async () => {
    const postMessageSpy = vi.fn();
    const fakeReg: {
      update: ReturnType<typeof vi.fn>;
      installing: ServiceWorker | null;
      waiting: Partial<ServiceWorker> | null;
    } = {
      update: vi.fn().mockImplementation(async () => {
        fakeReg.waiting = { postMessage: postMessageSpy };
      }),
      installing: null,
      waiting: null,
    };
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue(fakeReg),
      },
    });

    render(<PwaProbe />);
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }));

    await waitFor(() => {
      expect(screen.getByTestId('update-status').textContent).toBe('available');
      expect(screen.getByTestId('need-refresh').textContent).toBe('true');
    });
  });

  it('reports error when registration.update() rejects and unsupported when no SW is registered', async () => {
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue({
          update: vi.fn().mockRejectedValue(new Error('offline')),
          installing: null,
          waiting: null,
        }),
      },
    });

    const { unmount } = render(<PwaProbe />);
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }));
    await waitFor(() => {
      expect(screen.getByTestId('update-status').textContent).toBe('error');
    });
    unmount();

    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue(undefined),
      },
    });
    render(<PwaProbe />);
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }));
    await waitFor(() => {
      expect(screen.getByTestId('update-status').textContent).toBe('unsupported');
    });
  });
});

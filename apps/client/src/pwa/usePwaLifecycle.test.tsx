import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePwaLifecycle } from './usePwaLifecycle';

function PwaProbe() {
  const pwa = usePwaLifecycle();
  return (
    <div>
      <span data-testid="can-install">{String(pwa.canInstall)}</span>
      <span data-testid="standalone">{String(pwa.isStandalone)}</span>
      {pwa.canInstall && (
        <button type="button" onClick={() => void pwa.promptInstall()}>
          安装桌面应用
        </button>
      )}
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
});

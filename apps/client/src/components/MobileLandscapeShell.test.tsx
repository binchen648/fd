import { describe, expect, it, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { computeMobileViewportLayout, MobileLandscapeShell } from './MobileLandscapeShell';

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height });
  Object.defineProperty(window, 'visualViewport', { configurable: true, writable: true, value: undefined });
}

describe('MobileLandscapeShell', () => {
  afterEach(() => {
    setViewport(1280, 720);
    vi.restoreAllMocks();
  });

  it('computes exact proportional scale for mobile landscape and leaves desktop untouched', () => {
    const desktop = computeMobileViewportLayout(1600, 900);
    expect(desktop.isMobileViewport).toBe(false);
    expect(desktop.isScaledLandscape).toBe(false);
    expect(desktop.scale).toBe(1);

    const portrait = computeMobileViewportLayout(393, 852);
    expect(portrait.isMobileViewport).toBe(true);
    expect(portrait.isPortrait).toBe(true);
    expect(portrait.isScaledLandscape).toBe(false);

    const landscape = computeMobileViewportLayout(852, 393);
    expect(landscape.isMobileViewport).toBe(true);
    expect(landscape.isPortrait).toBe(false);
    expect(landscape.isScaledLandscape).toBe(true);
    expect(landscape.stageHeight).toBe(630);
    expect(Math.round(landscape.stageWidth * landscape.scale)).toBe(852);
  });

  it('renders children directly without mobile wrapper on desktop viewports', () => {
    setViewport(1600, 900);
    const { container } = render(
      <MobileLandscapeShell>
        <div data-testid="app-content">Desktop</div>
      </MobileLandscapeShell>,
    );
    expect(screen.getByTestId('app-content')).toBeTruthy();
    expect(container.querySelector('[data-mobile-viewport]')).toBeNull();
  });

  it('shows rotate-to-landscape dialog on mobile portrait and allows lock or dismiss', async () => {
    setViewport(393, 852);
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    const lock = vi.fn().mockRejectedValue(new Error('not supported'));
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });
    Object.defineProperty(window.screen, 'orientation', {
      configurable: true,
      value: { lock },
    });

    render(
      <MobileLandscapeShell>
        <div data-testid="app-content">Game</div>
      </MobileLandscapeShell>,
    );

    expect(screen.getByRole('dialog', { name: '横屏游玩提示' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '进入全屏横屏' }));

    await waitFor(() => {
      expect(requestFullscreen).toHaveBeenCalledTimes(1);
      expect(lock).toHaveBeenCalledWith('landscape');
      expect(screen.getByText(/关闭手机「竖排方向锁定」/)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: '暂时竖屏查看' }));
    expect(screen.queryByRole('dialog', { name: '横屏游玩提示' })).toBeNull();
  });

  it('scales stage cleanly and shows fullscreen toggle on mobile landscape', () => {
    setViewport(852, 393);
    const { container } = render(
      <MobileLandscapeShell>
        <div data-testid="app-content">LandscapeGame</div>
      </MobileLandscapeShell>,
    );

    expect(screen.queryByRole('dialog', { name: '横屏游玩提示' })).toBeNull();
    const viewport = container.querySelector('[data-mobile-viewport="true"]') as HTMLElement | null;
    expect(viewport?.getAttribute('data-mobile-touch')).toBe('true');
    const stage = container.querySelector('[data-mobile-scaled="true"]') as HTMLElement | null;
    expect(stage).not.toBeNull();
    expect(stage?.style.height).toBe('630px');
    expect(stage?.style.transform).toMatch(/^scale\(0\.623/);
    expect(screen.getByRole('button', { name: '进入横屏全屏' })).toBeTruthy();
  });
});

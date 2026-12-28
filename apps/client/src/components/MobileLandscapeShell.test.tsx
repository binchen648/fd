import { useEffect, useState } from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  computeMobileViewportLayout,
  MobileLandscapeShell,
  MobileOverlayPortal,
  useMobileViewport,
} from './MobileLandscapeShell';

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height });
  Object.defineProperty(window, 'visualViewport', { configurable: true, writable: true, value: undefined });
}

describe('MobileLandscapeShell (P0: MobileOverlayRoot & Fullscreen Decoupling)', () => {
  afterEach(() => {
    setViewport(1280, 720);
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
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
    expect(container.querySelector('[data-mobile-overlay-root]')).toBeNull();
  });

  it('shows rotate-to-landscape dialog on mobile portrait, handles rejection gracefully, and allows dismiss without fullscreen', async () => {
    setViewport(393, 852);
    const requestFullscreen = vi.fn().mockRejectedValue(new Error('denied'));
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
    // After dismissing portrait prompt, menu trigger is accessible in MobileOverlayRoot
    expect(screen.getByTestId('mobile-menu-trigger')).toBeTruthy();
  });

  it('mounts MobileOverlayRoot as sibling of scaled stage, removes floating fs button, and moves fullscreen into menu separated from exit game', async () => {
    setViewport(852, 393);
    const onBackToLobby = vi.fn();
    const requestFullscreen = vi.fn().mockRejectedValue(new Error('Safari unsupported'));
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });

    function TableProbe() {
      const mv = useMobileViewport();
      useEffect(() => {
        mv.registerTableMenuActions({ onBackToLobby });
        return () => mv.registerTableMenuActions(null);
      }, [mv.registerTableMenuActions]);
      return (
        <>
          <div data-testid="app-content">LandscapeGame</div>
          <MobileOverlayPortal>
            <div data-testid="portal-probe">TrueViewportAction</div>
          </MobileOverlayPortal>
        </>
      );
    }

    const { container } = render(
      <MobileLandscapeShell>
        <TableProbe />
      </MobileLandscapeShell>,
    );

    const stage = container.querySelector('[data-mobile-scaled="true"]') as HTMLElement | null;
    const overlayRoot = container.querySelector('[data-mobile-overlay-root="true"]') as HTMLElement | null;
    expect(stage).not.toBeNull();
    expect(overlayRoot).not.toBeNull();
    expect(stage?.contains(overlayRoot)).toBe(false);
    expect(stage?.style.height).toBe('630px');
    expect(stage?.style.transform).toMatch(/^scale\(0\.623/);

    // Old floating fullscreen button is completely removed
    expect(container.querySelector('.fd-mobile-fs-btn')).toBeNull();
    // Portal child mounts inside MobileOverlayRoot, outside scaled stage
    const portalProbe = screen.getByTestId('portal-probe');
    expect(overlayRoot?.contains(portalProbe)).toBe(true);
    expect(stage?.contains(portalProbe)).toBe(false);

    // Open menu via ⋯ trigger
    fireEvent.click(screen.getByTestId('mobile-menu-trigger'));
    expect(screen.getByRole('dialog', { name: '手机菜单' })).toBeTruthy();

    // Fullscreen toggle is inside menu; rejected fullscreen shows friendly hint without throwing
    const fsBtn = screen.getByTestId('mobile-menu-fullscreen-btn');
    fireEvent.click(fsBtn);
    await waitFor(() => {
      expect(screen.getByText(/无需全屏也可直接横屏游玩/)).toBeTruthy();
    });

    // Exit game button is in a separate section and works independently
    fireEvent.click(screen.getByTestId('mobile-menu-lobby-btn'));
    expect(onBackToLobby).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: '手机菜单' })).toBeNull();
  });

  it('preserves child component state without remounting across fullscreenchange and orientation resize', () => {
    setViewport(852, 393);
    const mountCount = vi.fn();

    function StatefulTable() {
      const [picked, setPicked] = useState(0);
      useEffect(() => {
        mountCount();
      }, []);
      return (
        <button type="button" data-testid="pick-counter" onClick={() => setPicked((n) => n + 1)}>
          已选:{picked}
        </button>
      );
    }

    render(
      <MobileLandscapeShell>
        <StatefulTable />
      </MobileLandscapeShell>,
    );

    fireEvent.click(screen.getByTestId('pick-counter'));
    expect(screen.getByTestId('pick-counter').textContent).toBe('已选:1');
    expect(mountCount).toHaveBeenCalledTimes(1);

    // Simulate fullscreenchange + orientation change + return to landscape
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.documentElement });
    fireEvent(document, new Event('fullscreenchange'));
    setViewport(393, 852);
    fireEvent(window, new Event('resize'));
    setViewport(852, 393);
    fireEvent(window, new Event('resize'));
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    fireEvent(document, new Event('fullscreenchange'));

    // Child was NEVER unmounted and kept its local selection state
    expect(mountCount).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('pick-counter').textContent).toBe('已选:1');
  });
});

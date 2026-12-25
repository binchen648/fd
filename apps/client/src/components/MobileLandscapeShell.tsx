import { useCallback, useEffect, useState, type ReactNode } from 'react';
import './mobile-landscape.css';

const MOBILE_SHORT_EDGE_MAX = 560;
const BASE_STAGE_WIDTH = 1120;
const BASE_STAGE_HEIGHT = 630;

export interface MobileViewportLayout {
  isMobileViewport: boolean;
  isPortrait: boolean;
  isScaledLandscape: boolean;
  scale: number;
  stageWidth: number;
  stageHeight: number;
}

export function computeMobileViewportLayout(width: number, height: number): MobileViewportLayout {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const shortEdge = Math.min(safeW, safeH);
  const isMobileViewport = shortEdge <= MOBILE_SHORT_EDGE_MAX;
  const isPortrait = isMobileViewport && safeH > safeW;
  const isScaledLandscape = isMobileViewport && safeW >= safeH && (safeW < BASE_STAGE_WIDTH || safeH < BASE_STAGE_HEIGHT);

  if (!isScaledLandscape) {
    return {
      isMobileViewport,
      isPortrait,
      isScaledLandscape: false,
      scale: 1,
      stageWidth: safeW,
      stageHeight: safeH,
    };
  }

  const scale = Math.min(safeW / BASE_STAGE_WIDTH, safeH / BASE_STAGE_HEIGHT, 1);
  return {
    isMobileViewport: true,
    isPortrait: false,
    isScaledLandscape: true,
    scale,
    stageWidth: Math.round(safeW / scale),
    stageHeight: Math.round(safeH / scale),
  };
}

function readViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1280, height: 720 };
  const vv = window.visualViewport;
  return {
    width: vv?.width ?? window.innerWidth,
    height: vv?.height ?? window.innerHeight,
  };
}

type OrientationWithLock = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'any') => Promise<void>;
  unlock?: () => void;
};

export function MobileLandscapeShell({ children }: { children: ReactNode }) {
  const [size, setSize] = useState(readViewportSize);
  const [dismissedPortrait, setDismissedPortrait] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [lockHint, setLockHint] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setSize(readViewportSize());
    const syncFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      sync();
      window.setTimeout(sync, 120);
    };
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.visualViewport?.addEventListener('resize', sync);
    document.addEventListener('fullscreenchange', syncFs);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.visualViewport?.removeEventListener('resize', sync);
      document.removeEventListener('fullscreenchange', syncFs);
    };
  }, []);

  const layout = computeMobileViewportLayout(size.width, size.height);

  useEffect(() => {
    if (!layout.isPortrait && lockHint) {
      setLockHint(null);
    }
  }, [layout.isPortrait, lockHint]);

  const enterLandscapeFullscreen = useCallback(async () => {
    setLockHint(null);
    const root = document.documentElement;
    let locked = false;
    try {
      if (!document.fullscreenElement && typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen();
      }
    } catch {
      // Fullscreen may be unsupported on iOS Safari; continue attempting orientation lock.
    }
    try {
      const orientation = window.screen?.orientation as OrientationWithLock | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
        locked = true;
      }
    } catch {
      // iOS Safari / embedded browsers reject programmatic orientation lock.
    }
    if (!locked && readViewportSize().height > readViewportSize().width) {
      setLockHint('当前浏览器不支持自动锁横屏，请关闭手机「竖排方向锁定」后手动横置手机。');
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore exit failures.
      }
      return;
    }
    await enterLandscapeFullscreen();
  }, [enterLandscapeFullscreen]);

  // Desktop / tablet: render children directly with zero wrapper overhead.
  if (!layout.isMobileViewport) {
    return <>{children}</>;
  }

  const stageStyle = layout.isScaledLandscape
    ? {
        width: `${layout.stageWidth}px`,
        height: `${layout.stageHeight}px`,
        transform: `scale(${layout.scale})`,
      }
    : {
        width: '100%',
        height: '100%',
      };

  return (
    <div
      className="fd-mobile-viewport"
      data-mobile-viewport="true"
      data-mobile-touch={layout.isMobileViewport ? 'true' : undefined}
    >
      <div
        className="fd-mobile-stage"
        data-mobile-scaled={layout.isScaledLandscape ? 'true' : 'false'}
        data-mobile-scale={String(layout.scale)}
        style={stageStyle}
      >
        {children}
      </div>

      {!layout.isPortrait && (
        <button
          type="button"
          className="fd-mobile-fs-btn"
          aria-label={isFullscreen ? '退出全屏' : '进入横屏全屏'}
          onClick={() => void toggleFullscreen()}
        >
          {isFullscreen ? '✕ 退出全屏' : '⛶ 横屏全屏'}
        </button>
      )}

      {layout.isPortrait && !dismissedPortrait && (
        <div
          className="fd-mobile-rotate-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="横屏游玩提示"
        >
          <div className="fd-mobile-rotate-card">
            <svg className="fd-mobile-rotate-icon" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <rect x="20" y="8" width="24" height="48" rx="4" stroke="currentColor" strokeWidth="2.5" />
              <line x1="28" y1="49" x2="36" y2="49" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M12 24C9 31 11 40 17 45" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M11 29L12 23L17 26" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h2 className="fd-mobile-rotate-title">请将手机横屏游玩</h2>
            <p className="fd-mobile-rotate-desc">
              Fate/Domination 七人圣杯牌桌专为横屏设计，横向握持手机即可完整显示战场、手牌与技能区。
            </p>
            {lockHint ? <p className="fd-mobile-rotate-hint">{lockHint}</p> : null}
            <div className="fd-mobile-rotate-actions">
              <button
                type="button"
                className="fd-mobile-rotate-primary"
                onClick={() => void enterLandscapeFullscreen()}
              >
                进入全屏横屏
              </button>
              <button
                type="button"
                className="fd-mobile-rotate-secondary"
                onClick={() => setDismissedPortrait(true)}
              >
                暂时竖屏查看
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

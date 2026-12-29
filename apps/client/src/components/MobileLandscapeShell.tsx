import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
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

export interface MobileMenuTableActions {
  reduceMotion?: boolean;
  systemReduceMotion?: boolean;
  onToggleReduceMotion?: () => void;
  rulesHref?: string;
  onBackToLobby?: () => void;
  onDissolveRoom?: () => void;
}

export interface MobileViewportContextValue extends MobileViewportLayout {
  viewportWidth: number;
  viewportHeight: number;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  fullscreenHint: string | null;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  toggleFullscreen: () => Promise<void>;
  enterLandscapeFullscreen: () => Promise<void>;
  overlayRoot: HTMLDivElement | null;
  registerTableMenuActions: (actions: MobileMenuTableActions | null) => void;
  /** P2-A: True when an in-match table opts into 1:1 native responsive mobile layout (no transform: scale). */
  nativeMobileTable: boolean;
  registerNativeMobileTable: (active: boolean) => void;
  /** P2-A: True when portrait mode has an active actionable response/decision overlay (suppresses rotate blocker). */
  portraitActionable: boolean;
  registerPortraitActionable: (active: boolean) => void;
}

const DEFAULT_MOBILE_VIEWPORT_CONTEXT: MobileViewportContextValue = {
  isMobileViewport: false,
  isPortrait: false,
  isScaledLandscape: false,
  scale: 1,
  stageWidth: 1280,
  stageHeight: 720,
  viewportWidth: 1280,
  viewportHeight: 720,
  isFullscreen: false,
  fullscreenSupported: false,
  fullscreenHint: null,
  menuOpen: false,
  setMenuOpen: () => {},
  toggleFullscreen: async () => {},
  enterLandscapeFullscreen: async () => {},
  overlayRoot: null,
  registerTableMenuActions: () => {},
  nativeMobileTable: false,
  registerNativeMobileTable: () => {},
  portraitActionable: false,
  registerPortraitActionable: () => {},
};

const MobileViewportContext = createContext<MobileViewportContextValue>(DEFAULT_MOBILE_VIEWPORT_CONTEXT);

export function useMobileViewport(): MobileViewportContextValue {
  return useContext(MobileViewportContext);
}

/**
 * Renders true 1:1 viewport UI inside the sibling MobileOverlayRoot (outside `.fd-mobile-stage` transform: scale).
 * Returns null on desktop viewports or before the overlay root mounts.
 */
export function MobileOverlayPortal({ children }: { children: ReactNode }) {
  const { isMobileViewport, overlayRoot } = useMobileViewport();
  if (!isMobileViewport || !overlayRoot) return null;
  return createPortal(children, overlayRoot);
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
  const [isFullscreen, setIsFullscreen] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );
  const [fullscreenHint, setFullscreenHint] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [overlayRoot, setOverlayRoot] = useState<HTMLDivElement | null>(null);
  const [tableMenuActions, setTableMenuActions] = useState<MobileMenuTableActions | null>(null);
  const [nativeMobileTable, setNativeMobileTable] = useState(false);
  const [portraitActionable, setPortraitActionable] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const menuCloseRef = useRef<HTMLButtonElement | null>(null);
  const menuSheetRef = useRef<HTMLDivElement | null>(null);
  const prevMenuOpenRef = useRef(false);

  const fullscreenSupported =
    typeof document !== 'undefined' &&
    typeof document.documentElement?.requestFullscreen === 'function';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let fsTimer: number | null = null;
    const sync = () => setSize(readViewportSize());
    const syncFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      sync();
      if (fsTimer !== null) window.clearTimeout(fsTimer);
      fsTimer = window.setTimeout(() => {
        fsTimer = null;
        sync();
      }, 120);
    };
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.visualViewport?.addEventListener('resize', sync);
    document.addEventListener('fullscreenchange', syncFs);
    return () => {
      if (fsTimer !== null) window.clearTimeout(fsTimer);
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.visualViewport?.removeEventListener('resize', sync);
      document.removeEventListener('fullscreenchange', syncFs);
    };
  }, []);

  const layout = computeMobileViewportLayout(size.width, size.height);

  useEffect(() => {
    if (!layout.isPortrait && fullscreenHint && fullscreenHint.includes('竖排方向锁定')) {
      setFullscreenHint(null);
    }
  }, [layout.isPortrait, fullscreenHint]);

  useEffect(() => {
    if (menuOpen) {
      menuCloseRef.current?.focus({ preventScroll: true });
    } else if (prevMenuOpenRef.current) {
      menuTriggerRef.current?.focus({ preventScroll: true });
    }
    prevMenuOpenRef.current = menuOpen;
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        setMenuOpen(false);
      } else if (e.key === 'Tab' && menuSheetRef.current) {
        const controls = menuSheetRef.current.querySelectorAll<HTMLElement>(
          'button:enabled, a[href], select:enabled, input:enabled, [tabindex="0"]:not(:disabled)',
        );
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (first && last && e.target === (e.shiftKey ? first : last)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const enterLandscapeFullscreen = useCallback(async () => {
    setFullscreenHint(null);
    const root = document.documentElement;
    let enteredFs = Boolean(document.fullscreenElement);
    let locked = false;
    try {
      if (!enteredFs && typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen();
        enteredFs = true;
      }
    } catch {
      // Fullscreen may be unsupported or rejected on iOS Safari; never block play.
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
    const current = readViewportSize();
    if (!locked && current.height > current.width) {
      setFullscreenHint('当前浏览器不支持自动锁横屏，请关闭手机「竖排方向锁定」后手动横置手机。');
    } else if (!enteredFs) {
      setFullscreenHint('当前浏览器不支持或拒绝了全屏，无需全屏也可直接横屏游玩。');
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      setFullscreenHint(null);
      try {
        await document.exitFullscreen();
      } catch {
        setFullscreenHint('退出全屏失败，可通过系统手势退出全屏。');
      }
      return;
    }
    await enterLandscapeFullscreen();
  }, [enterLandscapeFullscreen]);

  const registerTableMenuActions = useCallback((actions: MobileMenuTableActions | null) => {
    setTableMenuActions(actions);
  }, []);

  const registerNativeMobileTable = useCallback((active: boolean) => {
    setNativeMobileTable(active);
  }, []);

  const registerPortraitActionable = useCallback((active: boolean) => {
    setPortraitActionable(active);
  }, []);

  const effectiveScaledLandscape = layout.isScaledLandscape && !nativeMobileTable;
  const effectiveScale = effectiveScaledLandscape ? layout.scale : 1;
  const effectiveStageWidth = effectiveScaledLandscape ? layout.stageWidth : Math.max(1, Math.round(size.width));
  const effectiveStageHeight = effectiveScaledLandscape ? layout.stageHeight : Math.max(1, Math.round(size.height));

  const contextValue = useMemo<MobileViewportContextValue>(
    () => ({
      ...layout,
      isScaledLandscape: effectiveScaledLandscape,
      scale: effectiveScale,
      stageWidth: effectiveStageWidth,
      stageHeight: effectiveStageHeight,
      viewportWidth: Math.max(1, Math.round(size.width)),
      viewportHeight: Math.max(1, Math.round(size.height)),
      isFullscreen,
      fullscreenSupported,
      fullscreenHint,
      menuOpen,
      setMenuOpen,
      toggleFullscreen,
      enterLandscapeFullscreen,
      overlayRoot,
      registerTableMenuActions,
      nativeMobileTable,
      registerNativeMobileTable,
      portraitActionable,
      registerPortraitActionable,
    }),
    [
      layout,
      effectiveScaledLandscape,
      effectiveScale,
      effectiveStageWidth,
      effectiveStageHeight,
      size.width,
      size.height,
      isFullscreen,
      fullscreenSupported,
      fullscreenHint,
      menuOpen,
      toggleFullscreen,
      enterLandscapeFullscreen,
      overlayRoot,
      registerTableMenuActions,
      nativeMobileTable,
      registerNativeMobileTable,
      portraitActionable,
      registerPortraitActionable,
    ],
  );

  // Desktop / tablet: render children directly with zero wrapper overhead.
  if (!layout.isMobileViewport) {
    return (
      <MobileViewportContext.Provider value={contextValue}>
        {children}
      </MobileViewportContext.Provider>
    );
  }

  const stageStyle = effectiveScaledLandscape
    ? {
        width: `${effectiveStageWidth}px`,
        height: `${effectiveStageHeight}px`,
        transform: `scale(${effectiveScale})`,
      }
    : {
        width: '100%',
        height: '100%',
      };

  const showMenuTrigger = !layout.isPortrait || dismissedPortrait || portraitActionable;

  return (
    <MobileViewportContext.Provider value={contextValue}>
      <div
        className="fd-mobile-viewport"
        data-mobile-viewport="true"
        data-mobile-touch="true"
        data-mobile-native-table={nativeMobileTable ? 'true' : 'false'}
        style={{
          width: `${contextValue.viewportWidth}px`,
          height: `${contextValue.viewportHeight}px`,
        }}
      >
        <div
          className="fd-mobile-stage"
          data-mobile-scaled={effectiveScaledLandscape ? 'true' : 'false'}
          data-mobile-scale={String(effectiveScale)}
          data-mobile-native-table={nativeMobileTable ? 'true' : 'false'}
          style={stageStyle}
        >
          {children}
        </div>

        {/* Unified true-viewport (1:1 CSS px) overlay root, sibling of scaled stage */}
        <div
          ref={setOverlayRoot}
          className="fd-mobile-overlay-root"
          data-mobile-overlay-root="true"
        >
          {showMenuTrigger && (
            <button
              ref={menuTriggerRef}
              type="button"
              className={`fd-mobile-menu-trigger ${menuOpen ? 'is-open' : ''}`}
              data-testid="mobile-menu-trigger"
              aria-label="打开手机菜单"
              aria-expanded={menuOpen}
              aria-haspopup="dialog"
              onClick={() => setMenuOpen((open) => !open)}
            >
              ⋯
            </button>
          )}

          {menuOpen && (
            <div
              className="fd-mobile-menu-backdrop"
              data-testid="mobile-menu-backdrop"
              onClick={(e) => {
                if (e.target === e.currentTarget) setMenuOpen(false);
              }}
            >
              <div
                ref={menuSheetRef}
                className="fd-mobile-menu-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="手机菜单"
              >
                <div className="fd-mobile-menu-sheet__head">
                  <strong>显示与对局菜单</strong>
                  <button
                    ref={menuCloseRef}
                    type="button"
                    className="fd-mobile-menu-close"
                    data-testid="mobile-menu-close"
                    aria-label="关闭手机菜单"
                    onClick={() => setMenuOpen(false)}
                  >
                    ✕
                  </button>
                </div>

                <div className="fd-mobile-menu-section" aria-label="显示与全屏">
                  <div className="fd-mobile-menu-section__title">显示与全屏</div>
                  <div className="fd-mobile-menu-actions">
                    <button
                      type="button"
                      className="fd-mobile-menu-btn is-primary"
                      data-testid="mobile-menu-fullscreen-btn"
                      aria-label={isFullscreen ? '退出全屏' : '进入横屏全屏'}
                      onClick={() => void toggleFullscreen()}
                    >
                      {isFullscreen ? '退出全屏' : '进入横屏全屏'}
                    </button>
                    {tableMenuActions?.onToggleReduceMotion && (
                      <button
                        type="button"
                        className={`fd-mobile-menu-btn ${tableMenuActions.reduceMotion ? 'is-active' : ''}`}
                        data-testid="mobile-menu-reduce-motion-btn"
                        disabled={tableMenuActions.systemReduceMotion}
                        onClick={() => tableMenuActions.onToggleReduceMotion?.()}
                      >
                        {tableMenuActions.reduceMotion ? '已开启减少动态' : '开启减少动态'}
                      </button>
                    )}
                    <a
                      className="fd-mobile-menu-btn"
                      href={tableMenuActions?.rulesHref ?? '?rules=flow'}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      规则说明 ↗
                    </a>
                  </div>
                  {fullscreenHint && (
                    <p className="fd-mobile-menu-hint" role="status">
                      {fullscreenHint}
                    </p>
                  )}
                </div>

                {(tableMenuActions?.onBackToLobby || tableMenuActions?.onDissolveRoom) && (
                  <div className="fd-mobile-menu-section is-separated" aria-label="退出对局">
                    <div className="fd-mobile-menu-section__title">对局与退出（与退出全屏独立）</div>
                    <div className="fd-mobile-menu-actions">
                      {tableMenuActions.onBackToLobby && (
                        <button
                          type="button"
                          className="fd-mobile-menu-btn"
                          data-testid="mobile-menu-lobby-btn"
                          onClick={() => {
                            setMenuOpen(false);
                            tableMenuActions.onBackToLobby?.();
                          }}
                        >
                          返回大厅
                        </button>
                      )}
                      {tableMenuActions.onDissolveRoom && (
                        <button
                          type="button"
                          className="fd-mobile-menu-btn is-danger"
                          data-testid="mobile-menu-dissolve-btn"
                          onClick={() => {
                            setMenuOpen(false);
                            tableMenuActions.onDissolveRoom?.();
                          }}
                        >
                          解散房间
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {layout.isPortrait && !dismissedPortrait && !portraitActionable && (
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
                Fate/Domination 七人圣杯牌桌专为横屏设计，横向握持手机即可完整显示战场、手牌与技能区；不支持全屏的浏览器也可直接横屏游玩。
              </p>
              {fullscreenHint ? <p className="fd-mobile-rotate-hint">{fullscreenHint}</p> : null}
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
    </MobileViewportContext.Provider>
  );
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMobileViewport } from '../components/MobileLandscapeShell';
import {
  getTutorialStepBody,
  type TutorialStepDefinition,
} from './tutorial-steps';
import './tutorial-overlay.css';

export interface TutorialSpotlightOverlayProps {
  readonly step: TutorialStepDefinition;
  readonly guardrailHint: string | null;
  readonly scene2Loading: boolean;
  readonly onManualNext: () => void;
  readonly onResetStepView: () => void;
  readonly onSkipTutorial: () => void;
  readonly onReplayTutorial: () => void;
}

interface RectBox {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

function findSpotlightTarget(selectors: readonly string[]): HTMLElement | null {
  for (const sel of selectors) {
    try {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) return el;
      }
    } catch {
      // Ignore invalid selectors defensively
    }
  }
  return null;
}

function isBlockingModalOrInspectorOpen(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.querySelector('[role="dialog"]:not([data-tutorial-dialog="true"])')) return true;
  if (document.querySelector('.fd-mobile-menu, .v3-inspector-backdrop')) return true;
  return false;
}

function computeBubblePosition(
  target: RectBox | null,
  vpW: number,
  vpH: number,
  isMobile: boolean,
): React.CSSProperties {
  const cardW = Math.min(isMobile ? 330 : 390, vpW - 24);
  if (!target) {
    return {
      left: `${Math.max(12, Math.round((vpW - cardW) / 2))}px`,
      top: isMobile ? '54px' : '118px',
    };
  }
  const spaceBelow = vpH - (target.top + target.height);

  // 1. Bottom-dock targets (hand / skills / action buttons): anchor in the upper battlefield zone
  //    so the card NEVER covers hand-card face-up/face-down popovers or skill menus.
  if (target.top > vpH * 0.45) {
    return {
      left: `${Math.max(12, Math.round((vpW - cardW) / 2))}px`,
      top: isMobile ? '52px' : '116px',
    };
  }

  // 2. If there is generous vertical room below the target, place directly below it
  if (spaceBelow >= 210) {
    const left = Math.max(12, Math.min(vpW - cardW - 12, Math.round(target.left)));
    return {
      left: `${left}px`,
      top: `${Math.max(58, Math.round(target.top + target.height + 10))}px`,
    };
  }

  // 3. Compact landscape / tall battlefield targets: dock on the opposite horizontal side of the target
  //    so the highlighted target's buttons remain 100% unobstructed and tappable.
  const targetCenterX = target.left + target.width / 2;
  const placeOnRight = targetCenterX < vpW / 2;
  return {
    left: placeOnRight ? `${Math.max(12, vpW - cardW - 12)}px` : '12px',
    top: isMobile ? '52px' : '116px',
    width: `${cardW}px`,
  };
}

export const TutorialSpotlightOverlay: React.FC<TutorialSpotlightOverlayProps> = ({
  step,
  guardrailHint,
  scene2Loading,
  onManualNext,
  onResetStepView,
  onSkipTutorial,
  onReplayTutorial,
}) => {
  const mobile = useMobileViewport();
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [yieldedToModal, setYieldedToModal] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [vpSize, setVpSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const rafRef = useRef<number | null>(null);

  const measureTarget = useCallback(
    (scrollIfRequested: boolean) => {
      if (typeof window === 'undefined') return;
      const w = Math.round(window.visualViewport?.width ?? window.innerWidth);
      const h = Math.round(window.visualViewport?.height ?? window.innerHeight);
      setVpSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      const modalOpen = isBlockingModalOrInspectorOpen();
      setYieldedToModal((prev) => (prev === modalOpen ? prev : modalOpen));

      if (step.targetSelectors.length === 0) {
        setTargetRect((prev) => (prev === null ? prev : null));
        return;
      }

      const el = findSpotlightTarget(step.targetSelectors);
      if (!el) {
        setTargetRect((prev) => (prev === null ? prev : null));
        return;
      }
      if (scrollIfRequested && step.scrollTargetIntoView && typeof el.scrollIntoView === 'function') {
        try {
          el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' as ScrollBehavior });
        } catch {
          el.scrollIntoView();
        }
      }
      const r = el.getBoundingClientRect();
      const pad = 4;
      const next: RectBox = {
        top: Math.round(Math.max(0, r.top - pad)),
        left: Math.round(Math.max(0, r.left - pad)),
        width: Math.round(Math.min(w, r.width + pad * 2)),
        height: Math.round(Math.min(h, r.height + pad * 2)),
      };
      setTargetRect((prev) =>
        prev &&
        prev.top === next.top &&
        prev.left === next.left &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next,
      );
    },
    [step],
  );

  const scheduleMeasure = useCallback(
    (scrollIfRequested = false) => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        measureTarget(scrollIfRequested);
      });
    },
    [measureTarget],
  );

  useEffect(() => {
    setConfirmSkip(false);
    measureTarget(true);
    // Re-measure after short animation settle
    const settleTimer = window.setTimeout(() => scheduleMeasure(false), 180);

    const onResizeOrScroll = () => scheduleMeasure(false);
    window.addEventListener('resize', onResizeOrScroll, { passive: true });
    window.addEventListener('scroll', onResizeOrScroll, { capture: true, passive: true });
    window.visualViewport?.addEventListener('resize', onResizeOrScroll);

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => scheduleMeasure(false))
        : null;
    if (ro && document.body) ro.observe(document.body);

    const mo =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            const modalOpen = isBlockingModalOrInspectorOpen();
            setYieldedToModal((prev) => (prev === modalOpen ? prev : modalOpen));
            scheduleMeasure(false);
          })
        : null;
    if (mo && document.body) {
      mo.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['role', 'class', 'aria-modal'],
      });
    }

    return () => {
      window.clearTimeout(settleTimer);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
      window.visualViewport?.removeEventListener('resize', onResizeOrScroll);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [step.id, measureTarget, scheduleMeasure]);

  const portalHost = mobile.overlayRoot ?? (typeof document !== 'undefined' ? document.body : null);
  if (!portalHost) return null;

  // Yield completely when V3CardInspector / Mobile Menu / TableDialog is open so we never cover modals or their 44x44 close button
  if (yieldedToModal) {
    return null;
  }

  const bodyText = getTutorialStepBody(step, mobile.isMobileViewport);

  // Intermission full-screen smooth transition card (between Scene 1 and Scene 2)
  if (step.scene === 'intermission') {
    return createPortal(
      <div
        className="fd-tutorial-intermission-backdrop"
        data-testid="tutorial-intermission"
        role="dialog"
        aria-modal="true"
        data-tutorial-dialog="true"
        aria-label="教学幕间转场"
      >
        <div className="fd-tutorial-intermission-card">
          <span className="fd-tutorial-card__badge">{step.badge}</span>
          <h2 className="fd-tutorial-card__title">{step.title}</h2>
          <p className="fd-tutorial-card__body">{bodyText}</p>
          <div className="fd-tutorial-card__actions">
            <button
              type="button"
              className="fd-tutorial-btn"
              data-testid="tutorial-skip-btn"
              onClick={onSkipTutorial}
            >
              跳过教学
            </button>
            <button
              type="button"
              className="fd-tutorial-btn is-primary"
              data-testid="tutorial-intermission-next"
              disabled={scene2Loading}
              onClick={onManualNext}
            >
              {scene2Loading ? '正在准备第 11 天高潮局势…' : step.manualNextLabel}
            </button>
          </div>
        </div>
      </div>,
      portalHost,
    );
  }

  // Step 2.6: Compact bottom celebration card that NEVER covers the official match_end winner banner
  if (step.compactDock) {
    return createPortal(
      <div className="fd-tutorial-layer" data-testid="tutorial-overlay">
        <div
          className="fd-tutorial-card is-compact-dock"
          data-testid="tutorial-victory-dock"
          role="region"
          aria-label="新手教学通关贺卡"
        >
          <span className="fd-tutorial-card__badge">{step.badge}</span>
          <h2 className="fd-tutorial-card__title">{step.title}</h2>
          <p className="fd-tutorial-card__body">{bodyText}</p>
          <div className="fd-tutorial-card__actions">
            <button
              type="button"
              className="fd-tutorial-btn"
              data-testid="tutorial-replay-btn"
              onClick={onReplayTutorial}
            >
              再玩一次教学
            </button>
            <button
              type="button"
              className="fd-tutorial-btn is-primary"
              data-testid="tutorial-finish-lobby-btn"
              onClick={onSkipTutorial}
            >
              进入实战大厅
            </button>
          </div>
        </div>
      </div>,
      portalHost,
    );
  }

  // 4-rectangle scrim cutout around targetRect (inside cutout stays natively clickable)
  const showScrim = Boolean(targetRect && step.manualNextLabel);
  const bubbleStyle = computeBubblePosition(targetRect, vpSize.w, vpSize.h, mobile.isMobileViewport);

  return createPortal(
    <div
      className="fd-tutorial-layer"
      data-testid="tutorial-overlay"
      data-tutorial-step={step.id}
    >
      {showScrim && targetRect && (
        <>
          <div
            className="fd-tutorial-scrim"
            style={{ top: 0, left: 0, width: '100vw', height: `${targetRect.top}px` }}
          />
          <div
            className="fd-tutorial-scrim"
            style={{
              top: `${targetRect.top}px`,
              left: 0,
              width: `${targetRect.left}px`,
              height: `${targetRect.height}px`,
            }}
          />
          <div
            className="fd-tutorial-scrim"
            style={{
              top: `${targetRect.top}px`,
              left: `${targetRect.left + targetRect.width}px`,
              width: `${Math.max(0, vpSize.w - (targetRect.left + targetRect.width))}px`,
              height: `${targetRect.height}px`,
            }}
          />
          <div
            className="fd-tutorial-scrim"
            style={{
              top: `${targetRect.top + targetRect.height}px`,
              left: 0,
              width: '100vw',
              height: `${Math.max(0, vpSize.h - (targetRect.top + targetRect.height))}px`,
            }}
          />
        </>
      )}

      {targetRect && (
        <div
          className="fd-tutorial-highlight-ring"
          data-testid="tutorial-highlight-ring"
          style={{
            top: `${targetRect.top}px`,
            left: `${targetRect.left}px`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
          }}
        />
      )}

      <section
        className="fd-tutorial-card"
        data-testid="tutorial-step-card"
        style={bubbleStyle}
        aria-label={`新手教学：${step.title}`}
      >
        <div className="fd-tutorial-card__content">
          <span className="fd-tutorial-card__badge">{step.badge}</span>
          <h2 className="fd-tutorial-card__title">{step.title}</h2>
          <p className="fd-tutorial-card__body">{bodyText}</p>
          {guardrailHint && (
            <div className="fd-tutorial-card__guardrail" data-testid="tutorial-guardrail-hint" role="status">
              {guardrailHint}
            </div>
          )}
        </div>
        <div className="fd-tutorial-card__footer">
          {step.manualNextLabel && (
            <div className="fd-tutorial-card__primary-row">
              <button
                type="button"
                className="fd-tutorial-btn is-primary"
                data-testid="tutorial-next-btn"
                onClick={onManualNext}
              >
                {step.manualNextLabel}
              </button>
            </div>
          )}
          <div className="fd-tutorial-card__util-actions">
            <button
              type="button"
              className="fd-tutorial-pill-btn"
              data-testid="tutorial-reset-step-btn"
              onClick={() => {
                onResetStepView();
                measureTarget(true);
              }}
            >
              重置本步
            </button>
            {confirmSkip ? (
              <div className="fd-tutorial-confirm-bar" role="group" aria-label="确认跳过教学">
                <span>确认退出？</span>
                <button
                  type="button"
                  className="fd-tutorial-pill-btn"
                  data-testid="tutorial-skip-confirm-btn"
                  onClick={onSkipTutorial}
                >
                  退出
                </button>
                <button
                  type="button"
                  className="fd-tutorial-pill-btn"
                  onClick={() => setConfirmSkip(false)}
                >
                  继续
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="fd-tutorial-pill-btn"
                data-testid="tutorial-skip-btn"
                onClick={() => setConfirmSkip(true)}
              >
                跳过教学
              </button>
            )}
          </div>
        </div>
      </section>
    </div>,
    portalHost,
  );
};

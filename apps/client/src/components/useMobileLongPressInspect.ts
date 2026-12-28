import { useCallback, useEffect, useRef } from 'react';

export const MOBILE_LONG_PRESS_MS = 450;
export const MOBILE_LONG_PRESS_MOVE_TOLERANCE_PX = 10;

interface ActivePress<T> {
  pointerId: number;
  startX: number;
  startY: number;
  payload: T;
  timerId: number;
}

export interface MobileLongPressController<T> {
  /** Attach to onPointerDown on a touchable card element. */
  handlePointerDown: (event: React.PointerEvent<HTMLElement>, payload: T) => void;
  /** Attach to onPointerMove on a touchable card element. */
  handlePointerMove: (event: React.PointerEvent<HTMLElement>) => void;
  /** Attach to onPointerUp on a touchable card element. */
  handlePointerUp: (event: React.PointerEvent<HTMLElement>) => void;
  /** Attach to onPointerCancel on a touchable card element. */
  handlePointerCancel: (event: React.PointerEvent<HTMLElement>) => void;
  /** Cancel any in-flight long-press timer immediately. */
  cancel: () => void;
  /**
   * Call at the top of onClick: returns true (and clears the flag) when the click
   * immediately follows a completed long-press and MUST be suppressed.
   */
  consumeSuppressedClick: () => boolean;
}

/**
 * P1 safe long-press-to-inspect hook for mobile viewports.
 * - Only active when `enabled` is true (desktop is completely untouched).
 * - Fires `onInspect(payload)` after 450ms of single-pointer hold without >10px drift.
 * - Cancels on pointer move (>10px), multi-touch (>=2 active pointers), pointercancel,
 *   window scroll/resize/orientationchange, or unmount.
 * - Suppresses the synthesized trailing `click` after a successful long-press so
 *   releasing the finger never triggers staging, playing, or target selection.
 */
export function useMobileLongPressInspect<T>({
  enabled,
  onInspect,
  delayMs = MOBILE_LONG_PRESS_MS,
  moveTolerancePx = MOBILE_LONG_PRESS_MOVE_TOLERANCE_PX,
}: {
  enabled: boolean;
  onInspect: (payload: T) => void;
  delayMs?: number;
  moveTolerancePx?: number;
}): MobileLongPressController<T> {
  const activePressRef = useRef<ActivePress<T> | null>(null);
  const activePointerIdsRef = useRef<Set<number>>(new Set());
  /**
   * Gesture-bound click suppression: armed when a long-press fires and stays armed
   * regardless of how long the user keeps holding the finger down, until either
   * (a) the trailing synthesized click is consumed, or (b) a new independent pointerdown starts.
   */
  const suppressNextClickRef = useRef<boolean>(false);
  const onInspectRef = useRef(onInspect);
  onInspectRef.current = onInspect;

  const cancel = useCallback(() => {
    const active = activePressRef.current;
    if (active !== null) {
      window.clearTimeout(active.timerId);
      activePressRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      cancel();
      activePointerIdsRef.current.clear();
      suppressNextClickRef.current = false;
      return undefined;
    }
    const handleAbort = () => {
      cancel();
      activePointerIdsRef.current.clear();
    };
    window.addEventListener('scroll', handleAbort, { capture: true, passive: true });
    window.addEventListener('resize', handleAbort, { passive: true });
    window.addEventListener('orientationchange', handleAbort, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleAbort, { capture: true });
      window.removeEventListener('resize', handleAbort);
      window.removeEventListener('orientationchange', handleAbort);
      handleAbort();
    };
  }, [enabled, cancel]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLElement>, payload: T) => {
      if (!enabled) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      // Starting a brand-new pointer gesture clears any unconsumed click-suppression
      // flag left over from a prior long-press (e.g. when the inspector backdrop
      // covered the card before pointerup so no trailing click was synthesized).
      suppressNextClickRef.current = false;
      activePointerIdsRef.current.add(event.pointerId);
      // Multi-touch (pinch/two-finger gesture) must immediately abort long-press
      if (activePointerIdsRef.current.size > 1) {
        cancel();
        return;
      }
      cancel();
      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      const timerId = window.setTimeout(() => {
        if (activePressRef.current?.pointerId !== pointerId) return;
        activePressRef.current = null;
        suppressNextClickRef.current = true;
        onInspectRef.current(payload);
      }, delayMs);
      activePressRef.current = { pointerId, startX, startY, payload, timerId };
    },
    [enabled, delayMs, cancel],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      const active = activePressRef.current;
      if (!active || active.pointerId !== event.pointerId) return;
      const dx = event.clientX - active.startX;
      const dy = event.clientY - active.startY;
      if (dx * dx + dy * dy > moveTolerancePx * moveTolerancePx) {
        cancel();
      }
    },
    [moveTolerancePx, cancel],
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      activePointerIdsRef.current.delete(event.pointerId);
      if (activePressRef.current?.pointerId === event.pointerId) {
        cancel();
      }
    },
    [cancel],
  );

  const handlePointerCancel = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      activePointerIdsRef.current.delete(event.pointerId);
      cancel();
    },
    [cancel],
  );

  const consumeSuppressedClick = useCallback(() => {
    if (!suppressNextClickRef.current) return false;
    suppressNextClickRef.current = false;
    return true;
  }, []);

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    cancel,
    consumeSuppressedClick,
  };
}

import { useEffect, useRef, useState } from 'react';
import { animationManager, type AnimationManager } from './AnimationManager';

import type {PresentedResourceCues} from '../presentation-queue';

/** Live balances are immediately correct. Only the ticker may start their feedback,
 * never roll backwards to replay an older balance while commands read the new one. */
export function V3PresentedResourceNumber({value,cue}:{value:number;cue?:PresentedResourceCues['MANA']}) {
  return <span key={cue?.id??'live'} className={'fd-vfx-rolling-num fd-live-resource'+(cue?' is-rolling-'+cue.trend:'')}
    data-authoritative-value={value}>{value}</span>;
}

/**
 * VFX-05: Lightweight in-place numeric rolling display.
 * - Purely visual interpolation toward Runtime's authoritative value.
 * - Immediately snaps when reduced-motion is active or speed === 0.
 * - Always exposes `data-authoritative-value` matching Runtime state.
 */
export function V3RollingNumber({
  value,
  className,
  manager = animationManager,
}: {
  value: number;
  className?: string;
  manager?: AnimationManager;
}) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const [trend, setTrend] = useState<'up' | 'down' | null>(null);
  const prevValueRef = useRef<number>(value);
  const rafRef = useRef<number | null>(null);
  const clearTrendTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const from = prevValueRef.current;
    prevValueRef.current = value;

    if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (clearTrendTimerRef.current !== null) {
      clearTimeout(clearTrendTimerRef.current);
      clearTrendTimerRef.current = null;
    }

    if (from === value) {
      setDisplayValue(value);
      return;
    }

    const direction = value > from ? 'up' : 'down';
    const settings = manager.getSettings();
    const shouldSkipMotion =
      manager.isOff() ||
      manager.isReducedMotion() ||
      typeof requestAnimationFrame !== 'function';

    if (shouldSkipMotion) {
      setDisplayValue(value);
      setTrend(null);
      return;
    }

    const durationMs = Math.max(120, Math.round(240 / Math.max(0.5, settings.speed)));
    const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    setTrend(direction);

    const step = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, elapsed / durationMs);
      // Ease-out cubic for crisp final snap
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(from + (value - from) * eased);
      setDisplayValue(current);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        setDisplayValue(value);
        clearTrendTimerRef.current = setTimeout(() => {
          setTrend(null);
          clearTrendTimerRef.current = null;
        }, 120);
      }
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (clearTrendTimerRef.current !== null) {
        clearTimeout(clearTrendTimerRef.current);
        clearTrendTimerRef.current = null;
      }
    };
  }, [value, manager]);

  const trendClass = trend === 'up' ? 'is-rolling-up' : trend === 'down' ? 'is-rolling-down' : '';
  const mergedClass = ['fd-vfx-rolling-num', trendClass, className ?? ''].filter(Boolean).join(' ');

  return (
    <span className={mergedClass} data-authoritative-value={value}>
      {displayValue}
    </span>
  );
}

import { useEffect, useState } from 'react';

/**
 * Tracks live FX timers / mounted FX instances so the playground (and tests)
 * can prove that unmounting releases every scheduled animation step.
 */
let activeTimers = 0;
let mountedInstances = 0;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function scheduleFx(fn: () => void, ms: number): () => void {
  activeTimers += 1;
  emit();
  let done = false;
  const id = setTimeout(() => {
    if (done) return;
    done = true;
    activeTimers -= 1;
    emit();
    fn();
  }, ms);
  return () => {
    if (done) return;
    done = true;
    clearTimeout(id);
    activeTimers -= 1;
    emit();
  };
}

export function registerFxInstance(): () => void {
  mountedInstances += 1;
  emit();
  return () => {
    mountedInstances -= 1;
    emit();
  };
}

export function getFxStats() {
  return { activeTimers, mountedInstances };
}

export function useFxStats() {
  const [stats, setStats] = useState(getFxStats);
  useEffect(() => {
    const l = () => setStats(getFxStats());
    listeners.add(l);
    l();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return stats;
}

export function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const get = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;
  const [reduced, setReduced] = useState(get);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = () => setReduced(mql.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

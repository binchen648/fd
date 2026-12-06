import { describe, expect, it } from 'vitest';
import {
  ACTIVATION_TOTAL_MS,
  FLIP_TOTAL_MS,
  REVEAL_TOTAL_MS,
  canTrigger,
  computeGlow,
  effectiveFace,
  nextPhase,
  phaseDuration,
  reducedStartPhase,
  type FxInputs,
} from './card-fx-state';

const base: FxInputs = {
  hovered: false,
  selected: false,
  disabled: false,
  skillReady: false,
  resolving: false,
  staged: 'none',
  face: 'front',
  canShowFront: true,
};

describe('card-fx-state', () => {
  it('keeps flip within 350–500ms and makes reveal a different, longer sequence', () => {
    expect(FLIP_TOTAL_MS).toBeGreaterThanOrEqual(350);
    expect(FLIP_TOTAL_MS).toBeLessThanOrEqual(500);
    expect(REVEAL_TOTAL_MS).toBeGreaterThan(FLIP_TOTAL_MS);
    expect(nextPhase('flip-out')).toEqual({ phase: 'flip-in', swapFace: true });
    expect(nextPhase('flip-in').phase).toBe('idle');
    expect(nextPhase('reveal-out')).toEqual({ phase: 'reveal-in', swapFace: true });
    expect(nextPhase('reveal-in').phase).toBe('reveal-shock');
  });

  it('runs activation through charge → activation → impact → settle', () => {
    const seq = ['charge'];
    let p = nextPhase('charge').phase;
    while (p !== 'idle') {
      seq.push(p);
      p = nextPhase(p).phase;
    }
    expect(seq).toEqual(['charge', 'activation', 'impact', 'settle']);
    expect(ACTIVATION_TOTAL_MS).toBeGreaterThan(0);
  });

  it('never lets hidden data or face-down staging force the front', () => {
    expect(effectiveFace({ face: 'front', staged: 'none', canShowFront: false })).toBe('back');
    expect(effectiveFace({ face: 'front', staged: 'face_down', canShowFront: true })).toBe('back');
    expect(effectiveFace({ face: 'front', staged: 'face_up', canShowFront: true })).toBe('front');
  });

  it('blocks activation while busy, disabled, resolving or face-down; never blocks rejection', () => {
    expect(canTrigger('activate', 'idle', base, 'front').ok).toBe(true);
    expect(canTrigger('activate', 'flip-out', base, 'front').ok).toBe(false);
    expect(canTrigger('activate', 'idle', { ...base, disabled: true }, 'front').ok).toBe(false);
    expect(canTrigger('activate', 'idle', { ...base, resolving: true }, 'front').ok).toBe(false);
    expect(canTrigger('activate', 'idle', base, 'back').ok).toBe(false);
    expect(canTrigger('reject', 'charge', { ...base, disabled: true }, 'back').ok).toBe(true);
  });

  it('computes independent glow layers; disabled suppresses hover; rejected shows danger only', () => {
    const idle = computeGlow('idle', base);
    const hover = computeGlow('idle', { ...base, hovered: true });
    const selected = computeGlow('idle', { ...base, selected: true });
    expect(hover.edge).toBeGreaterThan(idle.edge);
    expect(selected.edge).toBeGreaterThan(hover.edge);
    expect(hover.sheen).toBe(1);
    expect(selected.sheen).toBe(0);

    const disabledHover = computeGlow('idle', { ...base, disabled: true, hovered: true });
    expect(disabledHover.edge).toBe(0);
    expect(disabledHover.highlight).toBe(0);
    expect(disabledHover.sheen).toBe(0);

    const ready = computeGlow('idle', { ...base, skillReady: true }, { energy: 0.5, runes: 0 });
    expect(ready.energy).toBeCloseTo(0.35);
    expect(ready.runes).toBe(0);

    const rejected = computeGlow('rejected', { ...base, skillReady: true });
    expect(rejected.danger).toBe(1);
    expect(rejected.energy).toBe(0);
  });

  it('reduced motion skips movement but keeps short outcome feedback', () => {
    expect(reducedStartPhase('flip-out')).toBe('idle');
    expect(reducedStartPhase('charge')).toBe('settle');
    expect(phaseDuration('flip-out', true)).toBe(0);
    expect(phaseDuration('rejected', true)).toBeGreaterThan(0);
  });
});

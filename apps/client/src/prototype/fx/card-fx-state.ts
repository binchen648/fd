/**
 * FD Card FX — pure presentation state machine.
 *
 * This module owns ONLY visual phases (flip / reveal / activation / reject).
 * It never decides rule legality: whether a card may be played, revealed or
 * activated is decided by FD Runtime and arrives here as React props after the
 * authoritative result. Nothing in this file mutates game state.
 */

export type FxFace = 'front' | 'back';
export type FxStaged = 'none' | 'face_up' | 'face_down';
export type FxFaceTransition = 'flip' | 'reveal' | 'none';

export type FxPhase =
  | 'idle'
  | 'flip-out'
  | 'flip-in'
  | 'reveal-out'
  | 'reveal-in'
  | 'reveal-shock'
  | 'charge'
  | 'activation'
  | 'impact'
  | 'settle'
  | 'rejected';

export type FxTrigger = 'activate' | 'impact' | 'reject';

/** Authoritative / React-owned inputs. The FX layer only reads them. */
export interface FxInputs {
  hovered: boolean;
  selected: boolean;
  disabled: boolean;
  skillReady: boolean;
  resolving: boolean;
  staged: FxStaged;
  /** Requested face from React (derived from Projection in real integration). */
  face: FxFace;
  /** False when the current viewer is not allowed to see the front data. */
  canShowFront: boolean;
}

/** Durations in ms. Flip and Reveal intentionally use different shapes, not just speeds. */
export const FX_DURATIONS: Record<Exclude<FxPhase, 'idle'>, number> = {
  'flip-out': 200,
  'flip-in': 240,
  'reveal-out': 280,
  'reveal-in': 320,
  'reveal-shock': 360,
  charge: 260,
  activation: 200,
  impact: 240,
  settle: 320,
  rejected: 520,
};

/** Reduced-motion: no movement, but keep short static feedback for outcome phases. */
export const FX_REDUCED_DURATIONS: Partial<Record<Exclude<FxPhase, 'idle'>, number>> = {
  settle: 480,
  rejected: 600,
};

export const FLIP_TOTAL_MS = FX_DURATIONS['flip-out'] + FX_DURATIONS['flip-in'];
export const REVEAL_TOTAL_MS =
  FX_DURATIONS['reveal-out'] + FX_DURATIONS['reveal-in'] + FX_DURATIONS['reveal-shock'];
export const ACTIVATION_TOTAL_MS =
  FX_DURATIONS.charge + FX_DURATIONS.activation + FX_DURATIONS.impact + FX_DURATIONS.settle;

export function isBusy(phase: FxPhase): boolean {
  return phase !== 'idle';
}

export function isFaceTransition(phase: FxPhase): boolean {
  return (
    phase === 'flip-out' ||
    phase === 'flip-in' ||
    phase === 'reveal-out' ||
    phase === 'reveal-in' ||
    phase === 'reveal-shock'
  );
}

/** The face that may actually be rendered. Hidden data can never force the front. */
export function effectiveFace(inputs: Pick<FxInputs, 'face' | 'staged' | 'canShowFront'>): FxFace {
  if (!inputs.canShowFront) return 'back';
  if (inputs.staged === 'face_down') return 'back';
  return inputs.face;
}

export type FxGuardResult = { ok: true } | { ok: false; reason: string };

/**
 * Visual guard for one-shot triggers. `reject` is server feedback and is never
 * dropped: when busy it is queued by the component and played afterwards.
 */
export function canTrigger(
  trigger: FxTrigger,
  phase: FxPhase,
  inputs: FxInputs,
  shownFace: FxFace,
): FxGuardResult {
  if (trigger === 'reject') return { ok: true };
  if (isBusy(phase)) return { ok: false, reason: '演出进行中，已忽略重复触发' };
  if (inputs.disabled) return { ok: false, reason: '卡牌不可操作' };
  if (inputs.resolving) return { ok: false, reason: '正在结算，不重复播放激活' };
  if (shownFace === 'back') return { ok: false, reason: '背面状态不播放激活演出' };
  return { ok: true };
}

/** Next phase after `phase` completes. `swapFace` marks the flip midpoint. */
export function nextPhase(phase: FxPhase): { phase: FxPhase; swapFace: boolean } {
  switch (phase) {
    case 'flip-out':
      return { phase: 'flip-in', swapFace: true };
    case 'reveal-out':
      return { phase: 'reveal-in', swapFace: true };
    case 'reveal-in':
      return { phase: 'reveal-shock', swapFace: false };
    case 'charge':
      return { phase: 'activation', swapFace: false };
    case 'activation':
      return { phase: 'impact', swapFace: false };
    case 'impact':
      return { phase: 'settle', swapFace: false };
    default:
      return { phase: 'idle', swapFace: false };
  }
}

export function startPhaseFor(trigger: FxTrigger | FxFaceTransition): FxPhase | null {
  switch (trigger) {
    case 'flip':
      return 'flip-out';
    case 'reveal':
      return 'reveal-out';
    case 'activate':
      return 'charge';
    case 'impact':
      return 'impact';
    case 'reject':
      return 'rejected';
    default:
      return null;
  }
}

/** Reduced motion collapses movement phases to an instant jump. */
export function reducedStartPhase(start: FxPhase): FxPhase {
  if (start === 'rejected') return 'rejected';
  if (start === 'charge' || start === 'impact') return 'settle';
  return 'idle';
}

export function phaseDuration(phase: FxPhase, reducedMotion: boolean): number {
  if (phase === 'idle') return 0;
  if (reducedMotion) return FX_REDUCED_DURATIONS[phase] ?? 0;
  return FX_DURATIONS[phase];
}

/** Each glow layer is controlled independently (0..1). */
export interface FxGlowLayers {
  edge: number;
  highlight: number;
  sheen: number;
  energy: number;
  runes: number;
  danger: number;
}

export type FxGlowTuning = Partial<Record<keyof FxGlowLayers, number>>;

const clamp = (v: number) => Math.max(0, Math.min(1, v));

export function computeGlow(phase: FxPhase, inputs: FxInputs, tuning: FxGlowTuning = {}): FxGlowLayers {
  const hover = inputs.hovered && !inputs.disabled;
  const layers: FxGlowLayers = { edge: 0.14, highlight: 0, sheen: 0, energy: 0, runes: 0, danger: 0 };

  if (inputs.disabled) {
    layers.edge = 0;
  } else {
    if (hover) {
      layers.edge = 0.45;
      layers.highlight = 0.6;
      layers.sheen = 1;
    }
    if (inputs.selected) {
      layers.edge = 0.9;
      layers.highlight = Math.max(layers.highlight, 0.35);
    }
    if (inputs.skillReady) {
      layers.energy = 0.7;
      layers.runes = 0.55;
      layers.edge = Math.max(layers.edge, 0.35);
    }
    if (inputs.resolving) {
      layers.edge = Math.max(layers.edge, 0.5);
    }
  }

  switch (phase) {
    case 'charge':
      layers.edge = Math.max(layers.edge, 0.7);
      layers.runes = Math.max(layers.runes, 0.65);
      break;
    case 'activation':
      layers.edge = 1;
      layers.runes = 1;
      layers.energy = Math.max(layers.energy, 0.9);
      break;
    case 'impact':
      layers.edge = Math.max(layers.edge, 0.85);
      layers.runes = Math.max(layers.runes, 0.7);
      break;
    case 'settle':
      layers.edge = Math.max(layers.edge, 0.4);
      layers.runes = Math.max(layers.runes, 0.25);
      break;
    case 'reveal-in':
    case 'reveal-shock':
      layers.edge = Math.max(layers.edge, 0.6);
      break;
    case 'rejected':
      layers.danger = 1;
      layers.sheen = 0;
      layers.energy = 0;
      break;
    default:
      break;
  }

  return {
    edge: clamp(layers.edge * (tuning.edge ?? 1)),
    highlight: clamp(layers.highlight * (tuning.highlight ?? 1)),
    sheen: clamp(layers.sheen * (tuning.sheen ?? 1)),
    energy: clamp(layers.energy * (tuning.energy ?? 1)),
    runes: clamp(layers.runes * (tuning.runes ?? 1)),
    danger: clamp(layers.danger * (tuning.danger ?? 1)),
  };
}

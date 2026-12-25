export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface StageTransform {
  scale: number;
  originLeft: number;
  originTop: number;
  logicalWidth: number;
  logicalHeight: number;
}

export interface ClampedBezierArc {
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  x2: number;
  y2: number;
}

export interface ClampedMenuPlacement {
  left: number;
  top: number;
  maxHeight: number;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, value));
}

function defaultViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1920, height: 1080 };
  return {
    width: Math.max(1, window.innerWidth || 1920),
    height: Math.max(1, window.innerHeight || 1080),
  };
}

/**
 * Resolves the active `.fd-mobile-stage` transform so fixed overlays mounted inside
 * the scaled stage convert viewport coordinates (from `getBoundingClientRect`) into
 * stage-local logical coordinates without double-scaling.
 */
export function getStageTransform(stageEl?: HTMLElement | null): StageTransform {
  const vp = defaultViewportSize();
  const stage =
    stageEl ??
    (typeof document !== 'undefined'
      ? document.querySelector<HTMLElement>('.fd-mobile-stage[data-mobile-scaled="true"]')
      : null);

  if (!stage) {
    return {
      scale: 1,
      originLeft: 0,
      originTop: 0,
      logicalWidth: vp.width,
      logicalHeight: vp.height,
    };
  }

  const rect = stage.getBoundingClientRect();
  const attrScale = Number.parseFloat(stage.dataset.mobileScale ?? '');
  const measuredScale =
    stage.offsetWidth > 0 && rect.width > 0 ? rect.width / stage.offsetWidth : NaN;
  const rawScale =
    Number.isFinite(attrScale) && attrScale > 0
      ? attrScale
      : Number.isFinite(measuredScale) && measuredScale > 0
        ? measuredScale
        : 1;
  const scale = clamp(rawScale, 0.25, 4);
  const logicalWidth =
    stage.offsetWidth > 0 ? stage.offsetWidth : Math.max(1, Math.round(rect.width / scale) || vp.width);
  const logicalHeight =
    stage.offsetHeight > 0 ? stage.offsetHeight : Math.max(1, Math.round(rect.height / scale) || vp.height);

  return {
    scale,
    originLeft: rect.left,
    originTop: rect.top,
    logicalWidth,
    logicalHeight,
  };
}

/** Converts a viewport rect (e.g. `getBoundingClientRect()`) into logical stage coordinates. */
export function viewportRectToStageRect(rect: RectLike, transform: StageTransform = getStageTransform()): RectLike {
  const safeScale = Number.isFinite(transform.scale) && transform.scale > 0 ? transform.scale : 1;
  return {
    left: (rect.left - transform.originLeft) / safeScale,
    top: (rect.top - transform.originTop) / safeScale,
    width: rect.width / safeScale,
    height: rect.height / safeScale,
  };
}

/** Converts a viewport point (e.g. `pointerX`, `pointerY`) into logical stage coordinates. */
export function viewportPointToStagePoint(
  x: number,
  y: number,
  transform: StageTransform = getStageTransform(),
): { x: number; y: number } {
  const safeScale = Number.isFinite(transform.scale) && transform.scale > 0 ? transform.scale : 1;
  return {
    x: (x - transform.originLeft) / safeScale,
    y: (y - transform.originTop) / safeScale,
  };
}

/** Measures an element selector directly in logical stage coordinates. */
export function measureStageRect(selector: string, stageEl?: HTMLElement | null): RectLike | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return viewportRectToStageRect(rect, getStageTransform(stageEl));
}

/**
 * Clamps start, control, and end points of a quadratic Bezier arc on both X and Y axes
 * within the logical overlay container bounds so arcs never clip off-screen.
 */
export function clampBezierPoints(
  arc: ClampedBezierArc,
  bounds: { width: number; height: number },
  padding = 8,
): ClampedBezierArc {
  const maxX = Math.max(padding, bounds.width - padding);
  const maxY = Math.max(padding, bounds.height - padding);
  return {
    x1: clamp(arc.x1, padding, maxX),
    y1: clamp(arc.y1, padding, maxY),
    cx: clamp(arc.cx, padding, maxX),
    cy: clamp(arc.cy, padding, maxY),
    x2: clamp(arc.x2, padding, maxX),
    y2: clamp(arc.y2, padding, maxY),
  };
}

/**
 * Computes a viewport-clamped position for a top-level Portal menu/preview anchored to a rect.
 * Prefers placing above the anchor; falls back below when top space is insufficient.
 */
export function clampMenuPosition(
  anchorRect: { left: number; right: number; top: number; bottom: number },
  menuSize: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
  gutter = 6,
): ClampedMenuPlacement {
  const safeW = Math.max(1, viewport.width);
  const safeH = Math.max(1, viewport.height);
  const centerX = (anchorRect.left + anchorRect.right) / 2;
  const left = clamp(centerX - menuSize.width / 2, margin, Math.max(margin, safeW - menuSize.width - margin));
  const aboveTop = anchorRect.top - menuSize.height - gutter;
  const belowTop = anchorRect.bottom + gutter;
  const fitsAbove = aboveTop >= margin;
  const fitsBelow = belowTop + menuSize.height <= safeH - margin;
  const rawTop = fitsAbove ? aboveTop : fitsBelow ? belowTop : aboveTop >= safeH - belowTop ? aboveTop : belowTop;
  const top = clamp(rawTop, margin, Math.max(margin, safeH - menuSize.height - margin));
  const maxHeight = Math.max(96, safeH - top - margin);
  return {
    left: Math.round(left),
    top: Math.round(top),
    maxHeight: Math.round(maxHeight),
  };
}

/** Clamps a centered floating drag preview box inside the viewport. */
export function clampDragPreviewPosition(
  pointerX: number,
  pointerY: number,
  box: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 6,
): { left: number; top: number } {
  const left = clamp(
    pointerX - box.width / 2,
    margin,
    Math.max(margin, viewport.width - box.width - margin),
  );
  const top = clamp(
    pointerY - box.height / 2,
    margin,
    Math.max(margin, viewport.height - box.height - margin),
  );
  return { left: Math.round(left), top: Math.round(top) };
}

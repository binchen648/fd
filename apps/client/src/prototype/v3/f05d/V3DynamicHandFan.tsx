import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface HandLayoutMetrics {
  cardWidth: number;
  overlapPx: number;
  gapPx: number;
}

/**
 * Pure width-driven dynamic hand layout calculator.
 * - Spacious: positive gap up to 10px.
 * - Tight: shrinks gap down to 2px.
 * - Crowded (e.g. 8–10 cards): applies smooth overlap while preserving >= 46px clickable strip per card.
 */
export function computeDynamicHandLayout(
  containerWidth: number,
  cardCount: number,
  baseCardWidth = 100,
): HandLayoutMetrics {
  if (cardCount <= 1 || containerWidth <= 0) {
    return { cardWidth: baseCardWidth, overlapPx: 0, gapPx: 10 };
  }
  const usable = Math.max(180, containerWidth - 16);
  const spaciousNeed = cardCount * baseCardWidth + (cardCount - 1) * 10;
  if (spaciousNeed <= usable) {
    return { cardWidth: baseCardWidth, overlapPx: 0, gapPx: 10 };
  }

  const tightNeed = cardCount * baseCardWidth + (cardCount - 1) * 2;
  if (tightNeed <= usable) {
    const gap = Math.max(2, Math.floor((usable - cardCount * baseCardWidth) / (cardCount - 1)));
    return { cardWidth: baseCardWidth, overlapPx: 0, gapPx: gap };
  }

  // Overlap mode: guarantee every card fits inside the container without horizontal overflow.
  // Keep >= 46px clickable strip whenever width allows; gracefully tighten down to 28px for 11–12 cards at 1280px.
  const neededStep = (usable - baseCardWidth) / (cardCount - 1);
  const minStep = cardCount >= 11 ? 28 : 46;
  const clampedStep = Math.max(minStep, Math.min(baseCardWidth, neededStep));
  const overlapPx = Math.round(baseCardWidth - clampedStep);
  return { cardWidth: baseCardWidth, overlapPx, gapPx: 0 };
}

/**
 * F05-D Column ③-Bottom-Left: Width-aware Dynamic Hand Container.
 * Observes actual container width via ResizeObserver so hand spacing adapts smoothly
 * both when viewport resizes and when Zone 2 collapses/expands.
 */
export function V3DynamicHandFan({
  cardCount,
  baseCardWidth = 98,
  children,
}: {
  cardCount: number;
  baseCardWidth?: number;
  children: (metrics: HandLayoutMetrics) => ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(640);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setWidth(w);
    };
    update();

    if (typeof ResizeObserver === 'function') {
      const obs = new ResizeObserver(update);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const metrics = computeDynamicHandLayout(width, cardCount, baseCardWidth);

  return (
    <section
      ref={hostRef}
      className="v3-f05d-hand-area v3-hand-selection-area"
      aria-label="真实手牌区"
      data-f05d-hand-count={cardCount}
      data-f05d-hand-overlap={metrics.overlapPx}
    >
      <div
        className="v3-f05d-hand-track v3-hand-fan"
        style={{ gap: `${metrics.gapPx}px` }}
      >
        {children(metrics)}
      </div>
    </section>
  );
}

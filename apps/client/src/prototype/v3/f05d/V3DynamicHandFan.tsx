import { scrollBehaviorFor } from '../TableAccess';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface HandLayoutMetrics {
  cardWidth: number;
  overlapPx: number;
  gapPx: number;
  /** True only when extreme card counts exceed minimum clickable strip width and degrade to local scroll + step arrows. */
  isScrollDegraded: boolean;
}

const MIN_RELIABLE_CLICK_STEP_PX = 46;

/**
 * D1-04: Four-tier width-driven dynamic hand layout calculator:
 *   1. Spacious: 10px gap, 0 overlap.
 *   2. Tight: shrinks gap smoothly down to 2px.
 *   3. Dynamic overlap: negative margin-left down to >= 46px reliable clickable strip per card.
 *   4. Extreme crowding degradation: locks step at 46px and enables local horizontal scroll + step arrows
 *      so zero cards are ever clipped or unclickable.
 */
export function computeDynamicHandLayout(
  containerWidth: number,
  cardCount: number,
  baseCardWidth = 100,
): HandLayoutMetrics {
  if (cardCount <= 1 || containerWidth <= 0) {
    return { cardWidth: baseCardWidth, overlapPx: 0, gapPx: 10, isScrollDegraded: false };
  }
  const usable = Math.max(180, containerWidth - 16);
  const spaciousNeed = cardCount * baseCardWidth + (cardCount - 1) * 10;
  if (spaciousNeed <= usable) {
    return { cardWidth: baseCardWidth, overlapPx: 0, gapPx: 10, isScrollDegraded: false };
  }

  const tightNeed = cardCount * baseCardWidth + (cardCount - 1) * 2;
  if (tightNeed <= usable) {
    const gap = Math.max(2, Math.floor((usable - cardCount * baseCardWidth) / (cardCount - 1)));
    return { cardWidth: baseCardWidth, overlapPx: 0, gapPx: gap, isScrollDegraded: false };
  }

  const neededStep = (usable - baseCardWidth) / (cardCount - 1);
  const minStep = MIN_RELIABLE_CLICK_STEP_PX;
  if (neededStep >= minStep) {
    const overlapPx = Math.ceil(baseCardWidth - neededStep);
    return { cardWidth: baseCardWidth, overlapPx, gapPx: 0, isScrollDegraded: false };
  }

  // Tier 4: preserve reliable clickable strip and degrade to local horizontal scroll + step arrows
  const overlapPx = Math.max(0, baseCardWidth - minStep);
  return { cardWidth: baseCardWidth, overlapPx, gapPx: 0, isScrollDegraded: true };
}

/**
 * F05-D Column ③-Bottom-Left: Width-aware Dynamic Hand Container with 4-tier degradation.
 */
export function V3DynamicHandFan({
  cardCount,
  baseCardWidth,
  children,
}: {
  cardCount: number;
  baseCardWidth?: number;
  children: (metrics: HandLayoutMetrics) => ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(640);
  const [tokenWidth, setTokenWidth] = useState(98);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setWidth(w);
      const token = Number.parseFloat(getComputedStyle(el).getPropertyValue('--v3-hand-w'));
      if (token > 0) setTokenWidth(token);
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

  const metrics = computeDynamicHandLayout(width, cardCount, baseCardWidth ?? tokenWidth);

  const stepScroll = (delta: number) => {
    const el = scrollRef.current;
    if (!el) return;
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: delta, behavior: scrollBehaviorFor(el) });
    } else {
      el.scrollLeft += delta;
    }
  };

  return (
    <section
      ref={hostRef}
      className={`v3-f05d-hand-area v3-hand-selection-area ${metrics.isScrollDegraded ? 'is-scroll-degraded' : ''}`}
      aria-label="真实手牌区"
      data-f05d-hand-count={cardCount}
      data-f05d-hand-overlap={metrics.overlapPx}
      data-f05d-scroll-degraded={metrics.isScrollDegraded ? 'true' : 'false'}
    >
      <div className="v3-f05d-hand-area__header" data-f05d-hand-header="true">
        手牌 {cardCount}
      </div>
      {metrics.isScrollDegraded && (
        <button
          type="button"
          className="v3-f05d-step-arrow is-left"
          aria-label="向左滚动手牌"
          onClick={() => stepScroll(-140)}
        >
          ‹
        </button>
      )}
      <div
        ref={scrollRef}
        className={`v3-f05d-hand-track v3-hand-fan ${metrics.isScrollDegraded ? 'is-scrollable' : ''}`}
        style={{ gap: `${metrics.gapPx}px` }}
      >
        {children(metrics)}
      </div>
      {metrics.isScrollDegraded && (
        <button
          type="button"
          className="v3-f05d-step-arrow is-right"
          aria-label="向右滚动手牌"
          onClick={() => stepScroll(140)}
        >
          ›
        </button>
      )}
    </section>
  );
}

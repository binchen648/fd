import { FdImage } from '../FdImage';
import { useLayoutEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';

import type { InspectableCard } from '../../state/playtest-fixture-loader';

export interface CardHoverPortalProps {
  card: InspectableCard;
  anchorRef: RefObject<HTMLElement | null>;
  costText: string;
  powerText: string;
  visible: boolean;
}

interface PortalCoords {
  left: number;
  top: number;
}

const PREVIEW_WIDTH = 312;
const PREVIEW_HEIGHT_EST = 170;
const VIEWPORT_MARGIN = 10;

export function CardHoverPortal({
  card,
  anchorRef,
  costText,
  powerText,
  visible,
}: CardHoverPortalProps) {
  const [coords, setCoords] = useState<PortalCoords>({
    left: VIEWPORT_MARGIN,
    top: VIEWPORT_MARGIN,
  });
  const hasMeta =
    card.cost !== undefined ||
    card.power !== undefined ||
    Boolean(card.effectTiming) ||
    Boolean(card.sourceLabel);

  useLayoutEffect(() => {
    if (!visible) return;
    const updatePosition = () => {
      const anchor = anchorRef.current;
      const vw = typeof window !== 'undefined' && window.innerWidth > 0 ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 720;
      if (!anchor) {
        setCoords({ left: VIEWPORT_MARGIN, top: VIEWPORT_MARGIN });
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const rawLeft = rect.left + rect.width / 2 - PREVIEW_WIDTH / 2;
      const clampedLeft = Math.max(
        VIEWPORT_MARGIN,
        Math.min(rawLeft, Math.max(VIEWPORT_MARGIN, vw - PREVIEW_WIDTH - VIEWPORT_MARGIN)),
      );
      const preferAbove = rect.top - PREVIEW_HEIGHT_EST - 14;
      const rawTop = preferAbove >= VIEWPORT_MARGIN ? preferAbove : rect.bottom + 14;
      const clampedTop = Math.max(
        VIEWPORT_MARGIN,
        Math.min(rawTop, Math.max(VIEWPORT_MARGIN, vh - PREVIEW_HEIGHT_EST - VIEWPORT_MARGIN)),
      );
      setCoords({ left: clampedLeft, top: clampedTop });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchorRef, visible]);

  if (!visible || typeof document === 'undefined') return null;

  return createPortal(
    <aside
      className='card-preview at-hover-portal'
      role='tooltip'
      style={{
        position: 'fixed',
        left: `${coords.left}px`,
        top: `${coords.top}px`,
        width: `${PREVIEW_WIDTH}px`,
      }}
    >
      {card.imageUrl ? <FdImage src={card.imageUrl} alt='' /> : null}
      <div className='at-hover-portal__copy'>
        <span>
          {card.cardType} · {card.effectTiming ?? card.visibility}
        </span>
        <strong>{card.name}</strong>
        {card.revealPolicy ? <em>{card.revealPolicy}</em> : null}
        {hasMeta ? (
          <span className='card-preview__badges'>
            {card.cost !== undefined ? <b>费用 {costText}</b> : null}
            {card.power !== undefined ? <b>威力 {powerText}</b> : null}
            {card.effectTiming ? <b>时机 {card.effectTiming}</b> : null}
            {card.sourceLabel ? <b>来源已标记</b> : null}
          </span>
        ) : null}
        <p>{card.rulesSummaryZh}</p>
        <small>单击展开契约卡面全貌</small>
      </div>
    </aside>,
    document.body,
  );
}

import { FdImage } from '../FdImage';
import { useRef, useState } from 'react';

import type { ArcaneCardState } from '../../state/arcane-table-adapter';
import type { InspectableCard } from '../../state/playtest-fixture-loader';
import { CardHoverPortal } from './CardHoverPortal';

export interface ArcaneCardProps {
  card: InspectableCard;
  onInspect: (card: InspectableCard) => void;
  compact?: boolean;
  size?: 'micro' | 'compact' | 'standard';
  state?: Partial<ArcaneCardState>;
}

export function formatCardValueText(value: unknown): string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  if (typeof value === 'object') {
    const printedExpression = (value as { printedExpression?: unknown }).printedExpression;
    if (typeof printedExpression === 'number' || typeof printedExpression === 'string') {
      return String(printedExpression);
    }
    const formula = (value as { formula?: unknown }).formula;
    if (typeof formula === 'number' || typeof formula === 'string') {
      return String(formula);
    }
  }
  return String(value);
}

export function ArcaneCard({
  card,
  onInspect,
  compact = false,
  size,
  state,
}: ArcaneCardProps) {
  const [previewed, setPreviewed] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const hasMeta =
    card.cost !== undefined ||
    card.power !== undefined ||
    Boolean(card.effectTiming) ||
    Boolean(card.sourceLabel);
  const costText = formatCardValueText(card.cost);
  const powerText = formatCardValueText(card.power);
  const resolvedSize = size ?? (compact ? 'compact' : 'standard');

  const wrapClasses = [
    'card-surface-wrap',
    compact || resolvedSize !== 'standard' ? 'card-surface-wrap--compact' : '',
    `at-card-wrap--${resolvedSize}`,
    state?.playable ? 'is-playable' : '',
    state?.selected ? 'is-selected' : '',
    state?.staged ? 'is-staged' : '',
    state?.faceDown ? 'is-face-down' : '',
    state?.chainLegal ? 'is-chain-legal' : '',
    state?.locked ? 'is-locked' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={anchorRef} className={wrapClasses}>
      <button
        type='button'
        className='card-surface'
        aria-label={`检视 ${card.name}`}
        onMouseEnter={() => setPreviewed(true)}
        onMouseLeave={() => setPreviewed(false)}
        onFocus={() => setPreviewed(true)}
        onBlur={() => setPreviewed(false)}
        onClick={() => onInspect(card)}
      >
        {card.imageUrl ? (
          <FdImage
            className='card-surface__image'
            src={card.imageUrl}
            alt={`${card.name}卡图`}
          />
        ) : (
          <span className='card-surface__sigil' aria-hidden='true'>
            {state?.faceDown ? '❖' : '✦'}
          </span>
        )}
        <span className='card-surface__shade' aria-hidden='true' />
        {state?.faceDown ? (
          <span className='at-card__veil' aria-hidden='true' />
        ) : null}
        {hasMeta ? (
          <span className='card-surface__badges' aria-hidden='true'>
            {card.cost !== undefined ? <b title='费用'>费 {costText}</b> : null}
            {card.power !== undefined ? <b title='威力'>威 {powerText}</b> : null}
            {card.effectTiming ? <b title={`时机：${card.effectTiming}`}>时</b> : null}
            {card.sourceLabel ? <b title={`来源：${card.sourceLabel}`}>源</b> : null}
          </span>
        ) : null}
        <span className='card-surface__caption'>
          <span className='card-surface__type'>{card.cardType}</span>
          <strong>{card.name}</strong>
          <small>{card.effectTiming ?? card.visibility}</small>
        </span>
      </button>
      <CardHoverPortal
        card={card}
        anchorRef={anchorRef}
        costText={costText}
        powerText={powerText}
        visible={previewed}
      />
    </div>
  );
}

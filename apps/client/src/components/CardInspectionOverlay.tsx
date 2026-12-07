import { FdImage } from './FdImage';
import type { ClientAvailableAction, InspectableCard } from '../state/playtest-fixture-loader';
import { AvailableActionBar } from './AvailableActionBar';
import { OverlayShell } from './arcane-table/OverlayShell';
import { formatCardValueText } from './arcane-table/ArcaneCard';

export interface CardInspectionOverlayProps {
  card: InspectableCard;
  actions: ClientAvailableAction[];
  onClose: () => void;
  onAction: (action: ClientAvailableAction) => void;
}

export function CardInspectionOverlay({
  card,
  actions,
  onClose,
  onAction,
}: CardInspectionOverlayProps) {
  const hasCoreStats =
    card.cost !== undefined ||
    card.power !== undefined ||
    Boolean(card.effectTiming) ||
    Boolean(card.sourceLabel);
  const costText = formatCardValueText(card.cost);
  const powerText = formatCardValueText(card.power);

  return (
    <OverlayShell
      ariaLabel={card.name}
      role='dialog'
      backdropClassName='inspection-backdrop'
      backdropTestId='card-inspection-backdrop'
      panelClassName='inspection-dialog'
      onClose={onClose}
    >
      <button
        className='inspection-dialog__close'
        type='button'
        onClick={onClose}
        aria-label='关闭卡牌检视'
      >
        ×
      </button>
      <div className='inspection-card-art' aria-label={`${card.name} 卡面`}>
        {card.imageUrl ? (
          <FdImage src={card.imageUrl} alt={`${card.name}完整卡图`} />
        ) : (
          <>
            <span>F/D</span>
            <strong>{card.name}</strong>
            <small>{card.cardType}</small>
          </>
        )}
      </div>
      <div className='inspection-copy'>
        <p className='inspection-copy__eyebrow'>
          {card.cardType} · {card.visibility}
        </p>
        <h2>{card.name}</h2>
        {hasCoreStats ? (
          <div className='inspection-stat-frame' aria-label='卡牌核心信息'>
            {card.cost !== undefined ? (
              <span>
                <b>费</b>
                <strong>{costText}</strong>
              </span>
            ) : null}
            {card.power !== undefined ? (
              <span>
                <b>威</b>
                <strong>{powerText}</strong>
              </span>
            ) : null}
            {card.effectTiming ? (
              <span>
                <b>时</b>
                <strong>{card.effectTiming}</strong>
              </span>
            ) : null}
            {card.sourceLabel ? (
              <span>
                <b>源</b>
                <strong>CHM</strong>
              </span>
            ) : null}
          </div>
        ) : null}
        <dl>
          <div>
            <dt>归属</dt>
            <dd>{card.ownerLabel}</dd>
          </div>
          {card.effectTiming ? (
            <div>
              <dt>时机</dt>
              <dd>{card.effectTiming}</dd>
            </div>
          ) : null}
          {card.revealPolicy ? (
            <div>
              <dt>公开</dt>
              <dd>{card.revealPolicy}</dd>
            </div>
          ) : null}
          {card.cost !== undefined ? (
            <div>
              <dt>费用</dt>
              <dd>{costText}</dd>
            </div>
          ) : null}
          {card.power !== undefined ? (
            <div>
              <dt>威力</dt>
              <dd>{powerText}</dd>
            </div>
          ) : null}
        </dl>
        <p className='inspection-copy__rules'>{card.rulesSummaryZh}</p>
        {card.keywords?.length ? (
          <p className='inspection-copy__keywords'>{card.keywords.join(' · ')}</p>
        ) : null}
        {card.sourceLabel ? (
          <small className='inspection-copy__source'>来源：{card.sourceLabel}</small>
        ) : null}
        <AvailableActionBar actions={actions} onAction={onAction} />
      </div>
    </OverlayShell>
  );
}

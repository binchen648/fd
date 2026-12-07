import { FdImage } from '../components/FdImage';
import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';

import type {
  CardFlightEffect,
  PrototypeCardItem,
  PrototypeLocationNode,
} from './prototype-types';

export interface PrototypeHandAndFXProps {
  handCards: PrototypeCardItem[];
  selectedCardId: string | null;
  inspectedCard: PrototypeCardItem | null;
  selectedLocation: PrototypeLocationNode | null;
  locations: PrototypeLocationNode[];
  mana: number;
  commandSpells: number;
  vp: number;
  flights: CardFlightEffect[];
  onSelectCard: (cardId: string | null) => void;
  onInspectCard: (card: PrototypeCardItem | null) => void;
  onDragHoverLocation: (locationId: string | null) => void;
  onPlayCardToLocation: (
    card: PrototypeCardItem,
    locationId: string,
    sourceRect?: { x: number; y: number },
  ) => void;
}

interface DragState {
  card: PrototypeCardItem;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  active: boolean;
}

export function PrototypeHandAndFX({
  handCards,
  selectedCardId,
  inspectedCard,
  selectedLocation,
  locations,
  mana,
  commandSpells,
  vp,
  flights,
  onSelectCard,
  onInspectCard,
  onDragHoverLocation,
  onPlayCardToLocation,
}: PrototypeHandAndFXProps) {
  const [dragState, setDragState] = useState<DragState | null>(null);

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (event: PointerEvent) => {
      const dx = event.clientX - dragState.startX;
      const dy = event.clientY - dragState.startY;
      const movedEnough = dragState.active || Math.hypot(dx, dy) > 6;

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              currentX: event.clientX,
              currentY: event.clientY,
              active: movedEnough,
            }
          : null,
      );

      if (movedEnough && typeof document.elementsFromPoint === 'function') {
        const elements = document.elementsFromPoint(event.clientX, event.clientY);
        const locEl = elements.find((el) => el.hasAttribute('data-bp-location-id'));
        const locId = locEl?.getAttribute('data-bp-location-id') ?? null;
        onDragHoverLocation(locId);
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (dragState.active && typeof document.elementsFromPoint === 'function') {
        const elements = document.elementsFromPoint(event.clientX, event.clientY);
        const locEl = elements.find((el) => el.hasAttribute('data-bp-location-id'));
        const locId = locEl?.getAttribute('data-bp-location-id');
        if (locId) {
          const targetLoc = locations.find((l) => l.id === locId);
          const legal =
            targetLoc &&
            (!dragState.card.requiresBattlefield || targetLoc.isBattlefield) &&
            dragState.card.playableTargetCategories.includes(targetLoc.category);
          if (legal) {
            onPlayCardToLocation(dragState.card, locId, {
              x: event.clientX,
              y: event.clientY,
            });
          }
        }
      }
      onDragHoverLocation(null);
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState, locations, onDragHoverLocation, onPlayCardToLocation]);

  const selectedCard = handCards.find((c) => c.id === selectedCardId) ?? null;
  const activePreview = inspectedCard ?? selectedCard;

  const canPlaySelectedToTarget =
    Boolean(selectedCard) &&
    Boolean(selectedLocation) &&
    (!selectedCard!.requiresBattlefield || selectedLocation!.isBattlefield) &&
    selectedCard!.playableTargetCategories.includes(selectedLocation!.category);

  const handleCardPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    card: PrototypeCardItem,
  ) => {
    if (event.button !== 0) return;
    setDragState({
      card,
      startX: event.clientX,
      startY: event.clientY,
      currentX: event.clientX,
      currentY: event.clientY,
      active: false,
    });
  };

  return (
    <>
      <footer className='bp-player-dock' aria-label='御主操作席与手牌区'>
        {/* Left: Self Master & Servant Identity + Resources */}
        <div className='bp-self-crest'>
          <div className='bp-self-avatars'>
            <FdImage
              src='/assets/fd/real/chm-used/masters/master-olga-marie/00.png'
              alt='御主奥尔加玛丽'
            />
            <FdImage
              src='/assets/fd/real/chm-used/servants/servant-drake/00.png'
              alt='从者德雷克'
            />
          </div>
          <div className='bp-self-meta'>
            <span>PLAYER 01 · 当前行动御主</span>
            <strong>奥尔加玛丽 / 弗朗西斯·德雷克</strong>
            <div className='bp-self-resources'>
              <b>战果 {vp} VP</b>
              <span>魔力 ◇ {mana}/12</span>
              <span>令咒 {commandSpells} 划</span>
            </div>
          </div>
        </div>

        {/* Center: Interactive Hand Cards (Hover Lift, Rune Select, Pointer Drag) */}
        <div className='bp-hand-stage'>
          <div className='bp-hand-header'>
            <span>HAND & SKILLS · 手牌与可用礼装（悬停预览 · 单击选中 · 拖拽至合法地点出牌）</span>
            {selectedCard ? (
              <button
                type='button'
                className='bp-play-btn'
                disabled={!canPlaySelectedToTarget}
                onClick={(event) => {
                  if (!selectedCard || !selectedLocation) return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  onPlayCardToLocation(selectedCard, selectedLocation.id, {
                    x: rect.left + rect.width / 2,
                    y: rect.top,
                  });
                }}
              >
                {selectedLocation
                  ? canPlaySelectedToTarget
                    ? `✦ 打出「${selectedCard.name}」至 ${selectedLocation.name}`
                    : `不可打出至 ${selectedLocation.name}（需战场地点）`
                  : '请先点击选择目标地点或直接拖拽卡牌'}
              </button>
            ) : null}
          </div>

          <div className='bp-hand-row' role='list' aria-label='演示手牌列表'>
            {handCards.map((card) => {
              const isSelected = card.id === selectedCardId;
              const isDraggingThis =
                dragState?.active && dragState.card.id === card.id;
              return (
                <button
                  key={card.id}
                  type='button'
                  role='listitem'
                  aria-label={`手牌 ${card.name}`}
                  aria-pressed={isSelected}
                  className={`bp-card${isSelected ? ' is-selected' : ''}${
                    isDraggingThis ? ' is-dragging-origin' : ''
                  }`}
                  onMouseEnter={() => onInspectCard(card)}
                  onFocus={() => onInspectCard(card)}
                  onPointerDown={(e) => handleCardPointerDown(e, card)}
                  onClick={() =>
                    onSelectCard(isSelected ? null : card.id)
                  }
                >
                  <FdImage className='bp-card__art' src={card.imageUrl} alt='' />
                  <span className='bp-card__shade' aria-hidden='true' />
                  <span className='bp-card__selected-rune' aria-hidden='true' />
                  <span className='bp-card__stats'>
                    {card.cost !== undefined ? <b>费 {card.cost}</b> : null}
                    {card.power !== undefined ? <em>威 {card.power}</em> : null}
                  </span>
                  <span className='bp-card__caption'>
                    <small>{card.attribute}</small>
                    <strong>{card.name}</strong>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Peripheral Non-Occluding Card Magnifier Preview */}
        <aside
          className='bp-inspector-dock'
          aria-label='卡牌信息检视窗（不遮挡中央战场）'
        >
          {activePreview ? (
            <div className='bp-inspector-card'>
              <FdImage src={activePreview.imageUrl} alt={`${activePreview.name}预览`} />
              <div className='bp-inspector-card__copy'>
                <span className='bp-inspector-card__type'>
                  {activePreview.cardType} · {activePreview.timing}
                </span>
                <strong>{activePreview.name}</strong>
                <div className='bp-inspector-card__pills'>
                  {activePreview.cost !== undefined ? (
                    <span>魔力消耗 {activePreview.cost}</span>
                  ) : null}
                  {activePreview.power !== undefined ? (
                    <span>基础威力 {activePreview.power}</span>
                  ) : (
                    <span>纯效果牌（无威力值）</span>
                  )}
                  {activePreview.keywords.map((kw) => (
                    <span key={kw}>{kw}</span>
                  ))}
                </div>
                <p>{activePreview.rulesTextZh}</p>
              </div>
            </div>
          ) : (
            <div className='bp-inspector-empty'>
              <span>CARD MAGNIFIER</span>
              <p>悬停任意手牌或驻场事件卡，在此侧边固定检视区查看完整印文，绝不遮挡中央战场。</p>
            </div>
          )}
        </aside>
      </footer>

      {/* Portal Layer: Pointer-Following Drag Ghost + Card Play Trajectory Flights */}
      {typeof document !== 'undefined' && (dragState?.active || flights.length > 0)
        ? createPortal(
            <div className='bp-fx-portal' aria-hidden='true'>
              {dragState?.active ? (
                <div
                  className='bp-drag-ghost'
                  style={{
                    transform: `translate3d(${dragState.currentX - 48}px, ${
                      dragState.currentY - 68
                    }px, 0) rotate(-3deg)`,
                  }}
                >
                  <FdImage src={dragState.card.imageUrl} alt='' />
                  <span>{dragState.card.name}</span>
                </div>
              ) : null}

              {flights.map((flight) => (
                <div
                  key={flight.flightId}
                  className='bp-flight-card'
                  style={
                    {
                      '--from-x': `${flight.fromX}px`,
                      '--from-y': `${flight.fromY}px`,
                      '--to-x': `${flight.toX}px`,
                      '--to-y': `${flight.toY}px`,
                    } as React.CSSProperties
                  }
                >
                  <FdImage src={flight.card.imageUrl} alt='' />
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

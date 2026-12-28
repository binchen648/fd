import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import contentLibrary from '../../../../../data/generated/fd-playtest-v1.content-library.json';
import { FdImage } from '../../components/FdImage';
import { useMobileViewport } from '../../components/MobileLandscapeShell';
import { resolveCardImageUrl } from '../../state/fd-asset-registry';
import { pepeIndiaPrintedFace } from '../../state/pepe-printed-faces';
import type { InspectableCard } from '../../state/playtest-fixture-loader';

type EventCatalogEntry = {
  id: string;
  cardType?: string;
  name?: string;
  printedText?: string;
  summaryZh?: string;
  descriptionZh?: string;
};

const typedLibrary = contentLibrary as unknown as {
  cards?: EventCatalogEntry[];
  rules?: { eventCatalog?: Record<string, EventCatalogEntry> };
};
const eventCardsById = new Map<string, EventCatalogEntry>(
  (typedLibrary.cards ?? [])
    .filter((card) => card.cardType === 'event' && typeof card.id === 'string')
    .map((card) => [card.id, card]),
);
const eventCatalog = typedLibrary.rules?.eventCatalog ?? {};

function resolveDiscardedEventCard(
  eventCardId: string,
  cardsById: ReadonlyMap<string, InspectableCard>,
): InspectableCard {
  const existing = cardsById.get(eventCardId);
  if (existing) return existing;

  const cardEntry = eventCardsById.get(eventCardId);
  const catalogEntry = eventCatalog[eventCardId];
  const indiaFace = pepeIndiaPrintedFace(eventCardId);
  const name = cardEntry?.name ?? catalogEntry?.name ?? indiaFace?.name ?? eventCardId;
  const rulesSummaryZh =
    cardEntry?.printedText ??
    catalogEntry?.printedText ??
    catalogEntry?.summaryZh ??
    catalogEntry?.descriptionZh ??
    indiaFace?.rulesZh ??
    '此版本未提供事件说明。';

  return {
    instanceId: eventCardId,
    definitionId: eventCardId,
    name,
    cardType: '事件牌',
    cardRole: 'public_state',
    ownerLabel: '事件弃牌堆',
    zone: 'event_discard',
    visibility: 'public',
    rulesSummaryZh,
    imageUrl: resolveCardImageUrl({ definitionId: eventCardId, cardType: 'event' }),
  };
}

export function V3EventDiscard({
  cardIds,
  cardsById,
  onInspect,
}: {
  cardIds: readonly string[];
  cardsById: ReadonlyMap<string, InspectableCard>;
  onInspect: (card: InspectableCard) => void;
}) {
  const [open, setOpen] = useState(false);
  const { isMobileViewport, overlayRoot } = useMobileViewport();
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  const cards = useMemo(
    () => cardIds.map((id) => resolveDiscardedEventCard(id, cardsById)),
    [cardIds, cardsById],
  );

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
      if (event.key === 'Tab') {
        const buttons = Array.from(
          panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [],
        );
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-zone="event_discard"
        className="v3-proto-switcher__btn"
        aria-label={`事件弃牌 ${cardIds.length}`}
        onClick={() => setOpen(true)}
      >
        事件弃牌 {cardIds.length}
      </button>
      {open &&
        createPortal(
          <div className="v3-inspector-backdrop" onClick={close}>
            <section
              ref={panel}
              className="v3-inspector-card"
              role="dialog"
              aria-modal="true"
              aria-label="事件弃牌堆"
              style={{ display: 'block', maxWidth: 640, maxHeight: '80vh', overflowY: 'auto', padding: 20 }}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                ref={closeButton}
                type="button"
                className="v3-inspector-card__close"
                aria-label="关闭事件弃牌堆"
                onClick={close}
              >
                ✕
              </button>
              <h3>事件弃牌堆 · {cards.length} 张</h3>
              {!cards.length && <p>当前事件弃牌堆为空</p>}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8 }}>
                {cards.map((card, index) => (
                  <button
                    key={`${card.instanceId}-${index}`}
                    data-event-card-id={card.definitionId}
                    type="button"
                    className="v3-proto-switcher__btn"
                    aria-label={`查看已弃置事件 ${card.name}`}
                    onClick={() => {
                      close();
                      onInspect(card);
                    }}
                  >
                    {card.imageUrl && (
                      <FdImage
                        src={card.imageUrl}
                        alt=""
                        style={{ width: 72, height: 100, objectFit: 'contain', display: 'block', margin: '0 auto' }}
                      />
                    )}
                    <span>{card.name}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>,
          isMobileViewport && overlayRoot ? overlayRoot : document.body,
        )}
    </>
  );
}

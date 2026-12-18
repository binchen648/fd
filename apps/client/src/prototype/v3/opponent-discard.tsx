import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import { FdImage } from '../../components/FdImage';
import { projectOpponentDiscardInspection } from '../../state/remote-room-fixture';
import { TableDialog } from './TableAccess';
import './opponent-discard.css';

type Inspection = NonNullable<ReturnType<typeof projectOpponentDiscardInspection>>;

function AuthorizedDiscard({ inspection }: { inspection: Inspection }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const count = inspection.groups.reduce((sum, group) => sum + group.cards.length, 0);
  return <>
    <button type="button" className="v3-f05d-pile-btn v3-opponent-discard__trigger"
      aria-label={`查看对手弃牌（${count} 张）`} aria-haspopup="dialog" aria-expanded={open}
      onClick={event => { event.currentTarget.focus({ preventScroll: true }); setOpen(true); }}>
      <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor">
        <rect x="4.5" y="2.5" width="8" height="10" rx="1" />
        <path d="M2.5 5v8a1.5 1.5 0 0 0 1.5 1.5H11M6 6h5m-5 3h3" />
      </svg>
      对手弃牌 <span>{count}</span>
    </button>
    {open && createPortal(
      <TableDialog label="对手弃牌" close={close}>
        <section className="v3-inspector-card v3-opponent-discard" onClick={event => event.stopPropagation()}>
          <button type="button" className="v3-inspector-card__close" aria-label="关闭对手弃牌" onClick={close}>✕</button>
          <header>
            <h2>对手弃牌</h2>
            <p>仅展示当前获准查看的牌面。</p>
          </header>
          <div className="v3-opponent-discard__body" role="region" aria-label="已授权的弃牌牌面" tabIndex={0}>
            {count === 0 && <p className="v3-opponent-discard__empty">当前没有可查看的对手弃牌。</p>}
            {inspection.groups.map(group => (
              <section key={group.ownerId} aria-label={group.label}>
                <h3>{group.label} · {group.cards.length} 张</h3>
                <ul>
                  {group.cards.map(card => (
                    <li key={card.instanceId}>
                      {card.imageUrl && <FdImage src={card.imageUrl} alt="" loading="lazy" />}
                      <strong>{card.name}</strong>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>
      </TableDialog>,
      document.body,
    )}
  </>;
}

export function V3OpponentDiscard({ projection, scope }: { projection: Pick<MatchRoomProjection, 'viewer' | 'match' | 'seats'>; scope: string }) {
  const inspection = useMemo(() => projectOpponentDiscardInspection(projection), [projection]);
  // Removing the grant unmounts the whole sheet, not just its trigger. A viewer
  // switch or an authenticated timeline reset also clears any open sheet.
  return inspection ? <AuthorizedDiscard key={scope} inspection={inspection} /> : null;
}

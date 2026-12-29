import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import type { InspectableCard } from '../../state/playtest-fixture-loader';
import { projectPrivateDeckBottomInspection } from '../../state/remote-room-fixture';
import { FdImage } from '../../components/FdImage';
import { TableDialog } from './TableAccess';
import './opponent-discard.css';

type Rows = ReturnType<typeof projectPrivateDeckBottomInspection>;
type RenderInspector = (card: InspectableCard, close: () => void) => ReactNode;

function AuthorizedBottoms({ rows, renderInspector }: { rows: Rows; renderInspector: RenderInspector }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string>();
  const close = () => {setSelected(undefined);setOpen(false);};
  const card = rows.find(row => row.card.instanceId === selected)?.card;
  return <>
    <button type="button" className="v3-f05d-pile-btn v3-opponent-discard__trigger"
      aria-label={'私阅牌库底牌（'+rows.length+' 张）'} aria-haspopup="dialog" aria-expanded={open}
      onClick={event=>{event.currentTarget.focus({preventScroll:true});setOpen(true);}}>
      私阅底牌 <span>{rows.length}</span>
    </button>
    {open && createPortal(<>
      <TableDialog label="私阅牌库底牌" close={close}>
        <section className="v3-inspector-card v3-opponent-discard" onClick={event=>event.stopPropagation()}>
          <button type="button" className="v3-inspector-card__close" aria-label="关闭底牌私阅" onClick={close}>×</button>
          <header><h2>私阅牌库底牌</h2><p>仅显示你当前获准查看的各玩家牌库最底牌；不会公开卡面。</p></header>
          <div className="v3-opponent-discard__body" role="region" aria-label="当前授权底牌" tabIndex={0}>
            <ul>{rows.map(row=><li key={row.playerId}>
              <h3>{row.label}</h3>
              <button type="button" className="v3-f05d-pile-btn" style={{width:'100%',display:'block',whiteSpace:'normal'}}
                aria-label={'检视 '+row.label+' 的底牌 '+row.card.name} onClick={()=>setSelected(row.card.instanceId)}>
                {row.card.imageUrl && <FdImage src={row.card.imageUrl} alt="" loading="lazy"/>}
                <strong>{row.card.name}</strong>
              </button>
            </li>)}</ul>
          </div>
        </section>
      </TableDialog>
      {card && renderInspector(card,()=>setSelected(undefined))}
    </>,document.body)}
  </>;
}

export function V3PrivateDeckBottom({ projection, scope, renderInspector }: {
  projection: Pick<MatchRoomProjection,'viewer'|'match'|'seats'>; scope:string; renderInspector:RenderInspector;
}) {
  const rows = projectPrivateDeckBottomInspection(projection);
  // A change to the actual authorization identities (including the definition)
  // destroys the entire popup and its selected detail immediately.
  if (!rows.length) return null;
  const authorization=JSON.stringify([scope, projection.viewer.clientId,projection.viewer.playerId,
    rows.map(row=>[row.playerId,row.card.instanceId,row.card.definitionId])]);
  return <AuthorizedBottoms key={authorization} rows={rows} renderInspector={renderInspector}/>;
}

import { FdImage } from '../../components/FdImage';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { InspectableCard } from '../../state/playtest-fixture-loader';

export function V3OwnDiscard({cardIds,cardsById,onInspect}: {
  cardIds: readonly string[];
  cardsById: ReadonlyMap<string,InspectableCard>;
  onInspect: (card:InspectableCard)=>void;
}) {
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const closeButton=useRef<HTMLButtonElement>(null);
  const panel=useRef<HTMLElement>(null);
  const close=()=>{setOpen(false);trigger.current?.focus();};
  useEffect(()=>{
    if(!open)return;
    closeButton.current?.focus();
    const key=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();setOpen(false);trigger.current?.focus();}
      if(event.key==='Tab'){
        const buttons=Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);
        const first=buttons[0],last=buttons[buttons.length-1];
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      }
    };
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[open]);
  return <>
    <button ref={trigger} type="button" data-self-attack-route-zone="discard" style={{ '--pile-depth': Math.min(5, Math.ceil(Math.sqrt(cardIds.length))) } as React.CSSProperties} className="v3-proto-switcher__btn" onClick={()=>setOpen(true)}>弃牌堆 {cardIds.length}</button>
    {open&&createPortal(<div className="v3-inspector-backdrop" onClick={close}>
      <section ref={panel} className="v3-inspector-card" role="dialog" aria-modal="true" aria-label="本人弃牌堆"
        style={{display:'block',maxWidth:620,maxHeight:'80vh',overflowY:'auto',padding:20}} onClick={event=>event.stopPropagation()}>
        <button ref={closeButton} type="button" className="v3-inspector-card__close" aria-label="关闭弃牌堆" onClick={close}>✕</button>
        <h3>本人弃牌堆 · {cardIds.length} 张</h3>
        {!cardIds.length&&<p>当前弃牌堆为空</p>}
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:8}}>
          {cardIds.map(id=>{
            const card=cardsById.get(id);
            return card?<button key={id} data-card-instance={id} type="button" className="v3-proto-switcher__btn"
              aria-label={`查看弃牌 ${card.name}`} onClick={()=>{close();onInspect(card);}}>
              {card.imageUrl&&<FdImage src={card.imageUrl} alt="" style={{width:72,height:100,objectFit:'contain',display:'block',margin:'0 auto'}}/>}
              <span>{card.name}</span>
            </button>:<span key={id}>卡牌详情未提供</span>;
          })}
        </div>
      </section>
    </div>,document.body)}
  </>;
}

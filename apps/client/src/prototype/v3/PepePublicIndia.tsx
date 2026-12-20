import {useState} from 'react';
import {createPortal} from 'react-dom';
import type {MatchClientState} from '@fd/rules/match-session';
import {pepeIndiaPrintedFace} from '../../state/pepe-printed-faces';
import {resolveCardImageUrl} from '../../state/fd-asset-registry';
import {FdImage} from '../../components/FdImage';
import {TableDialog} from './TableAccess';

const eraNames=['未开始','圆满时代','三分时代','二分时代','争斗时代','审判时代'];
const whole=(n:unknown):n is number=>typeof n==='number' && Number.isSafeInteger(n) && n>=0;
export function PepePublicIndia({playerId,match}: {playerId:string;match?:MatchClientState | null}) {
  const [opened,setOpened]=useState<string>();
  const owner=match?.view.players.find(p=>p.id===playerId);
  if(owner?.masterCardId!=='master.peperoncino')return null;
  const token=owner.tokens?.find(t=>t.id==='peperoncino.india.size' && t.visibility==='public');
  const data=token && 'indiaEra' in token ? token.indiaEra : undefined;
  const typed=data as {age?:unknown;size?:unknown;currentX?:unknown}|undefined;
  const era=typed && whole(typed.age) && eraNames[typed.age] && whole(typed.size) && whole(typed.currentX)
    ? {age:eraNames[typed.age]!,size:typed.size,x:typed.currentX}:undefined;

  const onBoard=(match?.currentEventPlacements??[]).flatMap(event=>event.visibility==='public'
    ? [{key:'board:'+event.key,id:event.definitionId,zone:'战场'}]:[]);
  const fieldIds=new Set(onBoard.map(e=>e.id));
  const discarded=[...new Set(match?.zones?.find(z=>z.id==='event_discard')?.cardIds??[])].flatMap(id=>fieldIds.has(id)
    ? [] : [{key:'discard:'+id,id,zone:'事件弃牌'}]);
  const events=[...onBoard,...discarded].flatMap(event=>{
    const face=pepeIndiaPrintedFace(event.id);
    return face?[{...event,...face,imageUrl:resolveCardImageUrl({definitionId:event.id,cardType:'event'})}]:[];
  });
  const selected=events.find(e=>e.key===opened);
  const close=()=>setOpened(undefined);
  if(!era&&!events.length)return null;
  return <section aria-label="印度异闻带">
    <h4 style={{margin:'0 0 6px',fontSize:12,color:'#fde68a'}}>印度异闻带</h4>
    {era&&<p style={{margin:'0 0 8px'}}>{era.age} · 尺寸 {era.size} · X {era.x}</p>}
    <h5 style={{margin:'0 0 6px'}}>已公开的印度事件</h5>
    {events.length ? <div className="table-inspect-fan">
      {events.map(event=><button key={event.key} type="button" className="table-inspect-card" aria-label={`查看《${event.name}》`}
        onClick={()=>setOpened(event.key)}>
        <FdImage src={event.imageUrl} alt="" /><strong>{event.name}</strong><small>{event.zone}</small>
      </button>)}
    </div>:<p style={{margin:0,fontSize:12,color:'#94a3b8'}}>暂无公开的印度事件牌</p>}
    {selected&&createPortal(<TableDialog label={`检视卡牌：${selected.name}`} close={close}>
      <div className="v3-inspector-card" onClick={event=>event.stopPropagation()}>
        <button type="button" className="v3-inspector-card__close" aria-label="关闭事件牌检视" onClick={close}>×</button>
        <div className="v3-inspector-card__media">
          <FdImage src={selected.imageUrl} alt={selected.name} className="v3-inspector-card__art v3-f05d-contain-art" />
        </div>
        <div className="v3-inspector-card__details v3-f05d-inspector-scroll" role="region" aria-label="卡牌说明" tabIndex={0}>
          <h3 className="v3-inspector-card__title">{selected.name}</h3>
          <p className="v3-inspector-card__rules">{selected.rulesZh}</p>
        </div>
      </div>
    </TableDialog>,document.body)}
  </section>;
}

import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {PlaytestClientFixture} from '../../state/playtest-fixture-loader';
import type {MatchClientState} from '@fd/rules';
export type BoardPlaces = NonNullable<MatchClientState['view']['boardLocations']>;
export type BoardPlace = NonNullable<BoardPlaces[keyof BoardPlaces]>;
import {FdImage} from '../../components/FdImage';
import './board-slots.css';

type Player=PlaytestClientFixture['players'][number];
type Breakdown=NonNullable<Player['battlePowerBreakdown']>;
type Receipt={round:number;type:string;payload?:Record<string,unknown>};

export function workshopAwards(logs:readonly Receipt[], round:number, residents:string[]){
  const awards=new Map<number,{id:string;actual:number}>();
  for(const row of logs){
    if(row.round!==round || row.type!=='workshop_deployment_mana_awarded') continue;
    const {playerId:id,slotIndex,appliedManaReward:actual}=row.payload??{};
    if(typeof id!=='string'||!residents.includes(id)||typeof actual!=='number'||typeof slotIndex!=='number') continue;
    for(const [index,item] of awards) if(item.id===id) awards.delete(index);
    awards.set(slotIndex,{id,actual});
  }
  return awards;
}
export function terrainValue(mods:Breakdown['modifiers']|undefined,id:string,index:number){
  if(!mods)return undefined;
  return mods.find(m=>m.source==='location'&&m.label===id+'.terrain_'+(index+1))?.value??0;
}

export function FloatNote({anchor,close,title,children}:{anchor:HTMLElement;close:()=>void;title:string;children:React.ReactNode}){
  const box=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();close();anchor.focus()}};
    const away=(e:Event)=>{if(!anchor.contains(e.target as Node)&&!box.current?.contains(e.target as Node))close()};
    document.addEventListener('keydown',key,true);
    document.addEventListener('pointerdown',away,true);
    return ()=>{document.removeEventListener('keydown',key,true);document.removeEventListener('pointerdown',away,true)};
  },[anchor,close]);
  const r=anchor.getBoundingClientRect();
  const above=r.top>window.innerHeight/2;
  return createPortal(<div ref={box} role="dialog" aria-label={title} className="board-note"
    onClick={e=>e.stopPropagation()} style={{left:Math.max(8,Math.min(innerWidth-294,r.left)),...(above?{bottom:innerHeight-r.top+6}:{top:r.bottom+6})}}>
    <button type="button" aria-label="关闭说明" onClick={close}>×</button><strong>{title}</strong>{children}
  </div>,document.body);
}

export function linkSeat(el:HTMLElement,id:string|undefined,on:boolean){
  if(!id)return;
  el.closest('.v3-loc-card')?.querySelectorAll<HTMLElement>('[data-seat-link]').forEach(item=>{
    if(item.dataset.seatLink===id)item.classList.toggle('slot-linked',on);
  });
}
type Props={id:string;name:string;residents:Player[];
 terrain?:{bonuses:number[];occupants:(string|null)[]};
 board?:BoardPlace; deployments?:BoardPlace['deploy']; move?:BoardPlace['move'];
 deploy?:boolean; quote?:string; sourceNames?:ReadonlyMap<string,string>; contestVp?:number; reconVp?:number};
const effectText: Record<BoardPlace['effects'][number]['kind'],(n?:number)=>string> = {
  terrain_disabled:()=> '基础地利停用', terrain_omitted:()=> '地利不计入合计威力',
  terrain_add:n=>'基础地利 '+signed(n!), blocks_entry:()=> '禁止移动进入', blocks_exit:()=> '禁止移动离开',
  entry_fee:()=> '需额外入场魔力', event_vp:n=>n===undefined?'事件战果未明':'事件奖池 '+signed(n),
  closed:()=> '不能部署或移入', deployment_limit:n=>'部署最多 '+n+' 人',
};
const signed=(n:number)=>n>=0?'+'+n:String(n);
export const boardReason: Record<NonNullable<NonNullable<BoardPlace['deploy']>['reason']> |
  Extract<NonNullable<BoardPlace['move']>,{allowed:false}>['reason'],string> = {
  insufficient_mana:'魔力不足', insufficient_command_seals:'令咒不足', capacity:'部署人数已满', closed:'地点关闭',
  no_slot:'没有可用部署位', not_deployable:'不能直接部署', already_here:'已在这里',
  battle_resolved:'该战场已结算', invalid_path:'没有常规路线', engaged:'交战中不能常规移动',
  destination_blocked:'目的地已满或不可进入', movement_locked:'当前不能移动', restricted:'当前不可达',
};
export function describeDeployment(option:NonNullable<BoardPlace['deploy']>['options'][number], workshop:boolean){
  const costs = [option.terrainBid ? '战果 −'+option.terrainBid : '', option.entryManaCost ? '魔力 −'+option.entryManaCost : '',
    option.entrySealCost ? '令咒 −'+option.entrySealCost : ''].filter(Boolean).join(' · ');
  const slot = option.slotIndex === null ? (workshop?'无部署魔力奖':'不占地利位') :
    option.slotIndex===undefined?'':'第 '+(option.slotIndex+1)+' 位';
  return [slot,costs,option.expectedManaReward===undefined?'':'预计获得 '+option.expectedManaReward+' 魔力'].filter(Boolean).join(' · ');
}
export function BoardSlots({id,name,residents,terrain,board,deployments,move,deploy,quote,sourceNames,contestVp,reconVp}:Props){
  const [anchor,setAnchor]=useState<HTMLElement>();
  const shop=id==='magic_workshop', scout=id==='recon', moon=id==='moon_holy_grail';
  const confirmed=board?.workshop;
  const unknown=shop&&(!confirmed ? residents.length>0 : confirmed.residents.some(p=>p.status==='unconfirmed'));
  const visitors=confirmed?.residents.filter(row=>row.status==='moved_without_reward')??[];
  const values=shop?(confirmed?.printed??[2,1,1,1]):scout?[board?.printedVp?.recon??reconVp??2]
    :board?.terrain?.map(row=>row.printed)??terrain?.bonuses??(moon?[4,2,1]:[3,1]);
  const competition=board ? board.printedVp?.competition : contestVp;
  const rules=shop?'部署时立即结算该位的魔力；移动进入不补领。':scout?'战力结算时占据者可获得战果；不能直接部署。'
    :moon?'月之圣杯本身视作战场，事件限制效果正常发动；仅当 Moon Cancer 职介从者处于此地时发生战斗结算（战场胜者争夺 '+(competition??3)+' 战果）；否则回合结束时处于此地的活跃玩家获得 +2 魔力。允许前哨部署，常规移动无法进入。'
    :'战力结算时仍占据该位，通常将地利计入合计威力。移动进入不补领地利。'+
      (competition===undefined?'':'战场胜者争夺 '+competition+' 战果。');
  const opts=deployments?.options??[];
  const next=opts.length===1?opts[0]?.slotIndex:undefined;
  const items=values.map((value,i)=>{
    const award=confirmed?.residents.find(row=>row.status==='awarded'&&row.slotIndex===i);
    const live=board?.terrain?.[i];
    const owner=shop?(award?.status==='awarded'?award.playerId:undefined):scout?residents[0]?.id:live?live.occupantId:terrain?.occupants[i];
    const player=residents.find(p=>p.id===owner);
    const actual=award?.status==='awarded'?award.appliedManaReward:live?.contribution;
    const otherSlot = live?.supersededBySlotIndex;
    const unavailable=live?.baseDisabled||live?.omitPower||otherSlot!==undefined;
    const state=player?player.masterName+(live?.phantom?' · 幻影':''):owner?'已占据':shop?(unknown?'':'空位'):scout||owner===null?'空位':'待确认';
    const reward=shop?'+'+value:scout?'战果 +'+value:otherSlot!==undefined?'地利不叠加':unavailable?'地利 '+signed(value):'地利 '+signed(actual??live?.adjustedBase??value);
    const note=[award?.status==='awarded'?'实得 '+actual+' 魔力':otherSlot!==undefined?'本场只计第 '+(otherSlot+1)+' 位的地利':live?.includedAtSlotIndex!==undefined?'合并计入第 '+(live.includedAtSlotIndex+1)+' 位':
      actual!==undefined?(actual===0?'当前未计入':'实际计入 '+signed(actual)):'',
    live?.baseDisabled?'基础地利停用':'', live?.omitPower?'结算不计地利':''].filter(Boolean).join(' · ');
    return {value,owner,player,actual,state,reward,note,unavailable};
  });
  const reason=deployments?.reason??(move?.allowed===false?move.reason:undefined);
  return <div className="board-slots" data-place={id} data-incomplete={unknown} data-deploy={deploy}>
    <button type="button" className="slot-caption" aria-label={'查看'+name+'位置与收益'} aria-expanded={!!anchor}
      onClick={e=>{e.stopPropagation();setAnchor(anchor?undefined:e.currentTarget)}}>
      <span>{shop?'部署即得魔力':scout?'战力结算时获得':moon?'有Moon Cancer时开战·否则回2魔':'地利通常计入合计威力'}</span>
      <b>{unknown?'部署位未确认':board?.closed?'已关闭':reason?boardReason[reason]:deploy?'可部署':scout&&residents.length?'已满':'详情'} ›</b>
    </button>
    <div className="slot-line">
    {items.map(({value,owner,player,actual,state,reward,note,unavailable},i)=>
      <button key={i} type="button" className="slot-token" data-seat-link={owner??undefined} data-self={player?.isSelf}
        data-mana={shop?actual:undefined} data-filled={!!owner} data-muted={!shop&&(actual===0||Boolean(unavailable))} data-next={next===i}
        title={[rules,'印刷 +'+value,player?.masterName??state,note].filter(Boolean).join(' · ')}
        onMouseEnter={e=>linkSeat(e.currentTarget,player?.id,true)} onMouseLeave={e=>linkSeat(e.currentTarget,player?.id,false)}
        onFocus={e=>linkSeat(e.currentTarget,player?.id,true)} onBlur={e=>linkSeat(e.currentTarget,player?.id,false)}
        onClick={e=>{e.stopPropagation();setAnchor(anchor?undefined:e.currentTarget)}}>
        <span>{actual===0&&!shop?'未计入':reward}</span>
        {player?.masterImageUrl?<FdImage src={player.masterImageUrl} alt="" className="slot-face"/>:
          <i className="slot-socket" aria-hidden="true"/>}
        <small>{next===i?'本次部署位':state}</small>
      </button>)}
    </div>
    {anchor&&<FloatNote anchor={anchor} close={()=>setAnchor(undefined)} title={name+' · 位置与收益'}>
      <p>{rules}</p>{unknown&&<p>部分驻留者的部署位未确认。</p>}
      {visitors.map(row=><p key={row.playerId}>{residents.find(p=>p.id===row.playerId)?.masterName??'驻留者'} · 移动进入，未领取部署奖励</p>)}
      {reason&&<p>{boardReason[reason]}</p>}
      {opts.map(option=><p key={option.terrainBid??'standard'}>{describeDeployment(option,shop)||'可直接部署'}</p>)}
      {deploy&&!deployments&&<p>实际部署位以结算为准。</p>}{quote&&<p>{quote}</p>}
      {items.map((item,i)=><div key={i}>{shop?'魔力':scout?'战果':'地利'} +{item.value}　{item.player?.masterName??(item.state||"—")}　{item.note}</div>)}
      <p>驻留 · {residents.map(p=>p.masterName+(p.totalPower===undefined?'':' 威'+p.totalPower)).join('、')||'无人'}</p>
      {board?.effects.map((effect,i)=><div key={i}>{effectText[effect.kind](effect.value)}{sourceNames?.get(effect.sourceId) ? ' · '+sourceNames.get(effect.sourceId) : ''}</div>)}
      {board?.eventVpIncomplete&&<p>仅显示已公开的事件战果。</p>}
    </FloatNote>}
  </div>;
}


// Animate only changes between two consecutive views of the same table.
export function BoardTravel({scale,revision}:{scale:number;revision?:number}){
  const marker=useRef<HTMLSpanElement>(null);
  const previous=useRef<{revision?:number;seats:Map<string,{place:string;rect:DOMRect}>}>();
  const flights=useRef(new Set<Animation>());
  useEffect(()=>()=>{for(const animation of flights.current)animation.cancel()},[]);
  useEffect(()=>{
    let rafId: number | null = null;
    const run = () => {
      rafId = null;
      const root=marker.current?.closest('.v3-table-root');
      if(!root)return;
      const before=previous.current;
      const seats=new Map<string,{place:string;rect:DOMRect}>();
      previous.current={revision,seats};
      const reset=!scale||!before||(revision??0)<(before.revision??0);
      if(reset)for(const animation of flights.current)animation.cancel();
      const fly=(element:HTMLElement,keyframes:Keyframe[],delay=0,remove=false)=>{
        const a=element.animate(keyframes,{duration:550*scale,delay:delay*scale,easing:'ease-out',fill:'backwards'});
        flights.current.add(a);
        a.onfinish=a.oncancel=()=>{flights.current.delete(a);if(remove)element.remove()};
      };
      for(const seat of Array.from(root.querySelectorAll<HTMLElement>('.v3-medallion-unit[data-seat-link]'))){
        const id=seat.dataset.seatLink!;
        const area=seat.closest<HTMLElement>('[data-location-id]')!;
        const token=Array.from(area.querySelectorAll<HTMLElement>('.slot-token')).find(x=>x.dataset.seatLink===id);
        const avatar=seat.querySelector<HTMLElement>('.v3-medallion-ring')!;
        const rect=(token??avatar).getBoundingClientRect();
        const place=area.dataset.locationId!;
        seats.set(id,{place,rect});
        const old=before?.seats.get(id);
        if(reset||old?.place===place||!avatar.animate)continue;
        const player=Array.from(root.querySelectorAll<HTMLElement>('[data-vfx-anchor]')).find(el=>el.dataset.vfxAnchor==='player:'+id);
        const from=old?.rect??player?.getBoundingClientRect();
        if(!from)continue;
        if(old){
          const release=document.createElement('i');
          release.style.cssText='position:fixed;pointer-events:none;border:1px solid #ffe2aa;border-radius:50%;width:28px;height:28px;z-index:var(--v3-z-vfx,52);left:'+(from.x+from.width/2-14)+'px;top:'+(from.y+from.height/2-14)+'px';
          document.body.append(release);
          fly(release,[{opacity:1},{opacity:0,transform:'scale(1.8)'}],0,true);
        }
        const dx=from.x+from.width/2-rect.x-rect.width/2,dy=from.y+from.height/2-rect.y-rect.height/2;
        const image=avatar.querySelector('img');
        if(image){
          const icon=image.cloneNode(false) as HTMLImageElement;
          icon.alt='';
          icon.style.cssText='position:fixed;pointer-events:none;border:2px solid #f1cc76;border-radius:50%;width:34px;height:34px;z-index:var(--v3-z-vfx,52);object-fit:cover;left:'+(rect.x+rect.width/2-17)+'px;top:'+(rect.y+rect.height/2-17)+'px';
          document.body.append(icon);
          fly(icon,[{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],0,true);
        }
        fly(token??avatar,[{boxShadow:'0 0 0 1px #ffe08b'},{boxShadow:'0 0 0 15px transparent'}],380);
        if(token?.dataset.mana && Number(token.dataset.mana)>0 && !old && player){
          const to=(player.querySelector('.v3-opp-capsule__mana-num')??player).getBoundingClientRect();
          for(let i=0;i<3;i++){
            const spark=document.createElement('i');
            spark.style.cssText='position:fixed;pointer-events:none;background:#aafaff;box-shadow:0 0 8px cyan;border-radius:50%;width:5px;height:5px;z-index:var(--v3-z-vfx,52);left:'+(rect.x+rect.width/2)+'px;top:'+rect.y+'px';
            document.body.append(spark);
            fly(spark,[{opacity:0},{opacity:1,offset:.2},{transform:'translate('+(to.x+to.width/2-rect.x-rect.width/2)+'px,'+(to.y+to.height/2-rect.y)+'px)'}],450+i*60,true);
          }
        }
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(run);
      return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
      };
    }
    run();
    return undefined;
  },[scale,revision]);
  return <span hidden ref={marker}/>;
}

export function rewardFlight(from:HTMLElement,to:HTMLElement,amount:number,scale:number){
  if(!scale||amount<=0||!from.animate)return;
  const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
  const badge=document.createElement('span');
  badge.textContent='+'+amount+' 战果';
  badge.setAttribute('aria-hidden','true');
  badge.dataset.locationAward = 'true';
  badge.style.cssText='position:fixed;pointer-events:none;color:#ffe49e;background:#2a2118;border:1px solid #cfad66;border-radius:10px;padding:2px 6px;z-index:var(--v3-z-vfx,52);left:'+a.x+'px;top:'+a.y+'px';
  document.body.append(badge);
  const fx=badge.animate([{opacity:1},{opacity:1,offset:.8},{opacity:0,transform:'translate('+(b.x-a.x)+'px,'+(b.y-a.y)+'px)'}],{duration:710*scale,easing:'ease-in'});
  fx.onfinish=fx.oncancel=()=>badge.remove();
  return fx;
}

// Only an attributed scoring receipt can authorize a location-to-player flight.
export function locationAwards(log:Receipt){
  const recon=log.type==='recon_reward_scored';
  const place=recon?'recon':log.payload?.battlefieldId;
  const rows=recon?[log.payload]:log.type==='battle_scored'?log.payload?.scoringBreakdown:undefined;
  if(typeof place!=='string'||!Array.isArray(rows))return [];
  return rows.flatMap(row=>{
    if(typeof row?.playerId!=='string'||!Array.isArray(row.reasons))return [];
    let amount=0;
    for(const r of row.reasons){
      if(!Number.isSafeInteger(r?.value)||r.value<=0)continue;
      if(recon?r.source==='recon_vp'&&r.label==='recon.scout':
        (r.source==='competition_vp'&&r.label===place+'.competition')||
        (r.source==='location_vp'&&r.label===place+'.location')) amount+=r.value;
    }
    return amount?[{place,id:row.playerId as string,amount}]:[];
  });
}

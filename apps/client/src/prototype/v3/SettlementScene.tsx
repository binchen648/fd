import {useLayoutEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import type {PresentationBeat} from './presentation-queue';
import type {Labels, ResourceFlow} from './phase-beats';
import './settlement-scene.css';

type Props={beat:PresentationBeat;players:Labels['players'];speed:number};
const signed=(value:number)=>(value>0?'+':'')+value;
function measure(){
  function boxes(selector:string,key:string){
    const result=new Map<string,DOMRect>();
    for(const el of Array.from(document.querySelectorAll<HTMLElement>(selector))){
      const rect=el.getBoundingClientRect();
      if(rect.width && rect.height && rect.right>0 && rect.left<innerWidth && rect.bottom>0 && rect.top<innerHeight)result.set(el.dataset[key]!,rect);
    }
    return result;
  }
  return {fields:boxes('.v3-loc-card[data-location-id]','locationId'),seats:boxes('.v3-opp-capsule[data-vfx-anchor]','vfxAnchor')};
}

export function SettlementScene(props:Props){
  const {beat}=props;
  if(!beat.flows?.length && beat.kind!=='winner' && beat.kind!=='power' &&
    !beat.effects.some(({event:e})=>e?.kind==='resource_delta'&&e.resource!=='POWER'))return null;
  return <Scene {...props}/>;
}

function Scene({beat,players,speed}:Props){
  const [layout,setLayout]=useState(measure);
  useLayoutEffect(()=>{
    const refresh=()=>setLayout(measure());
    window.addEventListener('resize',refresh);
    window.addEventListener('scroll',refresh,true);
    return ()=>{
      window.removeEventListener('resize',refresh);
      window.removeEventListener('scroll',refresh,true);
    };
  },[]);
  const anchor=beat.place?layout.fields.get(beat.place):undefined;
  const field=anchor && anchor.left>=0 && anchor.right<=innerWidth && anchor.top>=0 && anchor.bottom<=innerHeight ? anchor : undefined;
  const verdict=beat.kind==='winner';
  const recap=verdict || beat.kind==='power' || beat.kind==='award';
  const flows=beat.flows?.length?beat.flows:beat.effects.flatMap<ResourceFlow>(({event:e})=>{
    if(e?.kind!=='resource_delta'||e.resource==='POWER'||!players.has(e.playerId)||e.prevValue===e.nextValue)return [];
    return [{player:e.playerId,resource:e.resource==='VP'?'vp':'mana',amount:e.nextValue-e.prevValue,
      before:e.prevValue,after:e.nextValue,label:e.resource==='VP'?'战果':'魔力'}];
  });
  const interval=Math.min(560,(beat.ms-980)/Math.max(flows.length-1,1));
  const lines=beat.comparisons??flows.map(f=>({player:f.player,value:signed(f.amount)}));
  return createPortal(<div className="fd-settlement" aria-hidden="true" data-scene={beat.kind}>
    {recap && field && <div className="fd-settlement__banner" data-dense={lines.length>5} style={{
      left:field.left+field.width/2,top:field.top+field.height*.51,width:field.width-8,maxHeight:field.height*.96,animationDuration:320/speed+'ms'}}>
      {verdict && !!beat.winnerPlayers?.length && <svg width="38" height="22" viewBox="0 0 38 22">
        <path fill="currentColor" d="M2 5 12 11 19 1 26 11 36 5 32 17H6ZM6 19H32V21H6Z"/>
      </svg>}
      <small>{beat.round && '第'+beat.round+'回合 · '}{beat.title}</small>
      {lines.length?lines.map((line,i)=><div className="fd-settlement__line" key={i}
        style={{animationDelay:(beat.comparisons?i*55:i*interval)/speed+'ms'}}>
        <span>{players.get(line.player)}</span>{!beat.comparisons&&<em>{flows[i].label}</em>}<b>{line.value}</b>
      </div>):<strong>{beat.text}</strong>}
    </div>}
    {flows.map((f,i)=>{
      const seat=layout.seats.get('player:'+f.player);
      if(!seat)return null;
      const target=seat.left+seat.width/2;
      const origin=f.place && layout.fields.get(f.place);
      const x=origin?origin.left+origin.width/2:target;
      const y=origin?origin.top+origin.height*.42:seat.bottom+36;
      const end=seat.top+seat.height*.65;
      const path='M'+x+' '+y+' Q'+x+' '+end+' '+target+' '+end;
      const delay=(f.place?i:flows.slice(0,i).filter(other=>other.player===f.player).length)*interval/speed;
      const repeated=flows.slice(0,i).filter(other=>other.player===f.player).length;
      return <div key={i} style={{color:f.amount<0?'#ff988d':f.resource==='mana'?'#7feaff':'#ffdb81'}}>
        {origin&&f.amount>0&&<svg className="fd-settlement__trail">
          <path d={path} stroke="currentColor" fill="none" strokeWidth="2" pathLength="1"
            style={{animationDuration:680/speed+'ms',animationDelay:delay+'ms'}}/>
        </svg>}
        <b className="fd-settlement__delta" style={{left:target,top:end-(repeated%2)*17,animationDuration:820/speed+'ms',
          animationDelay:delay+(origin&&f.amount>0?390/speed:0)+'ms'}}>
          {f.resource==='vp'?'战果':'魔力'} {signed(f.amount)}
        </b>
      </div>;
    })}
  </div>,document.body);
}

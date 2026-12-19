import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {createPortal} from 'react-dom';
import type { MatchClientState } from '@fd/rules/match-session';
import type { F06ATraceableLogEntry as Row } from './f06a-types';
import { journalSpeech, settledSituation } from './journal-receipts';
import {readBeats,type Beat,type Labels} from '../phase-beats';
import '../phase-beats.css';

type Props = {match:MatchClientState;recentEffects?:readonly Row[];rows:readonly Row[];turn?:string;
  aiPlayers?:readonly string[]; speed?:number; inline?:boolean; reduceMotion?:boolean; opening?:boolean} & Partial<Labels>;

function mergeAiCues(pending: readonly Beat[], next: readonly Beat[], aiPlayers?:readonly string[]) {
  const queue=[...pending];
  const mergeable=(beat:Beat)=>!!(beat.mergedCount || (beat.mergeable && beat.player && aiPlayers?.includes(beat.player)));
  for (const cue of next) {
    const tail=queue[queue.length-1];
    if (!tail || !mergeable(tail) || !mergeable(cue)) { queue.push(cue); continue; }
    const count=(tail.mergedCount??1)+1;
    queue[queue.length-1]={...tail,mergedCount:count,title:'AI 发动 · '+count+' 次',text:'最近：'+cue.text,
      player:tail.player===cue.player?cue.player:undefined};
  }
  return queue;
}

// Only this journal announces the receipts. The visual copy never takes focus,
// delays a command, sends an acknowledgement or advances the rules.
export function JournalTicker({match,rows,recentEffects=[],turn,players,locations,aiPlayers,speed=1,inline,reduceMotion,opening}:Props) {
  const cursor=useRef<{id?:string;revision:number;seq?:number;round:number;situation:MatchClientState['currentSituation']}>();
  const [queue,setQueue]=useState<Beat[]>([]);
  const [batch,setBatch]=useState<string[]>([]);
  const head=queue[0];
  const headId=head?.id;
  useLayoutEffect(()=>{
    const prev=cursor.current;
    const logs=match.logs;
    const seq=match.latestVisualEventSeq;
    cursor.current={id:logs[logs.length-1]?.id,revision:match.view.revision,seq,round:match.round,situation:match.currentSituation};
    const anchor=logs.findIndex(log=>log.id===prev?.id);
    const fresh=logs.slice(anchor+1);
    const reset=prev ? anchor<0 || match.view.revision<prev.revision ||
      (seq!==undefined && prev.seq!==undefined && seq<prev.seq) : !opening || match.round!==1 ||
      !logs.some(log=>log.type==='session_start') || !['round_start','preparation','advance'].includes(match.phase);
    if(reset || fresh.some(log=>log.type==='replay_restored'||log.type==='round_restarted')){
      setQueue([]); setBatch([]); return;
    }
    const resolved=prev?.round===match.round ? settledSituation(prev?.situation,match.currentSituation,true) : [];
    // Visual events have their own cursor and no round. Never attach by timing
    // to an arbitrary command or count a resource delta as a second ability.
    const visual=recentEffects.filter(r=>r.visualSpeech && r.visualSeq!==undefined &&
      prev?.seq!==undefined && seq!==undefined && r.visualSeq>prev.seq && r.visualSeq<=seq).reverse();
    if(!fresh.length && !resolved.length && !visual.length)return;
    const ids=fresh.map(log=>log.id);
    setBatch(ids);
    if(!players||!locations||!speed)return;
    const next=readBeats(match,fresh,{players,locations},rows);
    if(resolved.length && match.currentSituation) next.push({kind:'effects',id:'situation:'+match.round+':resolved',
      title:'局势结算 · '+match.currentSituation.name,text:resolved.join(' · ')});
    for(const row of visual) next.push({kind:'action',id:row.id,title:'能力结算',text:row.visualSpeech!,
      player:row.actorPlayerId,place:row.locations?.[0]?.id});
    if(next.length)setQueue(q=>mergeAiCues(q,next,aiPlayers));
  },[match]);
  useEffect(()=>{
    if(!headId)return;
    if(speed<=0){setQueue([]);return}
    const timer=window.setTimeout(()=>setQueue(q=>q[0]?.id===headId?q.slice(1):q),3_000/speed);
    return ()=>window.clearTimeout(timer);
  },[headId,speed]);
  useEffect(()=>{
    if(!head||!speed||reduceMotion)return;
    const nodes=Array.from(document.querySelectorAll<HTMLElement>('.v3-loc-card[data-location-id],.v3-opp-capsule[data-vfx-anchor]'))
      .filter(el=>(head.place && el.dataset.locationId===head.place)||(head.player && el.dataset.vfxAnchor==='player:'+head.player)||head.winnerPlayers?.some(id=>el.dataset.vfxAnchor==='player:'+id));
    nodes.forEach(el=>el.classList.add('fd-beat-lit'));
    return ()=>nodes.forEach(el=>el.classList.remove('fd-beat-lit'));
  },[head,speed,reduceMotion]);
  const aiActivation=!!(head?.mergedCount || (head?.activation && head.player && aiPlayers?.includes(head.player)));
  const text=head ? head.title+' · '+head.text : (!players||!speed) ?
    journalSpeech(rows.filter(row=>row.receiptId && batch.includes(row.receiptId))) : '';
  const cue=head && speed>0 && <aside data-table-beat={head.kind} data-static={!!reduceMotion}
      className="fd-beat" aria-label="结算演出">
      <div key={head.id} className="fd-beat-content" aria-hidden="true" title={text}>
        {head.art&&<img src={head.art} alt=""/>}
        <div><strong>{head.title}</strong><div>{head.text}</div></div>
      </div>
      {(!head.activation || aiActivation) && <button type="button" onClick={()=>setQueue(q=>q[0]?.id===head.id?q.slice(1):q)} aria-label={aiActivation ? "跳过本次 AI 效果演出" : "跳过结算演出"}>跳过{queue.length>1?' · '+queue.length:''}</button>}
    </aside>;
  return <>
    <span role="status" aria-live="polite" aria-atomic="true" aria-label="行动与结算播报"
      style={{minWidth:0,maxWidth:'27vw',overflow:'hidden',whiteSpace:'nowrap',textOverflow:'ellipsis',fontSize:12,color:'#f5e4ba'}}
      title={[turn,text].filter(Boolean).join(' ｜ ')}>
      {turn}<span className={players&&speed?'fd-beat-reader':undefined}>{text}</span>
    </span>
    {inline || !cue ? cue : createPortal(cue,document.body)}
  </>;
}

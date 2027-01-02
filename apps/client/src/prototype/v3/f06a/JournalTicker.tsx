import {normalizeProjectedTokens} from '../f05b/f05b-types';
import {SettlementScene} from '../SettlementScene';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {createPortal} from 'react-dom';
import type { MatchClientState } from '@fd/rules/match-session';
import type { F06ATraceableLogEntry as Row } from './f06a-types';
import { automaticLocationAwards, journalSpeech, settledSituation } from './journal-receipts';
import {readBeats,type Labels} from '../phase-beats';
import {appendPresentation,composePresentation,type PresentationBeat,type PresentationEffect,type PresentationFrame} from '../presentation-queue';
import type {UnifiedVfxEvent} from '../vfx/VfxDispatcher';
import '../phase-beats.css';

type Props = {match:MatchClientState;recentEffects?:readonly Row[];rows:readonly Row[];turn?:string;
  speed?:number; reduceMotion?:boolean; opening?:boolean; inline?:boolean; statusTarget?:HTMLElement|null;
  frame?:PresentationFrame|null; aiPlayers?:readonly string[];
  onPlay?:(events:readonly UnifiedVfxEvent[],effects:readonly PresentationEffect[],beat:PresentationBeat)=>void;
  onFinalPresentation?:(mode:'play'|'replay')=>void;
  onStop?:()=>void; onPriorityPresented?:(id:MatchClientState['priorityPlayerId'])=>void} & Partial<Labels>;

// Only this journal announces the receipts. The visual copy never takes focus,
// delays a command, sends an acknowledgement or advances the rules.

const restrictionIds = new Set([
  'aura.benkei.forbid_np', 'aura.benkei.forbid_copy', 'aura.benkei.forbid_seal',
  'aura.forbid_skill_card', 'aura.forbid_true_name_release', 'aura.forbid_facedown_skill',
  'aura.skadi.forbid_mana', 'aura.hassanser.workshop_forbid', 'aura.sasaki.silence',
  'aura.sitonai.forbid_draw', 'aura.sitonai.forbid_mana', 'aura.leonidas.face_up_limit',
  'aura.achilles.duel_lock', 'aura.ozymandias.temple_lock', 'aura.anastasia.suppress_special',
  'guard.movement_locked',
]);

// Only describe current projected constraints. A missing token is not a receipt for removal.
function restrictions(match:MatchClientState, viewer?:string) {
  const player = viewer && match.view.players?.find(p => p.id === viewer);
  if (!player) return;
  return (normalizeProjectedTokens(player.tokens) ?? []).filter(t => t.visibility === 'public' &&
    (restrictionIds.has(t.id) || t.id.startsWith('aura.forbid_attr.')));
}

export function JournalTicker({match,rows,recentEffects=[],turn,players,locations,viewerPlayerId,speed=1,reduceMotion,opening,inline,statusTarget,frame,aiPlayers=[],onPlay,onStop,onPriorityPresented,onFinalPresentation}:Props) {
  const cursor=useRef<{id?:string;revision:number;seq?:number;round:number;situation:MatchClientState['currentSituation']}>();
  const [queue,setQueue]=useState<PresentationBeat[]>([]);
  const [stagedTurn,setStagedTurn]=useState(turn);
  const handlers=useRef({onPlay,onStop,onPriorityPresented,onFinalPresentation});
  handlers.current={onPlay,onStop,onPriorityPresented,onFinalPresentation};
  const presentTurn=()=>{setStagedTurn(turn); handlers.current.onPriorityPresented?.(match.priorityPlayerId);};
  const pendingFinal=useRef(false);
  const previousMatch=useRef<MatchClientState>();
  const [batch,setBatch]=useState<string[]>([]);
  const head=queue[0];
  const headId=head?.id;
  const [outcomeBeat,setOutcomeBeat]=useState<PresentationBeat>();
  const placement=head?.effects.filter(e=>e.event?.kind==='card_play_confirm')??[];
  const finish=head?.effects.filter(e=>e.event?.kind!=='card_play_confirm')??[];
  const split=!!head&&head.kind==='action'&&head.title==='出牌'&&!reduceMotion&&speed>0&&
    placement.length>0&&finish.some(e=>e.event?.kind==='resource_delta'||e.event?.kind==='skill_activate'||e.notice);
  const placing=split&&outcomeBeat!==head;
  const placedLabels=placing?placement.flatMap(({event})=>
    event?.kind==='card_play_confirm'&&!event.isFaceDown&&event.label?['《'+event.label+'》']:[]):[];
  const narration=placing?(placedLabels.length?placedLabels.join(' · '):'完成出牌'):head?.text;
  const enqueuedThisPaint=useRef(false);
  useLayoutEffect(()=>{
    // Live mode processes each projection only once, after its visual frame is ready.
    if(frame!==undefined && frame?.match!==match)return;
    if(previousMatch.current===match)return;
    const prior=previousMatch.current;
    const justEnded=previousMatch.current && !previousMatch.current.outcome && !!match.outcome;
    previousMatch.current=match;
    if(!match.outcome)pendingFinal.current=false;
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
      pendingFinal.current=false;
      if(match.outcome)handlers.current.onFinalPresentation?.('replay');
      setQueue([]); setBatch([]); presentTurn(); handlers.current.onStop?.(); return;
    }
    if(justEnded)pendingFinal.current=true;
    const resolved=prev?.round===match.round ? settledSituation(prev?.situation,match.currentSituation,true) : [];
    // Visual events have their own cursor and no round. Never attach by timing
    // to an arbitrary command or count a resource delta as a second ability.
    const visual=recentEffects.filter(r=>r.visualSpeech && r.visualSeq!==undefined &&
      prev?.seq!==undefined && seq!==undefined && r.visualSeq>prev.seq && r.visualSeq<=seq).reverse();
    const before = prior && prior.matchId === match.matchId && prior.view.revision < match.view.revision
      ? restrictions(prior,viewerPlayerId) : undefined;
    const active = restrictions(match,viewerPlayerId) ?? [];
    // A private receipt carries the actual occurrence and takes priority over its state hint.
    const announced = new Set(rows.flatMap(row => {
      const notice = row.personalNotice;
      return notice?.restrictionId && notice.recipient === viewerPlayerId && fresh.some(log => log.id === row.receiptId)
        ? [notice.restrictionId] : [];
    }));
    const added = before && !match.outcome
      ? active.filter(t => !announced.has(t.id) && !before.some(old => old.id === t.id && old.summaryZh === t.summaryZh)) : [];
    if (before?.length) {
      setQueue(q => q.filter(beat => !beat.id.startsWith('constraint:') || (!match.outcome &&
        active.some(t => !announced.has(t.id) && beat.id === 'constraint:'+t.id && beat.text === (t.summaryZh ?? '')))));
    }
    if(!added.length && !fresh.length && !resolved.length && !visual.length && !frame?.effects.length)return;
    const ids=fresh.map(log=>log.id);
    setBatch(ids);
    if(!players||!locations||!speed)return;
    const next=readBeats(match,fresh,{players,locations,viewerPlayerId},rows);
    for (const token of added) next.push({
      kind:'action', id:'constraint:'+token.id, personalImpact:true,
      title:'你受到限制 · '+token.labelZh, text:token.summaryZh ?? '', ms:3000,
    });
    if(resolved.length && match.currentSituation) next.push({kind:'effects',id:'situation:'+match.round+':resolved',
      title:'局势结算 · '+match.currentSituation.name,text:resolved.join(' · '),ms:1500});
    for(const row of visual) next.push({kind:'action',id:row.id,title:'能力结算',text:row.visualSpeech!,
      player:row.actorPlayerId,place:row.locations?.[0]?.id,visualSeq:row.visualSeq,ms:1150});
    const payments = next.flatMap(beat => {
      if (beat.kind !== 'award' || !beat.place) return [];
      const receipt = fresh.find(log => log.id === beat.receiptId);
      return receipt ? automaticLocationAwards(receipt, beat.place, rows)
        .map(reward => ({ receiptId: receipt.id, reward })) : [];
    });
    const beats=composePresentation(next,[...(frame?.effects??[]), ...payments],{players,locations});
    if(beats.length){
      enqueuedThisPaint.current=true;
      setQueue(q=>appendPresentation(q,beats,aiPlayers));
    }
  },[match,frame]);
  useLayoutEffect(()=>{
    if(!head||reduceMotion||speed<=0)return;
    const play=(effects:readonly PresentationEffect[]) =>
      handlers.current.onPlay?.(effects.flatMap(e=>e.event?[e.event]:[]),effects,head);
    if(!split){play(head.effects);return;}
    play(placement);
    const timer=window.setTimeout(()=>{
      setOutcomeBeat(head);
      play(finish);
    },600/speed);
    return ()=>window.clearTimeout(timer);
  },[head?.id]);
  useLayoutEffect(()=>{
    if(!head && !enqueuedThisPaint.current && (frame===undefined || frame?.match===match)){
      presentTurn();
      // The final projection can enqueue more beats in this same paint.
      if(pendingFinal.current){
        pendingFinal.current=false;
        handlers.current.onFinalPresentation?.('play');
      }
    }
    enqueuedThisPaint.current=false;
  },[head,turn,frame,match]);
  const skip=()=>{
    handlers.current.onStop?.();
    setQueue([]);
    presentTurn();
  };
  useEffect(()=>{
    if(!head)return;
    if(speed<=0){skip();return}
    // Catch up to a live battle without skipping accounts or shortening verdicts.
    const busy=inline && !head.personalImpact && queue.length>5 && (head.kind==='action'||head.kind==='deploy');
    const resources=head.flows?.length||head.effects.some(e=>e.event?.kind==='resource_delta');
    const duration=busy && !split && !resources ? 340 : head.ms;
    const timer=window.setTimeout(()=>setQueue(q=>q[0]===head?q.slice(1):q),duration/speed);
    return ()=>window.clearTimeout(timer);
  },[headId,speed]);
  useEffect(()=>{
    if(!head||!speed||reduceMotion)return;
    const nodes=Array.from(document.querySelectorAll<HTMLElement>('.v3-loc-card[data-location-id],.v3-opp-capsule[data-vfx-anchor]'))
      .filter(el=>(head.place && el.dataset.locationId===head.place)||(head.player && el.dataset.vfxAnchor==='player:'+head.player)||head.winnerPlayers?.some(id=>el.dataset.vfxAnchor==='player:'+id));
    nodes.forEach(el=>el.classList.add('fd-beat-lit'));
    return ()=>nodes.forEach(el=>el.classList.remove('fd-beat-lit'));
  },[head,speed,reduceMotion]);
  const text=head ? [head.title,narration].filter(Boolean).join(' · ') : (!players||!speed) ?
    journalSpeech(rows.filter(row=>row.receiptId && batch.includes(row.receiptId))) : '';
  const status=<span role="status" aria-live="polite" aria-atomic="true" aria-label="行动与结算播报"
      style={{minWidth:0,maxWidth:'27vw',overflow:'hidden',whiteSpace:'nowrap',textOverflow:'ellipsis',fontSize:12,color:'#f5e4ba'}}
      title={[stagedTurn,text].filter(Boolean).join(' ｜ ')}>
      {stagedTurn}<span className={players&&speed?'fd-beat-reader':undefined}>{text}</span>
    </span>;
  const cue=head&&speed>0&&(text||head.art)&&<aside data-impact={head.personalImpact || undefined} data-table-beat={head.kind} data-static={!!reduceMotion}
      className="fd-beat" aria-label="结算演出">
      <div key={head.id} className="fd-beat-content" aria-hidden="true">
        {head.art&&<img src={head.art} alt=""/>}
        <div>{head.title&&<strong>{head.title}</strong>}{narration&&<div className={inline&&head.comparisons?.length&&!reduceMotion?'fd-comparison-copy':undefined}>{narration}</div>}</div>
      </div>
      <button type="button" onClick={skip} aria-label="跳过结算演出">跳过{queue.length>1?' · '+queue.length:''}</button>
    </aside>;
  return <>{inline&&head&&players&&speed>0&&!reduceMotion&&!placing&&<SettlementScene key={head.id} beat={head} players={players} speed={split?speed*head.ms/(head.ms-600):speed}/>}{statusTarget ? createPortal(status,statusTarget) : status}{inline || !cue ? cue : createPortal(cue,document.body)}</>;
}

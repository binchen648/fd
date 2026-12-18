import {useLayoutEffect,useMemo,useRef} from 'react';
import type {MatchClientState} from '@fd/rules/match-session';
import {adaptTraceableLogs, type F06ATraceableLogEntry as Row} from './f06a-types';
import {settledSituation} from './journal-receipts';
import {publicFace,type JournalContext} from './battle-journal';

type History = {situation?:MatchClientState['currentSituation']; scope:string; generation:number; revision:number; round:number; seq?:number; last?:string; rows:Row[]};

// The server sends a sliding window of 80 raw entries (including UI operations).
// Keep only already-projected public journal rows, never payloads, choices or views.
// A lost cursor is not proof of continuity. Rebaseline on it just like the ticker.
export function retainJournal(previous:History|undefined,scope:string,match:MatchClientState,ctx:JournalContext):History {
  const {logs,round,latestVisualEventSeq:seq}=match;
  const revision=match.view.revision;
  const anchor=logs.findIndex(log=>log.id===previous?.last);
  const fresh=logs.slice(anchor+1);
  const continuing=previous && previous.scope===scope && anchor>=0 && round>=previous.round &&
    revision>=previous.revision && (seq===undefined || previous.seq===undefined || seq>=previous.seq) &&
    !fresh.some(log=>log.type==='replay_restored'||log.type==='round_restarted');
  const rows:Row[]=[];
  if (continuing) {
    for (const row of previous.rows) {
      if (row.round===undefined || row.round<round-2) continue;
      // Preserve the public wording at action time, not a stale inspection link.
      const face=publicFace(ctx,row.sourceCard?.instanceId);
      const sourceCard=face?.definitionId===row.sourceCard?.definitionId ? face : undefined;
      const currentAffected=row.affectedCards?.flatMap(c=>{
        const current=publicFace(ctx,c.instanceId);
        return current && current.definitionId===c.definitionId ? [current] : [];
      });
      const affectedCards=currentAffected?.length===row.affectedCards?.length &&
        currentAffected?.every((card,i)=>card===row.affectedCards?.[i])!==false
        ? row.affectedCards : currentAffected;
      // Leave stable, revalidated rows referentially stable for the memoized UI.
      rows.push(sourceCard===row.sourceCard && affectedCards===row.affectedCards
        ? row : {...row,sourceCard,affectedCards});
    }
  }
  rows.push(...adaptTraceableLogs({...ctx,match,rawLogs:continuing ? fresh : logs}));
  if (continuing && round===previous.round && match.currentSituation) {
    const labels=settledSituation(previous.situation,match.currentSituation);
    if (labels.length) rows.push({id:'situation:'+round+':'+match.currentSituation.id+':'+labels.join('/'),round,
      phase:match.phase,type:'situation_resolved',category:'action',
      message:'局势结算 · 《'+match.currentSituation.name+'》 · '+labels.join(' · ')});
  }
  return {scope,generation:(previous?.generation ?? 0) + (previous && !continuing ? 1 : 0),revision,round,seq,situation:match.currentSituation,last:logs[logs.length-1]?.id,rows};
}

export function useJournalHistory(scope:string,match:MatchClientState|undefined,ctx:JournalContext|undefined) {
  const previous=useRef<History>();
  const next=useMemo(()=>match && ctx ? retainJournal(previous.current,scope,match,ctx) : undefined,[scope,match,ctx]);
  useLayoutEffect(()=>{ previous.current=next; });
  return next;
}

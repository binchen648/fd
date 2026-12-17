import {useLayoutEffect,useRef} from 'react';
import type {MatchClientState} from '@fd/rules/match-session';
import {adaptTraceableLogs, type F06ATraceableLogEntry as Row} from './f06a-types';
import {settledSituation} from './journal-receipts';
import {publicFace,type JournalContext} from './battle-journal';

type History = {situation?:MatchClientState['currentSituation']; scope:string; revision:number; round:number; seq?:number; last?:string; rows:Row[]};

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
      const sourceCard=publicFace(ctx,row.sourceCard?.instanceId);
      const affectedCards=row.affectedCards?.filter(c=>publicFace(ctx,c.instanceId)?.definitionId===c.definitionId);
      rows.push({...row,sourceCard:sourceCard?.definitionId===row.sourceCard?.definitionId ? sourceCard : undefined,affectedCards});
    }
  }
  rows.push(...adaptTraceableLogs({...ctx,match,rawLogs:continuing ? fresh : logs}));
  if (continuing && round===previous.round && match.currentSituation) {
    const labels=settledSituation(previous.situation,match.currentSituation);
    if (labels.length) rows.push({id:'situation:'+round+':'+match.currentSituation.id+':'+labels.join('/'),round,
      phase:match.phase,type:'situation_resolved',category:'action',
      message:'局势结算 · 《'+match.currentSituation.name+'》 · '+labels.join(' · ')});
  }
  return {scope,revision,round,seq,situation:match.currentSituation,last:logs[logs.length-1]?.id,rows};
}

export function useJournalHistory(scope:string,match:MatchClientState|undefined,ctx:JournalContext|undefined) {
  const previous=useRef<History>();
  const next=match && ctx ? retainJournal(previous.current,scope,match,ctx) : undefined;
  useLayoutEffect(()=>{ previous.current=next; });
  return next?.rows;
}

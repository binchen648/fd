import type { GameState } from '../schema/game';
import type { AbilityEvent } from './types';
import { hasCurrentJuliusCommittedDeployment, juliusPendingActionDeployment } from './julius-stealth-read';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { exactVerifiedNurseryRestartReceipt } from './nursery-restart-source';

/** Native canonical phase events were originally named by round and actor.
 * An independently verified Nursery restart reuses the round number, not the attempt.
 * Attempt zero keeps the existing exact bytes. Historical processed events are never deleted. */
const attemptSuffix=':nursery-attempt:';
const dispatchProofPrefix='nursery-attempt-dispatch:';
export type RoundAttemptEventKind='deploy-location'|'deploy'|'action-turn-start';
const kinds:RoundAttemptEventKind[]=['deploy-location','deploy','action-turn-start'];
const markers=['action-reveal-settled','core-action-reveal-entry','core-action-reveal-complete','session-action-reveal-complete'];
function verifiedAttempts(s:GameState,round:number,beforeIndex?:number):number|undefined {
  const r=s.abilityRuntime;if(!r)return 0;
  const rows=doEventsOfType(r.events,'round_restarted_from_preparation').filter(e=>e.type==='round_restarted_from_preparation'&&e.roundNumber===round);
  const ids=new Set<string>();let count=0;
  for(const e of rows){
    const at=r.events.indexOf(e);if(at<0||!e.sourceCardId||ids.has(e.sourceCardId)||!exactVerifiedNurseryRestartReceipt(s,e))return;
    ids.add(e.sourceCardId);if(beforeIndex===undefined||at<beforeIndex)count++;
  }
  return count;
}
/** Unverified older restart data never creates a new authority. */
export function nativeRoundAttempt(s:GameState,round=s.round.roundNumber,beforeIndex?:number):number {
  return verifiedAttempts(s,round,beforeIndex)??0;
}
export function nativeRoundAttemptEventId(s:GameState,kind:RoundAttemptEventKind,actor:string,round=s.round.roundNumber,beforeIndex?:number):string {
  const attempt=nativeRoundAttempt(s,round,beforeIndex),base=`${kind}:${round}:${actor}`;
  return attempt?base+attemptSuffix+attempt:base;
}
export function isCurrentNativeRoundAttemptEvent(s:GameState,id:string,kind:RoundAttemptEventKind,actor:string):boolean {
  return id===nativeRoundAttemptEventId(s,kind,actor);
}
/** Historical completion uses the independently established receipt's event index, not today's attempt. */
export function isHistoricalNativeRoundAttemptEvent(s:GameState,id:string,kind:RoundAttemptEventKind,actor:string,round:number,beforeIndex:number|undefined):boolean {
  if(!Number.isSafeInteger(beforeIndex)||beforeIndex!<0)return id===`${kind}:${round}:${actor}`;
  return id===nativeRoundAttemptEventId(s,kind,actor,round,beforeIndex);
}
/** Restrict only the canonical ordinary family. Separate Moon/Vlad deployment routes keep their own identity. */
export function currentNativeAttemptEventAllowed(s:GameState,event:AbilityEvent):boolean {
  const kind:RoundAttemptEventKind|undefined=event.type==='after_player_deployed_to_location'?'deploy-location':
    event.type==='after_player_deployed_to_battlefield'?'deploy':event.type==='on_controller_action_turn_start'?'action-turn-start':undefined;
  if(typeof event.id!=='string')return true;
  if(event.id.includes(attemptSuffix)&&kinds.some(k=>event.id.startsWith(k+':'))&&(!kind||!event.id.startsWith(kind+':')))return false;
  if(!kind||!event.id.startsWith(kind+':'))return true;
  if(!nativeRoundAttempt(s)&&!event.id.includes(attemptSuffix))return true;
  if(!event.playerId||!isCurrentNativeRoundAttemptEvent(s,event.id,kind,event.playerId))return false;
  const actor=s.players.find(p=>p.id===event.playerId&&p.status==='active'&&p.seat===s.round.prioritySeat);
  if(!actor)return false;
  if(kind==='action-turn-start')return s.round.activePhase==='action';
  if(!event.locationId||(s.round.activePhase!=='advance'&&!hasCurrentJuliusCommittedDeployment(s,actor.id,event.locationId)))return false;
  if(kind==='deploy-location')return actor.locationId===event.locationId;
  const locationIdentity=nativeRoundAttemptEventId(s,'deploy-location',actor.id);
  return doHasProcessedEvent(s.abilityRuntime?.processedEvents,dispatchProofPrefix+JSON.stringify([locationIdentity,event.locationId]));
}
/** The actual accepted dispatch records its independent, source-bound event proof before invoking callbacks. */
export function recordNativeRoundAttemptDispatch(s:GameState,event:AbilityEvent):void {
  const r=s.abilityRuntime;
  if(!r||!event.id.includes(attemptSuffix)||!kinds.some(kind=>event.id.startsWith(kind+':')))return;
  appendProcessedKey(r.processedEvents,dispatchProofPrefix+JSON.stringify([event.id,event.locationId??null]));
}
export function clearNativeRoundAttemptMarker(s:GameState,base:string):void {
  const usage=s.abilityRuntime?.abilityUsage;
  if(!usage)return;
  for(const key of new Set([base,nativeRoundAttemptMarker(s,base)])){
    if(usage[key]===s.round.roundNumber)delete usage[key];
  }
}
/** Exact role-key shape, physical source, actor and verified attempt membership. */
export function validNativeRoleAttemptMarkersForRestore(
  s:GameState,prefix:string,definitionId:string,baseFor:(source:string,actor:string)=>string,
  currentProof:(source:string,actor:string)=>boolean,
):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  for(const [key,value] of Object.entries(r.abilityUsage)){
    if(!key.startsWith(prefix)||!key.includes(attemptSuffix))continue;
    const at=key.lastIndexOf(attemptSuffix);
    const match=/^([1-9][0-9]*):([1-9][0-9]*)$/.exec(key.slice(at+attemptSuffix.length));
    if(!match)return false;
    const round=Number(match[1]),attempt=Number(match[2]);
    if(!Number.isSafeInteger(round)||round>s.round.roundNumber||value!==round||
      !Number.isSafeInteger(attempt)||attempt>(verifiedAttempts(s,round)??0))return false;
    const pairs=s.cards.filter(c=>c.definitionId===definitionId).flatMap(c=>
      s.players.filter(p=>baseFor(c.instanceId,p.id)===key.slice(0,at)).map(p=>({source:c.instanceId,actor:p.id})));
    if(pairs.length!==1)return false;
    if(round===s.round.roundNumber&&attempt===nativeRoundAttempt(s)&&!currentProof(pairs[0]!.source,pairs[0]!.actor))return false;
  }
  return true;
}
export function nativeRoundAttemptMarker(s:GameState,base:string):string {
  const round=s.round.roundNumber,attempt=nativeRoundAttempt(s,round);
  return attempt?`${base}${attemptSuffix}${round}:${attempt}`:base;
}
export function hasNativeRoundAttemptMarker(s:GameState,base:string):boolean {
  return s.abilityRuntime?.abilityUsage[nativeRoundAttemptMarker(s,base)]===s.round.roundNumber;
}
export function setNativeRoundAttemptMarker(s:GameState,base:string):void {
  if(s.abilityRuntime)s.abilityRuntime.abilityUsage[nativeRoundAttemptMarker(s,base)]=s.round.roundNumber;
}
/** Include older names and new exact identities only for the same actor's permanent first-entry history. */
export function nativeDeploymentKeyNamesActor(id:string,actor:string):boolean {
  if(!id.startsWith('deploy-location:'))return false;
  const at=id.lastIndexOf(attemptSuffix);
  return at<0?id.endsWith(':'+actor):/^[1-9][0-9]*$/.test(id.slice(at+attemptSuffix.length))&&id.slice(0,at).endsWith(':'+actor);
}
/** Old saves contain none of the additive keys. New keys must refer to a real verified attempt and actor, not merely a string prefix. */
export function validNativeRoundAttemptStateForRestore(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const ids=new Map<string,{kind:RoundAttemptEventKind;round:number;actor:string;attempt:number}>();
  for(const kind of kinds){
    for(const id of processedKeysWithPrefix(r.processedEvents,kind+':')){
      if(!id.includes(attemptSuffix))continue;
      const match=/^(deploy-location|deploy|action-turn-start):([1-9][0-9]*):([^:]+):nursery-attempt:([1-9][0-9]*)$/.exec(id);
      if(!match||match[1]!==kind||!s.players.some(p=>p.id===match[3]))return false;
      const round=Number(match[2]),attempt=Number(match[4]);
      if(!Number.isSafeInteger(round)||round>s.round.roundNumber||!Number.isSafeInteger(attempt)||attempt>(verifiedAttempts(s,round)??0)||ids.has(id))return false;
      ids.set(id,{kind,round,actor:match[3]!,attempt});
    }
  }
  const proofs=new Map<string,string|null>();
  for(const key of processedKeysWithPrefix(r.processedEvents,dispatchProofPrefix)){
    try{
      const row:unknown=JSON.parse(key.slice(dispatchProofPrefix.length));
      if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||(row[1]!==null&&typeof row[1]!=='string')||
        key!==dispatchProofPrefix+JSON.stringify(row)||proofs.has(row[0])||!ids.has(row[0]))return false;
      proofs.set(row[0],row[1]);
    }catch{return false;}
  }
  if(ids.size!==proofs.size)return false;
  for(const [id,meta] of ids){
    const location=proofs.get(id);
    if(meta.kind==='action-turn-start'){if(location!==null)return false;continue;}
    if(typeof location!=='string'||!s.map.locations.some(l=>l.id===location))return false;
    if(meta.kind==='deploy'){
      const partner=id.replace(/^deploy:/,'deploy-location:');if(proofs.get(partner)!==location)return false;
    }
    if(meta.round===s.round.roundNumber&&meta.attempt===nativeRoundAttempt(s)&&
      (r.deploymentHistoryThisRound?.round!==meta.round||!r.deploymentHistoryThisRound.byPlayer[meta.actor]?.includes(location)))return false;
  }
  for(const [key,value] of Object.entries(r.abilityUsage)){
    const marker=markers.find(m=>key.startsWith(m+attemptSuffix));if(!marker)continue;
    const match=/^([1-9][0-9]*):([1-9][0-9]*)$/.exec(key.slice(marker.length+attemptSuffix.length));if(!match)return false;
    const round=Number(match[1]),attempt=Number(match[2]);
    if(!Number.isSafeInteger(round)||round>s.round.roundNumber||value!==round||!Number.isSafeInteger(attempt)||attempt>(verifiedAttempts(s,round)??0))return false;
    if(round===s.round.roundNumber&&attempt===nativeRoundAttempt(s)&&
      ['round_start','preparation','advance'].includes(s.round.activePhase))return false;
    if(marker==='session-action-reveal-complete'||marker==='core-action-reveal-complete'){
      if(r.abilityUsage[`action-reveal-settled${attemptSuffix}${round}:${attempt}`]!==round)return false;
      // Session can finish the shared reveal before the first action-turn starts:
      // the native Julius obligation requires deployment (or an actual paid delay)
      // first. Only a still-current and established pending action may bridge it.
      const waitingJulius=marker==='session-action-reveal-complete'&&round===s.round.roundNumber&&
        attempt===nativeRoundAttempt(s)&&s.players.some(p=>p.status==='active'&&p.seat===s.round.prioritySeat&&juliusPendingActionDeployment(s,p.id));
      if(!waitingJulius&&![...ids.values()].some(e=>e.kind==='action-turn-start'&&e.round===round&&e.attempt===attempt))return false;
    }
  }
  return true;
}

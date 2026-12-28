import type { GameState } from '../schema/game';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import type { SafeEvent } from './types';

export const SITUATION_BENEFITS_SUPPRESSED='next_round_situation_benefits_suppressed';
export interface SituationBenefitSuppression {
  round:number;
  controllerId:string;
  sourceCardId:string;
  sourceDefinitionId:string;
  abilityId:string;
  battlefieldId:string;
  targetPlayerIds:string[];
  providerId?:string;
}
type Mode={nextRoundSituationBenefitSuppressions?:SituationBenefitSuppression[]};
const getMode=(s:GameState)=>(s as GameState&{modeState?:Mode}).modeState;
const identity=(row:SituationBenefitSuppression)=>JSON.stringify([row.round,row.controllerId,row.sourceCardId,row.sourceDefinitionId,row.abilityId,row.battlefieldId,row.providerId??null,row.targetPlayerIds]);
// Distinct from restart-pruned battle/phase keys; this is a completed obligation.
const WITNESS_PREFIX='situation-benefits-suppressed:';
const witness=(row:SituationBenefitSuppression)=>WITNESS_PREFIX+identity(row);
/** A settled individual obligation, not an active-source aura. Only the next
 * numbered round is suppressed; repeated consumption or a phase restart is pure. */
export function situationBenefitsSuppressed(s:GameState,playerId:string):boolean {
  return s.players.some(p=>p.id===playerId&&p.status==='active')&&
    !!getMode(s)?.nextRoundSituationBenefitSuppressions?.some(row=>row.round+1===s.round.roundNumber&&row.targetPlayerIds.includes(playerId));
}
/** Commit only the already established, exact recipients supplied by a guarded producer. */
export function commitSituationBenefitSuppression(s:GameState,input:Omit<SituationBenefitSuppression,'round'|'targetPlayerIds'>,recipientIds:readonly string[]):boolean {
  const r=s.abilityRuntime;
  if(!r||r.preventEffects)return false;
  const targetPlayerIds=[...new Set(recipientIds)].sort();
  if(!targetPlayerIds.length)return false;
  const row={...input,round:s.round.roundNumber,targetPlayerIds};
  const carrier=s as GameState&{modeState?:Mode},mode=carrier.modeState??={};
  const rows=mode.nextRoundSituationBenefitSuppressions??=[];
  if(rows.some(existing=>identity(existing)===identity(row))||doHasProcessedEvent(r.processedEvents,witness(row)))return false;
  rows.push(row);
  appendProcessedKey(r.processedEvents,witness(row));
  r.events.push({type:SITUATION_BENEFITS_SUPPRESSED,playerId:row.controllerId,sourceCardId:row.sourceCardId,abilityId:row.abilityId,
    battlefieldId:row.battlefieldId,details:{round:String(row.round),sourceDefinitionId:row.sourceDefinitionId,
      targetIds:JSON.stringify(row.targetPlayerIds),...(row.providerId?{providerId:row.providerId}:{})}});
  return true;
}
export function expireSituationBenefitSuppressions(s:GameState,nextRound:number):void {
  const mode=getMode(s);if(!mode?.nextRoundSituationBenefitSuppressions)return;
  const live=mode.nextRoundSituationBenefitSuppressions.filter(row=>row.round+1>=nextRound);
  if(live.length)mode.nextRoundSituationBenefitSuppressions=live;else delete mode.nextRoundSituationBenefitSuppressions;
}
/** Exact receipt tuple binds the actor, actual source and frozen recipients.
 * The append-only witness survives legitimate same-number restart and expiry. */
function receiptRow(e:SafeEvent):SituationBenefitSuppression|undefined {
  const d=e.details;
  if(!d||typeof d.round!=='string'||typeof d.sourceDefinitionId!=='string'||typeof d.targetIds!=='string'||
    typeof e.playerId!=='string'||typeof e.sourceCardId!=='string'||typeof e.abilityId!=='string'||typeof e.battlefieldId!=='string'||
    (d.providerId!==undefined&&(typeof d.providerId!=='string'||!d.providerId)))return;
  const expectedKeys=d.providerId===undefined?['round','sourceDefinitionId','targetIds']:['providerId','round','sourceDefinitionId','targetIds'];
  if(JSON.stringify(Object.keys(d).sort())!==JSON.stringify(expectedKeys))return;
  const round=Number(d.round);if(String(round)!==d.round)return;
  let targets:unknown;try{targets=JSON.parse(d.targetIds);}catch{return;}
  if(!Array.isArray(targets)||targets.some(id=>typeof id!=='string')||JSON.stringify(targets)!==d.targetIds)return;
  return {round,controllerId:e.playerId,sourceCardId:e.sourceCardId,sourceDefinitionId:d.sourceDefinitionId,
    abilityId:e.abilityId,battlefieldId:e.battlefieldId,targetPlayerIds:targets,...(d.providerId!==undefined?{providerId:d.providerId}:{})};
}
function validRowShape(s:GameState,row:SituationBenefitSuppression,known:Set<string>):boolean {
  return !!row&&typeof row==='object'&&!Array.isArray(row)&&!Object.keys(row).some(k=>!['round','controllerId','sourceCardId','sourceDefinitionId','abilityId','battlefieldId','targetPlayerIds','providerId'].includes(k))&&
    Number.isSafeInteger(row.round)&&row.round>=1&&row.round<=s.round.roundNumber&&known.has(row.controllerId)&&
    typeof row.battlefieldId==='string'&&!!row.battlefieldId&&[row.sourceCardId,row.sourceDefinitionId,row.abilityId].every(id=>typeof id==='string'&&id.length>0)&&
    (row.providerId===undefined||typeof row.providerId==='string'&&!!row.providerId)&&
    Array.isArray(row.targetPlayerIds)&&!!row.targetPlayerIds.length&&!row.targetPlayerIds.some(id=>!known.has(id)||id===row.controllerId)&&
    JSON.stringify([...new Set(row.targetPlayerIds)].sort())===JSON.stringify(row.targetPlayerIds);
}
/** Signed restore must verify every receipt and durable witness exactly once;
 * still-live receipts must have exactly one row and expired receipts none. */
export function validSituationBenefitSuppressions(s:GameState,accept:(row:SituationBenefitSuppression)=>boolean):boolean {
  const rows=getMode(s)?.nextRoundSituationBenefitSuppressions,r=s.abilityRuntime;
  if(!r)return rows===undefined;
  if(rows!==undefined&&(!Array.isArray(rows)||!rows.length))return false;
  const known=new Set(s.players.map(p=>p.id)),live=new Map<string,SituationBenefitSuppression>(),history=new Set<string>();
  const keys=processedKeysWithPrefix(r.processedEvents,WITNESS_PREFIX);
  const keySet=new Set(keys);if(keySet.size!==keys.length)return false;
  for(const e of doEventsOfType(r.events,SITUATION_BENEFITS_SUPPRESSED)){
    if(e.type!==SITUATION_BENEFITS_SUPPRESSED)continue;
    const row=receiptRow(e);if(!row||!validRowShape(s,row,known))return false;
    const key=witness(row);if(history.has(key)||!keySet.has(key))return false;
    history.add(key);
    if(row.round+1>=s.round.roundNumber)live.set(key,row);
  }
  if(history.size!==keySet.size||live.size!==(rows?.length??0))return false;
  for(const row of rows??[]){
    if(!validRowShape(s,row,known)||row.round+1<s.round.roundNumber||!s.map.locations.some(l=>l.id===row.battlefieldId))return false;
    const key=witness(row);if(!live.has(key)||!accept(row))return false;
    live.delete(key);
  }
  return live.size===0;
}

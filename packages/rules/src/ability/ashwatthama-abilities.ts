import { isActiveCardSource } from '../core/card-source-state';
import { historicalMoriartyDelegatedCopy, liveMoriartyNativeCopy, MORIARTY_S3 } from './moriarty-abilities';
import { situationById } from '../core/match-situations';
import { isPastClimaxScheduleReference } from './chaldeas-reveal';
import { trustedBattleOutcome } from './trusted-battle-outcome';
import { appendProcessedKey, doEventsOfType, doFindEventOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { nativeRoundAttempt } from './round-attempt-event';
import { exactKeys } from './native-master-contracts';
import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { exactBookReplacementEvents } from './attack-entry-facts';
import { isHistoricalAmakusaCopiedSource } from './amakusa-linked-copy';
import { readMeltCopyOrigin } from './meltryllis-copy-origin';
import { hasSakuraOwnershipAtIndex } from './sakura-master';
import type { EffectContext, PendingDecision, RuleNode, SafeEvent } from './types';

export const ASHWATTHAMA = 'servant.ashwatthama';
export const ASHWATTHAMA_S1 = `${ASHWATTHAMA}.skill.sc-ashwatthama-1`;
export const ASHWATTHAMA_S2 = `${ASHWATTHAMA}.skill.sc-ashwatthama-2`;
export const ASHWATTHAMA_S3 = `${ASHWATTHAMA}.skill.sc-ashwatthama-3`;

export const ASHWATTHAMA_CURSE_ABILITY = 'sc-ashwatthama-1.krishna-curse';
export const ASHWATTHAMA_CURSE_EFFECT = 'ashwatthama_krishna_curse';
export const ASHWATTHAMA_CURSE_TARGET = 'ashwatthama-krishna-curse';

export const ASHWATTHAMA_ANGER_ABILITY = 'sc-ashwatthama-1.anger-incarnate';
export const ASHWATTHAMA_ANGER_EFFECT = 'ashwatthama_anger_incarnate';

export const ASHWATTHAMA_TIME_ABILITY = 'sc-ashwatthama-2.time-turn';
export const ASHWATTHAMA_TIME_EFFECT = 'ashwatthama_time_turn';
export const ASHWATTHAMA_EXTRA_SITUATION_TARGET = 'ashwatthama-extra-situation';
export const ASHWATTHAMA_EXTRA_SITUATION_EVENT = 'ashwatthama_extra_situation_chosen';

export const ASHWATTHAMA_DUST_ABILITY = 'sc-ashwatthama-3.dust-to-dust';
export const ASHWATTHAMA_DUST_EFFECT = 'ashwatthama_dust_to_dust';
export const ASHWATTHAMA_DUST_TARGET = 'ashwatthama-dust-situations';

export function ashwatthamaAngerDoubleKey(playerId: string): string {
  return `ashwatthama-anger-double:${playerId}`;
}

export function ashwatthamaBurnSituationsKey(): string {
  return 'ashwatthama-burn-all-situations';
}

export function ashwatthamaExtraSituationDueKey(playerId: string): string {
  return `ashwatthama-extra-situation-due:${playerId}`;
}

export function ashwatthamaDustBonusKey(sourceCardId: string, roundNumber: number): string {
  return `ashwatthama-dust-bonus:${sourceCardId}:${roundNumber}`;
}

const ASH_PHASE_EVENT = 'ashwatthama_phase_committed';
const ASH_PHASE_WITNESS = 'ashwatthama-phase-commit:';
const ASH_DUST_EVENT = 'ashwatthama_dust_settled';
const ASH_DUST_WITNESS = 'ashwatthama-dust-settled:';
const ASH_EXTRA_WITNESS = 'ashwatthama-extra-selected:';
const ASH_EXTRA_EMPTY = 'ashwatthama_extra_situation_unavailable';
const ASH_CASTLE_TARGET = 'ashwatthama-castle-target:';
const ashCastleWitness=(key:string,attempt:number)=>ASH_CASTLE_TARGET+JSON.stringify([key,attempt]);
const ashPhaseDefinition = (abilityId: string | undefined) => abilityId === ASHWATTHAMA_ANGER_ABILITY ? ASHWATTHAMA_S1 :
  abilityId === ASHWATTHAMA_TIME_ABILITY ? ASHWATTHAMA_S2 : abilityId === ASHWATTHAMA_DUST_ABILITY ? ASHWATTHAMA_S3 : undefined;
const phaseUseKey = (round: number, source: string, ability: string) => `phase_action:${round}:${source}:${ability}`;
const ashWitness = (e: SafeEvent) => ASH_PHASE_WITNESS + JSON.stringify([e.triggerEventId,e.roundNumber,e.controllerId,e.sourceCardId,e.abilityId,e.details?.attempt,e.details?.entryIndex,e.details?.use,e.details?.movedIds,...(e.details?.copyReceiptId!==undefined?[e.details.copyReceiptId]:[])]);
function ashPhysicalEntryIndex(state: GameState, sourceId: string, generated: boolean, actor: string, beforeIndex: number): number | undefined {
  const r=state.abilityRuntime;if(!r)return;
  for(let i=beforeIndex-1;i>=0;i--){
    const e=r.events[i]!;
    if(e.type!=='visual_card_transition_committed'||e.cardInstanceId!==sourceId)continue;
    if(['deck','removed_from_game'].includes(e.toZone??''))return;
    if(!['attack_area','field'].includes(e.toZone??''))continue;
    if(e.playerId!==actor)return;
    if(e.details?.transitionKind==='transfer'&&['skill','hand','discard'].includes(e.fromZone??''))return i;
    // A full-text generated attack must already have its separately verified
    // origin; a raw generated row alone is not source authority.
    if(e.details?.transitionKind==='generate'&&generated)return i;
    return;
  }
}
/** One real ordinary use count or a unique already-committed Castle repeat. */
function validAshUse(state:GameState,e:SafeEvent,currentAttempt:boolean):boolean {
  const r=state.abilityRuntime!,key=e.details?.use,source=e.sourceCardId!,ability=e.abilityId!,round=e.roundNumber!;
  if(!key)return false;
  const count=r.abilityUsage[phaseUseKey(round,source,ability)]??0;
  if(/^[1-9][0-9]*$/.test(key))return Number.isSafeInteger(Number(key))&&(!currentAttempt||Number(key)<=count);
  if(!key.startsWith('castle-invocation:'))return false;
  if(!doHasProcessedEvent(r.processedEvents,ashCastleWitness(key,Number(e.details?.attempt))))return false;
  try{
    const row:unknown=JSON.parse(key.slice('castle-invocation:'.length));
    if(!Array.isArray(row)||row.length!==5||row[0]!==round||row[1]!==e.controllerId||row[3]!==source||row[4]!==ability||
      key!=='castle-invocation:'+JSON.stringify(row))return false;
    const castle=state.cards.find(c=>c.instanceId===row[2]);
    return !!castle&&castle.definitionId==='servant.ushiwakamaru.skill.sc-ushiwakamaru-2'&&
      (!currentAttempt||count>0&&(r.abilityUsage[phaseUseKey(round,castle.instanceId,'sc-ushiwakamaru-2.replay')]??0)>0);
  }catch{return false;}
}
const ashUseIdentity=(e:SafeEvent)=>JSON.stringify([e.controllerId,e.sourceCardId,e.abilityId,e.roundNumber,e.details?.attempt,e.details?.use]);
const dustWitness=(e:SafeEvent)=>ASH_DUST_WITNESS+JSON.stringify([e.triggerEventId,e.controllerId,e.sourceCardId,e.roundNumber,e.details?.movedIds]);
function dustSettlements(state:GameState,decl:SafeEvent,proof:{round:number;attempt:number;ids:string[]}):string[]|undefined {
  const r=state.abilityRuntime!,rows=doEventsOfType(r.events,ASH_DUST_EVENT).filter(e=>e.type===ASH_DUST_EVENT&&e.triggerEventId===decl.triggerEventId);
  if(rows.length!==1)return;
  const done=rows[0]!;
  if(!exactKeys(done,['type','playerId','controllerId','sourceCardId','abilityId','roundNumber','visibility','triggerEventId','details'])||
    done.playerId!==decl.playerId||done.controllerId!==decl.controllerId||done.sourceCardId!==decl.sourceCardId||done.abilityId!==ASHWATTHAMA_DUST_ABILITY||
    done.roundNumber!==decl.roundNumber||done.visibility!==decl.visibility||!exactKeys(done.details,['movedIds'])||
    r.events.indexOf(done)<=r.events.indexOf(decl)||nativeRoundAttempt(state,proof.round,r.events.indexOf(done))!==proof.attempt||
    !doHasProcessedEvent(r.processedEvents,dustWitness(done)))return;
  try{
    const ids:unknown=JSON.parse(done.details!.movedIds??'null');
    if(!Array.isArray(ids)||ids.length>3||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!proof.ids.includes(id)||
      proof.attempt===nativeRoundAttempt(state,proof.round)&&(!state.burnedSituationCardIds?.includes(id)||state.situationDiscardPile?.includes(id))))return;
    return ids;
  }catch{return;}
}
function ashReceipt(state: GameState, e: SafeEvent, requireCurrentAttempt = true): { round: number; attempt: number; ids: string[]; sourceId: string } | undefined {
  const r = state.abilityRuntime, definitionId = ashPhaseDefinition(e.abilityId), source = state.cards.find(c => c.instanceId === e.sourceCardId);
  const copyReceiptId=e.details?.copyReceiptId;
  const copied=source?.definitionId===MORIARTY_S3;
  if (!r || !definitionId || !e.sourceCardId || (copied ? !copyReceiptId : copyReceiptId!==undefined || !!source && source.definitionId !== definitionId) || !e.controllerId || e.playerId !== e.controllerId ||
      e.cardInstanceId !== e.sourceCardId || e.visibility !== e.controllerId || !e.roundNumber || !Number.isSafeInteger(e.roundNumber) ||
      e.roundNumber > state.round.roundNumber || !/^ashwatthama-phase-[1-9][0-9]*$/.test(e.triggerEventId ?? '') ||
      Number(e.triggerEventId!.slice('ashwatthama-phase-'.length)) > r.sequence ||
      !exactKeys(e, ['type','playerId','controllerId','sourceCardId','cardInstanceId','abilityId','roundNumber','visibility','triggerEventId','details']) ||
      !exactKeys(e.details, ['attempt','entryIndex','use','movedIds',...(copied?['copyReceiptId']:[])]) || !/^(0|[1-9][0-9]*)$/.test(e.details!.attempt ?? '') ||
      !doHasProcessedEvent(r.processedEvents, ashWitness(e))) return;
  const index = r.events.indexOf(e), attempt = Number(e.details!.attempt);
  const dissolvedMelt=!source&&readMeltCopyOrigin(state,e.sourceCardId,e.controllerId,e.roundNumber,true)?.definitionId===definitionId&&
     r.events.some((row,at)=>at<index&&row.type==='melt_infected_copy_created'&&row.cardInstanceId===e.sourceCardId);
  if (index < 0 || attempt !== nativeRoundAttempt(state, e.roundNumber, index) ||
      !/^(0|[1-9][0-9]*)$/.test(e.details!.entryIndex ?? '') || ashPhysicalEntryIndex(state,e.sourceCardId,!!source?.generatedBy||dissolvedMelt,e.controllerId,index) !== Number(e.details!.entryIndex) ||
      !(copied ? historicalMoriartyDelegatedCopy(state,e.sourceCardId,e.controllerId,e.abilityId!,copyReceiptId!,e.roundNumber,index) : source ? ashwatthamaSourceIdentityAt(state, source, e.controllerId, e.roundNumber, index, true) : dissolvedMelt)) return;
  const currentAttempt = attempt === nativeRoundAttempt(state,e.roundNumber);
  if (requireCurrentAttempt && !currentAttempt) return;
  if (!validAshUse(state,e,currentAttempt)) return;
  try {
    const ids: unknown = JSON.parse(e.details!.movedIds ?? 'null');
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string'||!situationById.has(id)) || new Set(ids).size !== ids.length ||
        (e.abilityId !== ASHWATTHAMA_DUST_ABILITY && ids.length !== 0)) return;
    return {round:e.roundNumber,attempt,ids,sourceId:e.sourceCardId};
  } catch { return; }
}
function ashCommittedRows(state: GameState, abilityId: string, round: number, sourceId?: string, actor?: string) {
  const r = state.abilityRuntime;
  return !r ? [] : doEventsOfType(r.events, ASH_PHASE_EVENT).filter(e => e.type === ASH_PHASE_EVENT && e.abilityId === abilityId &&
    e.roundNumber === round && (!sourceId || sourceId === e.sourceCardId) && (!actor || actor === e.controllerId)).flatMap(e => {
      const proof = ashReceipt(state, e);
      return proof ? e.abilityId===ASHWATTHAMA_DUST_ABILITY ? [{event:e,...proof,ids:dustSettlements(state,e,proof)??[]}] : [{event:e,...proof}] : [];
    });
}
/** The real shared Castle resolver records its chosen target before the nested
 * committed action. This marker never delegates permission to activate. */
export function recordAshwatthamaCastleTarget(state:GameState,sourceId:string,abilityId:string,actor:string,repeatUse:string):boolean {
  const r=state.abilityRuntime,def=ashPhaseDefinition(abilityId);
  if(!def)return true;
  if(!r||state.round.activePhase!=='battle'||!liveAshwatthamaSource(state,sourceId,actor,def,abilityId))return false;
  const witness=ashCastleWitness(repeatUse,nativeRoundAttempt(state));
  if(doHasProcessedEvent(r.processedEvents,witness))return false;
  appendProcessedKey(r.processedEvents,witness);
  return true;
}
/** Called only from real committed effect dispatch (Dust declaration before target selection). */
export function recordAshwatthamaPhaseCommit(state: GameState, ctx: EffectContext, invocationId: string, candidates: readonly string[] = [], repeatUse?: string): boolean {
  const r = state.abilityRuntime, definitionId = ashPhaseDefinition(ctx.abilityId), round = state.round.roundNumber;
  if (!r || !definitionId || !(state.round.activePhase==='action'||state.round.activePhase==='battle'&&!!repeatUse&&doHasProcessedEvent(r.processedEvents,ashCastleWitness(repeatUse,nativeRoundAttempt(state)))) || !liveAshwatthamaSource(state,ctx.sourceCardId,ctx.controllerId,definitionId,ctx.abilityId) ||
      !((r.abilityUsage[phaseUseKey(round,ctx.sourceCardId,ctx.abilityId)] ?? 0) > 0) || r.events.some(e => e.type === ASH_PHASE_EVENT && e.triggerEventId === invocationId)) return false;
  if (ctx.abilityId !== ASHWATTHAMA_DUST_ABILITY && candidates.length || new Set(candidates).size !== candidates.length || (ctx.abilityId===ASHWATTHAMA_DUST_ABILITY && JSON.stringify(candidates)!==JSON.stringify(ashwatthamaDiscardSituationCandidates(state))))return false;
  const source = state.cards.find(c=>c.instanceId===ctx.sourceCardId)!;
  const copy=source.definitionId===MORIARTY_S3?liveMoriartyNativeCopy(state,source.instanceId,ctx.controllerId,definitionId,ctx.abilityId):undefined;
  if(source.definitionId===MORIARTY_S3&&!copy)return false;
  const entryIndex = ashPhysicalEntryIndex(state,source.instanceId,!!source.generatedBy,ctx.controllerId,r.events.length);
  if(entryIndex===undefined)return false;
  const e: SafeEvent = {type:ASH_PHASE_EVENT,roundNumber:round,playerId:ctx.controllerId,controllerId:ctx.controllerId,
    visibility:ctx.controllerId,sourceCardId:ctx.sourceCardId,cardInstanceId:ctx.sourceCardId,abilityId:ctx.abilityId,
    triggerEventId:invocationId,details:{attempt:String(nativeRoundAttempt(state)),entryIndex:String(entryIndex),use:repeatUse??String(r.abilityUsage[phaseUseKey(round,ctx.sourceCardId,ctx.abilityId)]),movedIds:JSON.stringify(candidates),...(copy?{copyReceiptId:copy.receiptId}:{})}};
  if(r.events.some(row=>row.type===ASH_PHASE_EVENT&&ashUseIdentity(row)===ashUseIdentity(e)))return false;
  appendProcessedKey(r.processedEvents,ashWitness(e));r.events.push(e);
  return !!ashReceipt(state,e);
}

export function recordAshwatthamaDustSettlement(state:GameState,ctx:EffectContext,invocationId:string,movedIds:readonly string[]):boolean {
  const r=state.abilityRuntime;if(!r)return false;
  const decl=doFindEventOfType(r.events,ASH_PHASE_EVENT,e=>e.type===ASH_PHASE_EVENT&&e.triggerEventId===invocationId);
  const proof=decl&&ashReceipt(state,decl);
  if(!decl||!proof||decl.abilityId!==ASHWATTHAMA_DUST_ABILITY||decl.controllerId!==ctx.controllerId||decl.sourceCardId!==ctx.sourceCardId||
    proof.round!==state.round.roundNumber||r.events.some(e=>e.type===ASH_DUST_EVENT&&e.triggerEventId===invocationId)||
    movedIds.length>3||new Set(movedIds).size!==movedIds.length||movedIds.some(id=>!proof.ids.includes(id)||!state.burnedSituationCardIds?.includes(id)))return false;
  const e:SafeEvent={type:ASH_DUST_EVENT,playerId:ctx.controllerId,controllerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,
    abilityId:ASHWATTHAMA_DUST_ABILITY,roundNumber:proof.round,visibility:ctx.controllerId,triggerEventId:invocationId,details:{movedIds:JSON.stringify(movedIds)}};
  appendProcessedKey(r.processedEvents,dustWitness(e));r.events.push(e);
  return !!dustSettlements(state,decl,proof);
}
const extraWitness=(e:SafeEvent)=>ASH_EXTRA_WITNESS+JSON.stringify([e.type,e.triggerEventId,e.playerId,e.sourceCardId,e.roundNumber,e.details?.situationId]);
export function recordAshwatthamaExtraSituationSelection(state:GameState,ctx:EffectContext,invocation:string,situationId:string):boolean {
  const r=state.abilityRuntime;if(!r||!state.extraActiveSituationCardIds?.includes(situationId)||state.situationDiscardPile?.includes(situationId)||
    state.burnedSituationCardIds?.includes(situationId)||state.situationDeck?.includes(situationId)&&!isPastClimaxScheduleReference(state.situationDeck,situationId,state.round.roundNumber))return false;
  const decl=doFindEventOfType(r.events,ASH_PHASE_EVENT,e=>e.type===ASH_PHASE_EVENT&&e.triggerEventId===invocation);
  const proof=decl&&ashReceipt(state,decl);
  if(!decl||!proof||decl.abilityId!==ASHWATTHAMA_TIME_ABILITY||decl.sourceCardId!==ctx.sourceCardId||decl.controllerId!==ctx.controllerId||
    proof.round+1!==state.round.roundNumber||r.events.some(e=>e.type===ASHWATTHAMA_EXTRA_SITUATION_EVENT&&e.triggerEventId===invocation))return false;
  const e:SafeEvent={type:ASHWATTHAMA_EXTRA_SITUATION_EVENT,playerId:ctx.controllerId,controllerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,
    abilityId:ASHWATTHAMA_TIME_ABILITY,roundNumber:state.round.roundNumber,triggerEventId:invocation,
    details:{situationId,round:String(state.round.roundNumber)}};
  appendProcessedKey(r.processedEvents,extraWitness(e));r.events.push(e);
  if(!nextAshwatthamaSituationUse(state,ctx.controllerId))delete r.abilityUsage[ashwatthamaExtraSituationDueKey(ctx.controllerId)];
  return true;
}
export function validAshwatthamaPhaseHistoryForRestore(state: GameState): boolean {
  const r = state.abilityRuntime;if (!r) return true;
  const events = doEventsOfType(r.events,ASH_PHASE_EVENT).filter(e=>e.type===ASH_PHASE_EVENT);
  const keys = processedKeysWithPrefix(r.processedEvents,ASH_PHASE_WITNESS);
  const currentRound=state.round.roundNumber;
  const witnesses = new Set<string>(), invocations = new Set<string>(), uses = new Set<string>();
  for (const e of events) {
    if (!ashReceipt(state,e,false) || witnesses.has(ashWitness(e)) || invocations.has(e.triggerEventId!) || uses.has(ashUseIdentity(e))) return false;
    witnesses.add(ashWitness(e));invocations.add(e.triggerEventId!);uses.add(ashUseIdentity(e));
  }
  if(keys.length !== witnesses.size || new Set(keys).size !== keys.length || !keys.every(key=>witnesses.has(key)))return false;
  const repeatTargets=processedKeysWithPrefix(r.processedEvents,ASH_CASTLE_TARGET);
  const repeated=events.filter(e=>e.details?.use?.startsWith('castle-invocation:')).map(e=>ashCastleWitness(e.details!.use!,Number(e.details!.attempt)));
  if(repeatTargets.length!==repeated.length||new Set(repeatTargets).size!==repeatTargets.length||new Set(repeated).size!==repeated.length||!repeatTargets.every(key=>repeated.includes(key)))return false;
  // A committed ordinary phase use remains independently recorded by the shared
  // activation writer, even if its effect receipt and witness are both deleted.
  // Only this character's exact ability suffixes are considered, including a
  // previous-round Time Turn whose benefit is due now.
  for (const [key,count] of Object.entries(r.abilityUsage)) {
    if (!key.startsWith('phase_action:')) continue;
    const ability = [ASHWATTHAMA_ANGER_ABILITY,ASHWATTHAMA_TIME_ABILITY,ASHWATTHAMA_DUST_ABILITY].find(id=>key.endsWith(':'+id));
    if (!ability) continue;
    const prefix = 'phase_action:';
    const split = key.indexOf(':',prefix.length);
    const round = Number(key.slice(prefix.length,split));
    if(round!==currentRound && !(ability===ASHWATTHAMA_TIME_ABILITY&&round===currentRound-1))continue;
    const source = key.slice(split+1,-(':'+ability).length);
    const physical=state.cards.find(c=>c.instanceId===source);
    const formalDefinition=ashPhaseDefinition(ability);
    if(physical ? physical.definitionId!==formalDefinition&&physical.definitionId!==MORIARTY_S3 : !state.players.some(player=>readMeltCopyOrigin(state,source,player.id,round,true)?.definitionId===formalDefinition))continue;
    const attempt = nativeRoundAttempt(state,round);
    const rows=events.filter(e=>e.abilityId===ability&&e.sourceCardId===source&&e.roundNumber===round&&e.details?.attempt===String(attempt)&&/^[1-9][0-9]*$/.test(e.details?.use??''));
    if(!Number.isSafeInteger(count)||count<0||rows.length!==count||rows.some(e=>Number(e.details!.use)>count))return false;
  }
  const dustKeys=processedKeysWithPrefix(r.processedEvents,ASH_DUST_WITNESS), dustRows=doEventsOfType(r.events,ASH_DUST_EVENT).filter(e=>e.type===ASH_DUST_EVENT);
  if(dustKeys.length!==dustRows.length||new Set(dustKeys).size!==dustKeys.length||dustRows.some(e=>!dustKeys.includes(dustWitness(e))))return false;
  const settled=new Set<string>();
  for(const e of events.filter(e=>e.abilityId===ASHWATTHAMA_DUST_ABILITY)){
    const proof=ashReceipt(state,e,false)!;
    const ids=dustSettlements(state,e,proof);
    if(!ids){
      if(r.pendingDecision?.id===e.triggerEventId&&r.pendingDecision?.target.id===ASHWATTHAMA_DUST_TARGET&&proof.round===currentRound)continue;
      return false;
    }
    for(const id of ids){const key=proof.attempt===nativeRoundAttempt(state,proof.round)?id:JSON.stringify([proof.round,proof.attempt,id]);if(settled.has(key))return false;settled.add(key);}
  }
  if(dustRows.some(e=>!events.some(decl=>decl.abilityId===ASHWATTHAMA_DUST_ABILITY&&decl.triggerEventId===e.triggerEventId)))return false;
  const allExtra=doEventsOfType(r.events,ASHWATTHAMA_EXTRA_SITUATION_EVENT).filter(e=>e.type===ASHWATTHAMA_EXTRA_SITUATION_EVENT);
  const extraRows=[...allExtra.filter(e=>e.triggerEventId!==undefined),...doEventsOfType(r.events,ASH_EXTRA_EMPTY).filter(e=>e.type===ASH_EXTRA_EMPTY)], extraKeys=processedKeysWithPrefix(r.processedEvents,ASH_EXTRA_WITNESS);
  if(extraKeys.length!==extraRows.length||new Set(extraKeys).size!==extraKeys.length||extraRows.some(e=>!extraKeys.includes(extraWitness(e))))return false;
  const chosenUses=new Set<string>(), chosenIds=new Set<string>();
  for(const e of extraRows){
    const decl=events.find(row=>row.triggerEventId===e.triggerEventId),proof=decl&&ashReceipt(state,decl,false);
    const id=e.details?.situationId;
    if(!decl||!proof||decl.abilityId!==ASHWATTHAMA_TIME_ABILITY||decl.sourceCardId!==e.sourceCardId||decl.controllerId!==e.controllerId||
      e.playerId!==e.controllerId||e.abilityId!==ASHWATTHAMA_TIME_ABILITY||e.roundNumber!==proof.round+1||e.details?.round!==String(e.roundNumber)||
      !exactKeys(e,['type','playerId','controllerId','sourceCardId','abilityId','roundNumber','triggerEventId','details'])||
      r.events.indexOf(e)<=r.events.indexOf(decl)||chosenUses.has(e.triggerEventId!))return false;
    if(e.type===ASH_EXTRA_EMPTY){
      if(!exactKeys(e.details,['round']))return false;
      // Only round cleanup adds an ordinary Situation to this discard pile.
      // Before then, a claimed empty opening cannot coexist with a later
      // same-round selection, a nonempty Dust declaration, or live inventory.
      const index=r.events.indexOf(e);
      if(extraRows.some(row=>row.type===ASHWATTHAMA_EXTRA_SITUATION_EVENT&&row.roundNumber===e.roundNumber&&r.events.indexOf(row)>index)||
        events.some(row=>row.abilityId===ASHWATTHAMA_DUST_ABILITY&&row.roundNumber===e.roundNumber&&r.events.indexOf(row)>index&&!!ashReceipt(state,row,false)?.ids.length)||
        (e.roundNumber===currentRound&&state.round.activePhase!=='round_end'&&ashwatthamaDiscardSituationCandidates(state).length>0))return false;
    }
    else{
      if(!exactKeys(e.details,['situationId','round'])||!id||chosenIds.has(id)||
          !(state.extraActiveSituationCardIds?.includes(id)||state.burnedSituationCardIds?.includes(id)))return false;
      chosenIds.add(id);
    }
    chosenUses.add(e.triggerEventId!);
  }
  if((state.extraActiveSituationCardIds??[]).some(id=>!extraRows.some(e=>e.roundNumber===currentRound&&e.details?.situationId===id)))return false;  // Validate both the dedicated event ledger and the materialized current-round
  // legacy keys. Older expired keys are data, never permission to replay.
  const backed=(ability:string,round:number,actor?:string,source?:string)=>events.filter(e=>e.abilityId===ability&&e.roundNumber===round&&(!actor||e.controllerId===actor)&&(!source||e.sourceCardId===source));
  for (const player of state.players) {
    if(r.abilityUsage[ashwatthamaAngerDoubleKey(player.id)]===currentRound && !backed(ASHWATTHAMA_ANGER_ABILITY,currentRound,player.id).length)return false;
    const due=r.abilityUsage[ashwatthamaExtraSituationDueKey(player.id)];
    if(due===currentRound&&!backed(ASHWATTHAMA_TIME_ABILITY,currentRound-1,player.id).length)return false;
    if(due===currentRound+1&&!backed(ASHWATTHAMA_TIME_ABILITY,currentRound,player.id).length)return false;
  }
  if(r.abilityUsage[ashwatthamaBurnSituationsKey()]===currentRound&&!backed(ASHWATTHAMA_ANGER_ABILITY,currentRound).length)return false;
  for(const [key,value] of Object.entries(r.abilityUsage)){
    if(!key.startsWith('ashwatthama-dust-bonus:')||!key.endsWith(':'+currentRound))continue;
    const sourceId=key.slice('ashwatthama-dust-bonus:'.length,-(':'+currentRound).length);
    const rows=backed(ASHWATTHAMA_DUST_ABILITY,currentRound,undefined,sourceId);
    const currentRows=rows.filter(e=>!!ashReceipt(state,e));
    const ids=currentRows.flatMap(e=>dustSettlements(state,e,ashReceipt(state,e)!)??[]);
    if(!Number.isSafeInteger(value)||value<=0||!rows.length||currentRows.length===rows.length&&new Set(ids).size*2!==value)return false;
  }
  return true;
}

export function hasAshwatthamaAngerDouble(state: GameState, playerId: string): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  return ashCommittedRows(state,ASHWATTHAMA_ANGER_ABILITY,state.round.roundNumber,undefined,playerId).length > 0;
}

export function hasAshwatthamaBurnAllSituations(state: GameState): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  return ashCommittedRows(state,ASHWATTHAMA_ANGER_ABILITY,state.round.roundNumber).length > 0;
}

export function ashwatthamaDustBonus(state: GameState, sourceCardId: string): number {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return 0;
  return new Set(ashCommittedRows(state,ASHWATTHAMA_DUST_ABILITY,state.round.roundNumber,sourceCardId).flatMap(row=>row.ids)).size * 2;
}

const ashwatthamaCards = [ASHWATTHAMA_S1, ASHWATTHAMA_S2, ASHWATTHAMA_S3];

/** Native birth, exact Book replacement, historical Sakura ownership, and the
 * two existing full-text copy capabilities. Mere generatedBy is not authority. */
function ashwatthamaSourceIdentityAt(state: GameState, src: CardInstance, actor: string, round: number, beforeIndex: number, historical = false): boolean {
  const r = state.abilityRuntime;
  if (!r || !ashwatthamaCards.includes(src.definitionId)) return false;
  const birth = !src.generatedBy ? state.players.find(p => src.instanceId === p.id + '-' + src.definitionId)?.id :
    state.players.flatMap(p => exactBookReplacementEvents(state, p.id).filter(e => {
      if (e.sourceCardId !== src.generatedBy || e.details?.servantDefinitionId !== ASHWATTHAMA || !e.roundNumber ||
          e.roundNumber > round || r.events.indexOf(e) >= beforeIndex) return false;
      try {
        const pairs: unknown = JSON.parse(e.details?.skillInstances ?? 'null');
        if (!Array.isArray(pairs) || pairs.length !== ashwatthamaCards.length) return false;
        const ids = pairs.map((pair, i) => {
          if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || pair[1] !== ashwatthamaCards[i]) return undefined;
          const card = state.cards.find(c => c.instanceId === pair[0]);
          return !!card && card.definitionId === pair[1] && card.generatedBy === e.sourceCardId && /^servant-replace-skill-[1-9][0-9]*$/.test(card.instanceId) ? card.instanceId : undefined;
        });
        return ids.every(Boolean) && new Set(ids).size === ids.length && ids.includes(src.instanceId);
      } catch { return false; }
    }).map(() => p.id));
  const nativeActor = typeof birth === 'string' ? birth : birth?.length === 1 ? birth[0] : undefined;
  return !!nativeActor && (nativeActor === actor || hasSakuraOwnershipAtIndex(state, src, nativeActor, actor, beforeIndex)) ||
    !!src.generatedBy && (isHistoricalAmakusaCopiedSource(state, actor, src.instanceId, src.definitionId, round, beforeIndex) ||
      readMeltCopyOrigin(state, src.instanceId, actor, round, historical)?.definitionId === src.definitionId);
}

function liveAshwatthamaSource(state: GameState, sourceCardId: string, controllerId: string, definitionId: string, abilityId:string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean): boolean {
  const r = state.abilityRuntime, src = state.cards.find(c => c.instanceId === sourceCardId);
  if(src?.definitionId===MORIARTY_S3)return !!liveMoriartyNativeCopy(state,sourceCardId,controllerId,definitionId,abilityId,isTextSuppressed);
  return !!r && !r.preventEffects && !!src && src.definitionId === definitionId && src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId && ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) && !isTextSuppressed?.(state, sourceCardId) &&
    ashwatthamaSourceIdentityAt(state, src, controllerId, state.round.roundNumber, r.events.length);
}

export function isNativeAshwatthamaS1Source(state: GameState, sourceCardId: string, controllerId: string, abilityId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean): boolean {
  return (abilityId === ASHWATTHAMA_CURSE_ABILITY || abilityId === ASHWATTHAMA_ANGER_ABILITY) &&
    liveAshwatthamaSource(state, sourceCardId, controllerId, ASHWATTHAMA_S1, abilityId, isTextSuppressed);
}
export function isNativeAshwatthamaS2Source(state: GameState, sourceCardId: string, controllerId: string, abilityId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean): boolean {
  return abilityId === ASHWATTHAMA_TIME_ABILITY && liveAshwatthamaSource(state, sourceCardId, controllerId, ASHWATTHAMA_S2, abilityId, isTextSuppressed);
}
export function isNativeAshwatthamaS3Source(state: GameState, sourceCardId: string, controllerId: string, abilityId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean): boolean {
  return abilityId === ASHWATTHAMA_DUST_ABILITY && liveAshwatthamaSource(state, sourceCardId, controllerId, ASHWATTHAMA_S3, abilityId, isTextSuppressed);
}
/** Non-active situation IDs currently in the situation discard pile. */
export function ashwatthamaDiscardSituationCandidates(state: GameState): string[] {
  const activeIds = new Set<string>();
  if (state.currentSituationCardId) activeIds.add(state.currentSituationCardId);
  for (const extraId of state.extraActiveSituationCardIds ?? []) activeIds.add(extraId);
  // Opening pre-discard also keeps its two physically removed IDs in the
  // discard history. They are not available discard inventory.
  for (const id of state.burnedSituationCardIds ?? []) activeIds.add(id);
  for (const id of state.situationDeck ?? []) if(!isPastClimaxScheduleReference(state.situationDeck,id,state.round.roundNumber))activeIds.add(id);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of state.situationDiscardPile ?? []) {
    if (activeIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result.sort();
}

export function buildAshwatthamaCurseDecision(ctx: EffectContext, id: string): PendingDecision {
  const target: RuleNode = {
    id: ASHWATTHAMA_CURSE_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 1, max: 1 },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates: ['pay_vp', 'close'],
    min: 1,
    max: 1,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function ashwatthamaCurseLiveCandidates(state: GameState, controllerId: string): string[] {
  const pl = state.players.find(p => p.id === controllerId && p.status === 'active');
  return pl && pl.vp >= 1 ? ['pay_vp', 'close'] : ['close'];
}

/** A curse continuation is the current, just-dispatched card group of the
 * shared post-scoring cursor, not a freely queued player/source pair. */
export function ashwatthamaCurseAtTrustedWin(state: GameState, ctx: EffectContext): boolean {
  const r = state.abilityRuntime, cursor = r?.pendingPostScoringCursor, event = ctx.event;
  const result = trustedBattleOutcome(state, event, ctx.controllerId, 'win');
  if (!r || !cursor || !event || !result || state.round.activePhase !== 'battle' ||
      result.battlePhaseResolutionId !== `battle-phase:${state.round.roundNumber}` ||
      cursor.rootId !== result.resultId || r.pendingPostBattleEvents?.[0]?.id !== result.resultId ||
      cursor.stage !== 'cards' || cursor.step < 1 || !doHasProcessedEvent(r.processedEvents, event.id) ||
      r.events.some(row => row.type === 'victory_points_committed' && row.playerId === ctx.controllerId &&
        row.sourceCardId === ctx.sourceCardId && row.abilityId === ASHWATTHAMA_CURSE_ABILITY &&
        row.resultId === result.resultId && row.triggerEventId === event.id && row.details?.vpSemantic === 'cost')) return false;
  const member = cursor.groups[cursor.step - 1];
  return member?.length === 1 && member[0]!.controllerId === ctx.controllerId &&
    member[0]!.cardInstanceId === ctx.sourceCardId && member[0]!.abilityId === ASHWATTHAMA_CURSE_ABILITY &&
    ctx.abilityId === ASHWATTHAMA_CURSE_ABILITY;
}
export function validAshwatthamaCurseDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  if (!ashwatthamaCurseAtTrustedWin(state, decision.context)) return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (decision.context.abilityId !== ASHWATTHAMA_CURSE_ABILITY) return false;
  if (!isNativeAshwatthamaS1Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  const count = decision.target.count;
  if (!count || typeof count !== 'object' || Array.isArray(count)) return false;
  const limits = count as Record<string, unknown>;
  return (
    /^ashwatthama-curse-\d+$/.test(decision.id) &&
    decision.target.id === ASHWATTHAMA_CURSE_TARGET && decision.target.type === 'choice' &&
    decision.target.selection === 'choose' && limits.min === 1 && limits.max === 1 &&
    Object.keys(decision.target).sort().join(',') === 'count,id,selection,type' &&
    Object.keys(limits).sort().join(',') === 'max,min' &&
    decision.interaction === undefined &&
    decision.min === 1 && decision.max === 1 &&
    decision.candidates.length === 2 && decision.candidates[0] === 'pay_vp' && decision.candidates[1] === 'close'
  );
}

function nextAshwatthamaSituationUse(state: GameState, actor: string) {
  const r = state.abilityRuntime, round = state.round.roundNumber;
  if (!r || r.preventEffects || round < 2 || !state.players.some(p=>p.id===actor&&p.status==='active')) return;
  return ashCommittedRows(state,ASHWATTHAMA_TIME_ABILITY,round-1,undefined,actor).find(row =>
    !r.events.some(e=>(e.type===ASHWATTHAMA_EXTRA_SITUATION_EVENT||e.type===ASH_EXTRA_EMPTY) && e.triggerEventId===row.event.triggerEventId));
}
export function hasAshwatthamaExtraSituationDue(state: GameState, actor: string): boolean {
  return !!nextAshwatthamaSituationUse(state,actor);
}
/** A real due obligation with no remaining physical candidate ends once, not
 * as an unresolvable mandatory choice. Every use has its own outcome. */
export function consumeUnavailableAshwatthamaSituations(state:GameState,actor:string):void {
  const r=state.abilityRuntime;if(!r||ashwatthamaDiscardSituationCandidates(state).length)return;
  for(let use=nextAshwatthamaSituationUse(state,actor);use;use=nextAshwatthamaSituationUse(state,actor)){
    const e:SafeEvent={type:ASH_EXTRA_EMPTY,playerId:actor,controllerId:actor,sourceCardId:use.sourceId,
      abilityId:ASHWATTHAMA_TIME_ABILITY,roundNumber:state.round.roundNumber,triggerEventId:use.event.triggerEventId!,
      details:{round:String(state.round.roundNumber)}};
    appendProcessedKey(r.processedEvents,extraWitness(e));r.events.push(e);
  }
  delete r.abilityUsage[ashwatthamaExtraSituationDueKey(actor)];
}
export function ashwatthamaExtraSituationInvocation(state: GameState, actor: string): string | undefined {
  return nextAshwatthamaSituationUse(state,actor)?.event.triggerEventId;
}
export function buildAshwatthamaExtraSituationDecision(
  state: GameState,
  controllerId: string,
  id: string,
): PendingDecision | undefined {
  const candidates = ashwatthamaDiscardSituationCandidates(state);
  const use = nextAshwatthamaSituationUse(state,controllerId);
  if (!candidates.length || !use) return undefined;
  const sourceCardId = use.sourceId;
  const target: RuleNode = {
    id: ASHWATTHAMA_EXTRA_SITUATION_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 1, max: 1 },
  };
  return {
    id: `${id}:${use.event.triggerEventId}`,
    controllerId,
    target,
    candidates,
    min: 1,
    max: 1,
    context: {
      sourceCardId,
      abilityId: ASHWATTHAMA_TIME_ABILITY,
      controllerId,
      variables: { invocation: Number(use.event.triggerEventId!.slice('ashwatthama-phase-'.length)) },
      selections: {},
    },
    remainingEffects: [],
  };
}

export function validAshwatthamaExtraSituationDecision(state: GameState, decision: PendingDecision): boolean {
  if (state.round.activePhase !== 'round_start') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (decision.context.abilityId !== ASHWATTHAMA_TIME_ABILITY) return false;
  const use = nextAshwatthamaSituationUse(state,decision.controllerId);
  if (!use || decision.id!==`ashwatthama-extra-sit:${state.round.roundNumber}:${decision.controllerId}:${use.event.triggerEventId}` || decision.context.sourceCardId !== use.sourceId ||
      !exactKeys(decision.context.variables,['invocation']) || decision.context.variables.invocation !== Number(use.event.triggerEventId!.slice('ashwatthama-phase-'.length)) ||
      Object.keys(decision.context.selections).length) return false;
  const expected = ashwatthamaDiscardSituationCandidates(state);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

export function buildAshwatthamaDustDecision(
  state: GameState,
  ctx: EffectContext,
  id: string,
): PendingDecision {
  const candidates = ashwatthamaDiscardSituationCandidates(state);
  const max = Math.min(3, candidates.length);
  const target: RuleNode = {
    id: ASHWATTHAMA_DUST_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 0, max },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates,
    min: 0,
    max,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validAshwatthamaDustDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  if (state.round.activePhase !== 'action') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (!isNativeAshwatthamaS3Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  const r=state.abilityRuntime!,decl=doFindEventOfType(r.events,ASH_PHASE_EVENT,e=>e.type===ASH_PHASE_EVENT&&e.triggerEventId===decision.id);
  const proof=decl&&ashReceipt(state,decl);
  if(!decl||!proof||decl.abilityId!==ASHWATTHAMA_DUST_ABILITY||decl.controllerId!==decision.controllerId||decl.sourceCardId!==decision.context.sourceCardId||
      proof.round!==state.round.roundNumber||r.events.some(e=>e.type===ASH_DUST_EVENT&&e.triggerEventId===decision.id)||
      JSON.stringify(proof.ids)!==JSON.stringify(decision.candidates))return false;
  const expected = ashwatthamaDiscardSituationCandidates(state);
  const expectedMax = Math.min(3, expected.length);
  return (
    decision.min === 0 &&
    decision.max === expectedMax &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

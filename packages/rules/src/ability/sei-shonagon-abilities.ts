import { isActiveCardSource } from '../core/card-source-state';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { alicePhantom } from './alice-play-and-loss';
import { hasFaceUpAttackPlayEventFact, isFaceUpActualAttackPlayFact } from './attack-entry-facts';
import { groupedAt } from './moon-merge';
import { isHistoricalServantSource } from './servant-source-provenance';
import type { AbilityEvent, EffectContext, PendingDecision, RuleNode, SafeEvent } from './types';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { sha256Hex } from './portable-sha256';
import { nativeRoundAttempt } from './round-attempt-event';
import { hasSakuraOwnershipAtIndex } from './sakura-master';
import { readMeltCopyOrigin } from './meltryllis-copy-origin';

export const SEI = 'servant.sei-shonagon';
export const SEI_S1 = `${SEI}.skill.sc-sei-shonagon-1`;
export const SEI_S2 = `${SEI}.skill.sc-sei-shonagon-2`;
export const SEI_S3 = `${SEI}.skill.sc-sei-shonagon-3`;
export const SEI_SLOTS: readonly string[] = [SEI_S1, SEI_S2, SEI_S3];

export const SEI_SPRING_WIN_ABILITY = 'sc-sei-shonagon-1.spring-win-vp';
export const SEI_SPRING_WIN_EFFECT = 'sei_spring_win_vp';
export const SEI_SPRING_PLAY_ABILITY = 'sc-sei-shonagon-1.spring-inherit';
export const SEI_SPRING_PLAY_EFFECT = 'sei_spring_inherit';
export const SEI_INHERIT_ABILITY_TARGET = 'sei-inherit-phase-ability';

export const SEI_FULL_MOON_ABILITY = 'sc-sei-shonagon-2.full-moon';
export const SEI_FULL_MOON_EFFECT = 'sei_full_moon';
export const SEI_FULL_MOON_TARGET = 'sei-full-moon-cards';

export const SEI_PILLOW_BOOK_ABILITY = 'sc-sei-shonagon-3.pillow-book';
export const SEI_PILLOW_BOOK_EFFECT = 'sei_pillow_book';

export const SEI_SPRING_POWER_KEY = 'sei-spring-power';

export function isHistoricalSeiSource(
  state: GameState,
  sourceId: string,
  definitionId: string,
  actor: string,
  round: number,
  beforeIndex: number,
): boolean {
  return isHistoricalServantSource(state, sourceId, definitionId, actor, round, beforeIndex, SEI, SEI_SLOTS);
}

export function seiSpringVpCapKey(seiPlayerId: string, roundNumber: number): string {
  return `sei-spring-vp:${seiPlayerId}:${roundNumber}`;
}

export function seiFullMoonSourceMap(state: GameState): Record<string, string> {
  const mode = (state as unknown as { modeState?: Record<string, unknown> }).modeState;
  const map = mode?.seiFullMoonSources;
  return map && typeof map === 'object' ? (map as Record<string, string>) : {};
}

export function seiInheritedAbilityMap(state: GameState): Record<string, string> {
  const mode = (state as unknown as { modeState?: Record<string, unknown> }).modeState;
  const map = mode?.seiInheritedAbilities;
  return map && typeof map === 'object' ? (map as Record<string, string>) : {};
}

export function seiFullMoonSourceKey(cardInstanceId: string, roundNumber: number): string {
  return `${cardInstanceId}:${roundNumber}`;
}

export function seiInheritedAbilityKey(cardInstanceId: string, roundNumber: number): string {
  return `${cardInstanceId}:${roundNumber}`;
}

export function seiCopyPerGameKey(cardInstanceId: string): string {
  return `sei-copy-per-game:${cardInstanceId}`;
}

export const SEI_COPY_CREATED='sei_pillow_book_copy_created';
const COPY_PROOF='sei-pillow-book-copy:';
const exact=(o:object,names:readonly string[])=>Object.keys(o).length===names.length&&names.every(k=>Object.prototype.hasOwnProperty.call(o,k));
const copyProof=(e:SafeEvent)=>COPY_PROOF+sha256Hex(JSON.stringify([e.sourceCardId,e.cardInstanceId,e.controllerId,e.playerId,e.roundNumber,e.battlefieldId,e.abilityId,e.details?.definitionId]));
function validPillowCopyReceipt(state:GameState,e:SafeEvent):boolean {
  const r=state.abilityRuntime;
  if(!r||!exact(e,['type','sourceCardId','cardInstanceId','controllerId','playerId','roundNumber','battlefieldId','abilityId','details'])||
    e.type!==SEI_COPY_CREATED||e.abilityId!==SEI_PILLOW_BOOK_ABILITY||!e.playerId||!e.controllerId||e.playerId===e.controllerId||
    !e.sourceCardId||!e.cardInstanceId||!e.battlefieldId||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>state.round.roundNumber||
    !e.details||!exact(e.details,['definitionId'])||e.details.definitionId!==SEI_S1||
    !state.players.some(p=>p.id===e.playerId)||!doHasProcessedEvent(r.processedEvents,copyProof(e)))return false;
  const c=state.cards.find(c=>c.instanceId===e.cardInstanceId),creator=state.cards.find(c=>c.instanceId===e.sourceCardId);
  return !!c&&!!creator&&c.definitionId===SEI_S1&&c.generatedBy===creator.instanceId&&
    r.abilityUsage[seiCopyPerGameKey(c.instanceId)]===1&&
    (c.ownerPlayerId===e.playerId||hasSakuraOwnershipAtIndex(state,c,e.playerId,c.ownerPlayerId,r.events.length))&&
    isHistoricalSeiSource(state,creator.instanceId,SEI_S3,e.controllerId,e.roundNumber!,r.events.indexOf(e));
}
/** Only the actual, already authorized Pillow Book effect creates this receipt. */
export function recordSeiPillowCopy(state:GameState,ctx:EffectContext,copyId:string,recipient:string,battlefieldId:LocationId):void {
  const r=state.abilityRuntime!;
  const e:SafeEvent={type:SEI_COPY_CREATED,sourceCardId:ctx.sourceCardId,cardInstanceId:copyId,controllerId:ctx.controllerId,playerId:recipient,
    roundNumber:state.round.roundNumber,battlefieldId,abilityId:SEI_PILLOW_BOOK_ABILITY,details:{definitionId:SEI_S1}};
  r.events.push(e);appendProcessedKey(r.processedEvents,copyProof(e));
}
function isAuthenticPillowBookCopy(state:GameState, sourceCardId:string):boolean {
  const r=state.abilityRuntime;if(!r)return false;
  const rows=doEventsOfType(r.events,SEI_COPY_CREATED).filter(e=>e.type===SEI_COPY_CREATED&&e.cardInstanceId===sourceCardId);
  return rows.length===1&&validPillowCopyReceipt(state,rows[0]!);
}
/** Pillow copies use the existing physical-play count, not the outcome of their ability. */
export function isSeiPillowPhysicalCopy(state:GameState,id:string):boolean {
  return id.includes('-'+SEI_S1+'-copy-')&&isAuthenticPillowBookCopy(state,id);
}
export function seiPillowCopySpent(state:GameState,id:string):boolean {
  return isSeiPillowPhysicalCopy(state,id)&&(state.abilityRuntime?.cardPlayCountByInstance?.[id]??0)>=1;
}
const PILLOW_PLAYED='sei_pillow_book_copy_played',PILLOW_PLAY_PROOF='sei-pillow-book-play:';
const pillowPlayProof=(e:SafeEvent)=>PILLOW_PLAY_PROOF+sha256Hex(JSON.stringify([e.sourceCardId,e.playerId,e.roundNumber,e.details]));
export function recordSeiPillowPhysicalPlay(state:GameState,id:string,faceDown:boolean):boolean {
  const r=state.abilityRuntime,c=state.cards.find(c=>c.instanceId===id),cs=r?.cardState[id];
  if(!r||!c||!cs||!isSeiPillowPhysicalCopy(state,id)||r.cardPlayCountByInstance?.[id]!==1||
    cs.playedRound!==state.round.roundNumber||!Number.isSafeInteger(cs.playedAtSequence)||cs.playedAtSequence!<1||
    !r.attackPlayFacts?.some(f=>f.instanceId===id&&f.definitionId===SEI_S1&&f.playerId===c.controllerPlayerId&&f.round===state.round.roundNumber&&isFaceUpActualAttackPlayFact(f)!==faceDown)||
    doEventsOfType(r.events,PILLOW_PLAYED).some(e=>e.sourceCardId===id))return false;
  const e:SafeEvent={type:PILLOW_PLAYED,sourceCardId:id,playerId:c.controllerPlayerId,roundNumber:state.round.roundNumber,visibility:c.controllerPlayerId,
    details:{sequence:String(cs.playedAtSequence),attempt:String(nativeRoundAttempt(state)),playOrientation:faceDown?'face_down':'face_up'}};
  r.events.push(e);appendProcessedKey(r.processedEvents,pillowPlayProof(e));return true;
}
function validSeiPillowPlayHistory(state:GameState,created:SafeEvent[]):boolean {
  const r=state.abilityRuntime!,rows=doEventsOfType(r.events,PILLOW_PLAYED).filter(e=>e.type===PILLOW_PLAYED),keys=processedKeysWithPrefix(r.processedEvents,PILLOW_PLAY_PROOF);
  if(rows.length!==keys.length)return false;
  const used=new Set<string>();
  for(const e of rows){
    const d=e.details,id=e.sourceCardId,seq=Number(d?.sequence),attempt=Number(d?.attempt),cs=id?r.cardState[id]:undefined;
    const origin=created.find(row=>row.cardInstanceId===id),index=r.events.indexOf(e);
    if(!id||!e.playerId||!d||!exact(e,['type','sourceCardId','playerId','roundNumber','visibility','details'])||!exact(d,['sequence','attempt','playOrientation'])||
      e.visibility!==e.playerId||!state.players.some(p=>p.id===e.playerId)||!origin||r.events.indexOf(origin)>=index||
      !Number.isSafeInteger(e.roundNumber)||e.roundNumber!<origin.roundNumber!||e.roundNumber!>state.round.roundNumber||
      !Number.isSafeInteger(seq)||seq<1||seq>r.sequence||String(seq)!==d.sequence||!Number.isSafeInteger(attempt)||attempt<0||String(attempt)!==d.attempt||
      attempt!==nativeRoundAttempt(state,e.roundNumber!,index)||!['face_down','face_up'].includes(d.playOrientation??'')||used.has(id)||
      !cs||cs.playedRound!==e.roundNumber||cs.playedAtSequence!==seq||r.cardPlayCountByInstance?.[id]!==1||
      !doHasProcessedEvent(r.processedEvents,pillowPlayProof(e)))return false;
    if(e.roundNumber===state.round.roundNumber&&attempt===nativeRoundAttempt(state)&&
      !r.attackPlayFacts?.some(f=>f.instanceId===id&&f.definitionId===SEI_S1&&f.playerId===e.playerId&&f.round===e.roundNumber&&isFaceUpActualAttackPlayFact(f)===(d.playOrientation==='face_up')))return false;
    used.add(id);
  }
  return created.every(e=>{
    const id=e.cardInstanceId!,cs=r.cardState[id];
    return used.has(id)?r.cardPlayCountByInstance?.[id]===1:
      r.cardPlayCountByInstance?.[id]===undefined&&cs?.playedAtSequence===undefined;
  });
}
export function validSeiPillowHistory(state:GameState):boolean {
  const r=state.abilityRuntime;if(!r)return true;
  const rows=doEventsOfType(r.events,SEI_COPY_CREATED).filter(e=>e.type===SEI_COPY_CREATED);
  const keys=processedKeysWithPrefix(r.processedEvents,COPY_PROOF);
  const usage=Object.keys(r.abilityUsage).filter(k=>k.startsWith('sei-copy-per-game:'));
  const ids=new Set(rows.map(e=>e.cardInstanceId));
  return ids.size===rows.length&&keys.length===rows.length&&usage.length===rows.length&&
    rows.every(e=>validPillowCopyReceipt(state,e))&&validSeiPillowPlayHistory(state,rows)&&usage.every(k=>ids.has(k.slice('sei-copy-per-game:'.length)))&&
    state.cards.every(c=>!c.instanceId.includes('-'+SEI_S1+'-copy-')||ids.has(c.instanceId));
}

const FULL_MOON_PLAY='sei_full_moon_played';
const FULL_MOON_PROOF='sei-full-moon-play:';
const fullMoonProof=(e:SafeEvent)=>FULL_MOON_PROOF+sha256Hex(JSON.stringify([e.roundNumber,e.controllerId,e.playerId,e.sourceCardId,e.cardInstanceId,e.abilityId]));
/** Called in the same authoritative selection/payment transaction as playBatch. */
export function recordSeiFullMoonPlay(state:GameState,ctx:EffectContext,cardId:string,owner:string):void {
  const r=state.abilityRuntime!,e:SafeEvent={type:FULL_MOON_PLAY,roundNumber:state.round.roundNumber,controllerId:ctx.controllerId,playerId:owner,
    sourceCardId:ctx.sourceCardId,cardInstanceId:cardId,abilityId:SEI_FULL_MOON_ABILITY};
  r.events.push(e);appendProcessedKey(r.processedEvents,fullMoonProof(e));
}
export function validSeiFullMoonHistory(state:GameState):boolean {
  const r=state.abilityRuntime;if(!r)return true;
  const mode=(state as GameState&{modeState?:Record<string,unknown>}).modeState;
  const raw=mode?.seiFullMoonSources;
  if(raw!==undefined&&(!raw||typeof raw!=='object'||Array.isArray(raw)))return false;
  const map=seiFullMoonSourceMap(state),rows=doEventsOfType(r.events,FULL_MOON_PLAY).filter(e=>e.type===FULL_MOON_PLAY);
  const keys=processedKeysWithPrefix(r.processedEvents,FULL_MOON_PROOF),seen=new Set<string>();
  if(rows.length!==keys.length||Object.keys(map).length!==rows.length)return false;
  return rows.every(e=>{
    if(!exact(e,['type','roundNumber','controllerId','playerId','sourceCardId','cardInstanceId','abilityId'])||
      !e.controllerId||!e.playerId||e.controllerId===e.playerId||!e.sourceCardId||!e.cardInstanceId||
      e.abilityId!==SEI_FULL_MOON_ABILITY||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>state.round.roundNumber||
      !state.players.some(p=>p.id===e.playerId)||!doHasProcessedEvent(r.processedEvents,fullMoonProof(e)))return false;
    const key=seiFullMoonSourceKey(e.cardInstanceId,e.roundNumber!),physical=state.cards.find(c=>c.instanceId===e.cardInstanceId);
    const historicalTarget=physical?physical.definitionId===SEI_S1&&
      (isAuthenticPillowBookCopy(state,physical.instanceId)||isHistoricalSeiSource(state,physical.instanceId,SEI_S1,e.playerId,e.roundNumber!,r.events.indexOf(e))):
      e.roundNumber!<state.round.roundNumber&&readMeltCopyOrigin(state,e.cardInstanceId,e.playerId,e.roundNumber!,true)?.definitionId===SEI_S1;
    if(seen.has(key)||map[key]!==e.playerId||!historicalTarget||
      !isHistoricalSeiSource(state,e.sourceCardId,SEI_S2,e.controllerId,e.roundNumber!,r.events.indexOf(e)))return false;
    seen.add(key);return true;
  });
}
/** Existing transient value clearance remains authoritative on close/leave/replay. */
export function validSeiStoredValues(state:GameState):boolean {
  const r=state.abilityRuntime;if(!r)return true;
  return state.cards.every(c=>{
    const cs=r.cardState[c.instanceId],value=cs?.values?.[SEI_SPRING_POWER_KEY];
    if(value===undefined)return true;
    if(c.definitionId!==SEI_S1||!Number.isSafeInteger(value)||value<0||value>10||!isActiveCardSource(state,c.instanceId)||cs?.playedRound!==state.round.roundNumber||
      !(isAuthenticPillowBookCopy(state,c.instanceId)||isHistoricalSeiSource(state,c.instanceId,SEI_S1,c.ownerPlayerId,state.round.roundNumber,r.events.length)||
      isHistoricalSeiSource(state,c.instanceId,SEI_S1,c.controllerPlayerId,state.round.roundNumber,r.events.length)))return false;
    const fact=[...(r.attackPlayFacts??[])].reverse().find(f=>f.round===state.round.roundNumber&&f.instanceId===c.instanceId&&f.definitionId===SEI_S1&&isFaceUpActualAttackPlayFact(f));
    if(!fact)return false;
    const original=seiFullMoonSourceMap(state)[seiFullMoonSourceKey(c.instanceId,state.round.roundNumber)]??fact.playerId;
    return value===seiComputeSpringInheritance(state,original).power;
  });
}

/** Exact authenticated S1 source gate: native/Book/copy Sei S1 or genuine Pillow Book per-game copy. */
export function isNativeSeiS1Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  if (abilityId !== SEI_SPRING_WIN_ABILITY && abilityId !== SEI_SPRING_PLAY_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  if (
    !src ||
    src.definitionId !== SEI_S1 ||
    src.controllerPlayerId !== controllerId ||
    !['attack_area', 'field'].includes(src.zone) ||
    !isActiveCardSource(state, sourceCardId) ||
    isTextSuppressed?.(state, sourceCardId)
  ) {
    return false;
  }
  return (
    isAuthenticPillowBookCopy(state, sourceCardId) ||
    isHistoricalSeiSource(state, sourceCardId, SEI_S1, src.ownerPlayerId, state.round.roundNumber, r.events.length) ||
    isHistoricalSeiSource(state, sourceCardId, SEI_S1, controllerId, state.round.roundNumber, r.events.length)
  );
}

/** Exact authenticated S2 source gate (native, genuine Book replacement, Melt/Amakusa copy, or Sakura transfer). */
export function isNativeSeiS2Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  if (abilityId !== SEI_FULL_MOON_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === SEI_S2 &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    !isTextSuppressed?.(state, sourceCardId) &&
    isHistoricalSeiSource(state, sourceCardId, SEI_S2, controllerId, state.round.roundNumber, r.events.length),
  );
}

/** Exact authenticated S3 source gate (native, genuine Book replacement, Melt/Amakusa copy, or Sakura transfer). */
export function isNativeSeiS3Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  if (abilityId !== SEI_PILLOW_BOOK_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === SEI_S3 &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    !isTextSuppressed?.(state, sourceCardId) &&
    isHistoricalSeiSource(state, sourceCardId, SEI_S3, controllerId, state.round.roundNumber, r.events.length),
  );
}

type BasicFact=NonNullable<NonNullable<GameState['abilityRuntime']>['attackPlayFacts']>[number];
type SeiBasicPlay={eventId:string;instanceId:string;playerId:string;definitionId:string;effectiveDefinitionId:string;retainsOriginalAttributes:boolean;sequence:number};
type SeiBasicWindow={round:number;attempt:number;rows:SeiBasicPlay[]};
type SeiBasicHistory={current?:SeiBasicWindow;previous?:SeiBasicWindow};
const PLAY_PROOF='sei-basic-play:';
const playPrefix=(round:number,attempt:number)=>PLAY_PROOF+round+':'+attempt+':';
const playKey=(window:SeiBasicWindow,row:SeiBasicPlay)=>playPrefix(window.round,window.attempt)+row.eventId+':'+
  sha256Hex(JSON.stringify([row.instanceId,row.playerId,row.definitionId,row.effectiveDefinitionId,row.retainsOriginalAttributes,row.sequence]));
const history=(s:GameState):SeiBasicHistory|undefined=>(s as GameState&{modeState?:Record<string,unknown>}).modeState?.seiBasicHistory as SeiBasicHistory|undefined;
function basicPower(state:GameState,id:string):number|undefined {
  const d=state.abilityRuntime?.pack.cards[id],base=d?.cardFace.basePower;
  return d?.cardType==='basic_attack'&&typeof base==='number'&&Number.isFinite(base)&&base>=0?base:undefined;
}
function sameActualFact(f:BasicFact,row:SeiBasicPlay,round:number):boolean {
  return f.round===round&&f.playerId===row.playerId&&f.instanceId===row.instanceId&&f.definitionId===row.definitionId&&isFaceUpActualAttackPlayFact(f)&&
    (f.effectiveDefinitionId??f.definitionId)===row.effectiveDefinitionId&&Boolean(f.conversionRetainsOriginalAttributes)===row.retainsOriginalAttributes;
}
/** Formal attack producers pass only their actual emitted play event, never a residual activation or a generic caller event. */
export function recordSeiBasicPlay(state:GameState,event:AbilityEvent):void {
  const r=state.abilityRuntime;
  if(!r||!r.pack.cards[SEI_S1]||event.type!=='on_card_played'||!event.playerId||!event.sourceCardId||!/^play-[0-9]+$/.test(event.id)||
    !hasFaceUpAttackPlayEventFact(event,event.sourceCardId,event.playerId,'basic_attack'))return;
  const entity=state.cards.find(c=>c.instanceId===event.sourceCardId),seq=entity&&r.cardState[entity.instanceId]?.playedAtSequence;
  if(!entity||!Number.isSafeInteger(seq)||seq!<1)return;
  const fact=[...(r.attackPlayFacts??[])].reverse().find(f=>f.round===state.round.roundNumber&&f.instanceId===entity.instanceId&&
    f.playerId===event.playerId&&f.definitionId===entity.definitionId&&isFaceUpActualAttackPlayFact(f));
  if(!fact||basicPower(state,fact.effectiveDefinitionId??fact.definitionId)===undefined)return;
  const mode=(state as GameState&{modeState?:Record<string,unknown>}).modeState??={};
  const h=mode.seiBasicHistory??={};
  const ledger=h as SeiBasicHistory;
  const round=state.round.roundNumber,attempt=nativeRoundAttempt(state);
  const window=ledger.current??={round,attempt,rows:[]};
  const row:SeiBasicPlay={eventId:event.id,instanceId:fact.instanceId,playerId:fact.playerId,definitionId:fact.definitionId,
    effectiveDefinitionId:fact.effectiveDefinitionId??fact.definitionId,retainsOriginalAttributes:!!fact.conversionRetainsOriginalAttributes,sequence:seq!};
  if(window.round!==round||window.attempt!==attempt||window.rows.some(p=>p.eventId===row.eventId||p.sequence===row.sequence))return;
  window.rows.push(row);window.rows.sort((a,b)=>a.sequence-b.sequence);appendProcessedKey(r.processedEvents,playKey(window,row));
}
export function rotateSeiBasicHistory(state:GameState,newRound:number):void {
  const h=history(state);
  if(!h)return;
  const current=h.current;
  if(current&&current.round===newRound-1&&newRound===state.round.roundNumber+1&&current.attempt===nativeRoundAttempt(state))h.previous=current;
  else delete h.previous;
  delete h.current;
}
export function resetSeiCurrentBasicHistory(state:GameState):void {
  const h=history(state);if(h)delete h.current;
  const chosen=seiInheritedAbilityMap(state);for(const key of Object.keys(chosen))if(key.endsWith(':'+state.round.roundNumber))delete chosen[key];
}
function validBasicWindow(state:GameState,window:SeiBasicWindow|undefined,round:number,current:boolean):boolean {
  const r=state.abilityRuntime!,attempt=nativeRoundAttempt(state,round),keys=processedKeysWithPrefix(r.processedEvents,playPrefix(round,attempt));
  if(!window)return keys.length===0;
  if(!window||typeof window!=='object'||Array.isArray(window)||!exact(window,['round','attempt','rows'])||
    window.round!==round||window.attempt!==attempt||!Array.isArray(window.rows)||window.rows.length!==keys.length)return false;
  const ids=new Set<string>(),seqs=new Set<number>();let last=0;
  return window.rows.every(row=>{
    if(!row||typeof row!=='object'||Array.isArray(row)||!exact(row,['eventId','instanceId','playerId','definitionId','effectiveDefinitionId','retainsOriginalAttributes','sequence'])||
      typeof row.eventId!=='string'||!/^play-[0-9]+$/.test(row.eventId)||typeof row.instanceId!=='string'||typeof row.playerId!=='string'||
      typeof row.definitionId!=='string'||typeof row.effectiveDefinitionId!=='string'||typeof row.retainsOriginalAttributes!=='boolean'||
      !Number.isSafeInteger(row.sequence)||row.sequence<=last||row.sequence>r.sequence||ids.has(row.eventId)||seqs.has(row.sequence)||
      basicPower(state,row.effectiveDefinitionId)===undefined||!r.pack.cards[row.definitionId]||
      !state.players.some(p=>p.id===row.playerId)||
      !doHasProcessedEvent(r.processedEvents,playKey(window,row))||
      (current?!(r.attackPlayFacts??[]).some(f=>sameActualFact(f,row,round)):!doHasProcessedEvent(r.processedEvents,row.eventId)))return false;
    ids.add(row.eventId);seqs.add(row.sequence);last=row.sequence;return true;
  });
}
export function validSeiBasicHistory(state:GameState):boolean {
  const r=state.abilityRuntime;if(!r)return true;
  const h=history(state);
  if(h!==undefined&&(!h||typeof h!=='object'||Array.isArray(h)||Object.keys(h).some(k=>!['current','previous'].includes(k))))return false;
  return validBasicWindow(state,h?.current,state.round.roundNumber,true)&&validBasicWindow(state,h?.previous,state.round.roundNumber-1,false);
}

/** Immutable previous-round identity, with one entry per real play sequence. */
export function seiComputeSpringInheritance(state: GameState, targetPlayerId: string): {
  power: number;
  attributes: string[];
  phaseAbilityOptions: string[];
} {
  const r=state.abilityRuntime;
  const window=history(state)?.previous;
  if(!r||!window||window.round!==state.round.roundNumber-1||!validBasicWindow(state,window,window.round,false))return {power:0,attributes:[],phaseAbilityOptions:[]};
  let totalPower=0;const attrSet=new Set<string>(),abilitySet=new Set<string>();
  for(const row of window.rows) {
    if(row.playerId!==targetPlayerId)continue;
    const def=r.pack.cards[row.effectiveDefinitionId];
    if(!def)continue;
    totalPower+=basicPower(state,def.id)??0;
    for(const attr of Array.isArray(def.cardFace.attributes)?def.cardFace.attributes:[])if(typeof attr==='string')attrSet.add(attr);
    const original=r.pack.cards[row.definitionId]?.cardFace.attributes;
    if(row.retainsOriginalAttributes&&Array.isArray(original))for(const attr of original)if(typeof attr==='string')attrSet.add(attr);
    for(const ab of def.abilities)if(ab.kind==='phase_action')abilitySet.add(def.id+'::'+ab.id);
  }
  return {power:Math.min(10,totalPower),attributes:[...attrSet],phaseAbilityOptions:[...abilitySet].sort()};
}

const INHERIT_START='sei_spring_on_play_committed',INHERIT_CHOICE='sei_spring_selection_committed';
const INHERIT_PROOF='sei-spring-inherit:';
const inheritProof=(e:SafeEvent)=>INHERIT_PROOF+sha256Hex(JSON.stringify([e.type,e.roundNumber,e.playerId,e.sourceCardId,e.triggerEventId,e.abilityId,e.details]));
const choiceRow=(e:SafeEvent)=>JSON.stringify([e.roundNumber,e.playerId,e.sourceCardId,e.triggerEventId,e.details?.sequence,e.details?.attempt]);
const modeOfSei=(s:GameState)=>(s as GameState&{modeState?:Record<string,unknown>}).modeState??{};
const exactOptions=(raw:unknown):string[]|undefined=>{
  if(typeof raw!=='string')return;
  try {const options=JSON.parse(raw);return Array.isArray(options)&&options.every(x=>typeof x==='string')&&
    new Set(options).size===options.length&&JSON.stringify([...options].sort())===raw?options:undefined;}catch{return;}
};
const playRows=(state:GameState,type:string)=>state.abilityRuntime?doEventsOfType(state.abilityRuntime.events,type).filter(e=>e.type===type):[];
const validNativeInheritanceSource=(state:GameState,e:SafeEvent)=>{
  const r=state.abilityRuntime!,physical=state.cards.find(c=>c.instanceId===e.sourceCardId);
  if(!e.sourceCardId||!e.playerId||!e.details?.inheritFrom||physical&&physical.definitionId!==SEI_S1)return false;
  const index=r.events.indexOf(e),original=e.details.inheritFrom;
  const fullMoon=playRows(state,FULL_MOON_PLAY).some(row=>row.cardInstanceId===e.sourceCardId&&row.roundNumber===e.roundNumber&&
    row.controllerId===e.playerId&&row.playerId===original&&r.events.indexOf(row)<index&&doHasProcessedEvent(r.processedEvents,fullMoonProof(row)));
  if(original!==e.playerId&&!fullMoon)return false;
  // A real expired infection may disappear physically; it is historical only, never a live source.
  if(!physical)return e.roundNumber!<state.round.roundNumber&&readMeltCopyOrigin(state,e.sourceCardId,original,e.roundNumber!,true)?.definitionId===SEI_S1;
  return isAuthenticPillowBookCopy(state,physical.instanceId)||isHistoricalSeiSource(state,physical.instanceId,SEI_S1,original,e.roundNumber!,index);
};
/** One inherited option offer per actual face-up play; no choice is inferred from a saved mode map. */
export function recordSeiSpringPlay(state:GameState,ctx:EffectContext,inheritFrom:string,options:string[],power:number):boolean {
  const r=state.abilityRuntime,cs=r?.cardState[ctx.sourceCardId];
  if(!r||!cs||!Number.isSafeInteger(cs.playedAtSequence)||!ctx.event||ctx.event.type!=='on_card_played'||
    ctx.event.playerId!==ctx.controllerId||ctx.event.sourceCardId!==ctx.sourceCardId||!/^play-[0-9]+$/.test(ctx.event.id))return false;
  const e:SafeEvent={type:INHERIT_START,roundNumber:state.round.roundNumber,playerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,
    abilityId:SEI_SPRING_PLAY_ABILITY,triggerEventId:ctx.event.id,details:{sequence:String(cs.playedAtSequence),attempt:String(nativeRoundAttempt(state)),
      inheritFrom,options:JSON.stringify(options),power:String(power)}};
  if(playRows(state,INHERIT_START).some(row=>choiceRow(row)===choiceRow(e)))return false;
  const selections=modeOfSei(state).seiInheritedAbilities as Record<string,string>|undefined;
  if(selections)delete selections[seiInheritedAbilityKey(ctx.sourceCardId,state.round.roundNumber)];
  r.events.push(e);appendProcessedKey(r.processedEvents,inheritProof(e));return true;
}
function committedSeiSpringOffer(state:GameState,ctx:EffectContext,options:readonly string[]):SafeEvent|undefined {
  const r=state.abilityRuntime;if(!r||ctx.abilityId!==SEI_SPRING_PLAY_ABILITY||!ctx.event||
    ctx.event.sourceCardId!==ctx.sourceCardId||ctx.event.playerId!==ctx.controllerId||ctx.event.type!=='on_card_played')return;
  const rows=playRows(state,INHERIT_START).filter(e=>e.sourceCardId===ctx.sourceCardId&&e.playerId===ctx.controllerId&&
    e.roundNumber===state.round.roundNumber&&e.triggerEventId===ctx.event!.id&&e.details?.attempt===String(nativeRoundAttempt(state))&&
    e.details.options===JSON.stringify(options));
  if(rows.length!==1)return;
  const start=rows[0]!;
  if(!doHasProcessedEvent(r.processedEvents,inheritProof(start))||!validNativeInheritanceSource(state,start)||
    playRows(state,INHERIT_CHOICE).some(e=>choiceRow(e)===choiceRow(start)))return;
  return start;
}
export function recordSeiSpringChoice(state:GameState,ctx:EffectContext,selected:string|undefined,expiredOptions?:readonly string[]):boolean {
  const r=state.abilityRuntime,cs=r?.cardState[ctx.sourceCardId];
  if(!r||!ctx.event||(!cs&&!expiredOptions)||expiredOptions&&selected!==undefined)return false;
  const starts=playRows(state,INHERIT_START).filter(e=>e.sourceCardId===ctx.sourceCardId&&e.playerId===ctx.controllerId&&e.roundNumber===state.round.roundNumber&&
    e.triggerEventId===ctx.event!.id&&e.details?.attempt===String(nativeRoundAttempt(state))&&
    (expiredOptions ? e.details.options===JSON.stringify(expiredOptions) : e.details.sequence===String(cs?.playedAtSequence)));
  if(starts.length!==1)return false;
  const start=starts[0]!,options=exactOptions(start.details?.options);
  if(!options?.length||committedSeiSpringOffer(state,ctx,options)!==start||selected!==undefined&&!options.includes(selected))return false;
  const e:SafeEvent={type:INHERIT_CHOICE,roundNumber:state.round.roundNumber,playerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,abilityId:SEI_SPRING_PLAY_ABILITY,
    triggerEventId:ctx.event.id,details:{sequence:start.details!.sequence!,attempt:start.details!.attempt!,choice:selected??''}};
  r.events.push(e);appendProcessedKey(r.processedEvents,inheritProof(e));return true;
}
export function validSeiSpringChoices(state:GameState):boolean {
  const r=state.abilityRuntime;if(!r)return true;
  const starts=playRows(state,INHERIT_START),choices=playRows(state,INHERIT_CHOICE),keys=processedKeysWithPrefix(r.processedEvents,INHERIT_PROOF);
  if(keys.length!==starts.length+choices.length)return false;
  const indexed=new Map<string,SafeEvent>(),chosen=new Map<string,SafeEvent>();
  for(const e of starts){
    const d=e.details,options=exactOptions(d?.options),seq=Number(d?.sequence),attempt=Number(d?.attempt),power=Number(d?.power);
    if(!exact(e,['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId','details'])||!d||
      !exact(d,['sequence','attempt','inheritFrom','options','power'])||!e.playerId||!e.sourceCardId||!e.triggerEventId||!/^play-[0-9]+$/.test(e.triggerEventId)||
      e.abilityId!==SEI_SPRING_PLAY_ABILITY||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>state.round.roundNumber||
      !Number.isSafeInteger(seq)||seq<1||seq>r.sequence||String(seq)!==d.sequence||!Number.isSafeInteger(attempt)||attempt<0||String(attempt)!==d.attempt||
      attempt!==nativeRoundAttempt(state,e.roundNumber!,r.events.indexOf(e))||!Number.isSafeInteger(power)||power<0||power>10||String(power)!==d.power||
      !state.players.some(p=>p.id===d.inheritFrom)||!options||!validNativeInheritanceSource(state,e)||
      !doHasProcessedEvent(r.processedEvents,inheritProof(e))||!doHasProcessedEvent(r.processedEvents,e.triggerEventId)||indexed.has(choiceRow(e)))return false;
    if(e.roundNumber===state.round.roundNumber&&attempt===nativeRoundAttempt(state)){
      const history=seiComputeSpringInheritance(state,d.inheritFrom!);
      if(history.power!==power||JSON.stringify(history.phaseAbilityOptions)!==d.options||
        !(r.attackPlayFacts??[]).some(f=>f.round===e.roundNumber&&f.instanceId===e.sourceCardId&&f.playerId===e.playerId&&f.definitionId===SEI_S1&&isFaceUpActualAttackPlayFact(f)))return false;
    }
    indexed.set(choiceRow(e),e);
  }
  for(const e of choices){
    const parent=indexed.get(choiceRow(e)),d=e.details;
    if(!parent||!exact(e,['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId','details'])||!d||
      !exact(d,['sequence','attempt','choice'])||e.abilityId!==SEI_SPRING_PLAY_ABILITY||typeof d.choice!=='string'||
      !exactOptions(parent.details?.options)?.length||(d.choice!==''&&!exactOptions(parent.details?.options)?.includes(d.choice))||
      r.events.indexOf(e)<=r.events.indexOf(parent)||!doHasProcessedEvent(r.processedEvents,inheritProof(e))||chosen.has(choiceRow(e)))return false;
    chosen.set(choiceRow(e),e);
  }
  const latest=new Map<string,SafeEvent>();const unresolved=new Set<string>();
  for(const e of starts){
    if(Number(e.details!.attempt)!==nativeRoundAttempt(state,e.roundNumber!))continue;
    latest.set(seiInheritedAbilityKey(e.sourceCardId!,e.roundNumber!),e);
    if(exactOptions(e.details?.options)!.length&&!chosen.has(choiceRow(e))){
      if(e.roundNumber!==state.round.roundNumber)return false;
      // Match the exact active queued or pending context, not just an arbitrary skill name.
      unresolved.add(JSON.stringify([e.sourceCardId,e.playerId,e.triggerEventId,e.details!.options]));
    }
  }
  const expected:Record<string,string>={};
  for(const [k,e] of latest){const choice=chosen.get(choiceRow(e))?.details?.choice;if(choice)expected[k]=choice;}
  const mode=modeOfSei(state),raw=mode.seiInheritedAbilities;
  if(raw!==undefined&&(!raw||typeof raw!=='object'||Array.isArray(raw)))return false;
  const actual=seiInheritedAbilityMap(state);
  if(Object.keys(actual).length!==Object.keys(expected).length||Object.entries(expected).some(([k,v])=>actual[k]!==v))return false;
  const active=new Set<string>();
  const pending=r.pendingDecision;
  if(pending?.target?.id===SEI_INHERIT_ABILITY_TARGET){
    if(pending.controllerId!==pending.context.controllerId||!committedSeiSpringOffer(state,pending.context,pending.candidates))return false;
    active.add(JSON.stringify([pending.context.sourceCardId,pending.controllerId,pending.context.event?.id,JSON.stringify(pending.candidates)]));
  }
  const queue=mode.seiPendingInherits;
  if(queue!==undefined){
    if(!Array.isArray(queue)||!queue.length)return false;
    for(const item of queue){
      if(!item?.ctx||!Array.isArray(item.options)||!committedSeiSpringOffer(state,item.ctx,item.options))return false;
      const key=JSON.stringify([item.ctx.sourceCardId,item.ctx.controllerId,item.ctx.event?.id,JSON.stringify(item.options)]);
      if(active.has(key))return false;active.add(key);
    }
  }
  return active.size===unresolved.size&&[...active].every(id=>unresolved.has(id));
}

export function buildSeiInheritAbilityDecision(
  ctx: EffectContext,
  id: string,
  options: string[],
): PendingDecision {
  const target: RuleNode = {
    id: SEI_INHERIT_ABILITY_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 0, max: 1 },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates: [...options],
    min: 0,
    max: 1,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validSeiInheritAbilityDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (decision.context.abilityId !== SEI_SPRING_PLAY_ABILITY) return false;
  if (!isNativeSeiS1Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  const overrideOwner = seiFullMoonSourceMap(state)[seiFullMoonSourceKey(decision.context.sourceCardId, state.round.roundNumber)];
  const inheritFromPlayerId = typeof overrideOwner === 'string' ? overrideOwner : decision.controllerId;
  const expected = seiComputeSpringInheritance(state, inheritFromPlayerId).phaseAbilityOptions;
  const start=committedSeiSpringOffer(state,decision.context,decision.candidates);
  if(!start||start.details?.sequence!==String(state.abilityRuntime?.cardState[decision.context.sourceCardId]?.playedAtSequence))return false;
  return (
    decision.min === 0 &&
    decision.max === 1 &&
    expected.length > 0 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

/** Resume exact committed offers after the shared window stack is idle. */
export function drainSeiPendingInherits(
  state: GameState,
  nextDecisionId: () => string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const r = state.abilityRuntime;
  if (!r || r.responseWindows.length || r.hostRequests.length) return true;
  const mode = modeOfSei(state);
  const queue = mode.seiPendingInherits as Array<{ctx:EffectContext;options:string[]}> | undefined;
  while (queue?.length && !r.pendingDecision) {
    const item = queue[0]!;
    const start=committedSeiSpringOffer(state,item.ctx,item.options);
    if(!start)return false;
    if (!isNativeSeiS1Source(state,item.ctx.sourceCardId,item.ctx.controllerId,item.ctx.abilityId,isTextSuppressed) ||
        start.details?.sequence!==String(r.cardState[item.ctx.sourceCardId]?.playedAtSequence)) {
      // Source-dependent delayed effects expire; close the exact authenticated offer with
      // no awarded ability. Its historical play/physical lifetime receipts remain intact.
      if (!recordSeiSpringChoice(state,item.ctx,undefined,item.options)) return false;
    } else {
      const offer = buildSeiInheritAbilityDecision(item.ctx,nextDecisionId(),item.options);
      if (!validSeiInheritAbilityDecision(state,offer,isTextSuppressed)) return false;
      r.pendingDecision = offer;
    }
    queue.shift();
  }
  if (queue && !queue.length) delete mode.seiPendingInherits;
  return true;
}
/** Opponent skill-zone 【暮云春树】 cards eligible for S2 月是满月. */
export function seiFullMoonCandidates(
  state: GameState,
  controllerId: string,
  isCardProtected?: (ownerPlayerId: string, cardInstanceId: string) => boolean,
  canPlayCandidate?: (state: GameState, playerId: string, cardInstanceId: string) => boolean,
): string[] {
  const activePlayers = new Set(state.players.filter(p => p.status === 'active').map(p => p.id));
  return state.cards
    .filter(c =>
      c.definitionId === SEI_S1 &&
      c.ownerPlayerId !== controllerId &&
      activePlayers.has(c.ownerPlayerId) &&
      c.zone === 'skill' &&
      !isCardProtected?.(c.ownerPlayerId, c.instanceId) &&
      (!canPlayCandidate || canPlayCandidate(state, controllerId, c.instanceId)),
    )
    .map(c => c.instanceId)
    .sort();
}

export function buildSeiFullMoonDecision(
  state: GameState,
  ctx: EffectContext,
  id: string,
  isCardProtected?: (ownerPlayerId: string, cardInstanceId: string) => boolean,
  canPlayCandidate?: (state: GameState, playerId: string, cardInstanceId: string) => boolean,
): PendingDecision {
  const candidates = seiFullMoonCandidates(state, ctx.controllerId, isCardProtected, canPlayCandidate);
  const target: RuleNode = {
    id: SEI_FULL_MOON_TARGET,
    type: 'card_instance',
    selection: 'choose',
    count: { min: 0, max: candidates.length },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates,
    min: 0,
    max: candidates.length,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validSeiFullMoonDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
  isCardProtected?: (ownerPlayerId: string, cardInstanceId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (state.round.activePhase !== 'action') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (!isNativeSeiS2Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  const eligible = new Set(seiFullMoonCandidates(state, decision.controllerId, isCardProtected));
  return (
    decision.min === 0 &&
    decision.max === decision.candidates.length &&
    decision.candidates.length > 0 &&
    new Set(decision.candidates).size === decision.candidates.length &&
    decision.candidates.every(id => eligible.has(id))
  );
}

/** Whether any active non-suppressed S2 星是昴星 grants +3 power to <=1-attribute active 【暮云春树】. */
export function hasActiveSeiFullMoonAura(
  state: GameState,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  return state.cards.some(c =>
    c.definitionId === SEI_S2 &&
    ['attack_area', 'field'].includes(c.zone) &&
    isActiveCardSource(state, c.instanceId) &&
    !isTextSuppressed?.(state, c.instanceId) &&
    isHistoricalSeiSource(state, c.instanceId, c.definitionId, c.controllerPlayerId, state.round.roundNumber, r.events.length),
  );
}

/** Whether controllerId has an active non-suppressed S3 枕草子·春曙抄 capping their 【暮云春树】 power at 0. */
export function hasActiveSeiPillowBookCap(
  state: GameState,
  controllerId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  return state.cards.some(c =>
    c.definitionId === SEI_S3 &&
    c.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(c.zone) &&
    isActiveCardSource(state, c.instanceId) &&
    !isTextSuppressed?.(state, c.instanceId) &&
    isHistoricalSeiSource(state, c.instanceId, c.definitionId, c.controllerPlayerId, state.round.roundNumber, r.events.length),
  );
}

/** Engaged opponents at battlefieldId (including alicePhantom) who do not own any 【暮云春树】. */
export function seiPillowBookEligibleOpponents(
  state: GameState,
  controllerId: string,
  battlefieldId: LocationId,
  isProtected: (targetId: string) => boolean,
): string[] {
  const result: string[] = [];
  for (const opp of state.players) {
    if (opp.id === controllerId || opp.status !== 'active') continue;
    if (!groupedAt(state, opp.locationId, battlefieldId) && !groupedAt(state, alicePhantom(state, opp.id)?.location, battlefieldId)) continue;
    if (isProtected(opp.id)) continue;
    const ownsSpring = state.cards.some(c =>
      c.ownerPlayerId === opp.id &&
      c.definitionId === SEI_S1 &&
      c.zone !== 'removed_from_game',
    );
    if (!ownsSpring) result.push(opp.id);
  }
  return result;
}

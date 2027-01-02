import { isFaceUpActualAttackPlayFact,isFaceDownActualAttackPlayFact,hasFaceUpAttackPlayEventFact } from './attack-entry-facts';
import { isActiveCardSource } from '../core/card-source-state';
import type { GameState } from '../schema/game';
import { sourceStackZone } from './movement-competition-suppression';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { nativeRoundAttempt } from './round-attempt-event';
import { hasCommittedHokusaiTemporaryRemoval } from './hokusai-temporary-removal';
import { DRAW_BONUS_FACT,readOrdinaryDrawChain } from './master-deck-draw-bonus';
import { alicePhantom } from './alice-play-and-loss';
import { groupedAt } from './moon-merge';
import { isHistoricalServantSource } from './servant-source-provenance';
import { isRedSkillCard, isWholeCardCopyDefinition } from './skill-copy-stance';
import { isRulerSealBindingSemantic } from './ruler-seal';
import type { AuthoringCard, EffectContext, PendingDecision, RuleNode, SafeEvent, AbilityEvent, OngoingEffect } from './types';

export const MORIARTY = 'servant.moriarty';
export const MORIARTY_S1 = `${MORIARTY}.skill.sc-moriarty-1`;
export const MORIARTY_S2 = `${MORIARTY}.skill.sc-moriarty-2`;
export const MORIARTY_S3 = `${MORIARTY}.skill.sc-moriarty-3`;
export const MORIARTY_SLOTS = [MORIARTY_S1, MORIARTY_S2, MORIARTY_S3] as const;

export const MORIARTY_AMPLIFY_ABILITY = 'sc-moriarty-1.amplify';
export const MORIARTY_AMPLIFY_CARD_TARGET = 'moriarty-amplify-card';
export const MORIARTY_AMPLIFY_SKILL_TARGET = 'moriarty-amplify-skill';

export const MORIARTY_RESIDUAL_ABILITY = 'sc-moriarty-2.web-residual';
export const MORIARTY_RESIDUAL_EFFECT = 'moriarty_web_residual';
export const MORIARTY_SETTLE_ABILITY = 'sc-moriarty-2.reckoning';
export const MORIARTY_SETTLE_EFFECT = 'moriarty_reckoning';
export const MORIARTY_DETACH_ABILITY = 'sc-moriarty-2.deception';
export const MORIARTY_DETACH_EFFECT = 'moriarty_deception';
export const MORIARTY_DETACH_TARGET = 'moriarty-detach-amplify';

export const MORIARTY_PEN_ABILITY = 'sc-moriarty-3.evil-pen';
export const MORIARTY_PEN_EFFECT = 'moriarty_evil_pen';
export const MORIARTY_PEN_TARGET = 'moriarty-pen-skill';

export interface MoriartyAmplifyAttachment {
  claimId:string;
  amplifyCardId: string;
  moriartyPlayerId: string;
  targetSkillId: string;
  targetOwnerId: string;
}

export interface MoriartyPenCopy {
  round: number;
  attempt:number;
  receiptId:string;
  controllerId:string;
  originalSkillId: string;
  originalDefinitionId: string;
  amplifyCardId: string;
  amplifyClaimId:string;
}

export interface MoriartyDeferredAmplify {
  claimId:string;
  moriartyId: string;
  s1Id: string;
  revealedPlayerId: string;
}

function modeBag(state: GameState): Record<string, unknown> {
  return (state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {};
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function hasExactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(record);
  return actual.length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(record, k));
}

export function isHistoricalMoriartySource(
  state: GameState,
  sourceId: string,
  definitionId: string,
  actorId: string,
  round=state.round.roundNumber,
  beforeIndex=state.abilityRuntime?.events.length??0,
): boolean {
  const r = state.abilityRuntime;
  if (!r) return false;
  return isHistoricalServantSource(
    state,
    sourceId,
    definitionId,
    actorId,
    round,
    beforeIndex,
    MORIARTY,
    MORIARTY_SLOTS,
  );
}

export function moriartyRevealedServantKey(playerId: string, servantCardId: string | undefined): string {
  return servantCardId ? `${playerId}:${servantCardId}` : playerId;
}

// The physical S1 declaration, its completed draw (including zero cards),
// chosen basic and attachment are one auditable continuation. No live ledger
// alone grants a second menu or an unearned relation.
const AMPLIFY_AUTHORITY='moriarty_amplify_authority';
const AMPLIFY_PROOF_PREFIX='moriarty-amplify-proof:';
export const MORIARTY_DRAW_RESUME='moriarty_amplify_after_draw';
type AmplifyStage='started'|'drawn'|'picked'|'attached'|'abandoned'|'exited';
interface AmplifyClaim extends MoriartyDeferredAmplify {
  round:number;attempt:number;servantId:string;revealIndex:number;startIndex:number;
  stage:AmplifyStage;basicId?:string;targetId?:string;attachedIndex?:number;exitIndex?:number;
}
function ampProofKey(e:SafeEvent):string {
  return AMPLIFY_PROOF_PREFIX+JSON.stringify([e.type,e.triggerEventId,e.playerId,e.sourceCardId,e.abilityId,e.roundNumber,e.visibility,e.details]);
}
function appendAmplifyStage(s:GameState,c:AmplifyClaim,stage:AmplifyStage,details:Record<string,string>={}):void {
  const e:SafeEvent={type:AMPLIFY_AUTHORITY,triggerEventId:c.claimId,playerId:c.moriartyId,sourceCardId:c.s1Id,
    abilityId:MORIARTY_AMPLIFY_ABILITY,roundNumber:s.round.roundNumber,visibility:c.moriartyId,details:{stage,...details}};
  s.abilityRuntime!.events.push(e);appendProcessedKey(s.abilityRuntime!.processedEvents,ampProofKey(e));
}
function actualAmplifyDrawIds(s:GameState,c:AmplifyClaim,endIndex:number):string[] {
  return s.abilityRuntime!.events.slice(c.startIndex+1,endIndex).filter(e=>e.type==='visual_deck_draw_committed'&&
    e.playerId===c.moriartyId&&e.sourceCardId===c.s1Id&&e.abilityId===MORIARTY_AMPLIFY_ABILITY&&!!e.cardInstanceId).map(e=>e.cardInstanceId!);
}
function parseAmplifyHistory(s:GameState):Map<string,AmplifyClaim>|undefined {
  const r=s.abilityRuntime;if(!r)return new Map();
  const rows=doEventsOfType(r.events,AMPLIFY_AUTHORITY).filter(e=>e.type===AMPLIFY_AUTHORITY);
  const keys=rows.map(ampProofKey),registered=processedKeysWithPrefix(r.processedEvents,AMPLIFY_PROOF_PREFIX);
  if(keys.length!==registered.length||new Set(keys).size!==keys.length||new Set(registered).size!==registered.length||
    keys.some(k=>!doHasProcessedEvent(r.processedEvents,k)))return;
  const out=new Map<string,AmplifyClaim>(),first=new Set<string>();
  for(const e of rows){
    const d=e.details,at=r.events.indexOf(e),stage=d?.stage,claimId=e.triggerEventId;
    if(!hasExactKeys(e as unknown as Record<string,unknown>,['type','triggerEventId','playerId','sourceCardId','abilityId','roundNumber','visibility','details'])||
      !d||!claimId||!/^moriarty-amplify-claim-[1-9][0-9]*$/.test(claimId)||!e.playerId||!e.sourceCardId||e.abilityId!==MORIARTY_AMPLIFY_ABILITY||e.visibility!==e.playerId||
      !Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||at<0)return;
    if(stage==='started'){
      if(!hasExactKeys(d,['stage','revealedPlayerId','servantId','revealIndex','attempt'])||out.has(claimId)||
        !/^(0|[1-9][0-9]*)$/.test(d.revealIndex??'')||!/^(0|[1-9][0-9]*)$/.test(d.attempt??'')||
        !d.revealedPlayerId||!d.servantId||!r.pack.characters?.[d.servantId]||!s.players.some(p=>p.id===d.revealedPlayerId))return;
      const revealIndex=Number(d.revealIndex),attempt=Number(d.attempt),firstKey=JSON.stringify([e.sourceCardId,d.revealedPlayerId,d.servantId]);
      const reveal=r.events[revealIndex];
      if(first.has(firstKey)||revealIndex>=at||reveal?.type!=='servant_package_revealed'||reveal.playerId!==d.revealedPlayerId||
        reveal.roundNumber!==e.roundNumber||reveal.details?.servantDefinitionId!==d.servantId||reveal.details.firstMoriartyReveal!=='true'||reveal.details.attempt!==d.attempt||
        r.events.slice(0,revealIndex).some(x=>x.type==='servant_package_revealed'&&x.playerId===d.revealedPlayerId&&x.details?.servantDefinitionId===d.servantId&&x.details?.firstMoriartyReveal==='true')||
        !(Array.isArray(modeBag(s).moriartyRevealedServants)&&(modeBag(s).moriartyRevealedServants as unknown[]).includes(moriartyRevealedServantKey(d.revealedPlayerId,d.servantId)))||
        attempt!==nativeRoundAttempt(s,e.roundNumber!,at)||!isHistoricalMoriartySource(s,e.sourceCardId,MORIARTY_S1,e.playerId,e.roundNumber!,at)||
        !s.cards.some(c=>c.definitionId.startsWith(d.servantId+'.skill.')&&c.ownerPlayerId===d.revealedPlayerId))return;
      first.add(firstKey);out.set(claimId,{claimId,moriartyId:e.playerId,s1Id:e.sourceCardId,revealedPlayerId:d.revealedPlayerId,
        servantId:d.servantId,revealIndex,startIndex:at,round:e.roundNumber!,attempt,stage});continue;
    }
    const c=out.get(claimId);if(!c||c.moriartyId!==e.playerId||c.s1Id!==e.sourceCardId||e.roundNumber!<c.round)return;
    if(stage!=='exited'&&stage!=='abandoned'&&(e.roundNumber!==c.round||nativeRoundAttempt(s,c.round,at)!==c.attempt))return;
    if(stage==='drawn'){
      const ids=actualAmplifyDrawIds(s,c,at);
      if(c.stage!=='started'||!hasExactKeys(d,['stage','drawIds'])||d.drawIds!==JSON.stringify(ids)||new Set(ids).size!==ids.length||
        ids.some(id=>!s.cards.some(x=>x.instanceId===id&&x.ownerPlayerId===c.moriartyId)))return;
      const facts=r.events.slice(c.startIndex+1,at).filter(x=>x.type===DRAW_BONUS_FACT&&x.playerId===c.moriartyId&&x.sourceCardId===c.s1Id&&x.abilityId===MORIARTY_AMPLIFY_ABILITY);
      if(ids.length>1||facts.length){
        const chain=facts[0]?.triggerEventId;
        if(!chain||facts.length!==ids.length||facts.some((x,i)=>x.triggerEventId!==chain||x.cardInstanceId!==ids[i]))return;
        const history=readOrdinaryDrawChain(s,c.moriartyId,c.s1Id,MORIARTY_AMPLIFY_ABILITY,c.round,{chain,baseRequested:1});
        if(!history||history.draws.length!==facts.length)return;
      }
    }else if(stage==='picked'){
      const basic=s.cards.find(x=>x.instanceId===d.basicId);
      if(c.stage!=='drawn'||!hasExactKeys(d,['stage','basicId','decisionId'])||!/^moriarty-amp-card-[1-9][0-9]*$/.test(d.decisionId??'')||
        !basic||basic.ownerPlayerId!==c.moriartyId||r.pack.cards[basic.definitionId]?.cardType!=='basic_attack')return;
      c.basicId=basic.instanceId;
    }else if(stage==='attached'){
      const target=s.cards.find(x=>x.instanceId===d.targetId);
      if(c.stage!=='picked'||!hasExactKeys(d,['stage','targetId','basicId','decisionId'])||d.basicId!==c.basicId||
        !/^moriarty-amp-skill-[1-9][0-9]*$/.test(d.decisionId??'')||!target||!isRedSkillCard(r.pack.cards[target.definitionId])||
        !target.definitionId.startsWith(c.servantId+'.skill.')||target.ownerPlayerId!==c.revealedPlayerId)return;
      c.targetId=target.instanceId;c.attachedIndex=at;
    }else if(stage==='abandoned'){
      if(!['drawn','picked'].includes(c.stage)||!hasExactKeys(d,['stage']))return;
    }else if(stage==='exited'){
      if(c.stage!=='attached'||!hasExactKeys(d,['stage','targetId','basicId','subjectId','fromZone','toZone'])||d.targetId!==c.targetId||d.basicId!==c.basicId||
        !(d.subjectId===c.targetId&&d.fromZone!=='removed_from_game'&&d.toZone==='removed_from_game'||d.subjectId===c.basicId&&d.fromZone==='attached'&&d.toZone!=='attached')||!d.fromZone||!d.toZone)return;
      c.exitIndex=at;
    }else return;
    c.stage=stage;
  }
  return out;
}
/** A historical attachment, not the current mutable active skill state. */
export function hasHistoricalMoriartyAmplifiedSkill(s:GameState,skillId:string,actor:string,eventIndex:number):boolean {
  const history=parseAmplifyHistory(s);
  if(!history||eventIndex<0||eventIndex>=(s.abilityRuntime?.events.length??0))return false;
  return [...history.values()].some(c=>c.targetId===skillId&&c.revealedPlayerId===actor&&
    c.attachedIndex!==undefined&&c.attachedIndex<eventIndex&&(c.exitIndex===undefined||c.exitIndex>eventIndex));
}
export function beginMoriartyAmplifyClaim(s:GameState,claimId:string,moriartyId:string,s1Id:string,revealedPlayerId:string,revealIndex:number):MoriartyDeferredAmplify|undefined {
  const servantId=s.players.find(p=>p.id===revealedPlayerId)?.servantCardId;if(!servantId)return;
  const history=parseAmplifyHistory(s);if(!history||[...history.values()].some(c=>c.s1Id===s1Id&&c.revealedPlayerId===revealedPlayerId&&c.servantId===servantId))return;
  const c:AmplifyClaim={claimId,moriartyId,s1Id,revealedPlayerId,servantId,revealIndex,round:s.round.roundNumber,attempt:nativeRoundAttempt(s),
    startIndex:s.abilityRuntime!.events.length,stage:'started'};
  appendAmplifyStage(s,c,'started',{revealedPlayerId,servantId,revealIndex:String(revealIndex),attempt:String(c.attempt)});
  return {claimId,moriartyId,s1Id,revealedPlayerId};
}
export function finishMoriartyAmplifyDraw(s:GameState,claimId:string,sourceId:string,actor:string):MoriartyDeferredAmplify|undefined {
  const c=parseAmplifyHistory(s)?.get(claimId);if(c?.stage!=='started'||c.s1Id!==sourceId||c.moriartyId!==actor)return;
  appendAmplifyStage(s,c,'drawn',{drawIds:JSON.stringify(actualAmplifyDrawIds(s,c,s.abilityRuntime!.events.length))});
  return {claimId,moriartyId:c.moriartyId,s1Id:c.s1Id,revealedPlayerId:c.revealedPlayerId};
}
function claimForDecision(s:GameState,d:PendingDecision,stage:AmplifyStage):AmplifyClaim|undefined {
  const id=d.context.selections.amplifyClaimId?.[0],c=id?parseAmplifyHistory(s)?.get(id):undefined;
  return c&&c.stage===stage&&c.round===s.round.roundNumber&&c.attempt===nativeRoundAttempt(s)&&c.moriartyId===d.controllerId&&c.s1Id===d.context.sourceCardId&&
    d.context.controllerId===c.moriartyId&&d.context.abilityId===MORIARTY_AMPLIFY_ABILITY&&d.context.selections.revealedPlayerId?.length===1&&
    d.context.selections.revealedPlayerId[0]===c.revealedPlayerId&&d.target.revealedPlayerId===c.revealedPlayerId&&
    d.context.selections.amplifyClaimId?.length===1&&(stage!=='picked'||d.context.selections.chosenBasicId?.length===1&&d.context.selections.chosenBasicId[0]===c.basicId&&d.target.chosenBasicId===c.basicId)?c:undefined;
}
export function recordMoriartyAmplifyPicked(s:GameState,d:PendingDecision,basicId:string):boolean {
  const c=claimForDecision(s,d,'drawn');if(!c)return false;
  appendAmplifyStage(s,c,'picked',{basicId,decisionId:d.id});return true;
}
export function recordMoriartyAmplifyAttached(s:GameState,d:PendingDecision,targetId:string,basicId:string):MoriartyAmplifyAttachment|undefined {
  const c=claimForDecision(s,d,'picked');if(!c||c.basicId!==basicId||s.cards.find(x=>x.instanceId===basicId)?.zone!=='attached')return;
  appendAmplifyStage(s,c,'attached',{targetId,basicId,decisionId:d.id});
  return {claimId:c.claimId,amplifyCardId:basicId,moriartyPlayerId:c.moriartyId,targetSkillId:targetId,targetOwnerId:c.revealedPlayerId};
}
export function abandonMoriartyAmplify(s:GameState,claimId:string):void {
  const c=parseAmplifyHistory(s)?.get(claimId);if(c&&(c.stage==='drawn'||c.stage==='picked'))appendAmplifyStage(s,c,'abandoned');
}
export function recordMoriartyAmplifyExit(s:GameState,att:MoriartyAmplifyAttachment,subjectId:string,fromZone:string,toZone:string):void {
  const c=parseAmplifyHistory(s)?.get(att.claimId);
  if(c?.stage==='attached'&&c.targetId===att.targetSkillId&&c.basicId===att.amplifyCardId&&s.cards.find(x=>x.instanceId===subjectId)?.zone===toZone&&
    (subjectId===c.targetId&&fromZone!=='removed_from_game'&&toZone==='removed_from_game'||subjectId===c.basicId&&fromZone==='attached'&&toZone!=='attached'))
    appendAmplifyStage(s,c,'exited',{targetId:c.targetId!,basicId:c.basicId!,subjectId,fromZone,toZone});
}
function validAmplifyHistoryForRestore(s:GameState):boolean {
  const rows=parseAmplifyHistory(s);if(!rows)return false;
  const raw=modeBag(s).moriartyDeferredAmplifies??[],amps=modeBag(s).moriartyAmplifies??{},d=s.abilityRuntime?.pendingDecision;
  if(!Array.isArray(raw)||!isPlainRecord(amps))return false;
  const queued=new Set<string>(),active=new Set<string>();
  for(const item of raw){
    if(!isPlainRecord(item)||!hasExactKeys(item,['claimId','moriartyId','s1Id','revealedPlayerId'])||typeof item.claimId!=='string'||queued.has(item.claimId))return false;
    const c=rows.get(item.claimId);if(c?.stage!=='drawn'||c.round!==s.round.roundNumber||c.attempt!==nativeRoundAttempt(s)||c.moriartyId!==item.moriartyId||c.s1Id!==item.s1Id||c.revealedPlayerId!==item.revealedPlayerId)return false;
    queued.add(c.claimId);
  }
  if(d&&(d.target.id===MORIARTY_AMPLIFY_CARD_TARGET||d.target.id===MORIARTY_AMPLIFY_SKILL_TARGET)){
    const c=claimForDecision(s,d,d.target.id===MORIARTY_AMPLIFY_CARD_TARGET?'drawn':'picked');
    if(!c||queued.has(c.claimId))return false;active.add(c.claimId);
  }
  const attached=new Set<string>();
  for(const [target,entry] of Object.entries(amps)){
    if(!isPlainRecord(entry)||typeof entry.claimId!=='string'||attached.has(entry.claimId))return false;
    const c=rows.get(entry.claimId);if(c?.stage!=='attached'||c.targetId!==target||c.basicId!==entry.amplifyCardId||
      c.moriartyId!==entry.moriartyPlayerId||c.revealedPlayerId!==entry.targetOwnerId||entry.targetSkillId!==target)return false;
    const physical=s.cards.find(card=>card.instanceId===target);
    if(physical?.zone==='removed_from_game'&&!hasCommittedHokusaiTemporaryRemoval(s,target,c.attachedIndex??-1))return false;
    attached.add(c.claimId);
  }
  for(const c of rows.values()){
    if(c.stage==='started'){
      const suffix=d?.remainingEffects[0];
      if(!d||d.target.id!=='recycle_keep'||d.interaction?.kind!=='automatic_recycle_keep_v1'||d.interaction.remainingDraws!==1||
        d.controllerId!==c.moriartyId||d.context.sourceCardId!==c.s1Id||d.context.controllerId!==c.moriartyId||d.context.abilityId!==MORIARTY_AMPLIFY_ABILITY||
        c.round!==s.round.roundNumber||c.attempt!==nativeRoundAttempt(s)||d.remainingEffects.length!==1||!suffix||
        !hasExactKeys(suffix,['type','claimId'])||suffix.type!==MORIARTY_DRAW_RESUME||suffix.claimId!==c.claimId)return false;
    }else if(c.stage==='drawn'||c.stage==='picked'){
      if(!queued.has(c.claimId)&&!active.has(c.claimId))return false;
    }else if(c.stage==='attached'&&!attached.has(c.claimId))return false;
  }
  return true;
}

export function moriartyAmplifies(state: GameState): Record<string, MoriartyAmplifyAttachment> {
  const bag = modeBag(state).moriartyAmplifies;
  return isPlainRecord(bag) ? (bag as Record<string, MoriartyAmplifyAttachment>) : {};
}

export function moriartyPenCopies(state: GameState): Record<string, MoriartyPenCopy> {
  const bag = modeBag(state).moriartyPenCopies;
  return isPlainRecord(bag) ? (bag as Record<string, MoriartyPenCopy>) : {};
}

export function moriartyPenLockedSkills(state: GameState): Record<string, number> {
  const bag = modeBag(state).moriartyPenLockedSkills;
  return isPlainRecord(bag) ? (bag as Record<string, number>) : {};
}

export function getMoriartyAmplifyForSkill(state: GameState, skillInstanceId: string): MoriartyAmplifyAttachment | undefined {
  return moriartyAmplifies(state)[skillInstanceId];
}

/** True only when effects are not prevented and the skill currently has a live attached Amplify card. */
export function isEffectiveMoriartyAmplifiedSkill(state: GameState, skillInstanceId: string): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  const att = getMoriartyAmplifyForSkill(state, skillInstanceId);
  if (!att) return false;
  return state.cards.some(c => c.instanceId === att.amplifyCardId && c.zone === 'attached');
}

export function getActiveMoriartyPenCopy(state: GameState, cardInstanceId: string): MoriartyPenCopy | undefined {
  const entry = moriartyPenCopies(state)[cardInstanceId];
  return entry && entry.round === state.round.roundNumber&&entry.attempt===nativeRoundAttempt(state) ? entry : undefined;
}

/** Returns the active S3 Pen Copy only when effects are not prevented and the card is active & unsuppressed. */
export function isEffectiveMoriartyPenCopy(
  state: GameState,
  cardInstanceId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): MoriartyPenCopy | undefined {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return undefined;
  const pen = getActiveMoriartyPenCopy(state, cardInstanceId);
  if (!pen) return undefined;
  if (!isActiveCardSource(state, cardInstanceId)) return undefined;
  if (isTextSuppressed?.(state, cardInstanceId)) return undefined;
  return pen;
}

export function isSkillLockedByMoriartyPen(state: GameState, skillInstanceId: string): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  return moriartyPenLockedSkills(state)[skillInstanceId] === state.round.roundNumber;
}

/** Additive attributes granted by an Amplify attachment (or active S3 Pen Copy) per Owner Ruling A4. */
export function moriartyAmplifyGrantedAttributes(
  state: GameState,
  cardInstanceId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): string[] {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return [];
  const attrs: string[] = [];
  const pen = isEffectiveMoriartyPenCopy(state, cardInstanceId, isTextSuppressed);
  if (pen) {
    const origAttrs = moriartyPenArmamentTop(state,cardInstanceId,isTextSuppressed)?.cardFace.attributes??r.pack.cards[pen.originalDefinitionId]?.cardFace.attributes;
    if (Array.isArray(origAttrs)) {
      for (const a of origAttrs) if (typeof a === 'string') attrs.push(a);
    }
    const ampCard = state.cards.find(c => c.instanceId === pen.amplifyCardId);
    const ampAttrs = ampCard ? r.pack.cards[ampCard.definitionId]?.cardFace.attributes : undefined;
    if (Array.isArray(ampAttrs)) {
      for (const a of ampAttrs) if (typeof a === 'string') attrs.push(a);
    }
    return attrs;
  }
  if (isEffectiveMoriartyAmplifiedSkill(state, cardInstanceId)) {
    const att = getMoriartyAmplifyForSkill(state, cardInstanceId)!;
    const ampCard = state.cards.find(c => c.instanceId === att.amplifyCardId && c.zone === 'attached');
    const ampAttrs = ampCard ? r.pack.cards[ampCard.definitionId]?.cardFace.attributes : undefined;
    if (Array.isArray(ampAttrs)) {
      for (const a of ampAttrs) if (typeof a === 'string') attrs.push(a);
    }
  }
  return attrs;
}

/** Additive printed power granted by an Amplify attachment (Owner Ruling A4: add, not replace). */
export function moriartyAmplifyBonusPower(state: GameState, cardInstanceId: string): number {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return 0;
  if (!isEffectiveMoriartyAmplifiedSkill(state, cardInstanceId)) return 0;
  const att = getMoriartyAmplifyForSkill(state, cardInstanceId)!;
  const ampCard = state.cards.find(c => c.instanceId === att.amplifyCardId && c.zone === 'attached');
  const bp = ampCard ? r.pack.cards[ampCard.definitionId]?.cardFace.basePower : undefined;
  return typeof bp === 'number' && Number.isFinite(bp) ? bp : 0;
}

/** Additive printed mana cost granted by an Amplify attachment (Owner Ruling A4: add, capped at 12 total). */
export function moriartyAmplifyBonusCost(state: GameState, cardInstanceId: string): number {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return 0;
  if (!isEffectiveMoriartyAmplifiedSkill(state, cardInstanceId)) return 0;
  const att = getMoriartyAmplifyForSkill(state, cardInstanceId)!;
  const ampCard = state.cards.find(c => c.instanceId === att.amplifyCardId && c.zone === 'attached');
  const cost = ampCard ? r.pack.cards[ampCard.definitionId]?.cardFace.cost : undefined;
  return typeof cost === 'number' && Number.isFinite(cost) ? cost : 0;
}

export function isNativeMoriartyS1Source(
  state: GameState,
  controllerId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): string | undefined {
  if (state.abilityRuntime?.preventEffects) return undefined;
  const src = state.cards.find(c =>
    c.definitionId === MORIARTY_S1 &&
    c.controllerPlayerId === controllerId &&
    (c.zone === 'skill' || (['attack_area', 'field'].includes(c.zone) && isActiveCardSource(state, c.instanceId))) &&
    isHistoricalMoriartySource(state, c.instanceId, MORIARTY_S1, controllerId) &&
    !isTextSuppressed?.(state, c.instanceId),
  );
  return src?.instanceId;
}

export function isNativeMoriartyS2Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (![MORIARTY_RESIDUAL_ABILITY, MORIARTY_SETTLE_ABILITY, MORIARTY_DETACH_ABILITY].includes(abilityId)) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === MORIARTY_S2 &&
    src.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    isHistoricalMoriartySource(state, sourceCardId, MORIARTY_S2, controllerId) &&
    !isTextSuppressed?.(state, sourceCardId),
  );
}

export function isNativeMoriartyS3Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (abilityId !== MORIARTY_PEN_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === MORIARTY_S3 &&
    src.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    isHistoricalMoriartySource(state, sourceCardId, MORIARTY_S3, controllerId) &&
    !isTextSuppressed?.(state, sourceCardId),
  );
}

export function moriartyAmplifyHandBasics(state: GameState, moriartyId: string): string[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  return state.cards
    .filter(c =>
      c.ownerPlayerId === moriartyId &&
      c.zone === 'hand' &&
      pack.cards[c.definitionId]?.cardType === 'basic_attack',
    )
    .map(c => c.instanceId)
    .sort();
}

export function moriartyAmplifyTargetSkills(state: GameState, revealedPlayerId: string): string[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  const revealedServantId = state.players.find(pl => pl.id === revealedPlayerId)?.servantCardId;
  const existingAmps = moriartyAmplifies(state);
  return state.cards
    .filter(c =>
      c.ownerPlayerId === revealedPlayerId &&
      c.zone !== 'removed_from_game' &&
      !existingAmps[c.instanceId] &&
      isRedSkillCard(pack.cards[c.definitionId]) &&
      (!revealedServantId || c.definitionId.startsWith(`${revealedServantId}.skill.`)),
    )
    .map(c => c.instanceId)
    .sort();
}

export function buildMoriartyAmplifyCardDecision(
  state: GameState,
  moriartyId: string,
  sourceCardId: string,
  revealedPlayerId: string,
  id: string,
  claimId:string,
): PendingDecision | undefined {
  const claim=parseAmplifyHistory(state)?.get(claimId);if(claim?.stage!=='drawn'||claim.round!==state.round.roundNumber||claim.attempt!==nativeRoundAttempt(state)||state.players.find(p=>p.id===revealedPlayerId)?.servantCardId!==claim.servantId||claim.moriartyId!==moriartyId||claim.s1Id!==sourceCardId||claim.revealedPlayerId!==revealedPlayerId)return;
  const basics = moriartyAmplifyHandBasics(state, moriartyId);
  const skills = moriartyAmplifyTargetSkills(state, revealedPlayerId);
  if (basics.length === 0 || skills.length === 0) return undefined;
  const target: RuleNode = {
    id: MORIARTY_AMPLIFY_CARD_TARGET,
    type: 'card_instance',
    selection: 'choose',
    count: { min: 1, max: 1 },
    revealedPlayerId,
  };
  return {
    id,
    controllerId: moriartyId,
    target,
    candidates: basics,
    min: 1,
    max: 1,
    context: {
      sourceCardId,
      abilityId: MORIARTY_AMPLIFY_ABILITY,
      controllerId: moriartyId,
      variables: {},
      selections: { revealedPlayerId: [revealedPlayerId], amplifyClaimId:[claimId] },
    },
    remainingEffects: [],
  };
}

export function validMoriartyAmplifyCardDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const claim=claimForDecision(state,decision,'drawn');if(state.abilityRuntime?.preventEffects||!claim||state.players.find(p=>p.id===claim.revealedPlayerId)?.servantCardId!==claim.servantId)return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  const revealedPlayerId = decision.context.selections.revealedPlayerId?.[0];
  if (!revealedPlayerId || !state.abilityRuntime?.revealedServants.includes(revealedPlayerId)) return false;
  if (isNativeMoriartyS1Source(state, decision.controllerId, isTextSuppressed) !== decision.context.sourceCardId) return false;
  const expected = moriartyAmplifyHandBasics(state, decision.controllerId);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

export function buildMoriartyAmplifySkillDecision(
  state: GameState,
  ctx: EffectContext,
  revealedPlayerId: string,
  chosenBasicId: string,
  id: string,
): PendingDecision | undefined {
  const skills = moriartyAmplifyTargetSkills(state, revealedPlayerId);
  if (skills.length === 0) return undefined;
  const target: RuleNode = {
    id: MORIARTY_AMPLIFY_SKILL_TARGET,
    type: 'card_instance',
    selection: 'choose',
    count: { min: 1, max: 1 },
    revealedPlayerId,
    chosenBasicId,
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates: skills,
    min: 1,
    max: 1,
    context: {
      ...ctx,
      selections: { ...ctx.selections, revealedPlayerId: [revealedPlayerId], chosenBasicId: [chosenBasicId] },
    },
    remainingEffects: [],
  };
}

export function validMoriartyAmplifySkillDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const claim=claimForDecision(state,decision,'picked');if(state.abilityRuntime?.preventEffects||!claim||state.players.find(p=>p.id===claim.revealedPlayerId)?.servantCardId!==claim.servantId)return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  const revealedPlayerId = decision.context.selections.revealedPlayerId?.[0];
  const chosenBasicId = decision.context.selections.chosenBasicId?.[0];
  if (!revealedPlayerId || !chosenBasicId || !state.abilityRuntime?.revealedServants.includes(revealedPlayerId)) return false;
  if (isNativeMoriartyS1Source(state, decision.controllerId, isTextSuppressed) !== decision.context.sourceCardId) return false;
  const basicCard = state.cards.find(c => c.instanceId === chosenBasicId);
  const basicDef = basicCard ? state.abilityRuntime?.pack.cards[basicCard.definitionId] : undefined;
  if (!basicCard || basicCard.ownerPlayerId !== decision.controllerId || basicCard.zone !== 'hand' || basicDef?.cardType !== 'basic_attack') return false;
  const expected = moriartyAmplifyTargetSkills(state, revealedPlayerId);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

/** Opponents at same location (including alicePhantom) controlling an active amplified skill. */
export function moriartyReckoningTargets(
  state: GameState,
  controllerId: string,
  isProtected: (targetId: string) => boolean,
): string[] {
  const me = state.players.find(pl => pl.id === controllerId && pl.status === 'active');
  if (!me?.locationId) return [];
  const amps = moriartyAmplifies(state);
  const targets: string[] = [];
  for (const opp of state.players) {
    if (opp.id === controllerId || opp.status !== 'active' || opp.vp < 1) continue;
    if (!groupedAt(state, opp.locationId, me.locationId) && !groupedAt(state, alicePhantom(state, opp.id)?.location, me.locationId)) continue;
    if (isProtected(opp.id)) continue;
    const controlsActiveAmplified = Object.keys(amps).some(skillId => {
      if (!isEffectiveMoriartyAmplifiedSkill(state, skillId)) return false;
      const sk = state.cards.find(c => c.instanceId === skillId);
      return sk && sk.controllerPlayerId === opp.id && ['attack_area', 'field'].includes(sk.zone) && isActiveCardSource(state, skillId);
    });
    if (controlsActiveAmplified) targets.push(opp.id);
  }
  return targets;
}

export function moriartyDetachCandidates(state: GameState): string[] {
  return Object.values(moriartyAmplifies(state))
    .filter(att => state.cards.some(c => c.instanceId === att.amplifyCardId && c.zone === 'attached'))
    .map(att => att.amplifyCardId)
    .sort();
}

export function buildMoriartyDetachDecision(state: GameState, ctx: EffectContext, id: string): PendingDecision {
  const candidates = moriartyDetachCandidates(state);
  return {
    id,
    controllerId: ctx.controllerId,
    target: { id: MORIARTY_DETACH_TARGET, type: 'card_instance', selection: 'choose', count: { min: 1, max: 1 } },
    candidates,
    min: 1,
    max: 1,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validMoriartyDetachDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (state.round.activePhase !== 'battle') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (!isNativeMoriartyS2Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) return false;
  const expected = moriartyDetachCandidates(state);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

/** The Evil Pen clones the entire executable card, not Benkei's +3
 * substitution. Explicit original whole-card no-copy provisions still apply.
 * The Ruler prohibition is the exact Oberon printed binding, not a class ban. */
export function isMoriartyPenCopyableDefinition(def:AuthoringCard|undefined):def is AuthoringCard {
  return isWholeCardCopyDefinition(def)&&def.abilities.every(a=>a.execution.mode==='automatic'&&!isRulerSealBindingSemantic(a));
}
export type MoriartyPenPrintedPowerGate=(state:GameState,copySourceId:string,originalDefinitionId:string,amplifyCardId:string)=>boolean;
/** Inactive amplified skills eligible for S3 Evil Pen copy. */
export function moriartyPenCandidates(state: GameState,copySourceId:string,canQuote:MoriartyPenPrintedPowerGate): string[] {
  const activePlayers = new Set(state.players.filter(p => p.status === 'active').map(p => p.id));
  const amps = moriartyAmplifies(state);
  return Object.entries(amps)
    .filter(([skillId, att]) => {
      const sk = state.cards.find(c => c.instanceId === skillId);
      const ampCard = state.cards.find(c => c.instanceId === att.amplifyCardId);
      return Boolean(
        sk &&
        activePlayers.has(sk.ownerPlayerId) &&
        sk.zone !== 'removed_from_game' &&
        !isActiveCardSource(state, skillId) &&
        isMoriartyPenCopyableDefinition(state.abilityRuntime?.pack.cards[sk.definitionId]) &&
        ampCard &&
        ampCard.zone === 'attached' &&
        canQuote(state,copySourceId,sk.definitionId,ampCard.instanceId),
      );
    })
    .map(([skillId]) => skillId)
    .sort();
}

export function buildMoriartyPenDecision(state: GameState, ctx: EffectContext, id: string,canQuote:MoriartyPenPrintedPowerGate): PendingDecision {
  const candidates = moriartyPenCandidates(state,ctx.sourceCardId,canQuote);
  return {
    id,
    controllerId: ctx.controllerId,
    target: { id: MORIARTY_PEN_TARGET, type: 'card_instance', selection: 'choose', count: { min: 1, max: 1 } },
    candidates,
    min: 1,
    max: 1,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validMoriartyPenDecision(
  state: GameState,
  decision: PendingDecision,
  canQuote:MoriartyPenPrintedPowerGate,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (state.round.activePhase !== 'action') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (!isNativeMoriartyS3Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) return false;
  const expected = moriartyPenCandidates(state,decision.context.sourceCardId,canQuote);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

export const MORIARTY_PEN_COMMITTED='moriarty_pen_committed';
export const MORIARTY_PEN_ROUND_CLEANUP='moriarty_pen_round_cleanup';
const PEN_PROOF_PREFIX='moriarty-pen-proof:';
type PenCommitment={sourceCardId:string;copy:MoriartyPenCopy};
function penProofKey(e:SafeEvent):string{
  const d=e.details??{};
  return PEN_PROOF_PREFIX+JSON.stringify([e.type,e.roundNumber??null,e.playerId??null,e.sourceCardId??null,
    e.abilityId??null,e.triggerEventId??null,e.cardInstanceId??null,d.originalDefinitionId??null,
    d.amplifyCardId??null,d.amplifyOwnerId??null,d.targetOwnerId??null,d.attempt??null,d.commitIds??null,d.amplifyClaimId??null]);
}
function appendPenProof(s:GameState,e:SafeEvent):void{
  const r=s.abilityRuntime!;
  r.events.push(e);appendProcessedKey(r.processedEvents,penProofKey(e));
}
function penCopyFromEvent(e:SafeEvent):MoriartyPenCopy {
  return {round:e.roundNumber!,attempt:Number(e.details!.attempt),receiptId:e.triggerEventId!,controllerId:e.playerId!,
    originalSkillId:e.cardInstanceId!,originalDefinitionId:e.details!.originalDefinitionId!,amplifyCardId:e.details!.amplifyCardId!,amplifyClaimId:e.details!.amplifyClaimId!};
}
/** Only a just-accepted original S3 decision may call this producer. */
export function recordMoriartyPenCommit(s:GameState,d:PendingDecision,targetId:string,attachment:MoriartyAmplifyAttachment):MoriartyPenCopy|undefined {
  const r=s.abilityRuntime,src=s.cards.find(c=>c.instanceId===d.context.sourceCardId),target=s.cards.find(c=>c.instanceId===targetId);
  const round=s.round.roundNumber,attempt=nativeRoundAttempt(s),actor=d.controllerId;
  if(!r||!src||!target||d.context.controllerId!==actor||d.context.abilityId!==MORIARTY_PEN_ABILITY||
    !/^moriarty-pen-[1-9][0-9]*$/.test(d.id)||r.usedAbilities[src.instanceId+':'+MORIARTY_PEN_ABILITY]!==round||
    (r.abilityUsage[`phase_action:${round}:${src.instanceId}:${MORIARTY_PEN_ABILITY}`]??0)<1||
    attachment.targetSkillId!==targetId||moriartyAmplifies(s)[targetId]!==attachment||
    doEventsOfType(r.events,MORIARTY_PEN_COMMITTED).some(e=>e.type===MORIARTY_PEN_COMMITTED&&e.triggerEventId===d.id))return;
  const event:SafeEvent={type:MORIARTY_PEN_COMMITTED,roundNumber:round,playerId:actor,sourceCardId:src.instanceId,
    abilityId:MORIARTY_PEN_ABILITY,triggerEventId:d.id,cardInstanceId:targetId,details:{
      originalDefinitionId:target.definitionId,amplifyCardId:attachment.amplifyCardId,amplifyOwnerId:attachment.moriartyPlayerId,
      targetOwnerId:attachment.targetOwnerId,attempt:String(attempt),amplifyClaimId:attachment.claimId}};
  appendPenProof(s,event);
  return penCopyFromEvent(event);
}
export function moriartyPenCommitmentsThisRound(s:GameState):PenCommitment[]{
  return doEventsOfType(s.abilityRuntime?.events??[],MORIARTY_PEN_COMMITTED)
    .filter(e=>e.type===MORIARTY_PEN_COMMITTED&&e.roundNumber===s.round.roundNumber)
    .map(e=>({sourceCardId:e.sourceCardId!,copy:penCopyFromEvent(e)}));
}
export function moriartyPenRoundCleaned(s:GameState):boolean {
  return doEventsOfType(s.abilityRuntime?.events??[],MORIARTY_PEN_ROUND_CLEANUP)
    .some(e=>e.type===MORIARTY_PEN_ROUND_CLEANUP&&e.roundNumber===s.round.roundNumber);
}
export function recordMoriartyPenRoundCleanup(s:GameState,eventId:string,entries:readonly PenCommitment[]):void {
  if(!entries.length||moriartyPenRoundCleaned(s))return;
  appendPenProof(s,{type:MORIARTY_PEN_ROUND_CLEANUP,roundNumber:s.round.roundNumber,triggerEventId:eventId,
    details:{commitIds:JSON.stringify(entries.map(x=>x.copy.receiptId))}});
}
/** Independent signed history, not a mutually supporting lock/copy pair. */
function validMoriartyPenHistory(s:GameState):{copies:Record<string,MoriartyPenCopy>;locks:Record<string,number>}|undefined {
  const r=s.abilityRuntime;if(!r)return {copies:{},locks:{}};
  const rows=doEventsOfType(r.events,MORIARTY_PEN_COMMITTED).filter(e=>e.type===MORIARTY_PEN_COMMITTED);
  const cleans=doEventsOfType(r.events,MORIARTY_PEN_ROUND_CLEANUP).filter(e=>e.type===MORIARTY_PEN_ROUND_CLEANUP);
  const keys=[...rows,...cleans].map(penProofKey),registered=processedKeysWithPrefix(r.processedEvents,PEN_PROOF_PREFIX);
  if(keys.length!==registered.length||new Set(keys).size!==keys.length||new Set(registered).size!==keys.length||
    keys.some(k=>!doHasProcessedEvent(r.processedEvents,k)))return;
  const seen=new Set<string>(),rounds=new Map<number,SafeEvent[]>();
  const ampHistory=parseAmplifyHistory(s);if(!ampHistory)return;
  for(const e of rows){
    if(!hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId','cardInstanceId','details'])||
      !e.details||!hasExactKeys(e.details,['originalDefinitionId','amplifyCardId','amplifyOwnerId','targetOwnerId','attempt','amplifyClaimId'])||
      !Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||
      !e.playerId||!e.sourceCardId||e.abilityId!==MORIARTY_PEN_ABILITY||!e.triggerEventId||!/^moriarty-pen-[1-9][0-9]*$/.test(e.triggerEventId)||seen.has(e.triggerEventId)||
      !e.cardInstanceId||!e.details.originalDefinitionId||!e.details.amplifyCardId||!e.details.amplifyOwnerId||!e.details.targetOwnerId||
      !/^(0|[1-9][0-9]*)$/.test(e.details.attempt??''))return;
    const at=r.events.indexOf(e),attempt=Number(e.details.attempt),target=s.cards.find(c=>c.instanceId===e.cardInstanceId),
      amp=s.cards.find(c=>c.instanceId===e.details!.amplifyCardId),claim=ampHistory.get(e.details.amplifyClaimId??'');
    if(!claim||claim.targetId!==e.cardInstanceId||claim.basicId!==e.details.amplifyCardId||claim.moriartyId!==e.details.amplifyOwnerId||
      claim.revealedPlayerId!==e.details.targetOwnerId||claim.attachedIndex===undefined||claim.attachedIndex>=at||claim.exitIndex!==undefined&&claim.exitIndex<=at||
      !Number.isSafeInteger(attempt)||at<0||attempt!==nativeRoundAttempt(s,e.roundNumber!,at)||
      !isHistoricalMoriartySource(s,e.sourceCardId,MORIARTY_S3,e.playerId,e.roundNumber!,at)||
      !target||target.definitionId!==e.details.originalDefinitionId||!isMoriartyPenCopyableDefinition(r.pack.cards[target.definitionId])||
      !amp||amp.ownerPlayerId!==e.details.amplifyOwnerId||r.pack.cards[amp.definitionId]?.cardType!=='basic_attack'||
      !s.players.some(p=>p.id===e.details!.targetOwnerId))return;
    seen.add(e.triggerEventId);
    const prior=rounds.get(e.roundNumber!)??[];prior.push(e);rounds.set(e.roundNumber!,prior);
  }
  const ended=new Set<number>();
  for(const e of cleans){
    if(!hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','triggerEventId','details'])||
      !Number.isSafeInteger(e.roundNumber)||!rounds.has(e.roundNumber!)||ended.has(e.roundNumber!)||
      !e.triggerEventId||!doHasProcessedEvent(r.processedEvents,e.triggerEventId)||!e.details||!hasExactKeys(e.details,['commitIds']))return;
    const entries=rounds.get(e.roundNumber!)!;
    if(entries.some(row=>r.events.indexOf(row)>=r.events.indexOf(e))||e.details.commitIds!==JSON.stringify(entries.map(row=>row.triggerEventId)))return;
    ended.add(e.roundNumber!);
  }
  const copies:Record<string,MoriartyPenCopy>={},locks:Record<string,number>={};
  for(const [round,entries] of rounds){
    if(ended.has(round))continue;
    if(round!==s.round.roundNumber)return;
    for(const e of entries){const copy=penCopyFromEvent(e);copies[e.sourceCardId!]=copy;locks[copy.originalSkillId]=round;}
  }
  return {copies,locks};
}


// Native semantic clauses which have completed the explicit physical-Pen adapter.
// Other donors retain their own native identity checks until their contracts are implemented.
const PEN_NATIVE_CLAUSES: Readonly<Record<string,string>> = {
  'sc-arjuna-2.prophecy-shot':'servant.arjuna.skill.sc-arjuna-2',
  'sc-chloe-2.projection-magic':'servant.chloe.skill.sc-chloe-2',
  'sc-sasaki-2.same-battlefield-silence':'servant.sasaki.skill.sc-sasaki-2',
  'sc-arash-2.clairvoyance-power':'servant.arash.skill.sc-arash-2',
  'sc-arjuna-1.blessed-hero':'servant.arjuna.skill.sc-arjuna-1',
  'sc-arjuna-3.judgment':'servant.arjuna.skill.sc-arjuna-3',
  'sc-chloe-1.ubw-exchange':'servant.chloe.skill.sc-chloe-1',
  'sc-chloe-3.passive-play':'servant.chloe.skill.sc-chloe-3',
  'sc-chloe-3.crane-wing':'servant.chloe.skill.sc-chloe-3',
  'sc-emiya-3.rho-aias':'servant.emiya.skill.sc-emiya-3',
  'sc-emiya-2.caladbolg-win-vp':'servant.emiya.skill.sc-emiya-2',
  'sc-altera-1.attack-protection':'servant.altera.skill.sc-altera-1',
  'servant.carmilla.skill.sc-carmilla-2.activate-opponent-dark-attack':'servant.carmilla.skill.sc-carmilla-2',
  'sc-ishtar-1.exchange-luck':'servant.ishtar.skill.sc-ishtar-1',
  'sc-enkidu-1.stack':'servant.enkidu.skill.sc-enkidu-1',
  'sc-enkidu-1.discard-top':'servant.enkidu.skill.sc-enkidu-1',
  'sc-enkidu-2.enuma-choice':'servant.enkidu.skill.sc-enkidu-2',
};
const PEN_LIVE_RESIDUALS:Readonly<Record<string,string>>={
  'sc-emiya-1.ubw-residual':'servant.emiya.skill.sc-emiya-1',
  'sc-emiya-2.caladbolg-win-vp.settle':'servant.emiya.skill.sc-emiya-2',
  'sc-ishtar-1.designate-luck':'servant.ishtar.skill.sc-ishtar-1',
};
const PEN_DELEGATED_CLAUSES:Readonly<Record<string,string>>={
  'sc-parvati-3.trishula-play':'servant.parvati.skill.sc-parvati-3',
  'sc-parvati-3.trishula-defeat':'servant.parvati.skill.sc-parvati-3',
  'sc-ashwatthama-1.krishna-curse':'servant.ashwatthama.skill.sc-ashwatthama-1',
  'sc-ashwatthama-1.anger-incarnate':'servant.ashwatthama.skill.sc-ashwatthama-1',
  'sc-ashwatthama-2.time-turn':'servant.ashwatthama.skill.sc-ashwatthama-2',
  'sc-ashwatthama-3.dust-to-dust':'servant.ashwatthama.skill.sc-ashwatthama-3',
};
export const MORIARTY_NATIVE_DECLARED='moriarty_pen_native_declared';
const PEN_NATIVE_PROOF='moriarty-pen-native-proof:';
type PenTextSuppression=(s:GameState,id:string)=>boolean;
export function liveMoriartyNativeCopy(s:GameState,sourceId:string,actor:string,definitionId:string,abilityId:string,
  suppressed?:PenTextSuppression):MoriartyPenCopy|undefined {
  if((PEN_NATIVE_CLAUSES[abilityId]??PEN_LIVE_RESIDUALS[abilityId]??PEN_DELEGATED_CLAUSES[abilityId])!==definitionId)return;
  const r=s.abilityRuntime,src=s.cards.find(c=>c.instanceId===sourceId);
  if(!r||src?.definitionId!==MORIARTY_S3||src.ownerPlayerId!==actor||src.controllerPlayerId!==actor||
    !['attack_area','field'].includes(src.zone)||!isHistoricalMoriartySource(s,sourceId,MORIARTY_S3,actor))return;
  const copy=isEffectiveMoriartyPenCopy(s,sourceId,suppressed);
  if(!copy||copy.controllerId!==actor||copy.originalDefinitionId!==definitionId||
    !r.pack.cards[definitionId]?.abilities.some(a=>a.id===abilityId))return;
  const row=doEventsOfType(r.events,MORIARTY_PEN_COMMITTED).find(e=>e.type===MORIARTY_PEN_COMMITTED&&
    e.sourceCardId===sourceId&&e.triggerEventId===copy.receiptId&&e.playerId===actor);
  return row&&doHasProcessedEvent(r.processedEvents,penProofKey(row))&&
    Object.entries(penCopyFromEvent(row)).every(([k,v])=>copy[k as keyof MoriartyPenCopy]===v)?copy:undefined;
}

/** Prior actual copy identity, solely for consumers which themselves prove a real native declaration/settlement. */
export function historicalMoriartyDelegatedCopy(s:GameState,sourceId:string,actor:string,abilityId:string,receiptId:string,
  round:number,beforeIndex:number):boolean{
  const r=s.abilityRuntime,definitionId=PEN_DELEGATED_CLAUSES[abilityId];
  if(!r||!definitionId||!isHistoricalMoriartySource(s,sourceId,MORIARTY_S3,actor,round,beforeIndex))return false;
  const row=doEventsOfType(r.events,MORIARTY_PEN_COMMITTED).find(e=>e.type===MORIARTY_PEN_COMMITTED&&e.sourceCardId===sourceId&&
    e.playerId===actor&&e.triggerEventId===receiptId&&e.roundNumber===round&&e.details?.originalDefinitionId===definitionId&&
    e.details?.attempt===String(nativeRoundAttempt(s,round,beforeIndex)));
  return !!row&&r.events.indexOf(row)<beforeIndex&&doHasProcessedEvent(r.processedEvents,penProofKey(row));
}
function nativeDeclarationProof(e:SafeEvent):string{
  return PEN_NATIVE_PROOF+JSON.stringify([e.type,e.roundNumber,e.playerId,e.sourceCardId,e.abilityId,e.triggerEventId,
    e.details?.donor,e.details?.attempt,e.details?.attackFactCount]);
}
function copiedPhaseUseKey(sourceId:string,actor:string,abilityId:string):string{
  return sourceId+':'+abilityId+(abilityId==='sc-sasaki-2.same-battlefield-silence'?':'+actor:'');
}
export function recordMoriartyNativeDeclaration(s:GameState,sourceId:string,actor:string,abilityId:string,
  suppressed:PenTextSuppression):boolean {
  const r=s.abilityRuntime,def=PEN_NATIVE_CLAUSES[abilityId];
  if(!r||!def)return false;
  const copy=liveMoriartyNativeCopy(s,sourceId,actor,def,abilityId,suppressed);
  if(!copy||r.usedAbilities[copiedPhaseUseKey(sourceId,actor,abilityId)]!==s.round.roundNumber||
    (r.abilityUsage[`phase_action:${s.round.roundNumber}:${sourceId}:${abilityId}`]??0)!==1)return false;
  const e:SafeEvent={type:MORIARTY_NATIVE_DECLARED,roundNumber:copy.round,playerId:actor,sourceCardId:sourceId,
    abilityId,triggerEventId:copy.receiptId,details:{donor:def,attempt:String(copy.attempt),attackFactCount:String(r.attackPlayFacts?.length??0)}};
  if(doHasProcessedEvent(r.processedEvents,nativeDeclarationProof(e)))return false;
  r.events.push(e);appendProcessedKey(r.processedEvents,nativeDeclarationProof(e));return true;
}
export function currentMoriartyNativeDeclaration(s:GameState,sourceId:string|undefined,actor:string,abilityId:string,
  receiptId?:string):SafeEvent|undefined {
  const r=s.abilityRuntime;if(!r||!modeBag(s).moriartyPenCopies)return;
  const rows=doEventsOfType(r.events,MORIARTY_NATIVE_DECLARED);if(!rows.length)return;
  const attempt=String(nativeRoundAttempt(s));
  return rows.find(e=>e.type===MORIARTY_NATIVE_DECLARED&&
    (!sourceId||e.sourceCardId===sourceId)&&e.playerId===actor&&e.abilityId===abilityId&&e.roundNumber===s.round.roundNumber&&
    e.details?.attempt===attempt&&(!receiptId||e.triggerEventId===receiptId)&&
    doHasProcessedEvent(r.processedEvents,nativeDeclarationProof(e)));
}
export function historicalMoriartyNativeDeclaration(s:GameState,sourceId:string,actor:string,abilityId:string,
  round:number,receiptId:string,beforeIndex:number):SafeEvent|undefined {
  const r=s.abilityRuntime;if(!r)return;
  const declaration=doEventsOfType(r.events,MORIARTY_NATIVE_DECLARED).find(e=>e.type===MORIARTY_NATIVE_DECLARED&&
    e.sourceCardId===sourceId&&e.playerId===actor&&e.abilityId===abilityId&&e.roundNumber===round&&e.triggerEventId===receiptId);
  if(!declaration||r.events.indexOf(declaration)>=beforeIndex||
    declaration.details?.attempt!==String(nativeRoundAttempt(s,round,beforeIndex))||
    !doHasProcessedEvent(r.processedEvents,nativeDeclarationProof(declaration)))return;
  return declaration;
}


const PEN_PROPHECY_OFFERED='moriarty_pen_prophecy_offered';
const PEN_PROPHECY_OFFER_PROOF='moriarty-pen-prophecy-offer-proof:';
function prophecyOfferProof(e:SafeEvent):string{
  return PEN_PROPHECY_OFFER_PROOF+JSON.stringify([e.type,e.roundNumber,e.playerId,e.sourceCardId,e.abilityId,
    e.triggerEventId,e.cardInstanceId,e.details?.copyReceiptId,e.details?.targetId,e.details?.attempt,e.details?.attackFactIndex,e.details?.printedPower]);
}
function exactProphecyOfferFact(s:GameState,e:SafeEvent):boolean{
  const r=s.abilityRuntime,raw=e.details?.attackFactIndex;
  if(!r||!/^(0|[1-9][0-9]*)$/.test(raw??'')||!Number.isSafeInteger(Number(raw)))return false;
  const fact=r.attackPlayFacts?.[Number(raw)],physical=s.cards.find(c=>c.instanceId===e.cardInstanceId);
  return !!fact&&!!physical&&fact.definitionId===physical.definitionId&&fact.round===e.roundNumber&&fact.instanceId===e.cardInstanceId&&fact.playerId===e.details?.targetId&&isFaceUpActualAttackPlayFact(fact);
}
export function recordMoriartyProphecyOffer(s:GameState,sourceId:string,actor:string,event:AbilityEvent,attackFactIndex:number,printedPower:number,
  suppressed:PenTextSuppression):boolean {
  const r=s.abilityRuntime,abilityId='sc-arjuna-2.prophecy-shot';
  const type=event.playedCards?.find(c=>c.instanceId===event.sourceCardId&&c.controllerId===event.playerId)?.cardType;
  if(!r||!Number.isFinite(printedPower)||event.type!=='on_card_played'||!event.playerId||event.playerId===actor||!event.sourceCardId||!type||
    !hasFaceUpAttackPlayEventFact(event,event.sourceCardId,event.playerId,type))return false;
  const copy=liveMoriartyNativeCopy(s,sourceId,actor,PEN_NATIVE_CLAUSES[abilityId]!,abilityId,suppressed);
  const declaration=copy&&currentMoriartyNativeDeclaration(s,sourceId,actor,abilityId,copy.receiptId);
  if(!copy||!declaration||!Number.isSafeInteger(attackFactIndex)||attackFactIndex<Number(declaration.details?.attackFactCount))return false;
  const row:SafeEvent={type:PEN_PROPHECY_OFFERED,roundNumber:copy.round,playerId:actor,sourceCardId:sourceId,abilityId,
    triggerEventId:event.id,cardInstanceId:event.sourceCardId,details:{copyReceiptId:copy.receiptId,targetId:event.playerId,
      attempt:String(copy.attempt),attackFactIndex:String(attackFactIndex),printedPower:String(printedPower)}};
  if(!exactProphecyOfferFact(s,row)||doEventsOfType(r.events,PEN_PROPHECY_OFFERED).some(e=>e.type===PEN_PROPHECY_OFFERED&&
    e.details?.copyReceiptId===copy.receiptId&&(e.triggerEventId===event.id||e.details.attackFactIndex===row.details!.attackFactIndex)))return false;
  r.events.push(row);appendProcessedKey(r.processedEvents,prophecyOfferProof(row));return true;
}
export function currentMoriartyProphecyOffer(s:GameState,sourceId:string,actor:string,event:AbilityEvent):SafeEvent|undefined {
  const r=s.abilityRuntime;if(!r)return;
  const row=doEventsOfType(r.events,PEN_PROPHECY_OFFERED).find(e=>e.type===PEN_PROPHECY_OFFERED&&e.sourceCardId===sourceId&&
    e.playerId===actor&&e.triggerEventId===event.id&&e.cardInstanceId===event.sourceCardId&&e.details?.targetId===event.playerId&&
    e.roundNumber===s.round.roundNumber&&e.details?.attempt===String(nativeRoundAttempt(s)));
  if(!row||!row.details?.copyReceiptId||!exactProphecyOfferFact(s,row)||!doHasProcessedEvent(r.processedEvents,event.id)||
    !doHasProcessedEvent(r.processedEvents,prophecyOfferProof(row))||
    !currentMoriartyNativeDeclaration(s,sourceId,actor,'sc-arjuna-2.prophecy-shot',row.details.copyReceiptId))return;
  if(doEventsOfType(r.events,'arjuna_prophecy_defeat').some(e=>e.type==='arjuna_prophecy_defeat'&&e.details?.copyReceiptId===row.details!.copyReceiptId))return;
  return row;
}
function historicalMoriartyProphecyOffer(s:GameState,e:SafeEvent,beforeIndex:number):SafeEvent|undefined{
  const r=s.abilityRuntime;if(!r)return;
  return doEventsOfType(r.events,PEN_PROPHECY_OFFERED).find(x=>x.type===PEN_PROPHECY_OFFERED&&r.events.indexOf(x)<beforeIndex&&
    x.sourceCardId===e.sourceCardId&&x.playerId===e.playerId&&x.abilityId===e.abilityId&&x.triggerEventId===e.triggerEventId&&
    x.cardInstanceId===e.details?.usedCardId&&x.details?.targetId===e.details?.targetId&&x.details?.copyReceiptId===e.details?.copyReceiptId&&
    x.roundNumber===Number(e.details?.round)&&doHasProcessedEvent(r.processedEvents,prophecyOfferProof(x)));
}

const PEN_PROPHECY_PROOF='moriarty-pen-prophecy-proof:';
function prophecyResolutionProof(e:SafeEvent):string {
  return PEN_PROPHECY_PROOF+JSON.stringify([e.type,e.playerId,e.sourceCardId,e.abilityId,e.battlefieldId,e.details?.round,
    e.details?.targetId,e.details?.usedCardId,e.details?.copyReceiptId,e.triggerEventId]);
}
export function recordMoriartyProphecyResolution(s:GameState,e:SafeEvent):boolean{
  const r=s.abilityRuntime;if(!r||!e.sourceCardId||!e.playerId||!e.details?.copyReceiptId||!e.abilityId||!e.triggerEventId||!doHasProcessedEvent(r.processedEvents,e.triggerEventId)||
    !historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,e.abilityId,s.round.roundNumber,e.details.copyReceiptId,r.events.length)||
    !historicalMoriartyProphecyOffer(s,e,r.events.length)||doHasProcessedEvent(r.processedEvents,prophecyResolutionProof(e)))return false;
  appendProcessedKey(r.processedEvents,prophecyResolutionProof(e));return true;
}
export function provenMoriartyProphecyResolution(s:GameState,e:SafeEvent):boolean {
  const r=s.abilityRuntime,at=r?.events.indexOf(e)??-1,round=Number(e.details?.round);
  if(!r||at<0||e.type!=='arjuna_prophecy_defeat'||e.abilityId!=='sc-arjuna-2.prophecy-shot'||
    !e.sourceCardId||!e.playerId||!e.details?.copyReceiptId||!e.details.targetId||e.details.targetId===e.playerId||
    !e.details.usedCardId||!e.battlefieldId||!e.triggerEventId||!Number.isSafeInteger(round)||
    !doHasProcessedEvent(r.processedEvents,prophecyResolutionProof(e)))return false;
  const declaration=historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,e.abilityId,round,e.details.copyReceiptId,at);
  const offer=historicalMoriartyProphecyOffer(s,e,at);
  if(!declaration||!offer)return false;
  // Only current-attempt attack facts remain authoritative after a restart.
  if(round!==s.round.roundNumber||declaration.details?.attempt!==String(nativeRoundAttempt(s)))return true;
  return doHasProcessedEvent(r.processedEvents,e.triggerEventId)&&
    exactProphecyOfferFact(s,offer)&&Number(offer.details?.attackFactIndex)>=Number(declaration.details?.attackFactCount)&&
    !!r.effectDefeats?.some(f=>f.sourceCardId===e.sourceCardId&&f.sourceDefinitionId===MORIARTY_S3&&
      f.abilityId===e.abilityId&&f.controllerId===e.playerId&&f.round===round&&f.battlefieldId===e.battlefieldId&&
      f.targetPlayerIds.length===1&&f.targetPlayerIds[0]===e.details!.targetId);
}

const ARASH_COPY_DISCARD_PROOF='moriarty-arash-discard-proof:';
function copiedArashDiscardProof(e:SafeEvent):string{
  return ARASH_COPY_DISCARD_PROOF+JSON.stringify([e.playerId,e.sourceCardId,e.abilityId,e.cardInstanceId,e.roundNumber,e.details]);
}
/** Actual native Clairvoyance discard settles once with the printed read results from the common authority. */
export function recordCopiedArashDiscard(s:GameState,e:SafeEvent,top:number|undefined,selected:number|undefined,grantId:string|undefined):boolean{
  const r=s.abilityRuntime,ability='sc-arash-2.clairvoyance-power';
  if(!r||!e.sourceCardId||!e.playerId||!e.cardInstanceId||e.abilityId!==ability||!e.details?.selectedCardId)return false;
  const copy=liveMoriartyNativeCopy(s,e.sourceCardId,e.playerId,'servant.arash.skill.sc-arash-2',ability);
  const declaration=copy&&currentMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,ability,copy.receiptId);
  if(!copy||!declaration||!s.cards.some(c=>c.instanceId===e.cardInstanceId&&c.ownerPlayerId===e.playerId&&c.zone==='discard'))return false;
  e.roundNumber=copy.round;e.details={...e.details,copyReceiptId:copy.receiptId,attempt:String(copy.attempt),
    topRank:top===undefined?'undefined':String(top),selectedRank:selected===undefined?'undefined':String(selected),fromZone:'deck',toZone:'discard',grantId:grantId??''};
  if(doHasProcessedEvent(r.processedEvents,copiedArashDiscardProof(e)))return false;
  appendProcessedKey(r.processedEvents,copiedArashDiscardProof(e));return true;
}
const BLESSED_PEN='sc-arjuna-1.blessed-hero',JUDGMENT_PEN='sc-arjuna-3.judgment';
const BLESSED_PICK='moriarty_pen_blessed_hero_picked',JUDGMENT_RESOLVED='moriarty_pen_judgment_resolved';
const ARJUNA_DIRECT_PROOF='moriarty-pen-arjuna-direct-proof:';
function arjunaDirectProof(e:SafeEvent):string {
  return ARJUNA_DIRECT_PROOF+JSON.stringify([e.type,e.roundNumber,e.playerId,e.sourceCardId,e.abilityId,e.triggerEventId,e.visibility??null,
    e.cardInstanceId??null,e.fromZone??null,e.toZone??null,e.battlefieldId??null,e.details]);
}
function appendArjunaDirect(s:GameState,e:SafeEvent):boolean {
  const r=s.abilityRuntime!;
  if(doEventsOfType(r.events,e.type).some(x=>x.type===e.type&&x.triggerEventId===e.triggerEventId)||
     doHasProcessedEvent(r.processedEvents,arjunaDirectProof(e)))return false;
  r.events.push(e);appendProcessedKey(r.processedEvents,arjunaDirectProof(e));return true;
}
export function recordMoriartyBlessedHeroPick(s:GameState,sourceId:string,actor:string,cardId:string,fromZone:string,
  suppressed?:PenTextSuppression):boolean {
  const r=s.abilityRuntime,copy=liveMoriartyNativeCopy(s,sourceId,actor,PEN_NATIVE_CLAUSES[BLESSED_PEN]!,BLESSED_PEN,suppressed);
  const picked=s.cards.find(c=>c.instanceId===cardId);
  if(!r||!copy||!picked||picked.ownerPlayerId!==actor||picked.zone!=='hand'||
     !['deck','discard'].includes(fromZone)||r.pack.cards[picked.definitionId]?.cardType!=='basic_attack'||
     !currentMoriartyNativeDeclaration(s,sourceId,actor,BLESSED_PEN,copy.receiptId))return false;
  return appendArjunaDirect(s,{type:BLESSED_PICK,roundNumber:copy.round,playerId:actor,sourceCardId:sourceId,
    abilityId:BLESSED_PEN,triggerEventId:copy.receiptId,visibility:actor,cardInstanceId:cardId,fromZone,toZone:'hand',
    details:{attempt:String(copy.attempt),definitionId:picked.definitionId}});
}
function provenArjunaDirect(s:GameState,e:SafeEvent):boolean {
  const r=s.abilityRuntime,at=r?.events.indexOf(e)??-1,d=e.details;
  if(!r||at<0||!e.playerId||!e.sourceCardId||!e.triggerEventId||!Number.isSafeInteger(e.roundNumber)||
     e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||!d||
     d.attempt!==String(nativeRoundAttempt(s,e.roundNumber!,at))||
     !doHasProcessedEvent(r.processedEvents,arjunaDirectProof(e)))return false;
  if(e.type===BLESSED_PICK){
    return e.abilityId===BLESSED_PEN&&e.visibility===e.playerId&&!!e.cardInstanceId&&
      !!e.fromZone&&['deck','discard'].includes(e.fromZone)&&e.toZone==='hand'&&
      hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId','visibility','cardInstanceId','fromZone','toZone','details'])&&
      hasExactKeys(d,['attempt','definitionId'])&&!!d.definitionId&&r.pack.cards[d.definitionId]?.cardType==='basic_attack'&&
      s.cards.some(c=>c.instanceId===e.cardInstanceId&&c.definitionId===d.definitionId)&&
      !!historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,BLESSED_PEN,e.roundNumber!,e.triggerEventId,at);
  }
  if(e.type!==JUDGMENT_RESOLVED||e.abilityId!==JUDGMENT_PEN||!e.battlefieldId||
     !s.map.locations.some(l=>l.id===e.battlefieldId)||
     !hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId','battlefieldId','details'])||
     !hasExactKeys(d,['attempt','targetIds'])||
     !historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,JUDGMENT_PEN,e.roundNumber!,e.triggerEventId,at))return false;
  let ids:unknown; try{ids=JSON.parse(d.targetIds??'');}catch{return false;}
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||id===e.playerId||!s.players.some(p=>p.id===id))||
     d.targetIds!==JSON.stringify(ids))return false;
  return doEventsOfType(r.events,'arjuna_judgment_defeat').some(x=>x.type==='arjuna_judgment_defeat'&&
    r.events.indexOf(x)<at&&x.playerId===e.playerId&&x.sourceCardId===e.sourceCardId&&x.abilityId===JUDGMENT_PEN&&
    x.battlefieldId===e.battlefieldId&&x.details?.round===String(e.roundNumber)&&x.details.targetIds===d.targetIds);
}
export function currentMoriartyBlessedHeroPick(s:GameState,sourceId:string,actor:string,pickedCardId:string,
  suppressed?:PenTextSuppression):boolean {
  const r=s.abilityRuntime,copy=liveMoriartyNativeCopy(s,sourceId,actor,PEN_NATIVE_CLAUSES[BLESSED_PEN]!,BLESSED_PEN,suppressed);
  return !!r&&!!copy&&doEventsOfType(r.events,BLESSED_PICK).some(e=>e.type===BLESSED_PICK&&
    e.sourceCardId===sourceId&&e.playerId===actor&&e.triggerEventId===copy.receiptId&&e.cardInstanceId===pickedCardId&&
    e.roundNumber===copy.round&&e.details?.attempt===String(copy.attempt)&&provenArjunaDirect(s,e));
}
export function recordMoriartyJudgmentResolution(s:GameState,sourceId:string,actor:string,copyReceiptId:string,battlefieldId:string,targets:readonly string[]):boolean {
  const r=s.abilityRuntime;if(!r||!targets.length||!historicalMoriartyNativeDeclaration(s,sourceId,actor,JUDGMENT_PEN,s.round.roundNumber,copyReceiptId,r.events.length))return false;
  return appendArjunaDirect(s,{type:JUDGMENT_RESOLVED,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:sourceId,
    abilityId:JUDGMENT_PEN,triggerEventId:copyReceiptId,battlefieldId,details:{attempt:String(nativeRoundAttempt(s)),targetIds:JSON.stringify(targets)}});
}
export function validMoriartyJudgmentDefeat(s:GameState,fact:{sourceCardId:string;sourceDefinitionId:string;controllerId:string;abilityId:string;round:number; battlefieldId:string;targetPlayerIds:string[]}):boolean {
  const r=s.abilityRuntime;
  return !!r&&fact.sourceDefinitionId===MORIARTY_S3&&fact.abilityId===JUDGMENT_PEN&&
    doEventsOfType(r.events,JUDGMENT_RESOLVED).some(e=>e.type===JUDGMENT_RESOLVED&&e.sourceCardId===fact.sourceCardId&&
      e.playerId===fact.controllerId&&e.roundNumber===fact.round&&e.battlefieldId===fact.battlefieldId&&
      e.details?.attempt===String(nativeRoundAttempt(s))&&e.details.targetIds===JSON.stringify(fact.targetPlayerIds)&&provenArjunaDirect(s,e));
}
function validMoriartyArjunaDirectHistory(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const rows=[...doEventsOfType(r.events,BLESSED_PICK),...doEventsOfType(r.events,JUDGMENT_RESOLVED)];
  const keys=rows.map(arjunaDirectProof),registered=processedKeysWithPrefix(r.processedEvents,ARJUNA_DIRECT_PROOF);
  if(keys.length!==registered.length||new Set(keys).size!==keys.length||new Set(registered).size!==registered.length||
     new Set(rows.map(e=>JSON.stringify([e.type,e.triggerEventId]))).size!==rows.length||rows.some(e=>!provenArjunaDirect(s,e)))return false;
  if(rows.some(e=>e.type===JUDGMENT_RESOLVED&&e.roundNumber===s.round.roundNumber&&e.details?.attempt===String(nativeRoundAttempt(s))&&
    !r.effectDefeats?.some(f=>f.sourceDefinitionId===MORIARTY_S3&&f.abilityId===JUDGMENT_PEN&&f.sourceCardId===e.sourceCardId&&
      f.controllerId===e.playerId&&f.round===e.roundNumber&&f.battlefieldId===e.battlefieldId&&JSON.stringify(f.targetPlayerIds)===e.details?.targetIds)))return false;
  return doEventsOfType(r.events,MORIARTY_NATIVE_DECLARED).filter(e=>e.abilityId===BLESSED_PEN).every(d=>
    rows.some(e=>e.type===BLESSED_PICK&&e.sourceCardId===d.sourceCardId&&e.playerId===d.playerId&&
      e.triggerEventId===d.triggerEventId&&r.events.indexOf(e)>r.events.indexOf(d)));
}

const CARMILLA_PEN='servant.carmilla.skill.sc-carmilla-2.activate-opponent-dark-attack';
const CARMILLA_PEN_PROOF='moriarty-pen-carmilla-result-proof:';
const CARMILLA_RESOLVED='carmilla_torture_combat_resolved',CARMILLA_BLOCKED='carmilla_torture_combat_blocked';
function carmillaPenProof(e:SafeEvent,index:number):string {
  return CARMILLA_PEN_PROOF+JSON.stringify([e.type,e.sourceCardId,e.playerId,e.abilityId,e.cardInstanceId??null,e.visibility??null,e.details,index]);
}
export function recordMoriartyCarmillaOutcome(s:GameState,e:SafeEvent,index:number):boolean {
  const r=s.abilityRuntime!,fact=r.attackPlayFacts?.[index];
  if(!e.sourceCardId||!e.playerId||!e.details?.copyReceiptId||!fact||fact.playerId!==e.details.affectedControllerId||
    !isFaceDownActualAttackPlayFact(fact)||fact.round!==s.round.roundNumber||e.cardInstanceId!==undefined&&fact.instanceId!==e.cardInstanceId||
    !currentMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,CARMILLA_PEN,e.details.copyReceiptId)||
    [CARMILLA_RESOLVED,CARMILLA_BLOCKED].some(type=>doEventsOfType(r.events,type).some(row=>row.type===type&&row.details?.copyReceiptId===e.details!.copyReceiptId)))return false;
  const key=carmillaPenProof(e,index);
  if(doHasProcessedEvent(r.processedEvents,key))return false;
  r.events.push(e);appendProcessedKey(r.processedEvents,key);return true;
}
export function provenMoriartyCarmillaOutcome(s:GameState,e:SafeEvent,current=false):boolean {
  const r=s.abilityRuntime,at=r?.events.indexOf(e)??-1,d=e.details,round=Number(d?.round),blocked=e.type===CARMILLA_BLOCKED;
  if(!r||at<0||!e.sourceCardId||!e.playerId||e.abilityId!==CARMILLA_PEN||(!blocked&&e.type!==CARMILLA_RESOLVED)||
    !d?.copyReceiptId||!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||String(round)!==d.round||
    !d.affectedControllerId||d.affectedControllerId===e.playerId||!s.players.some(p=>p.id===d.affectedControllerId)||
    d.attempt!==String(nativeRoundAttempt(s,round,at))||
    !hasExactKeys(d,['round','affectedControllerId','copyReceiptId','attempt',...(blocked?['reason']:[])])||
    !hasExactKeys(e as unknown as Record<string,unknown>,['type','playerId','sourceCardId','abilityId','details',...(blocked?['visibility']:['cardInstanceId'])])||
    (blocked?(e.visibility!==e.playerId||d.reason!=='facedown_activation_forbidden'):!e.cardInstanceId)||
    !historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,CARMILLA_PEN,round,d.copyReceiptId,at))return false;
  const currentAttempt=round===s.round.roundNumber&&d.attempt===String(nativeRoundAttempt(s));
  if(current&&!currentAttempt)return false;
  const matching:number[]=[];
  for(const key of processedKeysWithPrefix(r.processedEvents,CARMILLA_PEN_PROOF)){
    try{
      const row=JSON.parse(key.slice(CARMILLA_PEN_PROOF.length)),index=row[7];
      if(Array.isArray(row)&&row.length===8&&Number.isSafeInteger(index)&&index>=0&&key===carmillaPenProof(e,index))matching.push(index);
    }catch{return false;}
  }
  if(matching.length!==1)return false;
  if(currentAttempt){
    const fact=r.attackPlayFacts?.[matching[0]!];
    if(!fact||!isFaceDownActualAttackPlayFact(fact)||fact.round!==round||fact.playerId!==d.affectedControllerId||
      !blocked&&fact.instanceId!==e.cardInstanceId)return false;
  }
  if(!blocked){
    const physical=s.cards.find(c=>c.instanceId===e.cardInstanceId);
    if(!physical)return false;
    if(currentAttempt&&r.pack.cards[physical.definitionId]?.cardType==='basic_attack'&&s.round.activePhase!=='round_end'&&
      physical.controllerPlayerId===e.playerId&&r.abilityUsage['carmilla-control:'+round+':'+physical.instanceId]!==1)return false;
  }
  return true;
}
function validMoriartyCarmillaHistory(s:GameState,declarations:SafeEvent[]):boolean {
  const r=s.abilityRuntime!;
  const rows=[...doEventsOfType(r.events,CARMILLA_RESOLVED),...doEventsOfType(r.events,CARMILLA_BLOCKED)]
    .filter(e=>(e.type===CARMILLA_RESOLVED||e.type===CARMILLA_BLOCKED)&&
      (e.details?.copyReceiptId!==undefined||s.cards.some(c=>c.instanceId===e.sourceCardId&&c.definitionId===MORIARTY_S3)));
  const keys=processedKeysWithPrefix(r.processedEvents,CARMILLA_PEN_PROOF);
  return rows.length===keys.length&&new Set(rows.map(e=>e.details?.copyReceiptId)).size===rows.length&&
    rows.every(e=>provenMoriartyCarmillaOutcome(s,e))&&
    declarations.filter(e=>e.abilityId===CARMILLA_PEN).every(d=>rows.filter(e=>e.details?.copyReceiptId===d.triggerEventId&&
      e.playerId===d.playerId&&e.sourceCardId===d.sourceCardId).length===1);
}
const CROWN_PEN='sc-ishtar-1.exchange-luck',CROWN_PEN_CLOSE='moriarty_pen_crown_closed',CROWN_PEN_PROOF='moriarty-pen-crown-proof:';
function crownPenProof(e:SafeEvent):string {
  return CROWN_PEN_PROOF+JSON.stringify([e.type,e.roundNumber,e.sourceCardId,e.playerId,e.abilityId,e.triggerEventId,e.cardInstanceId??null,e.visibility??null,e.details]);
}
export function recordMoriartyCrownClose(s:GameState,sourceId:string,actor:string,receipt:string,spent:string,picked:string,closeStart:number):boolean{
  const r=s.abilityRuntime!,round=s.round.roundNumber;
  const closeIndex=r.events.findIndex((e,i)=>i>=closeStart&&e.type==='attack_closed'&&e.sourceCardId===spent&&e.playerId===actor&&e.abilityId===CROWN_PEN);
  if(closeIndex<0||spent===picked||!historicalMoriartyNativeDeclaration(s,sourceId,actor,CROWN_PEN,round,receipt,closeIndex)||
    doEventsOfType(r.events,CROWN_PEN_CLOSE).some(e=>e.type===CROWN_PEN_CLOSE&&e.triggerEventId===receipt))return false;
  const e:SafeEvent={type:CROWN_PEN_CLOSE,roundNumber:round,sourceCardId:sourceId,playerId:actor,abilityId:CROWN_PEN,
    triggerEventId:receipt,cardInstanceId:spent,visibility:actor,details:{picked,attempt:String(nativeRoundAttempt(s)),closeIndex:String(closeIndex)}};
  r.events.push(e);appendProcessedKey(r.processedEvents,crownPenProof(e));return true;
}
function provenMoriartyCrownClose(s:GameState,e:SafeEvent):boolean{
  const r=s.abilityRuntime,at=r?.events.indexOf(e)??-1,d=e.details;
  if(!r||at<0||e.type!==CROWN_PEN_CLOSE||e.abilityId!==CROWN_PEN||!e.sourceCardId||!e.playerId||!e.triggerEventId||
    !e.cardInstanceId||e.visibility!==e.playerId||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||
    !d?.picked||d.picked===e.cardInstanceId||d.attempt!==String(nativeRoundAttempt(s,e.roundNumber!,at))||
    !hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','sourceCardId','playerId','abilityId','triggerEventId','cardInstanceId','visibility','details'])||
    !hasExactKeys(d,['picked','attempt','closeIndex'])||!/^(0|[1-9][0-9]*)$/.test(d.closeIndex??'')||
    !Number.isSafeInteger(Number(d.closeIndex))||!doHasProcessedEvent(r.processedEvents,crownPenProof(e)))return false;
  const closeIndex=Number(d.closeIndex),close=r.events[closeIndex];
  return closeIndex<at&&!!historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,CROWN_PEN,e.roundNumber!,e.triggerEventId,closeIndex)&&
    close?.type==='attack_closed'&&close.sourceCardId===e.cardInstanceId&&close.playerId===e.playerId&&close.abilityId===CROWN_PEN&&
    s.cards.some(c=>c.instanceId===e.cardInstanceId)&&s.cards.some(c=>c.instanceId===d.picked);
}
export function currentMoriartyCrownClose(s:GameState,sourceId:string,actor:string,receipt:string,spent:string,picked:string):boolean{
  const r=s.abilityRuntime;
  return !!r&&doEventsOfType(r.events,CROWN_PEN_CLOSE).some(e=>e.type===CROWN_PEN_CLOSE&&e.sourceCardId===sourceId&&
    e.playerId===actor&&e.triggerEventId===receipt&&e.cardInstanceId===spent&&e.details?.picked===picked&&
    e.roundNumber===s.round.roundNumber&&e.details.attempt===String(nativeRoundAttempt(s))&&provenMoriartyCrownClose(s,e));
}
const CROWN_PEN_PLAY='ishtar_luck_exchanged';
export function recordMoriartyCrownPlayed(s:GameState,sourceId:string,actor:string,receipt:string,spent:string,picked:string,firstFact:number):boolean{
  const r=s.abilityRuntime!,facts=r.attackPlayFacts??[];
  const index=facts.findIndex((f,i)=>i>=firstFact&&f.instanceId===picked&&f.playerId===actor&&f.round===s.round.roundNumber&&isFaceUpActualAttackPlayFact(f));
  if(index<0||!currentMoriartyCrownClose(s,sourceId,actor,receipt,spent,picked)||
    doEventsOfType(r.events,CROWN_PEN_PLAY).some(e=>e.type===CROWN_PEN_PLAY&&e.triggerEventId===receipt))return false;
  const e:SafeEvent={type:CROWN_PEN_PLAY,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:sourceId,abilityId:CROWN_PEN,
    triggerEventId:receipt,cardInstanceId:picked,details:{attempt:String(nativeRoundAttempt(s)),attackFactIndex:String(index),spent}};
  r.events.push(e);appendProcessedKey(r.processedEvents,crownPenProof(e));return true;
}
function provenMoriartyCrownPlayed(s:GameState,e:SafeEvent):boolean{
  const r=s.abilityRuntime!,at=r.events.indexOf(e),d=e.details;
  if(at<0||!e.sourceCardId||!e.playerId||e.abilityId!==CROWN_PEN||!e.triggerEventId||!e.cardInstanceId||!e.roundNumber||
    !d?.spent||d.attempt!==String(nativeRoundAttempt(s,e.roundNumber,at))||
    !hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId','cardInstanceId','details'])||
    !hasExactKeys(d,['attempt','attackFactIndex','spent'])||!/^(0|[1-9][0-9]*)$/.test(d.attackFactIndex??'')||
    !Number.isSafeInteger(Number(d.attackFactIndex))||!doHasProcessedEvent(r.processedEvents,crownPenProof(e)))return false;
  const close=doEventsOfType(r.events,CROWN_PEN_CLOSE).find(c=>c.type===CROWN_PEN_CLOSE&&c.triggerEventId===e.triggerEventId&&
    c.sourceCardId===e.sourceCardId&&c.playerId===e.playerId&&c.roundNumber===e.roundNumber&&c.details?.attempt===d.attempt&&
    c.cardInstanceId===d.spent&&c.details?.picked===e.cardInstanceId);
  if(!close||r.events.indexOf(close)>=at||!provenMoriartyCrownClose(s,close))return false;
  if(e.roundNumber===s.round.roundNumber&&d.attempt===String(nativeRoundAttempt(s))){
    const f=r.attackPlayFacts?.[Number(d.attackFactIndex)];
    if(!f||f.instanceId!==e.cardInstanceId||f.playerId!==e.playerId||f.round!==e.roundNumber||!isFaceUpActualAttackPlayFact(f))return false;
  }
  return true;
}
export function currentMoriartyCrownPlayed(s:GameState,sourceId:string,actor:string,receipt:string,picked:string):boolean{
  return !!s.abilityRuntime&&doEventsOfType(s.abilityRuntime.events,CROWN_PEN_PLAY).some(e=>e.type===CROWN_PEN_PLAY&&e.sourceCardId===sourceId&&
    e.playerId===actor&&e.triggerEventId===receipt&&e.cardInstanceId===picked&&e.roundNumber===s.round.roundNumber&&
    e.details?.attempt===String(nativeRoundAttempt(s))&&provenMoriartyCrownPlayed(s,e));
}
function validMoriartyCrownHistory(s:GameState,declarations:SafeEvent[]):boolean{
  const r=s.abilityRuntime!,rows=doEventsOfType(r.events,CROWN_PEN_CLOSE).filter(e=>e.type===CROWN_PEN_CLOSE);
  const played=doEventsOfType(r.events,CROWN_PEN_PLAY).filter(e=>e.type===CROWN_PEN_PLAY&&
    (e.triggerEventId!==undefined||s.cards.some(c=>c.instanceId===e.sourceCardId&&c.definitionId===MORIARTY_S3)));
  const keys=processedKeysWithPrefix(r.processedEvents,CROWN_PEN_PROOF);
  return rows.length+played.length===keys.length&&new Set(rows.map(e=>e.triggerEventId)).size===rows.length&&
    new Set(played.map(e=>e.triggerEventId)).size===played.length&&played.every(e=>provenMoriartyCrownPlayed(s,e))&&
    rows.every(e=>provenMoriartyCrownClose(s,e))&&declarations.filter(e=>e.abilityId===CROWN_PEN).every(d=>
      rows.filter(e=>e.triggerEventId===d.triggerEventId&&e.playerId===d.playerId&&e.sourceCardId===d.sourceCardId).length===1);
}
const ARMAMENT_PEN='servant.enkidu.skill.sc-enkidu-1',ARMAMENT_STACK='sc-enkidu-1.stack',ARMAMENT_DISCARD='sc-enkidu-1.discard-top';
const ARMAMENT_STACKED='moriarty_pen_armament_stacked',ARMAMENT_EXIT='moriarty_pen_armament_exit',ARMAMENT_PROOF='moriarty-pen-armament-proof:';
function armamentPenProof(e:SafeEvent):string {
  return ARMAMENT_PROOF+JSON.stringify([e.type,e.roundNumber,e.playerId,e.sourceCardId,e.abilityId,e.triggerEventId,e.cardInstanceId,e.visibility??null,e.details]);
}
function armamentHistoryRows(s:GameState,type:string):SafeEvent[]{
  return s.abilityRuntime?doEventsOfType(s.abilityRuntime.events,type).filter(e=>e.type===type):[];
}
function openArmamentStackRows(s:GameState,sourceId:string):SafeEvent[]{
  const exited=armamentHistoryRows(s,ARMAMENT_EXIT);
  return armamentHistoryRows(s,ARMAMENT_STACKED).filter(e=>e.sourceCardId===sourceId&&
    !exited.some(x=>x.sourceCardId===e.sourceCardId&&x.triggerEventId===e.triggerEventId&&x.cardInstanceId===e.cardInstanceId));
}
export function moriartyPenArmamentTop(s:GameState,sourceId:string,suppressed?:PenTextSuppression):AuthoringCard|undefined{
  const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===sourceId&&c.definitionId===MORIARTY_S3);
  if(!r||!source||getActiveMoriartyPenCopy(s,sourceId)?.originalDefinitionId!==ARMAMENT_PEN)return;
  const copy=liveMoriartyNativeCopy(s,sourceId,source.controllerPlayerId,ARMAMENT_PEN,ARMAMENT_STACK,suppressed);
  if(!copy)return;
  const rows=openArmamentStackRows(s,sourceId).filter(e=>e.triggerEventId===copy.receiptId);
  for(let i=s.cards.length-1;i>=0;i--){
    const c=s.cards[i]!;
    if(c.zone!==sourceStackZone(sourceId)||c.ownerPlayerId!==source.ownerPlayerId||c.controllerPlayerId!==source.controllerPlayerId)continue;
    if(!rows.some(e=>e.cardInstanceId===c.instanceId&&doHasProcessedEvent(r.processedEvents,armamentPenProof(e))))continue;
    const def=r.pack.cards[c.definitionId];if(def?.cardType==='basic_attack')return def;
  }
}
export function recordMoriartyArmamentStack(s:GameState,sourceId:string,actor:string,cardId:string,receipt:string):boolean{
  const r=s.abilityRuntime!,card=s.cards.find(c=>c.instanceId===cardId);
  if(!card||card.zone!==sourceStackZone(sourceId)||card.ownerPlayerId!==actor||card.controllerPlayerId!==actor||
    r.pack.cards[card.definitionId]?.cardType!=='basic_attack'||card.visibility.scope!=='owner_only'||
    !currentMoriartyNativeDeclaration(s,sourceId,actor,ARMAMENT_STACK,receipt)||openArmamentStackRows(s,sourceId).some(e=>e.cardInstanceId===cardId))return false;
  const e:SafeEvent={type:ARMAMENT_STACKED,roundNumber:s.round.roundNumber,sourceCardId:sourceId,playerId:actor,abilityId:ARMAMENT_STACK,
    triggerEventId:receipt,cardInstanceId:cardId,visibility:actor,details:{attempt:String(nativeRoundAttempt(s)),definitionId:card.definitionId}};
  if(doHasProcessedEvent(r.processedEvents,armamentPenProof(e)))return false;
  r.events.push(e);appendProcessedKey(r.processedEvents,armamentPenProof(e));return true;
}
export function recordMoriartyArmamentExit(s:GameState,sourceId:string,cardId:string,reason:'discard_prefix'|'round_end'|'restart'|'permanent_exit',
  grantIds:readonly (readonly [string,string])[]=[]):boolean{
  const r=s.abilityRuntime!,stack=openArmamentStackRows(s,sourceId).find(e=>e.cardInstanceId===cardId),card=s.cards.find(c=>c.instanceId===cardId);
  if(!stack||!card||card.zone!=='discard'||card.ownerPlayerId!==stack.playerId||card.controllerPlayerId!==stack.playerId)return false;
  if(reason==='discard_prefix'&&!currentMoriartyNativeDeclaration(s,sourceId,stack.playerId!,ARMAMENT_DISCARD,stack.triggerEventId))return false;
  const e:SafeEvent={type:ARMAMENT_EXIT,roundNumber:stack.roundNumber!,sourceCardId:sourceId,playerId:stack.playerId!,abilityId:ARMAMENT_DISCARD,
    triggerEventId:stack.triggerEventId!,cardInstanceId:cardId,details:{attempt:stack.details!.attempt!,reason,grants:JSON.stringify(grantIds)}};
  if(doHasProcessedEvent(r.processedEvents,armamentPenProof(e)))return false;
  r.events.push(e);appendProcessedKey(r.processedEvents,armamentPenProof(e));return true;
}
function validMoriartyArmamentHistory(s:GameState,declarations:SafeEvent[]):boolean{
 const r=s.abilityRuntime!,stacks=armamentHistoryRows(s,ARMAMENT_STACKED),exits=armamentHistoryRows(s,ARMAMENT_EXIT);
 const keys=processedKeysWithPrefix(r.processedEvents,ARMAMENT_PROOF),all=[...stacks,...exits];
 if(all.length!==keys.length||new Set(all.map(armamentPenProof)).size!==all.length||all.some(e=>!keys.includes(armamentPenProof(e))))return false;
 const unique=(e:SafeEvent)=>JSON.stringify([e.sourceCardId,e.triggerEventId,e.cardInstanceId]),stackKeys=new Set<string>();
 for(const e of stacks){
   const d=e.details,at=r.events.indexOf(e),physical=s.cards.find(c=>c.instanceId===e.cardInstanceId);
   if(!e.sourceCardId||!e.playerId||!e.triggerEventId||!e.roundNumber||!physical||
      !hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','sourceCardId','playerId','abilityId','triggerEventId','cardInstanceId','visibility','details'])||
      !d||!hasExactKeys(d,['attempt','definitionId'])||d.definitionId!==physical.definitionId||
      e.visibility!==e.playerId||e.abilityId!==ARMAMENT_STACK||r.pack.cards[physical.definitionId]?.cardType!=='basic_attack'||
      d.attempt!==String(nativeRoundAttempt(s,e.roundNumber,at))||
      !historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,ARMAMENT_STACK,e.roundNumber,e.triggerEventId,at)||
      stackKeys.has(unique(e)))return false;
   stackKeys.add(unique(e));
 }
 const ended=new Set<string>(),grants=new Map<string,{actor:string;round:number;attrs:string[];receiver:string}>();
 for(const e of exits){
   const d=e.details,stack=stacks.find(x=>unique(x)===unique(e)),key=unique(e);
   if(!stack||ended.has(key)||r.events.indexOf(stack)>=r.events.indexOf(e)||!d||!hasExactKeys(d,['attempt','reason','grants'])||
     !hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','sourceCardId','playerId','abilityId','triggerEventId','cardInstanceId','details'])||
     e.roundNumber!==stack.roundNumber||e.playerId!==stack.playerId||e.abilityId!==ARMAMENT_DISCARD||d.attempt!==stack.details?.attempt||
     !['discard_prefix','round_end','restart','permanent_exit'].includes(d.reason??''))return false;
   ended.add(key);
   try{
     const ids:unknown=JSON.parse(d.grants??'null');
     if(!Array.isArray(ids)||ids.some(pair=>!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||!pair[0].startsWith('moriarty-enkidu-armament-attributes-')||typeof pair[1]!=='string'||!s.cards.some(c=>c.instanceId===pair[1]))||
       d.reason!=='discard_prefix'&&ids.length||d.reason==='discard_prefix'&&!historicalMoriartyNativeDeclaration(s,e.sourceCardId!,e.playerId!,ARMAMENT_DISCARD,e.roundNumber!,e.triggerEventId!,r.events.indexOf(e)))return false;
     const rawAttrs=r.pack.cards[stack.details!.definitionId!]?.cardFace.attributes;
     const attrs=Array.isArray(rawAttrs)?rawAttrs.filter((a):a is string=>typeof a==='string'):[];
     for(const [id,receiver] of ids){if(grants.has(id))return false;grants.set(id,{actor:e.playerId!,round:e.roundNumber!,attrs:[...attrs],receiver});}
   }catch{return false;}
 }
 for(const e of stacks.filter(e=>!ended.has(unique(e)))){
   const c=s.cards.find(c=>c.instanceId===e.cardInstanceId);
   if(!c||c.zone!==sourceStackZone(e.sourceCardId!)||c.ownerPlayerId!==e.playerId||c.controllerPlayerId!==e.playerId||
     e.roundNumber!==s.round.roundNumber||e.details?.attempt!==String(nativeRoundAttempt(s))||
     !s.cards.some(x=>x.instanceId===e.sourceCardId&&x.definitionId===MORIARTY_S3&&x.zone!=='removed_from_game'))return false;
 }
 for(const host of s.cards.filter(c=>c.definitionId===MORIARTY_S3))
   for(const c of s.cards.filter(c=>c.zone===sourceStackZone(host.instanceId)))
     if(!stacks.some(e=>e.sourceCardId===host.instanceId&&e.cardInstanceId===c.instanceId&&!ended.has(unique(e))))return false;
 const liveGrants=new Set<string>();
 for(const o of r.ongoingEffects.filter(o=>o.id.startsWith('moriarty-enkidu-armament-attributes-'))){
   const g=grants.get(o.id),m=o.ruleModifiers[0];
   if(!g||liveGrants.has(o.id)||o.sourceCardId!==g.receiver||o.controllerId!==g.actor||o.startRound!==g.round||
     o.starts!=='immediate'||o.cleanup!=='expire_after_duration'||o.publicZones.length||o.duration!=='this_round'||o.expiresAtRound!==g.round+1||
     o.abilityId!==ARMAMENT_DISCARD||o.sourceMustRemainActive!==true||o.ruleModifiers.length!==1||m?.sourceCardId!==g.receiver||
     m.controllerId!==g.actor||!hasExactKeys(m.definition,['rule','operation','scope','attributes'])||
     JSON.stringify(m.definition.scope)!==JSON.stringify({object:'source_card'})||
     m.definition.rule!=='card.attributes'||m.definition.operation!=='add'||
     JSON.stringify(m.definition.attributes)!==JSON.stringify(g.attrs))return false;
   liveGrants.add(o.id);
 }
 return declarations.filter(e=>e.abilityId===ARMAMENT_STACK).every(d=>stacks.filter(e=>e.triggerEventId===d.triggerEventId&&e.sourceCardId===d.sourceCardId).length===1);
}
const ENUMA_PEN='sc-enkidu-2.enuma-choice',ENUMA_PEN_CARD='servant.enkidu.skill.sc-enkidu-2';
const ENUMA_PAIR='moriarty_pen_regular_pair',ENUMA_GRANT='moriarty_pen_enuma_committed',ENUMA_PROOF='moriarty-pen-enuma-proof:';
function enumaPenProof(e:SafeEvent):string {
  return ENUMA_PROOF+JSON.stringify([e.type,e.roundNumber,e.playerId,e.sourceCardId,e.abilityId??null,e.triggerEventId??null,e.cardInstanceId??null,e.visibility,e.details]);
}
export function recordMoriartyEnumaPair(s:GameState,actor:string,sourceId:string,companionId:string):boolean{
  const r=s.abilityRuntime!,facts=r.attackPlayFacts??[],round=s.round.roundNumber;
  let sourceIndex=-1,partnerIndex=-1;
  for(let i=facts.length-1;i>=0;i--){const f=facts[i]!;if(f.playerId!==actor||f.round!==round)continue;
    if(sourceIndex<0&&f.instanceId===sourceId&&f.definitionId===MORIARTY_S3&&isFaceUpActualAttackPlayFact(f))sourceIndex=i;
    if(partnerIndex<0&&f.instanceId===companionId)partnerIndex=i;}
  const src=r.cardState[sourceId],other=r.cardState[companionId];
  if(sourceIndex<0||partnerIndex<0||sourceIndex===partnerIndex||!Number.isSafeInteger(src?.playedAtSequence)||!Number.isSafeInteger(other?.playedAtSequence)||
    !isHistoricalMoriartySource(s,sourceId,MORIARTY_S3,actor,round,r.events.length))return false;
  const e:SafeEvent={type:ENUMA_PAIR,roundNumber:round,playerId:actor,sourceCardId:sourceId,cardInstanceId:companionId,visibility:actor,
    details:{attempt:String(nativeRoundAttempt(s)),sourceIndex:String(sourceIndex),companionIndex:String(partnerIndex),
      sourceSequence:String(src!.playedAtSequence),companionSequence:String(other!.playedAtSequence)}};
  if(doHasProcessedEvent(r.processedEvents,enumaPenProof(e)))return false;
  r.events.push(e);appendProcessedKey(r.processedEvents,enumaPenProof(e));return true;
}
function provenMoriartyEnumaPair(s:GameState,e:SafeEvent):boolean{
  const r=s.abilityRuntime!,at=r.events.indexOf(e),d=e.details;
  if(at<0||e.type!==ENUMA_PAIR||!e.sourceCardId||!e.cardInstanceId||e.sourceCardId===e.cardInstanceId||!e.playerId||e.visibility!==e.playerId||
    !e.roundNumber||e.roundNumber>s.round.roundNumber||!hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','playerId','sourceCardId','cardInstanceId','visibility','details'])||
    !d||!hasExactKeys(d,['attempt','sourceIndex','companionIndex','sourceSequence','companionSequence'])||
    d.attempt!==String(nativeRoundAttempt(s,e.roundNumber,at))||
    [d.sourceIndex,d.companionIndex,d.sourceSequence,d.companionSequence].some(v=>!(/^(0|[1-9][0-9]*)$/).test(v??'')||!Number.isSafeInteger(Number(v)))||
    d.sourceIndex===d.companionIndex||!doHasProcessedEvent(r.processedEvents,enumaPenProof(e))||
    !isHistoricalMoriartySource(s,e.sourceCardId,MORIARTY_S3,e.playerId,e.roundNumber,at))return false;
  if(e.roundNumber===s.round.roundNumber&&d.attempt===String(nativeRoundAttempt(s))){
    const a=r.attackPlayFacts?.[Number(d.sourceIndex)],b=r.attackPlayFacts?.[Number(d.companionIndex)];
    if(a?.instanceId!==e.sourceCardId||a.definitionId!==MORIARTY_S3||a.playerId!==e.playerId||a.round!==e.roundNumber||!isFaceUpActualAttackPlayFact(a)||
      b?.instanceId!==e.cardInstanceId||b.playerId!==e.playerId||b.round!==e.roundNumber)return false;
  }
  return true;
}
export function currentMoriartyEnumaPair(s:GameState,sourceId:string,actor:string,companionId:string):boolean{
 return !!s.abilityRuntime&&doEventsOfType(s.abilityRuntime.events,ENUMA_PAIR).some(e=>e.type===ENUMA_PAIR&&e.sourceCardId===sourceId&&
   e.playerId===actor&&e.cardInstanceId===companionId&&e.roundNumber===s.round.roundNumber&&e.details?.attempt===String(nativeRoundAttempt(s))&&
   e.details.sourceSequence===String(s.abilityRuntime!.cardState[sourceId]?.playedAtSequence)&&
   e.details.companionSequence===String(s.abilityRuntime!.cardState[companionId]?.playedAtSequence)&&provenMoriartyEnumaPair(s,e));
}
export function recordMoriartyEnumaGrant(s:GameState,o:OngoingEffect):boolean{
 const r=s.abilityRuntime!,copy=liveMoriartyNativeCopy(s,o.sourceCardId,o.controllerId,ENUMA_PEN_CARD,ENUMA_PEN);
 if(!copy||!currentMoriartyNativeDeclaration(s,o.sourceCardId,o.controllerId,ENUMA_PEN,copy.receiptId)||o.ruleModifiers.length!==1)return false;
 const e:SafeEvent={type:ENUMA_GRANT,roundNumber:copy.round,sourceCardId:o.sourceCardId,playerId:o.controllerId,abilityId:ENUMA_PEN,
   triggerEventId:copy.receiptId,visibility:o.controllerId,details:{attempt:String(copy.attempt),grantId:o.id,modifier:JSON.stringify(o.ruleModifiers[0])}};
 if(doHasProcessedEvent(r.processedEvents,enumaPenProof(e)))return false;
 r.events.push(e);appendProcessedKey(r.processedEvents,enumaPenProof(e));return true;
}
function validMoriartyEnumaHistory(s:GameState,declarations:SafeEvent[]):boolean{
 const r=s.abilityRuntime!,pairs=doEventsOfType(r.events,ENUMA_PAIR).filter(e=>e.type===ENUMA_PAIR),grants=doEventsOfType(r.events,ENUMA_GRANT).filter(e=>e.type===ENUMA_GRANT);
 const all=[...pairs,...grants],keys=processedKeysWithPrefix(r.processedEvents,ENUMA_PROOF);
 if(all.length!==keys.length||new Set(all.map(enumaPenProof)).size!==all.length||all.some(e=>!keys.includes(enumaPenProof(e)))||
   pairs.some(e=>!provenMoriartyEnumaPair(s,e))||new Set(pairs.map(e=>JSON.stringify([e.roundNumber,e.details?.attempt,e.sourceCardId]))).size!==pairs.length||
   new Set(grants.map(e=>e.triggerEventId)).size!==grants.length||new Set(grants.map(e=>e.details?.grantId)).size!==grants.length)return false;
 for(const e of grants){
   const d=e.details,at=r.events.indexOf(e);
   if(!d||!e.sourceCardId||!e.playerId||e.visibility!==e.playerId||e.abilityId!==ENUMA_PEN||!e.triggerEventId||!e.roundNumber||
     !hasExactKeys(d,['attempt','grantId','modifier'])||!hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','sourceCardId','playerId','abilityId','triggerEventId','visibility','details'])||
     d.attempt!==String(nativeRoundAttempt(s,e.roundNumber,at))||
     !historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,ENUMA_PEN,e.roundNumber,e.triggerEventId,at))return false;
   try{
     const m=JSON.parse(d.modifier??'null');
     if(!m||m.controllerId!==e.playerId||typeof m.sourceCardId!=='string'||!m.definition||
       (m.definition.rule==='attack.currentPower'?
         m.definition.operation!=='multiply'||m.definition.value!==2||!pairs.some(p=>p.sourceCardId===e.sourceCardId&&p.cardInstanceId===m.sourceCardId&&
           p.playerId===e.playerId&&p.roundNumber===e.roundNumber&&p.details?.attempt===d.attempt&&p.details?.sourceSequence===String(m.definition.scope?.enumaPlaySequence)&&
           p.details?.companionSequence===String(m.definition.scope?.companionPlaySequence)&&r.events.indexOf(p)<at):
         m.definition.rule!=='enkidu_enuma_lock_battlefield'||m.sourceCardId!==e.sourceCardId||!s.map.locations.some(l=>l.id===m.definition.scope?.locationId)))return false;
   }catch{return false;}
 }
 const live=new Set<string>();
 for(const o of r.ongoingEffects.filter(o=>o.abilityId===ENUMA_PEN&&s.cards.some(c=>c.instanceId===o.sourceCardId&&c.definitionId===MORIARTY_S3))){
   const copy=liveMoriartyNativeCopy(s,o.sourceCardId,o.controllerId,ENUMA_PEN_CARD,ENUMA_PEN),e=copy&&grants.find(e=>e.triggerEventId===copy.receiptId&&e.details?.grantId===o.id);
   if(!e||live.has(o.id)||o.starts!=='immediate'||o.duration!=='this_round'||o.startRound!==s.round.roundNumber||
     o.expiresAtRound!==o.startRound+1||o.cleanup!=='expire_after_duration'||o.sourceMustRemainActive!==true||o.publicZones.length||
     o.ruleModifiers.length!==1||JSON.stringify(o.ruleModifiers[0])!==e.details?.modifier)return false;
   live.add(o.id);
 }
 return declarations.filter(e=>e.abilityId===ENUMA_PEN).every(d=>grants.filter(e=>e.triggerEventId===d.triggerEventId&&e.sourceCardId===d.sourceCardId).length===1);
}
function validMoriartyNativeDeclarations(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const declarations=doEventsOfType(r.events,MORIARTY_NATIVE_DECLARED).filter(e=>e.type===MORIARTY_NATIVE_DECLARED);
  const keys=declarations.map(nativeDeclarationProof),registered=processedKeysWithPrefix(r.processedEvents,PEN_NATIVE_PROOF);
  if(!validMoriartyCarmillaHistory(s,declarations)||!validMoriartyCrownHistory(s,declarations)||!validMoriartyArmamentHistory(s,declarations)||!validMoriartyEnumaHistory(s,declarations))return false;
  if(keys.length!==registered.length||new Set(keys).size!==keys.length||keys.some(k=>!doHasProcessedEvent(r.processedEvents,k)))return false;
  const seen=new Set<string>();
  for(const e of declarations){
    const at=r.events.indexOf(e),def=e.abilityId&&PEN_NATIVE_CLAUSES[e.abilityId];
    if(!def||!e.sourceCardId||!e.playerId||!e.triggerEventId||!e.roundNumber||at<0||
      !hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId','details'])||
      !e.details||!hasExactKeys(e.details,['donor','attempt','attackFactCount'])||e.details.donor!==def||
      !/^(0|[1-9][0-9]*)$/.test(e.details.attackFactCount??'')||!Number.isSafeInteger(Number(e.details.attackFactCount))||
      e.details.attempt!==String(nativeRoundAttempt(s,e.roundNumber,at))||
      !isHistoricalMoriartySource(s,e.sourceCardId,MORIARTY_S3,e.playerId,e.roundNumber,at))return false;
    const row=doEventsOfType(r.events,MORIARTY_PEN_COMMITTED).find(x=>x.type===MORIARTY_PEN_COMMITTED&&x.triggerEventId===e.triggerEventId&&
      x.sourceCardId===e.sourceCardId&&x.playerId===e.playerId&&x.roundNumber===e.roundNumber&&
      x.details?.originalDefinitionId===def&&x.details.attempt===e.details!.attempt);
    if(!row||r.events.indexOf(row)>=at)return false;
    const key=JSON.stringify([e.triggerEventId,e.abilityId]);if(seen.has(key))return false;seen.add(key);
    if(e.roundNumber===s.round.roundNumber&&e.details.attempt===String(nativeRoundAttempt(s))&&
      (Number(e.details.attackFactCount)>(r.attackPlayFacts?.length??0)||r.usedAbilities[copiedPhaseUseKey(e.sourceCardId,e.playerId,e.abilityId!)]!==e.roundNumber||
       r.abilityUsage[`phase_action:${e.roundNumber}:${e.sourceCardId}:${e.abilityId}`]!==1))return false;
  }
  for(const o of r.ongoingEffects){
    if(o.abilityId!=='sc-sasaki-2.same-battlefield-silence'||!s.cards.some(c=>c.instanceId===o.sourceCardId&&c.definitionId===MORIARTY_S3))continue;
    const declaration=declarations.find(e=>e.sourceCardId===o.sourceCardId&&e.playerId===o.controllerId&&e.abilityId===o.abilityId&&e.roundNumber===o.startRound);
    if(!declaration||o.id!==copiedPhaseUseKey(o.sourceCardId,o.controllerId,o.abilityId)||o.starts!=='immediate'||
      o.duration!=='this_round'||o.expiresAtRound!==o.startRound+1||o.startRound!==s.round.roundNumber||o.cleanup!==''||
      declaration.details?.attempt!==String(nativeRoundAttempt(s))||o.ruleModifiers.length||o.publicZones.length)return false;
  }
  const rho='sc-emiya-3.rho-aias',rhoGrants=new Set<string>();
  for(const o of r.ongoingEffects){
    if(o.abilityId!==rho||!s.cards.some(c=>c.instanceId===o.sourceCardId&&c.definitionId===MORIARTY_S3))continue;
    const copy=liveMoriartyNativeCopy(s,o.sourceCardId,o.controllerId,PEN_NATIVE_CLAUSES[rho]!,rho);
    const d=copy&&declarations.find(e=>e.sourceCardId===o.sourceCardId&&e.playerId===o.controllerId&&e.abilityId===rho&&
      e.roundNumber===o.startRound&&e.triggerEventId===copy.receiptId&&e.details?.attempt===String(nativeRoundAttempt(s)));
    const authored=r.pack.cards[PEN_NATIVE_CLAUSES[rho]!]?.abilities.find(a=>a.id===rho);
    if(!d||!authored||rhoGrants.has(o.id)||o.id!==copiedPhaseUseKey(o.sourceCardId,o.controllerId,rho)||o.starts!=='immediate'||o.duration!=='this_round'||
      o.expiresAtRound!==o.startRound+1||o.startRound!==s.round.roundNumber||o.cleanup!==''||o.sourceMustRemainActive===false||
      o.installedPhase!=='battle'||o.publicZones.length||o.ruleModifiers.length!==1||o.ruleModifiers[0]!.sourceCardId!==o.sourceCardId||
      o.ruleModifiers[0]!.controllerId!==o.controllerId||JSON.stringify(o.ruleModifiers[0]!.definition)!==JSON.stringify(authored.ruleModifiers[0]))return false;
    rhoGrants.add(o.id);
  }
  const protection='sc-altera-1.attack-protection',protectionGrants=new Set<string>();
  for(const o of r.ongoingEffects){
    if(o.abilityId!==protection||!s.cards.some(c=>c.instanceId===o.sourceCardId&&c.definitionId===MORIARTY_S3))continue;
    const copy=liveMoriartyNativeCopy(s,o.sourceCardId,o.controllerId,PEN_NATIVE_CLAUSES[protection]!,protection);
    const d=copy&&declarations.find(e=>e.sourceCardId===o.sourceCardId&&e.playerId===o.controllerId&&e.abilityId===protection&&
      e.roundNumber===o.startRound&&e.triggerEventId===copy.receiptId&&e.details?.attempt===String(nativeRoundAttempt(s)));
    const authored=r.pack.cards[PEN_NATIVE_CLAUSES[protection]!]?.abilities.find(a=>a.id===protection);
    if(!d||!authored||protectionGrants.has(o.id)||o.id!==copiedPhaseUseKey(o.sourceCardId,o.controllerId,protection)||
      o.starts!=='immediate'||o.duration!=='this_round'||o.expiresAtRound!==o.startRound+1||o.startRound!==s.round.roundNumber||
      o.cleanup!==''||o.sourceMustRemainActive===false||o.publicZones.length||
      o.ruleModifiers.length!==authored.ruleModifiers.length||o.ruleModifiers.some((m,i)=>m.sourceCardId!==o.sourceCardId||m.controllerId!==o.controllerId||
      JSON.stringify(m.definition)!==JSON.stringify(authored.ruleModifiers[i])))return false;
    protectionGrants.add(o.id);
  }
  const arashAbility='sc-arash-2.clairvoyance-power';
  const arashRows=doEventsOfType(r.events,'arash_clairvoyance_discarded').filter(e=>e.type==='arash_clairvoyance_discarded'&&e.details?.copyReceiptId!==undefined);
  const arashKeys=processedKeysWithPrefix(r.processedEvents,ARASH_COPY_DISCARD_PROOF);
  if(arashRows.length!==arashKeys.length||new Set(arashRows.map(e=>e.details?.copyReceiptId)).size!==arashRows.length)return false;
  for(const e of arashRows){
    const at=r.events.indexOf(e),d=e.details;
    if(!d?.copyReceiptId||!e.sourceCardId||!e.playerId||!e.cardInstanceId||!e.roundNumber||e.abilityId!==arashAbility||
      !d.selectedCardId||!hasExactKeys(d,['selectedCardId','matched','copyReceiptId','attempt','topRank','selectedRank','fromZone','toZone','grantId'])||
      d.fromZone!=='deck'||d.toZone!=='discard'||
      !doHasProcessedEvent(r.processedEvents,copiedArashDiscardProof(e)))return false;
    const declaration=historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,arashAbility,e.roundNumber,d.copyReceiptId,at);
    if(!declaration||d.attempt!==declaration.details?.attempt)return false;
    const selected=s.cards.find(c=>c.instanceId===d.selectedCardId),top=s.cards.find(c=>c.instanceId===e.cardInstanceId);
    if(!selected||!top||top.ownerPlayerId!==e.playerId||
      !r.events.slice(at+1).some(x=>x.type==='effect_resolved'&&x.playerId===e.playerId&&x.sourceCardId===e.sourceCardId&&x.abilityId===e.abilityId))return false;
    // The native deck-to-discard operation deliberately has no visual transition receipt.
    // The authenticated actual discard producer checked the real mover result and physical destination.

    if([d.topRank,d.selectedRank].some(v=>v!=='undefined'&&(!v||!Number.isFinite(Number(v))||String(Number(v))!==v))||
       d.matched!==String(d.topRank!=='undefined'&&d.selectedRank!=='undefined'&&d.topRank===d.selectedRank)||
       (d.matched==='true'?!/^arash-clairvoyance-power-[1-9][0-9]*$/.test(d.grantId??''):d.grantId!==''))return false;
    // The actual declaration selected an active effective basic; it may have joined
    // or been retained rather than formally played. Never invent a formal-play requirement here.
  }
  const arashGrants=arashRows.filter(e=>e.details?.matched==='true');
  if(new Set(arashGrants.map(e=>e.details?.grantId)).size!==arashGrants.length)return false;
  const grantIds=new Set<string>();
  for(const o of r.ongoingEffects){
    if(o.abilityId!==arashAbility||!s.cards.some(c=>c.instanceId===o.sourceCardId&&c.definitionId===MORIARTY_S3))continue;
    if(grantIds.has(o.id))return false;grantIds.add(o.id);
    // A real older-attempt instantaneous grant can retain its own ID until round expiry,
    // exactly as native Clairvoyance does. It cannot authorize a second/recreated grant.
    const row=arashGrants.find(e=>e.details?.grantId===o.id&&e.sourceCardId===o.sourceCardId&&e.playerId===o.controllerId&&e.roundNumber===o.startRound);
    const m=o.ruleModifiers[0]?.definition;
    if(!row||o.startRound!==s.round.roundNumber||o.duration!=='this_round'||o.expiresAtRound!==o.startRound+1||
      o.sourceMustRemainActive!==false||o.cleanup!=='expire_after_duration'||o.ruleModifiers.length!==1||
      m?.rule!=='battle.totalPower'||m.operation!=='add'||m.value!==3||JSON.stringify(m.scope)!==JSON.stringify({subject:'controller'}))return false;
  }
  const offers=doEventsOfType(r.events,PEN_PROPHECY_OFFERED).filter(e=>e.type===PEN_PROPHECY_OFFERED);
  const offerKeys=offers.map(prophecyOfferProof),registeredOffers=processedKeysWithPrefix(r.processedEvents,PEN_PROPHECY_OFFER_PROOF);
  if(offerKeys.length!==registeredOffers.length||new Set(offerKeys).size!==offerKeys.length||
    new Set(offers.map(e=>JSON.stringify([e.details?.copyReceiptId,e.triggerEventId]))).size!==offers.length||
    new Set(offers.map(e=>JSON.stringify([e.details?.copyReceiptId,e.details?.attackFactIndex]))).size!==offers.length)return false;
  for(const e of offers){
    const at=r.events.indexOf(e);
    if(!e.sourceCardId||!e.playerId||!e.abilityId||!e.details?.copyReceiptId||!e.triggerEventId||!e.cardInstanceId||
      !e.roundNumber||e.abilityId!=='sc-arjuna-2.prophecy-shot'||!e.details.targetId||e.details.targetId===e.playerId||
      !hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId','cardInstanceId','details'])||
      !hasExactKeys(e.details,['copyReceiptId','targetId','attempt','attackFactIndex','printedPower'])||
      !e.details.printedPower||!Number.isFinite(Number(e.details.printedPower))||String(Number(e.details.printedPower))!==e.details.printedPower||
      !/^(0|[1-9][0-9]*)$/.test(e.details.attackFactIndex??'')||!Number.isSafeInteger(Number(e.details.attackFactIndex))||
      e.details.attempt!==String(nativeRoundAttempt(s,e.roundNumber,at))||!doHasProcessedEvent(r.processedEvents,prophecyOfferProof(e)))return false;
    const declaration=historicalMoriartyNativeDeclaration(s,e.sourceCardId,e.playerId,e.abilityId,e.roundNumber,e.details.copyReceiptId,at);
    if(!declaration||Number(e.details.attackFactIndex)<Number(declaration.details?.attackFactCount))return false;
    if(e.roundNumber===s.round.roundNumber&&e.details.attempt===String(nativeRoundAttempt(s))&&
      (!exactProphecyOfferFact(s,e)||!doHasProcessedEvent(r.processedEvents,e.triggerEventId)))return false;
  }
  const resolutions=doEventsOfType(r.events,'arjuna_prophecy_defeat').filter(e=>e.type==='arjuna_prophecy_defeat'&&e.details?.copyReceiptId!==undefined);
  const resolvedKeys=resolutions.map(prophecyResolutionProof),registeredResolutions=processedKeysWithPrefix(r.processedEvents,PEN_PROPHECY_PROOF);
  if(resolvedKeys.length!==registeredResolutions.length||new Set(resolutions.map(e=>e.details!.copyReceiptId)).size!==resolutions.length||
    resolutions.some(e=>!provenMoriartyProphecyResolution(s,e)))return false;
  return true;
}

/**
 * Authoritative restore verification for all 5 Moriarty modeState ledgers:
 * 1. moriartyRevealedServants
 * 2. moriartyDeferredAmplifies
 * 3. moriartyAmplifies
 * 4. moriartyPenCopies
 * 5. moriartyPenLockedSkills
 */
export function validMoriartyModeStateForRestore(state: GameState,canQuote:MoriartyPenPrintedPowerGate): boolean {
  const r = state.abilityRuntime;
  if (!r) return true;
  const mode = modeBag(state);
  const playerIds = new Set(state.players.map(p => p.id));
  const cardsById = new Map(state.cards.map(c => [c.instanceId, c]));

  // 1. moriartyRevealedServants
  if (mode.moriartyRevealedServants !== undefined) {
    if (!Array.isArray(mode.moriartyRevealedServants)) return false;
    const seen = new Set<string>();
    for (const entry of mode.moriartyRevealedServants) {
      if (typeof entry !== 'string' || entry.length === 0 || seen.has(entry)) return false;
      seen.add(entry);
      const colonIdx = entry.indexOf(':');
      if (colonIdx === -1) {
        if (!playerIds.has(entry)) return false;
      } else {
        const pid = entry.slice(0, colonIdx);
        const sid = entry.slice(colonIdx + 1);
        if (!playerIds.has(pid) || !sid || (!r.pack.characters?.[sid] && !state.players.some(p => p.id === pid && p.servantCardId === sid))) return false;
      }
    }
  }

  // 2. The exact outstanding claim is authoritative, not a freely repeatable queue row.
  if(!validAmplifyHistoryForRestore(state))return false;

  // 3. moriartyAmplifies
  if (mode.moriartyAmplifies !== undefined) {
    if (!isPlainRecord(mode.moriartyAmplifies)) return false;
    const usedAmpCards = new Set<string>();
    for (const [skillId, att] of Object.entries(mode.moriartyAmplifies)) {
      if (!isPlainRecord(att) || !hasExactKeys(att, ['claimId','amplifyCardId', 'moriartyPlayerId', 'targetSkillId', 'targetOwnerId'])) return false;
      const { amplifyCardId, moriartyPlayerId, targetSkillId, targetOwnerId } = att;
      if (
        typeof amplifyCardId !== 'string' ||
        typeof moriartyPlayerId !== 'string' ||
        typeof targetSkillId !== 'string' ||
        typeof targetOwnerId !== 'string'
      ) return false;
      if (targetSkillId !== skillId) return false;
      if (!playerIds.has(moriartyPlayerId) || !playerIds.has(targetOwnerId)) return false;
      if (usedAmpCards.has(amplifyCardId)) return false;
      usedAmpCards.add(amplifyCardId);
      const targetSkill = cardsById.get(skillId);
      // The attachment history above independently rejects permanent removal and permits only an authenticated temporary return.
      if (!targetSkill || targetSkill.ownerPlayerId !== targetOwnerId) return false;
      if (!isRedSkillCard(r.pack.cards[targetSkill.definitionId])) return false;
      const ampCard = cardsById.get(amplifyCardId);
      if (!ampCard || ampCard.zone !== 'attached' || ampCard.ownerPlayerId !== moriartyPlayerId) return false;
      if (r.pack.cards[ampCard.definitionId]?.cardType !== 'basic_attack') return false;
      const hasHistoricalS1 = state.cards.some(c =>
        c.definitionId === MORIARTY_S1 && isHistoricalMoriartySource(state, c.instanceId, MORIARTY_S1, moriartyPlayerId),
      );
      if (!hasHistoricalS1) return false;
    }
  }

  // 4 & 5. Both must agree with independently committed Pen history,
  // including historical attempts whose attachment/lock obligations remain.
  const history=validMoriartyPenHistory(state);if(!history||!validMoriartyNativeDeclarations(state)||!validMoriartyArjunaDirectHistory(state))return false;
  const rawCopies=mode.moriartyPenCopies??{},rawLocks=mode.moriartyPenLockedSkills??{};
  if(!isPlainRecord(rawCopies)||!isPlainRecord(rawLocks)||
    Object.keys(rawCopies).length!==Object.keys(history.copies).length||
    Object.keys(rawLocks).length!==Object.keys(history.locks).length)return false;
  for(const [id,copy] of Object.entries(history.copies)){
    const raw=rawCopies[id];
    if(!isPlainRecord(raw)||!hasExactKeys(raw,Object.keys(copy))||
      Object.entries(copy).some(([k,v])=>raw[k]!==v))return false;
    if(copy.attempt===nativeRoundAttempt(state)&&isActiveCardSource(state,id)&&!canQuote(state,id,copy.originalDefinitionId,copy.amplifyCardId))return false;
  }
  if(Object.entries(history.locks).some(([id,round])=>rawLocks[id]!==round))return false;

  return true;
}

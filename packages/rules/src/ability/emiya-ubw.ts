import { isActiveCardSource } from '../core/card-source-state';
import { doHasProcessedEvent } from '../do-incremental-capture';
import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';
import type { AbilityEvent, AuthoringAbility, SafeEvent } from './types';
import { exactKeys, hasDefaultResponse } from './native-master-contracts';
import { committedFaceUpAttackPlayIndex, exactBookReplacementEvents, hasFaceUpAttackPlayEventFact } from './attack-entry-facts';
import { isHistoricalAmakusaCopiedSource } from './amakusa-linked-copy';
import { readMeltCopyOrigin } from './meltryllis-copy-origin';
import { SAKURA_MASTER, SAKURA_CORROSION, SAKURA_CORROSION_ABILITY, sakuraCorrosionUseKey } from './sakura-master';

export const EMIYA = 'servant.emiya';
export const EMIYA_UBW = `${EMIYA}.skill.sc-emiya-1`;
export const EMIYA_CALADBOLG = `${EMIYA}.skill.sc-emiya-2`;
export const EMIYA_RHO_AIAS = `${EMIYA}.skill.sc-emiya-3`;

export const EMIYA_UBW_BUILD_ABILITY = 'sc-emiya-1.ubw-build-hand';
export const EMIYA_UBW_RESIDUAL_ABILITY = 'sc-emiya-1.ubw-residual';
export const EMIYA_CALADBOLG_TERRAIN_ABILITY = 'sc-emiya-2.triple-terrain';
export const EMIYA_CALADBOLG_WIN_ABILITY = 'sc-emiya-2.caladbolg-win-vp';
export const EMIYA_RHO_AIAS_ABILITY = 'sc-emiya-3.rho-aias';

export const EMIYA_UBW_BUILD_EFFECT = 'emiya_ubw_build_hand';
export const EMIYA_UBW_HAND_TARGET = 'ubw_hand_cards';
export const EMIYA_RHO_AIAS_MODIFIER_ID = 'set_engaged_opponent_agility_attack_power_zero';

/** Strict native route for Emiya S3 Rho Aias ("将同一战场所有对手的【迅捷】属性威力变为0"). */
export function isExactEmiyaRhoAiasRoute(cardId: string, abilityId: unknown): boolean {
  return cardId === EMIYA_RHO_AIAS && abilityId === EMIYA_RHO_AIAS_ABILITY;
}

/** Native source gate for Emiya S1 Unlimited Blade Works on-play hand construction. */
export function isNativeEmiyaUbwSource(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  if (abilityId !== EMIYA_UBW_BUILD_ABILITY) return false;
  const source = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    source &&
    source.definitionId === EMIYA_UBW &&
    source.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(source.zone) &&
    isActiveCardSource(state, sourceCardId),
  );
}

/** Returns the active face-up Unlimited Blade Works residual card controlled by playerId, if any. */
export function emiyaUbwActiveSource(
  state: GameState,
  playerId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): CardInstance | undefined {
  if (state.abilityRuntime?.preventEffects) return undefined;
  return state.cards.find(c =>
    c.definitionId === EMIYA_UBW &&
    c.controllerPlayerId === playerId &&
    ['attack_area', 'field'].includes(c.zone) &&
    isActiveCardSource(state, c.instanceId) &&
    !isTextSuppressed?.(state, c.instanceId),
  );
}

export function hasActiveEmiyaUbw(
  state: GameState,
  playerId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  return Boolean(emiyaUbwActiveSource(state, playerId, isTextSuppressed));
}

export function isEmiyaUbwBuildPending(state: GameState, playerId: string): boolean {
  const pending = state.abilityRuntime?.pendingDecision;
  return Boolean(
    pending &&
    pending.controllerId === playerId &&
    pending.context.abilityId === EMIYA_UBW_BUILD_ABILITY &&
    pending.target.id === EMIYA_UBW_HAND_TARGET,
  );
}

/**
 * Candidate pool for Unlimited Blade Works on-play hand construction (owner ruling 2026-12-29):
 * Controller's own basic_attack cards in hand, deck, discard, or currently in attack_area
 * (excluding UBW itself and skill cards). Unselected cards remain in their original zones.
 */
export function emiyaUbwBuildCandidates(
  state: GameState,
  controllerId: string,
  sourceCardId: string,
): string[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  return state.cards
    .filter(c => {
      if (c.instanceId === sourceCardId) return false;
      if (c.ownerPlayerId !== controllerId) return false;
      const def = pack.cards[c.definitionId];
      if (def?.cardType !== 'basic_attack') return false;
      if (c.zone === 'hand' || c.zone === 'deck' || c.zone === 'discard') return true;
      if (c.zone === 'attack_area' && c.controllerPlayerId === controllerId && !state.abilityRuntime?.cardState[c.instanceId]?.temporaryAttack) return true;
      return false;
    })
    .map(c => c.instanceId)
    .sort();
}

/** Descriptive semantic predicates used by AI; they do not authorize an operation. */
function commonUbwProfile(a:AuthoringAbility):boolean {
  return !a.conditions.length&&!a.cost.length&&!a.ruleModifiers.length&&!a.creates.length&&
    !a.bindings?.length&&!Object.keys(a.limit).length&&!Object.keys(a.visibility).length&&hasDefaultResponse(a)&&
    a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
export function isEmiyaUbwBuildProfile(cardId:string,a:AuthoringAbility):boolean {
  const target=a.targets[0],effect=a.effects[0],scope=target?.scope as Record<string,unknown>|undefined;
  const count=target?.count as Record<string,unknown>|undefined;
  return cardId===EMIYA_UBW&&a.id===EMIYA_UBW_BUILD_ABILITY&&a.kind==='forced_trigger'&&commonUbwProfile(a)&&
    exactKeys(a.activation,['trigger','opens','requiresSourceState'])&&a.activation.trigger==='on_card_played'&&
    a.activation.opens==='immediate'&&a.activation.requiresSourceState==='active'&&!Object.keys(a.lifecycle).length&&
    a.targets.length===1&&!!target&&exactKeys(target,['id','type','scope','count','constraints'])&&
    target.id===EMIYA_UBW_HAND_TARGET&&target.type==='card_instance'&&exactKeys(scope,['zone','owner','controller'])&&
    scope?.zone==='hand'&&scope.owner==='controller'&&scope.controller==='any'&&exactKeys(count,['min','max'])&&
    count?.min===0&&count.max===12&&Array.isArray(target.constraints)&&!target.constraints.length&&
    a.effects.length===1&&exactKeys(effect,['type','target'])&&effect!.type===EMIYA_UBW_BUILD_EFFECT&&effect!.target===EMIYA_UBW_HAND_TARGET;
}
export function isEmiyaUbwResidualProfile(cardId:string,a:AuthoringAbility):boolean {
  return cardId===EMIYA_UBW&&a.id===EMIYA_UBW_RESIDUAL_ABILITY&&a.kind==='residual'&&commonUbwProfile(a)&&
    !a.targets.length&&!a.effects.length&&exactKeys(a.activation,['trigger'])&&a.activation.trigger==='while_active'&&
    exactKeys(a.lifecycle,['starts','duration','cleanup'])&&a.lifecycle.starts==='immediate'&&
    a.lifecycle.duration==='while_card_active'&&a.lifecycle.cleanup==='when_card_leaves_active_area';
}

const BUILD_RECEIPT='emiya_ubw_hand_built';
const BUILD_KEY='emiya-ubw-built:';
const buildKey=(id:string,seq:number)=>`${BUILD_KEY}${id}:${seq}`;
function exactInteger(value:string|undefined,min:number,max:number):number|undefined {
  const n=Number(value);return Number.isSafeInteger(n)&&n>=min&&n<=max&&String(n)===value?n:undefined;
}

function exactPlayTrigger(s:GameState,trigger:string|undefined,seq:number):boolean {
  const match=/^play-([1-9][0-9]*)$/.exec(trigger??'');
  return !!match&&exactInteger(match[1],seq+1,s.abilityRuntime!.sequence)!==undefined&&doHasProcessedEvent(s.abilityRuntime!.processedEvents,trigger!);
}
/** A native source can be inherited by Sakura; the old owner remains the historical actor of old plays. */
function bookBirthActor(s:GameState,source:CardInstance,round:number,beforeIndex:number):string|undefined {
  const r=s.abilityRuntime!;
  const ids=[EMIYA_UBW,EMIYA_CALADBOLG,EMIYA_RHO_AIAS];
  const matches=s.players.flatMap(p=>exactBookReplacementEvents(s,p.id).filter(e=>{
    if(e.sourceCardId!==source.generatedBy||e.details?.servantDefinitionId!==EMIYA||e.roundNumber!>=round||r.events.indexOf(e)>=beforeIndex)return false;
    try{
      const slots:unknown=JSON.parse(e.details?.skillInstances??'null');
      if(!Array.isArray(slots)||slots.length!==ids.length)return false;
      const physicalIds=slots.map((pair,i)=>{
        if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||pair[1]!==ids[i])return undefined;
        const c=s.cards.find(c=>c.instanceId===pair[0]);
        return c&&c.definitionId===pair[1]&&c.generatedBy===e.sourceCardId&&/^servant-replace-skill-[1-9][0-9]*$/.test(c.instanceId)?c.instanceId:undefined;
      });
      return physicalIds.every(Boolean)&&new Set(physicalIds).size===ids.length&&physicalIds[0]===source.instanceId;
    }catch{return false;}
  }).map(()=>p.id));
  return matches.length===1?matches[0]:undefined;
}
function nativeActor(s:GameState,source:CardInstance,actor:string,round:number,beforeIndex:number):boolean {
  const r=s.abilityRuntime!;
  const birthId=source.generatedBy?bookBirthActor(s,source,round,beforeIndex):s.players.find(p=>source.instanceId===p.id+'-'+EMIYA_UBW)?.id;
  const birth=s.players.find(p=>p.id===birthId);
  if(!birth||source.definitionId!==EMIYA_UBW)return false;
  if(birth.id===actor)return true;
  // Native red skill ownership transfer is the existing one-use corrosion contract.
  // This does not introduce any new authority to inherit a skill.
  const host=s.cards.find(c=>c.instanceId==='master-ascension:'+actor+':'+SAKURA_CORROSION&&c.ownerPlayerId===actor&&
    c.definitionId===SAKURA_CORROSION&&!!c.generatedBy&&s.cards.some(generator=>generator.instanceId===c.generatedBy&&
      generator.ownerPlayerId===actor&&generator.definitionId==='servant.shakespeare.skill.sc-shakespeare-2'));
  const transferRound=host?r.abilityUsage[sakuraCorrosionUseKey(host.instanceId)]:undefined;
  return source.ownerPlayerId===actor&&birth.status==='eliminated'&&s.players.some(p=>p.id===actor&&p.masterCardId===SAKURA_MASTER)&&
    !!host&&Number.isSafeInteger(transferRound)&&transferRound!<round&&r.events.some(e=>e.type==='sakura_corrosion_committed'&&
      e.playerId===actor&&e.sourceCardId===host.instanceId&&e.abilityId===SAKURA_CORROSION_ABILITY&&typeof e.movedCount==='number'&&e.movedCount>0);
}
function physicalSourceAuthority(s:GameState,source:CardInstance,actor:string,round:number,beforeIndex:number,historical=false):boolean {
  return nativeActor(s,source,actor,round,beforeIndex)||!!source.generatedBy&&(
    readMeltCopyOrigin(s,source.instanceId,actor,round,historical)?.definitionId===EMIYA_UBW||
    isHistoricalAmakusaCopiedSource(s,actor,source.instanceId,EMIYA_UBW,round,beforeIndex));
}
function playedPhysicalSource(s:GameState,sourceId:string,actor:string,before:number):boolean {
  const events=s.abilityRuntime!.events;
  for(let i=before-1;i>=0;i--){
    const e=events[i]!;
    if(e.type===BUILD_RECEIPT&&e.sourceCardId===sourceId)break;
    if(e.type==='visual_card_transition_committed'&&e.cardInstanceId===sourceId&&e.toZone==='attack_area'){
      return e.playerId===actor&&['skill','hand','discard'].includes(e.fromZone??'')&&e.details?.transitionKind==='transfer';
    }
  }
  return false;
}

/** Receipt is written only after the actual face-up formal play has constructed its hand. */
export function recordEmiyaUbwBuild(s:GameState,source:CardInstance,actor:string,count:number,event:AbilityEvent|undefined):SafeEvent|undefined {
  const r=s.abilityRuntime,cs=r?.cardState[source.instanceId],seq=cs?.playedAtSequence,round=s.round.roundNumber;
  if(!r||!cs||!Number.isSafeInteger(seq)||seq!<=0||cs.playedRound!==round||source.ownerPlayerId!==actor||
      source.controllerPlayerId!==actor||!event||!exactPlayTrigger(s,event.id,seq!)||
      !hasFaceUpAttackPlayEventFact(event,source.instanceId,actor,'servant_skill')||
      committedFaceUpAttackPlayIndex(s,source,actor)===undefined||r.abilityUsage[buildKey(source.instanceId,seq!)]!==undefined||
      !playedPhysicalSource(s,source.instanceId,actor,r.events.length)||
      !physicalSourceAuthority(s,source,actor,round,r.events.length))return;
  r.abilityUsage[buildKey(source.instanceId,seq!)]=1;
  const receipt:SafeEvent={type:BUILD_RECEIPT,playerId:actor,visibility:actor,sourceCardId:source.instanceId,
    cardInstanceId:source.instanceId,abilityId:EMIYA_UBW_BUILD_ABILITY,roundNumber:round,triggerEventId:event.id,
    details:{count:String(count),playSequence:String(seq),definitionId:EMIYA_UBW}};
  r.events.push(receipt);return receipt;
}

function receiptIdentity(s:GameState,e:SafeEvent):{key:string;seq:number;round:number;actor:string;sourceId:string;trigger:string}|undefined {
  const r=s.abilityRuntime;if(!r||e.type!==BUILD_RECEIPT||!e.sourceCardId||e.cardInstanceId!==e.sourceCardId||
      !e.playerId||e.visibility!==e.playerId||!s.players.some(p=>p.id===e.playerId)||e.abilityId!==EMIYA_UBW_BUILD_ABILITY||
      !exactKeys(e.details,['count','playSequence','definitionId'])||e.details?.definitionId!==EMIYA_UBW||
      exactInteger(e.details?.count,0,12)===undefined) return;
  const seq=exactInteger(e.details?.playSequence,1,r.sequence),round=e.roundNumber;
  if(seq===undefined||!Number.isSafeInteger(round)||round!<1||round!>s.round.roundNumber||
      !exactPlayTrigger(s,e.triggerEventId,seq)||!playedPhysicalSource(s,e.sourceCardId,e.playerId,r.events.indexOf(e)))return;
  const physical=s.cards.find(c=>c.instanceId===e.sourceCardId);
  if(physical){
    if(physical.definitionId!==EMIYA_UBW||!physicalSourceAuthority(s,physical,e.playerId,round!,r.events.indexOf(e),true))return;
    const cs=r.cardState[physical.instanceId];
    if(cs?.playedAtSequence===seq&&(cs.playedRound!==round||
        round===s.round.roundNumber&&isActiveCardSource(s,physical.instanceId)&&
        committedFaceUpAttackPlayIndex(s,physical,e.playerId)===undefined))return;
    if(cs?.playedAtSequence!==undefined&&cs.playedAtSequence<seq)return;
  }else{
    // Meltryllis' genuine red-skill copy is retired from the physical roster on the next round.
    if(round!>=s.round.roundNumber||readMeltCopyOrigin(s,e.sourceCardId,e.playerId,round!,true)?.definitionId!==EMIYA_UBW)return;
  }
  return {key:buildKey(e.sourceCardId,seq),seq,round:round!,actor:e.playerId,sourceId:e.sourceCardId,trigger:e.triggerEventId!};
}

/** The current lifecycle key cannot be used without its matching completed construction receipt. */
export function hasCompletedEmiyaUbwBuild(s:GameState,source:CardInstance):boolean {
  const r=s.abilityRuntime,seq=r?.cardState[source.instanceId]?.playedAtSequence;
  if(!r||!Number.isSafeInteger(seq)||r.abilityUsage[buildKey(source.instanceId,seq!)]!==1)return false;
  return r.events.some(e=>e.sourceCardId===source.instanceId&&e.details?.playSequence===String(seq)&&
    receiptIdentity(s,e)?.key===buildKey(source.instanceId,seq!));
}

/** Restore verifies both directions, including a completed effect whose marker/receipt went missing. */
export function validEmiyaUbwBuildHistoryForRestore(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return false;
  const receipts=new Map<string,NonNullable<ReturnType<typeof receiptIdentity>>>(),resolved=new Set<string>(),triggers=new Set<string>();
  for(const e of r.events){
    if(e.type===BUILD_RECEIPT){
      const identity=receiptIdentity(s,e);
      if(!identity||receipts.has(identity.key)||triggers.has(identity.trigger)||r.abilityUsage[identity.key]!==1)return false;
      receipts.set(identity.key,identity);triggers.add(identity.trigger);
    }else if(e.type==='effect_resolved'&&e.abilityId===EMIYA_UBW_BUILD_ABILITY){
      const seq=exactInteger(e.details?.playSequence,1,r.sequence);
      if(!e.sourceCardId||seq===undefined||!exactKeys(e.details,['playSequence']))return false;
      const key=buildKey(e.sourceCardId,seq),identity=receipts.get(key);
      if(!identity||resolved.has(key)||e.cardInstanceId!==identity.sourceId||e.playerId!==identity.actor||
          e.roundNumber!==identity.round||e.triggerEventId!==identity.trigger)return false;
      resolved.add(key);
    }
  }
  return receipts.size===resolved.size&&Object.entries(r.abilityUsage).every(([key,value])=>
    !key.startsWith(BUILD_KEY)||value===1&&receipts.has(key));
}

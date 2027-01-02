import type { GameState } from '../schema/game';
import type { AbilityEvent, AuthoringAbility, SafeEvent } from './types';
import { hasCommittedFaceUpAttackPlayFact, hasFrankFormalPlayReceipt, validFrankFormalPlayReceiptInventory, isFrankFormalAttackSource, FRANK_FORMAL_PLAY_RECEIPT } from './attack-entry-facts';
import { isRedSkillCard } from './skill-copy-stance';
import { isActiveCardSource } from '../core/card-source-state';
import { doEventsOfType, doEventsOfTypesInOrder, doHasProcessedEvent } from '../do-incremental-capture';

export const ROUND_START_DEFEAT_EFFECT = 'assign_self_defeat_next_round_start';
export const FRANK_DEATH_SOURCE = 'servant.frank.skill.sc-frank-3';
export const FRANK_DEATH_ABILITY = 'sc-frank-3.death-and-rebirth';
export interface RoundStartDefeatObligation {
  controllerId: string;
  sourceCardId: string;
  sourceDefinitionId: string;
  abilityId: string;
  originRound: number;
  dueRound: number;
  triggerEventId: string;
}
const armType='round_start_player_defeat_armed';
const settleType='round_start_player_defeat_assigned';
const skipType='round_start_player_defeat_skipped';
const exact=(value:object,keys:string[])=>Object.keys(value).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(value,k));
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
export function isRoundStartDefeatAbility(sourceId:string, value:unknown):boolean {
  const a=record(value), activation=record(a.activation), effects=a.effects, execution=record(a.execution);
  return sourceId===FRANK_DEATH_SOURCE&&a.id===FRANK_DEATH_ABILITY&&a.kind==='forced_trigger'&&
    exact(activation,['trigger','requiresSourceState'])&&activation.trigger==='on_card_played'&&activation.requiresSourceState==='active'&&
    execution.mode==='automatic'&&Array.isArray(execution.allowedOperations)&&!execution.allowedOperations.length&&
    ['conditions','targets','cost','creates','ruleModifiers'].every(k=>Array.isArray(a[k])&&!(a[k] as unknown[]).length)&&
    (a.bindings===undefined||Array.isArray(a.bindings)&&!a.bindings.length)&&
    ['limit','lifecycle','visibility'].every(k=>!Object.keys(record(a[k])).length)&&
    Object.entries(record(a.responseWindow)).every(([k,v])=>k==='order'&&v==='turn_order'||k==='passBehavior'&&v==='decline_this_window')&&
    Array.isArray(effects)&&effects.length===1&&exact(record(effects[0]),['type'])&&record(effects[0]).type===ROUND_START_DEFEAT_EFFECT;
}
function sourceValid(s:GameState,row:RoundStartDefeatObligation):boolean {
  const r=s.abilityRuntime, src=s.cards.find(c=>c.instanceId===row.sourceCardId);
  const def=r?.pack.cards[row.sourceDefinitionId];
  // Validate the same source gate at the exact committed play receipt, never
  // at a later replacement/current-role boundary. No exact receipt => reject.
  const receipts=r?doEventsOfType(r.events,FRANK_FORMAL_PLAY_RECEIPT).filter(e=>
    e.type===FRANK_FORMAL_PLAY_RECEIPT&&e.roundNumber===row.originRound&&e.playerId===row.controllerId&&
    e.sourceCardId===row.sourceCardId&&e.cardInstanceId===row.sourceCardId&&
    e.triggerEventId===row.triggerEventId&&e.details?.definitionId===row.sourceDefinitionId):[];
  const receiptIndex=receipts.length===1?r!.events.indexOf(receipts[0]!):-1;
  return !!r&&!!src&&src.definitionId===row.sourceDefinitionId&&receiptIndex>=0&&isFrankFormalAttackSource(s,row.sourceCardId,row.controllerId,row.originRound,receiptIndex)&&
    !!def&&'ownerId' in def&&def.ownerId==='servant.frank'&&isRedSkillCard(def)&&'playKind' in def&&def.playKind==='attack'&&
    def.abilities.some(a=>a.id===row.abilityId&&isRoundStartDefeatAbility(row.sourceDefinitionId,a));
}
function liveRoundStartTarget(s:GameState,id:string):boolean {
  return s.players.some(p=>p.id===id&&p.status==='active');
}
function priorRoundEliminationEvent(s:GameState,id:string,dueRound:number):string|undefined {
  // Both obligations can only arm on a living target in dueRound-1. Standard
  // elimination (including special elimination candidates) records this exact
  // processed event only after any rescue has finished.
  const key=`any-player-eliminated:${dueRound-1}:${id}`;
  return s.abilityRuntime&&s.players.some(p=>p.id===id&&p.status==='eliminated')&&
    doHasProcessedEvent(s.abilityRuntime.processedEvents,key)?key:undefined;
}
function skipReceiptReasonValid(e:{details?:Record<string,string|undefined>}):boolean {
  return !!e.details&&exact(e.details,['dueRound','reason','eliminationEventId'])&&e.details.reason==='target_eliminated'&&typeof e.details.eliminationEventId==='string';
}
function terminalDetails(round:number,eliminationEventId?:string) {
  return eliminationEventId?{dueRound:String(round),reason:'target_eliminated',eliminationEventId}:{dueRound:String(round)};
}
/** A skipped terminal is historical bookkeeping, never a defeat assignment.
 * Keep its original arm/target identity verifiable even after the live row expires. */
function skippedTerminalsValid(s:GameState,arms:SafeEvent[],terminals:SafeEvent[],skippedType:string):boolean {
  const skips=terminals.filter(e=>e.type===skippedType);
  return skips.every(skip=>{
    if(!skipReceiptReasonValid(skip)||skip.details?.dueRound!==String(skip.roundNumber)||!skip.playerId||
      skip.details.eliminationEventId!==priorRoundEliminationEvent(s,skip.playerId,skip.roundNumber!))return false;
    const same=(e:SafeEvent)=>e.playerId===skip.playerId&&e.controllerId===skip.controllerId&&
      e.sourceCardId===skip.sourceCardId&&e.abilityId===skip.abilityId&&e.triggerEventId===skip.triggerEventId&&e.details?.dueRound===skip.details?.dueRound;
    return arms.filter(e=>e.roundNumber===skip.roundNumber!-1&&same(e)).length===1&&
      terminals.filter(e=>e.roundNumber===skip.roundNumber&&same(e)).length===1;
  });
}
function countReceipts(s:GameState,row:RoundStartDefeatObligation,type:string):number {
  const events=s.abilityRuntime?.events;
  return events?doEventsOfType(events,type).filter(e=>e.type===type&&e.controllerId===row.controllerId&&e.playerId===row.controllerId&&
    e.sourceCardId===row.sourceCardId&&e.abilityId===row.abilityId&&e.triggerEventId===row.triggerEventId&&
    e.roundNumber===(type===armType?row.originRound:row.dueRound)&&e.details?.dueRound===String(row.dueRound)&&
    (type!==skipType||skipReceiptReasonValid(e))).length:0;
}
export function armRoundStartPlayerDefeat(s:GameState,sourceCardId:string,controllerId:string,a:AuthoringAbility,event:AbilityEvent|undefined):boolean {
  const r=s.abilityRuntime, src=s.cards.find(c=>c.instanceId===sourceCardId), originRound=s.round.roundNumber;
  if(!r||r.preventEffects||!src||src.controllerPlayerId!==controllerId||src.zone!=='attack_area'||!isActiveCardSource(s,sourceCardId)||
    !event||event.type!=='on_card_played'||!/^play-\d+$/.test(event.id)||event.sourceCardId!==sourceCardId||event.playerId!==controllerId||
    !event.playedCards?.some(c=>c.instanceId===sourceCardId&&c.controllerId===controllerId)||
    !doHasProcessedEvent(r.processedEvents,event.id)||!hasCommittedFaceUpAttackPlayFact(s,src)||!isRoundStartDefeatAbility(src.definitionId,a))return false;
  const row={controllerId,sourceCardId,sourceDefinitionId:src.definitionId,abilityId:a.id,originRound,dueRound:originRound+1,triggerEventId:event.id};
  if(!sourceValid(s,row)||!hasFrankFormalPlayReceipt(s,row.sourceCardId,row.sourceDefinitionId,row.controllerId,row.originRound,row.triggerEventId))return false;
  const rows=r.roundStartDefeatObligations??=[];
  if(rows.some(f=>f.sourceCardId===sourceCardId&&f.originRound===originRound))return true;
  rows.push(row);
  r.events.push({type:armType,roundNumber:originRound,controllerId,playerId:controllerId,sourceCardId,abilityId:a.id,triggerEventId:event.id,details:{dueRound:String(row.dueRound)}});
  return true;
}
export interface KarnaNextRoundDefeatObligation {
  controllerId: string;
  targetPlayerId: string;
  sourceCardId: string;
  sourceDefinitionId: string;
  abilityId: string;
  originRound: number;
  dueRound: number;
  triggerEventId: string;
}
export const KARNA_VASAVI_SOURCE = 'servant.karna.skill.sc-karna-3';
export const KARNA_VASAVI_SETTLE_ABILITY = 'sc-karna-3.vasavi-shakti.settle';
const karnaArmType = 'karna_next_round_defeat_armed';
const karnaSettleType = 'karna_next_round_defeat_assigned';
const karnaSkipType = 'karna_next_round_defeat_skipped';
export function armKarnaNextRoundDefeats(s: GameState, sourceCardId: string, controllerId: string, abilityId: string, targetPlayerIds: string[], triggerEventId: string): number {
  const r = s.abilityRuntime;
  const src = s.cards.find(c => c.instanceId === sourceCardId);
  const originRound = s.round.roundNumber;
  if (!r || r.preventEffects || !src || src.definitionId !== KARNA_VASAVI_SOURCE || abilityId !== KARNA_VASAVI_SETTLE_ABILITY) return 0;
  const rows = r.karnaNextRoundDefeats ??= [];
  let added = 0;
  for (const targetPlayerId of [...new Set(targetPlayerIds)]) {
    if (!s.players.some(p => p.id === targetPlayerId && p.status === 'active')) continue;
    if (rows.some(f => f.sourceCardId === sourceCardId && f.targetPlayerId === targetPlayerId && f.originRound === originRound)) continue;
    const row: KarnaNextRoundDefeatObligation = {
      controllerId,
      targetPlayerId,
      sourceCardId,
      sourceDefinitionId: src.definitionId,
      abilityId,
      originRound,
      dueRound: originRound + 1,
      triggerEventId,
    };
    rows.push(row);
    r.events.push({
      type: karnaArmType,
      roundNumber: originRound,
      controllerId,
      playerId: targetPlayerId,
      sourceCardId,
      abilityId,
      triggerEventId,
      details: { dueRound: String(row.dueRound) },
    });
    added++;
  }
  return added;
}
function countKarnaReceipts(s: GameState, row: KarnaNextRoundDefeatObligation, type: string): number {
  const events = s.abilityRuntime?.events;
  return events ? doEventsOfType(events, type).filter(e => e.type === type && e.controllerId === row.controllerId && e.playerId === row.targetPlayerId &&
    e.sourceCardId === row.sourceCardId && e.abilityId === row.abilityId && e.triggerEventId === row.triggerEventId &&
    e.roundNumber === (type === karnaArmType ? row.originRound : row.dueRound) && e.details?.dueRound === String(row.dueRound) &&
    (type!==karnaSkipType||skipReceiptReasonValid(e))).length : 0;
}
export function settleRoundStartPlayerDefeats(s:GameState):void {
  const r=s.abilityRuntime,round=s.round.roundNumber;
  if(r?.roundStartDefeatObligations){
    r.roundStartDefeatObligations=r.roundStartDefeatObligations.filter(f=>f.dueRound>=round);
    for(const row of r.roundStartDefeatObligations){
      if(row.dueRound!==round||countReceipts(s,row,settleType)+countReceipts(s,row,skipType)>0||!sourceValid(s,row)||!hasFrankFormalPlayReceipt(s,row.sourceCardId,row.sourceDefinitionId,row.controllerId,row.originRound,row.triggerEventId)||countReceipts(s,row,armType)!==1)continue;
      const target=s.players.find(p=>p.id===row.controllerId);if(!target)continue;
      const live=liveRoundStartTarget(s,target.id),eliminationEventId=live?undefined:priorRoundEliminationEvent(s,target.id,round);
      if(!live&&!eliminationEventId)continue;
      r.events.push({type:live?settleType:skipType,roundNumber:round,controllerId:row.controllerId,playerId:row.controllerId,sourceCardId:row.sourceCardId,abilityId:row.abilityId,triggerEventId:row.triggerEventId,details:terminalDetails(round,eliminationEventId)});
    }
  }
  if(r?.karnaNextRoundDefeats){
    r.karnaNextRoundDefeats=r.karnaNextRoundDefeats.filter(f=>f.dueRound>=round);
    for(const row of r.karnaNextRoundDefeats){
      const srcValid = s.cards.some(c => c.instanceId === row.sourceCardId && c.definitionId === KARNA_VASAVI_SOURCE && c.controllerPlayerId === row.controllerId);
      if(row.dueRound!==round||!srcValid||countKarnaReceipts(s,row,karnaSettleType)+countKarnaReceipts(s,row,karnaSkipType)>0||countKarnaReceipts(s,row,karnaArmType)!==1)continue;
      const target=s.players.find(p=>p.id===row.targetPlayerId);if(!target)continue;
      const live=liveRoundStartTarget(s,target.id),eliminationEventId=live?undefined:priorRoundEliminationEvent(s,target.id,round);
      if(!live&&!eliminationEventId)continue;
      r.events.push({type:live?karnaSettleType:karnaSkipType,roundNumber:round,controllerId:row.controllerId,playerId:row.targetPlayerId,sourceCardId:row.sourceCardId,abilityId:row.abilityId,triggerEventId:row.triggerEventId,details:terminalDetails(round,eliminationEventId)});
    }
  }
}
export function hasRoundStartPlayerDefeatAssignment(s:GameState,playerId:string):boolean {
  return roundStartDefeatSources(s,playerId).length>0;
}
export function roundStartDefeatSources(s:GameState,playerId:string) {
  // Old signed snapshots may contain an assigned receipt for a target already
  // eliminated at the prior cutoff. Retain that history, but never make the
  // eliminated player an effective defeat recipient or growth witness again.
  if(!liveRoundStartTarget(s,playerId))return [];
  const r=s.abilityRuntime;
  return [
    ...(r?.roundStartDefeatObligations??[]).filter(f=>f.dueRound===s.round.roundNumber&&f.controllerId===playerId&&countReceipts(s,f,settleType)===1),
    ...(r?.karnaNextRoundDefeats??[]).filter(f=>f.dueRound===s.round.roundNumber&&f.targetPlayerId===playerId&&countKarnaReceipts(s,f,karnaSettleType)===1),
  ];
}
export function validRoundStartPlayerDefeats(s:GameState):boolean {
  if(s.abilityRuntime&&!validFrankFormalPlayReceiptInventory(s))return false;
  const r=s.abilityRuntime,rows=r?.roundStartDefeatObligations,round=s.round.roundNumber;
  const arms=r?doEventsOfType(r.events,armType).filter(e=>e.type===armType):[];
  const settlements=r?doEventsOfTypesInOrder(r.events,[settleType,skipType]):[];
  if([...arms,...settlements].some(e=>typeof e.roundNumber!=='number'||!Number.isSafeInteger(e.roundNumber)||e.roundNumber<1||e.roundNumber>round)||
    !skippedTerminalsValid(s,arms,settlements,skipType))return false;
  const currentArms=arms.filter(e=>e.roundNumber===round||e.roundNumber===round-1);
  const currentSettlements=settlements.filter(e=>e.roundNumber===round);
  const frankValid=(()=>{
    if(rows===undefined)return currentArms.length===0&&currentSettlements.length===0;
    if(!Array.isArray(rows)||rows.length!==currentArms.length)return false;
    const keys=new Set<string>();
    return rows.every(row=>{
      if(!row||typeof row!=='object'||!exact(row,['controllerId','sourceCardId','sourceDefinitionId','abilityId','originRound','dueRound','triggerEventId'])||
        !Number.isSafeInteger(row.originRound)||row.originRound<1||row.dueRound!==row.originRound+1||![round,round+1].includes(row.dueRound)||
        typeof row.triggerEventId!=='string'||!/^play-\d+$/.test(row.triggerEventId)||!sourceValid(s,row)||
        !doHasProcessedEvent(s.abilityRuntime!.processedEvents,row.triggerEventId)||!hasFrankFormalPlayReceipt(s,row.sourceCardId,row.sourceDefinitionId,row.controllerId,row.originRound,row.triggerEventId)||countReceipts(s,row,armType)!==1||
        countReceipts(s,row,settleType)+countReceipts(s,row,skipType)!==(row.dueRound===round?1:0))return false;
      const key=JSON.stringify([row.sourceCardId,row.originRound]);if(keys.has(key))return false;keys.add(key);return true;
    })&&currentSettlements.length===rows.filter(row=>row.dueRound===round).length;
  })();
  if(!frankValid)return false;
  const karnaRows=r?.karnaNextRoundDefeats;
  const kArms=r?doEventsOfType(r.events,karnaArmType).filter(e=>e.type===karnaArmType):[];
  const kSettlements=r?doEventsOfTypesInOrder(r.events,[karnaSettleType,karnaSkipType]):[];
  if([...kArms,...kSettlements].some(e=>typeof e.roundNumber!=='number'||!Number.isSafeInteger(e.roundNumber)||e.roundNumber<1||e.roundNumber>round)||
    !skippedTerminalsValid(s,kArms,kSettlements,karnaSkipType))return false;
  const currentKArms=kArms.filter(e=>e.roundNumber===round||e.roundNumber===round-1);
  const currentKSettlements=kSettlements.filter(e=>e.roundNumber===round);
  if(karnaRows===undefined)return currentKArms.length===0&&currentKSettlements.length===0;
  if(!Array.isArray(karnaRows)||karnaRows.length!==currentKArms.length)return false;
  const playerIds = new Set(s.players.map(p => p.id));
  const kKeys=new Set<string>();
  return karnaRows.every(row=>{
    if(!row||typeof row!=='object'||!exact(row,['controllerId','targetPlayerId','sourceCardId','sourceDefinitionId','abilityId','originRound','dueRound','triggerEventId'])||
      typeof row.controllerId!=='string'||typeof row.targetPlayerId!=='string'||row.controllerId===row.targetPlayerId||
      !playerIds.has(row.controllerId)||!playerIds.has(row.targetPlayerId)||
      row.sourceDefinitionId!==KARNA_VASAVI_SOURCE||row.abilityId!==KARNA_VASAVI_SETTLE_ABILITY||
      !s.cards.some(c=>c.instanceId===row.sourceCardId&&c.definitionId===KARNA_VASAVI_SOURCE&&c.controllerPlayerId===row.controllerId)||
      typeof row.triggerEventId!=='string'||row.triggerEventId.length===0||!doHasProcessedEvent(s.abilityRuntime!.processedEvents,row.triggerEventId)||
      !Number.isSafeInteger(row.originRound)||row.originRound<1||row.dueRound!==row.originRound+1||![round,round+1].includes(row.dueRound)||
      countKarnaReceipts(s,row,karnaArmType)!==1||countKarnaReceipts(s,row,karnaSettleType)+countKarnaReceipts(s,row,karnaSkipType)!==(row.dueRound===round?1:0))return false;
    const key=JSON.stringify([row.sourceCardId,row.targetPlayerId,row.originRound]);if(kKeys.has(key))return false;kKeys.add(key);return true;
  })&&currentKSettlements.length===karnaRows.filter(row=>row.dueRound===round).length;
}

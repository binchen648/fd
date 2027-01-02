import {arcueidDrawParent} from './arcueid-abilities';
import {JULIUS_AGING} from './julius-aging-contract';
import {juliusAgingDrawParent} from './julius-aging';
import {PARVATI_DRAW,validParvatiDrawParent} from './parvati-draw';
import {SHIKI_DRAW,validShikiDrawParent} from './shiki-nanaya-native';
import { isCurrentNativeRoundAttemptEvent, isHistoricalNativeRoundAttemptEvent } from './round-attempt-event';
import {isScheduledBattleEntryDraw,provenScheduledBattleEntryDraw} from './scheduled-battle-entry-draw';
import {bajiRegularDrawKey,bajiActivationKey,isBajiRegularDrawAbility} from './baji-regular-draw';
import {acceptedTurningFortuneDefinition,TURNING_FORTUNE_EVENT,TURNING_FORTUNE_ACTION,fortuneUseKey} from './turning-fortune-contract';
import {isAcceptedBattleLuckCloseDrawPlayAbility} from './divine-core-capability';
import {trustedBattleOutcome} from './trusted-battle-outcome';
import {isActiveAbilitySource} from '../core/card-source-state';
import type {GameState} from '../schema/game';
import type {EffectContext,ExecutableCardDefinition,RuleNode} from './types';
import type {OrdinaryDrawChain} from './master-deck-draw-bonus';
import {sameOwnerDeckGrantValue as exact,acceptedOwnerDeckGrant} from './owner-deck-grant';
import {acceptedShiftedRefillDefinition} from './deferred-refill-contract';
import {doEventPositionsOfTypesInOrder,doHasProcessedEvent} from '../do-incremental-capture';
import {voidWheelStart,wheelCount,hasWheel,vajraWinKey} from './musashi-wheels';
import {readMeltCopyOrigin} from './meltryllis-copy-origin';
/** Exact typed selected-card prefix followed by a fixed, unbound own draw. */
export function typedTerminalSelectedDraw(effects:RuleNode[],ctx:EffectContext):number|undefined {
 if(effects.length!==2||ctx.event||ctx.branchTrace||ctx.bindings||Object.keys(ctx.variables).length)return;
 const [play,draw]=effects;
 if(play?.type!=='play_selected_cards'||typeof play.target!=='string'||play.face!=='face_up'||!exact(Object.keys(play).sort(),['face','target','type'])||ctx.selections[play.target]?.length!==1)return;
 if(draw?.type!=='draw_cards'||!Number.isSafeInteger(draw.count)||Number(draw.count)<1||!exact(Object.keys(draw).sort(),['count','type']))return;
 return Number(draw.count);
}
/** Follow the recorded authored branch decisions, not a condition re-evaluated after the dispute. */
function committedDrawEffects(effects:RuleNode[],trace:EffectContext['branchTrace']):RuleNode[]|undefined {
 let remaining=effects;
 if((trace?.length??0)>32)return;
 for(const record of trace??[]){
  const index=remaining.findIndex(e=>e.type==='branch'),branch=remaining[index];
  if(!branch||record.branchSignature!==JSON.stringify(branch)||!Array.isArray(branch.branches)||!Number.isSafeInteger(record.selectedIndex)||record.selectedIndex< -1||record.selectedIndex>=branch.branches.length)return;
  const arm=branch.branches[record.selectedIndex] as RuleNode|undefined,selected=arm?.then??arm?.else??[];
  if(!Array.isArray(selected))return;
  remaining=[...selected as RuleNode[],...remaining.slice(index+1)];
 }
 return remaining;
}
/** A completed native Melusine draw remains a historical fact after her exact authored replacement.
 * This cannot authorize another use, and the event must follow the actual draw-dispute completion. */
function retiredMelusineDrawSource(s:GameState,owner:string,sourceId:string,beforeIndex:number|undefined):boolean {
 const r=s.abilityRuntime,melusine='servant.melusine',albion='servant.albion';
 const drawDef=melusine+'.skill.sc-melusine-2',horizonDef=melusine+'.skill.sc-melusine-1',horizonAbility=horizonDef+'.horizon-of-light';
 if(!r||!Number.isSafeInteger(beforeIndex)||beforeIndex!<0||sourceId!==owner+'-'+drawDef||
   !s.players.some(p=>p.id===owner&&p.servantCardId===albion)||!r.pack.characters?.[melusine]?.cardIds.includes(drawDef)||
   !r.pack.characters?.[melusine]?.cardIds.includes(horizonDef))return false;
 const retired=s.cards.find(c=>c.instanceId===sourceId),providerId=owner+'-'+horizonDef;
 const provider=s.cards.find(c=>c.instanceId===providerId);
 if(!retired||retired.definitionId!==drawDef||retired.ownerPlayerId!==owner||retired.controllerPlayerId!==owner||retired.generatedBy!==undefined||retired.zone!=='removed_from_game'||
   !provider||provider.definitionId!==horizonDef||provider.ownerPlayerId!==owner||provider.controllerPlayerId!==owner||provider.generatedBy!==undefined||provider.zone!=='removed_from_game')return false;
 const a=r.pack.cards[horizonDef]?.abilities.find(a=>a.id===horizonAbility);
 const skillIds=[1,2,3].map(i=>albion+'.skill.sc-albion-'+i);
 const deckIds=['card.cardb4','card.cardb4','card.cardb4','card.cardq4','card.cardq4','card.cardq4','card.cardq4','card.carda4','card.carda4','basic.luck','basic.surveil','basic.surveil'];
 if(!a||a.kind!=='forced_trigger'||a.execution.mode!=='automatic'||!exact(a.activation,{trigger:'after_controller_loses_battle'})||
   !exact(a.conditions,[{type:'source_card_in_zone',zone:'skill'}])||a.cost.length||a.targets.length||a.creates.length||
   !exact(a.effects,[{type:'branch',branches:[{if:{type:'source_revealed'},then:[{type:'replace_controller_servant',requiredServantId:melusine,servantId:albion,deckCardIds:deckIds,skillCardIds:skillIds,revealTrueName:true}]},{else:[{type:'reveal_source_card',requiredServantId:melusine}]}]}]))return false;
 const receipts=doEventPositionsOfTypesInOrder(r.events,['servant_replaced']).filter(({value:e})=>e.sourceCardId===providerId||e.playerId===owner&&e.abilityId===horizonAbility);
 if(receipts.length!==1||receipts[0]!.position<=beforeIndex!)return false;
 const e=receipts[0]!.value;
 if(e.type!=='servant_replaced'||e.playerId!==owner||e.sourceCardId!==providerId||e.abilityId!==horizonAbility||Object.keys(e).length!==5||
   !Number.isSafeInteger(e.movedCount)||e.movedCount!<0||e.movedCount!>deckIds.length)return false;
 const slots=s.cards.filter(c=>c.generatedBy===providerId&&skillIds.includes(c.definitionId));
 return slots.length===skillIds.length&&new Set(slots.map(c=>c.instanceId)).size===skillIds.length&&
   slots.every(c=>/^servant-replace-skill-[1-9][0-9]*$/.test(c.instanceId)&&c.ownerPlayerId===owner)&&
   exact(slots.map(c=>c.definitionId).sort(),skillIds);
}
/** Check the actual committed source and its exact authored draw suffix. */
export function ordinaryDisputeParent(s:GameState,ctx:EffectContext,suffix:RuleNode[],claim:OrdinaryDrawChain,round:number,historical=false,phaseAtUse?:string,historicalSettledIndex?:number):boolean{
 const r=s.abilityRuntime,p=s.players.find(p=>p.id===ctx.controllerId),src=s.cards.find(c=>c.instanceId===ctx.sourceCardId),defs=r?.pack.cards as Record<string,ExecutableCardDefinition>|undefined;
 if(ctx.abilityId===SHIKI_DRAW)return claim.baseRequested===1&&claim.operation===undefined&&claim.drawingPlayerId===undefined&&claim.parentTransactionId===undefined&&validShikiDrawParent(s,ctx,suffix,round,historical,phaseAtUse);
 if(claim.operation==='arcueid_fantasy_draw')return claim.baseRequested===1&&!suffix.length&&!ctx.event&&!ctx.branchTrace&&!ctx.bindings&&!Object.keys(ctx.variables).length&&!Object.keys(ctx.selections).length&&(historical?phaseAtUse:s.round.activePhase)==='battle'&&arcueidDrawParent(s,ctx.controllerId,ctx.sourceCardId,ctx.abilityId,claim.drawingPlayerId,claim.parentTransactionId,historical?round:undefined);
 if(ctx.abilityId===PARVATI_DRAW)return claim.baseRequested===1&&claim.operation===undefined&&claim.drawingPlayerId===undefined&&claim.parentTransactionId===undefined&&validParvatiDrawParent(s,ctx,suffix,round,historical,phaseAtUse);
  if(ctx.eventSource){
   if(!r||!p||(historical?phaseAtUse:s.round.activePhase)!=='action'||claim.operation!==undefined||claim.drawingPlayerId!==undefined||claim.parentTransactionId!==undefined||claim.baseRequested!==1||ctx.eventSource.definitionId!==TURNING_FORTUNE_EVENT||ctx.eventSource.ruleInstanceId!==ctx.sourceCardId||ctx.abilityId!==TURNING_FORTUNE_ACTION||ctx.event?.type!=='controller_action_window'||ctx.event.playerId!==p.id||!/^event-action-\d+$/.test(ctx.event.id)||ctx.branchTrace||ctx.bindings||Object.keys(ctx.variables).length||Object.keys(ctx.selections).length)return false;
   const a=r.pack.eventRules?.[TURNING_FORTUNE_EVENT]?.abilities.find(a=>a.id===TURNING_FORTUNE_ACTION);if(!acceptedTurningFortuneDefinition(a)||!exact(a.effects.slice(1),suffix))return false;
   const placement=s.eventPlacements.find(e=>e.ruleInstanceId===ctx.sourceCardId&&e.eventCardId===ctx.eventSource!.definitionId&&e.locationId===ctx.eventSource!.locationId&&e.visibility.scope==='public');
   return historical||!!placement&&r.abilityUsage[fortuneUseKey(ctx.sourceCardId,p.id)]===round;
  }
  if(!r||!p||!defs||Object.keys(ctx.variables).length||ctx.bindings&&Object.keys(ctx.bindings).length)return false;
  const copy=readMeltCopyOrigin(s,ctx.sourceCardId,p.id,round,historical);
  const native=!!src&&!src.generatedBy&&src.instanceId===p.id+'-'+src.definitionId&&(historical||src.ownerPlayerId===p.id&&src.controllerPlayerId===p.id);
  if(!native&&!copy)return false;
  const definitionId=src?.definitionId??copy?.definitionId;
  if(!definitionId)return false;
  const sourceId=ctx.sourceCardId;
  const servantOrigin=!!copy||native&&(r.pack.characters?.[p.servantCardId]?.cardIds.includes(definitionId)===true||historical&&retiredMelusineDrawSource(s,p.id,sourceId,historicalSettledIndex));
  const def=defs[definitionId],ability=def?.abilities.find(a=>a.id===ctx.abilityId);if(!def||!ability)return false;
  if(ability.id===JULIUS_AGING)return native&&claim.baseRequested===1&&!claim.operation&&!claim.drawingPlayerId&&!claim.parentTransactionId&&juliusAgingDrawParent(s,ctx,ability,suffix,round,historical,phaseAtUse);
  if(isScheduledBattleEntryDraw(ability)&&ctx.event?.type==='controller_combat_action_window'){
   return servantOrigin&&(historical?phaseAtUse:s.round.activePhase)==='battle'&&claim.baseRequested===1&&!claim.operation&&!claim.drawingPlayerId&&!claim.parentTransactionId&&!suffix.length&&provenScheduledBattleEntryDraw(s,ctx,ability,round,historical);
  }
  if(claim.operation==='battle_close_draw'){
   const recipient=claim.drawingPlayerId,tx=r.pendingBattleCloseDrawPlayTransaction,reward=tx?.rewards.find(x=>x.playerId===recipient);
   if((historical?phaseAtUse:s.round.activePhase)!=='battle'||!recipient||recipient===ctx.controllerId||!s.players.some(x=>x.id===recipient)||!claim.parentTransactionId||!/^battle-close-draw-play-\d+$/.test(claim.parentTransactionId)||claim.baseRequested!==1||ctx.event||ctx.branchTrace||Object.keys(ctx.selections).length||suffix.length||!isAcceptedBattleLuckCloseDrawPlayAbility(ability)||!servantOrigin)return false;
   if(historical)return true;
   return !!tx&&tx.transactionId===claim.parentTransactionId&&tx.round===round&&tx.controllerId===ctx.controllerId&&tx.sourceCardId===sourceId&&tx.abilityId===ability.id&&tx.playIndex===0&&tx.opponentIds[tx.closeIndex-1]===recipient&&!!reward&&r.usedAbilities[`${sourceId}:${ability.id}`]===round&&r.events.some(e=>e.type==='battle_opponent_attack_closed_with_refund_draw'&&e.sourceCardId===sourceId&&e.abilityId===ability.id&&e.playerId===recipient&&e.controllerId===ctx.controllerId&&e.cardInstanceId===reward.closedCardId);
  }
  if(claim.parentTransactionId!==undefined)return false;
  if(isBajiRegularDrawAbility(ability))return (historical?phaseAtUse:s.round.activePhase)==='action'&&servantOrigin&&!ctx.event&&!ctx.branchTrace&&!Object.keys(ctx.selections).length&&claim.operation===undefined&&claim.drawingPlayerId===undefined&&claim.baseRequested===1&&!suffix.length&&(historical||src?.zone==='skill'&&r.abilityUsage[bajiActivationKey(sourceId,p.id)]===1&&r.abilityUsage[bajiRegularDrawKey(p.id)]===round);
 // A native phase ability already paid/committed through the activation gate. Do not re-activate its source when reading the outstanding draw.
 const authoredPhase=ability.activation.phase==='combat'?'battle':ability.activation.phase;
 if(!ctx.event&&(ability.kind==='phase_action'||ability.kind==='passive'&&ability.activation.opens==='controller_action_window'&&ability.sourceEligibility?.kind==='native_skill_or_active')&&ability.execution.mode==='automatic'&&typeof authoredPhase==='string'&&['advance','action','battle'].includes(authoredPhase)&&authoredPhase===(historical?phaseAtUse:s.round.activePhase)&&servantOrigin){
  const effects=committedDrawEffects([...ability.effects,...ability.creates],ctx.branchTrace);if(!effects)return false;
  const matches=effects.filter((draw,index)=>{
   if(claim.operation==='repeat_matching_basic')return claim.drawingPlayerId===undefined&&draw.type==='repeat_draw_join_matching_basic'&&claim.baseRequested===1&&Object.keys(draw).length===1&&exact(effects.slice(index+1),suffix);
   if(claim.operation==='hidden_attack_join')return claim.drawingPlayerId===undefined&&draw.type==='draw_into_facedown_attack'&&Number.isSafeInteger(draw.count)&&draw.count===claim.baseRequested&&claim.baseRequested>0&&Object.keys(draw).every(k=>['type','count'].includes(k))&&exact(effects.slice(index+1),suffix);
   if(claim.operation!==undefined||draw.type!=='draw_cards'||!Number.isSafeInteger(draw.count)||draw.count!==claim.baseRequested||claim.baseRequested<1)return false;
   if(claim.drawingPlayerId===undefined)return Object.keys(draw).every(k=>['type','count','owner','player'].includes(k))&&(draw.owner===undefined||draw.owner==='controller')&&(draw.player===undefined||draw.player==='controller')&&exact(effects.slice(index+1),suffix);
   const ref=draw.targetRef,target=ability.targets.find(t=>t.id===ref),remaining=typeof ref==='string'?ctx.selections[ref]:undefined;
   if(typeof ref!=='string'||target?.type!=='player'||target.selection!=='all'||target.selector!=='all_players'||Object.keys(draw).some(k=>!['type','count','targetRef'].includes(k))||!Array.isArray(remaining)||remaining.includes(claim.drawingPlayerId)||new Set(remaining).size!==remaining.length||!s.players.some(p=>p.id===claim.drawingPlayerId)||!remaining.every(id=>s.players.some(p=>p.id===id)))return false;
   return exact(remaining.length?[draw,...effects.slice(index+1)]:effects.slice(index+1),suffix);
  });
  const validSelections=Object.entries(ctx.selections).every(([key,ids])=>{const t=ability.targets.find(x=>x.id===key);return !!t&&Array.isArray(ids)&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string')});
  return matches.length===1&&validSelections&&(historical||r.usedAbilities[ctx.sourceCardId+':'+ctx.abilityId]===round&&(r.abilityUsage[`phase_action:${round}:${ctx.sourceCardId}:${ctx.abilityId}`]??0)>0);
 }
 if(ctx.branchTrace||(claim.operation!==undefined&&claim.operation!=='restricted_pool')||claim.drawingPlayerId!==undefined||Object.keys(ctx.selections).length)return false;
 if(ctx.event){
  const e=ctx.event,draw=ability.effects[0];
  if(claim.operation==='restricted_pool'){
   const entry=r.restrictedActionTurnPlayByPlayer?.[p.id];
   return (historical?phaseAtUse:s.round.activePhase)==='action'&&ability.kind==='forced_trigger'&&ability.execution.mode==='automatic'&&ability.activation.trigger==='on_controller_action_turn_start'&&e.type==='on_controller_action_turn_start'&&e.playerId===p.id&&(historical?isHistoricalNativeRoundAttemptEvent(s,e.id,'action-turn-start',p.id,round,historicalSettledIndex):isCurrentNativeRoundAttemptEvent(s,e.id,'action-turn-start',p.id))&&ability.effects.length===1&&draw?.type==='draw_restricted_play_pool'&&Number.isSafeInteger(draw.count)&&draw.count===claim.baseRequested&&claim.baseRequested>0&&ability.targets.length===0&&suffix.length===0&&servantOrigin&&(historical||doHasProcessedEvent(r.processedEvents,e.id)&&isActiveAbilitySource(s,sourceId)&&entry?.round===round&&entry.sourceCardId===sourceId&&entry.abilityId===ability.id);
  }
  // The real scoring winner and linked committed phase declaration establish the outstanding terminal draw.
  if(ability.kind==='forced_trigger'&&ability.execution.mode==='automatic'&&ability.activation.trigger==='after_controller_wins_battle'&&e.type==='after_controller_wins_battle'&&(historical?phaseAtUse:s.round.activePhase)==='battle'&&servantOrigin&&ability.targets.length===0&&!ability.bindings?.length){
   const result=trustedBattleOutcome(s,e,p.id,'win'),links=ability.conditions.filter(c=>c.type==='source_phase_ability_used_this_round'),link=links[0]?.abilityId;
   const declaration=def.abilities.find(a=>a.id===link),effects=[...ability.effects,...ability.creates],matches=effects.filter((d,index)=>d.type==='draw_cards'&&Number.isSafeInteger(d.count)&&d.count===claim.baseRequested&&claim.baseRequested>0&&Object.keys(d).every(k=>['type','count','owner','player'].includes(k))&&(d.owner===undefined||d.owner==='controller')&&(d.player===undefined||d.player==='controller')&&exact(effects.slice(index+1),suffix));
   return !!result&&result.battlePhaseResolutionId==='battle-phase:'+round&&links.length===1&&typeof link==='string'&&declaration?.kind==='phase_action'&&declaration.activation.phase==='combat'&&matches.length===1&&(historical||doHasProcessedEvent(r.processedEvents,e.id)&&r.usedAbilities[`${sourceId}:${link}`]===round&&(r.abilityUsage[`phase_action:${round}:${sourceId}:${link}`]??0)>0);
  }
  if(historical&&phaseAtUse!=='action')return false;
  // Dynamic wheel count is established by the existing trusted action-turn-start producer and actual prior wheel claims.
  if(ability.kind==='forced_trigger'&&ability.execution.mode==='automatic'&&ability.activation.trigger==='on_controller_action_turn_start'&&e.type==='on_controller_action_turn_start'&&ability.effects.length===1&&draw?.type==='draw_cards'&&exact(draw.count,{var:'controller.wheel_count'})&&suffix.length===0&&ability.targets.length===0&&!ability.bindings?.length&&servantOrigin){
   if(!e.playerId||!s.players.some(actor=>actor.id===e.playerId)||!(historical?isHistoricalNativeRoundAttemptEvent(s,e.id,'action-turn-start',e.playerId,round,historicalSettledIndex):isCurrentNativeRoundAttemptEvent(s,e.id,'action-turn-start',e.playerId))||!Number.isSafeInteger(claim.baseRequested)||claim.baseRequested<1||claim.baseRequested>5)return false;
   if(!historical)return voidWheelStart(s,sourceId,e)&&wheelCount(s,p.id)===claim.baseRequested;
   const priorClaims=Object.values(r.trustedBattleResultSnapshots??{}).filter(b=>{const match=/^battle-phase:(\d+)$/.exec(b.battlePhaseResolutionId);return !!match&&Number(match[1])<round&&b.resultId.startsWith(b.battlePhaseResolutionId+':battle:')&&b.resultId.endsWith(':result')&&r.abilityUsage['wheel-claimed:'+b.resultId+':'+p.id]===1&&b.battleParticipantIds.includes(p.id)&&(b.winners.includes(p.id)||doHasProcessedEvent(r.processedEvents,vajraWinKey(b.resultId,p.id)));});
   return hasWheel(s,p.id,'void')&&priorClaims.length===claim.baseRequested;
  }
  return servantOrigin&&ability.kind==='forced_trigger'&&ability.execution.mode==='automatic'&&ability.activation.trigger==='on_card_played'&&e.type==='on_card_played'&&e.sourceCardId===sourceId&&e.playerId===p.id&&!!e.id&&(historical||s.round.activePhase==='action'&&doHasProcessedEvent(r.processedEvents,e.id)&&isActiveAbilitySource(s,sourceId))&&suffix.length===0&&ability.effects.length===1&&draw?.type==='draw_cards'&&Number.isSafeInteger(draw.count)&&draw.count===claim.baseRequested&&claim.baseRequested>0&&Object.keys(draw).every(k=>['type','count','owner','player'].includes(k))&&(draw.owner===undefined||draw.owner==='controller')&&(draw.player===undefined||draw.player==='controller')&&ability.targets.length===0&&!ability.bindings?.length;
 }
 if(claim.operation!==undefined||historical&&phaseAtUse!=='action'||!native||!r.pack.characters?.[p.masterCardId]?.cardIds.includes(definitionId)||!historical&&src?.zone!=='skill')return false;
 if(acceptedOwnerDeckGrant(ability,def,defs))return claim.baseRequested===1&&exact(suffix,ability.effects.slice(4))&&(historical||r.usedAbilities[ctx.sourceCardId+':'+ctx.abilityId]===round);
 if(!acceptedShiftedRefillDefinition(ability,def)||suffix.length)return false;
 const starts=doEventPositionsOfTypesInOrder(r.events,['deferred_ordinary_refill_start']).filter(({value:e})=>e.playerId===p.id&&e.controllerId===p.id&&e.visibility===p.id&&e.sourceCardId===ctx.sourceCardId&&e.abilityId===ctx.abilityId&&e.roundNumber===round&&e.details?.requested===String(claim.baseRequested));
 return starts.length===1;
}

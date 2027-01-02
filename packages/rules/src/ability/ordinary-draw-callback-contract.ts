import {arcueidDrawParent,ARCUEID_DRAWN} from './arcueid-abilities';
import type {GameState} from '../schema/game';
import {doFindEventOfType,doEventPositionsOfTypesInOrder} from '../do-incremental-capture';
import {isAcceptedBattleLuckCloseDrawPlayAbility} from './divine-core-capability';
import {readMeltCopyOrigin} from './meltryllis-copy-origin';
import {DRAW_BONUS_FACT,DRAW_CALLBACK_FACT,readOrdinaryDrawChain,type OrdinaryDrawChain} from './master-deck-draw-bonus';
export function validOrdinaryDrawCallbackState(s:GameState):boolean {
 const r=s.abilityRuntime;if(!r)return true;
 const rows=doEventPositionsOfTypesInOrder(r.events,[DRAW_BONUS_FACT,DRAW_CALLBACK_FACT,'visual_card_transition_committed','ability_attack_route_feedback','battle_opponent_attack_closed_with_refund_draw',ARCUEID_DRAWN,'participant_dispute_parent_move','participant_dispute_done']);
 const routed=rows.filter(({value:e})=>e.type===DRAW_BONUS_FACT&&e.details?.operation!==undefined);
 const callbacks=rows.filter(({value:e})=>e.type===DRAW_CALLBACK_FACT),used=new Set<number>(),usedArcueid=new Set<number>();
 for(const chain of new Set(routed.map(x=>x.value.triggerEventId))){
  const draws=routed.filter(x=>x.value.triggerEventId===chain),first=draws[0]?.value;
  if(!first?.playerId||!first.sourceCardId||!first.abilityId||!chain||!first.details||!first.roundNumber)return false;
  const operation=first.details.operation;if(operation!=='hidden_attack_join'&&operation!=='repeat_matching_basic'&&operation!=='restricted_pool'&&operation!=='battle_close_draw'&&operation!=='arcueid_fantasy_draw')return false;
  const parentTransactionId=first.details.parentTransactionId;if(operation==='battle_close_draw'&&(!parentTransactionId||!/^battle-close-draw-play-\d+$/.test(parentTransactionId))||operation==='arcueid_fantasy_draw'&&(!parentTransactionId||!/^arcueid-fantasy-step-\d+$/.test(parentTransactionId))||operation!=='battle_close_draw'&&operation!=='arcueid_fantasy_draw'&&parentTransactionId!==undefined)return false;
  const claim:OrdinaryDrawChain={chain,baseRequested:Number(first.details.baseRequested),operation,...(parentTransactionId?{parentTransactionId,drawingPlayerId:first.playerId}:{})};
  const source=s.cards.find(c=>c.instanceId===first.sourceCardId);
  const creator=source?.ownerPlayerId??doFindEventOfType(r.events,'melt_infected_copy_created',e=>e.type==='melt_infected_copy_created'&&e.cardInstanceId===first.sourceCardId)?.playerId;
  const copy=creator?readMeltCopyOrigin(s,first.sourceCardId,creator,first.roundNumber,true):undefined;
  // A live generated physical is not itself authority; it must have the same typed creation proof.
  if((source?.generatedBy!==undefined||first.sourceCardId.startsWith('melt-infected-copy-')||!source)&&!copy)return false;
  if(source&&!source.generatedBy&&source.instanceId!==source.ownerPlayerId+'-'+source.definitionId)return false;
  const definitionId=source?.definitionId??copy?.definitionId;
  const ability=definitionId?r.pack.cards[definitionId]?.abilities.find(a=>a.id===first.abilityId):undefined;
  if(!ability||(claim.operation==='arcueid_fantasy_draw'?!source||claim.baseRequested!==1||!arcueidDrawParent(s,source.ownerPlayerId,first.sourceCardId,first.abilityId,first.playerId,parentTransactionId,first.roundNumber):claim.operation==='battle_close_draw'?!isAcceptedBattleLuckCloseDrawPlayAbility(ability)||claim.baseRequested!==1:!ability.effects.some(e=>claim.operation==='hidden_attack_join'?e.type==='draw_into_facedown_attack'&&e.count===claim.baseRequested:claim.operation==='repeat_matching_basic'?e.type==='repeat_draw_join_matching_basic'&&claim.baseRequested===1:e.type==='draw_restricted_play_pool'&&e.count===claim.baseRequested))||!readOrdinaryDrawChain(s,first.playerId,first.sourceCardId,first.abilityId,first.roundNumber,claim))return false;
  if(operation==='battle_close_draw'&&!rows.some(x=>x.position<draws[0]!.position&&x.value.type==='battle_opponent_attack_closed_with_refund_draw'&&x.value.sourceCardId===first.sourceCardId&&x.value.abilityId===first.abilityId&&x.value.playerId===first.playerId))return false;
  for(let i=0;i<draws.length;i++){
   const draw=draws[i]!,v=draw.value;if(v.details?.kind!=='base')continue;
   const matches=callbacks.filter(x=>x.value.triggerEventId===chain&&x.value.details?.ordinal===v.details?.ordinal);
   const next=draws[i+1]?.position??Number.POSITIVE_INFINITY;
   if(matches.length===0){const m=r.pendingDecision?.interaction;if(i===draws.length-1&&m?.kind==='participant_dispute_v1'&&m.drawChain?.chain===chain&&m.sourceCardInstanceId===v.cardInstanceId)continue;return false;}
   if(matches.length!==1)return false;const q=matches[0]!,e=q.value;
   if(q.position<=draw.position||q.position>=next||Object.keys(e).length!==10||Object.keys(e.details??{}).length!==3+Number(claim.parentTransactionId!==undefined)||e.details?.operation!==claim.operation||e.details?.parentTransactionId!==claim.parentTransactionId||e.playerId!==v.playerId||e.controllerId!==v.controllerId||e.visibility!==v.visibility||e.sourceCardId!==v.sourceCardId||e.abilityId!==v.abilityId||e.roundNumber!==v.roundNumber||e.cardInstanceId!==v.cardInstanceId)return false;
   if(claim.operation==='arcueid_fantasy_draw'&&(e.details?.outcome==='retained'||e.details?.outcome==='joined')){
    const actual=rows.filter(x=>x.position>draw.position&&x.position<q.position&&x.value.type===ARCUEID_DRAWN&&x.value.cardInstanceId===v.cardInstanceId&&x.value.triggerEventId===parentTransactionId&&x.value.details?.outcome===e.details?.outcome&&x.value.playerId===source?.ownerPlayerId&&x.value.controllerId===v.playerId&&x.value.sourceCardId===v.sourceCardId&&x.value.abilityId===v.abilityId&&x.value.roundNumber===v.roundNumber&&x.value.visibility===(e.details?.outcome==='joined'?'public':v.playerId));
    if(actual.length!==1||usedArcueid.has(actual[0]!.position))return false;usedArcueid.add(actual[0]!.position);
   }
   if(e.details?.outcome==='joined'){
    if(claim.operation!=='hidden_attack_join'&&claim.operation!=='arcueid_fantasy_draw')return false;
    const moved=rows.some(x=>x.position>draw.position&&x.position<q.position&&x.value.type==='visual_card_transition_committed'&&x.value.cardInstanceId===v.cardInstanceId&&x.value.fromZone==='hand'&&x.value.toZone==='attack_area'&&x.value.playerId===v.playerId);if(!moved)return false;
   }else if(e.details?.outcome==='retained'){
    if(claim.operation!=='arcueid_fantasy_draw')return false;
   }else if(e.details?.outcome==='recorded'){
    if(claim.operation!=='battle_close_draw')return false;
   }else if(e.details?.outcome==='admitted'){
    if(claim.operation!=='restricted_pool')return false;const live=r.restrictedActionTurnPlayByPlayer?.[v.playerId!];if(live&&live.round===v.roundNumber&&live.sourceCardId===v.sourceCardId&&live.abilityId===v.abilityId&&!live.allowedCardIds.includes(v.cardInstanceId!))return false;
   }else if(e.details?.outcome==='discarded'){
    if(claim.operation!=='repeat_matching_basic'||!rows.some(x=>x.position>draw.position&&x.position<q.position&&x.value.type==='ability_attack_route_feedback'&&x.value.sourceCardId===v.sourceCardId&&x.value.abilityId===v.abilityId&&x.value.playerId===v.playerId&&x.value.details?.outcome==='no_match'))return false;
   }else if(e.details?.outcome==='skipped'){
    const opened=rows.find(x=>x.position>draw.position&&x.position<q.position&&x.value.type==='participant_dispute_parent_move'&&x.value.details?.chain===chain&&x.value.cardInstanceId===v.cardInstanceId);
    if(!opened||!rows.some(x=>x.position>opened.position&&x.position<q.position&&x.value.type==='participant_dispute_done'&&x.value.resultId===opened.value.resultId))return false;
   }else return false;
   used.add(q.position);
  }
 }
 return used.size===callbacks.length&&usedArcueid.size===rows.filter(x=>x.value.type===ARCUEID_DRAWN).length;
}
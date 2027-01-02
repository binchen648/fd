import {readRocheSacrifice} from './roche-ascension';
import {ROCHE_BETRAYAL} from './roche-ascension-contract';
import type {GameState} from '../schema/game';
import type {CardInstance} from '../schema/card';
import type {ExecutableCardDefinition,SafeEvent} from './types';
import {acceptedOwnerDeckGrant,registeredOwnerDeckGrantTarget} from './owner-deck-grant';
import {doEventsOfType,doEventPositionsOfTypesInOrder} from '../do-incremental-capture';
import {DRAW_BONUS,acceptedDrawBonus} from './master-deck-draw-bonus-contract';
export const DRAW_BONUS_FACT='ordinary_draw_chain_committed';
export const DRAW_CALLBACK_FACT='ordinary_draw_callback_settled';
function ownerMarker(s:GameState,owner:string){const r=s.abilityRuntime,p=s.players.find(p=>p.id===owner);return !!r&&!!p&&r.pack.characters?.[p.masterCardId]?.cardIds.some(id=>r.pack.cards[id]?.abilities.some(a=>a.effects[0]?.type===DRAW_BONUS));}
/** The original physical generated entity is authoritative even if its native grant source later closes. */
export function historicalMasterDeckDrawBonus(s:GameState,c:CardInstance,owner:string):boolean{
 const r=s.abilityRuntime,p=s.players.find(p=>p.id===owner);if(!r||!p||!c.generatedBy||c.ownerPlayerId!==owner)return false;
 const cards=r.pack.cards as Record<string,ExecutableCardDefinition>,d=cards[c.definitionId];
 if(!d||d.ownerId!==p.masterCardId||!registeredOwnerDeckGrantTarget(d.id,cards,r.pack.characters)||!d.abilities.some(a=>acceptedDrawBonus(a,d,cards)))return false;
 const source=s.cards.find(x=>x.instanceId===c.generatedBy&&x.ownerPlayerId===owner&&x.generatedBy===undefined&&x.instanceId===owner+'-'+x.definitionId);
 if(!source||!r.pack.characters?.[p.masterCardId]?.cardIds.includes(source.definitionId))return false;
 const sourceDef=cards[source.definitionId];
 const grant=sourceDef?.abilities.find(a=>a.effects[4]?.cardId===d.id&&acceptedOwnerDeckGrant(a,sourceDef,cards));
 return !!grant&&doEventsOfType(r.events,'visual_card_transition_committed').filter(e=>e.type==='visual_card_transition_committed'&&e.cardInstanceId===c.instanceId&&e.playerId===owner&&e.visibility===owner&&e.fromZone==='outside_game'&&e.toZone==='deck'&&e.details?.transitionKind==='generate'&&e.sourceCardId===source.instanceId&&e.abilityId===grant.id).length===1;
}
export function provenMasterDeckDrawBonus(s:GameState,c:CardInstance,owner:string):boolean {
 return c.controllerPlayerId===owner&&historicalMasterDeckDrawBonus(s,c,owner);
}
export function rocheBetrayalUpgrade(s:GameState,c:CardInstance):number|undefined {return c.definitionId===ROCHE_BETRAYAL&&historicalMasterDeckDrawBonus(s,c,c.ownerPlayerId)?readRocheSacrifice(s,c.ownerPlayerId):undefined;}
export type BonusDrawPlan={entries:{id:string;kind:'base'|'bonus';grantsBonus:boolean}[];baseRequested:number;needsDispute?:true;needsContinuation?:true};
/** Both third-copy arbitration and an exhausted deck with an earned bonus need the authenticated continuation. */
export function requiresOrdinaryDrawContinuation(plan:BonusDrawPlan|undefined):boolean {return !!(plan?.needsDispute||plan?.needsContinuation);}
/** Reconstruct outstanding draws from real ordered movement receipts. The in-flight claim stores identity, not counters. */
export type OrdinaryDrawChain = {chain:string;baseRequested:number;drawingPlayerId?:string;operation?:'hidden_attack_join'|'repeat_matching_basic'|'restricted_pool'|'battle_close_draw'|'arcueid_fantasy_draw';parentTransactionId?:string};
export function readOrdinaryDrawChain(s:GameState,owner:string,source:string,ability:string,round:number,claim:OrdinaryDrawChain){
 const r=s.abilityRuntime;if(!r||!Number.isSafeInteger(claim.baseRequested)||claim.baseRequested<1||!/^ordinary-draw-chain-[1-9][0-9]*$/.test(claim.chain))return;
 const rows=doEventPositionsOfTypesInOrder(r.events,[DRAW_BONUS_FACT,'visual_deck_draw_committed','visual_card_transition_committed']);
 const draws=rows.filter(({value:e})=>e.type===DRAW_BONUS_FACT&&e.triggerEventId===claim.chain);
 let base=claim.baseRequested,bonus=0;const previous=new Map<string,number>();
 for(const [index,row] of draws.entries()){
  const e=row.value,c=s.cards.find(c=>c.instanceId===e.cardInstanceId),kind=bonus?'bonus':'base';
  if(!c||c.ownerPlayerId!==owner||e.playerId!==owner||e.controllerId!==owner||e.visibility!==owner||e.sourceCardId!==source||e.abilityId!==ability||e.roundNumber!==round||!base&&!bonus||Object.keys(e.details??{}).length!==4+Number(claim.operation!==undefined)+Number(claim.parentTransactionId!==undefined)||e.details?.operation!==claim.operation||e.details?.parentTransactionId!==claim.parentTransactionId||e.details?.ordinal!==String(index)||e.details.baseRequested!==String(claim.baseRequested)||e.details.kind!==kind||e.details.grantsBonus!==String(historicalMasterDeckDrawBonus(s,c,owner)))return;
  const movement=rows.find(x=>x.position===row.position-1)?.value;
  if(movement?.type!=='visual_deck_draw_committed'||movement.playerId!==owner||movement.visibility!==owner||movement.cardInstanceId!==c.instanceId||movement.sourceCardId!==source||movement.abilityId!==ability)return;
  const prior=previous.get(c.instanceId);
  if(prior!==undefined&&!rows.some(({position,value:v})=>position>prior&&position<row.position&&v.type==='visual_card_transition_committed'&&v.cardInstanceId===c.instanceId&&v.playerId===owner&&(v.visibility===owner&&v.fromZone==='hand'||v.visibility==='public'&&v.fromZone==='discard')&&v.toZone==='deck'&&v.details?.transitionKind==='return_to_deck'))return;
  previous.set(c.instanceId,row.position);if(bonus)bonus--;else base--;if(e.details.grantsBonus==='true')bonus++;
 }
 return {base,bonus,draws};
}
export function nextOrdinaryDrawStep(s:GameState,owner:string,source:string,ability:string,claim:OrdinaryDrawChain):{index:number;entry:BonusDrawPlan['entries'][number]}|undefined{
 const h=readOrdinaryDrawChain(s,owner,source,ability,s.round.roundNumber,claim);if(!h)throw Error('Invalid ordinary draw history');
 if(!h.base&&!h.bonus)return;
 const top=s.cards.find(c=>c.ownerPlayerId===owner&&c.zone==='deck');if(!top)return;
 return {index:h.draws.length,entry:{id:top.instanceId,kind:h.bonus?'bonus':'base',grantsBonus:provenMasterDeckDrawBonus(s,top,owner)}};
}
/** Preflight only existing ordinary deck order. Unsupported recycling/third-copy arbitration must reject before moving any card. */
export function planMasterDeckBonusDraw(s:GameState,owner:string,count:number,permitDispute=false):BonusDrawPlan|undefined{
 if(count<=0||!ownerMarker(s,owner))return;
 const deck=s.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck'),discard=s.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='discard');
 let base=count,bonus=0,held=s.cards.filter(c=>c.zone==='hand'&&provenMasterDeckDrawBonus(s,c,owner)).length;
 let affected=false;const entries:BonusDrawPlan['entries']=[];
 for(const card of deck){if(!base&&!bonus)break;const kind=bonus?'bonus':'base';if(bonus)bonus--;else base--;
  const grantsBonus=provenMasterDeckDrawBonus(s,card,owner);if(grantsBonus){affected=true;held++;bonus++;if(held>=3&&readRocheSacrifice(s,owner)===undefined){if(!permitDispute)throw Error('WIP: third generated draw requires complete master-servant dispute');entries.push({id:card.instanceId,kind,grantsBonus});return {entries,baseRequested:count,needsDispute:true};}}
  entries.push({id:card.instanceId,kind,grantsBonus});
 }
 if((base||bonus)&&discard.length&&(affected||discard.some(c=>provenMasterDeckDrawBonus(s,c,owner)))){
  if(!permitDispute)throw Error('WIP: bonus draw recycle requires signed split continuation');
  return {entries,baseRequested:count,needsContinuation:true};
 }
 if(!affected)return;
 return {entries,baseRequested:count};
}
/** Append only after actual own hand movement. No visual or gameplay side effect in this receipt constructor. */
export function bonusDrawFact(s:GameState,owner:string,source:string,ability:string,plan:BonusDrawPlan,index:number,chain:string):SafeEvent{
 return ordinaryDrawStepFact(s,owner,source,ability,{chain,baseRequested:plan.baseRequested},plan.entries[index]!,index);
}
export function ordinaryDrawStepFact(s:GameState,owner:string,source:string,ability:string,claim:OrdinaryDrawChain,entry:BonusDrawPlan['entries'][number],index:number):SafeEvent{
 const physical=s.cards.find(c=>c.instanceId===entry.id);
 if(!physical||physical.zone!=='hand'||physical.ownerPlayerId!==owner||physical.controllerPlayerId!==owner||entry.grantsBonus!==provenMasterDeckDrawBonus(s,physical,owner))throw Error('Invalid committed ordinary draw chain movement');
 return {type:DRAW_BONUS_FACT,playerId:owner,controllerId:owner,visibility:owner,sourceCardId:source,abilityId:ability,roundNumber:s.round.roundNumber,cardInstanceId:entry.id,triggerEventId:claim.chain,details:{ordinal:String(index),kind:entry.kind,grantsBonus:String(entry.grantsBonus),baseRequested:String(claim.baseRequested),...(claim.operation?{operation:claim.operation}:{}),...(claim.parentTransactionId?{parentTransactionId:claim.parentTransactionId}:{})}};
}
export function bonusRefillActualCount(s:GameState,owner:string,source:string,ability:string,round:number,requested:number):number|undefined{
 const r=s.abilityRuntime;if(!r)return;
 const rows=doEventsOfType(r.events,DRAW_BONUS_FACT).filter(e=>e.type===DRAW_BONUS_FACT&&e.playerId===owner&&e.sourceCardId===source&&e.abilityId===ability&&e.roundNumber===round);
 if(!rows.length)return;
 let base=requested,bonus=0;const ids=new Set<string>(),chain=rows[0]!.triggerEventId;
  if(!chain)return -1;
 const parents=doEventPositionsOfTypesInOrder(r.events,['participant_dispute_parent_move','participant_dispute_done']).filter(({value:e})=>e.type==='participant_dispute_parent_move'&&e.fromZone==='deck'&&e.playerId===owner&&e.sourceCardId===source&&e.abilityId===ability&&e.roundNumber===round&&e.details?.chain===chain);
 if(parents.length){
  const h=readOrdinaryDrawChain(s,owner,source,ability,round,{chain,baseRequested:requested});if(!h||h.draws.length!==rows.length)return -1;
  let removed=0;
  for(const parent of parents){const done=doEventPositionsOfTypesInOrder(r.events,['participant_dispute_done']).filter(({value:e,position})=>e.resultId===parent.value.resultId&&position>parent.position);if(done.length!==1)return -1;let cohort:unknown;try{cohort=JSON.parse(done[0]!.value.details?.cohort??'');}catch{return -1;}if(!Array.isArray(cohort)||cohort.length!==3)return -1;removed+=cohort.length;}
  return rows.length-removed;
 }
 for(const [index,e] of rows.entries()){
  const card=s.cards.find(c=>c.instanceId===e.cardInstanceId),kind=bonus?'bonus':'base';
  if(!card||card.ownerPlayerId!==owner||e.controllerId!==owner||e.visibility!==owner||ids.has(card.instanceId)||e.triggerEventId!==chain||
   Object.keys(e.details??{}).length!==4||e.details?.ordinal!==String(index)||e.details.baseRequested!==String(requested)||e.details.kind!==kind||
   !base&&!bonus||e.details.grantsBonus!==String(historicalMasterDeckDrawBonus(s,card,owner)))return -1;
  ids.add(card.instanceId);if(bonus)bonus--;else base--;if(e.details.grantsBonus==='true')bonus++;
 }
 return rows.length;
}

/** Each routed base draw has a single receipt for the original physical entity; bonus draws never inherit the parent route. */

import type { GameState } from '../schema/game';
import { hostOperations, type AbilityDefinitionPack, type AbilityEvent, type AuthoringAbility, type RuleNode, type SafeEvent } from './types';
import { committedFaceUpAttackPlayIndex,hasFaceUpAttackPlayEventFact } from './attack-entry-facts';
import { appendProcessedKey, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';

export const EVENT_POOL_LOSS_EFFECT = 'defer_battle_event_pool_loss';
const prefix = 'event-pool-loss:';
const armType = 'event_pool_loss_armed';
const consumeType = 'event_pool_loss_consumed';
const object = (v:unknown): v is RuleNode => !!v && typeof v === 'object' && !Array.isArray(v);
const onlyKeys = (v:unknown, keys:string[]) => object(v) && Object.keys(v).every(k=>keys.includes(k));
const exact = (v:unknown, keys:string[]) => onlyKeys(v,keys) && Object.keys(v as object).length === keys.length;
const emptyArray = (v:unknown) => v===undefined || Array.isArray(v) && v.length===0;
const emptyObject = (v:unknown) => v===undefined || object(v) && Object.keys(v).length===0;

/** Exact play-trigger envelope; this is not a new generic settlement window. */
export function containsEventPoolLossNode(value:unknown):boolean {
  if(!value||typeof value!=='object')return false;
  if(Array.isArray(value))return value.some(containsEventPoolLossNode);
  const node=value as RuleNode;
  return node.type===EVENT_POOL_LOSS_EFFECT||Object.values(node).some(containsEventPoolLossNode);
}
export function isEventPoolLossAbility(a:AuthoringAbility|RuleNode,form:'authoring'|'compiled'='compiled'):boolean {
  const raw=a as RuleNode, activation=raw.activation as RuleNode|undefined, effects=raw.effects as RuleNode[]|undefined;
  const execution=raw.execution as RuleNode|undefined;
  if(!onlyKeys(raw,['id','kind','printedClause','markers','activation','conditions','targets','effects','cost','creates',
    'ruleModifiers','lifecycle','responseWindow','limit','visibility','execution']) ||
    typeof raw.id!=='string'||!raw.id||typeof raw.printedClause!=='string'||raw.kind!=='forced_trigger'||
    !exact(activation,['trigger','requiresSourceState']) || activation?.trigger!=='on_card_played'||activation.requiresSourceState!=='active'||
    !Array.isArray(effects)||effects.length!==1||!exact(effects[0],['type'])||effects[0]?.type!==EVENT_POOL_LOSS_EFFECT||
    !['markers','conditions','targets','cost','creates','ruleModifiers'].every(k=>emptyArray(raw[k]))||
    !['lifecycle','limit','visibility'].every(k=>emptyObject(raw[k])))return false;
  if(form==='authoring'?!emptyObject(raw.responseWindow):
    !exact(raw.responseWindow,['order','passBehavior'])||(raw.responseWindow as RuleNode).order!=='turn_order'||
    (raw.responseWindow as RuleNode).passBehavior!=='decline_this_window')return false;
  if(!onlyKeys(execution,['mode','hostOps','allowedOperations'])||execution?.mode!=='automatic')return false;
  for(const k of ['hostOps','allowedOperations']){
    if(!Object.prototype.hasOwnProperty.call(execution,k))continue;
    const v=execution[k];
    if(!Array.isArray(v)||v.length!==0&&(form==='authoring'||v.length!==hostOperations.length||!hostOperations.every((op,i)=>v[i]===op)))return false;
  }
  return true;
}

export function requestsEffectiveEventPool(pack:AbilityDefinitionPack|undefined):boolean {
  return !!pack && Object.values(pack.cards).some(card=>card.abilities.some(a=>isEventPoolLossAbility(a)));
}

type Obligation={round:number;sourceId:string;definitionId:string;actor:string;playIndex:number;abilityId:string;playEventId:string;restartIndex:number};
function key(o:Obligation):string {
  return prefix+JSON.stringify([o.round,o.sourceId,o.definitionId,o.actor,o.playIndex,o.abilityId,o.playEventId,o.restartIndex]);
}
export const isEventPoolLossPendingKey=(k:string)=>k.startsWith(prefix);
const witness=(o:Obligation,kind:'arm'|'consume')=>prefix+kind+':'+key(o);
function lastRestart(events:SafeEvent[],round:number,before=events.length):number{
  for(let i=before-1;i>=0;i--)if(events[i]?.type==='round_restarted_from_preparation'&&events[i]?.roundNumber===round)return i;
  return -1;
}
function decode(s:GameState,e:SafeEvent,index:number):Obligation|undefined{
  const r=s.abilityRuntime;
  if(!r||!e.details||!exact(e.details,['proof'])||typeof e.details.proof!=='string'||!e.details.proof.startsWith(prefix))return;
  let row:unknown;
  try{row=JSON.parse(e.details.proof.slice(prefix.length));}catch{return;}
  if(!Array.isArray(row)||row.length!==8)return;
  const [round,sourceId,definitionId,actor,playIndex,abilityId,playEventId,restartIndex]=row;
  if(!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||
     ![sourceId,definitionId,actor,abilityId,playEventId].every(x=>typeof x==='string'&&x.length>0)||
     !Number.isSafeInteger(playIndex)||playIndex<0||!Number.isSafeInteger(restartIndex)||restartIndex< -1||
     !/^play-[1-9]\d*$/.test(playEventId)||!s.players.some(p=>p.id===actor)||
     !r.pack.cards[definitionId]?.abilities.some(a=>a.id===abilityId&&isEventPoolLossAbility(a)))return;
  const o={round,sourceId,definitionId,actor,playIndex,abilityId,playEventId,restartIndex};
  if(key(o)!==e.details.proof||e.roundNumber!==round||e.sourceCardId!==sourceId||e.playerId!==actor||e.abilityId!==abilityId||
     lastRestart(r.events,round,index)!==restartIndex && e.type===armType)return;
  return o;
}
function receipt(o:Obligation,type:string,triggerEventId:string):SafeEvent{
  return {type,roundNumber:o.round,playerId:o.actor,sourceCardId:o.sourceId,abilityId:o.abilityId,
    visibility:o.actor,triggerEventId,details:{proof:key(o)}};
}
function readReceipts(s:GameState){
  const r=s.abilityRuntime;
  const armed=new Map<string,Obligation>(),consumed=new Set<string>();
  if(!r)return;
  const plays=new Set<string>();
  for(let i=0;i<r.events.length;i++){
    const e=r.events[i]!;
    if(e.type!==armType&&e.type!==consumeType)continue;
    const o=decode(s,e,i);
    if(!o)return;
    const k=key(o);
    if(e.type===armType){
      const play=JSON.stringify([o.round,o.restartIndex,o.playIndex,o.sourceId,o.abilityId]);
      if(armed.has(k)||plays.has(play)||e.triggerEventId!==o.playEventId||!doHasProcessedEvent(r.processedEvents,o.playEventId)||
         !doHasProcessedEvent(r.processedEvents,witness(o,'arm')))return;
      if(o.round===s.round.roundNumber&&lastRestart(r.events,o.round)===o.restartIndex&&
         committedFaceUpAttackPlayIndex(s,{instanceId:o.sourceId,definitionId:o.definitionId},o.actor,o.playIndex)===undefined)return;
      armed.set(k,o);plays.add(play);
    }else{
      if(!armed.has(k)||consumed.has(k)||e.triggerEventId!==('battle-phase:'+o.round+':after_battle_ended')||
         !doHasProcessedEvent(r.processedEvents,witness(o,'consume')))return;
      consumed.add(k);
    }
  }
  return {armed,consumed};
}
export function eventPoolLossObligations(s:GameState):Obligation[] {
  const r=s.abilityRuntime;
  if(!r || !Object.keys(r.usedAbilities).some(isEventPoolLossPendingKey))return [];
  const facts=readReceipts(s);
  return facts?[...facts.armed].filter(([k,o])=>o.round===s.round.roundNumber&&!facts.consumed.has(k)&&r.usedAbilities[k]===o.round).map(([,o])=>o):[];
}
export function armEventPoolLoss(s:GameState,sourceId:string,actor:string,abilityId:string,event:AbilityEvent):boolean {
  const r=s.abilityRuntime;
  const source=s.cards.find(c=>c.instanceId===sourceId&&c.controllerPlayerId===actor);
  if(!r||!source||event.type!=='on_card_played'||event.sourceCardId!==sourceId||event.playerId!==actor||
     !/^play-[1-9]\d*$/.test(event.id)||!doHasProcessedEvent(r.processedEvents,event.id)||
     !hasFaceUpAttackPlayEventFact(event,sourceId,actor,r.pack.cards[source.definitionId]?.cardType??'')||
     !r.pack.cards[source.definitionId]?.abilities.some(a=>a.id===abilityId&&isEventPoolLossAbility(a)))return false;
  const playIndex=committedFaceUpAttackPlayIndex(s,source,actor);
  if(playIndex===undefined)return false;
  const o={round:s.round.roundNumber,sourceId,definitionId:source.definitionId,actor,playIndex,abilityId,playEventId:event.id,
    restartIndex:lastRestart(r.events,s.round.roundNumber)};
  const facts=readReceipts(s);
  if(!facts)return false;
  if([...facts.armed.values()].some(old=>old.round===o.round&&old.restartIndex===o.restartIndex&&old.sourceId===sourceId&&old.abilityId===abilityId&&old.playIndex===playIndex))return true;
  r.usedAbilities[key(o)]=o.round;
  appendProcessedKey(r.processedEvents,witness(o,'arm'));
  r.events.push(receipt(o,armType,event.id));
  return true;
}
export function consumeEventPoolLoss(s:GameState,o:Obligation,terminalId:string):void {
  const r=s.abilityRuntime;
  if(!r||r.usedAbilities[key(o)]!==o.round||!doHasProcessedEvent(r.processedEvents,terminalId))return;
  delete r.usedAbilities[key(o)];
  appendProcessedKey(r.processedEvents,witness(o,'consume'));
  r.events.push(receipt(o,consumeType,terminalId));
}
/** Match the actual arm/consume receipts, independent processed witnesses and current pending keys both ways. */
export function validEventPoolLossForRestore(s:GameState):boolean {
  const r=s.abilityRuntime;
  if(!r)return true;
  const facts=readReceipts(s);
  if(!facts)return false;
  const expected=new Set<string>(),witnesses=new Set<string>();
  for(const [k,o] of facts.armed){
    witnesses.add(witness(o,'arm'));
    if(facts.consumed.has(k))witnesses.add(witness(o,'consume'));
    else{
      if(o.round!==s.round.roundNumber||doHasProcessedEvent(r.processedEvents,'battle-phase:'+o.round+':after_battle_ended'))return false;
      expected.add(k);
    }
  }
  const actual=Object.keys(r.usedAbilities).filter(isEventPoolLossPendingKey);
  const recorded=processedKeysWithPrefix(r.processedEvents,prefix);
  return actual.length===expected.size&&actual.every(k=>expected.has(k)&&r.usedAbilities[k]===s.round.roundNumber)&&
    recorded.length===witnesses.size&&recorded.every(k=>witnesses.has(k));
}

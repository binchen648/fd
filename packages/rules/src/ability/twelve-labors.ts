import { twelveLaborsHistoricalAttackEntry, validTwelveLaborsAttackHistoryForRestore } from './attack-entry-facts';
import { validTemporaryAttackState } from './temporary-attacks';
import { isRedSkillCard } from './skill-copy-stance';
import { doEventsOfType } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { hostOperations, type SafeEvent, type AuthoringAbility, type ExecutableCardDefinition, type RuleNode } from './types';

export const TWELVE_LABORS_EFFECT = 'settle_twelve_labors_loss';
const KEY = 'twelve-labors-consumed:';
export const TWELVE_LABORS_RECEIPT = 'twelve_labors_loss_consumed';
const DEFINITION_IDS = [1, 2, 3].map(i => `servant.herc.skill.sc-herc-${i}`);

export function isTwelveLaborsCandidate(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(isTwelveLaborsCandidate);
  if (!value || typeof value !== 'object') return false;
  const row = value as RuleNode;
  return row.type === TWELVE_LABORS_EFFECT || Object.values(row).some(isTwelveLaborsCandidate);
}
function asNode(value:unknown):RuleNode|undefined {
  return value!==null && typeof value==='object' && !Array.isArray(value) ? value as RuleNode : undefined;
}
function exactKeys(value:RuleNode,keys:string[]):boolean {return Object.keys(value).every(key=>keys.includes(key));}
export function isTwelveLaborsAbility(value: AuthoringAbility | RuleNode, form:'authoring'|'compiled'='compiled'): boolean {
  const a=value as RuleNode;
  if (!exactKeys(a,['id','kind','printedClause','markers','activation','conditions','targets','effects','cost','creates','ruleModifiers','lifecycle','responseWindow','limit','visibility','execution']) ||
      a.kind!=='forced_trigger') return false;
  const activation=asNode(a.activation), effect=Array.isArray(a.effects)&&a.effects.length===1?asNode(a.effects[0]):undefined;
  const condition=Array.isArray(a.conditions)&&a.conditions.length===1?asNode(a.conditions[0]):undefined;
  if (!activation || !exactKeys(activation,['trigger','requiresSourceState']) || activation.trigger!=='after_controller_loses_battle' ||
      activation.requiresSourceState!=='active' || !effect || !exactKeys(effect,['type']) || effect.type!==TWELVE_LABORS_EFFECT ||
      !condition || !exactKeys(condition,['type']) || condition.type!=='event_player_is_controller') return false;
  for (const key of ['markers','targets','cost','creates','ruleModifiers']) {
    if (a[key]!==undefined && (!Array.isArray(a[key]) || (a[key] as unknown[]).length!==0)) return false;
  }
  for (const key of ['lifecycle','limit','visibility']) {
    const v=asNode(a[key]); if(a[key]!==undefined && (!v || Object.keys(v).length!==0)) return false;
  }
  const response=asNode(a.responseWindow);
  if (form==='authoring') {
    if(a.responseWindow!==undefined&&(!response||Object.keys(response).length!==0)) return false;
  } else if (!response || !exactKeys(response,['order','passBehavior']) || response.order!=='turn_order' ||
      response.passBehavior!=='decline_this_window') return false;
  const execution=asNode(a.execution);
  if (!execution || !exactKeys(execution,['mode','hostOps','allowedOperations']) || execution.mode!=='automatic') return false;
  for (const key of ['hostOps','allowedOperations']) {
    const v=execution[key];
    if(v===undefined)continue;
    if(!Array.isArray(v) || (form==='authoring' ? v.length!==0 :
      v.length!==0 && (v.length!==hostOperations.length || !hostOperations.every((op,i)=>v[i]===op)))) return false;
  }
  return true;
}

/** A replacement receipt identifies the exact physical instances it installed. */
function replacementWitness(s:GameState,c:CardInstance):SafeEvent|undefined {
  if (!c.generatedBy || !/^servant-replace-skill-[1-9][0-9]*$/.test(c.instanceId)) return;
  const events=s.abilityRuntime?.events??[];
  const matches=doEventsOfType(events,'servant_replaced').filter(e=>{
    if (e.type!=='servant_replaced' || e.playerId!==c.ownerPlayerId || e.sourceCardId!==c.generatedBy ||
        e.details?.servantDefinitionId!=='servant.herc') return false;
    try {
      const slots:unknown=JSON.parse(e.details.skillInstances??'null');
      return Array.isArray(slots) && slots.length===3 && new Set(slots.map(pair=>Array.isArray(pair)&&pair[0])).size===3 &&
        slots.every((pair,i)=>Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'&&
          /^servant-replace-skill-[1-9][0-9]*$/.test(pair[0])&&pair[1]===DEFINITION_IDS[i]) &&
        slots.some(pair=>pair[0]===c.instanceId&&pair[1]===c.definitionId);
    } catch {return false;}
  });
  return matches.length===1?matches[0]:undefined;
}

/** Unique physical starting skill; no generated or temporary copy can inherit history. */
function nativeLabors(s:GameState,c:CardInstance):boolean {
  if (!DEFINITION_IDS.includes(c.definitionId)) return false;
  const r=s.abilityRuntime, def=r?.pack.cards[c.definitionId] as ExecutableCardDefinition|undefined;
  const character=r?.pack.characters?.['servant.herc'];
  const seed=c.instanceId===`${c.ownerPlayerId}-${c.definitionId}` && !c.generatedBy;
  const replaced=!!replacementWitness(s,c);
  return (seed || replaced) && !r?.cardState[c.instanceId]?.temporaryAttack && character?.kind==='servant' &&
    character.cardIds.includes(c.definitionId) && isRedSkillCard(def) && def.ownerId==='servant.herc' && def.initialZone==='skill' &&
    def.abilities.some(a=>isTwelveLaborsAbility(a));
}
/** Only actual direct exile / recovery producers call this after moving the
 * exact native entity. Ordinary moveCard exile already emits a visual receipt. */
export function recordTwelveLaborsZoneLifecycle(s:GameState,c:CardInstance,fromZone:string):void {
  if (!nativeLabors(s,c) || fromZone===c.zone || (fromZone!=='removed_from_game' && c.zone!=='removed_from_game'))return;
  s.abilityRuntime!.events.push({type:'twelve_labors_zone_lifecycle',cardInstanceId:c.instanceId,
    playerId:c.ownerPlayerId,roundNumber:s.round.roundNumber,fromZone,
    toZone:c.zone,visibility:c.ownerPlayerId,details:{definitionId:c.definitionId}});
}
export function isNativeTwelveLabors(s:GameState,c:CardInstance, actor:string):boolean {
  return nativeLabors(s,c) && c.ownerPlayerId===actor && c.controllerPlayerId===actor &&
    s.players.some(p=>p.id===actor && p.servantCardId==='servant.herc');
}
/** Only legal effective attack-copy state or a genuine physical skill under
 * this controller can supply the printed trigger. No copied buff is inherited. */
export function twelveLaborsSourceKind(s:GameState,c:CardInstance,actor:string):'physical'|'temporary'|undefined {
  if (c.controllerPlayerId!==actor || !DEFINITION_IDS.includes(c.definitionId)) return;
  if (nativeLabors(s,c)) return 'physical';
  const temporary=s.abilityRuntime?.cardState[c.instanceId]?.temporaryAttack;
  if (temporary?.copiedFrom && validTemporaryAttackState(s)) return 'temporary';
}
/** Bind the granted power to actual owned siblings existing at settlement,
 * rather than role ID, controller ID alone or current area after a replacement. */
export function twelveLaborsSiblingIds(s:GameState,source:CardInstance,actor:string):string[] {
  return s.cards.filter(c=>c.instanceId!==source.instanceId && c.zone!=='removed_from_game' &&
    c.ownerPlayerId===actor && nativeLabors(s,c)).map(c=>c.instanceId).sort();
}
export function twelveLaborsReceiptKey(source:string,resultId:string):string { return KEY+JSON.stringify([source,resultId]); }
function receiptRows(s:GameState) {
  return Object.entries(s.abilityRuntime?.abilityUsage ?? {}).filter(([key])=>key.startsWith(KEY));
}
function validReceipt(s:GameState,key:string,round:number) {
  try {
    const row:unknown=JSON.parse(key.slice(KEY.length));
    if (!Array.isArray(row) || row.length!==2 || typeof row[0]!=='string' || typeof row[1]!=='string') return undefined;
    const runtime=s.abilityRuntime;
    const source=s.cards.find(card=>card.instanceId===row[0]);
    const proof=runtime?.trustedBattleResultSnapshots?.[row[1]];
    if (!runtime || !proof || proof.resultId!==row[1] || proof.battlePhaseResolutionId!==`battle-phase:${round}` ||
        !Number.isSafeInteger(round) || round<1 || round>s.round.roundNumber || !proof.winners.length) return undefined;
    const receipts=doEventsOfType(runtime.events,TWELVE_LABORS_RECEIPT).filter(e=>e.type===TWELVE_LABORS_RECEIPT && e.sourceCardId===row[0] && e.resultId===proof.resultId);
    const matched=receipts[0];
    const owner=matched?.playerId;
    const definitionId=matched?.details?.sourceDefinitionId;
    const kind=matched?.details?.sourceKind;
    const abilityId=definitionId && runtime.pack.cards[definitionId]?.abilities.find(a=>isTwelveLaborsAbility(a))?.id;
    if (receipts.length!==1 || !owner || !definitionId || !DEFINITION_IDS.includes(definitionId) || !abilityId ||
        !proof.loserIds.includes(owner) || proof.winners.includes(owner) || matched.abilityId!==abilityId ||
        matched.triggerEventId!==`${proof.resultId}:lose:${owner}` || matched.battlePhaseResolutionId!==proof.battlePhaseResolutionId ||
        matched.battleId!==proof.battleId || matched.battlefieldId!==proof.battlefieldId || matched.toZone!=='removed_from_game' || matched.movedCount!==1) return undefined;
    const receiptIndex=runtime.events.indexOf(matched);
    if(receiptIndex<1) return undefined;
    const removal=runtime.events[receiptIndex-1];
    if(!removal||removal.type!=='visual_card_transition_committed'||removal.sourceCardId!==row[0]||
        removal.cardInstanceId!==row[0]||removal.abilityId!==abilityId||removal.fromZone!=='attack_area'||
        removal.toZone!=='removed_from_game'||removal.details?.transitionKind!=='remove_from_game')return undefined;
    const entry=twelveLaborsHistoricalAttackEntry(s,{instanceId:row[0],definitionId,controllerPlayerId:owner},round,receiptIndex-1);
    if(!entry)return undefined;
    if (kind==='physical') {
      if (!source || source.definitionId!==definitionId || !nativeLabors(s,source) ||
          removal.playerId!==source.ownerPlayerId || entry.details?.ownerId!==source.ownerPlayerId ||
          entry.details?.copiedFrom!==undefined)return undefined;
    } else if (kind==='temporary') {
      if (source || !/^temporary-attack-[1-9][0-9]*$/.test(row[0]) || removal.playerId!==owner ||
          entry.details?.ownerId!==owner || !entry.details?.copiedFrom || !entry.details?.producerId)return undefined;
      const dissolved=doEventsOfType(runtime.events,'temporary_attack_dissolved').filter(e=>e.type==='temporary_attack_dissolved' && e.sourceCardId===row[0] &&
        e.controllerId===owner && e.details?.definitionId===definitionId && e.details.round===String(round) &&
        runtime.events.indexOf(e)>receiptIndex);
      if (dissolved.length!==1) return undefined;
    } else return undefined;
    const historicalInGame=(other:CardInstance):boolean=>{
      const creation=other.generatedBy?replacementWitness(s,other):undefined;
      const createdAt=creation?runtime.events.indexOf(creation):-1;
      if(other.generatedBy&&(!creation||createdAt<0||createdAt>=receiptIndex))return false;
      let inGame=true;
      for(let i=createdAt+1;i<receiptIndex-1;i++){
        const e=runtime.events[i]!;
        if(e.type==='servant_replaced'&&e.playerId===other.ownerPlayerId)inGame=false;
        if(e.cardInstanceId!==other.instanceId)continue;
        if(e.type==='visual_card_transition_committed'&&e.toZone==='removed_from_game')inGame=false;
        if(e.type==='twelve_labors_zone_lifecycle'&&e.playerId===other.ownerPlayerId&&e.details?.definitionId===other.definitionId){
          if(e.toZone==='removed_from_game')inGame=false;
          else if(e.fromZone==='removed_from_game')inGame=true;
        }
      }
      return inGame;
    };
    if(source&&!historicalInGame(source))return undefined;
    const recipients:unknown=JSON.parse(matched.details?.recipientIds??'null');
    const expected=s.cards.filter(other=>other.instanceId!==row[0]&&other.ownerPlayerId===owner&&nativeLabors(s,other)&&historicalInGame(other))
      .map(other=>other.instanceId).sort();
    if(!Array.isArray(recipients)||recipients.length!==expected.length||recipients.some((id,index)=>id!==expected[index]))return undefined;
    return {recipients:recipients as string[]};
  } catch { return undefined; }
}
export function validTwelveLaborsForRestore(s:GameState):boolean {
  if(!validTwelveLaborsAttackHistoryForRestore(s))return false;
  const rows=receiptRows(s);
  if (rows.some(([key,round])=>!validReceipt(s,key,round))) return false;
  const events=s.abilityRuntime?.events??[];
  const receipts=doEventsOfType(events,TWELVE_LABORS_RECEIPT).filter(e=>e.type===TWELVE_LABORS_RECEIPT);
  const committedRemovals=doEventsOfType(events,'visual_card_transition_committed').filter(e=>e.type==='visual_card_transition_committed' &&
    e.sourceCardId===e.cardInstanceId && /^sc-herc-[123]\.twelve-labors$/.test(e.abilityId??'') && e.toZone==='removed_from_game');
  if(committedRemovals.length!==receipts.length||committedRemovals.some(e=>{
    const next=events[events.indexOf(e)+1];return !next||next.type!==TWELVE_LABORS_RECEIPT||next.sourceCardId!==e.sourceCardId||next.abilityId!==e.abilityId;
  }))return false;
  return receipts.length===rows.length && receipts.every(e=>typeof e.sourceCardId==='string' && typeof e.resultId==='string' &&
    rows.some(([key])=>key===twelveLaborsReceiptKey(e.sourceCardId!,e.resultId!)));
}
/** Recomputed from durable loss-removal receipts, never from replay-reset card state. */
export function twelveLaborsPermanentPower(s:GameState,c:CardInstance):number {
  if (!nativeLabors(s,c)) return 0;
  let count=0;
  for (const [key,round] of receiptRows(s)) {
    const removed=validReceipt(s,key,round);
    if (removed?.recipients.includes(c.instanceId)) count++;
  }
  return 3*count;
}

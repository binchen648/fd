import type {GameState} from '../schema/game';
import type {AuthoringAbility,ExecutableCardDefinition} from './types';
import {isActiveAbilitySource} from '../core/card-source-state';
import {doEventsOfType} from '../do-incremental-capture';
import {exactKeys,hasDefaultResponse,isInnateMasterAbilityDefinition} from './native-master-contracts';
import {isRedSkillCard} from './skill-copy-stance';
import {clearTransientCardTransformStateCore} from './card-transient-cleanup';
import {commitOwnedMasterSkillDefinitionReturn} from './master-skill-definition-return';

export const CIEL_DOCTRINE_CARD='master.ciel.skill.s1b';
export const CIEL_DOCTRINE='ciel.s1b.scripture-return';
export const CIEL_DOCTRINE_MARKER='ciel_return_scripture_on_opponent_round_vp';
export const CIEL_SCRIPTURE='master.ciel.skill.s3';
export function isCielDoctrine(a:AuthoringAbility):boolean {
  const e=a.effects[0];
  return a.id===CIEL_DOCTRINE&&a.kind==='passive'&&exactKeys(a.activation,['trigger'])&&a.activation.trigger==='while_active'&&
    a.effects.length===1&&exactKeys(e,['type','threshold','definitionId'])&&e?.type===CIEL_DOCTRINE_MARKER&&e.threshold===7&&e.definitionId===CIEL_SCRIPTURE&&
    !a.conditions.length&&!a.targets.length&&!a.cost.length&&!a.creates.length&&!a.ruleModifiers.length&&
    !Object.keys(a.limit).length&&!Object.keys(a.visibility).length&&!Object.keys(a.lifecycle).length&&hasDefaultResponse(a)&&
    a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
/** The initial outside-game Scripture grant must be the authentic, unique
 * native definition-return receipt. This historical fact is not live permission. */
export function nativeCielScriptureGrant(s:GameState,instanceId:string,ownerId:string) {
  const r=s.abilityRuntime,sourceId=ownerId+'-'+CIEL_DOCTRINE_CARD;
  if(!r||!/^definition-return-[1-9][0-9]*$/.test(instanceId))return;
  const cards=s.cards.filter(c=>c.definitionId===CIEL_SCRIPTURE&&c.ownerPlayerId===ownerId);
  const source=cards[0];
  if(cards.length!==1||!source||source.instanceId!==instanceId||source.generatedBy!==sourceId)return;
  const receipts=doEventsOfType(r.events,'card_created').filter(e=>e.type==='card_created'&&e.cardInstanceId===instanceId);
  const receipt=receipts[0];
  return receipts.length===1&&receipt?.sourceCardId===sourceId&&receipt.abilityId===CIEL_DOCTRINE&&receipt.playerId===ownerId&&
    receipt.toZone==='skill'&&receipt.movedCount===1?source:undefined;
}
function cielRosterOwner(s:GameState) {
  const owners=s.players.filter(p=>p.masterCardId==='master.ciel');return owners.length===1?owners[0]:undefined;
}
/** Older non-Session entry points have no earnings ledger. Only opt in for this
 * native roster; official Session receipts and all unrelated states stay intact. */
export function ensureCielRoundVpLedger(s:GameState):void {
  if(s.abilityRuntime&&cielRosterOwner(s)&&s.roundVpCredits===undefined)s.roundVpCredits=[];
}
export function resetCielLegacyRoundVpLedger(s:GameState):void {
  if(s.abilityRuntime&&cielRosterOwner(s))s.roundVpCredits=[];
}
/** Consume only newly committed entries in the same-round actual-earned ledger.
 * The cursor lives in the ordinary persisted usage ledger: no second event store,
 * no retrospective polling, and restore/rollback keeps it with the receipt list. */
export function observeCielRoundVpCredits(s:GameState):void {
  const r=s.abilityRuntime, owner=cielRosterOwner(s), credits=s.roundVpCredits;
  if(!r||!owner||!credits)return;
  const key='ciel.doctrine.receipt-cursor:'+s.round.roundNumber;
  const cursor=r.abilityUsage[key]??0;
  if(!Number.isSafeInteger(cursor)||cursor<0||cursor>credits.length||cursor===credits.length)return;
  r.abilityUsage[key]=credits.length;
  if(owner.status!=='active'||r.preventEffects)return;
  const sourceId=owner.id+'-'+CIEL_DOCTRINE_CARD;
  const native=s.cards.filter(c=>c.definitionId===CIEL_DOCTRINE_CARD&&c.ownerPlayerId===owner.id);
  const source=native[0],def=r.pack.cards[CIEL_DOCTRINE_CARD] as ExecutableCardDefinition|undefined;
  const target=r.pack.cards[CIEL_SCRIPTURE] as ExecutableCardDefinition|undefined;
  const character=r.pack.characters?.[owner.masterCardId];
  if(native.length!==1||!source||source.instanceId!==sourceId||source.controllerPlayerId!==owner.id||source.zone!=='skill'||source.generatedBy||
    !isActiveAbilitySource(s,sourceId)||!isInnateMasterAbilityDefinition(def)||def?.ownerId!==owner.masterCardId||def.initialZone!=='skill'||
    !def.abilities.some(isCielDoctrine)||character?.kind!=='master'||!character.cardIds.includes(CIEL_DOCTRINE_CARD)||!character.cardIds.includes(CIEL_SCRIPTURE)||
    !target||target.ownerId!==owner.masterCardId||target.initialPlacement!=='outside_game'||!isRedSkillCard(target))return;
  const totals=new Map<string,number>();let eligible=false;
  credits.forEach((entry,index)=>{
    const total=(totals.get(entry.playerId)??0)+entry.amount;totals.set(entry.playerId,total);
    if(index>=cursor&&entry.amount>0&&entry.playerId!==owner.id&&total>=7&&s.players.some(p=>p.id===entry.playerId))eligible=true;
  });
  if(!eligible)return;
  const physical=s.cards.filter(c=>c.definitionId===CIEL_SCRIPTURE&&c.ownerPlayerId===owner.id);
  if(physical.length>1||physical[0]?.zone==='skill')return;
  const prior=physical[0];
  if(prior&&!nativeCielScriptureGrant(s,prior.instanceId,owner.id))return;
  const returned=commitOwnedMasterSkillDefinitionReturn(s,owner.id,sourceId,CIEL_DOCTRINE,CIEL_SCRIPTURE,
    (state,id)=>clearTransientCardTransformStateCore(state,id,()=>undefined),owner.id);
  if(returned&&r.cardState[returned])delete r.cardState[returned]!.removeAtRoundEnd;
  // The once-per-game play ledger deliberately remains untouched on the physical card.
}
/** Restore validates receipt cursor bounds and only genuinely granted native Scripture instances. */
export function validCielDoctrineRestore(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const prefix='ciel.doctrine.receipt-cursor:';
  for(const [key,count] of Object.entries(r.abilityUsage)){
    if(!key.startsWith(prefix))continue;
    const round=Number(key.slice(prefix.length));
    if(!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||key!==prefix+round||!Number.isSafeInteger(count)||count<0||
      round===s.round.roundNumber&&(!s.roundVpCredits||count>s.roundVpCredits.length))return false;
  }
  for(const card of s.cards.filter(c=>c.definitionId===CIEL_SCRIPTURE)){
    if(card.generatedBy===card.ownerPlayerId+'-'+CIEL_DOCTRINE_CARD||s.players.some(p=>p.id===card.ownerPlayerId&&p.masterCardId==='master.ciel')) {
      if(!nativeCielScriptureGrant(s,card.instanceId,card.ownerPlayerId))return false;
    }
  }
  return true;
}
import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { RuleNode } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import {appendProcessedKey,doHasProcessedEvent,processedKeysWithPrefix} from '../do-incremental-capture';

export const KIREI_IDENTITY='master.kirei.skill.s1';
export const KIREI_IDENTITY_ABILITY='kirei.identity-two-faces';
export const KIREI_EXECUTOR='master.kirei.skill.executor';
export const KIREI_SUPERVISOR='master.kirei.skill.supervisor';
export const KIREI_EXECUTOR_CONDITION='kirei_executor_identity';
export const KIREI_SUPERVISOR_CONDITION='kirei_supervisor_identity';
export const KIREI_RECON_EFFECT='kirei_supervisor_move_recon';
export const KIREI_ASCENSION='master.kirei.skill.ascension';
export const KIREI_BASIC_POWER='kirei.ascension.executor-basic-power';
export const KIREI_BASIC_MARKER='kirei_executor_basic_power';
export const KIREI_ASCENSION_SUPERVISOR='kirei_ascension_supervisor_identity';
export const KIREI_ASCENSION_EXECUTOR='kirei_ascension_executor_identity';
export const KIREI_IMMUNITY='kirei.ascension.executor-ignore-defeat';
export const KIREI_DEFEAT_COMMITTED='kirei_supervisor_defeat_committed';
export const KIREI_ASCENSION_DEFEAT='kirei.ascension.supervisor-defeat';
export const KIREI_ASCENSION_DEFEAT_EFFECT='kirei_supervisor_release_and_defeat';
export type KireiRole='executor'|'supervisor';

export function kireiRole(state:GameState,actor:string):KireiRole|undefined {
  const runtime=state.abilityRuntime;
  const owner=state.players.find(p=>p.id===actor&&p.masterCardId==='master.kirei'&&p.status==='active');
  if(!runtime||!owner||runtime.preventEffects)return;
  const sources=state.cards.filter(c=>c.instanceId===actor+'-'+KIREI_IDENTITY&&c.definitionId===KIREI_IDENTITY&&
    c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='skill'&&!c.generatedBy);
  if(sources.length!==1||!runtime.pack.characters?.['master.kirei']?.cardIds.includes(KIREI_IDENTITY)||
      !runtime.pack.cards[KIREI_IDENTITY]?.abilities.some(isKireiIdentityAbility)||
      !isActiveAbilitySource(state,sources[0]!.instanceId))return;
  if(!owner.servantCardId)return 'executor';
  const character=runtime.pack.characters?.[owner.servantCardId];
  if(character?.kind!=='servant'&&runtime.pack.servantPackage?.id!==owner.servantCardId)return;
  return runtime.revealedServants.includes(actor)?'executor':'supervisor';
}

export function isKireiRoleCondition(condition:RuleNode,cardId:string,abilityId:string|undefined):boolean {
  if(Object.keys(condition).length!==1)return false;
  return condition.type===KIREI_EXECUTOR_CONDITION&&cardId===KIREI_EXECUTOR&&abilityId==='kirei.executor-power' ||
    condition.type===KIREI_SUPERVISOR_CONDITION&&cardId===KIREI_SUPERVISOR&&abilityId==='kirei.supervisor-recon';
}

export function nativeKireiRoleCondition(state:GameState,actor:string,sourceId:string,abilityId:string,condition:RuleNode):boolean {
  const source=state.cards.find(c=>c.instanceId===sourceId);
  if(!source||source.ownerPlayerId!==actor||source.controllerPlayerId!==actor||source.generatedBy||source.zone!=='skill'||
    source.instanceId!==actor+'-'+source.definitionId||!isActiveAbilitySource(state,sourceId))return false;
  const pack=state.abilityRuntime?.pack;
  const role=kireiRole(state,actor);
  const ability=pack?.cards[source.definitionId]?.abilities.find(a=>a.id===abilityId);
  if(!isKireiRoleAction(ability,source.definitionId)||!pack?.characters?.['master.kirei']?.cardIds.includes(source.definitionId)||
    !isKireiRoleCondition(condition,source.definitionId,abilityId))return false;
  return condition.type===(role==='executor'?KIREI_EXECUTOR_CONDITION:role==='supervisor'?KIREI_SUPERVISOR_CONDITION:undefined);
}

export function isKireiBasicPower(ability:unknown):boolean {
  if(!ability||typeof ability!=='object')return false;
  const a=ability as RuleNode;
  const activation=a.activation as RuleNode|undefined;
  const execution=a.execution as RuleNode|undefined;
  const effects=Array.isArray(a.effects)?a.effects:[];
  return a.id===KIREI_BASIC_POWER&&a.kind==='passive'&&activation?.trigger==='while_active'&&
    Object.keys(activation).length===1&&execution?.mode==='automatic'&&effects.length===1&&
    effects[0]?.type===KIREI_BASIC_MARKER&&Object.keys(effects[0]).length===1&&
    ['conditions','targets','cost','ruleModifiers','creates'].every(key=>a[key]===undefined||Array.isArray(a[key])&&(a[key] as unknown[]).length===0);
}
export function isKireiSupervisorDefeat(ability:unknown):boolean {
  if(!ability||typeof ability!=='object')return false;
  const a=ability as RuleNode;
  const activation=a.activation as RuleNode|undefined, execution=a.execution as RuleNode|undefined;
  const effects=Array.isArray(a.effects)?a.effects:[], conditions=Array.isArray(a.conditions)?a.conditions:[];
  const targets=Array.isArray(a.targets)?a.targets:[], target=targets[0] as RuleNode|undefined, count=target?.count as RuleNode|undefined;
  const limit=a.limit as RuleNode|undefined;
  return a.id===KIREI_ASCENSION_DEFEAT&&a.kind==='phase_action'&&
    activation?.phase==='combat'&&activation.opens==='controller_combat_action_window'&&activation.requiresSourceState==='active'&&Object.keys(activation).length===3&&
    execution?.mode==='automatic'&&effects.length===1&&effects[0]?.type===KIREI_ASCENSION_DEFEAT_EFFECT&&effects[0]?.targetRef==='opponent'&&Object.keys(effects[0]).length===2&&
    conditions.length===1&&conditions[0]?.type===KIREI_ASCENSION_SUPERVISOR&&Object.keys(conditions[0]).length===1&&
    targets.length===1&&target?.id==='opponent'&&target.type==='player'&&target.selector==='engaged_opponents_same_battlefield'&&count?.min===1&&count?.max===1&&Object.keys(count).length===2&&
    limit?.type==='per_round'&&limit.scope==='this_card'&&limit.uses===1&&
    ['cost','ruleModifiers','creates'].every(key=>a[key]===undefined||Array.isArray(a[key])&&(a[key] as unknown[]).length===0);
}
export function isKireiExecutorImmunity(ability:unknown):boolean {
  if(!ability||typeof ability!=='object')return false;
  const a=ability as RuleNode, activation=a.activation as RuleNode|undefined, execution=a.execution as RuleNode|undefined;
  const conditions=Array.isArray(a.conditions)?a.conditions:[], mods=Array.isArray(a.ruleModifiers)?a.ruleModifiers:[];
  const m=mods[0] as RuleNode|undefined, scope=m?.scope as RuleNode|undefined;
  return a.id===KIREI_IMMUNITY&&a.kind==='passive'&&activation?.trigger==='while_active'&&Object.keys(activation).length===1&&execution?.mode==='automatic'&&
    conditions.length===1&&conditions[0]?.type===KIREI_ASCENSION_EXECUTOR&&Object.keys(conditions[0]).length===1&&
    mods.length===1&&m?.rule==='immune_to_defeat'&&m.operation==='add'&&scope?.subject==='controller'&&Object.keys(scope).length===1&&
    (a.lifecycle as RuleNode|undefined)?.duration==='while_card_active'&&
    ['effects','targets','cost','creates'].every(key=>a[key]===undefined||Array.isArray(a[key])&&(a[key] as unknown[]).length===0);
}
export const KIREI_INTEL='kirei.supervisor-class-intel';
export const KIREI_INTEL_RECEIPT='kirei_private_class_granted';
const INTEL_SEEN='kirei-private-class:seen:';
const INTEL_PROOF='kirei-private-class:proof:';
const seenKey=(owner:string,target:string)=>INTEL_SEEN+JSON.stringify([owner,target]);
const proofKey=(owner:string,target:string,source:string,trigger:string,round:number,className:string)=>
  INTEL_PROOF+JSON.stringify([owner,target,source,trigger,round,className]);
export function isKireiIntelAbility(value:unknown):boolean {
  if(!value||typeof value!=='object')return false;
  const a=value as RuleNode, activation=a.activation as RuleNode|undefined, execution=a.execution as RuleNode|undefined;
  return a.id===KIREI_INTEL&&a.kind==='passive'&&activation?.trigger==='while_active'&&Object.keys(activation).length===1&&execution?.mode==='automatic'&&
    ['conditions','targets','effects','cost','creates','ruleModifiers'].every(key=>a[key]===undefined||Array.isArray(a[key])&&(a[key] as unknown[]).length===0);
}
function legalIntelClass(s:GameState,name:string):boolean {
  const pack=s.abilityRuntime?.pack;
  return !!pack&&(pack.servantPackage?.class===name||Object.values(pack.characters??{}).some(c=>c.kind==='servant'&&c.class===name));
}
function supervisorDefinition(s:GameState,actor:string) {
  const pack=s.abilityRuntime?.pack;
  const physical=s.cards.find(c=>c.instanceId===actor+'-'+KIREI_SUPERVISOR&&c.definitionId===KIREI_SUPERVISOR&&
    c.ownerPlayerId===actor&&!c.generatedBy);
  const d=physical&&pack?.cards[physical.definitionId];
  return physical&&pack?.characters?.['master.kirei']?.cardIds.includes(physical.definitionId)&&d?.abilities.some(isKireiIntelAbility)?physical:undefined;
}
export function recordKireiClassIntel(s:GameState,trigger:string,classFor:(actor:string)=>string|undefined,unblocked:(source:string)=>boolean):void {
  const r=s.abilityRuntime;
  const owners=s.players.filter(p=>p.masterCardId==='master.kirei'&&p.status==='active');
  if(!r||!owners.length||!doHasProcessedEvent(r.processedEvents,trigger))return;
  for(const owner of owners){
    if(kireiRole(s,owner.id)!=='supervisor')continue;
    const unknown=s.players.filter(target=>target.id!==owner.id&&target.status==='active'&&!!target.servantCardId&&
      !doHasProcessedEvent(r.processedEvents,seenKey(owner.id,target.id)));
    if(!unknown.length)continue;
    const source=supervisorDefinition(s,owner.id);
    if(!source||!isActiveAbilitySource(s,source.instanceId)||!unblocked(source.instanceId))continue;
    for(const target of unknown){
      const className=classFor(target.id);
      if(!className||!legalIntelClass(s,className))continue;
      appendProcessedKey(r.processedEvents,seenKey(owner.id,target.id));
      appendProcessedKey(r.processedEvents,proofKey(owner.id,target.id,source.instanceId,trigger,s.round.roundNumber,className));
      r.events.push({type:KIREI_INTEL_RECEIPT,playerId:target.id,controllerId:owner.id,sourceCardId:source.instanceId,
        abilityId:KIREI_INTEL,triggerEventId:trigger,visibility:owner.id,details:{className,round:String(s.round.roundNumber)}});
    }
  }
}
export function knownKireiClassByPlayer(s:GameState,viewer:string|undefined):Record<string,{className:string;firstKnownRound:number}>|undefined {
  if(!s.players.some(p=>p.id===viewer&&p.masterCardId==='master.kirei'))return;
  const pairs=(s.abilityRuntime?.events??[]).filter(e=>e.type===KIREI_INTEL_RECEIPT&&e.controllerId===viewer&&e.visibility===viewer&&e.playerId).map(e=>
    [e.playerId!,{className:e.details!.className!,firstKnownRound:Number(e.details!.round)}] as const);
  return pairs.length?Object.fromEntries(pairs):undefined;
}
export function validKireiIntel(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const keys=new Set<string>();
  for(const e of r.events){
    if(e.type!==KIREI_INTEL_RECEIPT)continue;
    const allowed=['type','playerId','controllerId','sourceCardId','abilityId','triggerEventId','visibility','details'];
    if(Object.keys(e).length!==allowed.length||Object.keys(e).some(k=>!allowed.includes(k))||
      !e.controllerId||!e.playerId||e.playerId===e.controllerId||e.visibility!==e.controllerId||e.abilityId!==KIREI_INTEL||
      !e.triggerEventId||!s.players.some(p=>p.id===e.controllerId&&p.masterCardId==='master.kirei')||
      !s.players.some(p=>p.id===e.playerId)||supervisorDefinition(s,e.controllerId)?.instanceId!==e.sourceCardId||
      !e.details||Object.keys(e.details).length!==2||
      typeof e.details.className!=='string'||!legalIntelClass(s,e.details.className)||typeof e.details.round!=='string')return false;
    const round=Number(e.details.round);
    if(!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||String(round)!==e.details.round)return false;
    const seen=seenKey(e.controllerId,e.playerId),proof=proofKey(e.controllerId,e.playerId,e.sourceCardId!,e.triggerEventId,round,e.details.className);
    if(keys.has(seen)||!doHasProcessedEvent(r.processedEvents,seen)||!doHasProcessedEvent(r.processedEvents,proof)||
      (round===s.round.roundNumber&&!doHasProcessedEvent(r.processedEvents,e.triggerEventId)))return false;
    keys.add(seen);keys.add(proof);
  }
  const all=[...processedKeysWithPrefix(r.processedEvents,INTEL_SEEN),...processedKeysWithPrefix(r.processedEvents,INTEL_PROOF)];
  return all.length===keys.size&&all.every(k=>keys.has(k));
}
/** A historical grant remains evidence after concealment or source departure;
 * live consumers separately require current role and active source state. */
export function isHistoricalKireiAscension(s:GameState,owner:string,c:CardInstance):boolean {
  const r=s.abilityRuntime;
  return !!r && c.definitionId===KIREI_ASCENSION&&c.instanceId==='master-ascension:'+owner+':'+KIREI_ASCENSION&&
    c.ownerPlayerId===owner&&c.controllerPlayerId===owner&&!!c.generatedBy&&
    s.players.some(p=>p.id===owner&&p.masterCardId==='master.kirei')&&
    r.pack.cards[c.definitionId]?.initialPlacement==='outside_game'&&
    s.cards.some(provider=>provider.instanceId===c.generatedBy&&provider.definitionId==='servant.shakespeare.skill.sc-shakespeare-2'&&provider.ownerPlayerId===owner)&&
    r.events.some(e=>e.type==='card_created'&&e.cardInstanceId===c.instanceId&&e.playerId===owner&&e.sourceCardId===c.generatedBy&&e.abilityId==='sc-shakespeare-2.role-reversal');
}
export function isKireiRoleAction(value:unknown,cardId:string):boolean {
  if(!value||typeof value!=='object')return false;
  const a=value as RuleNode,activation=a.activation as RuleNode|undefined,execution=a.execution as RuleNode|undefined;
  const conditions=Array.isArray(a.conditions)?a.conditions:[],effects=Array.isArray(a.effects)?a.effects:[],cost=Array.isArray(a.cost)?a.cost:[];
  const limit=a.limit as RuleNode|undefined;
  if(a.kind!=='phase_action'||execution?.mode!=='automatic'||activation?.requiresSourceState!=='active'||
    conditions.length!==1||!isKireiRoleCondition(conditions[0],cardId,typeof a.id==='string'?a.id:undefined)||
    limit?.type!=='per_round'||limit.scope!=='this_card'||limit.uses!==1||
    ['targets','ruleModifiers','creates'].some(key=>a[key]!==undefined&&(!Array.isArray(a[key])||(a[key] as unknown[]).length)))return false;
  if(cardId===KIREI_SUPERVISOR)return activation.phase==='action'&&activation.opens==='controller_action_window'&&
    effects.length===1&&effects[0]?.type===KIREI_RECON_EFFECT&&Object.keys(effects[0]).length===1&&
    cost.length===1&&cost[0]?.type==='pay_mana'&&cost[0]?.amount===2&&Object.keys(cost[0]).length===2;
  const modifier=effects[0]?.modifier as RuleNode|undefined,scope=modifier?.scope as RuleNode|undefined;
  return cardId===KIREI_EXECUTOR&&activation.phase==='combat'&&activation.opens==='controller_combat_action_window'&&
    cost.length===0&&effects.length===1&&effects[0]?.type==='create_modifier'&&modifier?.type==='power_bonus'&&
    modifier.aggregate==='total'&&modifier.duration==='this_round'&&modifier.amount===2&&scope?.subject==='controller';
}
export function isKireiIdentityAbility(value:unknown):boolean {
  if(!value||typeof value!=='object')return false;
  const a=value as RuleNode,activation=a.activation as RuleNode|undefined,execution=a.execution as RuleNode|undefined;
  return a.id===KIREI_IDENTITY_ABILITY&&a.kind==='passive'&&activation?.trigger==='while_active'&&
    Object.keys(activation).length===1&&execution?.mode==='automatic'&&
    ['conditions','targets','effects','cost','ruleModifiers','creates'].every(key=>a[key]===undefined||Array.isArray(a[key])&&(a[key] as unknown[]).length===0);
}
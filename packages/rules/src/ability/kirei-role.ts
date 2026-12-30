import type { GameState } from '../schema/game';
import type { RuleNode } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';

export const KIREI_EXECUTOR='master.kirei.skill.executor';
export const KIREI_SUPERVISOR='master.kirei.skill.supervisor';
export const KIREI_EXECUTOR_CONDITION='kirei_executor_identity';
export const KIREI_SUPERVISOR_CONDITION='kirei_supervisor_identity';
export const KIREI_RECON_EFFECT='kirei_supervisor_move_recon';
export const KIREI_ASCENSION='master.kirei.skill.ascension';
export const KIREI_BASIC_POWER='kirei.ascension.executor-basic-power';
export const KIREI_BASIC_MARKER='kirei_executor_basic_power';
export type KireiRole='executor'|'supervisor';

export function kireiRole(state:GameState,actor:string):KireiRole|undefined {
  const runtime=state.abilityRuntime;
  const owner=state.players.find(p=>p.id===actor&&p.masterCardId==='master.kirei'&&p.status==='active');
  if(!runtime||!owner||runtime.preventEffects)return;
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
  if(!pack?.characters?.['master.kirei']?.cardIds.includes(source.definitionId)||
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
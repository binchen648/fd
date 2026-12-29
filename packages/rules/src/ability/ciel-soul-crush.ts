import type { AuthoringAbility } from './types';
import { exactKeys, hasDefaultResponse } from './native-master-contracts';

export const CIEL_SCRIPTURE='master.ciel.skill.s3';
export const CIEL_SOUL_CRUSH='ciel.soul-crush';
export const CIEL_GRANTED_SOUL_CRUSH='ciel.ascension.granted-soul-crush';
export const SOUL_CRUSH_EFFECT='suppress_situation_benefits_next_round';

export function containsSoulCrush(value:unknown):boolean {
  if(Array.isArray(value))return value.some(containsSoulCrush);
  if(!value||typeof value!=='object')return false;
  const row=value as Record<string,unknown>;
  return row.id===CIEL_SOUL_CRUSH||row.id===CIEL_GRANTED_SOUL_CRUSH||row.type===SOUL_CRUSH_EFFECT||Object.values(row).some(containsSoulCrush);
}
function exactSoulCrush(a:AuthoringAbility,id:string):boolean {
  return a.id===id&&a.kind==='phase_action'&&exactKeys(a.activation,['phase','opens','requiresSourceState'])&&
    a.activation.phase==='combat'&&a.activation.opens==='controller_combat_action_window'&&a.activation.requiresSourceState==='active'&&
    !a.conditions.length&&!a.targets.length&&!a.cost.length&&!a.creates.length&&!a.ruleModifiers.length&&!a.bindings?.length&&
    !a.sourceEligibility&&!Object.keys(a.lifecycle).length&&!Object.keys(a.visibility).length&&hasDefaultResponse(a)&&
    exactKeys(a.limit,['type','uses','scope'])&&a.limit.type==='per_round'&&a.limit.uses===1&&a.limit.scope==='this_card'&&
    a.effects.length===1&&exactKeys(a.effects[0],['type'])&&a.effects[0]?.type===SOUL_CRUSH_EFFECT&&
    a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
export function isAcceptedCielSoulCrush(a:AuthoringAbility,definitionId:string|undefined):boolean {
  return definitionId===CIEL_SCRIPTURE&&exactSoulCrush(a,CIEL_SOUL_CRUSH);
}
export function isGrantedCielSoulCrush(a:AuthoringAbility):boolean {return exactSoulCrush(a,CIEL_GRANTED_SOUL_CRUSH);}
export function grantedCielSoulCrushAbility():AuthoringAbility {
  return {id:CIEL_GRANTED_SOUL_CRUSH,kind:'phase_action',printedClause:'粉碎灵魂-战斗阶段：你的交战对手若未控制【幸运】，其下回合无法从局势牌获得魔力和威力加成。',
    activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},conditions:[],targets:[],cost:[],
    effects:[{type:SOUL_CRUSH_EFFECT}],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},
    limit:{type:'per_round',uses:1,scope:'this_card'},visibility:{},execution:{mode:'automatic',allowedOperations:[]}};
}

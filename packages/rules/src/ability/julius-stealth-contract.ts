import type { AuthoringAbility } from './types';
export const JULIUS_ASCENSION='master.julius.skill.ascension';
export const JULIUS_DELAY='julius.black-scorpion-delay';
export const JULIUS_DELAY_EFFECT='julius_defer_to_own_battle';

function exactKeys(n:unknown,keys:string[]):boolean {
 return !!n&&typeof n==='object'&&!Array.isArray(n)&&Object.keys(n).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(n,k));
}
export function isJuliusDelayCandidate(a:AuthoringAbility):boolean {
 return a.id===JULIUS_DELAY||a.effects.some(e=>e.type===JULIUS_DELAY_EFFECT);
}
export function isJuliusDelayAbility(a:AuthoringAbility,definitionId:string):boolean {
 return definitionId===JULIUS_ASCENSION&&a.id===JULIUS_DELAY&&a.kind==='phase_action'&&
 exactKeys(a.activation,['phase','opens'])&&a.activation.phase==='action'&&a.activation.opens==='controller_action_window'&&
 a.cost.length===1&&exactKeys(a.cost[0],['type','amount'])&&a.cost[0]!.type==='pay_mana'&&a.cost[0]!.amount===2&&
 a.effects.length===1&&exactKeys(a.effects[0],['type'])&&a.effects[0]!.type===JULIUS_DELAY_EFFECT&&
 !a.conditions.length&&!a.targets.length&&!a.ruleModifiers.length&&!a.creates.length&&Object.keys(a.lifecycle).length===0&&
 Object.keys(a.limit).length===0&&Object.keys(a.visibility).length===0&&a.execution.mode==='automatic'&&
 !(a.execution.allowedOperations?.length)&&a.bindings===undefined&&a.sourceEligibility===undefined;
}

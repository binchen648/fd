import type { AuthoringAbility, ExecutableCardDefinition } from './types';
import { sameOwnerDeckGrantValue as exact } from './owner-deck-grant';
import { isInnateMasterAbilityDefinition } from './native-master-contracts';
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
 Object.keys(a.limit).length===0&&Object.keys(a.visibility).length===0&&exact(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'})&&
 exact(a.execution,{mode:'automatic',allowedOperations:[]})&&a.bindings===undefined&&a.sourceEligibility===undefined;
}

export const JULIUS_STEALTH_CARD='master.julius.skill.s1';
export const JULIUS_STEALTH='julius.stealth';
export const JULIUS_WORKSHOP='julius.black-scorpion-workshop';
export const JULIUS_STEALTH_EFFECT='julius_stealth_defer_advance';
export const JULIUS_WORKSHOP_EFFECT='julius_stealth_workshop';

export function isJuliusPassiveCandidate(a:AuthoringAbility):boolean {
 return [JULIUS_STEALTH,JULIUS_WORKSHOP].includes(a.id)||a.effects.some(e=>e.type===JULIUS_STEALTH_EFFECT||e.type===JULIUS_WORKSHOP_EFFECT);
}

function exactJuliusPassive(a:AuthoringAbility,definitionId:string,cardId:string,id:string,effect:string):boolean {
 return definitionId===cardId&&a.id===id&&a.kind==='passive'&&
 exactKeys(a.activation,['trigger'])&&a.activation.trigger==='while_active'&&
 a.effects.length===1&&exactKeys(a.effects[0],['type'])&&a.effects[0]!.type===effect&&
 !a.cost.length&&!a.conditions.length&&!a.targets.length&&!a.ruleModifiers.length&&!a.creates.length&&
 Object.keys(a.lifecycle).length===0&&Object.keys(a.limit).length===0&&Object.keys(a.visibility).length===0&&
 exact(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'})&&
 exact(a.execution,{mode:'automatic',allowedOperations:[]})&&a.bindings===undefined&&a.sourceEligibility===undefined;
}

export function isJuliusStealthAbility(a:AuthoringAbility,definitionId:string):boolean {
 return exactJuliusPassive(a,definitionId,JULIUS_STEALTH_CARD,JULIUS_STEALTH,JULIUS_STEALTH_EFFECT);
}
export function isJuliusWorkshopAbility(a:AuthoringAbility,definitionId:string):boolean {
 return exactJuliusPassive(a,definitionId,JULIUS_ASCENSION,JULIUS_WORKSHOP,JULIUS_WORKSHOP_EFFECT);
}

export function isJuliusStealthDefinition(d:ExecutableCardDefinition|undefined):boolean {
 return !!d&&d.id===JULIUS_STEALTH_CARD&&d.ownerId==='master.julius'&&isInnateMasterAbilityDefinition(d)&&
 d.initialZone==='skill'&&d.initialPlacement===undefined&&d.ascensionSkill!==true&&d.additionalPlay!==true&&
 !d.playRequirements.length&&d.abilities.length===1&&isJuliusStealthAbility(d.abilities[0]!,d.id);
}
export function isJuliusBlackScorpionDefinition(d:ExecutableCardDefinition|undefined):boolean {
 return !!d&&d.id===JULIUS_ASCENSION&&d.ownerId==='master.julius'&&isInnateMasterAbilityDefinition(d)&&
 d.initialPlacement==='outside_game'&&d.ascensionSkill===true&&d.additionalPlay!==true&&
 !d.playRequirements.length&&d.abilities.length===2&&
 d.abilities.filter(a=>isJuliusWorkshopAbility(a,d.id)).length===1&&
 d.abilities.filter(a=>isJuliusDelayAbility(a,d.id)).length===1;
}

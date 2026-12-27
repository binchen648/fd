import type { AuthoringAbility, ExecutableCardDefinition } from './types';
import { isRedSkillCard } from './skill-copy-stance';

export function exactKeys(value: unknown, keys: readonly string[]): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(value, k));
}
export function hasDefaultResponse(a: AuthoringAbility): boolean {
  return Object.keys(a.responseWindow).every(k =>
    k === 'order' && a.responseWindow.order === 'turn_order' ||
    k === 'passBehavior' && a.responseWindow.passBehavior === 'decline_this_window');
}

/** Static executable-definition contract, not a live source eligibility decision.
 * The whole envelope is checked independently from isActiveAbilitySource at the runtime consumer. */
function matchesDefinitionFields(definition:ExecutableCardDefinition, expected:Partial<ExecutableCardDefinition>):boolean {
  return Object.entries(expected).every(([key,value])=>definition[key as keyof ExecutableCardDefinition]===value);
}
export function isInnateMasterAbilityDefinition(definition:ExecutableCardDefinition|undefined):boolean {
  return !!definition && !isRedSkillCard(definition) &&
    matchesDefinitionFields(definition,{cardType:'master_skill',playKind:'ability_only',mode:'automatic'});
}

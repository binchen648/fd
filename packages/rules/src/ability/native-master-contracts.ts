import type { AuthoringAbility, AuthoringCard, ExecutableCardDefinition } from './types';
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
function matchesDefinitionFields<T extends object>(definition:T, expected:Partial<T>):boolean {
  return Object.entries(expected).every(([key,value])=>definition[key as keyof T]===value);
}
export function isInnateMasterAbilityDefinition(definition:ExecutableCardDefinition|undefined):boolean {
  return !!definition && !Boolean(isRedSkillCard(definition)) &&
    matchesDefinitionFields(definition,{cardType:'master_skill',playKind:'ability_only',mode:'automatic'});
}
/** The raw authoring stage has no compiled playKind. Qualify the static innate envelope
 * through the same red-back classifier, then require precisely the authored timing shape.
 * Live eligibility still belongs to isActiveAbilitySource at the consumer. */
export function isInnateMasterAbilityAuthoringCard(definition:AuthoringCard|undefined):boolean {
  return !!definition && !Boolean(isRedSkillCard(definition)) &&
    matchesDefinitionFields(definition,{cardType:'master_skill'}) &&
    exactKeys(definition.playTiming,['mode']) && matchesDefinitionFields(definition.playTiming,{mode:'ability_only'});
}

/** Static authored red-back master skill identity (not live play permission).
 * Keep the common red-back classification and the exact master card type.
 * Runtime callers must still use the shared active-source and play gates. */
export function isRedMasterSkillAuthoringCard(definition:AuthoringCard|undefined):boolean {
  return !!definition && isRedSkillCard(definition) && matchesDefinitionFields(definition,{cardType:'master_skill'});
}

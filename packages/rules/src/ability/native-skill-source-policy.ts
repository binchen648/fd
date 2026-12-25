import type { AuthoringAbility, AuthoringCard, ExecutableCardDefinition } from './types';
import { sha256Hex } from './portable-sha256';
import { LEGACY_NATIVE_SKILL_SOURCE_POLICIES } from './native-skill-source-policy-legacy';

export type NativeSkillSourceEligibility = { kind: 'native_skill_or_active' };

export function isNativeSkillSourceEligibility(value: unknown): value is NativeSkillSourceEligibility {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === 1 && (value as {kind?:unknown}).kind === 'native_skill_or_active';
}

/** The field describes an authored source qualification, not a new trigger,
 * phase, permission to ignore active, or permission to use a prohibited card. */
export function validNativeSkillSourceEligibility(cardType: string, ability: AuthoringAbility): boolean {
  const activation=ability.activation;
  const phaseUse=(ability.kind==='phase_action' || ability.kind==='passive') &&
    ['preparation','advance','action','combat'].includes(String(activation.phase)) &&
    ['controller_action_window','controller_combat_action_window'].includes(String(activation.opens));
  const eventUse=['forced_trigger','optional_trigger'].includes(ability.kind) && typeof activation.trigger==='string';
  return isNativeSkillSourceEligibility(ability.sourceEligibility) &&
    ['servant_skill','master_skill'].includes(cardType) && ability.execution.mode==='automatic' &&
    activation.requiresSourceState===undefined && (phaseUse || eventUse);
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical((value as Record<string,unknown>)[key])]));
}
export function nativeSkillAbilityFingerprint(ability: AuthoringAbility): string {
  return sha256Hex(JSON.stringify(canonical(ability)));
}
const legacy = new Map(LEGACY_NATIVE_SKILL_SOURCE_POLICIES.map(([id,owner,ability,hash])=>[`${id}:${ability}`,{owner,hash}]));

/** Existing embedded executable cards are signed and identity-verified before
 * restore. Missing policy is supported only by the exact historical ability
 * fingerprint plus its original definition/owner, never by printed text. */
export function hasNativeSkillSourceEligibility(definition: AuthoringCard|undefined, ability: AuthoringAbility, executable: boolean): boolean {
  if (!definition || !definition.abilities.includes(ability)) return false;
  if (ability.sourceEligibility!==undefined) return validNativeSkillSourceEligibility(definition.cardType,ability);
  if (!executable) return false;
  const row=legacy.get(`${definition.id}:${ability.id}`);
  if (!row || (definition as ExecutableCardDefinition).ownerId!==row.owner) return false;
  return nativeSkillAbilityFingerprint(ability)===row.hash;
}

import type { GameState } from '../schema/game';
import { hasRequiredAdditionalPlayMarker } from '../ability/required-additional-play';

/**
 * Card Zone/source-state policy for source-bound runtime consumers.
 *
 * Canonical basis: FD-Game-Rules-Final 11.1, 11.3 and 11.4. Card Zone owns
 * whether an authoritative card instance is still an active source; consumers
 * such as Lifecycle only ask this policy and do not duplicate the zone rules.
 */
export const ACTIVE_CARD_SOURCE_VALIDITY_POLICY_ID = 'fd.card-zone.active-card-source.v1';

export interface CardSourceValidityInput {
  policyId: string;
  sourceCardInstanceId: string;
  sourceAbilityId: string;
  controllerPlayerId: string;
  sourceDefinitionIdAtInstall: string;
}

export interface CardSourceValidityResult {
  supported: boolean;
  valid: boolean;
  reason?:
    | 'unknown_policy'
    | 'missing_source'
    | 'controller_changed'
    | 'definition_changed'
    | 'ability_missing'
    | 'inactive_source';
}

/** Canonical Card Zone predicate for whether a physical card is an active source. */
export function isActiveCardSource(state: GameState, cardInstanceId: string): boolean {
  const source = state.cards.find((card) => card.instanceId === cardInstanceId);
  const sourceState = state.abilityRuntime?.cardState[cardInstanceId];
  return !!source && (source.zone === 'field' || source.zone === 'attack_area') && sourceState?.active === true && sourceState.faceDown !== true;
}

/** Exact physical face-state fact, including signed records outside active play.
 * Not an active-source predicate and never a grant to inspect a private face.
 * Missing runtime state cannot satisfy either explicit orientation. */
export function physicalCardFaceStateMatches(state: GameState, cardInstanceId: string, expectedFaceDown: boolean): boolean {
  return state.abilityRuntime?.cardState[cardInstanceId]?.faceDown === expectedFaceDown;
}
type MasterSkillSourceDefinition = {
  cardType?: string;
  ownerId?: string;
  playKind?: string;
  destinationZone?: string;
  playTiming?: { mode?: string; phase?: string; role?: string };
};

/**
 * Playable master skills (attacks or field-deployed supports) must enter
 * `attack_area`/`field` as active physical sources instead of inheriting
 * innate skill-zone eligibility.
 */
function requiresPhysicalPlayToActivate(definition: Parameters<typeof hasRequiredAdditionalPlayMarker>[0]): boolean {
  if (hasRequiredAdditionalPlayMarker(definition)) return true;
  const typed = definition as MasterSkillSourceDefinition | undefined;
  if (!typed) return false;
  if (typed.playKind === 'attack' || typed.playKind === 'support') return true;
  if (typed.destinationZone === 'attack_area') return true;
  const timing = typed.playTiming;
  return timing?.mode === 'attack' || timing?.role === 'regular_attack' || typeof timing?.phase === 'string';
}

/** Rule 11.1: an owned master ability in its skill zone needs no ordinary play. */
export function isActiveAbilitySource(
  state: GameState,
  cardInstanceId: string,
  options?: { allowPlayableSkillZonePassive?: boolean },
): boolean {
  if (isActiveCardSource(state, cardInstanceId)) return true;
  const source = state.cards.find(card => card.instanceId === cardInstanceId);
  if (!source || source.zone !== 'skill' || source.ownerPlayerId !== source.controllerPlayerId ||
      state.abilityRuntime?.cardState[cardInstanceId]?.faceDown === true) return false;
  const owner = state.players.find(player => player.id === source.controllerPlayerId && player.status === 'active');
  const definition = state.abilityRuntime?.pack.cards[source.definitionId];
  // A playable master skill (attack or field support) is not an innate skill-zone source
  // unless an explicit mixed-card passive consumer opts into skill-zone passive eligibility.
  if (definition?.cardType === 'master_skill' && !options?.allowPlayableSkillZonePassive && requiresPhysicalPlayToActivate(definition)) return false;
  // Authoring-only fixtures loaded directly have no executable ownerId; their
  // canonical definition id still binds the skill to its owning master.
  const ownerId = (definition as { ownerId?: string } | undefined)?.ownerId ?? (source.definitionId.startsWith(`${owner?.masterCardId ?? ''}.skill.`) ? owner?.masterCardId : undefined);
  return !!owner && definition?.cardType === 'master_skill' && ownerId === owner.masterCardId;
}

export function evaluateCardSourceValidity(state: GameState, input: CardSourceValidityInput): CardSourceValidityResult {
  if (input.policyId !== ACTIVE_CARD_SOURCE_VALIDITY_POLICY_ID) {
    return { supported: false, valid: false, reason: 'unknown_policy' };
  }

  const source = state.cards.find((card) => card.instanceId === input.sourceCardInstanceId);
  if (!source) return { supported: true, valid: false, reason: 'missing_source' };
  if (source.controllerPlayerId !== input.controllerPlayerId) {
    return { supported: true, valid: false, reason: 'controller_changed' };
  }
  if (source.definitionId !== input.sourceDefinitionIdAtInstall) {
    return { supported: true, valid: false, reason: 'definition_changed' };
  }

  const runtime = state.abilityRuntime;
  const abilityStillExists = runtime?.pack.cards[source.definitionId]?.abilities.some(
    (ability) => ability.id === input.sourceAbilityId,
  ) ?? false;
  if (!abilityStillExists) return { supported: true, valid: false, reason: 'ability_missing' };

  const valid = isActiveCardSource(state, source.instanceId);
  return valid
    ? { supported: true, valid: true }
    : { supported: true, valid: false, reason: 'inactive_source' };
}

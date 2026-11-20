import type { GameState } from '../schema/game';
import type { AuthoringAbility, RuleNode } from './types';

export const GRANTED_BASIC_DOUBLE_REMOVE_ABILITY_ID = 'granted-basic-double-base-remove-after-battle';

function exactKeys(value: RuleNode, allowed: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === allowed.length && keys.every((key) => allowed.includes(key));
}

export function isSourceRevealedCondition(value: RuleNode): boolean {
  return value.type === 'source_revealed' && exactKeys(value, ['type']);
}

export function isGrantBasicDoubleRemoveEffect(value: RuleNode): boolean {
  return value.type === 'grant_controller_basic_attack_double_base_remove_action_while_source_revealed' &&
    value.manaCost === 2 && value.basePowerMultiplier === 2 && value.removeAfter === 'after_battle_ended' &&
    exactKeys(value, ['type', 'manaCost', 'basePowerMultiplier', 'removeAfter']);
}

export function isConditionalAttributeGrantEffect(value: RuleNode): boolean {
  return value.type === 'gain_attribute_if_owned_definition_revealed' &&
    typeof value.definitionId === 'string' && value.definitionId.length > 0 &&
    ['力量', '迅捷', '魔术', '特殊', '宝具'].includes(String(value.attribute)) &&
    exactKeys(value, ['type', 'definitionId', 'attribute']);
}

export function isGainManaEqualSelectedPaidCostEffect(value: RuleNode): boolean {
  return value.type === 'gain_mana_equal_selected_card_paid_cost' && typeof value.target === 'string' && value.target.length > 0 &&
    exactKeys(value, ['type', 'target']);
}

export function isEventBattleOpponentAttackConstraint(value: RuleNode): boolean {
  return value.type === 'controlled_by_event_battle_opponent_at_controller_location' && exactKeys(value, ['type']);
}

export function isGrantedBasicDoubleRemoveEffect(value: RuleNode): boolean {
  return value.type === 'double_source_base_power_and_remove_after_battle' &&
    value.basePowerMultiplier === 2 && value.removeAfter === 'after_battle_ended' &&
    exactKeys(value, ['type', 'basePowerMultiplier', 'removeAfter']);
}

function emptyRuleNode(value: RuleNode): boolean { return Object.keys(value).length === 0; }

function isExactPassiveDerivedMarkerShell(ability: AuthoringAbility): boolean {
  return ability.kind === 'passive' && ability.execution.mode === 'automatic' &&
    ability.execution.allowedOperations.length === 0 && emptyRuleNode(ability.activation) &&
    ability.conditions.length === 0 && ability.targets.length === 0 && ability.cost.length === 0 &&
    ability.ruleModifiers.length === 0 && ability.creates.length === 0 && emptyRuleNode(ability.lifecycle) &&
    emptyRuleNode(ability.limit) && emptyRuleNode(ability.visibility) &&
    Object.keys(ability.responseWindow).length === 2 && ability.responseWindow.order === 'turn_order' &&
    ability.responseWindow.passBehavior === 'decline_this_window';
}

export function isAcceptedRevealedBasicGrantMarkerAbility(ability: AuthoringAbility): boolean {
  return isExactPassiveDerivedMarkerShell(ability) && ability.effects.length === 1 &&
    isGrantBasicDoubleRemoveEffect(ability.effects[0]!);
}

export function isAcceptedConditionalRevealedAttributeMarkerAbility(ability: AuthoringAbility): boolean {
  return isExactPassiveDerivedMarkerShell(ability) && ability.effects.length > 0 &&
    ability.effects.every(isConditionalAttributeGrantEffect);
}

export function physicalCardWasRevealed(state: GameState, cardInstanceId: string): boolean {
  const runtime = state.abilityRuntime;
  const card = state.cards.find((candidate) => candidate.instanceId === cardInstanceId);
  const cardState = runtime?.cardState[cardInstanceId];
  return !!card && cardState?.revealedByFaceUpPlay === true;
}

export function ownedDefinitionWasRevealed(state: GameState, controllerId: string, definitionId: string): boolean {
  return state.cards.some((candidate) => candidate.definitionId === definitionId &&
    candidate.ownerPlayerId === controllerId && candidate.controllerPlayerId === controllerId &&
    physicalCardWasRevealed(state, candidate.instanceId));
}

export function conditionalRevealedSourceAttributes(state: GameState, cardInstanceId: string): string[] {
  const runtime = state.abilityRuntime;
  const card = state.cards.find((candidate) => candidate.instanceId === cardInstanceId);
  const definition = card && runtime?.pack.cards[card.definitionId];
  if (!runtime || !card || !definition || definition.mode !== 'automatic') return [];
  const attributes: string[] = [];
  for (const ability of definition.abilities) {
    if (!isAcceptedConditionalRevealedAttributeMarkerAbility(ability)) continue;
    for (const effect of ability.effects) {
      if (!isConditionalAttributeGrantEffect(effect)) continue;
      if (ownedDefinitionWasRevealed(state, card.controllerPlayerId, String(effect.definitionId))) {
        const attribute = String(effect.attribute);
        if (!attributes.includes(attribute)) attributes.push(attribute);
      }
    }
  }
  return attributes;
}

function controllerHasRevealedGrantSource(state: GameState, controllerId: string): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime) return false;
  return state.cards.some((candidate) => {
    const definition = runtime.pack.cards[candidate.definitionId];
    return candidate.ownerPlayerId === controllerId && candidate.controllerPlayerId === controllerId &&
      physicalCardWasRevealed(state, candidate.instanceId) && definition?.mode === 'automatic' &&
      definition.abilities.some(isAcceptedRevealedBasicGrantMarkerAbility);
  });
}

export function grantedBasicDoubleRemoveAbility(state: GameState, cardInstanceId: string): AuthoringAbility | undefined {
  const runtime = state.abilityRuntime;
  const card = state.cards.find((candidate) => candidate.instanceId === cardInstanceId);
  const definition = card && runtime?.pack.cards[card.definitionId];
  if (!runtime || !card || !definition || (definition.cardType !== 'basic_attack' || runtime.cardState[cardInstanceId]?.temporaryAttack) ||
      card.ownerPlayerId !== card.controllerPlayerId || !controllerHasRevealedGrantSource(state, card.controllerPlayerId)) return undefined;
  return {
    id: GRANTED_BASIC_DOUBLE_REMOVE_ABILITY_ID,
    kind: 'phase_action',
    printedClause: 'Action: Pay 2 mana. Double this card base power. Remove it from the game after battle.',
    activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
    conditions: [], targets: [],
    effects: [{ type: 'double_source_base_power_and_remove_after_battle', basePowerMultiplier: 2, removeAfter: 'after_battle_ended' }],
    cost: [{ type: 'pay_mana', amount: 2 }], ruleModifiers: [], creates: [], lifecycle: {},
    responseWindow: { order: 'turn_order', passBehavior: 'decline_this_window' },
    limit: { type: 'per_round', uses: 1, scope: 'this_card' }, visibility: {},
    execution: { mode: 'automatic', allowedOperations: [] },
  };
}

export function isAcceptedBattlePaidCostRefundAbility(ability: AuthoringAbility): boolean {
  const [effect] = ability.effects;
  const [target] = ability.targets;
  const scope = target?.scope as RuleNode | undefined;
  const count = target?.count as RuleNode | undefined;
  const constraints = target?.constraints as RuleNode[] | undefined;
  return ability.kind === 'residual' && ability.execution.mode === 'automatic' &&
    ability.activation.trigger === 'after_battle_ended' && exactKeys(ability.activation, ['trigger']) &&
    ability.conditions.length === 1 && isSourceRevealedCondition(ability.conditions[0]!) &&
    ability.effects.length === 1 && !!effect && isGainManaEqualSelectedPaidCostEffect(effect) &&
    ability.targets.length === 1 && !!target && target.type === 'card_instance' && target.id === effect.target &&
    !!scope && scope.zone === 'attack_area' && scope.owner === 'any' && scope.controller === 'any' &&
    count?.min === 1 && count.max === 1 && Array.isArray(constraints) && constraints.length === 3 &&
    constraints.some(node => node.type === 'is_attack' && exactKeys(node, ['type'])) &&
    constraints.some(node => node.type === 'played_this_round' && exactKeys(node, ['type'])) &&
    constraints.some(isEventBattleOpponentAttackConstraint) &&
    !ability.cost.length && !ability.creates.length && !ability.ruleModifiers.length;
}

import { isRinGemAbility, RIN_GEM_EXCHANGE } from './rin-gem';
import { RIN, RIN_GEM } from './rin-opening';
﻿import type { AuthoringAbility, RuleNode } from './types';

function node(value: unknown): RuleNode {
  return value && typeof value === 'object' ? value as RuleNode : {};
}
function nodes(value: unknown): RuleNode[] {
  return Array.isArray(value) ? value.filter((entry): entry is RuleNode => !!entry && typeof entry === 'object') : [];
}
function str(value: unknown): string { return typeof value === 'string' ? value : ''; }

/**
 * Structural envelope reserved by P3-TO-13. It intentionally survives one-field
 * mutations of the accepted representative so malformed near-matches fail closed
 * instead of dropping back to legacy PendingDecision handling.
 */
export function isPrivateOptionalHandPlayInteractionCandidate(ability: AuthoringAbility): boolean {
  if (ability.kind !== 'phase_action' || str(ability.activation.phase) !== 'action' ||
    str(ability.activation.opens) !== 'controller_action_window' || ability.targets.length !== 1) return false;
  const target = ability.targets[0]!;
  if (target.type !== 'card_instance') return false;
  const count = node(target.count);
  const scope = node(target.scope);
  const hasPrivateVisibility = target.visibility === 'private_to_controller';
  const isHandSelection = scope.zone === 'hand' && Number(count.max) === 3;
  const isFixedHandMove = scope.zone === 'hand' && Number(count.min) === Number(count.max) &&
    ability.effects.some((effect) => effect.type === 'move_card');
  return (hasPrivateVisibility || isHandSelection) && !isFixedHandMove;
}

const MELT_NP = 'servant.meltryllis.skill.sc-meltryllis-2';
const MELT_CAP = 'sc-meltryllis-2.strength-cap';
const MELT_HAND = 'sc-meltryllis-2.reversed-hand-play';

function meltPhasePair(value: unknown, phase: 'action' | 'combat', other: string): boolean {
  const a = node(value), activation = node(a.activation), limit = node(a.limit);
  const conditions = nodes(a.conditions);
  const gate = conditions.find(c => c.type === 'lte');
  return str(a.kind) === 'phase_action' && str(node(a.execution).mode) === 'automatic' &&
    activation.phase === phase && activation.opens === (phase === 'combat' ? 'controller_combat_action_window' : 'controller_action_window') &&
    activation.requiresSourceState === 'active' && Object.keys(activation).length === 3 &&
    limit.type === 'per_round' && limit.uses === 1 && limit.scope === 'this_card' && Object.keys(limit).length === 3 &&
    conditions.length === (phase === 'action' ? 4 : 3) &&
    conditions.some(c=>c.type==='source_owned' && Object.keys(c).length===1) &&
    conditions.some(c=>c.type==='source_card_in_zone' && c.zone==='attack_area' && Object.keys(c).length===2) &&
    (phase === 'combat' || conditions.some(c=>c.type==='source_reversed' && Object.keys(c).length===1)) &&
    !!gate && gate.right === 0 && node(gate.left).formulaRef === 'ability.usesThisRound' &&
    node(gate.left).id === other && Object.keys(node(gate.left)).length === 2 && Object.keys(gate).length === 3 &&
    !nodes(a.cost).length && !nodes(a.creates).length && !str(node(a.responseWindow).opens) &&
    Object.keys(node(a.lifecycle)).length === 0;
}

export function isMeltStrengthCapAbility(value: unknown, sourceDefinitionId?: string): boolean {
  const a = node(value), modifiers = nodes(a.ruleModifiers);
  if (sourceDefinitionId!==MELT_NP || a.id!==MELT_CAP || !meltPhasePair(a,'combat',MELT_HAND) ||
      nodes(a.targets).length || nodes(a.effects).length || modifiers.length !== 1) return false;
  const m = modifiers[0]!, scope = node(m.scope), constraints = nodes(scope.constraints);
  return m.id==='cap_engaged_strength_power' && m.type==='combat_power_modifier' && m.rule==='attack.currentPower' &&
    m.operation==='cap' && m.value===3 && scope.controller==='engaged_opponents_same_battlefield' &&
    scope.object==='attack_card' && Object.keys(scope).length===3 &&
    constraints.length===1 && constraints[0]!.type==='has_attribute' && constraints[0]!.attribute==='力量' &&
    Object.keys(constraints[0]!).length===2 && node(m.lifecycle).duration==='this_round' &&
    Object.keys(node(m.lifecycle)).length===1 && Object.keys(m).every(key=>
      ['id','type','rule','operation','value','scope','lifecycle'].includes(key));
}

export function isMeltReversedHandPlayAbility(a: AuthoringAbility, sourceDefinitionId?: string): boolean {
  const target = a.targets[0], effect = a.effects[0], scope = node(target?.scope), count = node(target?.count);
  return sourceDefinitionId===MELT_NP && a.id===MELT_HAND && meltPhasePair(a,'action',MELT_CAP) &&
    !a.ruleModifiers.length && a.targets.length===1 && a.effects.length===1 && !!target &&
    target.id==='reversed-hand' && target.type==='card_instance' && target.visibility==='private_to_controller' &&
    scope.zone==='hand' && scope.owner==='controller' && scope.controller==='self' && Object.keys(scope).length===3 &&
    count.min===0 && count.max===3 && Object.keys(count).length===2 && !nodes(target.constraints).length &&
    Object.keys(target).every(key=>['id','type','visibility','scope','count','constraints'].includes(key)) &&
    effect?.type==='play_selected_cards' && effect.target===target.id && Object.keys(effect).length===2;
}

/** Exact semantic contract accepted for the first Interaction Runtime slice. */
export function isPrivateOptionalHandPlayInteractionSemantic(ability: AuthoringAbility, sourceDefinitionId?: string): boolean {
  if (sourceDefinitionId===RIN_GEM && ability.id===RIN_GEM_EXCHANGE &&
      isRinGemAbility(RIN,sourceDefinitionId,ability)) return true;
  if (isMeltReversedHandPlayAbility(ability, sourceDefinitionId)) return true;
  if (!isPrivateOptionalHandPlayInteractionCandidate(ability)) return false;
  if (ability.activation.requiresSourceState !== 'active' || ability.conditions.length !== 0 ||
    ability.cost.length !== 0 || ability.creates.length !== 0 || ability.ruleModifiers.length !== 0) return false;
  const lifecycleKeys = Object.keys(ability.lifecycle);
  const closesAfterUse = lifecycleKeys.length === 2 && ability.lifecycle.duration === 'this_round' && ability.lifecycle.cleanup === 'close_at_round_end';
  if ((lifecycleKeys.length && !closesAfterUse) || str(ability.responseWindow.opens) || Object.keys(ability.limit).length) return false;
  if (ability.effects.length !== 1) return false;

  const target = ability.targets[0]!;
  const scope = node(target.scope);
  const count = node(target.count);
  const constraints = nodes(target.constraints);
  const effect = ability.effects[0]!;
  return scope.zone === 'hand' && scope.controller === 'self' && !scope.owner &&
    target.visibility === 'private_to_controller' &&
    Number(count.min) === 0 && Number(count.max) === 3 &&
    constraints.length === 1 && constraints[0]!.type === 'base_power_at_most' && Number(constraints[0]!.value) === 3 &&
    effect.type === 'play_selected_cards' && effect.target === target.id && effect.face === undefined;
}

function containsNodeType(value: unknown, type: string): boolean {
  if (Array.isArray(value)) return value.some((entry) => containsNodeType(entry, type));
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return record.type === type || Object.values(record).some((entry) => containsNodeType(entry, type));
}

/** Reserved structural envelope for the FB2-23 private hand interaction. */
export function isSameBattlefieldPrivateHandReturnInteractionCandidate(ability: AuthoringAbility): boolean {
  return containsNodeType(ability, 'same_battlefield_as_controller') ||
    containsNodeType(ability, 'inspect_target_hand_optional_return_one_to_owner_deck');
}

/** Exact identity-free semantic contract accepted by FB2-23. */

export function isPrivateHandTopDeckInteraction(a: AuthoringAbility): boolean {
  const t=a.targets[0], e=a.effects[0];
  return a.kind==='phase_action' && a.activation.phase==='advance' && a.activation.opens==='controller_action_window'
    && Object.keys(a.activation).every(k=>['phase','opens'].includes(k)) && a.execution.mode==='automatic'
    && !(a.execution.allowedOperations?.length) && !a.conditions.length && !a.cost.length && !a.creates.length
    && !a.ruleModifiers.length && !Object.keys(a.limit).length && !Object.keys(a.lifecycle).length && !Object.keys(a.visibility).length
    && Object.keys(a.responseWindow).every(k=>['order','passBehavior'].includes(k))
    && a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window'
    && a.targets.length===1 && a.effects.length===1 && !!t && !!e && t.type==='player' && typeof t.id==='string' && t.id.length>0
    && Object.keys(t).every(k=>['id','type','count','constraints'].includes(k)) && Array.isArray(t.constraints) && t.constraints.length===0
    && node(t.count).min===1 && node(t.count).max===1 && Object.keys(node(t.count)).length===2
    && e.type==='inspect_target_hand_optional_return_one_to_owner_deck' && e.target===t.id
    && e.destination==='owner_deck_top' && e.cooldown==='next_round_after_move' && Object.keys(e).length===4;
}
export function isSameBattlefieldPrivateHandReturnInteractionSemantic(ability: AuthoringAbility): boolean {
  if (!isSameBattlefieldPrivateHandReturnInteractionCandidate(ability)) return false;
  if (ability.kind !== 'phase_action' ||
    str(ability.activation.phase) !== 'action' ||
    str(ability.activation.opens) !== 'controller_action_window' ||
    ability.activation.requiresSourceState !== 'active' ||
    !Object.keys(ability.activation).every((key) => ['phase', 'opens', 'requiresSourceState'].includes(key)) ||
    ability.execution.mode !== 'automatic' ||
    ability.conditions.length !== 0 || ability.cost.length !== 0 || ability.creates.length !== 0 || ability.ruleModifiers.length !== 0) return false;
  if (Object.keys(ability.lifecycle).length !== 0 || Object.keys(ability.limit).length !== 0 || Object.keys(ability.visibility).length !== 0) return false;
  if (str(ability.responseWindow.opens) || ability.responseWindow.order !== 'turn_order' || ability.responseWindow.passBehavior !== 'decline_this_window' ||
    !Object.keys(ability.responseWindow).every((key) => ['order', 'passBehavior'].includes(key))) return false;
  if (ability.targets.length !== 1 || ability.effects.length !== 1) return false;

  const target = ability.targets[0]!;
  if (target.type !== 'player') return false;
  const count = node(target.count);
  const constraints = nodes(target.constraints);
  const effect = ability.effects[0]!;
  return typeof target.id === 'string' && target.id.length > 0 &&
    Object.keys(target).every((key) => ['id', 'type', 'count', 'constraints'].includes(key)) &&
    Object.keys(count).every((key) => ['min', 'max'].includes(key)) && Number(count.min) === 1 && Number(count.max) === 1 &&
    constraints.length === 1 && constraints[0]!.type === 'same_battlefield_as_controller' && Object.keys(constraints[0]!).length === 1 &&
    effect.type === 'inspect_target_hand_optional_return_one_to_owner_deck' && effect.target === target.id &&
    Object.keys(effect).every((key) => ['type', 'target'].includes(key));
}

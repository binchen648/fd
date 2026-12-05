import { firstActivationStoredValueId } from './first-activation-value';
import { ARM_OPPONENT_ACTION_REACTION_COUNTER_EFFECT, HALVE_REACTION_COUNTER_AFTER_BATTLE_EFFECT,
  SPEND_REACTION_COUNTER_MOVE_ONE_EFFECT, SPEND_REACTION_COUNTER_PLAY_TOP_EFFECT, SPEND_REACTION_COUNTER_PLAY_HAND_FREE_EFFECT,
  PAY_MANA_GAIN_REACTION_COUNTER_EFFECT, DOUBLE_SOURCE_BASE_POWER_IF_MOVED_EFFECT,
  containsReactionCounterPrivilegedNode, isAcceptedReactionCounterCapabilityAbility, isAcceptedReactionCounterPlayHandAbility } from './reaction-counter-capability';
import { containsSourceLocationCastleNode, isAcceptedSourceLocationBasicPowerAbility, isAcceptedSourceLocationManaGainForbidAbility } from './source-location-castle';
import { isAcceptedBattlePaidCostRefundAbility, isAcceptedConditionalRevealedAttributeMarkerAbility, isAcceptedRevealedBasicGrantMarkerAbility, isConditionalAttributeGrantEffect, isEventBattleOpponentAttackConstraint, isGainManaEqualSelectedPaidCostEffect, isGrantBasicDoubleRemoveEffect, isSourceRevealedCondition } from './revealed-card-mechanics';
import { isActiveDefeatIgnoreAbility, isCrowdedBattleCondition, isCrowdedTerminalCloseAbility, isDefeatIgnoreRule, isSoloPlayRule, soloPlayDefinition } from './play-alone-defeat-residual';
import { SAME_LOCATION_MANA_SPEND_REWARD_EFFECT, SELF_MANA_OVERFLOW_POWER_CLOSE_EFFECT, OPPONENT_MANA_OVERFLOW_DEFEAT_EFFECT, LOSE_ALL_MANA_ROUND_POWER_EFFECT, GRANT_SAME_LOCATION_OPPONENTS_MANA_EFFECT, containsManaTransactionPrivilegedNode, isAcceptedManaTransactionAbility } from './mana-transaction-semantics';
import { containsDeckRecycleReplayGrowthPrivilegedNode, isAcceptedDeckRecycleReplayGrowthAbility, isAutomaticRecycleKeepGainCounterEffect, isSpendCounterIgnoreBattleLossEffect, isDiscardBasicReplayCounterEffect, isPhysicalCardReplayGrowthEffect, AUTOMATIC_RECYCLE_KEEP_GAIN_COUNTER_EFFECT, SPEND_COUNTER_IGNORE_BATTLE_LOSS_EFFECT, DISCARD_BASIC_REPLAY_COUNTER_EFFECT, PHYSICAL_CARD_REPLAY_GROWTH_EFFECT } from './deck-recycle-replay-growth-capability';
import { hasTemporaryCopyTarget } from './temporary-attacks';
import { isStoredCardValueId } from './card-instance-state';
import { isStoredModeGate } from './stored-mode-gate';
import { isActualLossPowerCandidate, lowerActualLossPower } from './actual-loss-power';
import { isAcceptedBattlefieldPlacement } from './battlefield-placement';
import { isExactVpTransferCost } from './exact-vp-transfer';
import { handRevealContractIssue } from './revealed-hand-play';
import { advanceGroupContractIssue, approvedAdvanceGroup } from './advance-group-play';
import { phaseTemplateIssue } from './phase-replacement';
import type { AuthoringAbility, AuthoringCard, AuthoringPack, ExecutionMode, RuleNode, AdapterReportEntry } from './types';
import { hostOperations } from './types';
import { ACTIVE_CARD_SOURCE_VALIDITY_POLICY_ID } from '../core/card-source-state';
import {
  isPrivateOptionalHandPlayInteractionCandidate, isPrivateOptionalHandPlayInteractionSemantic,
  isSameBattlefieldPrivateHandReturnInteractionCandidate, isSameBattlefieldPrivateHandReturnInteractionSemantic,
} from './interaction-gateway';
import {
  isRulerSealBindingCandidate, isRulerSealBindingSemantic,
  isRulerSealUseCandidate, isRulerSealUseSemantic,
} from './ruler-seal';
import { isOuterGodLifeAbilityCandidate, isOuterGodLifeAbilitySemantic, OUTER_GOD_LIFE_CATEGORY } from './outer-god-life';
import { classifyAcceptedSkillUseForbidModifier } from './skill-use-forbid';
import { isAcceptedControlledCardCloseForbidModifier } from './card-close-forbid';
import { isAcceptedStaticFaceUpCardsPerRoundAbility } from './face-up-cards-per-round';
import { isAcceptedLowerVpLoneBattlefieldDeploymentAbility } from './deployment-destinations';
import { isAcceptedCurrentRoundCombatLossAbsenceCondition } from './current-round-combat-loss-condition';
import { isAcceptedCurrentRoundCombatWinAbsenceCondition } from './current-round-combat-win-condition';
import { isAcceptedPreEntryEngagementCondition, isAcceptedEventLocationEqualsControllerCondition } from './event-location-equals-controller';
import { isAcceptedPreBattleDefeatAbility, isPreBattleDefeatCandidate } from './pre-battle-defeat';
import {
  CARD_PLAY_COMMAND_SEAL_COST_EFFECT, DEFEAT_ALL_ENGAGED_OPPONENTS_EFFECT, JOINT_OTHER_ATTACK_MODIFIER_EFFECT,
  containsJointBattlefieldAttackPrivilegedNode, isAcceptedJointBattlefieldAttackAbility,
  SAME_BATTLEFIELD_TURN_ORDER_ATTACK_EFFECT,
} from './joint-battlefield-attack-capability';
import {
  BATTLE_LOSS_VP_WINNER_REWARD_EFFECT,
  isAcceptedBattleLossVpWinnerRewardAbility,
  isBattleLossVpWinnerRewardCandidate,
} from './battle-loss-vp-winner-reward';
import {
  CONTROLLER_DEFEATED_TRIGGER,
  isAcceptedControllerDefeatedVpRewardAbility,
  isControllerDefeatedVpRewardCandidate,
} from './controller-defeated-vp-reward';
import {
  COMBAT_OPPONENT_POWER_VP_REWARD_EFFECT,
  isAcceptedCombatOpponentPowerVpRewardAbility,
  isCombatOpponentPowerVpRewardCandidate,
} from './combat-opponent-power-vp-reward';
import {
  OPPONENT_CLOSE_NON_RESIDUAL_TO_ONE_EFFECT, OPPONENT_CLOSE_ONE_NON_RESIDUAL_EFFECT, selectsAttackToClose,
  isAcceptedOpponentCloseToOneAbility,
  isOpponentCloseToOneCandidate,
} from './opponent-close-to-one';
import {
  isGameStartPlayerStatusAssignmentCandidate,
  isGameStartPlayerStatusAssignmentSemantic,
} from './game-start-player-status-assignment';
import { isCloseActiveControlledCardRequirement, isRoundPlayBonusEffect } from './round-play-bonus';
import { locationIds } from '../schema/location';
import { hiddenLuckBasePowerBridgeModifier } from './resolution-dataflow';


import {
  RELOCATE_DEFINITION_SET_WITHOUT_PLAY_EFFECT, RECALL_ACTIVE_DEFINITION_AND_JOIN_SOURCE_EFFECT,
  RETRIGGER_ACTIVE_DEFINITION_SET_PLAY_EFFECTS, containsCommanderLifecyclePrivilegedNode,
  isAcceptedCommanderLifecyclePrivilegedAbility, isDefinitionSetActiveCardCountAtLeastCondition,
} from './commander-card-lifecycle-capability';

import { BATTLE_LUCK_CLOSE_DRAW_PLAY_EFFECT, containsBattleLuckCloseDrawPlayNode, isAcceptedBattleLuckCloseDrawPlayAbility, isBattleLuckCloseDrawPlayEffect } from './divine-core-capability';

export function node(value: unknown): RuleNode {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RuleNode : {};
}
export function nodes(value: unknown): RuleNode[] { return Array.isArray(value) ? value.map(node) : []; }
/** A choice option currently supports the typed moved-this-round gate. */
export function isMovedThisRoundChoiceOptionGate(value: unknown): value is RuleNode[] {
  if (!Array.isArray(value) || value.length !== 1) return false;
  const gate = node(value[0]);
  const left = node(gate.left);
  return Object.keys(gate).length === 3 && gate.type === 'gt' && gate.right === 0 &&
    Object.keys(left).length === 1 && left.var === 'controller.movement_distance_this_round';
}
/** A choice option also supports a typed controller mana threshold gate. */
export function isManaThresholdChoiceOptionGate(value: unknown): value is RuleNode[] {
  if (!Array.isArray(value) || value.length !== 1) return false;
  const gate = node(value[0]);
  return Object.keys(gate).length === 2 && gate.type === 'controller_mana_at_least' &&
    typeof gate.value === 'number' && Number.isSafeInteger(gate.value) && gate.value >= 0;
}

export const ENCOUNTER_DISCARD_POWER_EFFECT = 'move_encountered_opponent_and_reduce_power_by_discard';
export const ENCOUNTERED_OPPONENT_SELECTOR = 'opponents_encountered_on_battlefield_this_round';

function containsEncounterDiscardPower(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsEncounterDiscardPower);
  if (!value || typeof value !== 'object') return false;
  const entry = node(value);
  return entry.type === ENCOUNTER_DISCARD_POWER_EFFECT || Object.values(entry).some(containsEncounterDiscardPower);
}

export function isAcceptedEncounterDiscardPowerAbility(ability: AuthoringAbility): boolean {
  const target = ability.targets[0];
  const effect = ability.effects[0];
  const gate = ability.conditions[0];
  const count = node(target?.count);
  return ability.kind === 'phase_action' && ability.activation.phase === 'combat' &&
    ability.activation.opens === 'controller_combat_action_window' && ability.activation.requiresSourceState === 'active' &&
    ability.execution.mode === 'automatic' && ability.effects.length === 1 &&
    effect?.type === ENCOUNTER_DISCARD_POWER_EFFECT && Object.keys(effect).length === 2 && typeof effect.targetRef === 'string' &&
    ability.targets.length === 1 && target?.type === 'player' && target.selector === ENCOUNTERED_OPPONENT_SELECTOR &&
    target.id === effect.targetRef && Object.keys(target).length === 4 &&
    count.min === 1 && count.max === 1 && Object.keys(count).length === 2 &&
    ability.conditions.length === 1 && gate?.type === 'exists_target' && gate.targetRef === target.id &&
    Object.keys(gate).length === 2 && ability.creates.length === 0 && ability.ruleModifiers.length === 0;
}

export function str(value: unknown): string { return typeof value === 'string' ? value : ''; }

/** Only the signed printed turn-cost arithmetic is admitted at this boundary. */
function validPrintedRoundCost(expression: unknown, depth = 0): boolean {
  if (depth > 16) return false;
  if (typeof expression === 'number') return Number.isSafeInteger(expression) && Math.abs(expression) <= 1_000_000;
  const term = node(expression);
  if (Object.keys(term).length === 1) return term.var === 'round.number' || term.var === 'game.round_number';
  return Object.keys(term).length === 2 && (term.op === 'add' || term.op === 'multiply') &&
    Array.isArray(term.args) && term.args.length >= 2 && term.args.length <= 16 &&
    term.args.every(argument => validPrintedRoundCost(argument, depth + 1));
}

export function isAcceptedUsedPhaseAbilityConstraint(c: RuleNode): boolean {
  const phases = c.phases;
  return str(c.type) === 'card_used_ability_in_phase' &&
    Array.isArray(phases) && phases.length > 0 &&
    phases.every((p) => ['preparation', 'advance', 'action', 'combat'].includes(str(p))) &&
    new Set(phases).size === phases.length &&
    Object.keys(c).every((key) => ['type', 'phases'].includes(key));
}

export function isAcceptedMovementForbidEdgesModifier(m: RuleNode): boolean {
  const scope = node(m.scope);
  const fromIds = m.fromLocationIds;
  const toIds = m.toLocationIds;
  const validLocs = (v: unknown) => Array.isArray(v) && v.length > 0 &&
    v.every((id) => (locationIds as readonly string[]).includes(str(id)));
  return m.operation === 'forbid' && m.rule === 'movement.forbid_edges' &&
    validLocs(fromIds) && validLocs(toIds) &&
    (m.bidirectional === undefined || typeof m.bidirectional === 'boolean') &&
    ['controller', 'self', 'all_players', 'all_opponents'].includes(str(scope.subject)) &&
    Object.keys(scope).every((k) => k === 'subject') &&
    Object.keys(m).every((k) => ['id', 'printedClause', 'operation', 'rule', 'scope', 'fromLocationIds', 'toLocationIds', 'bidirectional', 'lifecycle'].includes(k));
}

function isAcceptedMagicResistanceIndependentModifierLifecycle(rawAbility: RuleNode, modifier: RuleNode): boolean {
  if (str(rawAbility.kind) !== 'phase_action') return false;
  const activation = node(rawAbility.activation);
  if (str(activation.phase) !== 'combat' || str(activation.opens) !== 'controller_combat_action_window' ||
    str(activation.requiresSourceState) !== 'active' ||
    !Object.keys(activation).every((key) => ['phase', 'opens', 'requiresSourceState'].includes(key))) return false;
  if (nodes(rawAbility.conditions).length !== 0 && !isStoredModeGate(rawAbility.conditions) || nodes(rawAbility.targets).length !== 0 ||
    (Array.isArray(rawAbility.cost) ? nodes(rawAbility.cost).length !== 0 : rawAbility.cost !== undefined) ||
    nodes(rawAbility.effects).length !== 0 || nodes(rawAbility.creates).length !== 0 || nodes(rawAbility.ruleModifiers).length !== 1 ||
    Object.keys(node(rawAbility.lifecycle)).length !== 0 || Object.keys(node(rawAbility.responseWindow)).length !== 0 ||
    Object.keys(node(rawAbility.limit)).length !== 0 || Object.keys(node(rawAbility.visibility)).length !== 0) return false;
  const scope = node(modifier.scope); const constraints = nodes(scope.constraints); const lifecycle = node(modifier.lifecycle);
  const c0 = constraints[0];
  const isNotMagic = !!c0 && str(c0.type) === 'not' && Object.keys(c0).every((key) => ['type', 'condition'].includes(key)) &&
    str(node(c0.condition).type) === 'has_attribute' && str(node(c0.condition).attribute) === '魔术' &&
    Object.keys(node(c0.condition)).every((key) => ['type', 'attribute'].includes(key));
  const validConstraint = constraints.length === 1 && (
    (str(c0!.type) === 'has_attribute' && str(c0!.attribute) === '魔术' &&
      Object.keys(c0!).every((key) => ['type', 'attribute'].includes(key))) ||
    isNotMagic ||
    isAcceptedUsedPhaseAbilityConstraint(c0!));
  const isSetZero = modifier.operation === 'set' && Number(modifier.value) === 0;
  const isAddNegative = modifier.operation === 'add' && Number.isSafeInteger(modifier.value) && Number(modifier.value) < 0;
  return str(modifier.type) === 'combat_power_modifier' && (isSetZero || isAddNegative) && modifier.rule === 'attack.currentPower' &&
    Number.isFinite(Number(modifier.value)) &&
    str(scope.controller) === 'engaged_opponents_same_battlefield' && str(scope.object) === 'attack_card' &&
    Object.keys(scope).every((key) => ['controller', 'object', 'constraints'].includes(key)) &&
    validConstraint &&
    str(lifecycle.duration) === 'this_round' && Object.keys(lifecycle).every((key) => key === 'duration') &&
    Object.keys(modifier).every((key) => ['id', 'printedClause', 'type', 'operation', 'rule', 'scope', 'value', 'lifecycle'].includes(key));
}

export function isAcceptedStaticCombatRewardDistributionAbility(
  rawAbility: RuleNode,
  form: 'authoring' | 'compiled' = 'authoring',
): boolean {
  if (str(rawAbility.kind) !== 'passive') return false;
  for (const key of ['activation', 'lifecycle', 'limit', 'visibility']) {
    const value = rawAbility[key];
    if (value !== undefined && (value === null || typeof value !== 'object' || Array.isArray(value))) return false;
  }
  const responseWindow = node(rawAbility.responseWindow);
  const responseKeys = Object.keys(responseWindow);
  const responseAccepted = form === 'authoring'
    ? responseKeys.length === 0
    : responseWindow.order === 'turn_order' && responseWindow.passBehavior === 'decline_this_window' &&
      responseKeys.length === 2 && responseKeys.every((key) => ['order', 'passBehavior'].includes(key));
  if (Object.keys(node(rawAbility.activation)).length !== 0 ||
    nodes(rawAbility.conditions).length !== 0 || nodes(rawAbility.targets).length !== 0 ||
    (Array.isArray(rawAbility.cost) ? nodes(rawAbility.cost).length !== 0 : rawAbility.cost !== undefined) ||
    nodes(rawAbility.effects).length !== 0 || nodes(rawAbility.creates).length !== 0 ||
    Object.keys(node(rawAbility.lifecycle)).length !== 0 || !responseAccepted ||
    Object.keys(node(rawAbility.limit)).length !== 0 || Object.keys(node(rawAbility.visibility)).length !== 0 ||
    (Array.isArray(rawAbility.markers) && rawAbility.markers.length !== 0) || rawAbility.copies !== undefined || rawAbility.transforms !== undefined) return false;
  const modifiers = nodes(rawAbility.ruleModifiers);
  if (modifiers.length !== 1) return false;
  const modifier = modifiers[0]!;
  const scope = node(modifier.scope);
  if (modifier.operation !== 'replace' || modifier.rule !== 'combat_reward_distribution' ||
    str(scope.subject) !== 'controller' || scope.whenControllerWins !== true || str(scope.mode) !== 'full_reward_each') return false;
  if (!Object.keys(scope).every((key) => ['subject', 'whenControllerWins', 'mode'].includes(key))) return false;
  if (!Object.keys(modifier).every((key) => ['id', 'printedClause', 'operation', 'rule', 'scope'].includes(key))) return false;
  const execution = node(rawAbility.execution);
  if (str(execution.mode || 'automatic') !== 'automatic' ||
    !Object.keys(execution).every((key) => ['mode', 'hostOps', 'allowedOperations'].includes(key))) return false;
  if (form === 'authoring') {
    for (const key of ['hostOps', 'allowedOperations']) {
      if (execution[key] !== undefined && (!Array.isArray(execution[key]) || (execution[key] as unknown[]).length !== 0)) return false;
    }
  } else {
    if (execution.hostOps !== undefined) return false;
    if (!Array.isArray(execution.allowedOperations)) return false;
    const allowed = execution.allowedOperations as unknown[];
    const isExplicitEmpty = allowed.length === 0;
    const isLoaderDefault = allowed.length === hostOperations.length &&
      hostOperations.every((operation, index) => allowed[index] === operation);
    if (!isExplicitEmpty && !isLoaderDefault) return false;
  }
  return true;
}

export function isAcceptedRoundActiveAttackPaidCostCombatPowerAbility(
  rawAbility: RuleNode,
  form: 'authoring' | 'compiled' = 'authoring',
): boolean {
  const kind = str(rawAbility.kind);
  const activation = node(rawAbility.activation);
  const activationKeys = Object.keys(activation);
  const isLegacyPassive = kind === 'passive' && activationKeys.length === 0;
  const isPhaseAction = kind === 'phase_action' &&
    str(activation.phase) === 'action' && str(activation.opens) === 'controller_action_window' &&
    activationKeys.length === 2 && activationKeys.every((key) => ['phase', 'opens'].includes(key));
  if (!isLegacyPassive && !isPhaseAction) return false;
  const responseWindow = node(rawAbility.responseWindow);
  const responseKeys = Object.keys(responseWindow);
  const responseAccepted = form === 'authoring'
    ? responseKeys.length === 0 || (isPhaseAction && responseKeys.every((key) => ['order', 'passBehavior'].includes(key)))
    : responseWindow.order === 'turn_order' && responseWindow.passBehavior === 'decline_this_window' &&
      responseKeys.length === 2 && responseKeys.every((key) => ['order', 'passBehavior'].includes(key));
  const conditions = nodes(rawAbility.conditions);
  if (conditions.length !== 1 ||
    str(conditions[0]?.type) !== 'source_owned' || !Object.keys(conditions[0]!).every((key) => key === 'type') ||
    nodes(rawAbility.targets).length !== 0 ||
    (Array.isArray(rawAbility.cost) ? nodes(rawAbility.cost).length !== 0 : rawAbility.cost !== undefined) ||
    nodes(rawAbility.effects).length !== 0 || nodes(rawAbility.creates).length !== 0 ||
    Object.keys(node(rawAbility.lifecycle)).length !== 0 || !responseAccepted ||
    Object.keys(node(rawAbility.limit)).length !== 0 || Object.keys(node(rawAbility.visibility)).length !== 0 ||
    (Array.isArray(rawAbility.markers) && rawAbility.markers.length !== 0) || rawAbility.copies !== undefined || rawAbility.transforms !== undefined) return false;
  const modifiers = nodes(rawAbility.ruleModifiers);
  if (modifiers.length !== 1) return false;
  const modifier = modifiers[0]!;
  const scope = node(modifier.scope); const where = nodes(scope.where);
  const value = node(modifier.value); const lifecycle = node(modifier.lifecycle); const priority = node(modifier.priority);
  if (modifier.operation !== 'add' || modifier.rule !== 'combat_power' ||
    str(scope.subject) !== 'players_at_source_battlefield' || where.length !== 1 ||
    str(where[0]?.type) !== 'round_active_attack_paid_cost_sum_is_highest' ||
    !Object.keys(where[0]!).every((key) => key === 'type') ||
    str(value.type) !== 'constant' || typeof value.value !== 'number' || value.value !== 6 || !Number.isSafeInteger(value.value) ||
    str(lifecycle.duration) !== 'permanent' || str(priority.tier) !== 'card_text' || str(priority.specificity) !== 'specific' ||
    str(modifier.conflictPolicy) !== 'higher_priority_wins') return false;
  if (!Object.keys(scope).every((key) => ['subject', 'where'].includes(key)) ||
    !Object.keys(value).every((key) => ['type', 'value'].includes(key)) ||
    !Object.keys(lifecycle).every((key) => key === 'duration') ||
    !Object.keys(priority).every((key) => ['tier', 'specificity'].includes(key)) ||
    !Object.keys(modifier).every((key) => ['id', 'printedClause', 'operation', 'rule', 'scope', 'value', 'lifecycle', 'priority', 'conflictPolicy'].includes(key))) return false;
  const execution = node(rawAbility.execution);
  if (str(execution.mode || 'automatic') !== 'automatic' ||
    !Object.keys(execution).every((key) => ['mode', 'hostOps', 'allowedOperations'].includes(key))) return false;
  if (form === 'authoring') {
    for (const key of ['hostOps', 'allowedOperations']) {
      if (execution[key] !== undefined && (!Array.isArray(execution[key]) || (execution[key] as unknown[]).length !== 0)) return false;
    }
  } else {
    if (execution.hostOps !== undefined || !Array.isArray(execution.allowedOperations)) return false;
    const allowed = execution.allowedOperations as unknown[];
    const isExplicitEmpty = allowed.length === 0;
    const isLoaderDefault = allowed.length === hostOperations.length && hostOperations.every((operation, index) => allowed[index] === operation);
    if (!isExplicitEmpty && !isLoaderDefault) return false;
  }
  return true;
}

type UsageRole = 'formula' | 'costAmount' | 'optionalCost' | 'condition' | 'cost' | 'costConstraint' | 'effect' | 'createdModifier' | 'branch' | 'dead';
const numericAmountEffects = ['increase_this_card_mana_cost', 'adjust_mana', 'adjust_command_seals', 'pay_mana', 'adjust_victory_points'];
const numericCountEffects = ['draw_cards', 'look_at_deck_top', 'create_card'];
function usageChildRole(role: UsageRole, key: string, n: RuleNode): UsageRole {
  switch (role) {
    case 'formula': {
      // Mirror evaluateFormula's traversal AND its precedence: the `formula` unwrap (:564) and
      // op 'const' (:615) return early, and an args array (:621) shadows left/right.
      if (n.formula !== undefined) return key === 'formula' ? 'formula' : 'dead';
      const op = str(n.op);
      if (!op || op === 'var' || op === 'count_cards' || n.var !== undefined || str(n.formulaRef)) return 'dead';
      if (op === 'const') return key === 'value' ? 'formula' : 'dead';
      if (Array.isArray(n.args)) return key === 'args' ? 'formula' : 'dead';
      return key === 'left' || key === 'right' ? 'formula' : 'dead';
    }
    // interpreter.ts:4973 is the only reader of `.constraints` on a formula node;
    // payEffectCost (:1948-1956) reads an optional cost amount but never its constraints.
    case 'costAmount': return key === 'constraints' ? 'costConstraint' : usageChildRole('formula', key, n);
    case 'optionalCost': return key === 'amount' && str(n.type) === 'pay_mana' ? 'formula' : 'dead';
    case 'cost': return key === 'amount' && str(n.type) === 'pay_mana' ? 'costAmount' : 'dead';
    case 'costConstraint': return str(n.type) === 'lte' && (key === 'left' || key === 'right') ? 'formula' : 'dead';
    case 'condition': {
      const type = str(n.type);
      if (type === 'gt' || type === 'lte') return key === 'left' || key === 'right' ? 'formula' : 'dead';
      if (type === 'not') return key === 'condition' ? 'condition' : 'dead';
      if (type === 'and' || type === 'or') return key === 'conditions' ? 'condition' : 'dead';
      return 'dead';
    }
    case 'branch': return key === 'if' ? 'condition' : key === 'then' || key === 'else' ? 'effect' : 'dead';
    case 'createdModifier':
      if (str(n.type) !== 'power_bonus') return 'dead';
      if (key === 'amount') return 'formula';
      return key === 'value' && (n.amount === undefined || n.amount === null) ? 'formula' : 'dead';
    case 'effect': {
      const type = str(n.type);
      if (key === 'amount') return numericAmountEffects.includes(type) ? 'formula' : 'dead';
      if (key === 'value' && type === 'store_card_value') return 'formula';
      if (key === 'count') return numericCountEffects.includes(type) || (type === 'move_card' && str(n.random)) ? 'formula' : 'dead';
      if (key === 'optionalCost') return 'optionalCost';
      if (key === 'modifier') return 'createdModifier';
      if (key === 'branches') return 'branch';
      return key === 'then' && ['create_card', 'increase_this_card_mana_cost'].includes(type) ? 'effect' : 'dead';
    }
    default: return 'dead';
  }
}

/** Collect only declarations in effect positions actually traversed by the native executor. */
export function declaredStoredCardValueIds(card: RuleNode): Set<string> {
  const ids = new Set<string>();
  const nativeId = firstActivationStoredValueId(card);
  if (isStoredCardValueId(nativeId)) ids.add(nativeId);
  const visit = (input: unknown, role: UsageRole): void => {
    if (Array.isArray(input)) { for (const value of input) visit(value, role); return; }
    if (!input || typeof input !== 'object') return;
    const n = input as RuleNode;
    if (role === 'effect' && n.type === 'store_card_value' && isStoredCardValueId(n.id)) ids.add(n.id);
    for (const [key, value] of Object.entries(n)) {
      const child = usageChildRole(role, key, n);
      if (child !== 'dead') visit(value, child);
    }
  };
  for (const ability of nodes(card.abilities)) { visit(ability.effects, 'effect'); visit(ability.creates, 'effect'); }
  return ids;
}

import {
  REVEAL_SELECTED_HAND_FOR_PRINTED_POWER, isAcceptedSelectedHandPowerAbility,
  containsOwnerSelfNode, containsRevealHandRoundPowerEffect, isAcceptedRevealHandRoundPowerAbility, isRevealHandRoundPowerEffect,
  isSameLocationAbilityImmunity, isSourcePlayVpLossAbility, isTemporaryConcealmentAbility, REVEAL_HAND_ROUND_POWER_EFFECT,
  SOURCE_PLAY_VP_LOSS, TEMPORARY_SERVANT_CONCEALMENT,
} from './owner-self-mechanics';

const supportedTypes = new Set([
  'edison_galvanic_battery', 'edison_mass_production', 'edison_wfd_has_battle_magic', 'kotarou_offer_stratagem', 'kotarou_used_presence_concealment', 'nursery_grief_matches_engaged_basic', 'ryouma_discard_strength_for_power',
    'ryouma_matched_batch_offer', 'ryouma_blade_agility_bonus', 'ryouma_blade_was_used', 'molay_is_foreigner', 'molay_pilgrimage_close', 'molay_special_penalty',
    'molay_friday_after_loss', 'molay_friday_preparation', 'molay_tempt_location',
  'drain_entering_opponent_mana', 'grant_same_location_mana_then_close_source',
  ENCOUNTER_DISCARD_POWER_EFFECT,
  BATTLE_LUCK_CLOSE_DRAW_PLAY_EFFECT,
  REVEAL_HAND_ROUND_POWER_EFFECT, REVEAL_SELECTED_HAND_FOR_PRINTED_POWER, SOURCE_PLAY_VP_LOSS, TEMPORARY_SERVANT_CONCEALMENT,
  RELOCATE_DEFINITION_SET_WITHOUT_PLAY_EFFECT, RECALL_ACTIVE_DEFINITION_AND_JOIN_SOURCE_EFFECT,
  RETRIGGER_ACTIVE_DEFINITION_SET_PLAY_EFFECTS, 'card_count_at_least',
  CARD_PLAY_COMMAND_SEAL_COST_EFFECT, DEFEAT_ALL_ENGAGED_OPPONENTS_EFFECT, JOINT_OTHER_ATTACK_MODIFIER_EFFECT,
  SAME_BATTLEFIELD_TURN_ORDER_ATTACK_EFFECT,
  ARM_OPPONENT_ACTION_REACTION_COUNTER_EFFECT, HALVE_REACTION_COUNTER_AFTER_BATTLE_EFFECT,
  SPEND_REACTION_COUNTER_MOVE_ONE_EFFECT, SPEND_REACTION_COUNTER_PLAY_TOP_EFFECT, SPEND_REACTION_COUNTER_PLAY_HAND_FREE_EFFECT,
  PAY_MANA_GAIN_REACTION_COUNTER_EFFECT, DOUBLE_SOURCE_BASE_POWER_IF_MOVED_EFFECT, 'effect_playable_face_up',
  AUTOMATIC_RECYCLE_KEEP_GAIN_COUNTER_EFFECT, SPEND_COUNTER_IGNORE_BATTLE_LOSS_EFFECT,
  DISCARD_BASIC_REPLAY_COUNTER_EFFECT, PHYSICAL_CARD_REPLAY_GROWTH_EFFECT,
  SAME_LOCATION_MANA_SPEND_REWARD_EFFECT, SELF_MANA_OVERFLOW_POWER_CLOSE_EFFECT, OPPONENT_MANA_OVERFLOW_DEFEAT_EFFECT, LOSE_ALL_MANA_ROUND_POWER_EFFECT, GRANT_SAME_LOCATION_OPPONENTS_MANA_EFFECT,
  'apply_defeat_status', 'store_card_value', 'close_cards', 'copy_temporary_attack', 'create_temporary_attack',
  'replace_phase_abilities', 'schedule_at_player_action_end',
  'play_card_group',
  'reveal_hands', 'play_revealed_card', 'close_active_controlled_card', 'schedule_round_bonus',
  'controller_alone_at_battlefield', 'claim_and_discard_location_events', 'any_enabled_location',
  'skill_zone_mana_at_least', 'played_with_basic_attack', 'draw_cards', 'play_selected_cards', 'base_power_at_most',
  'reveal_information', 'set_zone_visibility', 'look_at_deck_top', 'move_card', 'move_all_remaining',
  'shuffle_zone_into_deck', 'shuffle_deck', 'adjust_mana', 'adjust_victory_points', 'move_player', 'branch',
  'create_card', 'pay_mana', 'move_source_card', 'integer', 'lte', 'gt', 'exists_target', 'played_this_round',
  'or', 'and', 'not', 'not_card_type', 'is_attack', 'has_attribute', 'not_source_card', 'has_card_id',
  'source_card_in_zone', 'controller_at_location_kind', 'reachable_along_arrows', 'can_adjust_mana',
  'forbid_other_players_at_active_source_location_mana_gain', 'set_source_location_basic_base_power_multiplier_from_choice',
  'source_revealed', 'grant_controller_basic_attack_double_base_remove_action_while_source_revealed', 'gain_attribute_if_owned_definition_revealed', 'gain_mana_equal_selected_card_paid_cost', 'controlled_by_event_battle_opponent_at_controller_location',
  'event_played_card_has_attribute', 'source_reversed', 'transform_event_source_card',
  'event_location_is',

  'winner_faced_stronger_matching_attack', 'controller_won_battle', 'controller_sole_winner', 'controller_mana_at_least', 'min_mana',
  // New types for 5 servants
  'opponents_random_discard',,
  'choice',,
  'create_status', 'terrain_multiplier', 'controller_seat_in_first_half',
  'controller_at_battlefield', 'controller_engaged_in_battle',
  'controller_servant_revealed', 'choice_is', 'hide_servant_true_name', 'close_source_card',
  'controller_at_battlefield_with_exactly_one_opponent',
  'reverse_situation_and_event_power_modifiers',
  'controller_played_highest_cost_noble_phantasm_in_battle_this_round',
  'controller_strict_second_battle_power', 'defeat_highest_power_opponents',
  'highest_cost_noble_phantasm_cost_at_least', 'selected_count_at_least',
  'create_modifier', 'attribute_bonus', 'not_location_kind', 'location_kind', 'power_bonus', 'terrain_bonus', 'card_not_on_board', 'card_on_controller_battlefield', 'not_card_id',
  // Master authoring adapters
  'record_master_directive', 'adjust_command_seals', 'set_mana', 'create_independent_deck',
  'draw_from_independent_deck', 'activate_card_by_id', 'replace_card_in_deck', 'return_card_by_definition',
  'movement_rule_override', 'deployment_rule_override', 'play_source_card',

  'attach_card_to_player_attack', 'append_only_rule', 'transfer_vp_to_owner',
  'look_at_match_deck_bottoms', 'swap_revealed_with_deck_bottom',
  'soul_drag_power_bonus', 'transform_to_return_silence_on_loss', 'return_silence_battle_start',
  'false_attendant_book_replacement', 'existing_attack_controlled_by_target', 'not_controller', 'at_battlefield',
  'same_battlefield_as_controller', 'inspect_target_hand_optional_return_one_to_owner_deck',
  'opponent_has_no_terrain', 'from_location_in', 'ignore_engagement', 'card_active', 'card_face_down', 'in_zone',
  'has_terrain', 'explicit_ids', 'directive_recorded_this_round', 'binding_cards_lack_attribute',
  'controller_used_command_spell_this_round',

  // Phase 3A resolution/data-flow infrastructure
  'remove_advantage_position', 'noop', 'fail_invariant', 'install_rule_override', 'provision_skill_cards',
  // FB2-27 Ruler seal relationship subsystem
  'grant_ruler_seals', 'ruler_copy_steal_guard', 'use_ruler_seal', 'least_ruler_binding_count', 'bound_by_controller_ruler_seal',
  // FB2-28 event-rule executable bridge
  'event_location_is_source_event_battlefield', 'combat_occurs_at_source_event_battlefield', 'move_source_event',
  'event_has_tag', 'event_in_set', 'move_event_card',
  // FB2-31 event-player relation conditions
  'event_player_is_controller', 'event_player_is_opponent',
  // FB2-32 source-state conditions
  'source_active', 'source_owned',
  // FB2-33 event combat outcome conditions
  'event_player_won_combat', 'event_player_lost_combat',
  // FB2-43 exact movement-event location relation condition
  'event_location_equals_controller', 'event_controller_was_engaged_before_entry',
  // FB2-45 exact action-phase pre-battle defeat selector/effect tokens; gated by whole-ability classifier below.
  'defeat_player', 'no_attack_played_this_round_with_attribute',
  // FB2-46 exact battle-loss VP -> same-result winners transaction; gated by whole-ability classifier below.
  BATTLE_LOSS_VP_WINNER_REWARD_EFFECT, COMBAT_OPPONENT_POWER_VP_REWARD_EFFECT, OPPONENT_CLOSE_NON_RESIDUAL_TO_ONE_EFFECT, OPPONENT_CLOSE_ONE_NON_RESIDUAL_EFFECT,
  // FB2-29 source-owner relational power/return primitives
  'adjust_round_total_power', 'schedule_source_card_return',
  // FB2-39 exact game-start player-status assignment
  'add_status',
  // OZY-S3-01: check whether a specific card is placed at another location
  'card_placed_at_other_location',
  // BAR-S1-02: card used an action/combat phase ability this round
  'card_used_ability_in_phase',
  // BAR-S3-01: action-turn-start restricted draw-2 and discard-non-special-to-play-skill
  'draw_restricted_play_pool', 'discard_restricted_draw_to_play_skill', 'in_restricted_drawn_pool',
  // OBE-S2-01: activate source skill on true name reveal and gain permanently captured first-activation round VP
  'activate_source_skill_and_gain_first_activation_round_vp',
  // CBT-POST-BATTLE: POOL40 combat settlement primitives
  'steal_vp', 'active_opponents_count_equals',
  // AST-S2-01: per-card opponent binary choice (close+refund or pay mana to prevent)
  'close_engaged_opponent_attacks_with_pay_or_refund',
  // MEL-S1-01: reveal passive source card and replace controller servant package
  'reveal_source_card', 'replace_controller_servant',
  // MUR-S1-S2: remove selected cards & accumulate base power counter + sole play this round
  'remove_selected_cards_and_accumulate_base_power', 'sole_play_this_round',
  // HOK-S1-S2: temporary remove+place and color token attribute override
  'temporarily_remove_attack_and_place_hand_card', 'override_card_attributes_until_round_end',
  // AST-S3-01: close same-location skill with volunteer mana pledges
  'close_same_location_skill_with_volunteer_mana',
  // NUR-S1-RESTART: intercept defeat and restart current round from preparation
  'restart_round_from_preparation',
  // FACEDOWN-ACTIVATE: Leonidas S3, Kotarou S2/S3, Hijikata S2/S3 primitives
  'activate_facedown_attack_in_combat', 'settle_facedown_stratagems',
  'remove_source_and_replace_hand_with_cards', 'controller_has_two_distinct_attribute_basic_attacks',
  // DAV-S2-SHOP: Da Vinci S2 independent shop deck & turn-order VP buyout auction
  'start_shop_auction',
  // SCA-S3-01: Scathach S3 drain engaged opponents mana to 0 and defeat those losing < threshold
  'drain_engaged_opponents_mana_or_defeat',
  // HSR-S2-01: HassanSer S2 Kiss of Death close same-battlefield basic card & both lose VP
  'close_same_battlefield_basic_and_both_lose_vp',
  // NOB-S1-01: Nobunaga S1 voluntary upkeep, permanent power cap +7, defeat+close attribute controllers
  'optional_pay_mana_or_close_source', 'increment_source_permanent_power',
  'defeat_and_close_attribute_controllers_at_battlefield',
  // LEO-S2-S3: Leonidas S2 next-round total power from opponent attack
  'gain_next_round_total_power_from_selected_attack',
  // ORI-S1-S2: Orion S1 post-activation basic power & same-attr bonus + S2 residual Luck until loss
  'grant_post_activation_basic_power_and_same_attr_bonus',
  'add_attribute_basic_from_hand_or_deck_as_residual_until_loss',
]);
const formulaOps = new Set(['const', 'var', 'add', 'multiply', 'min', 'ceil', 'floor', 'divide', 'count_cards', 'gt', 'lte']);
/** FD-CANONICAL-EFFECT-IR: every rule modifier must name a rule that has a real reader. */
export const ruleModifierOperations = ['add', 'set', 'ignore', 'lock', 'exclude', 'forbid', 'negate', 'require'] as const;
export const ruleModifierRules = [
  'attack.currentPower', 'card.currentPower', 'card.manaCost', 'battle.totalPower',
  'effect_prevention', 'use_skill_card', 'play_card_attribute',
  'enter_or_leave_current_battlefield', 'terrain_and_external_servant_or_npc_effects', 'movement.reverse_arrows', 'movement.forbid_edges',
  'situation_restrictions', 'situation_play_forbid',
  'skill_zone_mana_requirement', 'skill_zone_mana_at_least',
  'netherworld_protection', 'command_spell_phase', 'opponent_ability_effects', 'immune_to_defeat', 'deployment.requirement',
  // 远隔操作（basic.preparation）：卡面声明，结算侧读规则名
  'terrain.multiplier', 'battle.winVpBonus',
  'ruler_seal.vp_reward', 'ruler_seal.first_option_add_attack_card',
  'card.ability_uses_per_round', 'location.resource_gain', 'battle.win_vp_multiplier', 'card.attributes',
  'card.allow_face_down_play',
] as const;
/** Narrow accepted contract for live card-cost auras; malformed filters must not broaden into unfiltered discounts. */
export function validManaCostAuraModifier(modifier: RuleNode): boolean {
  const scope = node(modifier.scope);
  const validFilter = (value: unknown, depth = 0): boolean => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 32) return false;
    const filter = value as RuleNode;
    if (typeof filter.type !== 'string' || !filter.type) return false;
    if (['and', 'or'].includes(filter.type) && (!Array.isArray(filter.conditions) || !filter.conditions.length)) return false;
    if (filter.type === 'not' && !validFilter(filter.condition, depth + 1)) return false;
    if (filter.conditions !== undefined && (!Array.isArray(filter.conditions) || !filter.conditions.every(child => validFilter(child, depth + 1)))) return false;
    return filter.condition === undefined || validFilter(filter.condition, depth + 1);
  };
  const validFilterList = (value: unknown) => value === undefined || Array.isArray(value) && value.every(entry => validFilter(entry));
  return modifier.operation === 'add' && Number.isSafeInteger(modifier.value) && modifier.constraints === undefined &&
    (modifier.max === undefined || (Number.isSafeInteger(modifier.max) && Number(modifier.max) >= 0)) &&
    validFilterList(modifier.conditions) && validFilterList(scope.constraints) &&
    scope.location === 'source_location' && Array.isArray(scope.zone) && scope.zone.length > 0 &&
    scope.zone.every(zone => ['hand', 'skill'].includes(str(zone))) &&
    Object.keys(scope).every(key => ['subject', 'location', 'zone', 'constraints'].includes(key)) &&
    ['all_players', 'controller', 'self', 'players_at_same_location', 'opponents_at_same_location',
      'players_at_same_battlefield', 'opponents_at_same_battlefield'].includes(str(scope.subject));
}
const triggers = new Set(['after_player_spends_mana', 'after_controller_mana_overflow', 'after_player_mana_overflow', 'on_use_declared', 'on_card_played', 'on_source_card_closed', 'controller_action_window', 'controller_combat_action_window',
  'after_controller_action_turn_ended', 'on_controller_action_turn_start', 'on_engaged_opponent_eliminated', 'on_true_name_revealed',
  'after_battle_result_determined', 'after_controller_wins_battle', 'after_controller_gains_victory', 'when_formula_condition_met',
  // New triggers for 5 servants
  'after_controller_loses_battle', 'before_controller_loses_battle', CONTROLLER_DEFEATED_TRIGGER, 'while_active', 'when_power_calculation_applied',
  'after_battle_ended', 'after_player_deployed_to_battlefield', 'when_play_requirements_checked',
  // Master triggers
  'game_start', 'after_controller_enters_location', 'after_controller_loses_all_command_seals',
  'round_start', 'round_end', 'phase_changed', 'after_controller_first_loses_battle', 'after_battle_power_calculated',
  'on_card_enters_skill_zone',

  'before_situation_or_event_resolves', 'when_movement_options_requested',
  // 部署到任意地点（含非战场，如魔术工房）
  'after_player_deployed_to_location',
  // 任意玩家败北或淘汰
  'on_any_player_defeated_or_eliminated',
]);
const mechanicKeys = new Set(['skillPlayGain', 'commandSealUseGain', 'moveToControllerBattlefieldGain', 'moveAwardOncePerPlayerPerRound', 'rounding', 'direction', 'manaCost', 'minimumMovementDistance', 'multiplier','manaCost', 'basePowerMultiplier', 'removeAfter', 'minimumSpent', 'rewardMana', 'powerBonus', 'closeAfterBattle', 'powerPerMana', 'mandatory', 'sameBattlefield', 'attributesFromBinding', 'roundOffset', 'after', 'drawCards', 'extraNormalPlays', 'costMultiplier', 'fixedManaCost', 'actionAbilityUses', 'stealVpAmount', 'shopDeckCardIds', 'drawCount', 'buyoutVpCost', 'instantWinCardId', 'awardZone', 'manaLossThreshold', 'vpLoss', 'maxBonus', 'basicPowerBonus', 'sameAttributeTotalPowerBonus', 'minSameAttributeAttacks', 'extraUseManaCost', 'type', 'id', 'printedClause', 'scope', 'subject', 'owner', 'player', 'target', 'amount', 'count',
  'lossAmount', 'winnerRewardAmount',
  'resultZone', 'visibility', 'to', 'from', 'optional', 'excluding', 'branches', 'if', 'then', 'else', 'cardId', 'zone',
  'var', 'op', 'args', 'left', 'right', 'formula', 'formulaRef', 'printedExpression', 'constraints', 'value', 'min', 'max',
  'targetRef', 'includeController', 'targetsFromBinding', 'resultVar', 'optionalCost', 'selection', 'uses', 'conditions', 'locationKind', 'maxSteps', 'cardType', 'face', 'attribute', 'sourceCard',
  'includeSource', 'ignorePriority', 'ignoreRequirements',
  'object', 'controller', 'location', 'negated', 'tier', 'specificity',
  'source', 'interpretation', 'name',
  // New mechanic keys for 5 servants
  'options', 'label', 'condition', 'targets', 'duration', 'scope', 'statusId', 'choiceId', 'value',
  'modifier', 'kind', 'rule',
  // Master mechanic keys
  'directive', 'payload', 'deckId', 'definitionId', 'linkedSkillId', 'destination', 'createIfMissing', 'active', 'quantity', 'rounding', 'targetPlayer',
  'oncePerRound', 'replacement', 'deckKinds', 'revealedKind', 'targetKind', 'controllerCannotWinStatus',
  'returnAtRoundEnd', 'preserveVictoryPoints', 'sakuraMasterId', 'fallbackServantPool',
  // Phase 3A resolution/data-flow infrastructure
  'placement', 'effectsFrom', 'emitPlayEvents', 'payment', 'exemptIf', 'masterId', 'controllerMasterId', 'layer', 'sourceMustRemainActive',
  'bind', 'expr', 'binding', 'field', 'valueType', 'ids', 'reason', 'message', 'enabled', 'regular', 'climax', 'threshold', 'phase', 'targetDefinitionIds',
  // FB2-27 Ruler seal structural fields
  'policy', 'option', 'moveDestinations', 'rewardVp',
  // FB2-28 event-rule source semantics
  'eventController', 'locationId', 'locationRef', 'ruleControllerPlayerId', 'zones', 'tag', 'eventSetId',
  // FB2-29 exact relational fields
  'recipients', 'recipient', 'dedupe',
  // FB2-39 opaque player-status key
  'status',
  // FB2-45 nested exact target predicate list.
  'where',
  // Unified modifier dimensions (aggregate: per_card | total, operation, random)
  'aggregate', 'operation', 'random', 'activate', 'deactivate', 'ignoreEngagement', 'locationIds', 'locationId',
  // Declarative target selectors, result bindings and resolution snapshots
  'selector', 'playerIds', 'read', 'prev', 'onFailure', 'transaction', 'snapshot', 'bindings', 'attributes',
  'targetsFromBinding', 'flag', 'phases', 'fromLocationIds', 'toLocationIds', 'bidirectional', 'discardTarget', 'skillTarget', 'manaDiscount', 'preventManaCost', 'refundManaBonus',
  'requiredServantId', 'servantId', 'deckCardIds', 'skillCardIds', 'revealTrueName',
  'counterKey', 'grantSourcePower', 'removeTarget', 'placeTarget', 'maxAssignments', 'definitionIds',
  'maxHelperManaPerPlayer', 'helperRewardVp',

]);

export function isControllerSkillManaExceptionCandidate(a: AuthoringAbility | RuleNode): boolean {
  return nodes(a.ruleModifiers).some(m=>['skill_zone_mana_requirement','skill_zone_mana_at_least'].includes(str(m.rule)) && node(m.scope).subject === 'controller' && node(m.scope).object === undefined);
}
export function isAcceptedControllerSkillManaException(a: AuthoringAbility | RuleNode): boolean {
  if (!isControllerSkillManaExceptionCandidate(a) || a.kind !== 'passive' || node(a.execution).mode !== 'automatic' ||
      node(a.activation).trigger !== 'while_active' || Object.keys(node(a.activation)).length !== 1 ||
      ['conditions','targets','effects','cost','creates'].some(k=>nodes((a as RuleNode)[k]).length) ||
      ['lifecycle','visibility','limit'].some(k=>Object.keys(node((a as RuleNode)[k])).length)) return false;
  const response = node(a.responseWindow);
  if (Object.keys(response).some(k=>!['order','passBehavior'].includes(k)) ||
      (response.order !== undefined && response.order !== 'turn_order') || (response.passBehavior !== undefined && response.passBehavior !== 'decline_this_window')) return false;
  const mods=nodes(a.ruleModifiers),m=mods[0];
  return mods.length === 1 && !!m && m.operation === 'ignore' &&
    ['skill_zone_mana_requirement','skill_zone_mana_at_least'].includes(str(m.rule)) &&
    node(m.scope).subject === 'controller' && Object.keys(node(m.scope)).length === 1 &&
    Object.keys(m).every(k=>['id','printedClause','operation','rule','scope'].includes(k));
}
/** Exact dual-signed source-instance Treasury shapes; not a general multiplier ABI. */
export function isAcceptedSourceCardModifier(n: RuleNode): boolean {
  if (n.duration !== 'this_round' || n.sourceMustRemainActive !== true ||
      Object.keys(node(n.scope)).length !== 1 || node(n.scope).subject !== 'source_card') return false;
  if (n.type === 'power_bonus') return n.operation === 'multiply' && n.rule === 'attack.currentPower' && n.amount === 2 &&
    Object.keys(n).every(k => ['type','operation','rule','amount','scope','duration','sourceMustRemainActive'].includes(k));
  return n.type === 'attribute_bonus' && n.attributesFromBinding === 'treasury_discarded' &&
    Object.keys(n).every(k => ['type','attributesFromBinding','scope','duration','sourceMustRemainActive'].includes(k));
}
export function isAcceptedSourceBoundAggregate(n: RuleNode): boolean {
  return n.type === 'power_bonus' && n.operation === 'add' && n.aggregate === 'total' && n.duration === 'this_round' &&
    n.sourceMustRemainActive === true && Number.isSafeInteger(n.amount) && Number(n.amount) >= 0 &&
    Object.keys(node(n.scope)).length === 1 && node(n.scope).subject === 'controller' &&
    Object.keys(n).every(k=>['type','operation','aggregate','scope','amount','duration','sourceMustRemainActive'].includes(k));
}
function invalidSourceBoundAggregate(value: unknown, permittedModifier?: RuleNode): boolean {
  if (value === permittedModifier) return false;
  if (Array.isArray(value)) return value.some(child => invalidSourceBoundAggregate(child, permittedModifier));
  if (!value || typeof value !== 'object') return false;
  const n=node(value);
  return (n.sourceMustRemainActive !== undefined && !isAcceptedSourceBoundAggregate(n) && !isAcceptedSourceCardModifier(n)) || Object.values(n).some(child => invalidSourceBoundAggregate(child, permittedModifier));
}
function containsSourceBoundAggregate(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsSourceBoundAggregate);
  if (!value || typeof value !== 'object') return false;
  const n = node(value);
  return Object.prototype.hasOwnProperty.call(n,'sourceMustRemainActive') || Object.values(n).some(containsSourceBoundAggregate);
}
export function isAcceptedTerrainLayer(n: RuleNode): boolean {
  return n.type === 'terrain_bonus' && ['base','final'].includes(str(n.layer)) && n.operation === 'add' &&
    n.duration === 'this_round' && Number.isSafeInteger(n.amount) && Number(n.amount) >= 0 &&
    Object.keys(node(n.scope)).length === 1 && node(n.scope).subject === 'controller' &&
    Object.keys(n).every(k => ['type','operation','scope','amount','duration','layer'].includes(k));
}
function invalidTerrainLayer(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(invalidTerrainLayer);
  if (!value || typeof value !== 'object') return false;
  const n = node(value);
  return (n.layer !== undefined && !isAcceptedTerrainLayer(n)) || Object.values(n).some(invalidTerrainLayer);
}
/** Load an object or JSON text. Unsupported mechanics are retained as report entries and disabled. */
export function isAcceptedLocationManaTrigger(ability: AuthoringAbility): boolean {
  const effect = ability.effects[0];
  if (ability.kind !== 'forced_trigger' || ability.activation.requiresSourceState !== 'active' ||
      Object.keys(ability.activation).length !== 2 || ability.effects.length !== 1 || !effect ||
      Object.keys(effect).length !== 2 || ability.targets.length || ability.cost.length || ability.creates.length ||
      ability.ruleModifiers.length || Object.keys(ability.lifecycle).length || Object.keys(ability.limit).length ||
      ability.responseWindow.opens) return false;
  if (effect.type === 'grant_same_location_mana_then_close_source') {
    return effect.amount === 3 && ability.activation.trigger === 'after_controller_loses_battle' && ability.conditions.length === 0;
  }
  const required = ['event_player_is_opponent', 'event_location_equals_controller', 'controller_at_battlefield'];
  return effect.type === 'drain_entering_opponent_mana' && effect.amount === 2 &&
    ability.activation.trigger === 'after_controller_enters_location' && ability.conditions.length === required.length &&
    required.every(type => ability.conditions.some(condition => condition.type === type && Object.keys(condition).length === 1));
}

export const STRONGER_MATCHING_ATTACK_WIN_CONDITION = 'winner_faced_stronger_matching_attack';

export function isPostScoringAttackComparisonPenalty(ability: AuthoringAbility | RuleNode): boolean {
  const activation = node(ability.activation);
  const conditions = nodes(ability.conditions);
  const effects = nodes(ability.effects);
  const effect = effects[0];
  return ability.kind === 'forced_trigger' && activation.trigger === 'after_battle_ended' &&
    activation.requiresSourceState === 'active' && Object.keys(activation).length === 2 &&
    conditions.length === 1 && conditions[0]?.type === STRONGER_MATCHING_ATTACK_WIN_CONDITION &&
    Object.keys(conditions[0]).length === 1 && effects.length === 1 && effect?.type === 'adjust_victory_points' &&
    effect.amount === -3 && (effect.player === undefined || effect.player === 'controller') &&
    Object.keys(effect).every(key => ['type', 'player', 'amount'].includes(key)) &&
    !Object.keys(node(ability.limit)).length && !Object.keys(node(ability.lifecycle)).length && !node(ability.responseWindow).opens &&
    (['targets', 'cost', 'creates', 'ruleModifiers'] as const).every(key => ability[key] === undefined ||
      (Array.isArray(ability[key]) && (ability[key] as unknown[]).length === 0));
}

export function isBattleOpponentCountReward(ability: AuthoringAbility | RuleNode): boolean {
  const activation = node(ability.activation);
  const conditions = nodes(ability.conditions);
  const effects = nodes(ability.effects);
  const effect = effects[0];
  const amount = node(effect?.amount);
  return ability.kind === 'forced_trigger' && activation.trigger === 'after_controller_wins_battle' &&
    activation.requiresSourceState === 'active' && Object.keys(activation).length === 2 &&
    !Object.keys(node(ability.limit)).length && !Object.keys(node(ability.lifecycle)).length &&
    !node(ability.responseWindow).opens &&
    conditions.length === 1 && conditions[0]?.type === 'controller_won_battle' && Object.keys(conditions[0]).length === 1 &&
    effects.length === 1 && effect?.type === 'adjust_victory_points' &&
    (effect.player === undefined || effect.player === 'controller') &&
    Object.keys(effect).every(key => ['type', 'player', 'amount'].includes(key)) &&
    amount.op === 'var' && amount.var === 'battle_opponent_count' && Object.keys(amount).length === 2 &&
    (['targets', 'cost', 'creates', 'ruleModifiers'] as const).every(key => ability[key] === undefined ||
      (Array.isArray(ability[key]) && (ability[key] as unknown[]).length === 0));
}

export function loadAuthoringJson(input: unknown): AuthoringPack {
  const root = node(typeof input === 'string' ? JSON.parse(input) : structuredClone(input));
  if (root.schemaVersion !== 'fd-card-authoring-v1' || !Array.isArray(root.cards) || !str(root.id)) throw new Error('Invalid authoring archive');
  const report: AdapterReportEntry[] = [];
  const cards: Record<string, AuthoringCard> = Object.create(null) as Record<string, AuthoringCard>;
  for (const raw of nodes(root.cards)) {
    const cardId = str(raw.id);
    if (!cardId || cards[cardId] || !Array.isArray(raw.abilities)) throw new Error('Invalid or duplicate card definition');
    const collectResultVars = (value: unknown): string[] => {
      if (Array.isArray(value)) return value.flatMap(collectResultVars);
      if (!value || typeof value !== 'object') return [];
      const n = node(value);
      return [str(n.resultVar), ...Object.values(n).flatMap(collectResultVars)].filter(Boolean);
    };
    const boundVariables = new Map(nodes(raw.abilities).map(a => [str(a.id), [
      ...nodes(Array.isArray(a.cost) ? a.cost : a.cost ? [a.cost] : []).filter(c => c.type === 'pay_mana').map(c => str(node(c.amount).var)).filter(Boolean),
      ...nodes(a.bindings).map(b => str(b.id)).filter(Boolean),
      ...collectResultVars(a.effects),
      ...collectResultVars(a.creates),
    ]]));
    const issue = (path: string, reason: string, abilityId?: string, status: ExecutionMode = 'unsupported') => {
      report.push({ cardId, ...(abilityId ? { abilityId } : {}), path, status, reason,
        suggestedImplementation: 'Add a validated handler and behavioral tests for this field before enabling automation.' });
    };
    // B-EXPRESSION-AST-SPEC: arity / depth / budget validation for every formula node.
    const formulaArity: Record<string, { min: number; max: number }> = {
      const: { min: 0, max: 1 }, var: { min: 0, max: 0 }, add: { min: 1, max: 64 }, multiply: { min: 1, max: 64 },
      min: { min: 1, max: 64 }, ceil: { min: 1, max: 1 }, floor: { min: 1, max: 1 }, divide: { min: 2, max: 2 },
      count_cards: { min: 0, max: 0 }, gt: { min: 1, max: 2 }, lte: { min: 1, max: 2 },
    };
    const storedIds = declaredStoredCardValueIds(raw);
    const validateStoredNodes = (value: unknown, path: string, role: UsageRole, abilityId?: string): void => {
      if (Array.isArray(value)) { value.forEach((item, index) => validateStoredNodes(item, `${path}[${index}]`, role, abilityId)); return; }
      if (!value || typeof value !== 'object') return;
      const entry = node(value);
      if (entry.formulaRef === 'card.storedValue' &&
          (role !== 'formula' && role !== 'costAmount' || !isStoredCardValueId(entry.id) || !storedIds.has(entry.id) ||
           Object.keys(entry).some(key => key !== 'formulaRef' && key !== 'id'))) {
        issue(path, 'Stored values require a consumed field and a declared same-card safe ID', abilityId);
      }
      if (entry.type === 'store_card_value') {
        if (entry.id === firstActivationStoredValueId(raw)) issue(path, 'Native first activation values cannot be overwritten', abilityId);
        if (role !== 'effect' || !isStoredCardValueId(entry.id) || Object.keys(entry).some(key => !['type', 'id', 'value'].includes(key))) {
          issue(path, 'Stored writes require an effect position and safe ID', abilityId);
        }
        validateFormulaNode(entry.value as RuleNode, `${path}.value`, abilityId);
      }
      for (const [key, child] of Object.entries(entry)) validateStoredNodes(child, `${path}.${key}`, usageChildRole(role, key, entry), abilityId);
    };
    const usageReferenceIssue = (n: RuleNode, abilityId?: string): string | undefined => {
      const counted = nodes(raw.abilities).find(ability => str(ability.id) === str(n.id));
      if (!abilityId || !counted || str(node(counted.limit).type) !== 'per_round' ||
        Object.keys(n).some(key => key !== 'formulaRef' && key !== 'id')) {
        return 'Usage references require a declared same-card per_round ability';
      }
      return undefined;
    };
    const validateFormulaNode = (root: RuleNode, path: string, abilityId?: string): void => {
      let budget = 64;
      const visit = (value: unknown, depth: number, nodePath: string): void => {
        if (--budget < 0) { issue(nodePath, 'Formula exceeds the node budget', abilityId); return; }
        if (depth > 8) { issue(nodePath, 'Formula exceeds the nesting depth limit', abilityId); return; }
        if (typeof value === 'number') {
          if (!Number.isFinite(value) || Math.abs(value) > 1_000_000) issue(nodePath, 'Formula literal outside the allowed bound', abilityId);
          return;
        }
        if (!value || typeof value !== 'object' || Array.isArray(value)) { issue(nodePath, 'Formula must be a controlled AST', abilityId); return; }
        const current = value as RuleNode;
        const op = str(current.op);
        if (!op) {
          if (str(current.formulaRef) === 'ability.usesThisRound') {
            const reason = usageReferenceIssue(current, abilityId);
            if (reason) issue(`${nodePath}.formulaRef`, reason, abilityId);
          } else if (!str(current.var) && !['cardFace.basePower', 'card.storedValue'].includes(str(current.formulaRef))) issue(nodePath, 'Formula node requires op or var', abilityId);
          return;
        }
        const arity = formulaArity[op];
        if (!arity) { issue(`${nodePath}.op`, `Unmapped formula: ${op}`, abilityId); return; }
        const args = Array.isArray(current.args) ? current.args : [];
        const hasLeftRight = current.left !== undefined || current.right !== undefined;
        const count = args.length || (hasLeftRight ? [current.left, current.right].filter((entry) => entry !== undefined).length : 0);
        if (count < arity.min || count > arity.max) issue(`${nodePath}.args`, `Formula '${op}' requires ${arity.min}..${arity.max} operands, got ${count}`, abilityId);
        args.forEach((arg, index) => visit(arg, depth + 1, `${nodePath}.args[${index}]`));
        if (current.left !== undefined) visit(current.left, depth + 1, `${nodePath}.left`);
        if (current.right !== undefined) visit(current.right, depth + 1, `${nodePath}.right`);
      };
      visit(root, 0, path);
    };
    let declaredResultBindings = new Set<string>();
    let permittedSourceBaseMultiplier: RuleNode | undefined;
    const scan = (value: unknown, path: string, abilityId?: string): void => {
      if (Array.isArray(value)) { value.forEach((v, i) => scan(v, `${path}[${i}]`, abilityId)); return; }
      if (!value || typeof value !== 'object') return;
      const n = node(value);
      if (['drain_entering_opponent_mana', 'grant_same_location_mana_then_close_source'].includes(str(n.type)) && path !== 'effects[0]') {
        issue(path, 'Location mana trigger requires a direct effect', abilityId);
      }
      if (n.type === REVEAL_SELECTED_HAND_FOR_PRINTED_POWER && path !== 'effects[0]') {
        issue(path, 'Selected hand reveal requires its direct action effect', abilityId);
      }
      if (n.type === STRONGER_MATCHING_ATTACK_WIN_CONDITION &&
          (path !== 'conditions[0]' || !nodes(raw.abilities).some(ability =>
            ability.id === abilityId && isPostScoringAttackComparisonPenalty(ability)))) {
        issue(path, 'Stronger matching attack comparison requires the exact post-scoring penalty', abilityId);
      }
      if (n.type === 'player_flag_number_not_current_round') {
        if (!path.startsWith('conditions')) issue(path, n.key === 'combatWinRound'
          ? 'Current-round combat-win absence condition is supported only under ability conditions'
          : 'Current-round combat-loss absence condition is supported only under ability conditions', abilityId);
        else if (!isAcceptedCurrentRoundCombatLossAbsenceCondition(n) && !isAcceptedCurrentRoundCombatWinAbsenceCondition(n)) {
          issue(path, n.key === 'combatWinRound'
            ? 'Unsupported current-round combat-win absence condition shape'
            : 'Unsupported current-round combat-loss absence condition shape', abilityId);
        }
        return;
      }
      if (n.type === 'add_status' && !path.startsWith('effects')) {
        issue(path, 'Player-status assignment is supported only by the exact game-start effect envelope', abilityId);
      }
      if (n.type === 'source_revealed' && !isSourceRevealedCondition(n)) issue(path, 'source_revealed must use the exact no-argument condition shape', abilityId);
      if (n.type === 'controlled_by_event_battle_opponent_at_controller_location' && !isEventBattleOpponentAttackConstraint(n)) issue(path, 'battle-opponent target constraint must use the exact shape', abilityId);
      if (n.type === 'grant_controller_basic_attack_double_base_remove_action_while_source_revealed' && !isGrantBasicDoubleRemoveEffect(n)) issue(path, 'revealed-source basic-action grant must use the exact supported shape', abilityId);
      if (n.type === 'gain_attribute_if_owned_definition_revealed' && !isConditionalAttributeGrantEffect(n)) issue(path, 'revealed-definition attribute grant must use the exact supported shape', abilityId);
      if (n.type === 'gain_mana_equal_selected_card_paid_cost' && !isGainManaEqualSelectedPaidCostEffect(n)) issue(path, 'selected-card paid-cost mana effect must use the exact supported shape', abilityId);
      const reactionEffect = containsReactionCounterPrivilegedNode(n) &&
        [ARM_OPPONENT_ACTION_REACTION_COUNTER_EFFECT, HALVE_REACTION_COUNTER_AFTER_BATTLE_EFFECT,
          SPEND_REACTION_COUNTER_MOVE_ONE_EFFECT, SPEND_REACTION_COUNTER_PLAY_TOP_EFFECT, SPEND_REACTION_COUNTER_PLAY_HAND_FREE_EFFECT,
          PAY_MANA_GAIN_REACTION_COUNTER_EFFECT, DOUBLE_SOURCE_BASE_POWER_IF_MOVED_EFFECT].includes(n.type as never);
      const exactRecycleNode = isAutomaticRecycleKeepGainCounterEffect(n) || isSpendCounterIgnoreBattleLossEffect(n) ||
        isDiscardBasicReplayCounterEffect(n) || isPhysicalCardReplayGrowthEffect(n);
      const commanderNode = containsCommanderLifecyclePrivilegedNode({ type: n.type }) || isDefinitionSetActiveCardCountAtLeastCondition(n);
      for (const key of Object.keys(n)) if (!mechanicKeys.has(key) &&
          !(isBattleLuckCloseDrawPlayEffect(n) && ['discardAttribute', 'maxClosePerOpponent', 'excludePerGame', 'refund',
            'drawCount', 'playDrawnCard', 'immediatePlayQuota', 'actionAbilityPermission'].includes(key)) &&
          !(isRevealHandRoundPowerEffect(n) && ['minBasePower', 'perCard'].includes(key)) &&
          !(commanderNode && ['definitionIds', 'activeOnly', 'sourceZone', 'destinationZone'].includes(key)) &&
          !(n.type === JOINT_OTHER_ATTACK_MODIFIER_EFFECT && key === 'manaCostIncrease') &&
          !(n.type === SAME_BATTLEFIELD_TURN_ORDER_ATTACK_EFFECT && key === 'lossVp') && !exactRecycleNode && !reactionEffect &&
        !(n.type === 'create_temporary_attack' && ['basePower', 'basic', 'cardId', 'residual'].includes(key)) &&
        !(n.type === 'close_cards' && ['ratio', 'cardId', 'cardIds', 'selection'].includes(key)) &&
        !(n.type === 'power_bonus' && key === 'starts')) issue(`${path}.${key}`, 'Unmapped mechanic field', abilityId);
      if (n.type === 'power_bonus' && n.starts !== undefined && !['immediate', 'next_round'].includes(str(n.starts))) {
        issue(`${path}.starts`, 'Unsupported power_bonus starts value', abilityId);
      }
      if (n.type === 'reveal_source_card' && n.requiredServantId !== undefined && !str(n.requiredServantId)) {
        issue(`${path}.requiredServantId`, 'reveal_source_card requiredServantId must be a non-empty string', abilityId);
      }
      if (n.type === 'replace_controller_servant' && (
        !str(n.servantId) ||
        !Array.isArray(n.deckCardIds) || n.deckCardIds.length === 0 || !n.deckCardIds.every(x => typeof x === 'string' && x.length > 0) ||
        !Array.isArray(n.skillCardIds) || n.skillCardIds.length === 0 || !n.skillCardIds.every(x => typeof x === 'string' && x.length > 0) ||
        (n.revealTrueName !== undefined && typeof n.revealTrueName !== 'boolean') ||
        (n.requiredServantId !== undefined && !str(n.requiredServantId))
      )) {
        issue(path, 'replace_controller_servant requires non-empty servantId, deckCardIds, skillCardIds, and valid optional flags', abilityId);
      }
      if (n.type === 'remove_selected_cards_and_accumulate_base_power' && (
        !str(n.target) || !str(n.counterKey) ||
        (n.grantSourcePower !== undefined && typeof n.grantSourcePower !== 'boolean')
      )) {
        issue(path, 'remove_selected_cards_and_accumulate_base_power requires non-empty target and counterKey', abilityId);
      }
      if (n.type === 'temporarily_remove_attack_and_place_hand_card' && (!str(n.removeTarget) || !str(n.placeTarget))) {
        issue(path, 'temporarily_remove_attack_and_place_hand_card requires non-empty removeTarget and placeTarget', abilityId);
      }
      if (n.type === 'override_card_attributes_until_round_end' && (
        !str(n.target) || !Array.isArray(n.attributes) || n.attributes.length === 0 ||
        !n.attributes.every(x => typeof x === 'string' && x.length > 0) ||
        (n.maxAssignments !== undefined && (!Number.isSafeInteger(n.maxAssignments) || Number(n.maxAssignments) < 1))
      )) {
        issue(path, 'override_card_attributes_until_round_end requires non-empty target, attributes, and positive maxAssignments', abilityId);
      }
      if (n.type === 'close_same_location_skill_with_volunteer_mana' && (
        !str(n.target) ||
        (n.maxHelperManaPerPlayer !== undefined && n.maxHelperManaPerPlayer !== 1) ||
        (n.helperRewardVp !== undefined && (!Number.isSafeInteger(n.helperRewardVp) || Number(n.helperRewardVp) < 0))
      )) {
        issue(path, 'close_same_location_skill_with_volunteer_mana requires non-empty target, maxHelperManaPerPlayer=1, and valid helperRewardVp', abilityId);
      }
      if (n.type === 'restart_round_from_preparation') {
        const ab = nodes(raw.abilities).find(entry => entry.id === abilityId);
        if (str(node(ab?.activation).trigger) !== 'before_controller_loses_battle' ||
            Object.keys(n).some(k => !['type', 'id', 'printedClause'].includes(k))) {
          issue(path, 'restart_round_from_preparation requires before_controller_loses_battle trigger and exact shape', abilityId);
        }
      }
      if (n.type === 'activate_facedown_attack_in_combat') {
        const hasMult = n.costMultiplier !== undefined;
        const hasFixed = n.fixedManaCost !== undefined;
        const multOk = !hasMult || (Number.isSafeInteger(n.costMultiplier) && Number(n.costMultiplier) >= 1);
        const fixedOk = !hasFixed || (Number.isSafeInteger(n.fixedManaCost) && Number(n.fixedManaCost) >= 0);
        const usesOk = n.actionAbilityUses === undefined || (Number.isSafeInteger(n.actionAbilityUses) && Number(n.actionAbilityUses) >= 1);
        if (!str(n.target) || (hasMult === hasFixed) || !multOk || !fixedOk || !usesOk) {
          issue(path, 'activate_facedown_attack_in_combat requires target, exactly one of positive costMultiplier or non-negative fixedManaCost, and positive actionAbilityUses', abilityId);
        }
      }
      if (n.type === 'settle_facedown_stratagems' && (
        n.stealVpAmount !== undefined && (!Number.isSafeInteger(n.stealVpAmount) || Number(n.stealVpAmount) < 1)
      )) {
        issue(path, 'settle_facedown_stratagems requires positive integer stealVpAmount', abilityId);
      }
      if (n.type === 'remove_source_and_replace_hand_with_cards' && (
        !str(n.cardId) || !Number.isSafeInteger(n.count) || Number(n.count) < 1
      )) {
        issue(path, 'remove_source_and_replace_hand_with_cards requires non-empty cardId and positive integer count', abilityId);
      }
      if (n.type === 'start_shop_auction') {
        const idsOk = Array.isArray(n.shopDeckCardIds) && n.shopDeckCardIds.length > 0 &&
          n.shopDeckCardIds.every(x => typeof x === 'string' && x.length > 0);
        const drawOk = n.drawCount === undefined || (Number.isSafeInteger(n.drawCount) && Number(n.drawCount) >= 1);
        const costOk = n.buyoutVpCost === undefined || (Number.isSafeInteger(n.buyoutVpCost) && Number(n.buyoutVpCost) >= 1);
        const iwOk = n.instantWinCardId === undefined || (typeof n.instantWinCardId === 'string' && n.instantWinCardId.length > 0);
        const zoneOk = n.awardZone === undefined || n.awardZone === 'skill' || n.awardZone === 'hand';
        if (!idsOk || !drawOk || !costOk || !iwOk || !zoneOk) {
          issue(path, 'start_shop_auction requires non-empty shopDeckCardIds, positive drawCount/buyoutVpCost, valid instantWinCardId and awardZone', abilityId);
        }
      }
      if (n.type === 'drain_engaged_opponents_mana_or_defeat' && (
        n.manaLossThreshold !== undefined && (!Number.isSafeInteger(n.manaLossThreshold) || Number(n.manaLossThreshold) < 1)
      )) {
        issue(path, 'drain_engaged_opponents_mana_or_defeat requires positive integer manaLossThreshold', abilityId);
      }
      if (n.type === 'close_same_battlefield_basic_and_both_lose_vp' && (
        !str(n.target) ||
        (n.vpLoss !== undefined && (!Number.isSafeInteger(n.vpLoss) || Number(n.vpLoss) < 1))
      )) {
        issue(path, 'close_same_battlefield_basic_and_both_lose_vp requires non-empty target and positive integer vpLoss', abilityId);
      }
      if (n.type === 'optional_pay_mana_or_close_source' && (
        !Number.isSafeInteger(n.manaCost) || Number(n.manaCost) < 1
      )) {
        issue(path, 'optional_pay_mana_or_close_source requires positive integer manaCost', abilityId);
      }
      if (n.type === 'increment_source_permanent_power' && (
        (n.amount !== undefined && (!Number.isSafeInteger(n.amount) || Number(n.amount) < 1)) ||
        (n.maxBonus !== undefined && (!Number.isSafeInteger(n.maxBonus) || Number(n.maxBonus) < 1))
      )) {
        issue(path, 'increment_source_permanent_power requires positive integer amount and maxBonus', abilityId);
      }
      if (n.type === 'defeat_and_close_attribute_controllers_at_battlefield' && !str(n.attribute)) {
        issue(path, 'defeat_and_close_attribute_controllers_at_battlefield requires non-empty attribute', abilityId);
      }
      if (n.type === 'gain_next_round_total_power_from_selected_attack' && !str(n.target)) {
        issue(path, 'gain_next_round_total_power_from_selected_attack requires non-empty target', abilityId);
      }
      if (n.type === 'grant_post_activation_basic_power_and_same_attr_bonus' && (
        (n.basicPowerBonus !== undefined && (!Number.isSafeInteger(n.basicPowerBonus) || Number(n.basicPowerBonus) < 1)) ||
        (n.sameAttributeTotalPowerBonus !== undefined && (!Number.isSafeInteger(n.sameAttributeTotalPowerBonus) || Number(n.sameAttributeTotalPowerBonus) < 1)) ||
        (n.minSameAttributeAttacks !== undefined && (!Number.isSafeInteger(n.minSameAttributeAttacks) || Number(n.minSameAttributeAttacks) < 2))
      )) {
        issue(path, 'grant_post_activation_basic_power_and_same_attr_bonus requires valid positive integer bonuses and minSameAttributeAttacks >= 2', abilityId);
      }
      if (n.type === 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss' && (
        !str(n.target) || !str(n.attribute) ||
        (n.extraUseManaCost !== undefined && (!Number.isSafeInteger(n.extraUseManaCost) || Number(n.extraUseManaCost) < 0))
      )) {
        issue(path, 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss requires non-empty target, attribute, and valid extraUseManaCost', abilityId);
      }
      if (['edison_galvanic_battery', 'edison_mass_production', 'edison_wfd_has_battle_magic'].includes(str(n.type))) {
        const ability = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const activation = node(ability?.activation);
        const isCondition = n.type === 'edison_wfd_has_battle_magic';
        const expected = n.type === 'edison_galvanic_battery'
          ? cardId === 'servant.edison.skill.sc-edison-1' && abilityId === 'sc-edison-1.galvanic-battery' &&
            ability?.kind === 'phase_action' && activation.phase === 'combat' &&
            activation.opens === 'controller_combat_action_window' && node(ability.limit).type === 'per_round' &&
            node(ability.limit).uses === 1 && node(ability.limit).scope === 'this_card'
          : n.type === 'edison_mass_production'
            ? cardId === 'servant.edison.skill.sc-edison-2' && abilityId === 'sc-edison-2.mass-production' &&
              ability?.kind === 'residual' && activation.trigger === 'after_player_deployed_to_location' &&
              activation.eventLocationId === 'magic_workshop'
            : cardId === 'servant.edison.skill.sc-edison-3' && abilityId === 'sc-edison-3.close-after-magic-battle' &&
              ability?.kind === 'forced_trigger' && activation.trigger === 'after_battle_ended' &&
              nodes(ability.effects).length === 1 && nodes(ability.effects)[0]?.type === 'close_source_card';
        if (!expected || Object.keys(n).length !== 1 || activation.requiresSourceState !== 'active' ||
            !path.includes(isCondition ? 'conditions' : 'effects') ||
            (!isCondition && nodes(ability?.effects).length !== 1) ||
            nodes(ability?.targets).length || nodes(ability?.cost).length || nodes(ability?.creates).length ||
            nodes(ability?.ruleModifiers).length || str(node(ability?.execution).mode || 'automatic') !== 'automatic') {
          issue(path, 'Edison native behavior is restricted to its exact printed source and window', abilityId);
        }
      }
      if (n.type === 'kotarou_offer_stratagem') {
        const ability = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const activation = node(ability?.activation);
        if (cardId !== 'servant.kotarou.skill.sc-kotarou-3' || abilityId !== 'sc-kotarou-3.offer-stratagem' ||
            ability?.kind !== 'forced_trigger' || activation.trigger !== 'on_card_played' ||
            activation.requiresSourceState !== 'active' || !path.includes('effects') || Object.keys(n).length !== 1 ||
            nodes(ability?.effects).length !== 1 || nodes(ability?.targets).length || nodes(ability?.cost).length ||
            nodes(ability?.creates).length || nodes(ability?.ruleModifiers).length || str(node(ability?.execution).mode || 'automatic') !== 'automatic') {
          issue(path, 'Stratagem offer belongs to the exact Kotarou play trigger', abilityId);
        }
      }
      if (n.type === 'kotarou_used_presence_concealment') {
        const ability = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const activation = node(ability?.activation);
        const effects = nodes(ability?.effects);
        if (cardId !== 'servant.kotarou.skill.sc-kotarou-2' || abilityId !== 'sc-kotarou-2.wind-crane' ||
            ability?.kind !== 'residual' || activation.trigger !== 'after_battle_ended' ||
            activation.requiresSourceState !== 'active' || !path.includes('conditions') || Object.keys(n).length !== 1 ||
            effects.length !== 2 || effects[0]?.type !== 'reveal_information' || effects[0]?.subject !== 'controller.servant' ||
            effects[0]?.scope !== 'servant_package' || effects[1]?.type !== 'close_source_card' ||
            nodes(ability?.targets).length || nodes(ability?.cost).length || nodes(ability?.creates).length ||
            nodes(ability?.ruleModifiers).length || str(node(ability?.execution).mode || 'automatic') !== 'automatic') {
          issue(path, 'Wind-crane only checks actual use on the exact Kotarou source', abilityId);
        }
      }
      if (n.type === 'nursery_grief_matches_engaged_basic') {
        const ability = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const activation = node(ability?.activation);
        if (cardId !== 'servant.nursery.skill.sc-nursery-3' || abilityId !== 'sc-nursery-3.same-basic-close' ||
            ability?.kind !== 'residual' || activation.trigger !== 'after_battle_ended' ||
            activation.requiresSourceState !== 'active' || !path.includes('conditions') || Object.keys(n).length !== 1 ||
            nodes(ability?.effects).length !== 1 || nodes(ability?.effects)[0]?.type !== 'close_source_card' ||
            nodes(ability?.targets).length || nodes(ability?.cost).length || nodes(ability?.creates).length ||
            nodes(ability?.ruleModifiers).length || str(node(ability?.execution).mode || 'automatic') !== 'automatic') {
          issue(path, 'Grief matching is restricted to Jabberwock’s battle-terminal close', abilityId);
        }
      }
      if (n.type === 'ryouma_discard_strength_for_power') {
        const ability = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const activation = node(ability?.activation);
        const effects = nodes(ability?.effects);
        const costs = nodes(ability?.cost);
        if (cardId !== 'servant.ryouma.skill.sc-ryouma-3' || abilityId !== 'sc-ryouma-3.dragon-wrath' ||
            ability?.kind !== 'phase_action' || activation.phase !== 'action' || activation.opens !== 'controller_action_window' ||
            activation.requiresSourceState !== 'active' || !path.includes('effects') || Object.keys(n).length !== 1 ||
            effects.length !== 2 || effects[0]?.type !== 'draw_cards' || effects[0]?.count !== 2 || effects[1]?.type !== n.type ||
            costs.length !== 1 || costs[0]?.type !== 'pay_mana' || costs[0]?.amount !== 3 ||
            nodes(ability?.targets).length || nodes(ability?.creates).length || nodes(ability?.ruleModifiers).length ||
            str(node(ability?.execution).mode || 'automatic') !== 'automatic') {
          issue(path, 'Dragon Wrath must pay 3, draw 2, then offer exact hand discards', abilityId);
        }
      }
      if (['ryouma_matched_batch_offer','ryouma_blade_agility_bonus','ryouma_blade_was_used'].includes(str(n.type))) {
        const a = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const activation = node(a?.activation);
        const isBlade = cardId === 'servant.ryouma.skill.sc-ryouma-2';
        const offer = n.type === 'ryouma_matched_batch_offer';
        const bonus = n.type === 'ryouma_blade_agility_bonus';
        const valid = offer
          ? (isBlade && abilityId === 'sc-ryouma-2.double-strength' ||
            cardId === 'servant.ryouma.skill.sc-ryouma-3' && abilityId === 'sc-ryouma-3.double-agility') &&
            a?.kind === 'optional_trigger' && activation.trigger === 'on_card_played'
          : isBlade && a?.kind === 'residual' && activation.requiresSourceState === 'active' &&
            (bonus && abilityId === 'sc-ryouma-2.ship-plans' && activation.trigger === 'on_card_played' ||
              !bonus && abilityId === 'sc-ryouma-2.ship-plans-close' && activation.trigger === 'round_end' &&
              nodes(a.effects)[0]?.type === 'close_source_card');
        if (!valid || !path.includes(offer || bonus ? 'effects' : 'conditions') || Object.keys(n).length !== 1 ||
            nodes(a?.effects).length !== 1 || nodes(a?.targets).length || nodes(a?.cost).length ||
            nodes(a?.creates).length || nodes(a?.ruleModifiers).length || str(node(a?.execution).mode || 'automatic') !== 'automatic') {
          issue(path, 'Ryouma batch and residual effects are bound to their exact printed sources', abilityId);
        }
      }
      if (['molay_is_foreigner','molay_pilgrimage_close','molay_special_penalty','molay_friday_after_loss',
          'molay_friday_preparation','molay_tempt_location'].includes(str(n.type))) {
        const ability=nodes(raw.abilities).find(a=>a.id===abilityId);
        const activation=node(ability?.activation);
        const base='servant.molay.skill.sc-molay-';
        const expected = {
          molay_is_foreigner:[3,'sc-molay-3.foreigner-defeat','on_card_played','forced_trigger','conditions'],
          molay_pilgrimage_close:[1,'sc-molay-1.pre-combat-close','controller_combat_action_window','residual','effects'],
          molay_special_penalty:[1,'sc-molay-1.special-penalty','','phase_action','effects'],
          molay_friday_after_loss:[2,'sc-molay-2.friday-defeat','after_controller_loses_battle','forced_trigger','effects'],
          molay_friday_preparation:[2,'sc-molay-2.preparation','phase_changed','residual','effects'],
          molay_tempt_location:[3,'sc-molay-3.temptation','','phase_action','effects'],
        }[str(n.type)]!;
        if (cardId!==base+expected[0] || abilityId!==expected[1] || str(activation.trigger)!==expected[2] ||
            ability?.kind!==expected[3] || !path.includes(String(expected[4])) || Object.keys(n).length!==1 ||
            nodes(ability?.effects).length!==1 || nodes(ability?.cost).length || nodes(ability?.creates).length ||
            nodes(ability?.ruleModifiers).length || str(node(ability?.execution).mode||'automatic')!=='automatic' ||
            (expected[4]==='effects' && nodes(ability?.targets).length)) {
          issue(path,'Molay mechanic requires its exact printed card and activation',abilityId);
        }
      }
      if (n.type && !supportedTypes.has(str(n.type))) issue(`${path}.type`, `Unmapped type: ${str(n.type)}`, abilityId);
      if (n.op && !formulaOps.has(str(n.op))) issue(`${path}.op`, `Unmapped formula: ${str(n.op)}`, abilityId);
      if (n.op) validateFormulaNode(n, path, abilityId);
      if (typeof n.value === 'number' && (!Number.isFinite(n.value) || Math.abs(n.value) > 1_000_000)) {
        issue(`${path}.value`, 'Formula literal outside the allowed bound', abilityId);
      }
      const rawVarName = str(n.var ?? n.name);
      const resultRefOk = rawVarName.startsWith('result.') && declaredResultBindings.has(rawVarName.split('.')[1] ?? '');
      const serverMetric = (['controller.availableMana', 'controller.deployment_bonus', 'source_card_active_round_count', 'game.round_number', 'consecutive_play_rounds',
        'controller.movement_distance_this_round',
        'round.number', 'controller.players_moved_in_this_round', 'controller.mana_spent_this_round',
        'controller.battlefields_passed_or_stayed_this_round'] as string[]).includes(rawVarName) || resultRefOk ||
        (rawVarName.startsWith('controller.counter.') && rawVarName.length > 'controller.counter.'.length) ||
        (rawVarName === 'battle_opponent_count' && path === 'effects[0].amount' &&
          nodes(raw.abilities).some(ability => ability.id === abilityId && isBattleOpponentCountReward(ability)));

      if ((n.var !== undefined || n.op === 'var') && !serverMetric &&
        !(abilityId && boundVariables.get(abilityId)?.includes(str(n.var ?? n.name)))) {
        issue(`${path}.var`, `Unbound server metric or variable: ${str(n.var ?? n.name)}`, abilityId);
      }
      if (n.formulaRef && n.formulaRef !== 'cardFace.basePower' && n.formulaRef !== 'card.storedValue' && n.formulaRef !== 'ability.usesThisRound') issue(`${path}.formulaRef`, 'Unmapped formula reference', abilityId);
      if (n.formulaRef === 'ability.usesThisRound') {
        const reason = usageReferenceIssue(n, abilityId);
        if (reason) issue(`${path}.formulaRef`, reason, abilityId);
      }
      if (n.owner && n.owner !== 'controller') issue(`${path}.owner`, 'Only controller ownership is supported', abilityId);
      if (n.player && n.player !== 'controller') issue(`${path}.player`, 'Only controller resource/movement effects are supported', abilityId);
      if (n.type === 'reveal_information') {
        const subject = str(n.subject);
        if (!['controller.servant', 'target.servant'].includes(subject)) issue(`${path}.subject`, 'Unsupported reveal subject', abilityId);
        if (subject === 'target.servant' && !str(n.targetRef)) issue(`${path}.targetRef`, 'Targeted reveal requires targetRef', abilityId);
      }
      if (['adjust_mana', 'adjust_victory_points', 'pay_mana', 'can_adjust_mana'].includes(str(n.type)) &&
        (n.amount === undefined || typeof n.amount === 'string' || typeof n.amount === 'boolean')) issue(`${path}.amount`, 'Expected a numeric amount or controlled AST', abilityId);
      if (n.type === 'move_card' && !str(n.target)) issue(`${path}.target`, 'Card movement requires a declared target reference', abilityId);
      if (n.resultVar && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(str(n.resultVar))) issue(`${path}.resultVar`, 'Result variable must be a stable identifier', abilityId);
      if (n.type === 'move_player' && !str(n.to)) issue(`${path}.to`, 'Player movement requires a destination target reference', abilityId);
      if (n.type === 'draw_cards' && (!Number.isSafeInteger(n.count) || Number(n.count) < 0)) issue(`${path}.count`, 'Draw count must be a nonnegative integer', abilityId);
      if (n.type === 'return_card_by_definition') {
        const hasDefinitionId = typeof n.definitionId === 'string' && n.definitionId.length > 0;
        const hasLinkedSkillId = typeof n.linkedSkillId === 'string' && n.linkedSkillId.length > 0;
        if (hasDefinitionId === hasLinkedSkillId) issue(`${path}.definitionId`, 'Definition return requires exactly one definitionId or linkedSkillId', abilityId);
        if (n.target !== 'controller' || n.destination !== 'master-skills' || n.createIfMissing !== true || n.face !== 'up' || n.active !== false) {
          issue(path, 'Unsupported controller master-skill definition-return shape', abilityId);
        }
      }
      if (['event_player_is_controller', 'event_player_is_opponent'].includes(str(n.type)) &&
        !Object.keys(n).every((key) => key === 'type')) {
        issue(path, 'Event-player relation condition must contain only type', abilityId);
      }
      if (['source_active', 'source_owned'].includes(str(n.type))) {
        if (!path.startsWith('conditions')) issue(path, 'Source-state condition is supported only under ability conditions', abilityId);
        if (!Object.keys(n).every((key) => key === 'type')) issue(path, 'Source-state condition must contain only type', abilityId);
      }
      if (['event_player_won_combat', 'event_player_lost_combat'].includes(str(n.type))) {
        if (!path.startsWith('conditions')) issue(path, 'Event combat outcome condition is supported only under ability conditions', abilityId);
        if (!Object.keys(n).every((key) => key === 'type')) issue(path, 'Event combat outcome condition must contain only type', abilityId);
      }
      if (str(n.type) === 'event_controller_was_engaged_before_entry') {
        const ability = nodes(raw.abilities).find(a => str(a.id) === abilityId);
        if (!path.startsWith('conditions') || !isAcceptedPreEntryEngagementCondition(n) ||
            node(ability?.activation).trigger !== 'after_controller_enters_location') {
          issue(path, 'Pre-entry engagement requires an exact type-only movement condition', abilityId);
        }
      }
      if (str(n.type) === 'event_location_equals_controller') {
        if (!path.startsWith('conditions')) issue(path, 'Event-location relation condition is supported only under ability conditions', abilityId);
        if (!isAcceptedEventLocationEqualsControllerCondition(n)) issue(path, 'Event-location relation condition must contain only type', abilityId);
      }
      if (n.type && path.startsWith('effects') && n.type !== 'close_cards' &&
          nodes(nodes(raw.abilities).find(a => str(a.id) === abilityId)?.targets).some(target =>
            target.selector === 'same_base_power_non_residual_attacks' &&
            (target.id === n.target || target.id === n.targetRef))) {
        issue(path, 'Automatic close targets may only be used by close_cards', abilityId);
      }
      if (n.type === 'close_cards') {
        const ability = nodes(raw.abilities).find(a => str(a.id) === abilityId);
        const target = nodes(ability?.targets).find(t => t.id === n.target && t.type === 'card_instance');
        const acceptedSameBasePower = !!target && target.selector === 'same_base_power_non_residual_attacks' &&
          node(target.scope).zone === 'attack_area' && node(target.scope).owner === 'any' && node(target.scope).controller === 'any' &&
          node(target.count).min === 0 && node(target.count).max === Number.MAX_SAFE_INTEGER;
        const acceptedEngagedBoardClose = !!target && !target.selector &&
          node(target.scope).zone === 'attack_area' && node(target.scope).controller === 'engaged_opponents_same_battlefield' &&
          (node(target.scope).owner === undefined || node(target.scope).owner === 'any') &&
          node(target.count).min === 0 && node(target.count).max === 1;
        const acceptedProportionalClose = !n.target && n.ratio === 'half_ceil' && typeof n.cardId === 'string' && n.cardId.length > 0 &&
          Object.keys(n).every(k => ['type', 'id', 'cardId', 'ratio', 'resultVar', 'bind'].includes(k));
        const acceptedExplicitIdsClose = !n.target && n.selection === 'all' && Array.isArray(n.cardIds) && n.cardIds.length > 0 &&
          n.cardIds.every((entry: unknown) => typeof entry === 'string' && entry.length > 0) &&
          Object.keys(n).every(k => ['type', 'id', 'cardIds', 'selection', 'resultVar', 'bind'].includes(k));
        if (!acceptedProportionalClose && !acceptedExplicitIdsClose && ((!acceptedSameBasePower && !acceptedEngagedBoardClose) ||
            Object.keys(n).some(k => !['type','id','target','resultVar','bind'].includes(k)))) {
          issue(path, 'Close requires a declared card target and an accepted selector/envelope', abilityId);
        }
      }
      if (n.type === 'base_power_at_most' && (typeof n.value !== 'number' || !Number.isFinite(n.value))) issue(`${path}.value`, 'Base power bound must be finite', abilityId);
      if (['move_card', 'move_source_card', 'move_all_remaining', 'create_card'].includes(str(n.type)) &&
        !['hand', 'deck', 'discard', 'field', 'skill', 'attack_area', 'removed_from_game'].includes(str(node(n.to).zone))) issue(`${path}.to.zone`, 'Unsupported or missing destination zone', abilityId);
      if (['move_source_event', 'move_event_card'].includes(str(n.type)) && !['event_deck', 'event_discard', 'event_outside_game', 'event_battlefield'].includes(str(node(n.to).zone))) {
        issue(`${path}.to.zone`, 'Unsupported or missing event destination zone', abilityId);
      }
      if (n.type === 'close_active_controlled_card' &&
          (!/^playRequirements\[\d+\]$/.test(path) || !isCloseActiveControlledCardRequirement(n))) {
        issue(path, 'Invalid active-card close play requirement', abilityId);
      }
      if (n.type === 'schedule_round_bonus') {
        const source = nodes(raw.abilities).find(ability => ability.id === abilityId);
        const activation = node(source?.activation);
        if (!isRoundPlayBonusEffect(n) || !nodes(source?.effects).includes(n) || source?.kind !== 'forced_trigger' ||
            activation.trigger !== 'on_card_played' || activation.requiresSourceState !== 'active' ||
            nodes(raw.playRequirements).filter(isCloseActiveControlledCardRequirement).length !== 1) {
          issue(path, 'Round bonus requires an active on-play source and an exact close prerequisite', abilityId);
        }
      }
      if (n.type === 'draw_restricted_play_pool' &&
          (!Number.isSafeInteger(n.count) || Number(n.count) < 1 || Number(n.count) > 10 ||
            Object.keys(n).some(k => !['type', 'id', 'count'].includes(k)))) {
        issue(path, 'Invalid draw_restricted_play_pool specification', abilityId);
      }
      if (n.type === 'discard_restricted_draw_to_play_skill' &&
          (!str(n.discardTarget) || !str(n.skillTarget) ||
            (n.manaDiscount !== undefined && (!Number.isSafeInteger(n.manaDiscount) || Number(n.manaDiscount) < 0 || Number(n.manaDiscount) > 20)) ||
            Object.keys(n).some(k => !['type', 'id', 'discardTarget', 'skillTarget', 'manaDiscount'].includes(k)))) {
        issue(path, 'Invalid discard_restricted_draw_to_play_skill specification', abilityId);
      }
      if (n.type === 'create_temporary_attack' && (!Number.isSafeInteger(n.count) || Number(n.count)<1 || Number(n.count)>20 || !Number.isSafeInteger(n.basePower) || Number(n.basePower)<0 || Number(n.basePower)>100 || !['力量','迅捷','魔术','特殊'].includes(str(n.attribute)) || typeof n.basic !== 'boolean' || (n.cardId !== undefined && (typeof n.cardId !== 'string' || n.cardId.length === 0)) || (n.residual !== undefined && typeof n.residual !== 'boolean'))) issue(path, 'Invalid temporary attack specification', abilityId);
      if (n.type === 'copy_temporary_attack' && !str(n.target)) issue(path, 'Copy requires a card target', abilityId);
      if (n.type === 'apply_defeat_status' && (!str(n.targetRef) ||
        (n.includeController !== undefined && typeof n.includeController !== 'boolean'))) {
        issue(path, 'Defeat requires a player targetRef', abilityId);
      }
      if (n.optionalCost && str(node(n.optionalCost).type) !== 'pay_mana') issue(`${path}.optionalCost`, 'Only optional mana payment is supported', abilityId);
      if (n.type === 'look_at_deck_top' && (n.resultZone !== 'looked_cards' || n.count === undefined)) issue(`${path}.resultZone`, 'Deck look requires a count and looked_cards temporary zone', abilityId);
      if (n.type === 'create_modifier' && node(n.modifier).type === 'power_bonus' &&
          node(n.modifier).operation === 'multiply' && (!permittedSourceBaseMultiplier || n.modifier !== permittedSourceBaseMultiplier) &&
          !isAcceptedSourceCardModifier(node(n.modifier))) {
        issue(path, 'Unsupported source card multiplier', abilityId);
      }
      if (n.type === 'create_modifier' && node(n.modifier).type === 'attribute_bonus') {
        const a = nodes(raw.abilities).find(a => str(a.id) === abilityId);
        const effects = nodes(a?.effects), index = effects.indexOf(n);
        const producer = effects.slice(0,index).find(e => e.type === 'move_all_remaining' && e.bind === node(n.modifier).attributesFromBinding);
        if (!isAcceptedSourceCardModifier(node(n.modifier)) || !producer || producer.from !== 'hand' ||
            node(producer.to).zone !== 'discard' || node(producer.to).owner !== 'controller' || producer.excluding !== undefined) {
          issue(path, 'Source attributes require same-ability actual own-hand discard binding', abilityId);
        }
      }
      if (n.type === 'set_zone_visibility') {
        const ability = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const publicHand = n.zone === 'hand' && n.owner === 'controller' && n.visibility === 'public' &&
          node(ability?.lifecycle).duration === 'this_round';
        if (!publicHand && (n.visibility !== 'public' || n.zone !== 'discard')) {
          issue(`${path}.visibility`, 'Visibility requires public discard or controller hand with this_round lifecycle', abilityId);
        }
      }
      if (n.type === 'shuffle_zone_into_deck' && (node(n.from).zone !== 'discard' || node(n.to).zone !== 'deck')) issue(`${path}.from`, 'Only discard-to-deck shuffle is supported', abilityId);
      for (const [key, child] of Object.entries(n)) scan(child, `${path}.${key}`, abilityId);
    };
    const face = node(raw.cardFace);
    scan(face.cost, 'cardFace.cost'); scan(face.basePower, 'cardFace.basePower'); scan(face.requirements, 'cardFace.requirements');
    if (face.hasReversalEffect !== undefined && typeof face.hasReversalEffect !== 'boolean') issue('cardFace.hasReversalEffect', 'Expected boolean reversal metadata');
    if (face.revealsTrueNameOnReverse !== undefined && typeof face.revealsTrueNameOnReverse !== 'boolean') issue('cardFace.revealsTrueNameOnReverse', 'Expected boolean reverse reveal metadata');
    if (face.revealsTrueNameOnReverse === true && face.hasReversalEffect !== true) issue('cardFace.revealsTrueNameOnReverse', 'Reverse reveal requires an authored reversal effect');
    if (face.semanticCategory !== undefined && face.semanticCategory !== OUTER_GOD_LIFE_CATEGORY) issue('cardFace.semanticCategory', 'Unsupported semantic card category');
    if (typeof face.basePower === 'string') issue('cardFace.basePower', 'String expressions are forbidden; provide a formula AST');
    scan(raw.playRequirements, 'playRequirements');
    validateStoredNodes(raw.playRequirements, 'playRequirements', 'dead');
    validateStoredNodes(node(raw.cardFace).cost, 'cardFace.cost', 'dead');
    const printedPower = node(raw.cardFace).basePower;
    const printedRef = node(node(printedPower).formula);
    const hasNativeStoredPowerInitializer = (firstActivationStoredValueId(raw) === printedRef.id && printedRef.formulaRef === 'card.storedValue') || (printedRef.formulaRef === 'card.storedValue' &&
      Object.keys(node(printedPower)).every(key => ['formula', 'printedExpression'].includes(key)) &&
      nodes(raw.abilities).some(ability => {
        const activation = node(ability.activation);
        const effects = nodes(ability.effects);
        const selection = nodes(ability.targets)[0];
        const move = effects[0];
        const write = effects[1];
        const args = node(write?.value).args;
        return ability.kind === 'residual' && activation.trigger === 'on_card_played' && activation.opens === 'immediate' &&
          Object.keys(activation).length === 2 && Object.keys(node(ability.limit)).length === 0 &&
          node(ability.execution).mode === 'automatic' &&
          !nodes(ability.conditions).length && !nodes(ability.cost).length && !nodes(ability.creates).length &&
          nodes(ability.targets).length === 1 && selection?.type === 'card_instance' &&
          node(selection.scope).zone === 'discard' && node(selection.scope).owner === 'controller' &&
          node(selection.count).min === 0 && !nodes(selection.constraints).length &&
          move?.type === 'move_card' && move.target === selection.id && node(move.to).zone === 'deck' && !!str(move.resultVar) &&
          write?.type === 'store_card_value' && write.id === printedRef.id && node(write.value).op === 'add' &&
          Array.isArray(args) && args.length === 2 && node(args[0]).var === move.resultVar && args[1] === 2;
      }));
    validateStoredNodes(printedPower, 'cardFace.basePower', hasNativeStoredPowerInitializer ? 'formula' : 'dead');
    if (face.cost !== undefined && !(typeof face.cost === 'number' && Number.isFinite(face.cost) && face.cost >= 0)) {
      const cost = node(face.cost);
      if (cost.formula === undefined || Object.keys(cost).some(key => key !== 'formula' && key !== 'printedExpression') ||
          (cost.printedExpression !== undefined && typeof cost.printedExpression !== 'string')) {
        issue('cardFace.cost', 'Expected a nonnegative printed mana cost or a formula object');
      } else if (!validPrintedRoundCost(cost.formula)) {
        issue('cardFace.cost.formula', 'Unsupported printed round-cost formula');
      }
    }
    const timing = node(raw.playTiming);
    const initialPlacement = raw.initialPlacement;
    if (initialPlacement !== undefined) {
      if (typeof initialPlacement !== 'string' || initialPlacement !== 'outside_game') {
        issue('initialPlacement', 'Only outside_game initial placement is supported');
      }
      if (str(raw.cardType) !== 'master_skill' || !str(root.id).startsWith('master.')) {
        issue('initialPlacement', 'Outside-game initial placement is supported only for an owned master_skill');
      }
    }
    if (node(raw.verification).implementationStatus && node(raw.verification).implementationStatus !== 'complete') issue('verification.implementationStatus', 'Archive explicitly marks this card as unfinished');
    const abilityOnly = timing.mode === 'ability_only' && Object.keys(timing).length === 1;
    if (timing.mode !== undefined ? !abilityOnly : str(raw.cardType) !== 'event' && (timing.phase !== 'action' || timing.window !== 'controller_play_card_window')) issue('playTiming', 'Unsupported card play window or mode');
    const seen = new Set<string>();
    const abilities = nodes(raw.abilities).map((a): AuthoringAbility => {
      const id = str(a.id); if (!id || seen.has(id)) throw new Error('Invalid or duplicate ability id'); seen.add(id);
      if (selectsAttackToClose(a) && isAcceptedOpponentCloseToOneAbility(a, 'authoring')) {
        a = { ...a, conditions: [{ type: 'controller_at_battlefield_with_exactly_one_opponent' }] };
      }
      const activation = node(a.activation); const lifecycle = node(a.lifecycle);
      const soloPlay = soloPlayDefinition(a) === cardId;
      const defeatIgnore = isActiveDefeatIgnoreAbility(a);
      const terminalClose = isCrowdedTerminalCloseAbility(a);
      const abilityKeys = new Set(['id', 'kind', 'printedClause', 'markers', 'activation', 'conditions', 'targets', 'effects', 'cost',
        'ruleModifiers', 'creates', 'lifecycle', 'responseWindow', 'limit', 'visibility', 'execution', 'copies', 'transforms',
        'bindings']);
      for (const key of Object.keys(a)) if (!abilityKeys.has(key)) issue(key, 'Unmapped ability field', id);
      const execution = node(a.execution); const mode = str(execution.mode || 'automatic');
      if (!['automatic', 'host_adjudicated', 'unsupported', 'text_unconfirmed'].includes(mode)) issue('execution.mode', 'Invalid execution mode', id);
      if (activation.trigger && !triggers.has(str(activation.trigger))) issue('activation.trigger', 'Unmapped trigger', id);
      if (activation.trigger === 'phase_changed' &&
          (cardId !== 'servant.molay.skill.sc-molay-2' || id !== 'sc-molay-2.preparation' ||
            activation.phase !== 'preparation' || activation.requiresSourceState !== 'active' ||
            nodes(a.effects)[0]?.type !== 'molay_friday_preparation')) {
        issue('activation.trigger', 'Phase transition entry is restricted to Molay’s preparation clause', id);
      }
      if (activation.phase && !['preparation', 'advance', 'action', 'combat'].includes(str(activation.phase))) issue('activation.phase', 'Unmapped phase', id);
      if (activation.requiresSourceState && activation.requiresSourceState !== 'active') issue('activation.requiresSourceState', 'Unmapped source state', id);
      if (activation.eventController !== undefined && !['placement_controller', 'event_player'].includes(str(activation.eventController))) {
        issue('activation.eventController', 'Unsupported event-rule controller source', id);
      }
      const edisonWorkshop = cardId === 'servant.edison.skill.sc-edison-2' && id === 'sc-edison-2.mass-production' &&
        activation.trigger === 'after_player_deployed_to_location' && activation.eventLocationId === 'magic_workshop';
      if (activation.eventLocationId !== undefined && !edisonWorkshop &&
          (!str(activation.eventLocationId) || !['after_controller_enters_location', 'after_player_deployed_to_battlefield'].includes(str(activation.trigger)))) issue('activation.eventLocationId', 'Event location requires a supported location-bearing trigger', id);
      if (a.kind === 'phase_action' && !['controller_action_window', 'controller_combat_action_window'].includes(str(activation.opens))) issue('activation.opens', 'Unsupported phase action window', id);
      if (activation.step) issue('activation.step', 'Subphase step mapping is not implemented', id);
      if (!['phase_action', 'passive', 'residual', 'declaration_reveal', 'conditional_reveal', 'forced_trigger', 'optional_trigger', 'response', 'continuous_formula'].includes(str(a.kind))) issue('kind', 'Unmapped ability kind', id);
      if (a.copies || a.transforms) issue('copies/transforms', 'Copy and transformation handlers are not implemented', id);
      if (lifecycle.starts && !['immediate', 'next_round'].includes(str(lifecycle.starts))) issue('lifecycle.starts', 'Only immediate or next_round lifecycle starts are supported', id);
      if (lifecycle.duration && !['round_count', 'while_card_active', 'while_active', 'this_round', 'next_round'].includes(str(lifecycle.duration))) issue('lifecycle.duration', 'Unmapped lifecycle', id);
      if (lifecycle.duration === 'round_count' && (!Number.isInteger(lifecycle.rounds) || Number(lifecycle.rounds) < 1)) issue('lifecycle.rounds', 'Expected positive round count', id);
      if (lifecycle.cleanup && !['expire_after_duration', 'when_card_leaves_active_area', 'remain_active', 'close_at_round_end', 'discard_at_round_end', 'remove_from_game'].includes(str(lifecycle.cleanup))) issue('lifecycle.cleanup', 'Unmapped cleanup', id);
      if (lifecycle.sourceValidity !== undefined) {
        const sourceValidity = node(lifecycle.sourceValidity);
        if (sourceValidity.kind !== 'accepted_source_state_policy' || sourceValidity.owner !== 'card_zone_source_state' ||
          sourceValidity.policyId !== ACTIVE_CARD_SOURCE_VALIDITY_POLICY_ID) {
          issue('lifecycle.sourceValidity', 'Unsupported Card Zone source-validity policy', id);
        }
        if (lifecycle.duration !== 'while_card_active' || !['when_card_leaves_active_area', 'remain_active'].includes(str(lifecycle.cleanup))) {
          issue('lifecycle.sourceValidity', 'Source-validity policy requires while_card_active with a supported source cleanup policy', id);
        }
      }
      const response = node(a.responseWindow);
      if (['optional_trigger', 'response'].includes(str(a.kind)) && !str(response.opens)) issue('responseWindow.opens', 'Explicit response window is required', id);
      if ((response.order && response.order !== 'turn_order') || (response.priority && response.priority !== 'turn_order')) issue('responseWindow.order', 'Only turn_order is supported', id);
      const limit = node(a.limit);
      if (limit.type === 'unique' && (limit.conflictPolicy !== 'only_one_effect_may_activate_per_window' || !str(limit.groupId))) issue('limit', 'Unmapped activation limit', id);
      else if (limit.type === 'per_game' && (!Number.isInteger(limit.uses) || Number(limit.uses) < 1 || str(limit.scope) !== 'this_card')) issue('limit', 'Per-game limits require positive uses and this_card scope', id);
      else if (limit.type === 'per_round' && (!Number.isInteger(limit.uses) || Number(limit.uses) < 1 || !['this_card', 'definition'].includes(str(limit.scope)))) issue('limit', 'Per-round limits require positive uses and this_card or definition scope', id);
      else if (limit.type && !['unique', 'per_game', 'per_round'].includes(str(limit.type))) issue('limit', 'Unmapped activation limit', id);
      // Result bindings: no duplicates, and every result.<id>.<field> reference must follow its producer.
      const orderedBinds: string[] = [];
      const resultRefs = (value: unknown, sink: string[]): void => {
        if (Array.isArray(value)) { value.forEach(entry => resultRefs(entry, sink)); return; }
        if (!value || typeof value !== 'object') return;
        const current = node(value);
        const name = str(current.var ?? current.name);
        if (name.startsWith('result.')) sink.push(name);
        for (const entry of Object.values(current)) resultRefs(entry, sink);
      };
      const walkBinds = (list: unknown[]): void => {
        for (const item of list) {
          const current = node(item);
          if (current.type === 'branch') {
            for (const branch of nodes(current.branches)) walkBinds([...nodes(branch.then), ...nodes(branch.else)]);
            continue;
          }
          const sink: string[] = [];
          resultRefs(current, sink);
          for (const name of sink) {
            const bindingId = name.split('.')[1] ?? '';
            if (!orderedBinds.includes(bindingId)) issue('effects.var', `Result binding '${bindingId}' is referenced before it is produced`, id);
          }
          const bindingId = str(current.bind);
          if (bindingId) {
            if (orderedBinds.includes(bindingId)) issue('effects.bind', `Duplicate result binding '${bindingId}'`, id);
            orderedBinds.push(bindingId);
          }
        }
      };
      walkBinds(nodes(a.effects));
      declaredResultBindings = new Set(orderedBinds);
      permittedSourceBaseMultiplier = hiddenLuckBasePowerBridgeModifier(a);
      for (const field of ['effects', 'conditions', 'cost', 'creates']) {
        if (field === 'conditions' && terminalClose) scan(nodes(a.conditions).filter(c => !isCrowdedBattleCondition(c)), field, id);
        else scan(a[field], field, id);
      }
      if (invalidTerrainLayer(a)) issue('effects', 'Unsupported terrain layer shape', id);
      if (invalidSourceBoundAggregate(a, permittedSourceBaseMultiplier) || (containsSourceBoundAggregate(a) && node(a.activation).requiresSourceState !== 'active')) issue('effects','Unsupported source-bound aggregate shape',id);
      permittedSourceBaseMultiplier = undefined;
      validateStoredNodes(a.effects, 'effects', 'effect', id);
      validateStoredNodes(a.creates, 'creates', 'effect', id);
      validateStoredNodes(a.conditions, 'conditions', 'condition', id);
      validateStoredNodes(a.cost, 'cost', 'cost', id);
      for (const field of ['targets', 'ruleModifiers', 'lifecycle', 'activation']) validateStoredNodes(a[field], field, 'dead', id);
      const validatePlayerEffectTargets = (v: unknown): void => {
        if (Array.isArray(v)) { v.forEach(validatePlayerEffectTargets); return; }
        if (!v || typeof v !== 'object') return;
        const effect = node(v);
        if (effect.type === 'apply_defeat_status' || (effect.type === 'adjust_command_seals' && effect.targetRef !== undefined)) {
          if (!nodes(a.targets).some(target => target.type === 'player' && target.id === str(effect.targetRef))) {
            issue('effects.targetRef', 'Effect requires a declared player target', id);
          }
          if (effect.type === 'apply_defeat_status' && Object.keys(effect).some(key => !['type', 'targetRef', 'includeController'].includes(key))) {
            issue('effects', 'Unsupported effect defeat field', id);
          }
        }
        Object.values(effect).forEach(validatePlayerEffectTargets);
      };
      validatePlayerEffectTargets(a.effects);
      const validatePlacement = (v: unknown): void => {
        if (Array.isArray(v)) { v.forEach(validatePlacement); return; }
        if (!v || typeof v !== 'object') return;
        const n = node(v);
        if (n.placement !== undefined && !isAcceptedBattlefieldPlacement(n)) issue('effects', 'Unsupported battlefield placement shape', id);
        Object.values(n).forEach(validatePlacement);
      };
      validatePlacement(a);
      for (const cost of nodes(a.cost)) if (cost.type === 'transfer_vp_to_owner' && !isExactVpTransferCost(cost)) issue('cost', 'Unsupported exact VP transfer cost shape', id);
      for (const snapshot of nodes(a.bindings)) {
        if (!['controller.mana', 'controller.command_seals', 'round.number', 'target.mana', 'target.command_seals'].includes(str(snapshot.read))) {
          issue('bindings.read', `Unsupported snapshot source: ${str(snapshot.read)}`, id);
        }
        const readAt = str(snapshot.readAt);
        if (readAt && !['resolution_start', 'after_target_selection'].includes(readAt)) {
          issue('bindings.readAt', `Unsupported snapshot readAt: ${readAt}`, id);
        }
      }
      for (const effect of nodes(a.effects)) {
        if (effect.type === 'hide_servant_true_name' && !Object.keys(effect).every(k => k === 'type')) {
          issue('effects', 'hide_servant_true_name accepts no extra fields', id);
        }
        if (effect.type === 'activate_source_skill_and_gain_first_activation_round_vp' && !Object.keys(effect).every(k => k === 'type')) {
          issue('effects', 'activate_source_skill_and_gain_first_activation_round_vp accepts no extra fields', id);
        }
        if (effect.type === 'steal_vp' && (
          !nodes(a.targets).some(t => t.id === effect.target && t.type === 'player') ||
          !Number.isSafeInteger(effect.amount) || Number(effect.amount) < 1
        )) {
          issue('effects', 'steal_vp requires a declared player target and positive integer amount', id);
        }
        if (effect.type === 'close_engaged_opponent_attacks_with_pay_or_refund' && (
          !Array.isArray(effect.attributes) || effect.attributes.length === 0 ||
          !effect.attributes.every(attr => typeof attr === 'string' && attr.length > 0) ||
          (effect.preventManaCost !== undefined && (!Number.isSafeInteger(effect.preventManaCost) || Number(effect.preventManaCost) < 1)) ||
          (effect.refundManaBonus !== undefined && (!Number.isSafeInteger(effect.refundManaBonus) || Number(effect.refundManaBonus) < 0))
        )) {
          issue('effects', 'close_engaged_opponent_attacks_with_pay_or_refund requires non-empty attributes and valid integer mana parameters', id);
        }
        if (effect.type === 'play_selected_cards' && !nodes(a.targets).some(t => t.id === effect.target && t.type === 'card_instance' && node(t.scope).zone === 'hand')) {
          issue('effects.target', 'Effect play requires a declared hand-card target', id);
        }
        if (effect.type === 'move_event_card' && !nodes(a.targets).some(t => t.id === effect.target && t.type === 'event_card')) {
          issue('effects.target', 'Event movement requires a declared event-card target', id);
        }
        if (effect.type === 'move_source_event' && str(raw.cardType) !== 'event') {
          issue('effects.type', 'move_source_event is valid only on an event rule definition', id);
        }
        if (effect.type === 'move_player') {
          const to = str(effect.to);
          const declared = nodes(a.targets).some(t => t.id === to);
          const canonical = (locationIds as readonly string[]).includes(to);
          if (!declared && !canonical) issue('effects.to', `move_player destination '${to}' is neither a declared target nor a map location`, id);
          // No targetRef means "move the controller itself", which is the common authored shape.

        }
      }
      for (const target of nodes(a.targets)) {
        if (!['card_instance', 'location', 'choice', 'player', 'event_card'].includes(str(target.type))) issue('targets.type', 'Unmapped target type', id);
        if (target.type === 'choice') {
          for (const [index, option] of nodes(target.options).entries()) {
            if (option.conditions !== undefined && !isMovedThisRoundChoiceOptionGate(option.conditions) && !isManaThresholdChoiceOptionGate(option.conditions)) {
              issue(`targets.options[${index}].conditions`, 'Unsupported choice option gate', id);
            }
          }
        } else {
          scan(target.constraints, 'targets.constraints', id);
          if (target.type === 'location') {
            for (const locConstraint of nodes(target.constraints)) {
              if (locConstraint.type === 'location_kind' || locConstraint.type === 'not_location_kind') {
                const kind = str(locConstraint.locationKind);
                if (!['battlefield', 'workshop', 'recon', 'support_location', 'miyama_town', 'shinto', 'magic_workshop', 'moon_holy_grail'].includes(kind)) {
                  issue('targets.constraints.locationKind', `Unsupported locationKind: ${kind || '(empty)'}`, id);
                }
              }
            }
            if (nodes(target.constraints).some(c => c.type === 'any_enabled_location') &&
              nodes(target.constraints).some(c => !['any_enabled_location', 'not_location_kind', 'location_kind', 'from_location_in', 'ignore_engagement'].includes(str(c.type)))) {
              issue('targets.constraints', 'Any-location selection cannot silently ignore additional constraints', id);
            }
          }
          const scope = node(target.scope);
          if (target.type === 'card_instance') {
            const validZones = ['battle_area', 'attack_area', 'field', 'looked_cards', 'hand', 'deck', 'removed_from_game', 'discard', 'skill'];
            const union = Array.isArray(scope.zone) && scope.zone.length > 1 && new Set(scope.zone).size === scope.zone.length &&
              scope.zone.every((zone) => validZones.includes(str(zone)));
            if (!union && !validZones.includes(str(scope.zone))) issue('targets.scope.zone', 'Unmapped target zone', id);
          }
          if (target.type === 'event_card') {
            const rawZones = scope.zones;
            const zones = Array.isArray(rawZones) ? rawZones.map((zone) => str(zone)) : [];
            if (!zones.length || zones.some((zone) => !['event_deck', 'event_discard', 'event_outside_game', 'event_battlefield'].includes(zone))) {
              issue('targets.scope.zones', 'Event-card target requires one or more supported event zones', id);
            }
            for (const eventConstraint of nodes(target.constraints)) {
              if (eventConstraint.type === 'event_has_tag' && !str(eventConstraint.tag)) issue('targets.constraints.tag', 'Event tag constraint requires a nonempty tag', id);
              else if (eventConstraint.type === 'event_in_set' && !str(eventConstraint.eventSetId)) issue('targets.constraints.eventSetId', 'Event-set constraint requires a nonempty eventSetId', id);
              else if (!['event_has_tag', 'event_in_set'].includes(str(eventConstraint.type))) issue('targets.constraints', 'Unsupported event-card constraint', id);
            }
          }
          if (scope.owner && !['controller', 'any'].includes(str(scope.owner))) issue('targets.scope.owner', 'Only controller or any ownership is supported', id);
          const acceptedEngagedBoardController = str(scope.controller) === 'engaged_opponents_same_battlefield' && str(scope.zone) === 'attack_area';
          if (scope.controller && !['self', 'any'].includes(str(scope.controller)) && !acceptedEngagedBoardController) issue('targets.scope.controller', 'Only self or any controller targets are supported', id);
        }
        const count = node(target.count); const min = Number(count.min ?? 1); const max = Number(count.max ?? 1);
        if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || min > max) issue('targets.count', 'Invalid target cardinality', id);
      }
      const acceptedStaticCombatRewardDistribution = isAcceptedStaticCombatRewardDistributionAbility(a);
      const acceptedPaidCostCombatPower = isAcceptedRoundActiveAttackPaidCostCombatPowerAbility(a);
      const acceptedDeploymentDestinationReplacement = isAcceptedLowerVpLoneBattlefieldDeploymentAbility(a);
      const acceptedFaceUpCardsPerRound = isAcceptedStaticFaceUpCardsPerRoundAbility(a, 'authoring');
      for (const m of nodes(a.ruleModifiers)) {
        const acceptedRewardModifier = acceptedStaticCombatRewardDistribution && m === nodes(a.ruleModifiers)[0];
        const acceptedPaidCostModifier = acceptedPaidCostCombatPower && m === nodes(a.ruleModifiers)[0];
        const acceptedDeploymentModifier = acceptedDeploymentDestinationReplacement && m === nodes(a.ruleModifiers)[0];
        const acceptedSkillUseForbid = classifyAcceptedSkillUseForbidModifier(m);
        const acceptedCardCloseForbid = mode === 'automatic' && lifecycle.duration === 'this_round' &&
          isAcceptedControlledCardCloseForbidModifier(m);
        const acceptedFaceUpPlayLimit = acceptedFaceUpCardsPerRound && m === nodes(a.ruleModifiers)[0];
        const acceptedCardPlayPhase = mode === 'automatic' && lifecycle.duration === 'while_card_active' &&
          str(m.rule) === 'card.playPhase' && str(m.operation) === 'add' && str(m.value) === 'combat' &&
          str(node(m.scope).subject) === 'all_players' && str(node(m.scope).zone) === 'hand' &&
          nodes(node(m.scope).constraints).length > 0;
        const operationSupported = (ruleModifierOperations as readonly string[]).includes(str(m.operation)) ||
          (acceptedRewardModifier && m.operation === 'replace') ||
          (acceptedDeploymentModifier && m.operation === 'replace');
        if (m.rule === 'card.manaCost' && !validManaCostAuraModifier(m)) {
          issue('ruleModifiers', 'Unsupported mana-cost aura scope, filter or numeric addition', id);
        }
        if (m.rule === 'movement.forbid_edges' && !isAcceptedMovementForbidEdgesModifier(m)) {
          issue('ruleModifiers', 'Unsupported movement.forbid_edges modifier shape', id);
        }
        const ruleSupported = (isSoloPlayRule(m) && soloPlay) || (isDefeatIgnoreRule(m) && defeatIgnore) || (ruleModifierRules as readonly string[]).includes(str(m.rule)) || ['attack.currentPower', 'card.currentPower', 'effect_prevention', 'battlefield', 'terrain_and_external_effects', 'use_skill_card', 'play_card_attribute', 'enter_or_leave_current_battlefield', 'terrain_and_external_effects_for_controller_and_opponents', 'terrain_and_external_servant_or_npc_effects', 'situation_restrictions', 'situation_play_forbid', 'skill_zone_mana_requirement', 'skill_zone_mana_at_least', 'netherworld_protection'].includes(str(m.rule)) ||
          (acceptedRewardModifier && m.rule === 'combat_reward_distribution') ||
          (acceptedPaidCostModifier && m.rule === 'combat_power') ||
          (acceptedDeploymentModifier && m.rule === 'deployment_destinations') ||
          (acceptedSkillUseForbid !== undefined && m.rule === 'skill_use') ||
          (acceptedCardCloseForbid && m.rule === 'card_close') ||
          (acceptedFaceUpPlayLimit && m.rule === 'face_up_cards_per_round') ||
          (acceptedCardPlayPhase && m.rule === 'card.playPhase');
        if (!operationSupported || (!ruleSupported && !isSameLocationAbilityImmunity(m))) issue('ruleModifiers', 'Unmapped rule or operation', id);
        if (m.rule === 'skill_use' && acceptedSkillUseForbid === undefined) issue('ruleModifiers', 'Unsupported skill-use forbid selector shape', id);
        if (m.rule === 'card_close' && !acceptedCardCloseForbid) issue('ruleModifiers', 'Unsupported card-close forbid selector shape', id);
        if (m.rule === 'face_up_cards_per_round' && !acceptedFaceUpPlayLimit) issue('ruleModifiers', 'Unsupported face-up cards-per-round selector shape', id);
        if (m.rule === 'card.playPhase' && !acceptedCardPlayPhase) issue('ruleModifiers', 'Unsupported card.playPhase modifier shape', id);
        if (m.rule === 'deployment_destinations' && !acceptedDeploymentModifier) issue('ruleModifiers', 'Unsupported deployment-destination replacement shape', id);
        if (m.rule === 'combat_reward_distribution' && !acceptedRewardModifier) issue('ruleModifiers', 'Unsupported combat reward distribution modifier shape', id);
        if (m.rule === 'ruler_seal.vp_reward' && m.operation !== 'forbid') issue('ruleModifiers', 'ruler_seal.vp_reward requires forbid operation', id);
        if (m.rule === 'ruler_seal.first_option_add_attack_card' && (m.operation !== 'set' || !str(m.cardId))) issue('ruleModifiers', 'ruler_seal.first_option_add_attack_card requires set operation and cardId', id);
        if (m.rule === 'card.ability_uses_per_round' && (m.operation !== 'set' || !Number.isSafeInteger(m.value) || Number(m.value) < 1 || !str(node(m.scope).cardId))) {
          issue('ruleModifiers', 'card.ability_uses_per_round requires set operation, positive integer value, and scope.cardId', id);
        }
        if (m.rule === 'location.resource_gain' && (
          m.operation !== 'forbid' ||
          !(locationIds as readonly string[]).includes(str(node(m.scope).locationId)) ||
          !Array.isArray(m.resources) || m.resources.length === 0 ||
          !m.resources.every(res => res === 'mana' || res === 'vp')
        )) {
          issue('ruleModifiers', 'location.resource_gain requires forbid operation, valid scope.locationId, and non-empty resources of mana/vp', id);
        }
        if (m.rule === 'battle.win_vp_multiplier' && (m.operation !== 'set' || !Number.isSafeInteger(m.value) || Number(m.value) < 1)) {
          issue('ruleModifiers', 'battle.win_vp_multiplier requires set operation and positive integer value', id);
        }
        if (m.rule === 'effect_prevention' && (m.operation !== 'ignore' || node(m.priority).tier !== 'explicit_exception')) issue('ruleModifiers.priority', 'Prevention exception requires explicit_exception', id);
        const ruleIsPlayException = m.operation === 'ignore' && ['situation_restrictions', 'situation_play_forbid', 'skill_zone_mana_requirement', 'skill_zone_mana_at_least'].includes(str(m.rule));
        const ruleIsStaticException = m.operation === 'ignore' && ['netherworld_protection', 'opponent_ability_effects'].includes(str(m.rule));
        const ruleIsLifecycleFree = (soloPlay && isSoloPlayRule(m)) || (['command_spell_phase', 'movement.reverse_arrows', 'deployment.requirement'].includes(str(m.rule)) && ['require', 'add'].includes(str(m.operation))) ||
          ['ruler_seal.vp_reward', 'ruler_seal.first_option_add_attack_card'].includes(str(m.rule)) ||
          (m.rule === 'card.manaCost' && m.operation === 'add' && node(a.activation).trigger === 'while_active' && ['passive', 'residual'].includes(str(a.kind)));
        if (m.rule !== 'effect_prevention' && !ruleIsPlayException && !ruleIsStaticException && !ruleIsLifecycleFree && !acceptedRewardModifier && !lifecycle.duration && !node(m.lifecycle).duration) issue('ruleModifiers.lifecycle', 'Modifier requires lifecycle', id);
        if (!acceptedPaidCostModifier) scan(m.value, 'ruleModifiers.value', id);
        scan(node(m.scope).constraints, 'ruleModifiers.scope.constraints', id);
        if (node(m.scope).object && !['source_card', 'this_card', 'attack_card', 'this_effect', 'engaged_opponents_same_battlefield', 'opponents_at_same_battlefield', 'all_players'].includes(str(node(m.scope).object))) issue('ruleModifiers.scope.object', 'Unmapped modifier scope', id);
        if (node(m.scope).controller && !['self', 'controller', 'engaged_opponents_same_battlefield', 'opponents_at_same_battlefield'].includes(str(node(m.scope).controller))) issue('ruleModifiers.scope.controller', 'Unmapped modifier controller', id);
        if (m.lifecycle && a.lifecycle && JSON.stringify(m.lifecycle) !== JSON.stringify(a.lifecycle) &&
          !isAcceptedMagicResistanceIndependentModifierLifecycle(a, m) && !acceptedPaidCostModifier && !acceptedDeploymentModifier) {
          issue('ruleModifiers.lifecycle', 'Independent modifier lifecycles require a separate ongoing handler', id);
        }
      }
      const installsRuleOverride = nodes(a.effects).some(effect => effect.type === 'install_rule_override');
      const provisionsSkillCards = nodes(a.effects).some(effect => effect.type === 'provision_skill_cards');
      const assignsPlayerStatuses = nodes(a.effects).some(effect => effect.type === 'add_status');
      if (installsRuleOverride || provisionsSkillCards || assignsPlayerStatuses) {
        const executionKeys = new Set(['mode', 'hostOps', 'allowedOperations']);
        for (const key of Object.keys(execution)) {
          if (!executionKeys.has(key)) issue(`execution.${key}`, 'Unmapped rule-override execution field', id);
        }
        if (Object.prototype.hasOwnProperty.call(execution, 'hostOps') && Object.prototype.hasOwnProperty.call(execution, 'allowedOperations')) {
          issue('execution', 'Rule-override execution cannot declare both hostOps and allowedOperations', id);
        }
        for (const operationsKey of ['hostOps', 'allowedOperations'] as const) {
          if (!Object.prototype.hasOwnProperty.call(execution, operationsKey)) continue;
          const authority = execution[operationsKey];
          if (!Array.isArray(authority) || authority.length !== 0) {
            issue(`execution.${operationsKey}`, 'Automatic rule-override execution authority must be an empty array when declared', id);
          }
        }
        if (assignsPlayerStatuses) {
          const responseKeys = Object.keys(response);
          const exactStatusResponse = responseKeys.length === 0 || (
            response.order === 'turn_order' && response.passBehavior === 'decline_this_window' &&
            responseKeys.length === 2 && responseKeys.every((key) => ['order', 'passBehavior'].includes(key)));
          if (!exactStatusResponse) {
            issue('responseWindow', 'Game-start player-status assignment requires an empty or exact default response window', id);
          }
        }

      }
      const requested = execution.hostOps ?? execution.allowedOperations;
      const defaultAllowed = mode === 'automatic' && (installsRuleOverride || provisionsSkillCards || assignsPlayerStatuses) ? [] : [...hostOperations];
      const allowed = Array.isArray(requested) ? hostOperations.filter(op => requested.includes(op)) : defaultAllowed;
      if (Array.isArray(requested) && requested.some(op => !hostOperations.includes(op as typeof hostOperations[number]))) issue('execution.hostOps', 'Operation outside the host allowlist', id);
      if (mode !== 'automatic') issue('execution.mode', str(execution.reason) || mode, id, mode as ExecutionMode);
      const candidateAbility: AuthoringAbility = { id, kind: str(a.kind), printedClause: str(a.printedClause), activation,
        ...(nodes(a.bindings).length ? {
          bindings: nodes(a.bindings).map(entry => ({ id: str(entry.id), read: str(entry.read), ...(entry.readAt ? { readAt: str(entry.readAt) } : {}) })),
        } : {}),

        conditions: nodes(a.conditions), targets: nodes(a.targets), effects: nodes(a.effects),
        cost: Array.isArray(a.cost) ? nodes(a.cost) : a.cost ? [node(a.cost)] : [],
        ruleModifiers: nodes(a.ruleModifiers), creates: nodes(a.creates), lifecycle,
        responseWindow: { ...response, order: 'turn_order', passBehavior: 'decline_this_window' },
        limit, visibility: node(a.visibility), execution: { mode: mode as ExecutionMode, allowedOperations: allowed } };
      if (containsDeckRecycleReplayGrowthPrivilegedNode(candidateAbility) && !isAcceptedDeckRecycleReplayGrowthAbility(candidateAbility)) {
        issue('effects', 'Unsupported deck recycle/replay/growth semantic shape', id);
      }
      if (containsManaTransactionPrivilegedNode(candidateAbility) && !isAcceptedManaTransactionAbility(candidateAbility)) {
        issue('effects', 'Mana transaction requires an exact accepted ability', id);
      }
      if (candidateAbility.effects.some(isGrantBasicDoubleRemoveEffect) &&
          !isAcceptedRevealedBasicGrantMarkerAbility(candidateAbility)) {
        issue('revealedSource.gateway', 'Revealed-source basic-action marker requires the exact passive whole-ability semantic', id);
      }
      if (candidateAbility.effects.some(isConditionalAttributeGrantEffect) &&
          !isAcceptedConditionalRevealedAttributeMarkerAbility(candidateAbility)) {
        issue('revealedSource.gateway', 'Conditional revealed-attribute marker requires the exact passive whole-ability semantic', id);
      }
      if (candidateAbility.effects.some(effect => effect.type === 'gain_mana_equal_selected_card_paid_cost') &&
          !isAcceptedBattlePaidCostRefundAbility(candidateAbility)) {
        issue('revealedSource.gateway', 'Paid-cost refund requires its exact terminal ability and target contract', id);
      }
      if (containsSourceLocationCastleNode(candidateAbility) &&
          !isAcceptedSourceLocationManaGainForbidAbility(candidateAbility) &&
          !isAcceptedSourceLocationBasicPowerAbility(candidateAbility)) {
        issue('sourceLocationCastle.gateway', 'Unsupported source-location Castle ability shape', id);
      }
      if ((containsReactionCounterPrivilegedNode(candidateAbility) &&
          !isAcceptedReactionCounterCapabilityAbility(candidateAbility)) ||
          candidateAbility.targets.some(target => nodes(target.constraints).some(c => c.type === 'effect_playable_face_up')) &&
          !isAcceptedReactionCounterPlayHandAbility(candidateAbility)) {
        issue('reactionCounter.gateway', 'Reaction-counter fields require the exact supported ability', id);
      }
      if (containsEncounterDiscardPower(candidateAbility.effects) &&
          !isAcceptedEncounterDiscardPowerAbility(candidateAbility)) {
        issue('effects', 'Unsupported encountered-opponent discard and power contract', id);
      }
      const revealIssue = handRevealContractIssue(candidateAbility);
      if (revealIssue) issue('effects', revealIssue, id);
      const groupIssue = advanceGroupContractIssue(candidateAbility);
      if (groupIssue) issue('effects', groupIssue, id);
      const phaseIssue = phaseTemplateIssue(candidateAbility);
      if (phaseIssue) issue('effects', phaseIssue, id);
      const approvedGroup = approvedAdvanceGroup(candidateAbility);
      if (candidateAbility.targets.some(target => Array.isArray(node(target.scope).zone) &&
          (!approvedGroup || target.id !== approvedGroup.target) &&
          !hasTemporaryCopyTarget(candidateAbility, target.id) &&
          !candidateAbility.effects.some(e => e.type === 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss' && str(e.target) === target.id))) {
        issue('targets.scope.zone', 'Union target zones are only supported by the exact approved advance-group contract', id);
      }
      if (isControllerSkillManaExceptionCandidate(candidateAbility) && !isAcceptedControllerSkillManaException(candidateAbility)) issue('ruleModifiers', 'Unsupported controller skill mana exception shape', id);
      if (isActualLossPowerCandidate(candidateAbility) && !lowerActualLossPower(candidateAbility)) issue('effects', 'Unsupported actual-loss power sequence', id);
      if (isPrivateOptionalHandPlayInteractionCandidate(candidateAbility) && !isPrivateOptionalHandPlayInteractionSemantic(candidateAbility) &&
          !isAcceptedSelectedHandPowerAbility(candidateAbility)) {
        issue('interaction.gateway', 'Unsupported private optional hand-play interaction semantic shape', id);
      }
      if (isSameBattlefieldPrivateHandReturnInteractionCandidate(candidateAbility) && !isSameBattlefieldPrivateHandReturnInteractionSemantic(candidateAbility)) {
        issue('interaction.gateway', 'Unsupported same-battlefield private hand-return interaction semantic shape', id);
      }
      if (isRulerSealBindingCandidate(candidateAbility) && !isRulerSealBindingSemantic(candidateAbility)) {
        issue('rulerSeal.gateway', 'Unsupported Ruler seal binding semantic shape', id);
      }
      if (isRulerSealUseCandidate(candidateAbility) && !isRulerSealUseSemantic(candidateAbility)) {
        issue('rulerSeal.gateway', 'Unsupported Ruler seal use semantic shape', id);
      }
      if (isOuterGodLifeAbilityCandidate(candidateAbility) && !isOuterGodLifeAbilitySemantic(candidateAbility)) {
        issue('outerGodLife.gateway', 'Unsupported Outer-God-Life relational semantic shape', id);
      }
      if (isGameStartPlayerStatusAssignmentCandidate(candidateAbility) && !isGameStartPlayerStatusAssignmentSemantic(candidateAbility)) {
        issue('gameStartPlayerStatus.gateway', 'Unsupported game-start player-status assignment semantic shape', id);
      }
      if (isPreBattleDefeatCandidate(a) && !isAcceptedPreBattleDefeatAbility(a, 'authoring')) {
        issue('preBattleDefeat.gateway', 'Unsupported pre-battle defeat semantic shape', id);
      }
      if (isBattleLossVpWinnerRewardCandidate(a) && !isAcceptedBattleLossVpWinnerRewardAbility(a, 'authoring')) {
        issue('battleLossVpWinnerReward.gateway', 'Unsupported battle-loss VP winner-reward semantic shape', id);
      }
      if (isControllerDefeatedVpRewardCandidate(a) && !isAcceptedControllerDefeatedVpRewardAbility(a, 'authoring')) {
        issue('controllerDefeatedVpReward.gateway', 'Unsupported controller-defeated VP reward semantic shape', id);
      }
      if (isCombatOpponentPowerVpRewardCandidate(a) && !isAcceptedCombatOpponentPowerVpRewardAbility(a, 'authoring')) {
        issue('combatOpponentPowerVpReward.gateway', 'Unsupported frozen combat-opponent power VP reward semantic shape', id);
      }
      if (isOpponentCloseToOneCandidate(a) && !isAcceptedOpponentCloseToOneAbility(a, 'authoring')) {
        issue('opponentCloseToOne.gateway', 'Unsupported opponent close-to-one interaction semantic shape', id);
      }
      if (containsJointBattlefieldAttackPrivilegedNode(candidateAbility) && !isAcceptedJointBattlefieldAttackAbility(candidateAbility)) {
        issue('jointBattlefieldAttack.gateway', 'Unsupported joint/battlefield attack semantic shape', id);
      }
      if (containsCommanderLifecyclePrivilegedNode(candidateAbility) && !isAcceptedCommanderLifecyclePrivilegedAbility(candidateAbility)) {
        issue('commanderLifecycle.gateway', 'Unsupported definition-set relocation/recall/retrigger semantic shape', id);
      }
      if (['drain_entering_opponent_mana', 'grant_same_location_mana_then_close_source'].includes(str(candidateAbility.effects[0]?.type)) &&
          !isAcceptedLocationManaTrigger(candidateAbility)) {
        issue('effects[0]', 'Unsupported location mana trigger shape', id);
      }
      if (candidateAbility.effects[0]?.type === REVEAL_SELECTED_HAND_FOR_PRINTED_POWER &&
          !isAcceptedSelectedHandPowerAbility(candidateAbility)) {
        issue('effects[0]', 'Unsupported selected hand reveal and printed power envelope', id);
      }
      if (containsRevealHandRoundPowerEffect(candidateAbility) && !isAcceptedRevealHandRoundPowerAbility(candidateAbility)) {
        issue('handPowerReveal.gateway', 'Unsupported hand reveal and printed power ability', id);
      }
      if (containsOwnerSelfNode(candidateAbility) && !isSourcePlayVpLossAbility(candidateAbility) && !isTemporaryConcealmentAbility(candidateAbility)) {
        issue('ownerSelf.gateway', 'Unsupported physical play count or temporary concealment ability', id);
      }
      if (containsBattleLuckCloseDrawPlayNode(candidateAbility) && !isAcceptedBattleLuckCloseDrawPlayAbility(candidateAbility)) {
        issue('battleCloseDrawPlay.gateway', 'Unsupported battle close/refund/draw/immediate-play semantic', id);
      }
      const failure = report.find(r => r.abilityId === id && r.status === 'unsupported');
      const visibility = candidateAbility.visibility;
      if (Array.isArray(a.markers) && a.markers.includes('真名解放') && !visibility.revealTiming) {
        visibility.revealsTrueName = true; visibility.revealTiming = 'on_use_declared'; visibility.revealScope = 'servant_package';
      }
      return { ...candidateAbility, visibility,
        execution: { mode: failure ? 'unsupported' : mode as ExecutionMode, allowedOperations: allowed } };
    });
    if (abilities.some(isOuterGodLifeAbilityCandidate) && face.semanticCategory !== OUTER_GOD_LIFE_CATEGORY) {
      issue('cardFace.semanticCategory', 'Outer-God-Life relational abilities require semanticCategory=outer_god_life');
    }
    cards[cardId] = { id: cardId, name: str(raw.name), cardType: str(raw.cardType), cardFace: face,
      playTiming: timing, playRequirements: nodes(raw.playRequirements), abilities,
      ...(initialPlacement === 'outside_game' && str(raw.cardType) === 'master_skill' && str(root.id).startsWith('master.')
        ? { initialPlacement: 'outside_game' as const }
        : {}),
      ...(raw.ascensionSkill === true ? { ascensionSkill: true } : {}),
      ...(raw.additionalPlay === true ? { additionalPlay: true } : {}),

      mode: report.some(r => r.cardId === cardId && !r.abilityId) ? 'unsupported' : 'automatic' };
  }
  const publicCards = nodes(root.cards).map(c => ({ id: str(c.id), name: str(c.name), printedText: str(c.printedText), cardFace: node(c.cardFace) }));
  return { cards, report, servantPackage: { id: str(root.id), name: str(root.name), class: str(root.class),
    publicInformation: node(root.publicInformation), skillCards: publicCards.filter(c => cards[c.id]?.cardType === 'servant_skill'), knownCardDefinitions: publicCards } };
}

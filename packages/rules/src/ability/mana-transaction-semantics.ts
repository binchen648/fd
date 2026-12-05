// Static authoring vocabulary and validators. Keep this module free of runtime imports.
import type { AuthoringAbility, RuleNode } from './types';

export const SAME_LOCATION_MANA_SPEND_REWARD_EFFECT = 'same_location_other_player_mana_spend_reward' as const;
export const SELF_MANA_OVERFLOW_POWER_CLOSE_EFFECT = 'self_mana_overflow_round_power_close' as const;
export const OPPONENT_MANA_OVERFLOW_DEFEAT_EFFECT = 'opponent_mana_overflow_defeat' as const;
export const LOSE_ALL_MANA_ROUND_POWER_EFFECT = 'lose_all_controller_mana_add_round_power' as const;
export const GRANT_SAME_LOCATION_OPPONENTS_MANA_EFFECT = 'grant_same_location_opponents_mana' as const;

const privilegedTypes = new Set<string>([
  SAME_LOCATION_MANA_SPEND_REWARD_EFFECT,
  SELF_MANA_OVERFLOW_POWER_CLOSE_EFFECT,
  OPPONENT_MANA_OVERFLOW_DEFEAT_EFFECT,
  LOSE_ALL_MANA_ROUND_POWER_EFFECT,
  GRANT_SAME_LOCATION_OPPONENTS_MANA_EFFECT,
]);

function exactKeys(value: RuleNode, allowed: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === allowed.length && keys.every((key) => allowed.includes(key));
}
function empty(value: RuleNode): boolean { return Object.keys(value).length === 0; }
function automatic(ability: AuthoringAbility): boolean {
  return ability.execution.mode === 'automatic' && Array.isArray(ability.execution.allowedOperations) && ability.execution.allowedOperations.length === 0;
}
function emptyCommon(ability: AuthoringAbility): boolean {
  return ability.conditions.length === 0 && ability.targets.length === 0 && ability.cost.length === 0 &&
    ability.ruleModifiers.length === 0 && ability.creates.length === 0 && empty(ability.lifecycle) && empty(ability.limit) && automatic(ability);
}
function standardResponse(ability: AuthoringAbility): boolean {
  return exactKeys(ability.responseWindow, ['order', 'passBehavior']) && ability.responseWindow.order === 'turn_order' &&
    ability.responseWindow.passBehavior === 'decline_this_window';
}
function emptyVisibility(ability: AuthoringAbility): boolean { return empty(ability.visibility); }
function exactReveal(ability: AuthoringAbility): boolean {
  return exactKeys(ability.visibility, ['revealsTrueName', 'revealTiming', 'revealScope']) && ability.visibility.revealsTrueName === true &&
    ability.visibility.revealTiming === 'on_use_declared' && ability.visibility.revealScope === 'servant_package';
}

export function isSameLocationManaSpendRewardEffect(value: RuleNode): boolean {
  return value.type === SAME_LOCATION_MANA_SPEND_REWARD_EFFECT && value.minimumSpent === 2 && value.rewardMana === 2 &&
    exactKeys(value, ['type', 'minimumSpent', 'rewardMana']);
}
export function isSelfManaOverflowPowerCloseEffect(value: RuleNode): boolean {
  return value.type === SELF_MANA_OVERFLOW_POWER_CLOSE_EFFECT && value.powerBonus === 5 && value.closeAfterBattle === true &&
    exactKeys(value, ['type', 'powerBonus', 'closeAfterBattle']);
}
export function isOpponentManaOverflowDefeatEffect(value: RuleNode): boolean {
  return value.type === OPPONENT_MANA_OVERFLOW_DEFEAT_EFFECT && value.sameBattlefield === true &&
    exactKeys(value, ['type', 'sameBattlefield']);
}
export function isLoseAllManaRoundPowerEffect(value: RuleNode): boolean {
  return value.type === LOSE_ALL_MANA_ROUND_POWER_EFFECT && value.powerPerMana === 1 && value.duration === 'this_round' &&
    exactKeys(value, ['type', 'powerPerMana', 'duration']);
}
export function isGrantSameLocationOpponentsManaEffect(value: RuleNode): boolean {
  return value.type === GRANT_SAME_LOCATION_OPPONENTS_MANA_EFFECT && value.amount === 2 && value.mandatory === true &&
    exactKeys(value, ['type', 'amount', 'mandatory']);
}

export function isAcceptedSameLocationManaSpendRewardAbility(ability: AuthoringAbility): boolean {
  return ability.kind === 'residual' && exactKeys(ability.activation, ['trigger', 'requiresSourceState']) &&
    ability.activation.trigger === 'after_player_spends_mana' && ability.activation.requiresSourceState === 'active' &&
    ability.effects.length === 1 && isSameLocationManaSpendRewardEffect(ability.effects[0]!) && emptyCommon(ability) &&
    standardResponse(ability) && emptyVisibility(ability);
}
export function isAcceptedSelfManaOverflowPowerCloseAbility(ability: AuthoringAbility): boolean {
  return ability.kind === 'residual' && exactKeys(ability.activation, ['trigger', 'requiresSourceState']) &&
    ability.activation.trigger === 'after_controller_mana_overflow' && ability.activation.requiresSourceState === 'active' &&
    ability.effects.length === 1 && isSelfManaOverflowPowerCloseEffect(ability.effects[0]!) && emptyCommon(ability) &&
    standardResponse(ability) && emptyVisibility(ability);
}
export function isAcceptedOpponentManaOverflowDefeatAbility(ability: AuthoringAbility): boolean {
  const act = ability.activation;
  const validActivation =
    (exactKeys(act, ['trigger']) && act.trigger === 'after_player_mana_overflow') ||
    (exactKeys(act, ['trigger', 'requiresSourceState']) && act.trigger === 'after_player_mana_overflow' && act.requiresSourceState === 'active');
  return ability.kind === 'passive' && validActivation &&
    ability.effects.length === 1 && isOpponentManaOverflowDefeatEffect(ability.effects[0]!) && emptyCommon(ability) &&
    standardResponse(ability) && emptyVisibility(ability);
}
export function isAcceptedLoseAllManaRoundPowerAbility(ability: AuthoringAbility): boolean {
  return ability.kind === 'forced_trigger' && exactKeys(ability.activation, ['trigger', 'requiresSourceState']) &&
    ability.activation.trigger === 'on_card_played' && ability.activation.requiresSourceState === 'active' &&
    ability.effects.length === 1 && isLoseAllManaRoundPowerEffect(ability.effects[0]!) && emptyCommon(ability) &&
    standardResponse(ability) && emptyVisibility(ability);
}
export function isAcceptedGrantSameLocationOpponentsManaAbility(ability: AuthoringAbility): boolean {
  if (ability.effects.length !== 1 || !isGrantSameLocationOpponentsManaEffect(ability.effects[0]!) || !emptyCommon(ability)) return false;
  const playTrigger = ability.kind === 'forced_trigger' && exactKeys(ability.activation, ['trigger', 'requiresSourceState']) &&
    ability.activation.trigger === 'on_card_played' && ability.activation.requiresSourceState === 'active' && standardResponse(ability) && emptyVisibility(ability);
  const combatAction = ability.kind === 'phase_action' && exactKeys(ability.activation, ['phase', 'opens', 'requiresSourceState']) &&
    ability.activation.phase === 'combat' && ability.activation.opens === 'controller_combat_action_window' &&
    ability.activation.requiresSourceState === 'active' && standardResponse(ability) && exactReveal(ability);
  return playTrigger || combatAction;
}
export function isAcceptedManaTransactionAbility(ability: AuthoringAbility): boolean {
  return isAcceptedSameLocationManaSpendRewardAbility(ability) || isAcceptedSelfManaOverflowPowerCloseAbility(ability) ||
    isAcceptedOpponentManaOverflowDefeatAbility(ability) || isAcceptedLoseAllManaRoundPowerAbility(ability) ||
    isAcceptedGrantSameLocationOpponentsManaAbility(ability);
}
export function containsManaTransactionPrivilegedNode(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsManaTransactionPrivilegedNode);
  if (!value || typeof value !== 'object') return false;
  const current = value as RuleNode;
  if (privilegedTypes.has(String(current.type))) return true;
  return Object.values(current).some(containsManaTransactionPrivilegedNode);
}

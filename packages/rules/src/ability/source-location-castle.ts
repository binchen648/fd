import type { GameState } from '../schema/game';
import { getEnabledLocations } from '../core/map-engine';
import { getEffectiveCardAttributes } from './card-instance-state';
import { isProtectedFromOpponentEffects } from './interpreter';
import { effectiveCardDefinition } from './temporary-attacks';
import type { AuthoringAbility, RuleNode } from './types';

export const FORBID_OTHER_PLAYERS_AT_ACTIVE_SOURCE_LOCATION_MANA_GAIN_EFFECT = 'forbid_other_players_at_active_source_location_mana_gain';
export const SET_SOURCE_LOCATION_BASIC_BASE_POWER_MULTIPLIER_FROM_CHOICE_EFFECT = 'set_source_location_basic_base_power_multiplier_from_choice';

export const SOURCE_LOCATION_BASE_POWER_ATTRIBUTES = ['力量', '迅捷', '魔术', '特殊'] as const;
export type SourceLocationBasePowerAttribute = typeof SOURCE_LOCATION_BASE_POWER_ATTRIBUTES[number];

function exactKeys(value: RuleNode, allowed: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === allowed.length && keys.every((key) => allowed.includes(key));
}
function emptyRecord(value: RuleNode): boolean { return Object.keys(value).length === 0; }
function standardResponse(ability: AuthoringAbility): boolean {
  const response = ability.responseWindow;
  return Object.keys(response).length === 2 && response.order === 'turn_order' && response.passBehavior === 'decline_this_window';
}
function automaticNoHost(ability: AuthoringAbility): boolean {
  return ability.execution.mode === 'automatic' && ability.execution.allowedOperations.length === 0;
}
function commonEmptyAbilityParts(ability: AuthoringAbility): boolean {
  return ability.ruleModifiers.length === 0 && ability.creates.length === 0 && emptyRecord(ability.lifecycle) &&
    emptyRecord(ability.limit) && emptyRecord(ability.visibility) && standardResponse(ability);
}

export function isForbidOtherPlayersAtActiveSourceLocationManaGainEffect(value: RuleNode): boolean {
  return value.type === FORBID_OTHER_PLAYERS_AT_ACTIVE_SOURCE_LOCATION_MANA_GAIN_EFFECT && exactKeys(value, ['type']);
}
export function isSetSourceLocationBasicBasePowerMultiplierEffect(value: RuleNode): boolean {
  return value.type === SET_SOURCE_LOCATION_BASIC_BASE_POWER_MULTIPLIER_FROM_CHOICE_EFFECT &&
    typeof value.target === 'string' && value.target.length > 0 && exactKeys(value, ['type', 'target']);
}

export function isAcceptedSourceLocationManaGainForbidAbility(ability: AuthoringAbility): boolean {
  const activation = ability.activation;
  return ability.kind === 'residual' && automaticNoHost(ability) &&
    activation.trigger === 'while_active' && activation.requiresSourceState === 'active' && exactKeys(activation, ['trigger', 'requiresSourceState']) &&
    ability.conditions.length === 0 && ability.targets.length === 0 && ability.cost.length === 0 &&
    ability.effects.length === 1 && isForbidOtherPlayersAtActiveSourceLocationManaGainEffect(ability.effects[0]!) && commonEmptyAbilityParts(ability);
}

function isExactAttributeChoiceTarget(value: RuleNode): boolean {
  if (value.type !== 'choice' || typeof value.id !== 'string' || value.id.length === 0 || !Array.isArray(value.options)) return false;
  const count = value.count && typeof value.count === 'object' && !Array.isArray(value.count) ? value.count as RuleNode : {};
  if (count.min !== 1 || count.max !== 1 || !exactKeys(count, ['min', 'max'])) return false;
  const options = value.options as unknown[];
  if (options.length !== SOURCE_LOCATION_BASE_POWER_ATTRIBUTES.length) return false;
  const ids: string[] = [];
  for (const option of options) {
    if (!option || typeof option !== 'object' || Array.isArray(option)) return false;
    const record = option as RuleNode;
    if (typeof record.id !== 'string' || !SOURCE_LOCATION_BASE_POWER_ATTRIBUTES.includes(record.id as SourceLocationBasePowerAttribute) ||
        (record.label !== undefined && typeof record.label !== 'string') ||
        !Object.keys(record).every((key) => ['id', 'label'].includes(key))) return false;
    ids.push(record.id);
  }
  return new Set(ids).size === SOURCE_LOCATION_BASE_POWER_ATTRIBUTES.length &&
    SOURCE_LOCATION_BASE_POWER_ATTRIBUTES.every((attribute) => ids.includes(attribute)) &&
    Object.keys(value).every((key) => ['id', 'type', 'count', 'options'].includes(key));
}
export function isAcceptedSourceLocationBasicPowerAbility(ability: AuthoringAbility): boolean {
  const activation = ability.activation;
  if (ability.targets.length !== 1 || !isExactAttributeChoiceTarget(ability.targets[0]!)) return false;
  const targetId = String(ability.targets[0]!.id);
  return ability.kind === 'phase_action' && automaticNoHost(ability) &&
    activation.phase === 'advance' && activation.opens === 'controller_action_window' && activation.requiresSourceState === 'active' &&
    exactKeys(activation, ['phase', 'opens', 'requiresSourceState']) && ability.conditions.length === 0 && ability.cost.length === 0 &&
    ability.effects.length === 1 && isSetSourceLocationBasicBasePowerMultiplierEffect(ability.effects[0]!) && ability.effects[0]!.target === targetId &&
    commonEmptyAbilityParts(ability);
}

export function containsSourceLocationCastleNode(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const record = value as RuleNode;
  return record.type === FORBID_OTHER_PLAYERS_AT_ACTIVE_SOURCE_LOCATION_MANA_GAIN_EFFECT ||
    record.type === SET_SOURCE_LOCATION_BASIC_BASE_POWER_MULTIPLIER_FROM_CHOICE_EFFECT ||
    Object.values(record).some(containsSourceLocationCastleNode);
}

function liveActiveSource(state: GameState, instanceId: string): boolean {
  const card = state.cards.find((candidate) => candidate.instanceId === instanceId);
  const cardState = state.abilityRuntime?.cardState[instanceId];
  return !!card && card.zone === 'attack_area' && cardState?.active === true && cardState.faceDown !== true;
}
function sourceHasAcceptedAbility(state: GameState, instanceId: string, predicate: (ability: AuthoringAbility) => boolean): boolean {
  const card = state.cards.find((candidate) => candidate.instanceId === instanceId);
  const definition = card ? state.abilityRuntime?.pack.cards[card.definitionId] : undefined;
  return definition?.mode === 'automatic' && definition.abilities.some(predicate);
}

export function isManaGainForbiddenByActiveSourceLocationAura(state: GameState, playerId: string): boolean {
  return !!manaGainForbidSource(state, playerId);
}

export function manaGainForbidSource(state: GameState, playerId: string) {
  const target = state.players.find((candidate) => candidate.id === playerId && candidate.status === 'active');
  if (!target?.locationId || !state.abilityRuntime) return undefined;
  return state.cards.find((source) => {
    if (source.controllerPlayerId === playerId || !liveActiveSource(state, source.instanceId) ||
        !sourceHasAcceptedAbility(state, source.instanceId, isAcceptedSourceLocationManaGainForbidAbility)) return false;
    const controller = state.players.find((candidate) => candidate.id === source.controllerPlayerId && candidate.status === 'active');
    return !!controller?.locationId && controller.locationId === target.locationId &&
      !isProtectedFromOpponentEffects(state, playerId, source.controllerPlayerId);
  });
}

export function sourceLocationBasicAttackBasePowerMultiplier(state: GameState, targetInstanceId: string): number {
  const runtime = state.abilityRuntime;
  const target = state.cards.find((candidate) => candidate.instanceId === targetInstanceId);
  const targetState = runtime?.cardState[targetInstanceId];
  const targetDef = effectiveCardDefinition(state, targetInstanceId);
  if (!runtime || !target || target.zone !== 'attack_area' || targetState?.active !== true || targetState.faceDown === true ||
      targetDef?.cardType !== 'basic_attack') return 1;
  const targetPlayer = state.players.find((candidate) => candidate.id === target.controllerPlayerId && candidate.status === 'active');
  if (!targetPlayer?.locationId || !getEnabledLocations(state.map, state.locationConfig).some(location =>
    location.id === targetPlayer.locationId && location.tags.includes('battlefield'))) return 1;
  let multiplier = 1;
  for (const source of state.cards) {
    const sourceState = runtime.cardState[source.instanceId];
    const modifier = sourceState?.sourceLocationBasicBasePowerMultiplier;
    if (!modifier || modifier.controllerId !== source.controllerPlayerId || modifier.round !== state.round.roundNumber || modifier.multiplier !== 2 ||
        !SOURCE_LOCATION_BASE_POWER_ATTRIBUTES.includes(modifier.attribute) || !liveActiveSource(state, source.instanceId) ||
        !sourceHasAcceptedAbility(state, source.instanceId, isAcceptedSourceLocationBasicPowerAbility)) continue;
    const controller = state.players.find((candidate) => candidate.id === source.controllerPlayerId && candidate.status === 'active');
    if (!controller?.locationId || controller.locationId !== targetPlayer.locationId ||
        isProtectedFromOpponentEffects(state, targetPlayer.id, source.controllerPlayerId) ||
        !getEffectiveCardAttributes(state, targetInstanceId).some(attribute =>
          (attribute === '敏捷' ? '迅捷' : attribute) === modifier.attribute)) continue;
    multiplier *= 2;
  }
  return multiplier;
}

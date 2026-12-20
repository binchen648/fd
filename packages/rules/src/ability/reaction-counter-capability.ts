import type { GameState } from '../schema/game';
import type { AbilityEvent, AuthoringAbility, PlayerId, RuleNode, SafeEvent } from './types';

export const ARM_OPPONENT_ACTION_REACTION_COUNTER_EFFECT = 'arm_opponent_action_reaction_counter' as const;
export const HALVE_REACTION_COUNTER_AFTER_BATTLE_EFFECT = 'halve_reaction_counter_after_battle' as const;
export const SPEND_REACTION_COUNTER_MOVE_ONE_EFFECT = 'spend_reaction_counter_move_one' as const;
export const SPEND_REACTION_COUNTER_PLAY_TOP_EFFECT = 'spend_reaction_counter_play_top' as const;
export const SPEND_REACTION_COUNTER_PLAY_HAND_FREE_EFFECT = 'spend_reaction_counter_play_hand_free' as const;
export const PAY_MANA_GAIN_REACTION_COUNTER_EFFECT = 'pay_mana_gain_reaction_counter' as const;
export const DOUBLE_SOURCE_BASE_POWER_IF_MOVED_EFFECT = 'double_source_base_power_if_moved_at_least' as const;

function exactKeys(value: RuleNode, allowed: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === allowed.length && keys.every((key) => allowed.includes(key));
}
function empty(value: RuleNode): boolean { return Object.keys(value).length === 0; }
function automaticNoHost(ability: AuthoringAbility): boolean {
  return ability.execution.mode === 'automatic' && Array.isArray(ability.execution.allowedOperations) && ability.execution.allowedOperations.length === 0;
}
function standardResponse(ability: AuthoringAbility): boolean {
  return exactKeys(ability.responseWindow, ['order', 'passBehavior']) && ability.responseWindow.order === 'turn_order' &&
    ability.responseWindow.passBehavior === 'decline_this_window';
}
function counterKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9:._-]{0,95}$/i.test(value);
}
function commonEmpty(ability: AuthoringAbility): boolean {
  return ability.conditions.length === 0 && ability.targets.length === 0 && ability.cost.length === 0 &&
    ability.ruleModifiers.length === 0 && ability.creates.length === 0 && empty(ability.lifecycle) &&
    empty(ability.limit) && empty(ability.visibility) && standardResponse(ability) && automaticNoHost(ability);
}

export function isArmOpponentActionReactionCounterEffect(value: RuleNode): boolean {
  return value.type === ARM_OPPONENT_ACTION_REACTION_COUNTER_EFFECT && counterKey(value.counterKey) &&
    value.skillPlayGain === 1 && value.commandSealUseGain === 1 && value.moveToControllerBattlefieldGain === 1 &&
    value.moveAwardOncePerPlayerPerRound === true &&
    exactKeys(value, ['type', 'counterKey', 'skillPlayGain', 'commandSealUseGain', 'moveToControllerBattlefieldGain', 'moveAwardOncePerPlayerPerRound']);
}
export function isHalveReactionCounterAfterBattleEffect(value: RuleNode): boolean {
  return value.type === HALVE_REACTION_COUNTER_AFTER_BATTLE_EFFECT && counterKey(value.counterKey) && value.rounding === 'ceil_loss' &&
    exactKeys(value, ['type', 'counterKey', 'rounding']);
}
export function isSpendReactionCounterMoveOneEffect(value: RuleNode): boolean {
  return value.type === SPEND_REACTION_COUNTER_MOVE_ONE_EFFECT && counterKey(value.counterKey) &&
    ((value.direction === 'backward' && value.amount === 1) || (value.direction === 'forward' && value.amount === 2)) &&
    exactKeys(value, ['type', 'counterKey', 'amount', 'direction']);
}
export function isSpendReactionCounterPlayTopEffect(value: RuleNode): boolean {
  return value.type === SPEND_REACTION_COUNTER_PLAY_TOP_EFFECT && counterKey(value.counterKey) && value.amount === 4 &&
    value.sourceZone === 'deck' && value.payCardCosts === true && exactKeys(value, ['type', 'counterKey', 'amount', 'sourceZone', 'payCardCosts']);
}
export function isSpendReactionCounterPlayHandFreeEffect(value: RuleNode): boolean {
  return value.type === SPEND_REACTION_COUNTER_PLAY_HAND_FREE_EFFECT && counterKey(value.counterKey) && value.amount === 7 &&
    value.sourceZone === 'hand' && value.payCardCosts === false && typeof value.target === 'string' && value.target.length > 0 &&
    exactKeys(value, ['type', 'counterKey', 'amount', 'sourceZone', 'payCardCosts', 'target']);
}
export function isPayManaGainReactionCounterEffect(value: RuleNode): boolean {
  return value.type === PAY_MANA_GAIN_REACTION_COUNTER_EFFECT && counterKey(value.counterKey) && value.manaCost === 1 && value.gain === 2 &&
    exactKeys(value, ['type', 'counterKey', 'manaCost', 'gain']);
}
export function isDoubleSourceBasePowerIfMovedEffect(value: RuleNode): boolean {
  return value.type === DOUBLE_SOURCE_BASE_POWER_IF_MOVED_EFFECT && value.minimumMovementDistance === 3 && value.multiplier === 2 &&
    value.duration === 'while_source_active' && exactKeys(value, ['type', 'minimumMovementDistance', 'multiplier', 'duration']);
}

function exactPhaseAction(ability: AuthoringAbility, phase: 'action' | 'combat'): boolean {
  const opens = phase === 'action' ? 'controller_action_window' : 'controller_combat_action_window';
  return ability.kind === 'phase_action' && ability.activation.phase === phase && ability.activation.opens === opens &&
    exactKeys(ability.activation, ['phase', 'opens']) && commonEmpty(ability) && ability.effects.length === 1;
}
export function isAcceptedReactionCounterArmAbility(ability: AuthoringAbility): boolean {
  return exactPhaseAction(ability, 'action') && isArmOpponentActionReactionCounterEffect(ability.effects[0]!);
}
export function isAcceptedReactionCounterHalveAbility(ability: AuthoringAbility): boolean {
  return ability.kind === 'forced_trigger' && ability.activation.trigger === 'after_battle_ended' &&
    exactKeys(ability.activation, ['trigger']) && commonEmpty(ability) && ability.effects.length === 1 &&
    isHalveReactionCounterAfterBattleEffect(ability.effects[0]!);
}
export function isAcceptedReactionCounterMoveAbility(ability: AuthoringAbility): boolean {
  return exactPhaseAction(ability, 'combat') && isSpendReactionCounterMoveOneEffect(ability.effects[0]!);
}
export function isAcceptedReactionCounterPlayTopAbility(ability: AuthoringAbility): boolean {
  return exactPhaseAction(ability, 'combat') && isSpendReactionCounterPlayTopEffect(ability.effects[0]!);
}
function exactSingleControllerHandTarget(value: RuleNode): boolean {
  const scope = value.scope && typeof value.scope === 'object' && !Array.isArray(value.scope) ? value.scope as RuleNode : {};
  const count = value.count && typeof value.count === 'object' && !Array.isArray(value.count) ? value.count as RuleNode : {};
  return value.type === 'card_instance' && typeof value.id === 'string' && value.id.length > 0 &&
    scope.zone === 'hand' && scope.owner === 'controller' && exactKeys(scope, ['zone', 'owner']) &&
    count.min === 1 && count.max === 1 && exactKeys(count, ['min', 'max']) && Array.isArray(value.constraints) && value.constraints.length === 1 &&
    (value.constraints[0] as RuleNode).type === 'effect_playable_face_up' && exactKeys(value.constraints[0] as RuleNode, ['type']) &&
    exactKeys(value, ['id', 'type', 'scope', 'count', 'constraints']);
}
export function isAcceptedReactionCounterPlayHandAbility(ability: AuthoringAbility): boolean {
  if (ability.kind !== 'phase_action' || ability.activation.phase !== 'combat' || ability.activation.opens !== 'controller_combat_action_window' ||
      !exactKeys(ability.activation, ['phase', 'opens']) || ability.targets.length !== 1 || !exactSingleControllerHandTarget(ability.targets[0]!) ||
      ability.conditions.length !== 0 || ability.cost.length !== 0 || ability.ruleModifiers.length !== 0 || ability.creates.length !== 0 ||
      !empty(ability.lifecycle) || !empty(ability.limit) || !empty(ability.visibility) || !standardResponse(ability) || !automaticNoHost(ability) || ability.effects.length !== 1) return false;
  return isSpendReactionCounterPlayHandFreeEffect(ability.effects[0]!) && ability.effects[0]!.target === ability.targets[0]!.id;
}

export function isAcceptedReactionCounterGainAbility(ability: AuthoringAbility): boolean {
  return exactPhaseAction(ability, 'action') && isPayManaGainReactionCounterEffect(ability.effects[0]!);
}
export function isAcceptedMovedSourceDoubleAbility(ability: AuthoringAbility): boolean {
  return exactPhaseAction(ability, 'combat') && isDoubleSourceBasePowerIfMovedEffect(ability.effects[0]!);
}

const privilegedTypes = new Set<string>([
  ARM_OPPONENT_ACTION_REACTION_COUNTER_EFFECT,
  HALVE_REACTION_COUNTER_AFTER_BATTLE_EFFECT,
  SPEND_REACTION_COUNTER_MOVE_ONE_EFFECT,
  SPEND_REACTION_COUNTER_PLAY_TOP_EFFECT,
  SPEND_REACTION_COUNTER_PLAY_HAND_FREE_EFFECT,
  PAY_MANA_GAIN_REACTION_COUNTER_EFFECT,
  DOUBLE_SOURCE_BASE_POWER_IF_MOVED_EFFECT,
]);
export function containsReactionCounterPrivilegedNode(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsReactionCounterPrivilegedNode);
  if (!value || typeof value !== 'object') return false;
  const current = value as RuleNode;
  if (privilegedTypes.has(String(current.type))) return true;
  return Object.values(current).some(containsReactionCounterPrivilegedNode);
}
export function isAcceptedReactionCounterCapabilityAbility(ability: AuthoringAbility): boolean {
  return isAcceptedReactionCounterArmAbility(ability) || isAcceptedReactionCounterHalveAbility(ability) ||
    isAcceptedReactionCounterMoveAbility(ability) || isAcceptedReactionCounterPlayTopAbility(ability) ||
    isAcceptedReactionCounterPlayHandAbility(ability) || isAcceptedReactionCounterGainAbility(ability) ||
    isAcceptedMovedSourceDoubleAbility(ability);
}

function runtime(state: GameState) { return state.abilityRuntime; }
function flagBag(state: GameState, playerId: PlayerId): Record<string, boolean | string | number> {
  const r = runtime(state); if (!r) return {};
  return (r.structuredPlayerFlagsByPlayer ??= {})[playerId] ??= {};
}
export function reactionCounterValue(state: GameState, playerId: PlayerId, counterKey: string): number {
  const value = runtime(state)?.structuredPlayerFlagsByPlayer?.[playerId]?.[counterKey]; if (value === undefined) return 0;
  if (!Number.isSafeInteger(value) || Number(value) < 0) throw new Error('REACTION_COUNTER_INVALID'); return Number(value);
}
export function setReactionCounterValue(state: GameState, playerId: PlayerId, counterKey: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('REACTION_COUNTER_INVALID'); flagBag(state, playerId)[counterKey] = value;
}
type ReactionArm = NonNullable<NonNullable<GameState['abilityRuntime']>['reactionArms']>[number];

export function armReactionCounter(state: GameState, controllerId: PlayerId, sourceCardId: string, ability: AuthoringAbility): void {
  if (!isAcceptedReactionCounterArmAbility(ability)) throw new Error('REACTION_COUNTER_ARM_INVALID');
  const runtime = state.abilityRuntime!;
  const counterKey = String(ability.effects[0]!.counterKey);
  const arms = runtime.reactionArms ??= [];
  if (arms.some(arm => arm.controllerId === controllerId && arm.counterKey === counterKey && arm.round === state.round.roundNumber)) return;
  arms.push({controllerId, counterKey, sourceCardId, abilityId: ability.id, round: state.round.roundNumber, pending: {}, moved: []});
}

function actionPlayerId(state: GameState): string | undefined {
  if (state.round.activePhase !== 'action') return undefined;
  return state.players.find(player => player.status === 'active' && player.seat === state.round.prioritySeat)?.id;
}

function acceptedArmSource(state: GameState, arm: ReactionArm): boolean {
  const source = state.cards.find(card => card.instanceId === arm.sourceCardId);
  const ability = source && state.abilityRuntime?.pack.cards[source.definitionId]?.abilities.find(entry => entry.id === arm.abilityId);
  return !!source && !!ability && source.ownerPlayerId === arm.controllerId &&
    isAcceptedReactionCounterArmAbility(ability) && ability.effects[0]?.counterKey === arm.counterKey;
}
export function validReactionArmState(state: GameState): boolean {
  const arms = state.abilityRuntime?.reactionArms ?? [];
  const players = new Set(state.players.map(player => player.id));
  return new Set(arms.map(arm => `${arm.controllerId}:${arm.counterKey}`)).size === arms.length &&
    arms.every(arm => arm.round === state.round.roundNumber && acceptedArmSource(state, arm) &&
      players.has(arm.controllerId) && Object.keys(arm.pending).every(actor => players.has(actor) && actor !== arm.controllerId) &&
      arm.moved.every(actor => players.has(actor) && actor !== arm.controllerId) && new Set(arm.moved).size === arm.moved.length);
}
function liveOpponentArms(state: GameState, actor: PlayerId): ReactionArm[] {
  return (state.abilityRuntime?.reactionArms ?? []).filter(arm => {
    const source = state.cards.find(card => card.instanceId === arm.sourceCardId);
    return arm.round === state.round.roundNumber && arm.controllerId !== actor && acceptedArmSource(state, arm) &&
      source?.controllerPlayerId === arm.controllerId && !['discard', 'removed_from_game'].includes(source.zone);
  });
}
function creditPending(arm: ReactionArm, actor: PlayerId): void {
  arm.pending[actor] = (arm.pending[actor] ?? 0) + 1;
}
export function notifyReactionCounterCommandSealUse(state: GameState, actor: PlayerId): void {
  if (actionPlayerId(state) !== actor) return;
  for (const arm of liveOpponentArms(state, actor)) creditPending(arm, actor);
}
/** Record from the actual counter after the mutation, not from the requested delta. */
export function commitReactionCounterChange(state:GameState,playerId:PlayerId,key:string,after:number,
  receipt:Pick<SafeEvent,'sourceCardId'|'abilityId'|'details'> &
    {type:'reaction_counter_gained'|'reaction_counter_halved_after_battle'}):void {
  const before=reactionCounterValue(state,playerId,key);
  setReactionCounterValue(state,playerId,key,after);
  const observed=reactionCounterValue(state,playerId,key);
  if (before===observed) return;
  state.abilityRuntime?.events.push({...receipt,playerId,before,after:observed,delta:observed-before,
    details:{...receipt.details,counterKey:key}});
}
export function settleReactionCounterEvent(state: GameState, event: AbilityEvent): void {
  const actor = event.playerId;
  if (!actor) return;
  const ownAction = actionPlayerId(state) === actor;
  const externalMove = !ownAction && event.type === 'after_controller_enters_location' && event.locationChanged === true;
  if (!ownAction && !externalMove) return;
  for (const arm of liveOpponentArms(state, actor)) {
    if (event.type === 'after_controller_action_turn_ended') {
      const amount = arm.pending[actor] ?? 0;
      delete arm.pending[actor];
      if (amount > 0) {
        commitReactionCounterChange(state,arm.controllerId,arm.counterKey,
          reactionCounterValue(state,arm.controllerId,arm.counterKey)+amount,{
            type:'reaction_counter_gained',sourceCardId:arm.sourceCardId,abilityId:arm.abilityId,
            details:{actor,round:String(state.round.roundNumber)},
          });
      }
    } else if (event.type === 'on_card_played') {
      const source = state.cards.find(card => card.instanceId === event.sourceCardId && card.controllerPlayerId === actor);
      const cardType = source && state.abilityRuntime?.pack.cards[source.definitionId]?.cardType;
      if (['servant_skill', 'master_skill', 'skill'].includes(String(cardType))) creditPending(arm, actor);
    } else if (event.type === 'after_controller_enters_location' && !arm.moved.includes(actor)) {
      const controller = state.players.find(player => player.id === arm.controllerId);
      const location = state.map.locations.find(entry => entry.id === event.locationId);
      const movedPlayer = state.players.find(player => player.id === actor && player.status === 'active');
      if (event.locationChanged !== false && location?.tags.includes('battlefield') &&
          controller?.locationId === location.id && (ownAction || movedPlayer?.locationId === location.id)) {
        arm.moved.push(actor);
        if (ownAction) creditPending(arm, actor);
        else {
          // No action-end window belongs to this forced move; never leave a stale pending credit.
          commitReactionCounterChange(state, arm.controllerId, arm.counterKey,
            reactionCounterValue(state, arm.controllerId, arm.counterKey) + 1, {
              type: 'reaction_counter_gained', sourceCardId: arm.sourceCardId, abilityId: arm.abilityId,
              details: {actor, round: String(state.round.roundNumber)},
            });
        }
      }
    }
  }
}

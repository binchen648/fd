import {planMasterDeckBonusDraw,bonusDrawFact} from './master-deck-draw-bonus';
import { commitSealInventory } from './seal-inventory';
import { classifyAdjustedSeals, sealReceiptSemantic } from './seal-mutation';
import { commitObservedAbilityVictoryPoints } from './definition-resource-binding-capability';
import { joinAttackArea } from './attack-entry-facts';
import { hasFounder } from './zouken-seal-substitution';
import { isPaidBattleCoVictory } from './battle-co-victory';
import { recordFirstActivationRound } from './first-activation-value';
import {releaseTerrain} from './terrain-state';
import { faceDownAttackActivationForbidden, recordCardExposure, selectorPlayerIds } from './interpreter';
import { blocksServantRevealByConcealment, completeServantRevealThroughConcealment, publishTrueNameSkillSlots, isOwnedNativeSkillSlot } from './owner-self-mechanics';
import type { GameState, PlayerState } from '../schema/game';
import { cloneDoExecutionState } from '../do-incremental-capture';
import type { LocationId } from '../schema/location';
import { isActiveCardSource } from '../core/card-source-state';
import { getEnabledLocations } from '../core/map-engine';
import type { AbilityRuntime, AuthoringAbility, ExecutableCardDefinition, PlayerId, SafeEvent } from './types';
import { clearTransientCardTransformState } from './card-instance-state';
import { isCardCloseForbidden } from './card-close-forbid';
import {hasSakuraCorruptedChalice} from './sakura-master';
import { timedResourceSuppressed, grantMana, isLocationResourceGainForbidden, loseMana, setManaBalance, spendMana } from '../core/rule-overrides';
import { hasActiveEmiyaUbw } from './emiya-ubw';
import { resolveExtendedEffect } from './extended-effects';
import { isSetupCreateToSkillSemantic, isSetupCreateToSkillTargetDefinition } from './setup-create-to-skill';

export type EffectExecutionStatus = 'applied' | 'no_op';
export type BindingFieldType = 'number' | 'player_ids' | 'boolean' | 'status';
export type EffectResultType =
  | 'remove_advantage_position'
  | 'create_card'
  | 'move_card'
  | 'move_all_remaining'
  | 'move_source_card'
  | 'move_player'
  | 'reveal_servant_package'
  | 'draw_cards'
  | 'play_selected_cards'
  | 'play_source_card'
  | 'attach_card_to_player_attack'
  | 'activate_card_by_id'
  | 'close_source_card'
  | 'adjust_mana'
  | 'create_modifier'
  | 'set_mana'
  | 'pay_mana'
  | 'adjust_command_seals'
  | 'adjust_victory_points'
  | 'noop'
  | 'fail_invariant';

export interface AffectedEntityRef {
  kind: 'player' | 'card';
  id: PlayerId;
}

export interface EffectResultEnvelope<Type extends EffectResultType = EffectResultType, Payload = unknown> {
  effectId: string;
  effectType: Type;
  status: EffectExecutionStatus;
  affectedEntities: AffectedEntityRef[];
  payload: Payload;
  emittedEventIds: string[];
}

export interface RemoveAdvantagePositionResult {
  affectedPlayerIds: PlayerId[];
  removedCount: number;
}

export interface MoveCardResult {
  movedCardIds: string[];
  movedCount: number;
  activatedCount: number;
}

export interface AdjustVictoryPointsResult {
  playerId: PlayerId;
  before: number;
  after: number;
  amount: number;
}

export interface AdjustManaResult {
  playerId: PlayerId;
  requestedAmount: number;
  actualAmount: number;
  before: number;
  after: number;
}

export interface SetManaResult {
  playerId: PlayerId;
  targetAmount: number;
  actualDelta: number;
  before: number;
  after: number;
}

export interface PayManaResult {
  playerId: PlayerId;
  requestedAmount: number;
  actualAmount: number;
  before: number;
  after: number;
}

export interface AdjustCommandSealsResult {
  playerId: PlayerId;
  requestedAmount: number;
  actualAmount: number;
  before: number;
  after: number;
  directive?: string;
}

export interface MoveAllRemainingResult {
  ownerPlayerId: PlayerId;
  from: string;
  to: string;
  movedCount: number;
  movedCardIds: string[];
}

export interface MoveSourceCardResult {
  cardInstanceId: string;
  fromZone: string;
  toZone: 'skill' | 'removed_from_game';
  movedCount: number;
}

export interface MovePlayerEffectResult {
  playerId: PlayerId;
  fromLocationId: string;
  toLocationId: string;
  movedCount: number;
}

export interface RevealServantPackageResult {
  playerId: PlayerId;
  revealedCount: number;
}

export interface DrawCardsResult {
  playerId: PlayerId;
  requestedCount: number;
  actualCount: number;
  movedCardIds: string[];
}

export interface PlaySelectedCardsResult {
  playerId: PlayerId;
  requestedCount: number;
  playedCount: number;
  cardInstanceIds: string[];
  faceDown: boolean;
}

export interface PlaySourceCardResult {
  playerId: PlayerId;
  cardInstanceId: string;
  destinationZone: string;
  playedCount: number;
  faceDown: boolean;
}

export interface AttachCardToPlayerAttackResult {
  sourceOwnerId: PlayerId;
  targetPlayerId: PlayerId;
  cardInstanceId: string;
  attachedCount: number;
  returnAtRoundEnd: boolean;
  controllerCannotWinStatus: string;
}

export interface ActivateCardByIdResult {
  definitionId: string;
  cardInstanceId: string;
  activatedCount: number;
}

export interface CloseSourceCardResult {
  cardInstanceId: string;
  fromZone: string;
  toZone: 'skill';
  closedCount: number;
}

export interface CreateCardResult {
  playerId: PlayerId;
  definitionId: string;
  destinationZone: 'skill';
  createdInstanceIds: string[];
  createdCount: number;
}

export interface NoopResult {
  reason: string;
}

export interface FailInvariantResult {
  message: string;
}

export type KnownEffectResult =
  | EffectResultEnvelope<'remove_advantage_position', RemoveAdvantagePositionResult>
  | EffectResultEnvelope<'create_card', CreateCardResult>
  | EffectResultEnvelope<'move_card', MoveCardResult>
  | EffectResultEnvelope<'move_all_remaining', MoveAllRemainingResult>
  | EffectResultEnvelope<'move_source_card', MoveSourceCardResult>
  | EffectResultEnvelope<'move_player', MovePlayerEffectResult>
  | EffectResultEnvelope<'reveal_servant_package', RevealServantPackageResult>
  | EffectResultEnvelope<'draw_cards', DrawCardsResult>
  | EffectResultEnvelope<'play_selected_cards', PlaySelectedCardsResult>
  | EffectResultEnvelope<'play_source_card', PlaySourceCardResult>
  | EffectResultEnvelope<'attach_card_to_player_attack', AttachCardToPlayerAttackResult>
  | EffectResultEnvelope<'activate_card_by_id', ActivateCardByIdResult>
  | EffectResultEnvelope<'close_source_card', CloseSourceCardResult>
  | EffectResultEnvelope<'adjust_mana', AdjustManaResult>
  | EffectResultEnvelope<'create_modifier', { amount: number }>
  | EffectResultEnvelope<'set_mana', SetManaResult>
  | EffectResultEnvelope<'pay_mana', PayManaResult>
  | EffectResultEnvelope<'adjust_command_seals', AdjustCommandSealsResult>
  | EffectResultEnvelope<'adjust_victory_points', AdjustVictoryPointsResult>
  | EffectResultEnvelope<'noop', NoopResult>
  | EffectResultEnvelope<'fail_invariant', FailInvariantResult>;

export type BindingFieldSchema = Record<string, BindingFieldType>;

export const resultSchemas: Record<EffectResultType, BindingFieldSchema> = {
  remove_advantage_position: {
    affectedPlayerIds: 'player_ids',
    removedCount: 'number',
    status: 'status',
  },
  create_card: {
    createdCount: 'number',
    status: 'status',
  },
  move_card: {
    movedCount: 'number',
    activatedCount: 'number',
    status: 'status',
  },
  move_all_remaining: {
    movedCount: 'number',
    status: 'status',
  },
  move_source_card: {
    movedCount: 'number',
    status: 'status',
  },
  move_player: {
    movedCount: 'number',
    status: 'status',
  },
  reveal_servant_package: {
    revealedCount: 'number',
    status: 'status',
  },
  draw_cards: {
    requestedCount: 'number',
    actualCount: 'number',
    status: 'status',
  },
  play_selected_cards: {
    requestedCount: 'number',
    playedCount: 'number',
    status: 'status',
  },
  play_source_card: {
    playedCount: 'number',
    status: 'status',
  },
  attach_card_to_player_attack: {
    attachedCount: 'number',
    status: 'status',
  },
  activate_card_by_id: {
    activatedCount: 'number',
    status: 'status',
  },
  close_source_card: {
    closedCount: 'number',
    status: 'status',
  },
  adjust_victory_points: {
    before: 'number',
    after: 'number',
    amount: 'number',
    status: 'status',
  },
  create_modifier: { amount: 'number', status: 'status' },
  adjust_mana: {
    before: 'number',
    after: 'number',
    requestedAmount: 'number',
    actualAmount: 'number',
    status: 'status',
  },
  set_mana: {
    before: 'number',
    after: 'number',
    targetAmount: 'number',
    actualDelta: 'number',
    status: 'status',
  },
  pay_mana: {
    before: 'number',
    after: 'number',
    requestedAmount: 'number',
    actualAmount: 'number',
    status: 'status',
  },
  adjust_command_seals: {
    before: 'number',
    after: 'number',
    requestedAmount: 'number',
    actualAmount: 'number',
    status: 'status',
  },
  noop: {
    status: 'status',
  },
  fail_invariant: {
  },
};

interface BindingDefinition {
  id: string;
  effectType: EffectResultType;
  fields: BindingFieldSchema;
}

export interface ResolutionBindingStore {
  set(bindingId: string, result: KnownEffectResult): void;
  get(bindingId: string): KnownEffectResult | undefined;
}

class MapResolutionBindingStore implements ResolutionBindingStore {
  private readonly bindings = new Map<string, KnownEffectResult>();

  set(bindingId: string, result: KnownEffectResult): void {
    this.bindings.set(bindingId, result);
  }

  get(bindingId: string): KnownEffectResult | undefined {
    return this.bindings.get(bindingId);
  }
}

export interface AbilityResolutionContext {
  resolutionId: string;
  causationId: string;
  controllerId: PlayerId;
  sourceCardId: string;
  abilityId: string;
  variables: Record<string, number>;
  selections: Record<string, string[]>;
  bindings: ResolutionBindingStore;
  hooks: AbilityResolutionHooks;
}

export interface AbilityResolutionHooks {
  /** Observe each VP write boundary on the transaction working state, never the committed input. */
  observeVictoryPoints?: (state: GameState) => void;
  adjustVictoryPointAward?: (state: GameState, playerId: string, amount: number) => number;
  payMana?: (state:GameState,playerId:PlayerId,amount:number,effectId:string)=>number;
  canAffectPlayer?: (state: GameState, targetId: string, controllerId: string) => boolean;
  isCardTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean;
  movePlayer?: (input: { state: GameState; playerId: PlayerId; targetId: string; toLocationId: string }) => { fromLocationId: string; toLocationId: string; movedCount: number; emittedEventIds: string[] };
  playSelectedCards?: (input: { state: GameState; playerId: PlayerId; cardInstanceIds: string[]; faceDown: boolean }) => { playedCount: number };
  playSourceCard?: (input: { state: GameState; playerId: PlayerId; sourceCardId: string; faceDown: boolean }) => { playedCount: number; destinationZone: string };
}

export type ValueExpression =
  | number
  | { expr: 'binding_field'; binding: string; field: string; valueType: 'number' }
  | { expr: 'multiply'; args: ValueExpression[] };

export type TargetExpression =
  | { expr: 'player_ids'; ids: PlayerId[] }
  | { expr: 'same_battlefield_opponents' }
  | { expr: 'current_combat_opponents' }
  | { expr: 'binding_field'; binding: string; field: string; valueType: 'player_ids' };

export type ConditionExpression =
  | boolean
  | { expr: 'controller_at_battlefield' }
  | { expr: 'gt'; left: ValueExpression; right: ValueExpression }
  | { expr: 'binding_field'; binding: string; field: string; valueType: 'boolean' }
  | { expr: 'binding_status'; binding: string; status: EffectExecutionStatus };

export type ResolutionEffectNode =
  | { id: string; type: 'remove_advantage_position'; target: TargetExpression; bind?: string }
  | { id: string; type: 'create_card'; cardId: string; to: 'skill'; bind?: string }
  | { id: string; type: 'move_card'; target: string; from: string; to: string; activate?: boolean; bind?: string }
  | { id: string; type: 'move_all_remaining'; owner: 'controller'; from: string; to: string; bind?: string }
  | { id: string; type: 'move_source_card'; to: 'skill' | 'removed_from_game'; bind?: string }
  | { id: string; type: 'move_player'; player: 'controller'; to: string; bind?: string }
  | { id: string; type: 'reveal_servant_package'; bind?: string }
  | { id: string; type: 'draw_cards'; player: 'controller'; count: ValueExpression; bind?: string }
  | { id: string; type: 'play_selected_cards'; target: string; face: 'face_down' | 'face_up'; bind?: string }
  | { id: string; type: 'play_source_card'; face: 'face_down' | 'face_up'; bind?: string }
  | { id: string; type: 'attach_card_to_player_attack'; cardId: string; target: string; returnAtRoundEnd: boolean; controllerCannotWinStatus: string; bind?: string }
  | { id: string; type: 'activate_card_by_id'; definitionId: string; bind?: string }
  | { id: string; type: 'close_source_card'; bind?: string }
  | { id: string; type: 'adjust_mana'; player: 'controller'; targetRef?: string; amount: ValueExpression; bind?: string }
  | { id: string; type: 'create_modifier'; modifier: { type:'power_bonus'; operation:'add'|'multiply'; rule?:'card.currentPower'|'attack.basePower'; duration:'this_round'; scope:{subject:'source_card'}; amount:ValueExpression; sourceMustRemainActive?:boolean }; bind?:string }
  | { id: string; type: 'set_mana'; player: 'controller'; amount: number; bind?: string }
  | { id: string; type: 'pay_mana'; player: 'controller'; amount: ValueExpression; selection?: string; bind?: string }
  | { id: string; type: 'adjust_command_seals'; player: 'controller'; amount: ValueExpression; directive?: string; bind?: string }
  | { id: string; type: 'adjust_victory_points'; player: 'controller'; amount: ValueExpression; bind?: string }
  | { id: string; type: 'noop'; reason: string; bind?: string }
  | { id: string; type: 'fail_invariant'; message: string }
  | { id: string; type: 'branch'; branches: ResolutionBranch[] };

export interface ResolutionBranch {
  if?: ConditionExpression;
  then: ResolutionEffectNode[];
}

export interface DataFlowIssue {
  code:
    | 'invalid_resolution_node'
    | 'unregistered_primitive'
    | 'unknown_binding'
    | 'future_binding'
    | 'duplicate_binding'
    | 'invalid_result_field'
    | 'wrong_expression_type'
    | 'unsafe_branch_binding';
  path: string;
  message: string;
}

export class DataFlowValidationError extends Error {
  constructor(readonly issues: DataFlowIssue[]) {
    super(`Resolution data-flow validation failed: ${issues.map((issue) => issue.code).join(', ')}`);
  }
}

export class ResolutionRuntimeError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

export interface AbilityResolutionTransaction {
  baseState: GameState;
  workingState: GameState;
  context: AbilityResolutionContext;
  emittedEvents: SafeEvent[];
  results: KnownEffectResult[];
}

export interface ExecuteResolutionInput {
  state: GameState;
  controllerId: PlayerId;
  sourceCardId: string;
  abilityId: string;
  effects: ResolutionEffectNode[];
  selections?: Record<string, string[]>;
  hooks?: AbilityResolutionHooks;
  resolutionId?: string;
  causationId?: string;
}

export interface ExecuteResolutionOutput {
  nextState: GameState;
  context: AbilityResolutionContext;
  emittedEvents: SafeEvent[];
  results: KnownEffectResult[];
}

export type ResolutionPrimitiveNode = Exclude<ResolutionEffectNode, { type: 'branch' }>;

export interface ResolutionPrimitive {
  type: ResolutionPrimitiveNode['type'];
  resultSchema: BindingFieldSchema;
  execute(transaction: AbilityResolutionTransaction, effect: ResolutionPrimitiveNode): KnownEffectResult;
}

const primitiveDefinitions: ResolutionPrimitive[] = [
  {
    type: 'remove_advantage_position',
    resultSchema: resultSchemas.remove_advantage_position,
    execute: removeAdvantagePositionPrimitive,
  },
  {
    type: 'create_card',
    resultSchema: resultSchemas.create_card,
    execute: createCardPrimitive,
  },
  {
    type: 'move_card',
    resultSchema: resultSchemas.move_card,
    execute: moveCardPrimitive,
  },
  {
    type: 'move_all_remaining',
    resultSchema: resultSchemas.move_all_remaining,
    execute: moveAllRemainingPrimitive,
  },
  {
    type: 'move_source_card',
    resultSchema: resultSchemas.move_source_card,
    execute: moveSourceCardPrimitive,
  },
  {
    type: 'move_player',
    resultSchema: resultSchemas.move_player,
    execute: movePlayerPrimitive,
  },
  {
    type: 'reveal_servant_package',
    resultSchema: resultSchemas.reveal_servant_package,
    execute: revealServantPackagePrimitive,
  },
  {
    type: 'draw_cards',
    resultSchema: resultSchemas.draw_cards,
    execute: drawCardsPrimitive,
  },
  {
    type: 'play_selected_cards',
    resultSchema: resultSchemas.play_selected_cards,
    execute: playSelectedCardsPrimitive,
  },
  {
    type: 'play_source_card',
    resultSchema: resultSchemas.play_source_card,
    execute: playSourceCardPrimitive,
  },
  {
    type: 'attach_card_to_player_attack',
    resultSchema: resultSchemas.attach_card_to_player_attack,
    execute: attachCardToPlayerAttackPrimitive,
  },
  {
    type: 'activate_card_by_id',
    resultSchema: resultSchemas.activate_card_by_id,
    execute: activateCardByIdPrimitive,
  },
  {
    type: 'close_source_card',
    resultSchema: resultSchemas.close_source_card,
    execute: closeSourceCardPrimitive,
  },
  {
    type: 'adjust_victory_points',
    resultSchema: resultSchemas.adjust_victory_points,
    execute: adjustVictoryPointsPrimitive,
  },
  {
    type: 'adjust_mana',
    resultSchema: resultSchemas.adjust_mana,
    execute: adjustManaPrimitive,
  },
  { type: 'create_modifier', resultSchema: resultSchemas.create_modifier, execute: createSourcePowerModifierPrimitive },
  {
    type: 'set_mana',
    resultSchema: resultSchemas.set_mana,
    execute: setManaPrimitive,
  },
  {
    type: 'pay_mana',
    resultSchema: resultSchemas.pay_mana,
    execute: payManaPrimitive,
  },
  {
    type: 'adjust_command_seals',
    resultSchema: resultSchemas.adjust_command_seals,
    execute: adjustCommandSealsPrimitive,
  },
  {
    type: 'noop',
    resultSchema: resultSchemas.noop,
    execute: noopPrimitive,
  },
  {
    type: 'fail_invariant',
    resultSchema: resultSchemas.fail_invariant,
    execute: failInvariantPrimitive,
  },
];

const resolutionPrimitiveRegistry = new Map<ResolutionPrimitiveNode['type'], ResolutionPrimitive>(
  primitiveDefinitions.map((primitive) => [primitive.type, primitive]),
);

export function getResolutionPrimitive(type: string): ResolutionPrimitive | undefined {
  return resolutionPrimitiveRegistry.get(type as ResolutionPrimitiveNode['type']);
}

export function listResolutionPrimitiveTypes(): ResolutionPrimitiveNode['type'][] {
  return [...resolutionPrimitiveRegistry.keys()];
}

export function hasResolutionDataFlowSyntax(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasResolutionDataFlowSyntax);
  if (!value || typeof value !== 'object') return false;
  const current = value as Record<string, unknown>;
  // `bind` alone is generic (any live primitive may expose a result binding); only the
  // resolution data-flow primitives and expressions select the legacy transaction pipeline.
  if (current.expr === 'binding_field' || current.expr === 'binding_status') return true;
  if (current.type === 'remove_advantage_position' || current.type === 'noop' || current.type === 'fail_invariant') return true;
  return Object.values(current).some(hasResolutionDataFlowSyntax);
}

export function isResultBindingProductionBridgeRouteCandidate(ability: AuthoringAbility): boolean {
  // The paid co-victory has its own exact live routing and consumes the live move receipt.
  if (isPaidBattleCoVictory(ability as unknown as Record<string,unknown>)) return false;
  if (ability.kind !== 'phase_action' || value(ability.activation.phase) !== 'combat' || value(ability.activation.opens) !== 'controller_combat_action_window') return false;
  return hasEffectType([...ability.effects, ...ability.creates], 'move_card') &&
    (hasResultBindingProductionBridgeSyntax([...ability.effects, ...ability.creates]) || hasResultBindingProductionBridgeTargetShape(ability.targets));
}

export function isResultBindingProductionBridgeSemantic(ability: AuthoringAbility): boolean {
  if (!isResultBindingProductionBridgeRouteCandidate(ability) || ability.execution.mode !== 'automatic') return false;
  if (hiddenLuckBasePowerBridgeModifier(ability) || ownFistDiscardPowerBridgeModifier(ability)) return true;
  if (ability.conditions.length || ability.cost.length || ability.creates.length || ability.effects.length !== 5) return false;
  if (ability.activation.requiresSourceState !== 'active') return false;
  const firstTarget = record(ability.targets[0]);
  const secondTarget = record(ability.targets[1]);
  const firstMove = record(ability.effects[0]);
  const firstAward = record(ability.effects[1]);
  const payment = record(ability.effects[2]);
  const secondMove = record(ability.effects[3]);
  const secondAward = record(ability.effects[4]);
  const firstTargetId = value(firstTarget?.id);
  const secondTargetId = value(secondTarget?.id);
  const firstBinding = value(firstMove.bind);
  const secondBinding = value(secondMove.bind);
  return ability.targets.length === 2 &&
    isRemovedControllerCardTarget(firstTarget, 1, 1) &&
    isRemovedControllerCardTarget(secondTarget, 0, 1) &&
    hasPrivateVisibility(firstTarget) && hasPrivateVisibility(secondTarget) &&
    hasPairedGoldenImpactConstraints(firstTarget, secondTarget) &&
    nodeList(secondTarget?.conditions).length === 1 &&
    value(nodeList(secondTarget?.conditions)[0]?.type) === 'controller_mana_at_least' &&
    Number(nodeList(secondTarget?.conditions)[0]?.value) === 7 &&
    isBoundMoveToSkill(firstMove, firstTargetId, firstBinding) &&
    isVictoryPointAward(firstAward, firstBinding) &&
    value(payment.player ?? 'controller') === 'controller' &&
    Number(payment.amount) === 7 &&
    value(payment.selection) === secondTargetId &&
    !!value(payment.bind) &&
    isBoundMoveToSkill(secondMove, secondTargetId, secondBinding) &&
    firstBinding !== secondBinding &&
    isVictoryPointAward(secondAward, secondBinding);
}

export function hiddenLuckBasePowerBridgeModifier(input: unknown): Record<string, unknown> | undefined {
  const ability = record(input);
  const targets = nodeList(ability.targets);
  const onlyKeys = (input: Record<string, unknown>, allowed: string[]) => Object.keys(input).every(key => allowed.includes(key));
  const target = record(targets[0]);
  const targetScope = record(target.scope);
  const targetCount = record(target.count);
  const constraints = nodeList(target.constraints);
  const notActive = record(constraints[1]?.condition);
  const luckConstraint = record(constraints[2]);
  const luckIds = nodeList(luckConstraint.conditions);
  const luckAliases = luckIds.map(condition => value(condition.cardId)).sort();
  const effects = nodeList(ability.effects);
  const move = effects[0] ?? {};
  const destination = record(move.to);
  const branchEffect = effects[1] ?? {};
  const branches = nodeList(branchEffect.branches);
  const branch = branches[0] ?? {};
  const comparison = record(branch.if);
  const left = record(comparison.left);
  const then = nodeList(branch.then);
  const create = then[0] ?? {};
  const modifier = record(create.modifier);
  const modifierScope = record(modifier.scope);
  const activation = record(ability.activation);
  const limit = record(ability.limit);

  const matches = ability.kind === 'phase_action' &&
    record(ability.execution).mode === 'automatic' && !nodeList(ability.conditions).length && !nodeList(ability.cost).length && !nodeList(ability.creates).length &&
    !nodeList(ability.ruleModifiers).length && !Object.keys(record(ability.lifecycle)).length &&
    onlyKeys(activation, ['phase','opens','requiresSourceState']) && activation.phase === 'combat' &&
    activation.opens === 'controller_combat_action_window' && activation.requiresSourceState === 'active' &&
    onlyKeys(limit, ['type','uses','scope']) && limit.type === 'per_round' && limit.uses === 1 && limit.scope === 'this_card' &&
    targets.length === 1 && onlyKeys(target, ['id','type','scope','count','constraints']) && target.id === 'hidden_luck' &&
    target.type === 'card_instance' && onlyKeys(targetScope, ['zone','owner','controller']) && targetScope.zone === 'attack_area' &&
    targetScope.owner === 'controller' && targetScope.controller === 'self' && onlyKeys(targetCount, ['min','max']) &&
    targetCount.min === 1 && targetCount.max === 1 && constraints.length === 3 &&
    constraints[0]?.type === 'card_face_down' && onlyKeys(record(constraints[0]), ['type']) &&
    constraints[1]?.type === 'not' && onlyKeys(record(constraints[1]), ['type','condition']) &&
    onlyKeys(notActive, ['type']) && notActive.type === 'card_active' &&
    luckConstraint.type === 'or' && onlyKeys(luckConstraint, ['type','conditions']) && luckAliases.length === 2 &&
    luckIds.every(condition => condition.type === 'has_card_id' && onlyKeys(condition, ['type','cardId'])) &&
    luckAliases[0] === 'basic.luck' && luckAliases[1] === 'card.luck' &&
    effects.length === 2 && onlyKeys(move, ['type','target','to','activate','bind']) && move.type === 'move_card' &&
    move.target === 'hidden_luck' && onlyKeys(destination, ['zone','owner']) && destination.zone === 'attack_area' &&
    destination.owner === 'controller' && move.activate === true && move.bind === 'activated_luck' &&
    onlyKeys(branchEffect, ['type','branches']) && branchEffect.type === 'branch' && branches.length === 1 &&
    onlyKeys(branch, ['if','then']) && onlyKeys(comparison, ['type','left','right']) && comparison.type === 'gt' &&
    onlyKeys(left, ['var']) && left.var === 'result.activated_luck.activatedCount' && comparison.right === 0 && then.length === 1 &&
    onlyKeys(create, ['type','modifier']) && create.type === 'create_modifier' &&
    onlyKeys(modifier, ['type','operation','rule','amount','scope','duration','sourceMustRemainActive']) &&
    modifier.type === 'power_bonus' && modifier.operation === 'multiply' && modifier.rule === 'attack.basePower' && modifier.amount === 2 &&
    onlyKeys(modifierScope, ['subject']) && modifierScope.subject === 'source_card' && modifier.duration === 'this_round' &&
    modifier.sourceMustRemainActive === true;
  return matches ? modifier : undefined;
}

export function ownFistDiscardPowerBridgeModifier(input: unknown): Record<string, unknown> | undefined {
  const a = record(input);
  const effects = nodeList(a.effects);
  const target = nodeList(a.targets)[0];
  const branch = nodeList(record(effects[1]).branches)[0];
  const modifier = record(nodeList(record(branch).then)[0]?.modifier);
  // Compare the full graph, not an id that could accidentally bless unrelated routes.
  const canon = (x: unknown): unknown => Array.isArray(x) ? x.map(canon) : x && typeof x === 'object'
    ? Object.fromEntries(Object.entries(x).sort(([k],[l]) => k.localeCompare(l)).map(([k,v]) => [k,canon(v)])) : x;
  const same = (left: unknown, right: unknown): boolean => JSON.stringify(canon(left)) === JSON.stringify(canon(right));
  if (a.kind !== 'phase_action' || record(a.execution).mode !== 'automatic' ||
    !same(a.activation, {phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'}) ||
    [a.cost,a.conditions,a.creates,a.ruleModifiers].some(x => nodeList(x).length) ||
    nodeList(a.targets).length !== 1 || !same(target, {
      id:'other_fist',type:'card_instance',scope:{zone:'hand',owner:'controller',controller:'self'},count:{min:1,max:1},
      constraints:[{type:'has_card_id',cardId:'master.goredolf.deck.fist'},{type:'not_source_card'}]
    }) || effects.length !== 2 ||
    !same(effects[0], {type:'move_card',target:'other_fist',from:'hand',to:{zone:'discard',owner:'controller'},bind:'discarded_fist'}) ||
    !same(effects[1], {type:'branch',branches:[{if:{type:'gt',left:{var:'result.discarded_fist.movedCount'},right:0},
      then:[{type:'create_modifier',modifier:{type:'power_bonus',operation:'multiply',rule:'attack.basePower',amount:2,
        scope:{subject:'source_card'},duration:'this_round',sourceMustRemainActive:true}}]}]})) return;
  return modifier;
}
function hasEffectType(effects: unknown[], wanted: string): boolean {
  return effects.some((effect) => {
    const current = record(effect);
    if (value(current.type) === wanted) return true;
    return Object.values(current).some((child) => Array.isArray(child)
      ? hasEffectType(child, wanted)
      : child && typeof child === 'object' ? hasEffectType([child], wanted) : false);
  });
}

function hasResultBindingProductionBridgeSyntax(valueToInspect: unknown): boolean {
  if (Array.isArray(valueToInspect)) return valueToInspect.some(hasResultBindingProductionBridgeSyntax);
  if (!valueToInspect || typeof valueToInspect !== 'object') return false;
  const current = valueToInspect as Record<string, unknown>;
  if (typeof current.bind === 'string' || current.expr === 'binding_field' || current.expr === 'binding_status') return true;
  if (current.type === 'move_card' && (current.from !== undefined || current.bind !== undefined)) return true;
  if (current.type === 'pay_mana' && typeof current.selection === 'string') return true;
  return Object.values(current).some(hasResultBindingProductionBridgeSyntax);
}

function hasResultBindingProductionBridgeTargetShape(targets: unknown[]): boolean {
  return targets.some((target) => {
    const current = record(target);
    const scope = record(current.scope);
    return value(current.type) === 'card_instance' && value(scope.zone) === 'removed_from_game' && value(scope.owner) === 'controller';
  });
}

function isRemovedControllerCardTarget(target: Record<string, unknown> | undefined, min: number, max: number): boolean {
  const scope = record(target?.scope);
  const count = record(target?.count);
  return value(target?.type) === 'card_instance' && value(scope.zone) === 'removed_from_game' && value(scope.owner) === 'controller' &&
    Number(count.min) === min && Number(count.max) === max;
}

function hasPrivateVisibility(target: Record<string, unknown> | undefined): boolean {
  return value(target?.visibility) === 'private_to_controller';
}

function hasPairedGoldenImpactConstraints(first: Record<string, unknown> | undefined, second: Record<string, unknown> | undefined): boolean {
  const read = (target: Record<string, unknown> | undefined): string[] | undefined => {
    const constraints = nodeList(target?.constraints);
    if (constraints.length !== 1 || value(constraints[0]?.type) !== 'or') return undefined;
    const conditions = nodeList(constraints[0]?.conditions);
    const ids = conditions.filter((condition) => value(condition.type) === 'has_card_id').map((condition) => value(condition.cardId));
    return ids.length === 2 && ids.every(Boolean) && new Set(ids).size === 2 ? ids.sort() : undefined;
  };
  const firstIds = read(first);
  const secondIds = read(second);
  return !!firstIds && !!secondIds && firstIds.join('|') === secondIds.join('|');
}

function isBoundMoveToSkill(effect: Record<string, unknown>, targetId: string, binding: string): boolean {
  return value(effect.type) === 'move_card' && value(effect.target) === targetId && value(record(effect.from).zone || effect.from) === 'removed_from_game' &&
    value(record(effect.to).zone || effect.to) === 'skill' && !!binding;
}

function isVictoryPointAward(effect: Record<string, unknown>, binding: string): boolean {
  const branches = nodeList(effect.branches);
  if (value(effect.type) !== 'branch' || branches.length !== 1) return false;
  const branch = branches[0]!;
  const then = nodeList(branch.then);
  const award = then[0];
  if (then.length !== 1 || value(record(branch.if).expr) !== 'controller_at_battlefield' || value(award?.type) !== 'adjust_victory_points') return false;
  const amount = record(award?.amount);
  const args = Array.isArray(amount.args) ? amount.args : [];
  const bindingExpression = args.find((argument) => value(record(argument).expr) === 'binding_field');
  const literal = args.find((argument) => typeof argument === 'number' ? argument === 2 : value(record(argument).expr) === 'const' && Number(record(argument).value) === 2);
  return value(award?.player) === 'controller' && value(amount.expr) === 'multiply' && args.length === 2 && literal !== undefined &&
    value(record(bindingExpression).binding) === binding && value(record(bindingExpression).field) === 'movedCount' &&
    value(record(bindingExpression).valueType) === 'number';
}

function record(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {};
}

function nodeList(input: unknown): Record<string, unknown>[] {
  return Array.isArray(input) ? input.map(record) : [];
}

function value(input: unknown): string {
  return typeof input === 'string' ? input : '';
}

export function normalizeResolutionDataFlowNodes(effects: unknown[], rootPath = 'effects', targetZones: Record<string, string> = {}): ResolutionEffectNode[] {
  const issues: DataFlowIssue[] = [];
  const nodes = effects.map((effect, index) => coerceResolutionEffectNode(effect, `${rootPath}[${index}]`, issues, targetZones));
  if (issues.length > 0) throw new DataFlowValidationError(issues);
  validateResolutionDataFlow(nodes);
  return nodes;
}

export function resolutionTargetZones(targets: AuthoringAbility['targets']): Record<string, string> {
  return Object.fromEntries(targets.flatMap(target => {
    const id = value(target.id);
    const zone = value(record(target.scope).zone);
    return id && zone ? [[id, zone]] : [];
  }));
}

export function validateResolutionDataFlowNodes(effects: unknown[], rootPath = 'effects', targetZones: Record<string, string> = {}): void {
  normalizeResolutionDataFlowNodes(effects, rootPath, targetZones);
}

export function validateResolutionDataFlow(effects: ResolutionEffectNode[]): void {
  const issues: DataFlowIssue[] = [];
  walkEffects(effects, new Map(), new Map(), issues, 'effects');
  if (issues.length > 0) throw new DataFlowValidationError(issues);
}

export function executeResolution(input: ExecuteResolutionInput): ExecuteResolutionOutput {
  validateResolutionDataFlow(input.effects);
  const workingState = cloneDoExecutionState(input.state) ?? structuredClone(input.state);
  const transaction: AbilityResolutionTransaction = {
    baseState: input.state,
    workingState,
    context: {
      resolutionId: input.resolutionId ?? 'resolution.synthetic',
      causationId: input.causationId ?? 'causation.synthetic',
      controllerId: input.controllerId,
      sourceCardId: input.sourceCardId,
      abilityId: input.abilityId,
      variables: {},
      selections: structuredClone(input.selections ?? {}),
      bindings: new MapResolutionBindingStore(),
      hooks: input.hooks ?? {},
    },
    emittedEvents: [],
    results: [],
  };

  executeNodes(transaction, input.effects);
  return {
    nextState: transaction.workingState,
    context: transaction.context,
    emittedEvents: transaction.emittedEvents,
    results: transaction.results,
  };
}

function walkEffects(
  effects: ResolutionEffectNode[],
  available: Map<string, BindingDefinition>,
  unsafeBranchBindings: Map<string, BindingDefinition>,
  issues: DataFlowIssue[],
  path: string,
): Map<string, BindingDefinition> {
  const current = new Map(available);
  const unsafe = new Map(unsafeBranchBindings);
  for (let index = 0; index < effects.length; index += 1) {
    const effect = effects[index]!;
    const effectPath = `${path}[${index}]`;
    if (effect.type === 'branch') {
      const branchResults = effect.branches.map((branch, branchIndex) => {
        validateConditionExpression(branch.if ?? true, current, unsafe, issues, `${effectPath}.branches[${branchIndex}].if`);
        return walkEffects(branch.then, current, unsafe, issues, `${effectPath}.branches[${branchIndex}].then`);
      });
      const guaranteed = guaranteedBranchBindings(current, branchResults);
      for (const [bindingId, definition] of branchOnlyBindings(current, branchResults)) {
        if (!guaranteed.has(bindingId)) unsafe.set(bindingId, definition);
      }
      for (const [bindingId, definition] of guaranteed) current.set(bindingId, definition);
      continue;
    }

    validateEffectReferences(effect, current, unsafe, issues, effectPath);
    if ('bind' in effect && effect.bind) {
      if (current.has(effect.bind)) {
        issues.push({
          code: 'duplicate_binding',
          path: `${effectPath}.bind`,
          message: `Binding '${effect.bind}' is already defined in this resolution path.`,
        });
      } else {
        const primitive = getResolutionPrimitive(effect.type);
        if (!primitive) {
          issues.push({
            code: 'unregistered_primitive',
            path: `${effectPath}.type`,
            message: `Resolution primitive '${effect.type}' is not registered.`,
          });
          continue;
        }
        current.set(effect.bind, {
          id: effect.bind,
          effectType: effect.type,
          fields: primitive.resultSchema,
        });
      }
    }
  }
  return current;
}

function guaranteedBranchBindings(
  beforeBranch: Map<string, BindingDefinition>,
  branchResults: Map<string, BindingDefinition>[],
): Map<string, BindingDefinition> {
  const guaranteed = new Map<string, BindingDefinition>();
  if (branchResults.length === 0) return guaranteed;
  const [first, ...rest] = branchResults;
  for (const [bindingId, definition] of first!) {
    if (beforeBranch.has(bindingId)) continue;
    if (rest.every((result) => sameBindingDefinition(definition, result.get(bindingId)))) {
      guaranteed.set(bindingId, definition);
    }
  }
  return guaranteed;
}

function sameBindingDefinition(left: BindingDefinition, right: BindingDefinition | undefined): boolean {
  if (!right || left.effectType !== right.effectType) return false;
  return Object.entries(left.fields).every(([field, type]) => right.fields[field] === type);
}

function branchOnlyBindings(
  beforeBranch: Map<string, BindingDefinition>,
  branchResults: Map<string, BindingDefinition>[],
): Map<string, BindingDefinition> {
  const bindings = new Map<string, BindingDefinition>();
  for (const result of branchResults) {
    for (const [bindingId, definition] of result) {
      if (!beforeBranch.has(bindingId)) bindings.set(bindingId, definition);
    }
  }
  return bindings;
}

function validateEffectReferences(
  effect: Exclude<ResolutionEffectNode, { type: 'branch' }>,
  available: Map<string, BindingDefinition>,
  unsafeBranchBindings: Map<string, BindingDefinition>,
  issues: DataFlowIssue[],
  path: string,
): void {
  switch (effect.type) {
    case 'remove_advantage_position':
      validateTargetExpression(effect.target, available, unsafeBranchBindings, issues, `${path}.target`);
      break;
    case 'create_card':
      if (!effect.cardId || effect.to !== 'skill') {
        issues.push({ code: 'invalid_resolution_node', path, message: 'Only create_card to controller skill is supported.' });
      }
      break;
    case 'move_card':
      if (!effect.target || !(
        (effect.from === 'removed_from_game' && effect.to === 'skill' && effect.activate !== true) ||
        (effect.from === 'attack_area' && effect.to === 'attack_area' && effect.activate === true) ||
        (effect.from === 'hand' && effect.to === 'discard' && effect.target === 'other_fist' && effect.bind === 'discarded_fist' && effect.activate !== true)
      )) {
        issues.push({
          code: 'invalid_resolution_node',
          path,
          message: 'Production result-binding move_card requires a supported source-card route or same-zone attack activation.',
        });
      }
      break;
    case 'draw_cards':
      validateValueExpression(effect.count, available, unsafeBranchBindings, issues, `${path}.count`);
      break;
    case 'move_all_remaining':
      if (effect.owner !== 'controller' || effect.from !== 'hand' || effect.to !== 'discard') {
        issues.push({
          code: 'invalid_resolution_node',
          path,
          message: 'Only controller hand to discard move_all_remaining is supported.',
        });
      }
      break;
    case 'move_source_card':
      if (effect.to !== 'skill' && effect.to !== 'removed_from_game') {
        issues.push({
          code: 'invalid_resolution_node',
          path,
          message: 'Only source-card movement to controller skill or removed_from_game is supported.',
        });
      }
      break;
    case 'move_player':
      if (effect.player !== 'controller' || !effect.to) {
        issues.push({
          code: 'invalid_resolution_node',
          path,
          message: 'Typed player movement requires controller player and a declared location target.',
        });
      }
      break;
    case 'reveal_servant_package':
      break;
    case 'play_selected_cards':
      break;
    case 'play_source_card':
      if (effect.face !== 'face_up') {
        issues.push({
          code: 'invalid_resolution_node',
          path,
          message: 'Only face-up source-card response play is supported.',
        });
      }
      break;
    case 'attach_card_to_player_attack':
      if (!effect.cardId || !effect.target) {
        issues.push({
          code: 'invalid_resolution_node',
          path,
          message: 'attach_card_to_player_attack requires cardId and target.',
        });
      }
      if (effect.returnAtRoundEnd !== true || effect.controllerCannotWinStatus !== 'maiya_cannot_win_battle_this_round') {
        issues.push({
          code: 'invalid_resolution_node',
          path,
          message: 'Only return-at-round-end Maiya cannot-win support attachments are supported.',
        });
      }
      break;
    case 'activate_card_by_id':
      if (!effect.definitionId) {
        issues.push({
          code: 'invalid_resolution_node',
          path,
          message: 'activate_card_by_id requires definitionId.',
        });
      }
      break;
    case 'close_source_card':
      break;
    case 'adjust_victory_points':
      validateValueExpression(effect.amount, available, unsafeBranchBindings, issues, `${path}.amount`);
      break;
    case 'set_mana':
      break;
    case 'create_modifier':
      validateValueExpression(effect.modifier.amount, available, unsafeBranchBindings, issues, `${path}.modifier.amount`);
      break;
    case 'adjust_mana':
    case 'pay_mana':
    case 'adjust_command_seals':
      validateValueExpression(effect.amount, available, unsafeBranchBindings, issues, `${path}.amount`);
      break;
    case 'noop':
    case 'fail_invariant':
      break;
  }
}

function validateValueExpression(
  expression: ValueExpression,
  available: Map<string, BindingDefinition>,
  unsafeBranchBindings: Map<string, BindingDefinition>,
  issues: DataFlowIssue[],
  path: string,
): void {
  if (typeof expression === 'number') return;
  if (expression.expr === 'multiply') {
    expression.args.forEach((argument, index) => validateValueExpression(argument, available, unsafeBranchBindings, issues, `${path}.args[${index}]`));
    return;
  }
  validateBindingField(expression.binding, expression.field, 'number', expression.valueType, available, unsafeBranchBindings, issues, path);
}

function validateTargetExpression(
  expression: TargetExpression,
  available: Map<string, BindingDefinition>,
  unsafeBranchBindings: Map<string, BindingDefinition>,
  issues: DataFlowIssue[],
  path: string,
): void {
  if (expression.expr === 'player_ids' || expression.expr === 'same_battlefield_opponents' || expression.expr === 'current_combat_opponents') return;
  validateBindingField(expression.binding, expression.field, 'player_ids', expression.valueType, available, unsafeBranchBindings, issues, path);
}

function validateConditionExpression(
  expression: ConditionExpression,
  available: Map<string, BindingDefinition>,
  unsafeBranchBindings: Map<string, BindingDefinition>,
  issues: DataFlowIssue[],
  path: string,
): void {
  if (typeof expression === 'boolean') return;
  if (expression.expr === 'controller_at_battlefield') return;
  if (expression.expr === 'binding_status') {
    validateBindingField(expression.binding, 'status', 'status', 'status', available, unsafeBranchBindings, issues, path);
    return;
  }
  if (expression.expr === 'gt') {
    validateValueExpression(expression.left, available, unsafeBranchBindings, issues, `${path}.left`);
    validateValueExpression(expression.right, available, unsafeBranchBindings, issues, `${path}.right`);
    return;
  }
  validateBindingField(expression.binding, expression.field, 'boolean', expression.valueType, available, unsafeBranchBindings, issues, path);
}

function validateBindingField(
  bindingId: string,
  field: string,
  expectedType: BindingFieldType,
  expressionType: BindingFieldType,
  available: Map<string, BindingDefinition>,
  unsafeBranchBindings: Map<string, BindingDefinition>,
  issues: DataFlowIssue[],
  path: string,
): void {
  const definition = available.get(bindingId);
  if (!definition) {
    if (unsafeBranchBindings.has(bindingId)) {
      issues.push({
        code: 'unsafe_branch_binding',
        path,
        message: `Binding '${bindingId}' is defined only on some branch paths.`,
      });
      return;
    }
    issues.push({
      code: 'unknown_binding',
      path,
      message: `Binding '${bindingId}' is not defined before this reference.`,
    });
    issues.push({
      code: 'future_binding',
      path,
      message: `Binding '${bindingId}' may be defined by a later effect or an unsafe branch.`,
    });
    return;
  }
  const actualType = definition.fields[field];
  if (!actualType) {
    issues.push({
      code: 'invalid_result_field',
      path,
      message: `Binding '${bindingId}' has no result field '${field}'.`,
    });
    return;
  }
  if (expressionType !== expectedType || actualType !== expectedType) {
    issues.push({
      code: 'wrong_expression_type',
      path,
      message: `Binding '${bindingId}.${field}' is '${actualType}' but '${expectedType}' is required.`,
    });
  }
}

function executeNodes(transaction: AbilityResolutionTransaction, effects: ResolutionEffectNode[]): void {
  for (const effect of effects) {
    if (effect.type === 'branch') {
      const branch = effect.branches.find((candidate) => evaluateCondition(transaction, candidate.if ?? true));
      if (branch) executeNodes(transaction, branch.then);
      continue;
    }
    const result = executePrimitive(transaction, effect);
    if ('bind' in effect && effect.bind) transaction.context.bindings.set(effect.bind, result);
    transaction.results.push(result);
  }
}

function executePrimitive(
  transaction: AbilityResolutionTransaction,
  effect: Exclude<ResolutionEffectNode, { type: 'branch' }>,
): KnownEffectResult {
  const primitive = getResolutionPrimitive(effect.type);
  if (!primitive) throw new ResolutionRuntimeError('unregistered_primitive', `Resolution primitive '${effect.type}' is not registered.`);
  return primitive.execute(transaction, effect);
}

function removeAdvantagePositionPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'remove_advantage_position') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return removeAdvantagePosition(transaction, effect);
}

function createCardPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'create_card') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return createCard(transaction, effect);
}

function moveCardPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'move_card') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  const selectedIds = transaction.context.selections[effect.target];
  if (!selectedIds) throw new ResolutionRuntimeError('missing_selection', `Missing target selection '${effect.target}'.`);
  if (effect.from === 'hand' && effect.to === 'discard') {
    const ctx = transaction.context;
    const state = transaction.workingState;
    const source = state.cards.find(card => card.instanceId === ctx.sourceCardId);
    const selected = state.cards.find(card => card.instanceId === selectedIds[0]);
    const active = state.abilityRuntime?.cardState[ctx.sourceCardId];
    if (effect.target !== 'other_fist' || effect.bind !== 'discarded_fist' || state.round.activePhase !== 'battle' ||
      source?.definitionId !== 'master.goredolf.deck.fist' || source.ownerPlayerId !== ctx.controllerId ||
      source.controllerPlayerId !== ctx.controllerId || source.zone !== 'attack_area' || !active?.active || active.faceDown ||
      selectedIds.length !== 1 || !selected || selected.instanceId === source.instanceId ||
      selected.definitionId !== source.definitionId || selected.ownerPlayerId !== ctx.controllerId ||
      selected.controllerPlayerId !== ctx.controllerId || selected.zone !== 'hand') {
      throw new ResolutionRuntimeError('invalid_selected_card', 'Double Fist requires an active source and another owned Fist in hand.');
    }
  }
  const movedCardIds: string[] = [];
  const activatedCardIds: string[] = [];
  let activatedCount = 0;
  for (const cardInstanceId of selectedIds) {
    const selected = transaction.workingState.cards.find((candidate) => candidate.instanceId === cardInstanceId);
    if (!selected || selected.ownerPlayerId !== transaction.context.controllerId || selected.controllerPlayerId !== transaction.context.controllerId) {
      throw new ResolutionRuntimeError('invalid_selected_card', `Selected card '${cardInstanceId}' is not controlled by the resolution owner.`);
    }
    if (selected.zone !== effect.from) {
      throw new ResolutionRuntimeError('invalid_source_zone', `Selected card '${cardInstanceId}' is not in '${effect.from}'.`);
    }
    const fromZone: string = selected.zone;
    const cardState = transaction.workingState.abilityRuntime?.cardState[cardInstanceId];
    if (effect.activate && (effect.to !== 'attack_area' || !cardState || !cardState.faceDown || cardState.active)) {
      throw new ResolutionRuntimeError('invalid_activation_target', `Selected card '${cardInstanceId}' cannot be activated from its current state.`);
    }
    if (effect.activate && faceDownAttackActivationForbidden(transaction.workingState, selected.controllerPlayerId, cardInstanceId)) {
      throw new ResolutionRuntimeError('play_forbidden', 'Current rules forbid activating this face-down attack.');
    }
    moveCardInstance(transaction, cardInstanceId, effect.to);
    if (fromZone !== effect.to) movedCardIds.push(cardInstanceId);
    if (effect.activate) {
      const currentState = transaction.workingState.abilityRuntime!.cardState[cardInstanceId]!;
      if (currentState.faceDown && !currentState.active) {
        currentState.active = true;
        currentState.faceDown = false;
        recordFirstActivationRound(transaction.workingState, cardInstanceId);
        activatedCount += 1;
        activatedCardIds.push(cardInstanceId);
      }
    }
  }
  const eventId = `${transaction.context.resolutionId}.${effect.id}.card_moved`;
  if (movedCardIds.length > 0) {
    transaction.emittedEvents.push({
      type: 'card_moved',
      playerId: transaction.context.controllerId,
      sourceCardId: transaction.context.sourceCardId,
      abilityId: transaction.context.abilityId,
      visibility: transaction.context.controllerId,
      resultId: eventId,
      revision: transaction.workingState.abilityRuntime?.revision ?? 0,
      movedCount: movedCardIds.length,
    });
  }
  return {
    effectId: effect.id,
    effectType: 'move_card',
    status: movedCardIds.length > 0 || activatedCount > 0 ? 'applied' : 'no_op',
    affectedEntities: [...new Set([...movedCardIds, ...activatedCardIds])].map((id) => ({ kind: 'card', id })),
    payload: { movedCardIds, movedCount: movedCardIds.length, activatedCount },
    emittedEventIds: movedCardIds.length > 0 ? [eventId] : [],
  };
}

function moveAllRemainingPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'move_all_remaining') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return moveAllRemaining(transaction, effect);
}

function moveSourceCardPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'move_source_card') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return moveSourceCard(transaction, effect);
}

function movePlayerPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'move_player') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return movePlayer(transaction, effect);
}

function revealServantPackagePrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'reveal_servant_package') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return revealServantPackage(transaction, effect);
}

function drawCardsPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'draw_cards') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return drawCards(transaction, effect);
}

function playSelectedCardsPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'play_selected_cards') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return playSelectedCards(transaction, effect);
}

function playSourceCardPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'play_source_card') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return playSourceCard(transaction, effect);
}

function attachCardToPlayerAttackPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'attach_card_to_player_attack') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return attachCardToPlayerAttack(transaction, effect);
}

function activateCardByIdPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'activate_card_by_id') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return activateCardById(transaction, effect);
}

function closeSourceCardPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'close_source_card') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return closeSourceCard(transaction, effect);
}

function adjustVictoryPointsPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'adjust_victory_points') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return adjustVictoryPoints(transaction, effect);
}

function createSourcePowerModifierPrimitive(transaction: AbilityResolutionTransaction, effect: ResolutionPrimitiveNode): KnownEffectResult {
  if (effect.type !== 'create_modifier') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  const state = transaction.workingState, ctx = transaction.context;
  const source = state.cards.find(c => c.instanceId === ctx.sourceCardId);
  const runtime = state.abilityRuntime;
  if (!runtime || !source || source.controllerPlayerId !== ctx.controllerId || !['attack_area','field'].includes(source.zone) ||
      !runtime.cardState[source.instanceId]?.active || runtime.cardState[source.instanceId]?.faceDown) throw new ResolutionRuntimeError('invalid_source','Source power modifier requires an active controlled source');
  const amount = evaluateIntegerAmount(transaction,effect.modifier.amount,'create_modifier');
  const isBaseMultiplier = effect.modifier.rule === 'attack.basePower' && effect.modifier.operation === 'multiply' &&
    amount === 2 && effect.modifier.sourceMustRemainActive === true;
  const isCurrentPowerAdd = (effect.modifier.rule === undefined || effect.modifier.rule === 'card.currentPower') && effect.modifier.operation === 'add' &&
    (effect.modifier.sourceMustRemainActive === undefined || effect.modifier.sourceMustRemainActive === true) && amount >= 0;
  if (!isBaseMultiplier && !isCurrentPowerAdd) throw new ResolutionRuntimeError('unsupported_modifier','Unsupported source-card power modifier shape');
  if (isBaseMultiplier || amount !== 0) runtime.ongoingEffects.push({
    id:`${ctx.resolutionId}.${effect.id}`,sourceCardId:source.instanceId,abilityId:ctx.abilityId,controllerId:ctx.controllerId,
    starts:'immediate',duration:'this_round',startRound:state.round.roundNumber,expiresAtRound:state.round.roundNumber+1,
    cleanup:'expire_after_duration',sourceMustRemainActive:true,publicZones:[],
      ruleModifiers:[{sourceCardId:source.instanceId,controllerId:ctx.controllerId,definition:{id:effect.id,operation:effect.modifier.operation,rule:effect.modifier.rule ?? 'card.currentPower',scope:{object:'source_card'},value:amount}}],
  });
  return {effectId:effect.id,effectType:'create_modifier',status:amount === 0 ? 'no_op':'applied',affectedEntities:amount===0?[]:[{kind:'card',id:source.instanceId}],payload:{amount},emittedEventIds:[]};
}

function adjustManaPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'adjust_mana') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return adjustMana(transaction, effect);
}

function setManaPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'set_mana') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return setMana(transaction, effect);
}

function payManaPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'pay_mana') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return payMana(transaction, effect);
}

function adjustCommandSealsPrimitive(
  transaction: AbilityResolutionTransaction,
  effect: ResolutionPrimitiveNode,
): KnownEffectResult {
  if (effect.type !== 'adjust_command_seals') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return adjustCommandSeals(transaction, effect);
}

function noopPrimitive(_transaction: AbilityResolutionTransaction, effect: ResolutionPrimitiveNode): KnownEffectResult {
  if (effect.type !== 'noop') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  return {
    effectId: effect.id,
    effectType: 'noop',
    status: 'no_op',
    affectedEntities: [],
    payload: { reason: effect.reason },
    emittedEventIds: [],
  };
}

function failInvariantPrimitive(_transaction: AbilityResolutionTransaction, effect: ResolutionPrimitiveNode): KnownEffectResult {
  if (effect.type !== 'fail_invariant') throw new ResolutionRuntimeError('primitive_type_mismatch', effect.type);
  throw new ResolutionRuntimeError('runtime_invariant_failed', effect.message);
}

function removeAdvantagePosition(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'remove_advantage_position' }>,
): KnownEffectResult {
  const state = terrainState(transaction.workingState);
  const targets = evaluateTargets(transaction, effect.target);
  const affectedPlayerIds: PlayerId[] = [];
  for (const playerId of targets) {
    if (removeTerrainAssignment(state, playerId)) affectedPlayerIds.push(playerId);
  }
  const eventId = `${transaction.context.resolutionId}.${effect.id}.terrain_removed`;
  if (affectedPlayerIds.length > 0) {
    transaction.emittedEvents.push({
      type: 'advantage_position_removed',
      playerId: transaction.context.controllerId,
      sourceCardId: transaction.context.sourceCardId,
      abilityId: transaction.context.abilityId,
    });
  }
  return {
    effectId: effect.id,
    effectType: 'remove_advantage_position',
    status: affectedPlayerIds.length > 0 ? 'applied' : 'no_op',
    affectedEntities: affectedPlayerIds.map((id) => ({ kind: 'player', id })),
    payload: {
      affectedPlayerIds,
      removedCount: affectedPlayerIds.length,
    },
    emittedEventIds: affectedPlayerIds.length > 0 ? [eventId] : [],
  };
}

function createCard(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'create_card' }>,
): KnownEffectResult {
  const runtime = transaction.workingState.abilityRuntime;
  if (!runtime || !runtime.pack.cards[effect.cardId]) {
    throw new ResolutionRuntimeError('missing_created_card_definition', `Missing created card definition '${effect.cardId}'.`);
  }
  const source = transaction.workingState.cards.find((candidate) => candidate.instanceId === transaction.context.sourceCardId);
  const sourceDefinition = source ? runtime?.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined : undefined;
  const sourceAbility = sourceDefinition?.abilities.find((candidate) => candidate.id === transaction.context.abilityId);
  // Authoring-only synthetic fixtures do not carry executable ownership
  // metadata. Production packs always carry contentIdentity/ownerId, so only
  // those packs enter the setup authority contract.
  const isExecutableSetupRoute = !!sourceDefinition && !!sourceAbility &&
    isSetupCreateToSkillSemantic(sourceAbility) &&
    (sourceDefinition.ownerId !== undefined || runtime.pack.contentIdentity !== undefined);
  let existing: GameState['cards'][number][];
  if (isExecutableSetupRoute) {
    const controller = transaction.workingState.players.find((candidate) => candidate.id === transaction.context.controllerId);
    const targetDefinition = runtime.pack.cards[effect.cardId] as ExecutableCardDefinition | undefined;
    if (!source || !controller || !sourceDefinition ||
      !isCanonicalSetupSourceCard(transaction, source, sourceDefinition, controller.masterCardId) ||
      !isSetupCreateToSkillTargetDefinition(sourceDefinition, targetDefinition)) {
      throw new ResolutionRuntimeError('invalid_setup_source', 'Setup create-to-skill source or target is not canonical.');
    }
    // Cardinality is global for the owner-specific definition. Do not filter
    // by mutable provenance fields before checking whether a duplicate exists.
    existing = transaction.workingState.cards.filter((candidate) => candidate.definitionId === effect.cardId);
  } else {
    existing = transaction.workingState.cards.filter((candidate) =>
      candidate.definitionId === effect.cardId &&
      (candidate.ownerPlayerId === transaction.context.controllerId ||
        candidate.controllerPlayerId === transaction.context.controllerId ||
        candidate.generatedBy === transaction.context.sourceCardId));
  }
  if (existing.length > 0) {
    if (existing.length !== 1 || !isCanonicalSetupSkillCard(
      existing[0]!,
      runtime,
      transaction.context.controllerId,
      transaction.context.sourceCardId,
      transaction.workingState.round.roundNumber,
    )) {
      throw new ResolutionRuntimeError('duplicate_created_card', `Card definition '${effect.cardId}' already exists without matching provenance.`);
    }
    return {
      effectId: effect.id,
      effectType: 'create_card',
      status: 'no_op',
      affectedEntities: [],
      payload: {
        playerId: transaction.context.controllerId,
        definitionId: effect.cardId,
        destinationZone: 'skill',
        createdInstanceIds: [],
        createdCount: 0,
      },
      emittedEventIds: [],
    };
  }

  const instanceId = `${transaction.context.resolutionId}.${effect.id}.created`;
  transaction.workingState.cards.push({
    instanceId,
    definitionId: effect.cardId,
    ownerPlayerId: transaction.context.controllerId,
    controllerPlayerId: transaction.context.controllerId,
    zone: 'skill',
    visibility: { scope: 'public' },
    generatedBy: transaction.context.sourceCardId,
  });
  runtime.cardState[instanceId] = {
    active: false,
    faceDown: false,
    playedRound: transaction.workingState.round.roundNumber,
  };
  const eventId = `${transaction.context.resolutionId}.${effect.id}.card_created`;
  transaction.emittedEvents.push({
    type: 'card_created',
    playerId: transaction.context.controllerId,
    sourceCardId: transaction.context.sourceCardId,
    abilityId: transaction.context.abilityId,
    cardInstanceId: instanceId,
    toZone: 'skill',
    movedCount: 1,
    resultId: eventId,
    revision: runtime.revision,
  });
  return {
    effectId: effect.id,
    effectType: 'create_card',
    status: 'applied',
    affectedEntities: [{ kind: 'player', id: transaction.context.controllerId }],
    payload: {
      playerId: transaction.context.controllerId,
      definitionId: effect.cardId,
      destinationZone: 'skill',
      createdInstanceIds: [instanceId],
      createdCount: 1,
    },
    emittedEventIds: [eventId],
  };
}

function isCanonicalSetupSkillCard(
  card: GameState['cards'][number],
  runtime: AbilityRuntime,
  controllerId: PlayerId,
  sourceCardId: string,
  currentRound: number,
): boolean {
  if (card.ownerPlayerId !== controllerId ||
    card.controllerPlayerId !== controllerId ||
    card.zone !== 'skill' ||
    card.generatedBy !== sourceCardId ||
    Object.keys(card.visibility).length !== 1 ||
    card.visibility.scope !== 'public') return false;

  return isCanonicalSetupCardState(runtime, card.instanceId, currentRound);
}

function isCanonicalSetupCardState(runtime: AbilityRuntime, cardInstanceId: string, currentRound: number): boolean {
  const cardState = runtime.cardState[cardInstanceId];
  return !!cardState &&
    typeof cardState.active === 'boolean' && cardState.active === false &&
    typeof cardState.faceDown === 'boolean' && cardState.faceDown === false &&
    Number.isInteger(cardState.playedRound) && cardState.playedRound >= 0 &&
    cardState.playedRound <= currentRound &&
    Object.keys(cardState).every((key) => ['active', 'faceDown', 'playedRound'].includes(key));
}

function isCanonicalSetupSourceCard(
  transaction: AbilityResolutionTransaction,
  source: GameState['cards'][number],
  sourceDefinition: ExecutableCardDefinition,
  controllerMasterId: string,
): boolean {
  const controllerId = transaction.context.controllerId;
  return source.ownerPlayerId === controllerId &&
    source.controllerPlayerId === controllerId &&
    source.zone === 'skill' &&
    source.generatedBy === undefined &&
    Object.keys(source.visibility).length === 2 &&
    source.visibility.scope === 'owner_only' &&
    source.visibility.ownerPlayerId === controllerId &&
    sourceDefinition.cardType === 'master_skill' &&
    sourceDefinition.mode === 'automatic' &&
    sourceDefinition.ownerId === controllerMasterId &&
    isCanonicalSetupCardState(
      transaction.workingState.abilityRuntime!,
      source.instanceId,
      transaction.workingState.round.roundNumber,
    );
}

function moveAllRemaining(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'move_all_remaining' }>,
): KnownEffectResult {
  if (effect.from !== 'hand' || effect.to !== 'discard') {
    throw new ResolutionRuntimeError('unsupported_zone_move', 'Only controller hand to discard move_all_remaining is supported.');
  }
  const movedCardIds: string[] = [];
  for (const candidate of transaction.workingState.cards) {
    if (candidate.ownerPlayerId !== transaction.context.controllerId || candidate.zone !== effect.from) continue;
    movedCardIds.push(candidate.instanceId);
    moveCardInstance(transaction, candidate.instanceId, effect.to);
  }
  const eventId = `${transaction.context.resolutionId}.${effect.id}.cards_moved`;
  if (movedCardIds.length > 0) {
    transaction.emittedEvents.push({
      type: 'cards_moved',
      playerId: transaction.context.controllerId,
      sourceCardId: transaction.context.sourceCardId,
      abilityId: transaction.context.abilityId,
      resultId: eventId,
      revision: transaction.workingState.abilityRuntime?.revision ?? 0,
    });
  }
  return {
    effectId: effect.id,
    effectType: 'move_all_remaining',
    status: movedCardIds.length === 0 ? 'no_op' : 'applied',
    affectedEntities: movedCardIds.length === 0 ? [] : [{ kind: 'player', id: transaction.context.controllerId }],
    payload: {
      ownerPlayerId: transaction.context.controllerId,
      from: effect.from,
      to: effect.to,
      movedCount: movedCardIds.length,
      movedCardIds,
    },
    emittedEventIds: movedCardIds.length === 0 ? [] : [eventId],
  };
}

function moveSourceCard(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'move_source_card' }>,
): KnownEffectResult {
  if (effect.to !== 'skill' && effect.to !== 'removed_from_game') {
    throw new ResolutionRuntimeError('unsupported_source_destination', 'Unsupported source-card destination.');
  }
  const source = transaction.workingState.cards.find((candidate) => candidate.instanceId === transaction.context.sourceCardId);
  if (!source) throw new ResolutionRuntimeError('missing_source_card', 'Source card is missing.');
  if (source.ownerPlayerId !== transaction.context.controllerId || source.controllerPlayerId !== transaction.context.controllerId) {
    throw new ResolutionRuntimeError('invalid_source_controller', 'Source card is not owned and controlled by the ability controller.');
  }
  if (effect.to === 'skill') {
    if (!['field', 'attack_area'].includes(source.zone)) {
      throw new ResolutionRuntimeError('invalid_source_zone', 'Source card must be active on the board.');
    }
    const sourceState = transaction.workingState.abilityRuntime?.cardState[source.instanceId];
    if (!sourceState?.active || sourceState.faceDown) {
      throw new ResolutionRuntimeError('inactive_source', 'Source card must be active and face up.');
    }
  } else if (source.zone === 'removed_from_game') {
    throw new ResolutionRuntimeError('invalid_source_zone', 'Source card is already removed from game.');
  }
  const fromZone = source.zone;
  moveCardInstance(transaction, source.instanceId, effect.to);
  source.controllerPlayerId = transaction.context.controllerId;
  if (effect.to === 'skill') source.visibility = { scope: 'owner_only', ownerPlayerId: source.ownerPlayerId };
  if (transaction.workingState.abilityRuntime?.cardState[source.instanceId]) {
    transaction.workingState.abilityRuntime.cardState[source.instanceId]!.active = false;
  }
  const eventId = `${transaction.context.resolutionId}.${effect.id}.source_card_moved`;
  transaction.emittedEvents.push({
    type: 'source_card_moved',
    playerId: transaction.context.controllerId,
    sourceCardId: source.instanceId,
    abilityId: transaction.context.abilityId,
    cardInstanceId: source.instanceId,
    fromZone,
    toZone: effect.to,
    movedCount: 1,
    resultId: eventId,
    revision: transaction.workingState.abilityRuntime?.revision ?? 0,
  });
  return {
    effectId: effect.id,
    effectType: 'move_source_card',
    status: 'applied',
    affectedEntities: [{ kind: 'player', id: transaction.context.controllerId }],
    payload: { cardInstanceId: source.instanceId, fromZone, toZone: effect.to, movedCount: 1 },
    emittedEventIds: [eventId],
  };
}

function movePlayer(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'move_player' }>,
): KnownEffectResult {
  const selected = transaction.context.selections[effect.to] ?? [];
  if (selected.length !== 1 || !selected[0]) {
    throw new ResolutionRuntimeError('invalid_target', 'Typed controller movement requires exactly one selected destination.');
  }
  const hook = transaction.context.hooks.movePlayer;
  if (!hook) throw new ResolutionRuntimeError('missing_runtime_hook', 'move_player requires a trusted movement hook.');
  const result = hook({
    state: transaction.workingState,
    playerId: transaction.context.controllerId,
    targetId: effect.to,
    toLocationId: selected[0],
  });
  return {
    effectId: effect.id,
    effectType: 'move_player',
    status: result.movedCount === 0 ? 'no_op' : 'applied',
    affectedEntities: result.movedCount === 0 ? [] : [{ kind: 'player', id: transaction.context.controllerId }],
    payload: {
      playerId: transaction.context.controllerId,
      fromLocationId: result.fromLocationId,
      toLocationId: result.toLocationId,
      movedCount: result.movedCount,
    },
    emittedEventIds: result.emittedEventIds,
  };
}

export const ARTHUR_REVEAL_FORBID = 'servant.trueNameReveal';
export const ARTHUR_WIND_KING = 'servant.arthur.skill.sc-arthur-2';
function exactKeys(value: object, keys: string[]): boolean {
  return Object.keys(value).length===keys.length && Object.keys(value).every(k=>keys.includes(k));
}
export function isArthurRevealForbid(ability: AuthoringAbility, definitionId: string): boolean {
  const m=ability.ruleModifiers[0], scope=m?.scope;
  return definitionId===ARTHUR_WIND_KING && ability.id==='sc-arthur-2.hidden-name' &&
    ability.kind==='passive' && ability.activation.trigger==='while_active' && exactKeys(ability.activation,['trigger']) &&
    ability.execution.mode==='automatic' && ability.lifecycle.duration==='while_card_active' &&
    ability.lifecycle.cleanup==='when_card_leaves_active_area' && exactKeys(ability.lifecycle,['duration','cleanup']) &&
    ![ability.conditions,ability.cost,ability.targets,ability.effects,ability.creates].some(v=>v.length) &&
    exactKeys(ability.limit,[]) && ability.ruleModifiers.length===1 && !!m && exactKeys(m,['rule','operation','scope']) &&
    m.rule===ARTHUR_REVEAL_FORBID && m.operation==='forbid' && !!scope && typeof scope==='object' &&
    exactKeys(scope,['subject']) && (scope as {subject?:unknown}).subject==='source_card_owner';
}
function arthurRevealForbiddingSource(state:GameState, playerId:string) {
  const r=state.abilityRuntime;
  if (!r || !state.players.some(p=>p.id===playerId && p.status==='active' && p.servantCardId==='servant.arthur')) return;
  const source=r.pack.cards[ARTHUR_WIND_KING];
  if (!source?.abilities.some(a=>isArthurRevealForbid(a,source.id))) return;
  return state.cards.find(c=>c.ownerPlayerId===playerId && c.definitionId===ARTHUR_WIND_KING &&
    (isOwnedNativeSkillSlot(state,c) || c.visibility.scope==='public' && r.cardState[c.instanceId]?.faceDown===false &&
      isActiveCardSource(state,c.instanceId)));
}
export function isArthurServantRevealForbidden(state:GameState, playerId:string):boolean {
  return Boolean(arthurRevealForbiddingSource(state,playerId));
}
export function commitArthurServantRevealBlock(state:GameState,playerId:string):boolean {
  const source=arthurRevealForbiddingSource(state,playerId);
  if (!source) return false;
  // Read-only UI/projection queries do not announce the hidden skill. Only a
  // real reveal attempt reaching this gate discloses its suppressing card.
  const r=state.abilityRuntime!;
  if (source.visibility.scope!=='public' && !r.cardExposureLedger?.some(e=>e.instanceId===source.instanceId&&e.scope==='public')) {
    source.visibility={scope:'public'};
    recordCardExposure(state,source.instanceId,'public',[],true);
    r.events.push({type:'source_card_revealed',playerId,sourceCardId:source.instanceId,abilityId:'sc-arthur-2.hidden-name'});
  }
  return true;
}
function revealServantPackage(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'reveal_servant_package' }>,
): KnownEffectResult {
  findPlayer(transaction.workingState, transaction.context.controllerId);
  const source = transaction.workingState.cards.find((candidate) => candidate.instanceId === transaction.context.sourceCardId);
  if (!source) throw new ResolutionRuntimeError('missing_source_card', 'Source card is missing.');
  if (source.ownerPlayerId !== transaction.context.controllerId || source.controllerPlayerId !== transaction.context.controllerId) {
    throw new ResolutionRuntimeError('invalid_source_controller', 'Reveal source card is not owned and controlled by the ability controller.');
  }
  const abilityRuntime = transaction.workingState.abilityRuntime;
  if (!abilityRuntime) throw new ResolutionRuntimeError('missing_ability_runtime', 'Ability runtime is missing.');
  if (abilityRuntime.revealedServants.includes(transaction.context.controllerId) ||
      blocksServantRevealByConcealment(transaction.workingState, transaction.context.controllerId) ||
      commitArthurServantRevealBlock(transaction.workingState, transaction.context.controllerId)) {
    return {
      effectId: effect.id,
      effectType: 'reveal_servant_package',
      status: 'no_op',
      affectedEntities: [],
      payload: { playerId: transaction.context.controllerId, revealedCount: 0 },
      emittedEventIds: [],
    };
  }
  completeServantRevealThroughConcealment(transaction.workingState,transaction.context.controllerId);
  abilityRuntime.revealedServants.push(transaction.context.controllerId);
  publishTrueNameSkillSlots(transaction.workingState,transaction.context.controllerId);
  const eventId = `${transaction.context.resolutionId}.${effect.id}.servant_package_revealed`;
  transaction.emittedEvents.push({
    type: 'servant_package_revealed',
    playerId: transaction.context.controllerId,
    sourceCardId: transaction.context.sourceCardId,
    abilityId: transaction.context.abilityId,
    resultId: eventId,
    revision: abilityRuntime.revision,
  });
  return {
    effectId: effect.id,
    effectType: 'reveal_servant_package',
    status: 'applied',
    affectedEntities: [{ kind: 'player', id: transaction.context.controllerId }],
    payload: { playerId: transaction.context.controllerId, revealedCount: 1 },
    emittedEventIds: [eventId],
  };
}

function drawCards(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'draw_cards' }>,
): KnownEffectResult {
  const count = evaluateIntegerAmount(transaction, effect.count, 'draw_cards');
  if (count < 0) throw new ResolutionRuntimeError('invalid_count', 'Draw count must be nonnegative.');
  const movedCardIds: string[] = [];
  const drawsAllowed = !timedResourceSuppressed(transaction.workingState,'normal_card_draw',transaction.context.controllerId) &&
    !hasActiveEmiyaUbw(transaction.workingState, transaction.context.controllerId, transaction.context.hooks.isCardTextSuppressed);
  const plan=drawsAllowed?planMasterDeckBonusDraw(transaction.workingState,transaction.context.controllerId,count):undefined;
  if(plan){
    if(effect.bind!==undefined)throw new ResolutionRuntimeError('invalid_count','WIP: bound draw bonus requires base-specific continuation');
    const chain=`${transaction.context.resolutionId}.${effect.id}.ordinary-draw-chain`;
    for(const [index,step] of plan.entries.entries()){
      const top=transaction.workingState.cards.find(c=>c.ownerPlayerId===transaction.context.controllerId&&c.zone==='deck');
      if(top?.instanceId!==step.id)throw new ResolutionRuntimeError('invalid_count','Ordinary draw plan changed');
      moveCardInstance(transaction,step.id,'hand');
      if(step.kind==='base')movedCardIds.push(step.id);
      transaction.emittedEvents.push({type:'visual_deck_draw_committed',playerId:transaction.context.controllerId,visibility:transaction.context.controllerId,cardInstanceId:step.id,sourceCardId:transaction.context.sourceCardId,abilityId:transaction.context.abilityId},
        bonusDrawFact(transaction.workingState,transaction.context.controllerId,transaction.context.sourceCardId,transaction.context.abilityId,plan,index,chain));
    }
  } else
  for (let index = 0; drawsAllowed && index < count; index += 1) {
    if (!transaction.workingState.cards.some((candidate) =>
      candidate.ownerPlayerId === transaction.context.controllerId && candidate.zone === 'deck')) {
      for (const discarded of transaction.workingState.cards.filter((candidate) =>
        candidate.ownerPlayerId === transaction.context.controllerId && candidate.zone === 'discard')) {
        moveCardInstance(transaction, discarded.instanceId, 'deck');
      }
      shuffleControllerDeck(transaction, transaction.context.controllerId);
    }
    const top = transaction.workingState.cards.find((candidate) =>
      candidate.ownerPlayerId === transaction.context.controllerId && candidate.zone === 'deck');
    if (!top) break;
    movedCardIds.push(top.instanceId);
    moveCardInstance(transaction, top.instanceId, 'hand');
    transaction.emittedEvents.push({ type: 'visual_deck_draw_committed', playerId: transaction.context.controllerId,
      visibility: transaction.context.controllerId, cardInstanceId: top.instanceId,
      sourceCardId: transaction.context.sourceCardId, abilityId: transaction.context.abilityId });
  }
  const eventId = `${transaction.context.resolutionId}.${effect.id}.cards_drawn`;
  if (movedCardIds.length > 0) {
    transaction.emittedEvents.push({
      type: 'cards_drawn',
      playerId: transaction.context.controllerId,
      sourceCardId: transaction.context.sourceCardId,
      abilityId: transaction.context.abilityId,
      resultId: eventId,
      revision: transaction.workingState.abilityRuntime?.revision ?? 0,
    });
  }
  return {
    effectId: effect.id,
    effectType: 'draw_cards',
    status: movedCardIds.length === 0 ? 'no_op' : 'applied',
    affectedEntities: movedCardIds.length === 0 ? [] : [{ kind: 'player', id: transaction.context.controllerId }],
    payload: {
      playerId: transaction.context.controllerId,
      requestedCount: count,
      actualCount: movedCardIds.length,
      movedCardIds,
    },
    emittedEventIds: movedCardIds.length === 0 ? [] : [eventId],
  };
}

function playSelectedCards(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'play_selected_cards' }>,
): KnownEffectResult {
  const cardInstanceIds = transaction.context.selections[effect.target] ?? [];
  const hook = transaction.context.hooks.playSelectedCards;
  if (!hook) throw new ResolutionRuntimeError('missing_runtime_hook', 'play_selected_cards requires a trusted play batch hook.');
  const faceDown = effect.face === 'face_down';
  const result = hook({ state: transaction.workingState, playerId: transaction.context.controllerId, cardInstanceIds, faceDown });
  return {
    effectId: effect.id,
    effectType: 'play_selected_cards',
    status: result.playedCount === 0 ? 'no_op' : 'applied',
    affectedEntities: result.playedCount === 0 ? [] : [{ kind: 'player', id: transaction.context.controllerId }],
    payload: {
      playerId: transaction.context.controllerId,
      requestedCount: cardInstanceIds.length,
      playedCount: result.playedCount,
      cardInstanceIds,
      faceDown,
    },
    emittedEventIds: [],
  };
}

function playSourceCard(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'play_source_card' }>,
): KnownEffectResult {
  const source = transaction.workingState.cards.find((candidate) => candidate.instanceId === transaction.context.sourceCardId);
  if (!source) throw new ResolutionRuntimeError('missing_source_card', 'Source card is not available.');
  if (source.controllerPlayerId !== transaction.context.controllerId || source.zone !== 'hand') {
    throw new ResolutionRuntimeError('source_not_playable', 'Source card must still be in the controller hand.');
  }
  const hook = transaction.context.hooks.playSourceCard;
  if (!hook) throw new ResolutionRuntimeError('missing_runtime_hook', 'play_source_card requires a trusted source-card play hook.');
  const faceDown = effect.face === 'face_down';
  const result = hook({
    state: transaction.workingState,
    playerId: transaction.context.controllerId,
    sourceCardId: transaction.context.sourceCardId,
    faceDown,
  });
  const eventId = `${transaction.context.resolutionId}.${effect.id}.source_card_played`;
  if (result.playedCount > 0) {
    transaction.emittedEvents.push({
      type: 'source_card_played',
      playerId: transaction.context.controllerId,
      sourceCardId: transaction.context.sourceCardId,
      abilityId: transaction.context.abilityId,
      resultId: eventId,
      revision: transaction.workingState.abilityRuntime?.revision ?? 0,
    });
  }
  return {
    effectId: effect.id,
    effectType: 'play_source_card',
    status: result.playedCount === 0 ? 'no_op' : 'applied',
    affectedEntities: result.playedCount === 0 ? [] : [{ kind: 'player', id: transaction.context.controllerId }],
    payload: {
      playerId: transaction.context.controllerId,
      cardInstanceId: transaction.context.sourceCardId,
      destinationZone: result.destinationZone,
      playedCount: result.playedCount,
      faceDown,
    },
    emittedEventIds: result.playedCount === 0 ? [] : [eventId],
  };
}

function attachCardToPlayerAttack(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'attach_card_to_player_attack' }>,
): KnownEffectResult {
  if (effect.returnAtRoundEnd !== true || effect.controllerCannotWinStatus !== 'maiya_cannot_win_battle_this_round') {
    throw new ResolutionRuntimeError('unsupported_add_to_attack_shape', 'Only return-at-round-end Maiya cannot-win support attachments are supported.');
  }
  const targetPlayerId = transaction.context.selections[effect.target]?.[0];
  if (!targetPlayerId || targetPlayerId === transaction.context.controllerId) {
    throw new ResolutionRuntimeError('invalid_target', 'Support attachment requires one non-controller target player.');
  }
  const target = transaction.workingState.players.find((player) => player.id === targetPlayerId && player.status === 'active');
  if (!target) throw new ResolutionRuntimeError('invalid_target', `Missing active target player '${targetPlayerId}'.`);
  const support = transaction.workingState.cards.find((candidate) =>
    candidate.ownerPlayerId === transaction.context.controllerId &&
    candidate.definitionId === effect.cardId &&
    candidate.zone === 'skill');
  if (!support) throw new ResolutionRuntimeError('missing_support_card', `Missing support card '${effect.cardId}'.`);
  joinAttackArea(transaction.workingState,support,{controllerId:targetPlayerId});
  support.visibility = { scope: 'public' };
  if (transaction.workingState.abilityRuntime) {
    transaction.workingState.abilityRuntime.cardState[support.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: transaction.workingState.round.roundNumber,
    };
    recordFirstActivationRound(transaction.workingState, support.instanceId);
  }
  const stateWithMode = transaction.workingState as GameState & {
    modeState?: { supportShotAttachments?: Array<Record<string, unknown>> };
    activeStatuses?: Array<Record<string, unknown>>;
  };
  stateWithMode.modeState ??= {};
  stateWithMode.modeState.supportShotAttachments = [
    ...(stateWithMode.modeState.supportShotAttachments ?? []),
    {
      sourceOwnerId: transaction.context.controllerId,
      targetPlayerId,
      cardInstanceId: support.instanceId,
      sourceCardId: transaction.context.sourceCardId,
      abilityId: transaction.context.abilityId,
      returnAtRoundEnd: true,
    },
  ];
  stateWithMode.activeStatuses = [
    ...(stateWithMode.activeStatuses ?? []),
    {
      id: effect.controllerCannotWinStatus,
      sourceControllerId: transaction.context.controllerId,
      duration: 'this_round',
    },
  ];
  const eventId = `${transaction.context.resolutionId}.${effect.id}.attack_added`;
  transaction.emittedEvents.push({
    type: 'attack_added',
    playerId: targetPlayerId,
    sourceCardId: transaction.context.sourceCardId,
    abilityId: transaction.context.abilityId,
    resultId: eventId,
    revision: transaction.workingState.abilityRuntime?.revision ?? 0,
  });
  return {
    effectId: effect.id,
    effectType: 'attach_card_to_player_attack',
    status: 'applied',
    affectedEntities: [{ kind: 'player', id: targetPlayerId }],
    payload: {
      sourceOwnerId: transaction.context.controllerId,
      targetPlayerId,
      cardInstanceId: support.instanceId,
      attachedCount: 1,
      returnAtRoundEnd: true,
      controllerCannotWinStatus: effect.controllerCannotWinStatus,
    },
    emittedEventIds: [eventId],
  };
}

function activateCardById(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'activate_card_by_id' }>,
): KnownEffectResult {
  const targets = transaction.workingState.cards.filter((candidate) =>
    candidate.ownerPlayerId === transaction.context.controllerId && candidate.definitionId === effect.definitionId);
  if (targets.length === 0) throw new ResolutionRuntimeError('missing_activation_target', `Missing owned activation target '${effect.definitionId}'.`);
  if (targets.length !== 1) throw new ResolutionRuntimeError('ambiguous_activation_target', `Activation target '${effect.definitionId}' is ambiguous.`);
  const target = targets[0]!;
  if (target.controllerPlayerId !== transaction.context.controllerId) {
    throw new ResolutionRuntimeError('invalid_activation_controller', `Activation target '${effect.definitionId}' is controlled by another player.`);
  }
  if (target.zone !== 'skill') throw new ResolutionRuntimeError('invalid_activation_zone', `Activation target '${effect.definitionId}' must be in skill.`);
  const runtime = transaction.workingState.abilityRuntime;
  if (runtime?.cardState[target.instanceId]?.active) {
    throw new ResolutionRuntimeError('already_active', `Activation target '${effect.definitionId}' is already active.`);
  }
  target.zone = 'field';
  target.controllerPlayerId = transaction.context.controllerId;
  target.visibility = { scope: 'public' };
  if (runtime) {
    runtime.cardState[target.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: transaction.workingState.round.roundNumber,
    };
    recordFirstActivationRound(transaction.workingState, target.instanceId);
    const targetDef = runtime.pack.cards[target.definitionId];
    for (const ability of targetDef?.abilities ?? []) {
      if (ability.kind !== 'passive' || ability.activation.trigger !== 'while_active') continue;
      for (const eff of ability.effects) {
        if (eff.type === 'soul_drag_power_bonus') {
          resolveExtendedEffect(transaction.workingState, transaction.context.controllerId, eff, {
            sourceCardId: target.instanceId,
            abilityId: ability.id,
          });
        }
      }
    }
  }
  const eventId = `${transaction.context.resolutionId}.${effect.id}.card_activated`;
  transaction.emittedEvents.push({
    type: 'card_activated',
    playerId: transaction.context.controllerId,
    sourceCardId: transaction.context.sourceCardId,
    abilityId: transaction.context.abilityId,
    resultId: eventId,
    revision: runtime?.revision ?? 0,
  });
  return {
    effectId: effect.id,
    effectType: 'activate_card_by_id',
    status: 'applied',
    affectedEntities: [{ kind: 'player', id: transaction.context.controllerId }],
    payload: {
      definitionId: effect.definitionId,
      cardInstanceId: target.instanceId,
      activatedCount: 1,
    },
    emittedEventIds: [eventId],
  };
}

function closeSourceCard(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'close_source_card' }>,
): KnownEffectResult {
  const source = transaction.workingState.cards.find((candidate) => candidate.instanceId === transaction.context.sourceCardId);
  if (!source) throw new ResolutionRuntimeError('missing_close_source', 'Close source card is missing.');
  if (source.controllerPlayerId !== transaction.context.controllerId) {
    throw new ResolutionRuntimeError('invalid_close_controller', 'Close source card is not controlled by the ability controller.');
  }
  if (!['field', 'attack_area'].includes(source.zone)) {
    throw new ResolutionRuntimeError('invalid_close_zone', 'Close source card must be active on the board.');
  }
  const runtime = transaction.workingState.abilityRuntime;
  if (runtime) {
    const state = runtime.cardState[source.instanceId];
    if (!runtime.pack.cards[source.definitionId]) {
      throw new ResolutionRuntimeError('missing_close_definition', 'Close source card has no compiled definition.');
    }
    if (!state?.active) throw new ResolutionRuntimeError('inactive_close_source', 'Close source card is not active.');
    if (state.faceDown) throw new ResolutionRuntimeError('face_down_close_source', 'Close source card must be face up.');
    if (isCardCloseForbidden(transaction.workingState, source.instanceId)) {
      throw new ResolutionRuntimeError('card_close_forbidden', 'Close source card is forbidden by a live rule modifier.');
    }
    if (runtime.logicalDayCounterArms) delete runtime.logicalDayCounterArms[source.instanceId];
    state.active = false;
    state.faceDown = false;
  }
  clearTransientCardTransformState(transaction.workingState, source.instanceId);
  const fromZone = source.zone;
  source.zone = 'skill';
  source.visibility = { scope: 'owner_only', ownerPlayerId: source.ownerPlayerId };
  const eventId = `${transaction.context.resolutionId}.${effect.id}.source_card_closed`;
  transaction.emittedEvents.push({
    type: 'source_card_closed',
    playerId: transaction.context.controllerId,
    sourceCardId: source.instanceId,
    abilityId: transaction.context.abilityId,
    resultId: eventId,
    revision: runtime?.revision ?? 0,
  });
  return {
    effectId: effect.id,
    effectType: 'close_source_card',
    status: 'applied',
    affectedEntities: [{ kind: 'player', id: transaction.context.controllerId }],
    payload: { cardInstanceId: source.instanceId, fromZone, toZone: 'skill', closedCount: 1 },
    emittedEventIds: [eventId],
  };
}

function adjustVictoryPoints(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'adjust_victory_points' }>,
): KnownEffectResult {
  transaction.context.hooks.observeVictoryPoints?.(transaction.workingState);
  const amount = evaluateIntegerAmount(transaction, effect.amount, 'adjust_victory_points');
  const player = findPlayer(transaction.workingState, transaction.context.controllerId);
  const before = player.vp;
  const effectiveAmount = amount > 0 && isLocationResourceGainForbidden(transaction.workingState, player.id, 'vp') ? 0 :
    (transaction.context.hooks.adjustVictoryPointAward?.(transaction.workingState, player.id, amount) ?? amount);
  const eventId = `${transaction.context.resolutionId}.${effect.id}.vp_adjusted`;
  const {after,delta:actualAmount}=commitObservedAbilityVictoryPoints(transaction.workingState,{
    playerId:player.id,after:Math.max(0,before+effectiveAmount),emitZero:true,
    gainPolicy:transaction.context.hooks.adjustVictoryPointAward?'battle_adjusted':'standard',
    sourceCardId:transaction.context.sourceCardId,abilityId:transaction.context.abilityId,
    sourceAbilityId:transaction.context.abilityId,controllerId:transaction.context.controllerId,resultId:eventId,
    revision:transaction.workingState.abilityRuntime?.revision??0,
  },transaction.emittedEvents);
  transaction.context.hooks.observeVictoryPoints?.(transaction.workingState);
  return {
    effectId: effect.id,
    effectType: 'adjust_victory_points',
    status: actualAmount === 0 ? 'no_op' : 'applied',
    affectedEntities: actualAmount === 0 ? [] : [{ kind: 'player', id: player.id }],
    payload: { playerId: player.id, before, after, amount: actualAmount },
    emittedEventIds: [eventId],
  };
}

function adjustMana(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'adjust_mana' }>,
): KnownEffectResult {
  const amount = evaluateIntegerAmount(transaction, effect.amount, 'adjust_mana');
  const selected = effect.targetRef ? transaction.context.selections[effect.targetRef] : undefined;
  if (effect.targetRef && (!selected || selected.length !== 1 || amount > 0)) throw new ResolutionRuntimeError('invalid_target','Targeted mana loss requires one selected player and nonpositive amount');
  const targetId = selected?.[0] ?? transaction.context.controllerId;
  const player = findPlayer(transaction.workingState, targetId);
  const controller = findPlayer(transaction.workingState,transaction.context.controllerId);
  if (effect.targetRef && (player.id === controller.id || player.status !== 'active' || controller.status !== 'active' ||
      player.locationId !== controller.locationId || !getEnabledLocations(transaction.workingState.map,transaction.workingState.locationConfig).some(l=>l.id===player.locationId&&l.tags.includes('battlefield')))) throw new ResolutionRuntimeError('invalid_target','Selected mana-loss opponent is no longer in the same battlefield');
  const permitted = !effect.targetRef || transaction.context.hooks.canAffectPlayer?.(transaction.workingState,player.id,controller.id) === true;
  const before = player.mana;
  const grant = permitted && amount > 0 ? grantMana(transaction.workingState, player.id, amount, { source: 'generic' }) : undefined;
  const after = grant?.after ?? (permitted && amount < 0 ? loseMana(transaction.workingState,player.id,-amount).after : before);
  const actualAmount = after - before;
  const eventId = `${transaction.context.resolutionId}.${effect.id}.mana_adjusted`;
  if (actualAmount !== 0) {
    transaction.emittedEvents.push(resourceEvent(transaction, eventId, 'mana_adjusted', player.id, 'mana', actualAmount, before, after));
  }
  return {
    effectId: effect.id,
    effectType: 'adjust_mana',
    status: actualAmount === 0 ? 'no_op' : 'applied',
    affectedEntities: actualAmount === 0 ? [] : [{ kind: 'player', id: player.id }],
    payload: {
      playerId: player.id,
      requestedAmount: amount,
      actualAmount,
      before,
      after,
      ...(grant ? { cappedRequestAmount: grant.cappedRequestAmount, overflowAmount: grant.overflowAmount } : {}),
    },
    emittedEventIds: actualAmount === 0 ? [] : [eventId],
  };
}

function setMana(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'set_mana' }>,
): KnownEffectResult {
  const targetAmount = effect.amount;
  if (!Number.isSafeInteger(targetAmount) || targetAmount < 0) {
    throw new ResolutionRuntimeError('invalid_amount', 'Mana set target must be a nonnegative safe integer.');
  }
  const player = findPlayer(transaction.workingState, transaction.context.controllerId);
  const runtime = transaction.workingState.abilityRuntime;
  const cap = runtime?.manaCaps[player.id] ?? 12;
  if (!Number.isSafeInteger(cap) || cap < 0 || targetAmount > cap) {
    throw new ResolutionRuntimeError('mana_cap_exceeded', 'Mana set target exceeds the controller mana cap.');
  }
  const {before,after}=setManaBalance(transaction.workingState,player.id,targetAmount);
  const actualDelta = after - before;
  const eventId = transaction.context.resolutionId + '.' + effect.id + '.mana_adjusted';
  if (actualDelta !== 0) {
    transaction.emittedEvents.push(resourceEvent(transaction, eventId, 'mana_adjusted', player.id, 'mana', actualDelta, before, after));
  }
  return {
    effectId: effect.id,
    effectType: 'set_mana',
    status: actualDelta === 0 ? 'no_op' : 'applied',
    affectedEntities: actualDelta === 0 ? [] : [{ kind: 'player', id: player.id }],
    payload: { playerId: player.id, targetAmount, actualDelta, before, after },
    emittedEventIds: actualDelta === 0 ? [] : [eventId],
  };
}

function payMana(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'pay_mana' }>,
): KnownEffectResult {
  const amount = evaluateIntegerAmount(transaction, effect.amount, 'pay_mana');
  if (amount < 0) throw new ResolutionRuntimeError('invalid_amount', 'Mana payment amount must be nonnegative.');
  const player = findPlayer(transaction.workingState, transaction.context.controllerId);
  const before = player.mana;
  if (hasSakuraCorruptedChalice(transaction.workingState,player.id) ||
      (effect.selection && Object.prototype.hasOwnProperty.call(transaction.context.selections, effect.selection) &&
       transaction.context.selections[effect.selection]!.length === 0)) {
    return {
      effectId: effect.id,
      effectType: 'pay_mana',
      status: 'no_op',
      affectedEntities: [],
      payload: { playerId: player.id, requestedAmount: amount, actualAmount: 0, before, after: before },
      emittedEventIds: [],
    };
  }
  const hook=transaction.context.hooks.payMana;
  if (!hook&&amount > before) throw new ResolutionRuntimeError('insufficient_mana', 'Cannot pay mana.');
  let own=amount;
  if(hook)own=hook(transaction.workingState,player.id,amount,effect.id);
  else spendMana(transaction.workingState, player.id, amount);
  const eventId = `${transaction.context.resolutionId}.${effect.id}.mana_paid`;
  transaction.emittedEvents.push(resourceEvent(transaction, eventId, 'mana_paid', player.id, 'mana', -own, before, player.mana));
  return {
    effectId: effect.id,
    effectType: 'pay_mana',
    status: amount === 0 ? 'no_op' : 'applied',
    affectedEntities: amount === 0 ? [] : [{ kind: 'player', id: player.id }],
    payload: { playerId: player.id, requestedAmount: amount, actualAmount: amount, before, after: player.mana },
    emittedEventIds: [eventId],
  };
}

function adjustCommandSeals(
  transaction: AbilityResolutionTransaction,
  effect: Extract<ResolutionEffectNode, { type: 'adjust_command_seals' }>,
): KnownEffectResult {
  const amount = evaluateIntegerAmount(transaction, effect.amount, 'adjust_command_seals');
  const player = findPlayer(transaction.workingState, transaction.context.controllerId) as PlayerState & { commandSpells?: number };
  const before = Number(player.commandSpells ?? 3);
  if (amount > 0 && hasFounder(transaction.workingState, player.id)) {
    if (!Number.isSafeInteger(amount * 4)) throw new ResolutionRuntimeError('invalid_amount','Converted mana amount is not a safe integer.');
    const manaResult = adjustMana(transaction, {type:'adjust_mana', player:'controller', id:effect.id, amount:amount * 4});
    // The requested seal grant was replaced: seal-count bindings and listeners must still see zero.
    return {
      effectId:effect.id, effectType:'adjust_command_seals', status:manaResult.status,
      affectedEntities:manaResult.affectedEntities,
      payload:{playerId:player.id,requestedAmount:amount,actualAmount:0,before,after:before,...(effect.directive?{directive:effect.directive}:{})},
      emittedEventIds:manaResult.emittedEventIds,
    };
  }
  const after = before + amount;
  if (!Number.isSafeInteger(before) || !Number.isSafeInteger(after) || after < 0) {
    throw new ResolutionRuntimeError('insufficient_command_seals', 'Command seal adjustment would go below zero.');
  }
  const source=transaction.workingState.cards.find(c=>c.instanceId===transaction.context.sourceCardId);
  const mutation=classifyAdjustedSeals(amount,player.id===transaction.context.controllerId,
    !!source && transaction.workingState.abilityRuntime?.pack.cards[source.definitionId]?.cardType==='command_spell',effect.directive);
  commitSealInventory(player,{kind:mutation??'grant',amount:Math.abs(amount)});
  const eventId = `${transaction.context.resolutionId}.${effect.id}.command_seals_adjusted`;
  const event=resourceEvent(transaction,eventId,'command_seals_adjusted',player.id,'command_seals',amount,before,after);
  const semantic=mutation && sealReceiptSemantic(mutation);
  if (semantic==='actual_ordinary_use') event.details={sealSemantic:semantic};
  transaction.emittedEvents.push(event);
  return {
    effectId: effect.id,
    effectType: 'adjust_command_seals',
    status: amount === 0 ? 'no_op' : 'applied',
    affectedEntities: amount === 0 ? [] : [{ kind: 'player', id: player.id }],
    payload: { playerId: player.id, requestedAmount: amount, actualAmount: amount, before, after, ...(effect.directive ? { directive: effect.directive } : {}) },
    emittedEventIds: [eventId],
  };
}

function resourceEvent(
  transaction: AbilityResolutionTransaction,
  resultId: string,
  type: SafeEvent['type'],
  playerId: PlayerId,
  resource: NonNullable<SafeEvent['resource']>,
  delta: number,
  before: number,
  after: number,
): SafeEvent {
  return {
    type,
    playerId,
    sourceCardId: transaction.context.sourceCardId,
    abilityId: transaction.context.abilityId,
    sourceAbilityId: transaction.context.abilityId,
    controllerId: transaction.context.controllerId,
    resource,
    delta,
    before,
    after,
    resultId,
    revision: transaction.workingState.abilityRuntime?.revision ?? 0,
  };
}

function evaluateValue(transaction: AbilityResolutionTransaction, expression: ValueExpression): number {
  if (typeof expression === 'number') return expression;
  if (expression.expr === 'multiply') return expression.args.reduce<number>((product, argument) => product * evaluateValue(transaction, argument), 1);
  const result = transaction.context.bindings.get(expression.binding);
  if (!result) throw new ResolutionRuntimeError('missing_binding', `Missing binding '${expression.binding}'`);
  if (result.effectType === 'remove_advantage_position' && expression.field === 'removedCount') return result.payload.removedCount;
  if (result.effectType === 'create_card' && expression.field === 'createdCount') return result.payload.createdCount;
  if (result.effectType === 'move_card' && expression.field === 'movedCount') return result.payload.movedCount;
  if (result.effectType === 'move_card' && expression.field === 'activatedCount') return result.payload.activatedCount;
  if (result.effectType === 'move_all_remaining' && expression.field === 'movedCount') return result.payload.movedCount;
  if (result.effectType === 'move_source_card' && expression.field === 'movedCount') return result.payload.movedCount;
  if (result.effectType === 'move_player' && expression.field === 'movedCount') return result.payload.movedCount;
  if (result.effectType === 'reveal_servant_package' && expression.field === 'revealedCount') return result.payload.revealedCount;
  if (result.effectType === 'draw_cards') {
    if (expression.field === 'requestedCount') return result.payload.requestedCount;
    if (expression.field === 'actualCount') return result.payload.actualCount;
  }
  if (result.effectType === 'play_selected_cards') {
    if (expression.field === 'requestedCount') return result.payload.requestedCount;
    if (expression.field === 'playedCount') return result.payload.playedCount;
  }
  if (result.effectType === 'play_source_card' && expression.field === 'playedCount') return result.payload.playedCount;
  if (result.effectType === 'attach_card_to_player_attack' && expression.field === 'attachedCount') return result.payload.attachedCount;
  if (result.effectType === 'activate_card_by_id' && expression.field === 'activatedCount') return result.payload.activatedCount;
  if (result.effectType === 'close_source_card' && expression.field === 'closedCount') return result.payload.closedCount;
  if (result.effectType === 'adjust_victory_points') {
    if (expression.field === 'amount') return result.payload.amount;
    if (expression.field === 'before') return result.payload.before;
    if (expression.field === 'after') return result.payload.after;
  }
  if (result.effectType === 'create_modifier' && expression.field === 'amount') return result.payload.amount;
  if (result.effectType === 'set_mana') {
    if (expression.field === 'targetAmount') return result.payload.targetAmount;
    if (expression.field === 'actualDelta') return result.payload.actualDelta;
    if (expression.field === 'before') return result.payload.before;
    if (expression.field === 'after') return result.payload.after;
  }
  if (['adjust_mana', 'pay_mana', 'adjust_command_seals'].includes(result.effectType)) {
    const payload = result.payload as AdjustManaResult | PayManaResult | AdjustCommandSealsResult;
    if (expression.field === 'requestedAmount') return payload.requestedAmount;
    if (expression.field === 'actualAmount') return payload.actualAmount;
    if (expression.field === 'before') return payload.before;
    if (expression.field === 'after') return payload.after;
  }
  throw new ResolutionRuntimeError('invalid_binding_field', `Invalid numeric binding field '${expression.binding}.${expression.field}'`);
}

function evaluateIntegerAmount(transaction: AbilityResolutionTransaction, expression: ValueExpression, primitive: string): number {
  const value = evaluateValue(transaction, expression);
  if (!Number.isSafeInteger(value)) throw new ResolutionRuntimeError('invalid_amount', `${primitive} amount must be a safe integer.`);
  return value;
}

function evaluateTargets(transaction: AbilityResolutionTransaction, expression: TargetExpression): PlayerId[] {
  if (expression.expr === 'player_ids') return expression.ids;
  if (expression.expr === 'current_combat_opponents') {
    const { controllerId, sourceCardId, abilityId, variables, selections } = transaction.context;
    const players = selectorPlayerIds(transaction.workingState, { controllerId, sourceCardId, abilityId, variables, selections },
      'battle_participants_at_current_battlefield') ?? [];
    return players.includes(controllerId) ? players.filter(playerId => playerId !== controllerId) : [];
  }
  if (expression.expr === 'same_battlefield_opponents') {
    const controller = findPlayer(transaction.workingState, transaction.context.controllerId);
    return transaction.workingState.players
      .filter((player) => player.id !== controller.id && player.status === 'active' && player.locationId === controller.locationId)
      .map((player) => player.id);
  }
  const result = transaction.context.bindings.get(expression.binding);
  if (!result) throw new ResolutionRuntimeError('missing_binding', `Missing binding '${expression.binding}'`);
  if (result.effectType === 'remove_advantage_position' && expression.field === 'affectedPlayerIds') return result.payload.affectedPlayerIds;
  throw new ResolutionRuntimeError('invalid_binding_field', `Invalid target binding field '${expression.binding}.${expression.field}'`);
}

function evaluateCondition(transaction: AbilityResolutionTransaction, expression: ConditionExpression): boolean {
  if (typeof expression === 'boolean') return expression;
  if (expression.expr === 'controller_at_battlefield') {
    const controller = findPlayer(transaction.workingState, transaction.context.controllerId);
    const location = controller.locationId
      ? getEnabledLocations(transaction.workingState.map, transaction.workingState.locationConfig).find((candidate) => candidate.id === controller.locationId)
      : undefined;
    return !!location?.tags.includes('battlefield');
  }
  if (expression.expr === 'gt') return evaluateValue(transaction, expression.left) > evaluateValue(transaction, expression.right);
  const result = transaction.context.bindings.get(expression.binding);
  if (!result) throw new ResolutionRuntimeError('missing_binding', `Missing binding '${expression.binding}'`);
  if (expression.expr === 'binding_status') return result.status === expression.status;
  throw new ResolutionRuntimeError('invalid_binding_field', `Invalid condition binding field '${expression.binding}.${expression.field}'`);
}

type TerrainModeState = {
  modeState?: {
    terrainAssignments?: Partial<Record<LocationId, PlayerId[]>>;
  };
};

function terrainState(state: GameState): GameState & TerrainModeState {
  const target = state as GameState & TerrainModeState;
  target.modeState ??= {};
  target.modeState.terrainAssignments ??= {};
  return target;
}

function removeTerrainAssignment(state: GameState & TerrainModeState, playerId: PlayerId): boolean {
  return releaseTerrain(state,playerId);
}

function findPlayer(state: GameState, playerId: PlayerId): PlayerState {
  const found = state.players.find((player) => player.id === playerId);
  if (!found) throw new ResolutionRuntimeError('missing_player', `Missing player '${playerId}'`);
  return found;
}

function moveCardInstance(transaction: AbilityResolutionTransaction, cardInstanceId: string, zone: string): void {
  if (!['hand', 'deck', 'discard', 'field', 'skill', 'attack_area', 'removed_from_game', 'looked_cards'].includes(zone)) {
    throw new ResolutionRuntimeError('unsupported_zone', `Unsupported destination zone '${zone}'.`);
  }
  const found = transaction.workingState.cards.find((candidate) => candidate.instanceId === cardInstanceId);
  if (!found) throw new ResolutionRuntimeError('missing_card', `Missing card '${cardInstanceId}'.`);
  const fromZone = found.zone;
  found.zone = zone;
  found.visibility = zone === 'field' || zone === 'attack_area' || zone === 'removed_from_game'
    ? { scope: 'public' }
    : { scope: 'owner_only', ownerPlayerId: found.ownerPlayerId };
  if (!['field', 'attack_area'].includes(zone) && transaction.workingState.abilityRuntime?.cardState[cardInstanceId]) {
    transaction.workingState.abilityRuntime.cardState[cardInstanceId]!.active = false;
    delete transaction.workingState.abilityRuntime.cardState[cardInstanceId]!.boardLocationId;
    clearTransientCardTransformState(transaction.workingState, cardInstanceId);
  }
  if (fromZone === 'removed_from_game' && zone === 'skill') {
    const rt = transaction.workingState.abilityRuntime;
    if (rt?.cardState[cardInstanceId]) delete rt.cardState[cardInstanceId]!.removeAtRoundEnd;
    const def = rt?.pack.cards[found.definitionId];
    const limiter = def?.abilities.find(
      (a) => a.execution.mode === 'automatic' && a.limit?.type === 'per_game' && a.limit?.scope === 'this_card',
    );
    if (rt && limiter) delete rt.abilityUsage[`play:${cardInstanceId}:${limiter.id}`];
  }
}

function shuffleControllerDeck(transaction: AbilityResolutionTransaction, ownerPlayerId: PlayerId): void {
  const indexes = transaction.workingState.cards
    .map((candidate, index) => candidate.ownerPlayerId === ownerPlayerId && candidate.zone === 'deck' ? index : -1)
    .filter((index) => index >= 0);
  const deck = indexes.map((index) => transaction.workingState.cards[index]!);
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const runtime = transaction.workingState.abilityRuntime;
    let randomState = runtime?.randomState ?? 1;
    randomState ^= randomState << 13;
    randomState ^= randomState >>> 17;
    randomState ^= randomState << 5;
    if (runtime) runtime.randomState = randomState >>> 0;
    const swapIndex = Math.floor(((randomState >>> 0) / 0x100000000) * (index + 1));
    [deck[index], deck[swapIndex]] = [deck[swapIndex]!, deck[index]!];
  }
  indexes.forEach((cardIndex, deckIndex) => {
    transaction.workingState.cards[cardIndex] = deck[deckIndex]!;
  });
}

function coerceResolutionEffectNode(value: unknown, path: string, issues: DataFlowIssue[], targetZones: Record<string, string> = {}): ResolutionEffectNode {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalidNode(path, 'Resolution effect must be an object.', issues);
    return { id: path, type: 'noop', reason: 'invalid node placeholder' };
  }
  const current = value as Record<string, unknown>;
  const id = typeof current.id === 'string' && current.id ? current.id : path;
  const type = typeof current.type === 'string' ? current.type : '';
  switch (type) {
    case 'remove_advantage_position':
      return {
        id,
        type,
        target: coerceTargetExpression(current.target, `${path}.target`, issues),
        ...coerceBind(current.bind),
      };
    case 'create_card': {
      const destination = objectExpression(current.to, `${path}.to`, issues);
      if (current.owner !== undefined || destination?.owner !== undefined || current.then !== undefined) {
        invalidNode(path, 'Setup create_card does not support owner override or nested then effects.', issues);
      }
      return {
        id,
        type,
        cardId: stringField(current, 'cardId', `${path}.cardId`, issues),
        to: zoneField(current.to, `${path}.to`, issues) === 'skill' ? 'skill' : reportSetupSkillDestination(path, issues),
        ...coerceBind(current.bind),
      };
    }
    case 'move_card':
      if (current.target !== 'this_card') {
        const target = typeof current.target === 'string' ? current.target : '';
        const from = current.from === undefined ? targetZones[target] : zoneField(current.from, `${path}.from`, issues);
        if (!from) invalidNode(`${path}.from`, 'A selected-card move requires an explicit or target-scoped source zone.', issues);
        if (current.activate !== undefined && current.activate !== true) invalidNode(`${path}.activate`, 'Only explicit activation is supported for selected-card moves.', issues);
        return {
          id,
          type,
          target: stringField(current, 'target', `${path}.target`, issues),
          from: from ?? '',
          to: zoneField(current.to, `${path}.to`, issues),
          ...(current.activate === true ? { activate: true as const } : {}),
          ...coerceBind(current.bind),
        };
      }
      return {
        id,
        type: 'move_source_card',
        to: zoneField(current.to, `${path}.to`, issues) === 'skill' ? 'skill' : reportSourceSkillDestination(path, issues),
        ...coerceBind(current.bind),
      };
    case 'move_source_card':
      return {
        id,
        type,
        to: sourceCardDestination(current.to, `${path}.to`, issues),
        ...coerceBind(current.bind),
      };
    case 'move_player':
      return {
        id,
        type,
        player: current.player === undefined || current.player === 'controller' ? 'controller' : reportControllerPlayer(path, issues),
        to: stringField(current, 'to', `${path}.to`, issues),
        ...coerceBind(current.bind),
      };
    case 'reveal_information':
      if (current.scope !== 'servant_package') {
        invalidNode(`${path}.scope`, 'Typed reveal requires scope=servant_package.', issues);
        return { id, type: 'noop', reason: 'invalid reveal scope' };
      }
      if (current.subject !== 'controller.servant') {
        invalidNode(`${path}.subject`, 'Typed reveal requires subject=controller.servant.', issues);
        return { id, type: 'noop', reason: 'invalid reveal subject' };
      }
      return { id, type: 'reveal_servant_package', ...coerceBind(current.bind) };
    case 'reveal_servant_package':
      return { id, type, ...coerceBind(current.bind) };
    case 'move_all_remaining':
      return {
        id,
        type,
        owner: current.owner === undefined || current.owner === 'controller' ? 'controller' : reportControllerOwner(path, issues),
        from: stringField(current, 'from', `${path}.from`, issues),
        to: zoneField(current.to, `${path}.to`, issues),
        ...coerceLegacyBind(current.bind ?? current.resultVar),
      };
    case 'draw_cards':
      return {
        id,
        type,
        player: current.player === undefined || current.player === 'controller' ? 'controller' : reportControllerPlayer(path, issues),
        count: coerceValueExpression(current.count, `${path}.count`, issues),
        ...coerceBind(current.bind),
      };
    case 'play_selected_cards':
      return {
        id,
        type,
        target: stringField(current, 'target', `${path}.target`, issues),
        face: current.face === 'face_down' || current.face === 'face_up' ? current.face : reportFace(path, issues),
        ...coerceBind(current.bind),
      };
    case 'play_source_card':
      return {
        id,
        type,
        face: current.face === 'face_down' || current.face === 'face_up' ? current.face : reportFace(path, issues),
        ...coerceBind(current.bind),
      };
    case 'attach_card_to_player_attack':
      return {
        id,
        type,
        cardId: stringField(current, 'cardId', `${path}.cardId`, issues),
        target: stringField(current, 'target', `${path}.target`, issues),
        returnAtRoundEnd: current.returnAtRoundEnd === true,
        controllerCannotWinStatus: stringField(current, 'controllerCannotWinStatus', `${path}.controllerCannotWinStatus`, issues),
        ...coerceBind(current.bind),
      };
    case 'activate_card_by_id':
      return {
        id,
        type,
        definitionId: stringField(current, 'definitionId', `${path}.definitionId`, issues),
        ...coerceBind(current.bind),
      };
    case 'close_source_card':
      return { id, type, ...coerceBind(current.bind) };
    case 'adjust_victory_points':
      return {
        id,
        type,
        player: current.player === undefined || current.player === 'controller' ? 'controller' : reportControllerPlayer(path, issues),
        amount: coerceValueExpression(current.amount, `${path}.amount`, issues),
        ...coerceBind(current.bind),
      };
    case 'set_mana':
      return {
        id,
        type,
        player: current.player === undefined || current.player === 'controller' ? 'controller' : reportControllerPlayer(path, issues),
        amount: coerceFixedIntegerLiteral(current.amount, `${path}.amount`, issues),
        ...coerceBind(current.bind),
      };
    case 'create_modifier': {
      const modifier = current.modifier as Record<string,unknown> | undefined;
      const keys = ['type','operation','rule','duration','scope','amount','sourceMustRemainActive'];
      const validShape = modifier?.type === 'power_bonus' && modifier.duration === 'this_round' &&
        JSON.stringify(modifier.scope) === JSON.stringify({subject:'source_card'}) &&
        !Object.keys(modifier).some(k=>!keys.includes(k));
      const currentPowerAdd = modifier?.operation === 'add' && (modifier.rule === undefined || modifier.rule === 'card.currentPower') &&
        (modifier.sourceMustRemainActive === undefined || modifier.sourceMustRemainActive === true);
      const basePowerMultiply = modifier?.operation === 'multiply' && modifier.rule === 'attack.basePower' && modifier.amount === 2 &&
        modifier.sourceMustRemainActive === true;
      if (!validShape || (!currentPowerAdd && !basePowerMultiply)) invalidNode(path,'Unsupported typed source-card power modifier shape',issues);
      return {id,type,modifier:{type:'power_bonus',operation:modifier?.operation === 'multiply' ? 'multiply' : 'add',
        rule:modifier?.rule === 'attack.basePower' ? 'attack.basePower' : 'card.currentPower', duration:'this_round', scope:{subject:'source_card'},
        amount:coerceValueExpression(modifier?.amount,`${path}.modifier.amount`,issues),
        ...(modifier?.sourceMustRemainActive === true ? {sourceMustRemainActive:true} : {})},...coerceBind(current.bind)};
    }
    case 'adjust_mana':
    case 'pay_mana':
      return {
        id,
        type,
        player: current.player === undefined || current.player === 'controller' ? 'controller' : reportControllerPlayer(path, issues),
        amount: coerceValueExpression(current.amount, `${path}.amount`, issues),
        ...(type === 'pay_mana' && typeof current.selection === 'string' ? { selection: current.selection } : {}),
        ...(type === 'adjust_mana' && typeof current.targetRef === 'string' ? {targetRef:current.targetRef} : {}),
        ...coerceBind(current.bind),
      };
    case 'adjust_command_seals':
      return {
        id,
        type,
        player: current.player === undefined || current.player === 'controller' ? 'controller' : reportControllerPlayer(path, issues),
        amount: coerceValueExpression(current.amount, `${path}.amount`, issues),
        ...(typeof current.directive === 'string' ? { directive: current.directive } : {}),
        ...coerceBind(current.bind),
      };
    case 'noop':
      return {
        id,
        type,
        reason: typeof current.reason === 'string' ? current.reason : '',
        ...coerceBind(current.bind),
      };
    case 'fail_invariant':
      return {
        id,
        type,
        message: typeof current.message === 'string' ? current.message : '',
      };
    case 'branch':
      return {
        id,
        type,
        branches: Array.isArray(current.branches)
          ? current.branches.map((branch, index) => coerceResolutionBranch(branch, `${path}.branches[${index}]`, issues, targetZones))
          : reportBranches(path, issues),
      };
    default:
      invalidNode(`${path}.type`, `Resolution primitive '${type}' is not registered.`, issues, 'unregistered_primitive');
      return { id, type: 'noop', reason: 'invalid node placeholder' };
  }
}

function coerceResolutionBranch(value: unknown, path: string, issues: DataFlowIssue[], targetZones: Record<string, string> = {}): ResolutionBranch {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalidNode(path, 'Resolution branch must be an object.', issues);
    return { then: [] };
  }
  const current = value as Record<string, unknown>;
  return {
    if: current.if === undefined ? true : coerceConditionExpression(current.if, `${path}.if`, issues),
      then: Array.isArray(current.then)
      ? current.then.map((effect, index) => coerceResolutionEffectNode(effect, `${path}.then[${index}]`, issues, targetZones))
      : reportThen(path, issues),
  };
}

function coerceValueExpression(value: unknown, path: string, issues: DataFlowIssue[]): ValueExpression {
  if (typeof value === 'number') {
    if (Number.isSafeInteger(value)) return value;
    invalidNode(path, 'Expected a safe integer amount.', issues);
    return 0;
  }
  const expression = objectExpression(value, path, issues);
  if (expression?.expr === 'const' && Number.isSafeInteger(expression.value)) return Number(expression.value);
  if (expression?.expr === 'multiply') {
    if (!Array.isArray(expression.args) || expression.args.length < 2) {
      invalidNode(`${path}.args`, 'Multiply expression requires at least two arguments.', issues);
      return 0;
    }
    return { expr: 'multiply', args: expression.args.map((argument, index) => coerceValueExpression(argument, `${path}.args[${index}]`, issues)) };
  }
  if (expression?.expr === 'binding_field') {
    return {
      expr: 'binding_field',
      binding: stringField(expression, 'binding', `${path}.binding`, issues),
      field: stringField(expression, 'field', `${path}.field`, issues),
      valueType: expression.valueType === 'number' ? 'number' : reportValueType(path, 'number', issues),
    };
  }
  if (typeof expression?.var === 'string' && expression.var) {
    const resultBinding = /^result\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(expression.var);
    if (resultBinding) {
      return {
        expr: 'binding_field',
        binding: resultBinding[1]!,
        field: resultBinding[2]!,
        valueType: 'number',
      };
    }
    return {
      expr: 'binding_field',
      binding: expression.var,
      field: 'movedCount',
      valueType: 'number',
    };
  }
  invalidNode(path, 'Expected a numeric literal or number binding-field expression.', issues);
  return 0;
}

function coerceTargetExpression(value: unknown, path: string, issues: DataFlowIssue[]): TargetExpression {
  const expression = objectExpression(value, path, issues);
  if (expression?.expr === 'player_ids') {
    return {
      expr: 'player_ids',
      ids: Array.isArray(expression.ids) ? expression.ids.filter((id): id is PlayerId => typeof id === 'string') : [],
    };
  }
  if (expression?.expr === 'same_battlefield_opponents') return { expr: 'same_battlefield_opponents' };
  if (expression?.expr === 'current_combat_opponents') return { expr: 'current_combat_opponents' };
  if (expression?.expr === 'binding_field') {
    return {
      expr: 'binding_field',
      binding: stringField(expression, 'binding', `${path}.binding`, issues),
      field: stringField(expression, 'field', `${path}.field`, issues),
      valueType: expression.valueType === 'player_ids' ? 'player_ids' : reportValueType(path, 'player_ids', issues),
    };
  }
  invalidNode(path, 'Expected a target expression.', issues);
  return { expr: 'player_ids', ids: [] };
}

function coerceConditionExpression(value: unknown, path: string, issues: DataFlowIssue[]): ConditionExpression {
  if (typeof value === 'boolean') return value;
  const expression = objectExpression(value, path, issues);
  if (expression?.type === 'gt') {
    if (Object.keys(expression).some(key => !['type','left','right'].includes(key))) invalidNode(path, 'Numeric comparison accepts only type, left, and right fields.', issues);
    return {
      expr: 'gt',
      left: coerceValueExpression(expression.left, `${path}.left`, issues),
      right: coerceValueExpression(expression.right, `${path}.right`, issues),
    };
  }
  if (expression?.expr === 'controller_at_battlefield') return { expr: 'controller_at_battlefield' };
  if (expression?.expr === 'binding_status') {
    return {
      expr: 'binding_status',
      binding: stringField(expression, 'binding', `${path}.binding`, issues),
      status: expression.status === 'applied' || expression.status === 'no_op' ? expression.status : reportStatus(path, issues),
    };
  }
  if (expression?.expr === 'binding_field') {
    return {
      expr: 'binding_field',
      binding: stringField(expression, 'binding', `${path}.binding`, issues),
      field: stringField(expression, 'field', `${path}.field`, issues),
      valueType: expression.valueType === 'boolean' ? 'boolean' : reportValueType(path, 'boolean', issues),
    };
  }
  invalidNode(path, 'Expected a boolean or condition expression.', issues);
  return false;
}

function objectExpression(value: unknown, path: string, issues: DataFlowIssue[]): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalidNode(path, 'Expected expression object.', issues);
    return undefined;
  }
  return value as Record<string, unknown>;
}

function coerceBind(value: unknown): { bind?: string } {
  return typeof value === 'string' && value ? { bind: value } : {};
}

function coerceLegacyBind(value: unknown): { bind?: string } {
  return coerceBind(value);
}

function zoneField(value: unknown, path: string, issues: DataFlowIssue[]): string {
  if (typeof value === 'string' && value) return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const zone = (value as Record<string, unknown>).zone;
    if (typeof zone === 'string' && zone) return zone;
  }
  invalidNode(`${path}.zone`, 'Expected destination zone.', issues);
  return '';
}

function coerceFixedIntegerLiteral(value: unknown, path: string, issues: DataFlowIssue[]): number {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  invalidNode(path, 'Expected a safe integer literal.', issues);
  return 0;
}

function stringField(value: Record<string, unknown>, field: string, path: string, issues: DataFlowIssue[]): string {
  if (typeof value[field] === 'string' && value[field]) return value[field];
  invalidNode(path, `Expected string field '${field}'.`, issues);
  return '';
}

function reportControllerPlayer(path: string, issues: DataFlowIssue[]): 'controller' {
  invalidNode(`${path}.player`, 'Only controller result adjustment is supported.', issues);
  return 'controller';
}

function reportControllerOwner(path: string, issues: DataFlowIssue[]): 'controller' {
  invalidNode(`${path}.owner`, 'Only controller-owned card-zone effects are supported.', issues);
  return 'controller';
}


function sourceCardDestination(value: unknown, path: string, issues: DataFlowIssue[]): 'skill' | 'removed_from_game' {
  const destination = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  if (destination?.owner !== undefined && destination.owner !== 'controller') {
    invalidNode(`${path}.owner`, 'Only controller-owned source-card movement is supported.', issues);
  }
  const zone = zoneField(value, path, issues);
  if (zone === 'skill' || zone === 'removed_from_game') return zone;
  invalidNode(path, 'Only source-card movement to controller skill or removed_from_game is supported.', issues);
  return 'skill';
}

function reportSourceSkillDestination(path: string, issues: DataFlowIssue[]): 'skill' {
  invalidNode(`${path}.to`, 'Only source-card return to controller skill is supported.', issues);
  return 'skill';
}

function reportSetupSkillDestination(path: string, issues: DataFlowIssue[]): 'skill' {
  invalidNode(`${path}.to`, 'Only setup create_card to controller skill is supported.', issues);
  return 'skill';
}

function reportFace(path: string, issues: DataFlowIssue[]): 'face_down' {
  invalidNode(`${path}.face`, 'Expected face_down or face_up.', issues);
  return 'face_down';
}

function reportBranches(path: string, issues: DataFlowIssue[]): ResolutionBranch[] {
  invalidNode(`${path}.branches`, 'Branch node requires branches array.', issues);
  return [];
}

function reportThen(path: string, issues: DataFlowIssue[]): ResolutionEffectNode[] {
  invalidNode(`${path}.then`, 'Branch requires then array.', issues);
  return [];
}

function reportValueType<T extends BindingFieldType>(path: string, expected: T, issues: DataFlowIssue[]): T {
  invalidNode(`${path}.valueType`, `Expected valueType '${expected}'.`, issues, 'wrong_expression_type');
  return expected;
}

function reportStatus(path: string, issues: DataFlowIssue[]): EffectExecutionStatus {
  invalidNode(`${path}.status`, 'Expected status applied or no_op.', issues);
  return 'no_op';
}

function invalidNode(
  path: string,
  message: string,
  issues: DataFlowIssue[],
  code: DataFlowIssue['code'] = 'invalid_resolution_node',
): void {
  issues.push({ code, path, message });
}

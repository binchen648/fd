import type { CommittedBasicAttackConversion } from './jinako-basic-conversion';
import type { BasicAttackConversionTarget } from './basic-attack-conversion';
import type { NativeSkillSourceEligibility } from './native-skill-source-policy';
import type { PendingSkillUseProtection, SkillUseIdentity, SkillUseProtection } from './skill-use-protection';
import type { TemporaryAttack } from './temporary-attacks';
import type { EffectDefeat, ParticipantEffectDefeat } from './effect-defeat';
import type { LocationId } from '../schema/location';
import type { PhaseName, BattlePowerSubtotals } from '../schema/game';
import type { PublicEventSource } from '../projection/public-event-source';


export type PlayerId = string;
/** Raw JSON nodes are inspected by the loader, never evaluated as executable text. */
export type RuleNode = Record<string, unknown>;
export type Formula = number | { op: 'const'; value: number } | { var: string } |
  { op: 'add' | 'multiply' | 'min' | 'gt' | 'lte'; args: Formula[] } |
  { op: 'count_cards'; zone: string; owner: 'controller'; constraints: RuleNode[] } |
  { op: 'count_cards'; scope: 'scored_battle_events'; minPrintedVp?: number; maxPrintedVp?: number };
export interface CardPowerStep {
  stage: 'base' | 'situation' | 'event' | 'player_card' | 'battle';
  labelZh: string; before: number; after: number;
  eventSource?: PublicEventSource;
}
export interface CalculationLine { label: string; value: number }
export type ExecutionMode = 'automatic' | 'host_adjudicated' | 'unsupported' | 'text_unconfirmed';
export const hostOperations = ['adjust-mana', 'adjust-victory-points', 'move-card', 'create-status', 'skip-ability'] as const;
export type HostOperation = typeof hostOperations[number];
export interface AdapterReportEntry {
  cardId: string; abilityId?: string; path: string; status: ExecutionMode;
  reason: string; suggestedImplementation: string;
}
export interface ResolutionSnapshot { id: string; read: string }
export interface AuthoringAbility {
  /** Resolution-start value snapshots, read before any effect mutates state. */
  bindings?: ResolutionSnapshot[];
  sourceEligibility?: NativeSkillSourceEligibility;
  id: string; kind: string; printedClause: string; activation: RuleNode;
  conditions: RuleNode[]; targets: RuleNode[]; effects: RuleNode[]; cost: RuleNode[];
  ruleModifiers: RuleNode[]; creates: RuleNode[]; lifecycle: RuleNode;
  responseWindow: RuleNode; limit: RuleNode; visibility: RuleNode;
  execution: { mode: ExecutionMode; allowedOperations: HostOperation[] };
}
export interface AuthoringCard {
  id: string; name: string; cardType: string; cardFace: RuleNode;
  playTiming: RuleNode; playRequirements: RuleNode[]; abilities: AuthoringAbility[];
  initialPlacement?: 'outside_game';
  mode: ExecutionMode;
  /** 升华技：只可能通过外部条件（从者能力等）解锁后加入技能区，开局不在场。 */
  ascensionSkill?: boolean;
  /** 可追加打出：可单独打出，也可在常规攻击打出上限外追加打出。 */
  additionalPlay?: boolean;
  /** Explicit location reference from the original skill text, never inferred from a visible name. */
  referencedOptionalLocations?: readonly ['moon_holy_grail'];
}
export interface ExecutableCardDefinition extends AuthoringCard {
  ownerId?: string;
  playKind: CardPlayKind;
  destinationZone: 'attack_area' | 'field';
  initialZone?: 'skill';
}
export interface ExecutableCharacterDefinition {
  id: string;
  name: string;
  class?: string;
  kind: 'master' | 'servant';
  cardIds: string[];
  publicInformation: RuleNode;
  excludedCards?: Array<{ id: string; name: string; reason?: string }>;
}
export interface ServantPackage {
  id: string; name: string; class: string; publicInformation: RuleNode;
  skillCards: { id: string; name: string; printedText: string; cardFace: RuleNode }[];
  knownCardDefinitions: { id: string; name: string; printedText: string; cardFace: RuleNode }[];
}
export interface EventCatalogEntry {
  id: string;
  name?: string;
  tags: string[];
  eventSetIds: string[];
  printedReward?: number;
  mentionedAttackAttributes?: string[];
  applicableLocations?: string[];
  battleModifiers?: Array<{ sourceId: string; targetTag: string; value: number; condition?: 'has_attribute' | 'lacks_attribute' | 'has_repeated_attribute' }>;
  forbiddenAttributes?: string[];
  returnsToEventDeck?: boolean;
}
export interface AbilityDefinitionPack {
  cards: Record<string, AuthoringCard>;
  eventRules?: Record<string, AuthoringCard>;
  eventCatalog?: Record<string, EventCatalogEntry>;
  schemaVersion?: string;
  characters?: Record<string, ExecutableCharacterDefinition>;
  servantPackage?: ServantPackage;
  contentIdentity?: { packId: string; version: number; definitionHash: string };
  /** B1 裁决：无主从者的候选全集必须来自 pack 显式登记（`PackRoster ∩ Unheld`），不得由 Runtime 扫全库。 */
  servantRoster?: string[];
  /** 重放一致性：roster 的版本号，随快照一起持久化。 */
  servantRosterVersion?: string;
}
export interface AuthoringPack extends AbilityDefinitionPack {
  servantPackage: ServantPackage;
  report: AdapterReportEntry[];
}
export type PlayRulesVersion = 'legacy-v0' | 'explicit-v1';
export type CardPlayKind = 'attack' | 'support' | 'ability_only';
export interface CardPlayClassification {
  playKind: CardPlayKind;
  destinationZone: 'attack_area' | 'field';
}
export interface RoundPlayCounters {
  round: number;
  cardsPlayedByPlayer: Record<PlayerId, number>;
  /** Actual completed face-up plays in the authoritative round; optional for backward-compatible restored states. */
  faceUpCardsPlayedByPlayer?: Record<PlayerId, number>;
  attacksDeclaredByPlayer: Record<PlayerId, number>;
}
export interface BattleResultData { winners: PlayerId[]; loserIds: PlayerId[] }
export interface BattleResult extends BattleResultData { didWin(playerId: PlayerId): boolean; isSoleWinner(playerId: PlayerId): boolean }
export interface AbilityEvent {
  curseGuardPlayProtection?: { useId:string; round:number; abilityIds:readonly string[]; recipientIds:readonly string[] };
  id: string; type: string; playerId?: PlayerId; sourceCardId?: string; battleResult?: BattleResultData;
  /** Server-owned battle identity facts for battle-derived trigger events. */
  battlePhaseResolutionId?: string;
  battleId?: string;
  resultId?: string;
  battleIds?: string[];
  resultIds?: string[];
  scoringReceiptIds?: string[];
  battleParticipantIds?: PlayerId[];
  /** Trusted frozen effective-Power snapshot for the exact pre-scoring battle response gateway. */
  battleParticipantPowers?: Record<PlayerId, number>;
  /** Full final compared totals, distinct from win/loss-eligible participants. */
  battleComparedPowers?: Record<PlayerId, number>;
  battleEventPrintedVp?: number[];
  battleEventEffectiveVp?: number;
  /** Frozen phase-terminal battle outcome facts used by exact terminal consumers. */
  battleOutcomes?: Array<{ battlefieldId: string; participantPlayerIds?: PlayerId[]; winnerPlayerIds: PlayerId[]; strongerMatchingAttackWinnerIds?: PlayerId[] }>;
  battlefieldId?: string;
  lossOrdinal?: number;
  /** Trusted backend snapshot of the simultaneous play batch, never a client-supplied condition. */
  playedCards?: { instanceId: string; controllerId: string; cardType: string; faceDown: boolean }[];
  revealedKind?: 'situation' | 'event';
  revealedId?: string;
  locationId?: string;
  /** Server-owned engagement snapshot before a successful move; absent on historical events. */
  preEntryEngagedPlayerIds?: PlayerId[];
  /** Distinguishes a real transition from an effect selecting the current location. */
  locationChanged?: boolean;
}
/** One committed formal play batch, awaiting its after-play event after all
 * on-play continuations. Card/payment metadata is frozen at acceptance. */
export interface PendingAfterPlayBatch {
  id:string; round:number; actorId:PlayerId;
  actualOwnPaidMana:number; actualBatchPaidMana:number;
  attackFactStart:number; attackFactEnd:number;
  playedCards:Array<{instanceId:string;controllerId:PlayerId;cardType:string;faceDown:boolean;definitionId:string;playedAtSequence:number;paidManaOnPlay:number}>;
}
/** V2 uses the existing guarded-play queue for actual batch callbacks. An
 * unexecuted ordinary template has no event ID until its turn to execute;
 * only a genuinely interrupted frame is sealed and persisted. */
export interface PendingNativePlayCallbacks {
  version:2;
  /** Old admitted pairs never invent a missing historical payment receipt. */
  batch:PendingAfterPlayBatch|{kind:'legacy_pair';id:string;round:number;actorId:PlayerId};
  pairs:[AbilityEvent,AbilityEvent][];
  cursor:number; guardEligible:boolean; guardChecked:boolean; sealed?:true;
  guardUseId?:string; guardProtection?:NonNullable<AbilityEvent["curseGuardPlayProtection"]>;
}
export interface TriggeredAbility { cardInstanceId: string; abilityId: string; controllerId: PlayerId }
export interface UniqueTriggerGroup { groupId: string; policy: 'only_one_effect_may_activate_per_window' }
export interface ResponseWindow {
  id: string; kind: 'choose_unique_trigger' | 'response'; opens: string;
  controllerId: PlayerId; choices: TriggeredAbility[]; group?: UniqueTriggerGroup;
  event: AbilityEvent; passBehavior: 'decline_this_window'; order: 'turn_order';
}
export interface RuleModifier { sourceCardId: string; controllerId: PlayerId; definition: RuleNode }
export interface OngoingEffect {
  /** Explicit Alice pawn selected for printed Luck. */
  alicePawn?: 'body' | 'phantom';
  /** Set on live current-power installs; absent on old signed rooms. */
  installedPhase?: PhaseName;
  skillUseProtection?: SkillUseProtection;
  id: string; sourceCardId: string; abilityId: string; controllerId: PlayerId;
  starts: 'immediate' | 'next_round'; duration: string; startRound: number; expiresAtRound?: number;
  cleanup: string; ruleModifiers: RuleModifier[]; publicZones: string[]; sourceMustRemainActive?: boolean;
  policyKey?: string; sourceDefinitionIdAtInstall?: string; sourceValidityPolicyId?: string; installedRevision?: number;
}
export interface LifecycleTransition {
  transitionId: string; lifecycleId: string; kind: 'install' | 'source_invalidated';
  causationId: string; createdRevision: number; roundId: number;
}
export interface BoundCardInfo {
  cardId: string;
  /** Card identity is always exposed; attributes/type only when the controller may see the card. */
  redacted?: boolean;
  attributes?: string[];
  cardType?: string;
}
export interface BoundTargetResult {
  playerId: PlayerId;
  cardIds: string[];
  cards: BoundCardInfo[];
  /** Derived predicates per target, e.g. lacks_luck_or_agility. */
  flags: Record<string, boolean>;
}
export interface RevealedHandCard {
  cardId: string; definitionId: string; ownerPlayerId: PlayerId; controllerPlayerId: PlayerId; name: string;
}
export interface EffectResultBinding {
  effectType: string; affectedCount: number; affectedPlayerIds: PlayerId[];
  affectedCardIds?: string[];
  affectedCards?: BoundCardInfo[];
  /** Exact public snapshot; continuing play authority is limited to its matching pending resolution. */
  revealedCards?: RevealedHandCard[];
  /** Per-target breakdown so a branch can never mix different targets' results. */
  byTarget?: BoundTargetResult[];
}
export interface EffectContext {
  /** Server-selected battlefield for Alice; never supplied by a client command. */
  aliceLocationId?: LocationId;
  /** Server-owned phase-use identity; binds deferred fixed costs to their actual payment receipts. */
  resourceCostKey?: string;
  directRulerSealId?: string;
  curseGuardPlay?: { events: [AbilityEvent,AbilityEvent]; abilityIds: string[]; dark?: true };
  /** Server-only origin and specific recipients protected from this use, not from its controller in general. */
  skillUse?: SkillUseIdentity;
  skillUseProtection?: SkillUseProtection;
  sourceCloseApplied?: boolean;
  branchTrace?: Array<{ branchSignature: string; selectedIndex: number }>;
  controllerId: PlayerId; sourceCardId: string; abilityId: string;
  variables: Record<string, number>; selections: Record<string, string[]>;
  /** Structured results of already-executed effects, addressable by effect.bind. */
  bindings?: Record<string, EffectResultBinding>;
  /** Set once resolution-start snapshots have been captured (deferred until target selection). */
  snapshotApplied?: boolean;
  event?: AbilityEvent;
  /** Present only when sourceCardId is a server-owned EventPlacement ruleInstanceId. */
  eventSource?: { ruleInstanceId: string; definitionId: string; locationId: string };
}
export interface PhaseAbilityReplacement {
  id: string; sourceCardId: string; sourceAbilityId: string; templateId: string;
  targetCardId: string; controllerId: PlayerId; round: number;
}
export interface PendingPlayerActionEnd {
  id: string; controllerId: PlayerId; round: number; context: EffectContext;
}
export interface PrivateOptionalHandPlayInteractionMetadata {
  kind: 'private_optional_hand_play_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  constraints: { kind: 'target'; targetKind: 'card'; min: number; max: number; distinct: true };
}
export interface AlterEgoAttributeChoiceInteractionMetadata {
  kind: 'alter_ego_attribute_choice_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  triggerEventId: string; targetCardInstanceId: string; variant: 'regular' | 'ex';
  constraints: { kind: 'target'; targetKind: 'attribute'; min: 0; max: 3; distinct: true };
}
export interface SameBattlefieldPrivateHandReturnInteractionMetadata {
  kind: 'same_battlefield_private_hand_return_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  playerTargetId: string; selectedPlayerId: PlayerId;
  constraints: { kind: 'target'; targetKind: 'card'; min: 0; max: 1; distinct: true };
}
export interface RulerSealMoveInteractionMetadata {
  kind: 'ruler_seal_move_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  sealId: string; issuerPlayerId: PlayerId; boundPlayerId: PlayerId; destinations: string[];
  constraints: { kind: 'target'; targetKind: 'location'; min: 1; max: 1; distinct: true };
}
export interface RulerSealFreePlayInteractionMetadata {
  kind: 'ruler_seal_free_play_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  sealId: string; issuerPlayerId: PlayerId; boundPlayerId: PlayerId; rewardVp: number;
  constraints: { kind: 'target'; targetKind: 'card'; min: 0; max: 1; distinct: true };
}
export interface CombatOpponentPowerVpRewardInteractionMetadata {
  kind: 'combat_opponent_power_vp_reward_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string; triggerEventId: string;
  battlePhaseResolutionId: string; battleId: string; resultId: string; battlefieldId: string;
  participantIds: PlayerId[]; participantPowers: Record<PlayerId, number>; opponentIds: PlayerId[]; divisor: 5;
  constraints: { kind: 'target'; targetKind: 'player'; min: 0 | 1; max: 1; distinct: true };
}
export interface PendingCombatOpponentPowerVpReward {
  controllerId: PlayerId; sourceCardId: string; abilityId: string; triggerEventId: string;
  battlePhaseResolutionId: string; battleId: string; resultId: string; battlefieldId: string;
  participantIds: PlayerId[]; participantPowers: Record<PlayerId, number>; opponentIds: PlayerId[];
}
export interface OpponentCloseToOneInteractionMetadata {
  kind: 'opponent_close_non_residual_to_one_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  initiatingControllerId: PlayerId; decisionPlayerId: PlayerId; battlefieldId: string; qualifyingCardIds: string[];
  qualifyingCardOwners: Record<string, PlayerId>; remainingDecisionPlayerIds: PlayerId[];
  constraints: { kind: 'target'; targetKind: 'card'; min: 1; max: 1; distinct: true };
}
export interface PendingOpponentCloseToOne {
  initiatingControllerId: PlayerId; decisionPlayerId: PlayerId; sourceCardId: string; abilityId: string;
  battlefieldId: string; qualifyingCardIds: string[]; qualifyingCardOwners: Record<string, PlayerId>;
  remainingDecisionPlayerIds: PlayerId[];
}
export interface ParticipantDisputeInteractionMetadata {
  kind:'participant_dispute_v1';template:'target';visibility:'owner_only';cancelPolicy:'forbidden';
  sourceCardInstanceId:string;abilityId:string;createdRevision:number;continuationRef:string;
  controllerId:PlayerId;episodeId:string;cohort:string[];drawChain?: {chain:string;baseRequested:number;drawingPlayerId?:string;operation?:'hidden_attack_join'|'repeat_matching_basic'|'restricted_pool'|'battle_close_draw'|'arcueid_fantasy_draw';parentTransactionId?:string};
  constraints:{kind:'target';targetKind:'choice';min:1;max:1;distinct:true};
}
export interface AutomaticRecycleKeepInteractionMetadata {
  kind: 'automatic_recycle_keep_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; counterKey: string; candidateIds: string[]; keepMax: 3; gain: 1; remainingDraws: number; drawChain?: {chain:string;baseRequested:number;drawingPlayerId?:string;operation?:'hidden_attack_join'|'repeat_matching_basic'|'restricted_pool'|'battle_close_draw'|'arcueid_fantasy_draw';parentTransactionId?:string};
  constraints: { kind: 'target'; targetKind: 'card'; min: 0; max: number; distinct: true };
}
export interface CounterSpendChoiceInteractionMetadata {
  kind: 'counter_spend_choice_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; counterKey: string; maxSpend: 2; baseCount: 3; options: string[];
  constraints: { kind: 'target'; targetKind: 'choice'; min: 1; max: 1; distinct: true };
}
export interface DiscardBasicReplayChoiceInteractionMetadata {
  kind: 'discard_basic_replay_choice_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; counterKey: string; counterSpent: number; baseCount: 3; candidateIds: string[];
  constraints: { kind: 'target'; targetKind: 'card'; min: 0; max: number; distinct: true };
}

export interface BattlefieldAttackOfferChoiceInteractionMetadata {
  kind: 'battlefield_attack_offer_choice_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  initiatingControllerId: PlayerId; decisionPlayerId: PlayerId; battlefieldId: string; round: number; candidateIds: string[];
  constraints: { kind: 'target'; targetKind: 'card'; min: 0; max: 1; distinct: true };
}
export interface PendingBattlefieldAttackOfferTransaction {
  transactionId: string; controllerId: PlayerId; sourceCardId: string; abilityId: string; round: number; battlefieldId: string;
  orderPlayerIds: PlayerId[]; nextIndex: number; playedPlayerIds: PlayerId[];
}
export interface BattlefieldAttackOfferSettlement {
  transactionId: string; controllerId: PlayerId; sourceCardId: string; abilityId: string; round: number; battlefieldId: string; playedPlayerIds: PlayerId[];
}
export interface BattleLuckDiscardInteractionMetadata {
  kind: 'battle_luck_discard_choice_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; luckCardIds: string[];
  constraints: { kind: 'target'; targetKind: 'card'; min: 1; max: 1; distinct: true };
}
export interface BattleOpponentCloseRewardInteractionMetadata {
  kind: 'battle_opponent_close_reward_choice_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; opponentId: PlayerId; candidateIds: string[];
  constraints: { kind: 'target'; targetKind: 'card'; min: 0; max: 1; distinct: true };
}
export interface BattleDrawnCardOptionalPlayInteractionMetadata {
  kind: 'battle_drawn_card_optional_play_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  playerId: PlayerId; drawnCardId: string;
  constraints: { kind: 'target'; targetKind: 'card'; min: 0; max: 1; distinct: true };
}
export interface BattleCloseDrawPlayReward {
  playerId: PlayerId; closedCardId: string; refundMana: number; drawnCardId?: string;
}
export interface BattleCloseDrawImmediatePlayRecord {
  transactionId: string;
  controllerId: PlayerId; playerId: PlayerId; cardInstanceId: string; sourceCardId: string; abilityId: string; round: number;
}
export interface PendingBattleCloseDrawPlayTransaction {
  transactionId: string; controllerId: PlayerId; sourceCardId: string; abilityId: string; round: number; battlefieldId: string;
  discardedLuckCardId?: string;
  pendingDrawDecisionId?: string;
  phaseWindowId?: string;
  opponentIds: PlayerId[]; closeIndex: number; playIndex: number; rewards: BattleCloseDrawPlayReward[];
}
export interface CloseOrPayChoiceInteractionMetadata {
  kind: 'close_or_pay_choice_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; ownerPlayerId: PlayerId; cardInstanceId: string;
  preventManaCost: number; refundManaBonus: number;
  constraints: { kind: 'target'; targetKind: 'choice'; min: 1; max: 1; distinct: true };
}
export interface PendingCloseOrPayChoices {
  sourceCardId: string; abilityId: string; controllerId: PlayerId;
  preventManaCost: number; refundManaBonus: number;
  queue: Array<{ cardInstanceId: string; ownerPlayerId: PlayerId }>;
}
export interface ColorTokenChoiceInteractionMetadata {
  kind: 'color_token_choice_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; step: 'choose_card' | 'choose_attribute'; pendingCardId?: string;
  constraints: { kind: 'target'; targetKind: 'choice'; min: 1; max: 1; distinct: true };
}
export interface PendingColorTokenAssignments {
  sourceCardId: string; abilityId: string; controllerId: PlayerId;
  remainingAssignments: number; availableAttributes: string[]; assignedCardIds: string[];
  pendingCardId?: string;
}
export interface VolunteerManaChoiceInteractionMetadata {
  kind: 'volunteer_mana_choice_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; helperPlayerId: PlayerId; targetCardId: string;
  maxHelperManaPerPlayer: number; helperRewardVp: number;
  constraints: { kind: 'target'; targetKind: 'choice'; min: 1; max: 1; distinct: true };
}
export interface PendingVolunteerMana {
  sourceCardId: string; abilityId: string; controllerId: PlayerId; targetCardId: string;
  totalCost: number; maxHelperManaPerPlayer: number; helperRewardVp: number;
  queue: PlayerId[]; pledgedHelpers: PlayerId[];
}
export interface ShopDeckState {
  deck: string[];
  discard: string[];
}
export interface ShopAuctionChoiceInteractionMetadata {
  kind: 'shop_auction_pick_v1' | 'shop_auction_instant_win_v1' | 'shop_auction_bid_v1';
  template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; decisionPlayerId: PlayerId;
  constraints: { kind: 'target'; targetKind: 'choice'; min: 1; max: 1; distinct: true };
}
export interface UpkeepPayOrCloseInteractionMetadata {
  kind: 'upkeep_pay_or_close_v1';
  template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; manaCost: number;
  constraints: { kind: 'target'; targetKind: 'choice'; min: 1; max: 1; distinct: true };
}
export interface PendingShopAuction {
  sourceCardId: string; abilityId: string; controllerId: PlayerId;
  offeredCardIds: string[]; selectedCardId?: string;
  buyoutVpCost: number; awardZone: 'skill' | 'hand';
  instantWinCardId?: string;
  stage: 'controller_pick' | 'instant_win' | 'bidder_turn';
  queue: PlayerId[];
}
export interface BoundOpponentRoundRuleInteractionMetadata {
  kind: 'bound_opponent_round_rule_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  controllerId: PlayerId; round: number; opponentIds: PlayerId[]; options: string[];
  constraints: { kind: 'target'; targetKind: 'choice'; min: 1; max: 1; distinct: true };
}
export interface WitherPainStakeInteractionMetadata {
  kind: 'wither_pain_stake_v1'; template: 'target'; visibility: 'owner_only'; cancelPolicy: 'forbidden';
  sourceCardInstanceId: string; abilityId: string; createdRevision: number; continuationRef: string;
  initiatingControllerId: PlayerId; targetPlayerId: PlayerId; remainingTargetPlayerIds: PlayerId[];
  statusKey: string; manaCost: 2; discardPolicy: 'all_hand';
  constraints: { kind: 'target'; targetKind: 'choice'; min: 1; max: 1; distinct: true };
}
export type PendingInteractionMetadata = WitherPainStakeInteractionMetadata | BoundOpponentRoundRuleInteractionMetadata |
  ParticipantDisputeInteractionMetadata | AutomaticRecycleKeepInteractionMetadata | CounterSpendChoiceInteractionMetadata | DiscardBasicReplayChoiceInteractionMetadata |
  PrivateOptionalHandPlayInteractionMetadata | AlterEgoAttributeChoiceInteractionMetadata | SameBattlefieldPrivateHandReturnInteractionMetadata |
  RulerSealMoveInteractionMetadata | RulerSealFreePlayInteractionMetadata | CombatOpponentPowerVpRewardInteractionMetadata |
  OpponentCloseToOneInteractionMetadata | BattlefieldAttackOfferChoiceInteractionMetadata |
  BattleLuckDiscardInteractionMetadata | BattleOpponentCloseRewardInteractionMetadata | BattleDrawnCardOptionalPlayInteractionMetadata |
  CloseOrPayChoiceInteractionMetadata | ColorTokenChoiceInteractionMetadata | VolunteerManaChoiceInteractionMetadata |
  ShopAuctionChoiceInteractionMetadata | UpkeepPayOrCloseInteractionMetadata;
export interface SharedAttackPaymentReceipt {
  cardInstanceId: string;
  cost: number;
  payerId: string | null;
}
export interface EffectPlayChoiceReceipt { cardInstanceId:string; mode:'original'|BasicAttackConversionTarget }
export interface SharedAttackPaymentContinuation {
  command: AbilityCommand;
  previousDecision?: PendingDecision;
  receipts: SharedAttackPaymentReceipt[];
  /** Optional mode choices for an explicitly selected hand attack, replayed independently from payment. */
  effectPlayChoices?: EffectPlayChoiceReceipt[];
  mealFoodChoices?: {cardInstanceId:string;food:"meat"|"vegetable"|"fish"}[];
  /** Server-owned printed payment for an explicitly selected native Balmung effect-play. */
  balmungPlayChoices?: {cardInstanceId:string;payment:"paid"|"free"}[];
  /** Only present for a server-authored entry continuation, when the chooser can differ from the command actor. */
  amakusaEntryActorId?: PlayerId;
}
export interface PendingDecision {
  /** Server rule continuation without a source card. */
  roundEndHandLimit?: { round: number };
  /** Private rule-level continuation for a committed batch with at least two dark attacks. */
  tokiomiBurnRemoval?: { batchId: string; quoteId: string; version: number };
  sharedAttackPayment?: SharedAttackPaymentContinuation;
  amakusaDeploymentEntry?: { locationId:string; round:number; terrainBid?:number };
  /** Private Rock candidate facts; projected choice IDs intentionally reveal only board indices. */
  indiaRockTake?: { revision:number; sources:Array<{index:number;eventCardId:string;ruleInstanceId?:string}> };
  skillUseGuard?: PendingSkillUseProtection;
  id: string; controllerId: PlayerId; target: RuleNode; candidates: string[];
  min: number; max: number; context: EffectContext; remainingEffects: RuleNode[];
  interaction?: PendingInteractionMetadata;
}
export interface PendingPresenceConcealmentDefeat {
  controllerId: PlayerId; sourceCardId: string; abilityId: string; triggerEventId: string;
  resultId: string; battlefieldId: string; participantIds: PlayerId[]; participantPowers: Record<PlayerId, number>; targetPlayerIds: PlayerId[];
  /** Private continuation, produced only by the exact native payment. Never retargets this frozen fact. */
  bloodbathPowerChange?: { windowId: string; playerId: PlayerId; cardInstanceId: string; powers: Array<[PlayerId,number]> };
}
export interface PendingPreBattleDefeat {
  round: number; battlefieldId: string; controllerId: PlayerId; sourceCardId: string; abilityId: string; targetPlayerIds: PlayerId[];
}
export interface PendingDelayedActivation {
  controllerId: PlayerId;
  sourceCardId: string;
  abilityId: string;
  definitionId: string;
  triggerEventId: string;
  round: number;
}
export type AbilityInteractionKind =
  'phase_activation' |
  'response_window' |
  'automatic_trigger' |
  'automatic_rule' |
  'host_directive' |
  'unsupported';
export interface AbilityInteractionClassification {
  kind: AbilityInteractionKind;
  phase?: 'preparation' | 'advance' | 'action' | 'combat';
  window?: string;
  trigger?: string;
  commandType?: 'activate_ability' | 'resolve_response';
  reason?: string;
}
export interface SafeEvent {
  roundNumber?: number;
  type: string;
  playerId?: PlayerId;
  sourceCardId?: string;
  abilityId?: string;
  unpreventable?: boolean;
  visibility?: PlayerId;
  sourceAbilityId?: string;
  controllerId?: PlayerId;
  resource?: 'mana' | 'command_seals' | 'victory_points';
  delta?: number;
  before?: number;
  after?: number;
  requestedDelta?: number;
  /** Signed round-power proof, separate from the resource balance. */
  roundPower?: {before:number;after:number};
  qualifyingPlayerIds?: PlayerId[];
  battlePhaseResolutionId?: string;
  battleId?: string;
  battlefieldId?: string;
  rewardBranch?: 'mana' | 'victory_points';
  resultId?: string;
  triggerEventId?: string;
  fromState?: string;
  toState?: string;
  revision?: number;
  cardInstanceId?: string;
  fromZone?: string;
  toZone?: string;
  movedCount?: number;
  details?: Record<string, string | undefined>;
  revealedCards?: { instanceId: string; definitionId: string }[];
  attribute?: string;
}
/** Private, physical history of this exact native Shishigou removal only. */
export interface ShishigouColdStorageLifecycle {
  controllerId: PlayerId;
  sourceCardId: string;
  originalOwner: PlayerId;
  definitionId: string;
  storedRound: number;
  playedRound: number;
  locationId: 'magic_workshop';
  wasFaceDown: true;
  status: 'hidden' | 'revealed' | 'consumed';
  revealedRound?: number;
  revealedAttributes?: string[];
  revealedPrintedAttributes?: string[];
  spell?: 'strength' | 'agility' | 'magic' | 'special' | 'none';
  agilityProof?:
    {kind:'empty'}|
    {kind:'blocked';topInstanceId:string;definitionId:string;reason:string}|
    {kind:'played';topInstanceId:string;definitionId:string;playedAtSequence:number;paidMana:number;wasAttack:boolean};
}
export interface CardRuntimeState {
  shishigouColdStorage?: ShishigouColdStorageLifecycle;
  basicAttackConversion?: CommittedBasicAttackConversion;
  /** Exact declaration bound to a physical definition-driven skill play. */
  declaredAttribute?: string;
  /** False while an accepted rewrite keeps that declaration secret until combat. */
  declaredAttributeRevealed?: boolean;
  sionLibraryExperience?: number;
  sionCafeteriaExperience?: number;
  sionGymExperience?: number;
  trainingCover?: { sourceInstanceId: string; coveredInstanceId: string; controllerId: PlayerId; trainedOriginalDefinitionId?: string };
  permanentTrainingCostReduction?: number;
  actionAbilityAllowedInCombatRound?: number;
  facedownActivatedInCombatRound?: number;
  facedownActionUsesInCombat?: number;
  manaOverflowCloseAfterBattle?: {round:number;sourceAbilityId:string};
  returnToDeckAfterBattle?: { round: number; controllerId: PlayerId; sourceCardId: string; abilityId: string };
  roundPowerBonus?: { round: number; amount: number; sourceAbilityId: string };
  permanentPowerBonus?: number;
  playedAtSequence?: number;
  residualUntilBattleLoss?: true;
  jointPlayPower?: { round: number; controllerId: string; sources: string[] };
  active: boolean; faceDown: boolean; playedRound: number;
  values?: Record<string, number>;
  temporaryAttack?: TemporaryAttack;
  /** Actual mana charged for this physical card by its latest authoritative play. */
  paidManaOnPlay?: number;
  /** Anchored battlefield of a placed field effect, independent of current controller location. */
  boardLocationId?: string;
  reversed?: boolean; attributeOverrides?: string[];
  attributeOverrideExpiresAtRound?: number;
  avalonGrantedAttribute?: string;
  /** Current-round Hokusai 【颜色】 token attribute override (replaces printed attributes). */
  colorTokenAttribute?: string;
  colorTokenExpiresAtRound?: number;
  revealedByFaceUpPlay?: true;
  reactionMovementBasePowerDoubled?: true;
  sourceLocationBasicBasePowerMultiplier?: { controllerId: string; attribute: '力量' | '迅捷' | '魔术' | '特殊'; multiplier: 2; round: number };
  removeAfterBattleRound?: number;
  removeAtRoundEnd?: true;
  garethOverloadStrengthRound?: number;
  temporaryRemovedUntilRoundEnd?: { round: number; returnZone: 'skill' | 'discard' };
  /** F05-TOKEN: card-attached runtime tokens. */
  tokens?: RuntimeTokenInstance[];
  /** Tracks which accumulation counter caused this card to be moved to removed_from_game (e.g. muramasa_tameshigiri_power). */
  removedForCounterKey?: string;
}
export interface RulerSealBinding {
  id: string; issuerPlayerId: PlayerId; boundPlayerId: PlayerId; sourceCardId: string; abilityId: string;
  grantedRound: number; spent: boolean; spentRound?: number; originalBoundPlayerId?:PlayerId;
}
export interface PendingRulerSealReward {
  sealId: string; issuerPlayerId: PlayerId; boundPlayerId: PlayerId; sourceCardId: string; abilityId: string;
  round: number; rewardVp: number;
}
export interface PendingSourceCardReturn {
  sourceCardId: string; abilityId: string; recipientPlayerId: PlayerId; round: number;

}
export interface TrustedBattleResultSnapshot {
  battlePhaseResolutionId: string;
  battleId: string;
  resultId: string;
  battlefieldId: string;
  battleParticipantIds: PlayerId[];
  battleParticipantPowers?: Record<PlayerId, number>;
  battleComparedPowers?: Record<PlayerId, number>;
  battleEventPrintedVp?: number[];
  battleEventEffectiveVp?: number;
  winners: PlayerId[];
  loserIds: PlayerId[];
}

export interface RoundSkillProfileRuntimeState {
  controllerId: PlayerId;
  stateKey: string;
  profileKey: string;
  mode: 'advance' | 'action' | 'ascension';
  suppression: 'movement_lock' | 'gentle_penalties' | 'round_mana_cap';
  enhancedCardInstanceId: string;
  providerSourceCardId: string;
  providerAbilityId: string;
  round: number;
  createdRevision: number;
  targetPlayerId?: PlayerId;
  controllerVpAtSelection?: number;
  targetVpAtSelection?: number;
  actionPenaltyPending?: boolean;
  ascensionLossPending?: boolean;
  determinationRewarded?: boolean;
}
export interface RoundSkillProfileSkillPowerActivationState {
  controllerId: PlayerId;
  stateKey: string;
  sourceCardId: string;
  abilityId: string;
  round: number;
  createdRevision: number;
  ordinal: number;
}
export interface RoundSkillProfileTerrainActivationState {
  controllerId: PlayerId;
  stateKey: string;
  sourceCardId: string;
  abilityId: string;
  round: number;
  createdRevision: number;
  ordinal: number;
  locationId: string;
}
export interface PersistentLocationTerrainState {
  playerId: PlayerId; locationId: string; sourceCardId: string; abilityId: string; value: number; triggerEventIds: string[];
}
/** Private persisted physical opening membership. Undefined is a legacy save,
 * not an invitation to reconstruct membership from the current deck. */
export interface OpeningDeckMembershipWitness {
  version: 1;
  roundNumber: 1;
  openingEventId: 'match-session-game-start';
  gameId: string;
  packIdentity: { packId: string; version: number; definitionHash: string };
  digest: string;
}
export type OpeningDeckMembership =
  | { status: 'pending'; version: 1 }
  | { status: 'finalized'; membersByPlayer: Record<PlayerId,string[]>; witness: OpeningDeckMembershipWitness };

export interface AbilityRuntime {
  openingDeckMembership?: OpeningDeckMembership;
  persistentLocationTerrainByPlayer?: Record<PlayerId,Record<string,PersistentLocationTerrainState>>;
  deploymentHistoryThisRound?:{round:number;byPlayer:Record<string,string[]>};
  /** Restore-authenticated current-round profile switches; replaces generic __fd_rsp flag authority. */
  roundSkillProfiles?: RoundSkillProfileRuntimeState[];
  /** Exact accepted paid skill-Power activations; each record contributes +1 for its current round. */
  roundSkillProfileSkillPowerActivations?: RoundSkillProfileSkillPowerActivationState[];
  /** Exact accepted current-location terrain activations; each record contributes +2 at its bound battlefield. */
  roundSkillProfileTerrainActivations?: RoundSkillProfileTerrainActivationState[];

  logicalDayCycles?: Record<string, import('./logical-day-cycle').LogicalDayCycleState>;
  logicalDayCounterArms?: Record<string, import('./logical-day-cycle').LogicalDayCounterArm>;
  definitionSkillVariants?: Record<string,{controllerId:string;definitionId:string;variantId:string;attribute:string;sourceCardId:string;sourceAbilityId:string;createdRound:number}>;
  /** Opening deck sizes for the actual Shuten card, not round-local UI state. */
  shutenStartingDeckSizes?: Record<string, number>;
  /** Private pending/settled physical skill restrictions; never an own-view payload. */
  pendingSkillInfections?: Array<{ sourceCardId: string; controllerId: string; targetPlayerId: string;
    dueRound: number; reversedAtDeclaration: boolean; processed: boolean; affectedCardId?: string; copiedCardId?: string }>;
  // Server-owned; never include this table in a player or spectator projection.
  roundPrivatePlayerBindings?: Array<{ key: string; sourceCardId: string; controllerId: string; targetId: string; round: number }>;
  /** Private final-scoring physical card membership for post-battle selections. */
  battleBasicCardFacts?: Record<string, { round: number; battlefieldId: string; byPlayer: Record<PlayerId, string[]> }>;
  pendingCurseGuardPlayQueue?: ([AbilityEvent,AbilityEvent] | PendingNativePlayCallbacks)[];
  pendingAfterPlayBatches?: PendingAfterPlayBatch[];
  pendingCurseGuardParent?: { round:number; context:EffectContext; playIndex:number };
  pendingCurseGuardResume?: { context: EffectContext; transaction: PendingSkillUseProtection };
  pendingWitherPainTransaction?: { id: string; controllerId: PlayerId; sourceCardId: string; abilityId: string; statusKey: string; round: number; playerIds: PlayerId[]; nextIndex: number };

  structuredPlayerFlagsByPlayer?: Record<PlayerId, Record<string, number>>;
  reactionArms?: Array<{
    controllerId: PlayerId;
    counterKey: string;
    sourceCardId: string;
    abilityId: string;
    round: number;
    pending: Record<PlayerId, number>;
    moved: PlayerId[];
  }>;
  battleTerminalRefundEventId?: string;
  pendingBattlePaidCostRefunds?: EffectContext[];
  cardPlayCountByInstance?: Record<string, number>;
  effectDefeatImmunityRoundByPlayer?: Record<PlayerId, number>;
  roundPlayBonuses?: import('./round-play-bonus').RoundPlayBonus[];
  phaseAbilityReplacements?: PhaseAbilityReplacement[];
  pendingPlayerActionEnds?: PendingPlayerActionEnd[];
  playerActionEnds?: Record<PlayerId, number>;
  pack: AbilityDefinitionPack; revision: number; sequence: number; randomState: number;
  cardState: Record<string, CardRuntimeState>;
  /** Server-owned opaque player-status keys. This is distinct from PlayerState active/eliminated status. */
  playerStatusKeysByPlayer?: Record<PlayerId, string[]>;
  /** Narrow identity-free last combat-win round ledger, written only from authoritative battle-result events. */
  combatWinRoundByPlayer?: Record<PlayerId, number>;
  ongoingEffects: OngoingEffect[]; lifecycleTransitions?: LifecycleTransition[]; responseWindows: ResponseWindow[]; pendingDecision?: PendingDecision;
  resolutionChain?: InternalResolutionChainState;
  resolutionChainSeq?: number;
  initialDeckSizeByPlayer?: Record<PlayerId, number>;
  pendingDelayedActivations?: PendingDelayedActivation[];
  pendingSelectedBattleLoss?: Array<{ sourceCardId: string; controllerId: string; selectedPlayerId: string; round: number }>;
  /** Server-owned pre-scoring battle-local defeat requests staged by the exact Presence Concealment response. */
  pendingPresenceConcealmentDefeats?: PendingPresenceConcealmentDefeat[];
  /** FB2-45 server-owned round+battlefield defeat intents, independent from frozen-Power Presence Concealment state. */
  pendingPreBattleDefeats?: PendingPreBattleDefeat[];
  effectDefeats?: EffectDefeat[];
  roundStartDefeatObligations?: import('./round-start-player-defeat').RoundStartDefeatObligation[];
  karnaNextRoundDefeats?: import('./round-start-player-defeat').KarnaNextRoundDefeatObligation[];
  participantEffectDefeats?: ParticipantEffectDefeat[];
  creationDestructionNobleUsers?: string[];
  creationDestructionOutcome?: import('./event-creation-destruction').CreationDestructionOutcome;
  attackPlayFacts?: Array<{ instanceId: string; definitionId: string; playerId: string; round: number; faceDown: boolean; regularHand?: true; printedX?: number; effectiveDefinitionId?: BasicAttackConversionTarget; conversionRetainsOriginalAttributes?: true }>;
  /** Server-owned post-scoring battle events waiting for Trigger Gateway settlement. */
  pendingPostBattleEvents?: AbilityEvent[];
  /** In-flight trigger gateway for the existing post-scoring queue head. */
  pendingPostScoringCursor?: {
    rootId: string;
    frame: number;
    stage: 'cards' | 'rules' | 'finish';
    step: number;
    groups: TriggeredAbility[][];
    rules: Array<{ruleInstanceId:string; abilityId:string; controllerId:PlayerId}>;
  };
  pendingBattleStart?: { round: number; event: AbilityEvent; remaining: TriggeredAbility[] };
  /** Already-entered battle tail; prior hooks and the scheduled draw must finish before this one event. */
  pendingHaoriBattleEntry?: {round:number;event:AbilityEvent};
  /** FB2-47 immutable first-seen authoritative root result facts, keyed by exact result id. */
  pendingAngraVergSettlements?: EffectContext[];
  /** Physical skill instances set aside by a trusted battle win until their issuer is eliminated. */
  battleLoserSetAsideSkills?: Array<{
    sourceCardId: string; abilityId: string; issuerPlayerId: string;
    targetCardId: string; originalOwnerId: string; resultId: string;
  }>;
  trustedBattleResultSnapshots?: Record<string, TrustedBattleResultSnapshot>;
  /** FB2-48 serialized frozen-battle opponent-power rewards awaiting owner choice. */
  pendingCombatOpponentPowerVpRewards?: PendingCombatOpponentPowerVpReward[];
  /** FB2-49 serialized same-battlefield opponent keep-one card decisions. */
  pendingOpponentCloseToOne?: PendingOpponentCloseToOne[];
  pendingBattleCloseDrawPlayTransaction?: PendingBattleCloseDrawPlayTransaction;
  battleCloseDrawImmediatePlayHistory?: BattleCloseDrawImmediatePlayRecord[];
  amakusaDeckLoans?: { round: number; sourceId: string; borrowedId: string; ownerId: string; controllerId: string; attributes: string[] }[];
  pendingBattlefieldAttackOfferTransaction?: PendingBattlefieldAttackOfferTransaction;
  battlefieldAttackOfferSettlements?: BattlefieldAttackOfferSettlement[];
  /** Server-owned once-per-battle-phase terminal event, staged until ordinary post-battle work is settled. */
  pendingBattleTerminalEvent?: AbilityEvent;
  /** BAR-S3-01: round-scoped action-turn drawn play pool restriction. */
  restrictedActionTurnPlayByPlayer?: Record<PlayerId, {
    round: number;
    sourceCardId: string;
    abilityId: string;
    allowedCardIds: string[];
  }>;
  /** OBE-S2-01: permanently captured round number on first activation per card instance. */
  firstActivationRoundByCard?: Record<string, number>;
  /** AST-S2-01: queued per-card opponent binary close-or-pay choices. */
  pendingCloseOrPayChoices?: PendingCloseOrPayChoices;
  /** HOK-S2-01: queued color-token attribute override assignments. */
  pendingColorTokenAssignments?: PendingColorTokenAssignments;
  /** AST-S3-01: queued volunteer mana pledges for closing a same-location skill. */
  pendingVolunteerMana?: PendingVolunteerMana;
  /** DAV-S2-SHOP: per-controller independent shop decks and active shop auction state. */
  shopDecks?: Record<PlayerId, ShopDeckState>;
  pendingShopAuction?: PendingShopAuction;
  /** ORI-S1: post-activation basic-attack power & regular same-attribute bonus buffs. */
  postActivationBasicPowerBuffs?: Array<{
    round: number;
    controllerId: PlayerId;
    sourceCardId: string;
    abilityId: string;
    activatedAtSequence: number;
    basicPowerBonus: number;
    sameAttributeTotalPowerBonus: number;
    minSameAttributeAttacks: number;
    sameAttributeTriggered?: boolean;
  }>;
  /** Source-bound state for the exact Soul Drag -> Return Silence transform family. */
  transformedReturnSilenceSourceCardIds?: string[];
  /** FB2-27 identity-free Ruler issuer -> bound-player relationship state. */
  /** Monotonic invalidation counter for server-issued event-zone selection tokens. */
  eventRuleZoneRevision: number;
  rulerSealBindings: RulerSealBinding[];
  /** Game-long bind counts scoped by issuer; spending a seal never decrements this history. */
  rulerSealBindingHistory: Record<PlayerId, Record<PlayerId, number>>;
  /** One-shot delayed rewards armed by the free-play Ruler seal branch. */
  pendingRulerSealRewards: PendingRulerSealReward[];
  battlefieldEncountersThisRound?: { round: number; byPlayer: Record<PlayerId, PlayerId[]> };
  /** Current-round identity-free total-power adjustments keyed by recipient. */
  roundTotalPowerAdjustments: { round: number; byPlayer: Record<PlayerId, number> };
  /** Signed start of physical Outer God Life grant tracking; older snapshots start next round. */
  outerGodLifeTrackingStartRound?: number;
  manaLossPowerObligations?: import('./mana-loss-round-power').ManaLossPowerObligation[];
  /** Physical source cards scheduled to return to a structural source-servant owner at battle terminal. */
  pendingSourceCardReturns: PendingSourceCardReturn[];
  usedAbilities: Record<string, number>; processedEvents: string[]; revealedServants: PlayerId[];
  events: SafeEvent[]; calculations: { controllerId: PlayerId; lines: CalculationLine[] }[];
  preventEffects: boolean; manaCaps: Record<PlayerId, number>; manaGainBlocked: PlayerId[];
  hostRequests: { controllerId: PlayerId; sourceCardId: string; abilityId: string; allowedOperations: HostOperation[] }[];
  roomMode: 'standard' | 'development';
  // Usage tracking for per-game limits
  abilityUsage: Record<string, number>;
  // Noble Phantasm cost tracking for this round
  noblePhantasmCostsThisRound: Record<PlayerId, Array<{ cardId: string; cost: number }>>;
  // Consecutive play round tracking for cards
  consecutivePlayRounds: Record<string, number>;
  movementDistanceThisRound: Record<PlayerId, number>;
  battlefieldsPassedOrStayedThisRound: Record<PlayerId, number>;
  /** Successful positive mana gained in the current authoritative round. */
  manaGainedThisRound: { round: number; byPlayer: Record<PlayerId, number> };
  /** 本回合每名玩家花费的魔力合计（用于"花费魔力最多"类选择器，D5/B1）。 */
  manaSpentThisRound?: Record<PlayerId, number>;
  /** Players (and their destination) that moved during the current round; used by combination fields. */
  playersMovedThisRound: Array<{ playerId: PlayerId; locationId: LocationId }>;

  /** Game-long, per-definition declaration history for accepted declaration-play rules. */
  declaredAttributesByPlayerDefinition?: Record<PlayerId, Record<string, string[]>>;
  /** Exact next-round deck rebuilds scheduled by accepted definition-driven ascension rules. */
  pendingExactDeckRebuilds?: Array<{
    controllerId: PlayerId; sourceCardId: string; abilityId: string; targetRound: number; definitionIds: string[];
  }>;
  playRulesVersion: PlayRulesVersion;
  playCounters: RoundPlayCounters;
  /** F05-EXPOSURE: authoritative card exposure ledger for public vs private_viewers history. */
  cardExposureLedger?: CardExposureLedgerEntry[];
}
export type CardPlayLifecycleState =
  | 'playable'
  | 'temporarily_unavailable'
  | 'exhausted_for_round'
  | 'exhausted_for_match';
export type AbilityUsageLifecycleState =
  | 'available'
  | 'temporarily_unavailable'
  | 'used_this_round'
  | 'exhausted_for_match';
export interface ProjectedAbilityState {
  cardInstanceId: string;
  abilityId: string;
  category: 'passive_continuous' | 'phase_action' | 'residual_phase_action' | 'triggered';
  passiveStatus?: 'active' | 'inactive' | 'suppressed';
  usageState?: AbilityUsageLifecycleState;
}
export interface CardExposureLedgerEntry {
  instanceId: string;
  definitionId: string;
  ownerPlayerId: PlayerId;
  scope: 'public' | 'private_viewers';
  viewerIds: PlayerId[];
  ownerNotified: boolean;
  firstExposedRound: number;
}
export interface ProjectedExposedCardEntry {
  instanceId: string;
  definitionId: string;
  ownerPlayerId: PlayerId;
  scope: 'public' | 'private_viewers';
  firstExposedRound: number;
}
export type TokenIconKey =
  | 'reaction'
  | 'ruler'
  | 'shield'
  | 'flame'
  | 'mana'
  | 'power'
  | 'seal'
  | 'curse'
  | 'star'
  | 'default';
export type PendingDecisionTargetPurpose = 'card_token_attachment' | 'general_target';
export interface ProjectedToken {
  /** Effective defeat assignments on one status token. Omitted for legacy snapshots. */
  defeatLayers?: number;
  /** Public numbers on Peperoncino's India token, with no deck or reserve data. */
  indiaEra?: { age: number; size: number; currentX: number };
  id: string;
  labelZh: string;
  stacks: number;
  tone: 'buff' | 'debuff' | 'neutral';
  visibility: 'public' | 'owner_only';
  cleanup: 'expire_at_round_end' | 'while_source_active' | 'manual' | 'permanent';
  expiresAtRound?: number;
  summaryZh?: string;
  iconKey?: TokenIconKey;
  /** Public seat identities for the Amakusa leader projection; no skill or servant IDs. */
  relatedPlayerIds?: PlayerId[];
}
export type RuntimeTokenInstance = ProjectedToken;
export type ResidualBindingTarget =
  | { kind: 'player'; playerId: PlayerId }
  | { kind: 'location'; locationId: string }
  | { kind: 'global' };
export interface ProjectedResidualMeta {
  isResidual: true;
  ownerPlayerId: PlayerId;
  controllerPlayerId: PlayerId;
  bindingTarget: ResidualBindingTarget;
  currentLocationId?: string | null;
  cleanupPolicy: 'remain_active' | 'expire_after_duration' | 'close_at_round_end' | 'discard_at_round_end' | 'manual';
  hasActivePhaseAbility: boolean;
}
export interface BattlePowerBreakdownProjection extends BattlePowerSubtotals {
  terrainOmittedBy?: import('../schema/game').PublicImpactSource;
  basePower: number;
  totalModifier: number;
  effectivePower: number;
  modifiers: Array<{ source: string; label: string; displayLabel?: string; value: number;
    origin?: import('../schema/game').PublicImpactSource; setTo?: number }>;
}
export interface DerivedReferenceCardView {
  ownerPlayerId: PlayerId;
  definitionId: string;
  name: string;
  cardType: string;
  printedText: string;
  cardFace: RuleNode;
}
export interface PlayCardAction { type: 'play_card'; cardInstanceId: string; faceDown?: boolean; declaredAttribute?: string; cremationMode?: 'additional'; basicAttackConversion?: BasicAttackConversionTarget }
export interface StageAttackCardAction { type: 'stage_attack_card'; cardInstanceId: string; faceDown?: boolean; declaredAttribute?: string; cremationMode?: 'additional'; basicAttackConversion?: BasicAttackConversionTarget }
export interface ConfirmStagedAttackAction { type: 'confirm_staged_attack' }
export interface CancelStagedAttackAction { type: 'cancel_staged_attack' }
export interface ActivateAbilityAction { type: 'activate_ability'; cardInstanceId: string; abilityId: string; variableCosts?: { name: string; min: number; max: number }[]; eventSource?: { locationId: string; name: string; attackInstanceId?: string } }
export interface ChooseTargetAction { type: 'choose_target'; decisionId: string; candidates: string[]; min: number; max: number }
export interface ResolveResponseAction { type: 'resolve_response'; windowId: string; cardInstanceId: string; abilityId: string }
export interface DeclineWindowAction { type: 'decline_this_window'; windowId: string }
export interface DeployPlayerAction {
  type: 'deploy_player'; locationId: string;
  /** VP paid to unlock terrain slots when a deployment hook is active (inferno fire). */
  terrainBid?: number;
  /** Highest bid the player may pay here (0 / absent when no hook applies). */
  maxTerrainBid?: number;
  /** Additional mana charged by a current neutral event; recomputed on commit. */
  entryManaCost?: number;
}
export interface NormalMoveAction { type: 'normal_move'; locationId: string; manaCost?: number }
export interface UseRulerSealBindingAction { type:'use_ruler_seal_binding'; bindingId:string; boundPlayerId?:string; boundSeat?:number }
export interface SkipNormalMoveAction { type: 'skip_normal_move' }
export interface CompleteEmptyRegularPlayAction { type: 'complete_empty_regular_play' }
export interface UndoLastActionAction {
  type: 'undo_last_action';
  mode?: 'cancel_decision' | 'undo_step';
  labelZh?: string;
}
export interface ActionTurnProgress {
  movement: 'pending' | 'moved' | 'skipped';
  regularPlay: 'pending' | 'complete';
}
export interface ActionTurnState { version: 1; round: number; byPlayer: Record<string, ActionTurnProgress> }

export type LegalAction = PlayCardAction | StageAttackCardAction | ConfirmStagedAttackAction | CancelStagedAttackAction |
  ActivateAbilityAction | ChooseTargetAction | ResolveResponseAction | DeclineWindowAction | DeployPlayerAction |
  NormalMoveAction | SkipNormalMoveAction | CompleteEmptyRegularPlayAction | UseRulerSealBindingAction | UndoLastActionAction;
export type AbilityCommand = PlayCardAction | (ActivateAbilityAction & { variables?: Record<string, number> }) |
  { type: 'choose_target'; decisionId: string; selectedIds: string[] } | ResolveResponseAction | DeclineWindowAction |
  { type: 'pass'; windowId: string } | DeployPlayerAction | StageAttackCardAction | ConfirmStagedAttackAction | CancelStagedAttackAction |
  NormalMoveAction | SkipNormalMoveAction | CompleteEmptyRegularPlayAction | UseRulerSealBindingAction | { type: 'undo_last_action' };

/**
 * Runtime node lifecycle statuses:
 * - Actively produced today: 'waiting', 'resolving', 'resolved', 'declined', and 'negated'
 *   (only when immunity blocks the entire node with no applied effect).
 * - Reserved in the P0 contract for future counter-negation / mid-resolution abort paths:
 *   'cancelled' (and ProjectedResolutionNode.negatedByNodeId, omitted when not traceable).
 */
export type ResolutionNodeStatus =
  | 'waiting'
  | 'resolving'
  | 'resolved'
  | 'negated'
  | 'cancelled'
  | 'declined';

export type ResolutionEffectOutcome =
  | 'blocked'
  | 'partial'
  | 'no_change'
  | 'applied';

export type AbilityCategory =
  | 'skill'
  | 'noble_phantasm'
  | 'passive'
  | 'command_spell'
  | 'master_ascension';

export interface InternalResolutionNode {
  nodeId: string;
  parentNodeId?: string;
  kind: 'action' | 'response' | 'decision';
  status: ResolutionNodeStatus;
  effectOutcome?: ResolutionEffectOutcome;
  actorPlayerId?: PlayerId;
  sourceCardInstanceId?: string;
  responseCardInstanceId?: string;
  abilityId?: string;
  abilityCategory?: AbilityCategory;
  targetCardInstanceIds?: string[];
  affectedLocationIds?: LocationId[];
  windowId?: string;
  decisionId?: string;
  negatedByNodeId?: string;
  privateToActor?: boolean;
}

export interface InternalResolutionChainState {
  chainId: string;
  nextNodeSeq: number;
  resolvingNodeId?: string;
  nodes: InternalResolutionNode[];
  closed?: boolean;
}

export interface ProjectedResolutionNode {
  nodeId: string;
  parentNodeId?: string;
  kind: 'action' | 'response' | 'decision';
  status: ResolutionNodeStatus;
  effectOutcome?: ResolutionEffectOutcome;
  actorPlayerId?: PlayerId;
  sourceCardInstanceId?: string;
  responseCardInstanceId?: string;
  abilityId?: string;
  abilityCategory?: AbilityCategory;
  targetCardInstanceIds?: string[];
  affectedLocationIds?: LocationId[];
  windowId?: string;
  negatedByNodeId?: string;
}

export interface ProjectedResolutionChain {
  chainId: string;
  resolvingNodeId?: string;
  currentResolvingCardId?: string;
  nodes: ProjectedResolutionNode[];
}

export interface AbilityPlayerView {
  /** Owner-only quotes for explicitly offered native basic conversion modes. */
  basicAttackConversionQuotes?: {cardInstanceId:string;target:BasicAttackConversionTarget;mana:number;power:number}[];
  /** Derived in MatchSession, never persisted or accepted from the client. */
  boardLocations?: import('../projection/board-locations').ProjectedBoardLocations;
  lastHandReveal?: { round: number; controllerId: PlayerId; cards: RevealedHandCard[] };
  /** Last true public event-deck sample; never exposes native choice tokens or deck order. */
  lastKadocExpansion?: { actor: PlayerId; round: number; attempt: number; eventIds: string[] };
  /** Current authorized player-deck bottom faces; viewer-only, never durable. */
  privateDeckBottoms?: Array<{ playerId: PlayerId; cardInstanceId: string }>;
  terrainSlots?: Record<string,{bonuses:number[];occupants:Array<string|null>}>;
  extraPlayerPresences?: Array<{ playerId: PlayerId; locationId: LocationId; kind: 'alice_phantom' }>;
  revision: number; phase: PhaseName; round: number; legalActions: LegalAction[];
  actionTurn?: ActionTurnProgress;
  /** Owner-only reserve; separate from ordinary command spells. */
  contestSeals?: { remaining: number; max: number };
  players: { id: PlayerId; seat: number; mana: number; manaCap: number; vp: number; pseudoVp?: number; commandSpells?: number; effectDefeated?: boolean; eliminated?: boolean; servantDead?: boolean; locationId?: string; totalPower?: number; masterCardId: string; handCount: number; deckCount: number; initialDeckSize?: number; servantPackage?: ServantPackage; tokens?: ProjectedToken[] }[];
  cards: { instanceId: string; attackOrder?: number; isNoblePhantasm?: true; definitionId?: string; ownerPlayerId: PlayerId; controllerPlayerId?: PlayerId; zone: string; caulesThunderVariant?: 'strength' | 'agility' | 'magic' | 'special' | 'typeless'; masterAscension?: { name: string; printedText: string }; publiclyVisible?: boolean; currentManaCost?: number | null; cremationAdditionalManaCost?: number; currentPower?: number; powerBreakdown?: CardPowerStep[]; faceDown?: boolean; reversed?: boolean; declaredAttribute?: string; attributeOverrides?: string[]; colorTokenAttribute?: string; boardLocationId?: string; commandSpell?: { name: string; rulesText: string }; effectiveDefinitionId?: string; effectiveName?: string; grantedRulesText?: string; copiedSkillArtDefinitionId?: string; temporaryAttack?: {
    kind?: 'create' | 'copy';
    createdRound?: number;
    expiresAt?: 'round_end' | 'until_closed' | 'source_inactive';
    sourceCardId?: string;
    artDefinitionId?: string;
    name: string; cost?: number; basePower?: number; attributes: string[]; basic: boolean; printedText?: string }; requiredAdditionalPlay?: boolean; playLifecycle?: CardPlayLifecycleState; exhaustedReasonZh?: string; abilityUsageStates?: Array<{ abilityId: string; state: AbilityUsageLifecycleState }>; ownerKnownExposure?: 'none' | 'public_revealed' | 'rule_authorized_peek_notice'; tokens?: ProjectedToken[]; residual?: ProjectedResidualMeta; removedForCounterKey?: string; trainingCover?: { coveredInstanceId: string; experience: number; trainingRewardCount: number; nextRewardAt?: number; trainingSummary: string; preparationAbilityId?: string } }[];
  stagedAttacks?: { playerId: PlayerId; cards: Array<PlayCardAction & { slotKind?: 'ordinary' | 'additional' }> }[];
  abilityStates?: ProjectedAbilityState[];
  knownServantClassByPlayer?: Record<PlayerId,{className:string;firstKnownRound:number}>;
  exposedIntelByPlayer?: Record<PlayerId, ProjectedExposedCardEntry[]>;
  battlePowerBreakdownsByPlayer?: Record<PlayerId, BattlePowerBreakdownProjection>;
  derivedReferenceCards?: DerivedReferenceCardView[];
  pendingDecision?: {
    id: string; candidates: string[]; min: number; max: number;
    playBudget?: { mana: number; costs: Record<string, number> };
    targetPurpose?: PendingDecisionTargetPurpose;
    trainingCoverName?: string;
    template?: 'target'; sourceCardInstanceId?: string; abilityId?: string; createdRevision?: number;
    visibility?: 'owner_only'; cancelPolicy?: 'forbidden';
    chainId?: string; nodeId?: string; parentNodeId?: string;
  };
  responseWindow?: {
    id: string; kind: string; opens: string;
    sourceCardInstanceId?: string;
    chainId?: string; nodeId?: string; parentNodeId?: string;
  };
  activeChain?: ProjectedResolutionChain;
  /** Own Concealment sources and already-public immunity; never opponent hand or hidden source facts. */
  presenceConcealment?: {
    playerId: PlayerId;
    sourceCardIds: string[];
    knownImmunePlayerIds: PlayerId[];
    response?: { windowId: string; abilityId: string; cardInstanceId: string; powers: Record<PlayerId, number> };
  };
  waitingLabel?: string;
  /** Owner-only diagnostics. Clients must not use these reasons as rule authority. */
  playDiagnostics?: {
    cardInstanceId: string;
    faceDown: boolean;
    playKind: CardPlayKind;
    destinationZone: 'attack_area' | 'field';
    reasonCode?: string;
  }[];
  playSummary?: {
    cardsPlayedThisRound: number;
    attacksDeclaredThisRound: number;
    attackAreaOccupancy: number;
    attackAllowance: number;
  };
}
/** Only this projection crosses the transport boundary; authority is owned by the server session. */
export interface DispatchResult {
  ok: boolean; view: AbilityPlayerView; events: SafeEvent[]; calculations: CalculationLine[];
  rejection?: { code: string; message: string; allowedOperations?: HostOperation[] };
}

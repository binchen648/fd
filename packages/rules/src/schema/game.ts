import type { CardInstance } from "./card";
import type { CombatModifierRule, EffectStackItem } from "./effect";
import type { LocationId, MatchLocationConfig, MapDefinition } from "./location";
import type { VisibilityState } from "./visibility";

export const playerStatuses = ["active", "eliminated"] as const;
export type PlayerStatus = (typeof playerStatuses)[number];

export const phaseNames = [
  "round_start",
  "preparation",
  "advance",
  "action",
  "battle",
  "cleanup",
  "round_end",
] as const;

export type PhaseName = (typeof phaseNames)[number];

export interface PlayerState {
  id: string;
  seat: number;
  status: PlayerStatus;
  masterCardId: string;
  servantCardId: string;
  locationId?: LocationId;
  vp: number;
  /** Elimination-only tiebreak/survival buffer from 3X Saint Quartz; never affects in-game VP checks. */
  pseudoVp?: number;
  mana: number;
  eliminationOrder?: number;
}

export interface RoundState {
  roundNumber: number;
  activePhase: PhaseName;
  prioritySeat: number;
  /** Physical first seat for clockwise phase order; absent in legacy snapshots means seat 1. */
  startingSeat?: number;
}

export interface GameLogEntry {
  type: string;
  message: string;
  payload?: Record<string, unknown>;
}

export interface EventPlacementState {
  locationId: LocationId;
  eventCardId: string;
  publicRevealId?: string;
  challengedByPlayerIds?: string[];
  /** Stable server-owned source identity when this physical placement carries an executable event rule. */
  ruleInstanceId?: string;
  /** Optional explicit issuer/controller for owned event rules; neutral events leave this absent. */
  ruleControllerPlayerId?: string;
  /** Authoritative printed VP from the content layer; missing is unknown, never zero. */
  victoryPoints?: number;
  visibility: VisibilityState;
  battleModifiers?: CombatModifierRule[];
  /** Current-round Hokusai 【颜色】 token attribute override on this public event placement. */
  colorTokenAttribute?: string;
}

export interface EventDiscardState {
  eventCardId: string;
  locationId?: LocationId;
  ruleInstanceId?: string;
  ruleControllerPlayerId?: string;
  victoryPoints?: number;
  visibility: VisibilityState;
  battleModifiers?: CombatModifierRule[];
  /** Current-round Hokusai 【颜色】 token attribute override on this public event placement. */
  colorTokenAttribute?: string;
}


export type VpReasonSource = "battle_vp" | "location_vp" | "recon_vp" | "competition_vp";

export interface VpAdjustment {
  playerId: string;
  delta: number;
  source: VpReasonSource;
  label: string;
}

/** Display-only snapshot. No instance, definition or private selection keys. */
export interface PublicImpactSource {
  name: string;
  controllerSeat?: number;
  clause?: string;
}
export interface BattleVerdict {
  playerId: string;
  kind: 'cannot_win' | 'mountain' | 'defeat' | 'presence' | 'highest_tie' |
    'co_victory' | 'challenge' | 'displaced' | 'return_silence';
  sources?: PublicImpactSource[];
}

export interface BattleModifierBreakdown {
  origin?: PublicImpactSource;
  setTo?: number;
  source: "situation" | "event" | "location" | "skill" | "rule";
  label: string;
  value: number;
  payload: BattleModifierPayload;
}

export interface BattleModifierPayload {
  kind: "modifier";
  sourceType: BattleModifierBreakdown["source"];
  sourceId: string;
  targetTag: string;
}

export interface ExternalSkillEffect {
  sourceCardDefinitionId: string;
  ownerPlayerId: string;
  skillId: string;
  combatModifiers?: CombatModifierRule[];
}

/** Optional on legacy signed results; real zero is distinct from missing evidence. */
export interface BattlePowerSubtotals {
  terrainBonus?: number;
  abilityModifier?: number;
  otherModifier?: number;
}
export interface BattleParticipantBreakdown extends BattlePowerSubtotals {
  terrainOmittedBy?: PublicImpactSource;
  playerId: string;
  basePower: number;
  totalModifier: number;
  effectivePower: number;
  modifiers: BattleModifierBreakdown[];
}

export interface ScheduledSituationState {
  round: number;
  cardId: string;
  minimumRemainingPlayers?: number;
  sharedManaReward?: number;
  battleModifiers?: CombatModifierRule[];
  notes?: string[];
}

export interface ScheduledEventDrawState {
  round: number;
  locationId: LocationId;
  eventCardId: string;
  victoryPoints?: number;
  battleModifiers?: CombatModifierRule[];
  notes?: string[];
}

export interface ContentRuntimeState {
  situations: ScheduledSituationState[];
  eventDraws: ScheduledEventDrawState[];
}

export interface BattleDeclarationState {
  battlefieldId: LocationId;
}

export interface BattleResultState {
  verdicts?: BattleVerdict[];
  battlefieldId: LocationId;
  winnerPlayerIds: string[];
  tied: boolean;
  excludedPlayerIds?: string[];
  /** Battle-local Presence Concealment defeats applied before winner/scoring settlement. */
  presenceConcealmentDefeatedPlayerIds?: string[];
  /** Participants who lost but whose battle-loss effects are suppressed for this result. */
  lossEffectSuppressedPlayerIds?: string[];
  winnerPlayerId: string | null;
  margin: number;
  vpReward: number;
  baseVpPerWinner?: number;
  eventVpPool?: number;
  /** Printed values of event cards actually included at battle reward calculation. Server-only. */
  battleEventPrintedVp?: number[];
  /** Effective physical event-card pool at scoring; server-only, excludes allocation and fallback. */
  battleEventEffectiveVp?: number;
  competitionVpPool?: number;
  vpAdjustments?: VpAdjustment[];
  /** Winners with a weaker individual attack sharing an effective attribute with an opponent attack. */
  strongerMatchingAttackWinnerIds?: string[];
  participantBreakdowns: BattleParticipantBreakdown[];
}

export interface ScoringReasonBreakdown {
  source: VpReasonSource | "elimination";
  label: string;
  value: number;
}

export interface PlayerScoringBreakdown {
  playerId: string;
  vpDelta: number;
  eliminated: boolean;
  eliminationOrder?: number;
  reasons: ScoringReasonBreakdown[];
}

export interface RuleOverrideState {
  occupancyLimitByLocation?: Partial<Record<LocationId, number | null>>;
  ignoreMovementLinkPlayerIds?: string[];
  reverseArrowMovementPlayerIds?: string[];
  ignoreOccupancyLimitPlayerIds?: string[];
  engagedPlayerIds?: string[];
  ignoreEngagementForMovementPlayerIds?: string[];
  mustDeployToBattlefieldPlayerIds?: string[];

  /** Typed Phase-3 game-start persistent rule overrides. Never an arbitrary string flag bag. */
  logicalDayByPlayer?: Record<string, number>;
  firstLogicalDayTotalPowerAdjustmentByPlayer?: Record<string, number>;
  nonClimaxSituationManaGainCapByPlayer?: Record<string, number>;
  movementLockedOwnActionCombatPlayerIds?: string[];
  roundTotalManaGainCapByPlayer?: Record<string, { regular: number; climax: number }>;
  lowerVpBattleTotalPowerAdjustmentByPlayer?: Record<string, number>;
  masterSkillPowerLockIfSituationForbidsByPlayer?: Record<string, { attribute: string; value: number }>;
  commandSpellPhaseOverrideByPlayer?: Record<string, PhaseName>;
  viewOpponentDiscardPlayerIds?: string[];
  extraAttackPlayAllowanceByManaByPlayer?: Record<string, { threshold: number; amount: number }>;
  viewFaceDownEventsPlayerIds?: string[];
  ignoreSituationPlayForbidAttributesByPlayer?: Record<string, string[]>;
  /** Current-round movement lock installed by a consumed Ruler Seal command. */
  rulerSealMovementLockRoundByPlayer?: Record<string, number>;
}

export interface GameState {
  /** Server-only. Absent on pre-ledger saves until their next round. */
  roundVpCredits?: {playerId:string; amount:number}[];
  abilityRuntime?: import('../ability/types').AbilityRuntime;
  /** 从者归属：servantCardId -> 持有者 playerId；null 表示无主。缺省时由会话 pairings 推导。 */
  servantOwnership?: Record<string, string | null>;
  id: string;
  players: PlayerState[];
  round: RoundState;
  map: MapDefinition;
  locationConfig: MatchLocationConfig;
  cards: CardInstance[];
  eventDeck?: string[];
  /** Server-only order; never send to participant or spectator projections. */
  lostbeltEventPile?: import('../core/alien-lostbelt-event-pile').LostbeltEventPile;
  /** Explicit physical event definitions currently outside the game. Duplicates represent multiple copies. */
  eventOutsideGame?: string[];
  /** Opening assignment only. Olive Branch transformations never create this record. */
  startingAlienGod?: {playerId:string; expandedBattleIds:string[]};
  situationDeck?: string[];
  situationDiscardPile?: string[];
  burnedSituationCardIds?: string[];
  currentSituationCardId?: string;
  currentSituationModifiers?: CombatModifierRule[];
  /** Additional active situation cards activated this round (e.g. Ashwatthama S2). */
  extraActiveSituationCardIds?: string[];
  extraSituationModifiers?: CombatModifierRule[];
  /** Current-round Hokusai 【颜色】 token attribute override on the active situation card. */
  currentSituationColorToken?: string;
  /** Current-round Hokusai 【颜色】 token attribute overrides keyed by extraActiveSituationCardIds entry. */
  extraSituationColorTokens?: Record<string, string>;
  eventPlacements: EventPlacementState[];
  /** Physical events removed by an ability, retained for later deck recycling. */
  eventDiscardPile?: EventDiscardState[];
  battleDeclarations?: BattleDeclarationState[];
  battleSkillEffects?: ExternalSkillEffect[];
  battleResults: BattleResultState[];
  contentRuntime?: ContentRuntimeState;
  scoringBreakdown?: PlayerScoringBreakdown[];
  ruleOverrides?: RuleOverrideState;
  effectStack: EffectStackItem[];
  log: GameLogEntry[];
}

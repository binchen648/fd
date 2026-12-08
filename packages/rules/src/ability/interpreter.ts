import { advanceSkillUseProtection, createSkillUseProtection, protectsFromSkillUse, readSkillUseProtectionDecision,
  type PendingSkillUseProtection, type SkillUseProtectionCommand } from './skill-use-protection';
import { BRADAMANTE_RING_CARD, isCurseGuard } from './loader';
import type { RulerSealBinding } from './types';
import { availableSkadiRunes, claimSkadiRuneUse, hasSkadiRuneUse, SKADI_RUNE_ACTION_COST, skadiRuneUnused } from './skadi-rune-use';
import { MORGAN_AVALON_ABILITY, MORGAN_AVALON_PAYMENT, MORGAN_ORDINARY_SEAL, morganAvalonActive, morganAvalonPaymentTarget, morganAvalonQualifyingAttack, morganAvalonSealQuote, recordMorganAvalonPayment } from './morgan-avalon-advance';
import { MORGAN_IDEAL_MARKER, MORGAN_IDEAL_RECEIPT, morganCurrentActivatedNoblePhantasms, morganIdealNativeSource, recordMorganResidualPhysicalPlay, writeMorganIdealRemoval } from './morgan-ideal-removals';
import { NITO_MAGIC_ABILITY, NITO_MAGIC_CARD, exactNitocrisMagic, NITO_FESTIVAL_ABILITY, nitocrisFestivalVp, nitocrisMode, NITO_RESTORE_ABILITY, NITO_RESTORE_TARGET, nitocrisRestorationRows } from './nitocris-egyptian-magic';
import { NITOCRIS_SKY_ABILITY, NITOCRIS_SKY_CARD, isExactNitocrisSkyAbility } from './nitocris-sky-immunity';
import { attachCarmillaNurseryRestartHistory, captureCarmillaNurseryRestartHistory, CARMILLA_BLOODBATH, CARMILLA_BLOODBATH_COST, buildCarmillaBloodbathWindow, isCarmillaBloodbathWindow, rememberCarmillaPresenceWitness, validCarmillaBloodbathWindow } from './carmilla-native-bloodbath';
import { CARMILLA_VAMPIRISM, CARMILLA_WINNER, isCarmillaVampirism, vampirismReceiptKey, vampirismTransferAmount, vampirismTrustedWinners } from './carmilla-vampirism';
import { canUseCommanderResidue, commanderResidueUsedKey, hasCommanderResidue, isCommanderResidueId } from './commander-combat-residue';
import { ORTLINDE_ACTION, hasActivatedOrtlindeMana, isOrtlindeManaAbility, isOrtlindeManaSource } from './ortlinde-action-mana';
import { THRUD, THRUD_CLOSE_IDS, THRUD_TERMINAL, isThrudTerminalAbility } from './thrud-terminal-close';
import { firstActivationStoredValueId, hasFirstActivationRoundInitializer, recordFirstActivationRound } from './first-activation-value';
import { containsReactionCounterPrivilegedNode, isAcceptedReactionCounterCapabilityAbility, isAcceptedReactionCounterPlayHandAbility,
  armReactionCounter, isAcceptedMovedSourceDoubleAbility, isAcceptedReactionCounterArmAbility,
  isAcceptedReactionCounterGainAbility, isAcceptedReactionCounterHalveAbility, isAcceptedReactionCounterMoveAbility,
  isAcceptedReactionCounterPlayTopAbility, reactionCounterValue, setReactionCounterValue, settleReactionCounterEvent, notifyReactionCounterCommandSealUse } from './reaction-counter-capability';
import { isManaGainForbiddenByActiveSourceLocationAura, isAcceptedSourceLocationBasicPowerAbility, isAcceptedSourceLocationManaGainForbidAbility,
  sourceLocationBasicAttackBasePowerMultiplier, SOURCE_LOCATION_BASE_POWER_ATTRIBUTES, type SourceLocationBasePowerAttribute } from './source-location-castle';
import { isAcceptedBattlePaidCostRefundAbility, grantedBasicDoubleRemoveAbility, isEventBattleOpponentAttackConstraint, isGainManaEqualSelectedPaidCostEffect, isGrantedBasicDoubleRemoveEffect, isSourceRevealedCondition, physicalCardWasRevealed } from './revealed-card-mechanics';
import { cardsCanPlayTogether, isActiveDefeatIgnoreAbility, isCrowdedTerminalCloseAbility, terminalBattleOpponentCount, frozenTerminalBattle } from './play-alone-defeat-residual';
import { addManaTransactionRoundPower, acceptedManaTransactionAbilityAtSource, containsManaTransactionPrivilegedNode, isAcceptedManaTransactionAbility, isAcceptedOpponentManaOverflowDefeatAbility, isAcceptedGrantSameLocationOpponentsManaAbility, isAcceptedLoseAllManaRoundPowerAbility, isAcceptedSelfManaOverflowPowerCloseAbility, GRANT_SAME_LOCATION_OPPONENTS_MANA_EFFECT, LOSE_ALL_MANA_ROUND_POWER_EFFECT } from './mana-transaction-capability';
import { containsDeckRecycleReplayGrowthPrivilegedNode, isAcceptedDeckRecycleReplayGrowthAbility, isAcceptedAutomaticRecycleKeepGainCounterAbility, isAcceptedSpendCounterIgnoreBattleLossAbility, isAcceptedDiscardBasicReplayCounterAbility, isAcceptedPhysicalCardReplayGrowthAbility, sourceReplayCostStep } from './deck-recycle-replay-growth-capability';
import { effectiveCardDefinition, dissolveTemporaryAttacks, temporaryCopySource, isClosedTemporarySource, isTemporaryContinuationAnchor, dissolvedTemporarySource, hasTemporaryCopyTarget, hasOnlyRoundHandVisibilityLifecycle } from './temporary-attacks';
import { isCloseActiveControlledCardRequirement, isRoundPlayBonusEffect, optionalRoundPlays } from './round-play-bonus';
import { hasEffectDefeat, immuneToEffectDefeat } from './effect-defeat';
import { HILDR_RECALL_ABILITY, HILDR_ZONE, hildrTargetId, hildrZone, isHildrRecallAbility, hildrRecallOptions, hildrRecallZones, isHildrRecallPhysicalTarget } from './hildr-exact-recall';
import {
  clearTemporaryServantConcealmentPrior, concealServantForRound, expireTemporaryServantConcealment, hasTemporaryServantConcealment,
  REVEAL_SELECTED_HAND_FOR_PRINTED_POWER, isAcceptedSelectedHandPowerAbility,
  isAcceptedRevealHandRoundPowerAbility, isRevealHandRoundPowerEffect, isSameLocationAbilityImmunity,
  isSourcePlayVpLossAbility, isTemporaryConcealmentAbility, REVEAL_HAND_ROUND_POWER_EFFECT, SOURCE_PLAY_VP_LOSS,
  TEMPORARY_SERVANT_CONCEALMENT,
} from './owner-self-mechanics';
import {
  CARD_PLAY_COMMAND_SEAL_COST_EFFECT, DEFEAT_ALL_ENGAGED_OPPONENTS_EFFECT, JOINT_OTHER_ATTACK_MODIFIER_EFFECT,
  cardPlayCommandSealCost, containsJointBattlefieldAttackPrivilegedNode, isAcceptedCardPlayCommandSealCostAbility,
  isAcceptedDefeatAllEngagedOpponentsAbility, isAcceptedJointBattlefieldAttackAbility, isAcceptedJointOtherAttackModifierAbility,
  isAcceptedSameBattlefieldTurnOrderAttackAbility, jointOtherAttackModifier, SAME_BATTLEFIELD_TURN_ORDER_ATTACK_EFFECT,
} from './joint-battlefield-attack-capability';
import {
  copyBattlefieldAttackOfferServerAuthority, isBattlefieldAttackOfferServerAuthorityConsistent,
  rememberBattlefieldAttackOfferStartAuthority, rememberBattlefieldAttackOfferParticipationAuthority,
  rememberBattlefieldAttackOfferProgressAuthority, rememberBattlefieldAttackOfferCompletedAuthority,
  retireBattlefieldAttackOfferAuthority, retireBattlefieldAttackOfferAuthorityBeforeRound,
} from './battlefield-attack-offer-authority';
import type { PendingBattlefieldAttackOfferTransaction } from './types';
import {
  RECALL_ACTIVE_DEFINITION_AND_JOIN_SOURCE_EFFECT,
  containsCommanderLifecyclePrivilegedNode,
  isAcceptedCommanderLifecyclePrivilegedAbility,
  isAcceptedDefinitionSetRelocationAbility,
  isAcceptedRecallActiveDefinitionJoinSourceAbility,
  isAcceptedRetriggerActiveDefinitionSetAbility,
  isDefinitionSetActiveCardCountAtLeastCondition,
} from './commander-card-lifecycle-capability';
import { BATTLE_LUCK_CLOSE_DRAW_PLAY_EFFECT, containsBattleLuckCloseDrawPlayNode, isAcceptedBattleLuckCloseDrawPlayAbility } from './divine-core-capability';
import {
  copyBattleCloseDrawPlayServerAuthority,
  rememberBattleCloseDrawImmediatePlayAuthority,
  rememberBattleCloseDrawPlayDrawAuthority,
  retireBattleCloseDrawPlayDrawAuthorityForTransaction,
  expireBattleCloseDrawPlayAuthorityBeforeRound,
} from './battle-close-draw-play-authority';
import type { PendingBattleCloseDrawPlayTransaction } from './types';
import { CHALDEAS_SWAP, maySwapMatchReveal } from './chaldeas-reveal';
import { handRevealContractIssue, isRevealedHandCard, matchesRevealedHandInstance, pendingRevealedHands, validHandRevealBindings, lastHandReveal } from './revealed-hand-play';
import { approvedAdvanceGroup, isApprovedAdvanceGroupEffect } from './advance-group-play';
import { withPhaseReplacement, replacementId, replacementLive, replacementWasUsed, actionEndTemplate, validPhaseTemplateState, phaseSourceActive } from './phase-replacement';
import { isActualLossPowerCandidate, lowerActualLossPower } from './actual-loss-power';
import { isAcceptedBattlefieldPlacement, supportsAnchoredLocationPlacement, supportsBattlefieldPlacement, supportsNetherworldPlacement } from './battlefield-placement';
import { isExactVpTransferCost } from './exact-vp-transfer';
import {releaseTerrain,occupiedTerrainSlots,normalizeTerrainState} from './terrain-state';
import {MEDUSA_BELLEROPHON_CARD,MEDUSA_BELLEROPHON_ABILITY,MEDUSA_BELLEROPHON_TARGET,MEDUSA_BELLEROPHON_EFFECT,isMedusaBellerophon} from './loader';
import { normalizeSquareAccelPlan } from './square-accel-contract';
import { normalizeSealPlan } from './seal-runtime-contract';
import type { GameState, PhaseName } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { LocationId } from '../schema/location';
import { canOccupyLocation, getEnabledLocations } from '../core/map-engine';
import { movePlayer } from '../core/movement';
import { ACTIVE_CARD_SOURCE_VALIDITY_POLICY_ID, evaluateCardSourceValidity, isActiveCardSource } from '../core/card-source-state';
import {
  isPrivateOptionalHandPlayInteractionCandidate, isPrivateOptionalHandPlayInteractionSemantic,
  isSameBattlefieldPrivateHandReturnInteractionCandidate, isSameBattlefieldPrivateHandReturnInteractionSemantic,
} from './interaction-gateway';
import { checkExtendedCondition, resolveExtendedEffect } from './extended-effects';
import { clearTransientCardTransformState, getEffectiveCardAttributes, isStoredCardValueId } from './card-instance-state';
import { isStoredModeGate } from './stored-mode-gate';
import { applyTimedGlobalResourceSuppression, expireTimedGlobalResourceSuppression, isAcceptedTimedGlobalResourceSuppression, isTimedGlobalResourceSuppressionValidForRestore, timedResourceSuppressed, TIMED_GLOBAL_RESOURCE_SUPPRESSION, commandSpellPhaseOverride, grantMana, grantMordredBurstLossRefund, isLocationResourceGainForbidden, manaGrantHasEffect, spendMana, ignoresSituationPlayForbid, installGameStartRuleOverride, installRulerSealMovementLock, isExactGameStartRuleOverrideEffect, movementLockedByPersistentRule, persistentExtraAttackAllowance, rulerSealMovementLocked, situationForbidsAttribute } from '../core/rule-overrides';
import { boundCardInfo } from './binding-cards';
import { cleanupStatuses, hasPlayerStatus, installStatus, statusesOf } from './status';
import { movementLockAt } from './movement-locks';

import { OKITA_HAORI, OKITA_HAORI_ABILITY, OKITA_WEAKNESS, isOkitaHaoriSchedule, isOkitaSincerityFlag, isOkitaWeaknessRules, ATALANTA_BOAR, ATALANTA_INDEPENDENT, ATALANTA_SERVANT, isAtalantaBoarResidual, GIL_BABYLON_ATTRIBUTES, GIL_BABYLON_CHOICE as BABYLON_CHOICE, isGilBabylonChoiceCost } from './loader';
import { ENKIDU_ENUMA, ENKIDU_ENUMA_OPTION, ENKIDU_ENUMA_COMPANION, ENKIDU_ENUMA_DOUBLE, ENKIDU_ENUMA_LOCK, isEnkiduEnuma } from './loader';
import { ENKIDU_ARMAMENT_CARD, ENKIDU_ARMAMENT_HAND, ENKIDU_ARMAMENT_STACK, ENKIDU_ARMAMENT_STACK_EFFECT, ENKIDU_ARMAMENT_DISCARD, ENKIDU_ARMAMENT_PREFIX, ENKIDU_ARMAMENT_DISCARD_EFFECT, isEnkiduArmamentDiscard, isEnkiduArmamentStack } from './loader';

import { SABER_EXCALIBUR, SABER_ARM_WIN, SABER_DECLARE_WIN, isSaberExcaliburVictoryRoute, ROBIN_BOW_CARD, ROBIN_BOW_POISON, ROBIN_BOW_EFFECT, isRobinPoisonBow, isRobinBowHiddenCost, MORDRED_HELM_PLAY, MORDRED_HELM_EFFECT, MORDRED_NP, isMordredHelmPlay, MORDRED_LOSS_REFUND, MORDRED_REFUND_EFFECT, isMordredLossRefund, BOUDICA_OATH_LOSS, isBoudicaOathLoss, BOUDICA_OATH_ADVANCE, BOUDICA_OATH_ARM, isBoudicaOathAdvance, ENKIDU_CHAINS_CARD, ENKIDU_CHAINS_ABILITY, ENKIDU_CHAINS_EFFECT, isEnkiduChains, SABER_WIND, isSaberWindHiddenCost, isExactWindKingStrengthRoute, SHUTEN_PAYOUT, SHUTEN_PLACE, SHUTEN_RETURN, SHUTEN_DELIRIUM, isShutenDelirium, isShutenBanquetAbility, SHUTEN_DECK_EFFECT, SHUTEN_SOURCE, isShutenDeckFraction, NERO_ORDER, NERO_ORDER_SOURCE, isNeroPreparationOrder, ARTHUR_EXCALIBUR, ARTHUR_GROWTH, ARTHUR_SKILLS, isArthurExcaliburGrowth, ENCOUNTER_DISCARD_POWER_EFFECT, ENCOUNTERED_OPPONENT_SELECTOR, isAcceptedEncounterDiscardPowerAbility, isNeroPrimordialFire, isAcceptedLocationManaTrigger, isAcceptedMovementForbidEdgesModifier, isAcceptedRoundActiveAttackPaidCostCombatPowerAbility, isAcceptedUsedPhaseAbilityConstraint, isBattleOpponentCountReward, isPostScoringAttackComparisonPenalty, STRONGER_MATCHING_ATTACK_WIN_CONDITION, isMovedThisRoundChoiceOptionGate, isManaThresholdChoiceOptionGate, declaredStoredCardValueIds, node, nodes, str, isAcceptedTerrainLayer, isAcceptedControllerSkillManaException, isAcceptedSourceBoundAggregate, isAcceptedSourceCardModifier, validManaCostAuraModifier } from './loader';
import { hostOperations } from './types';
import { isCardZoneCoreDirectActionRouteCandidate, isCardZoneCoreDirectActionSemantic } from './card-zone-result-binding';
export { isCardZoneCoreDirectActionRouteCandidate, isCardZoneCoreDirectActionSemantic } from './card-zone-result-binding';
import { isGameStartSkillProvisioningCandidate, isGameStartSkillProvisioningSemantic } from './game-start-skill-provisioning';
import { isSetupCreateToSkillCandidate, isSetupCreateToSkillSemantic } from './setup-create-to-skill';
import { hasRequiredAdditionalPlayMarker, isRequiredAdditionalPlayMarker } from './required-additional-play';
import {
  eligibleLeastBoundPlayerIds, isLeastBoundSelection, isRulerSealBindingCandidate, isRulerSealBindingSemantic,
  isRulerSealUseCandidate, isRulerSealUseSemantic, unspentRulerSealBindings,
} from './ruler-seal';
import { currentDeploymentBonus } from '../core/terrain-advantage';
import { eventRulePlacementByInstance, initializeEventRulePlacements, listEventRuleCandidates, moveEventRuleCandidate, moveEventRuleCandidates, type EventRuleZone } from './event-rule';
import { applyOuterGodLifeUse, isOuterGodLifeAbilityCandidate, isOuterGodLifeAbilitySemantic, settlePendingSourceCardReturns } from './outer-god-life';
import { classifyAcceptedSkillUseForbidModifier, definitionHasStructuralTrueNameRelease, isAcceptedStaticWhileActiveSkillUseForbidAbility } from './skill-use-forbid';
import { isBoudicaOpponentCloseForbidden, isCardCloseForbidden } from './card-close-forbid';
import { faceUpCardPlayLimitReached, recordCompletedFaceUpCardPlay } from './face-up-cards-per-round';
import { currentRoundCombatLossAbsent, isAcceptedCurrentRoundCombatLossAbsenceCondition } from './current-round-combat-loss-condition';
import { preEntryEngagedPlayerIds, isAcceptedPreEntryEngagementCondition, eventLocationEqualsController, isAcceptedEventLocationEqualsControllerCondition } from './event-location-equals-controller';
import { isAcceptedPreBattleDefeatAbility, isPreBattleDefeatCandidate, preBattleDefeatAttribute } from './pre-battle-defeat';
import {
  battleLossVpWinnerRewardAmounts,
  isAcceptedBattleLossVpWinnerRewardAbility,
  isBattleLossVpWinnerRewardCandidate,
  trustedBattleLossVpWinnerRewardFacts,
} from './battle-loss-vp-winner-reward';
import {
  CONTROLLER_DEFEATED_TRIGGER,
  controllerDefeatedVpRewardAmount,
  isAcceptedControllerDefeatedVpRewardAbility,
  isControllerDefeatedVpRewardCandidate,
  trustedControllerDefeatedFacts,
} from './controller-defeated-vp-reward';
import {
  COMBAT_OPPONENT_POWER_VP_REWARD_DIVISOR,
  isAcceptedCombatOpponentPowerVpRewardAbility,
  isCombatOpponentPowerVpRewardCandidate,
  trustedCombatOpponentPowerRewardFacts,
} from './combat-opponent-power-vp-reward';
import {
  isAcceptedOpponentCloseToOneAbility, selectsAttackToClose,
  isOpponentCloseToOneCandidate,
} from './opponent-close-to-one';
import {
  advanceOpponentCloseToOneServerAuthority,
  clearOpponentCloseToOneServerAuthority,
  copyOpponentCloseToOneServerAuthority,
  getOpponentCloseToOneServerAuthority,
  installOpponentCloseToOneServerAuthority,
} from './opponent-close-to-one-authority';
import {
  currentRoundCombatWinAbsent,
  isAcceptedCurrentRoundCombatWinAbsenceCondition,
  recordCurrentRoundCombatWinsFromBattleResult,
} from './current-round-combat-win-condition';
import {
  assignGameStartPlayerStatuses,
  gameStartPlayerStatusAssignments,
  isGameStartPlayerStatusAssignmentCandidate,
  isGameStartPlayerStatusAssignmentSemantic,
} from './game-start-player-status-assignment';
export { isGameStartSkillProvisioningSemantic } from './game-start-skill-provisioning';
export { isSetupCreateToSkillSemantic } from './setup-create-to-skill';
import {
  DataFlowValidationError,
  isArthurServantRevealForbidden,
  normalizeResolutionDataFlowNodes,
  resolutionTargetZones,
  executeResolution,
  ResolutionRuntimeError,
  isResultBindingProductionBridgeRouteCandidate,
  isResultBindingProductionBridgeSemantic,
  type KnownEffectResult,
} from './resolution-dataflow';
import type {
  AbilityCommand, AbilityDefinitionPack, AbilityEvent, AbilityPlayerView, AbilityRuntime, AuthoringAbility, AuthoringCard,
  BattleResult, BattleResultData, CalculationLine, CardPlayClassification, CardRuntimeState, DispatchResult, EffectContext, EffectResultBinding, ExecutableCardDefinition,
  LegalAction, OngoingEffect, PendingDecision, PendingOpponentCloseToOne, RuleNode, TriggeredAbility,

  AbilityInteractionClassification,
  PlayCardAction,
  BattleCloseDrawPlayReward, PlayerId, RevealedHandCard,
  ActionTurnState, ActionTurnProgress,
  CardPlayLifecycleState, AbilityUsageLifecycleState, ProjectedAbilityState,
  ProjectedExposedCardEntry,
  ProjectedToken, ProjectedResidualMeta, ResidualBindingTarget,
  DerivedReferenceCardView,
} from './types';

const shutenBattleStart = new WeakSet<GameState>();
const roundEndDispatchInProgress = new WeakSet<GameState>();

class RuleRejection extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

export function isUninitializedCardValue(error: unknown): boolean {
  return error instanceof RuleRejection && error.code === 'uninitialized_card_value';
}
function reject(code: string, message: string): never { throw new RuleRejection(code, message); }
function runtime(s: GameState): AbilityRuntime {
  if (!s.abilityRuntime) reject('not_initialized', 'Ability runtime is not initialized');
  return s.abilityRuntime;
}
function modeState(s: GameState): Record<string, any> {
  const carrier = s as unknown as { modeState?: Record<string, any> };
  carrier.modeState ??= {};
  return carrier.modeState;
}
type NeroRoundOrder={round:number; playerId:string; sourceId:string; position:'first'|'last'};
function readNeroRoundOrder(s:GameState):NeroRoundOrder|undefined {
  return (s as GameState & {modeState?:{neroRoundOrder?:NeroRoundOrder}}).modeState?.neroRoundOrder;
}
export function orderedRoundPlayers(s:GameState, includeInactive=false) {
  const starter=s.round.startingSeat ?? 1;
  const ordered=s.players.slice().sort((a,b)=>Number(a.seat<starter)-Number(b.seat<starter) || a.seat-b.seat);
  const move=readNeroRoundOrder(s);
  if (move?.round===s.round.roundNumber && !['round_start','preparation'].includes(s.round.activePhase)) {
    const index=ordered.findIndex(p=>p.id===move.playerId);
    if(index>=0) {
      const shifted=ordered.splice(index,1)[0]!;
      if(move.position==='first') ordered.unshift(shifted); else ordered.push(shifted);
    }
  }
  return includeInactive ? ordered : ordered.filter(p=>p.status==='active');
}
export function clearPriorNeroRoundOrder(s:GameState, round:number):void {
  const move=readNeroRoundOrder(s);
  if (move && move.round<round) delete modeState(s).neroRoundOrder;
}
function stagedAttacks(s: GameState): Record<string, PlayCardAction[]> {
  const store = modeState(s);
  store.stagedAttacks ??= {};
  return store.stagedAttacks;
}
/** Session-owned continuation, carried by the existing authenticated state envelope. */
export function initializeActionTurns(s: GameState): void {
  modeState(s).actionTurns = { version: 1, round: s.round.roundNumber, byPlayer: {} } satisfies ActionTurnState;
}
export function actionTurnProgress(s: GameState, playerId: string): ActionTurnProgress | undefined {
  const turns = modeState(s).actionTurns as ActionTurnState | undefined;
  if (!turns) return undefined;
  return turns.round === s.round.roundNumber && turns.byPlayer[playerId]
    ? { ...turns.byPlayer[playerId]! } : { movement: 'pending', regularPlay: 'pending' };
}
function writeActionTurn(s: GameState, playerId: string, progress: ActionTurnProgress): void {
  const turns = modeState(s).actionTurns as ActionTurnState;
  if (turns.round !== s.round.roundNumber) { turns.round = s.round.roundNumber; turns.byPlayer = {}; }
  turns.byPlayer[playerId] = progress;
}
function regularTurn(s: GameState, playerId: string): ActionTurnProgress | undefined {
  return s.round.activePhase === 'action' ? actionTurnProgress(s, playerId) : undefined;
}
function normalMovementResult(s: GameState, playerId: string, locationId: string) {
  const from = player(s, playerId).locationId;
  const locked = lockedBattlefieldIdsForMovement(s, playerId);
  if (from && locked.has(from) || locked.has(locationId) || isMovementEdgeForbidden(s, playerId, from, locationId) || from === locationId || (modeState(s).closedLocations as string[] | undefined)?.includes(locationId) ||
      s.battleResults.some(result => result.battlefieldId === locationId)) return undefined;
  return movePlayer(s, { playerId, to: locationId as LocationId, movementKind: 'normal' });
}
/** Read-only view used by projections and legal-action previews: must not mutate the state. */
function peekStagedAttacks(s: GameState): Record<string, PlayCardAction[]> {
  const store = (s as unknown as { modeState?: { stagedAttacks?: Record<string, PlayCardAction[]> } }).modeState;
  return store?.stagedAttacks ?? {};

}
function pushModeDirective(s: GameState, entry: Record<string, unknown>): void {
  const store = modeState(s);
  store.masterDirectives ??= [];
  store.masterDirectives.push({ round: s.round.roundNumber, ...entry });
}
function player(s: GameState, id: string) {
  const p = s.players.find(p => p.id === id); if (!p) reject('invalid_player', 'Unknown player'); return p;
}
function card(s: GameState, id: string): CardInstance {
  const c = s.cards.find(c => c.instanceId === id); if (!c) reject('illegal_action', 'Card is not available'); return c;
}
function enkiduStackZone(sourceId:string):string { return 'enkidu-stack:'+sourceId; }
function enkiduStackContents(s:GameState,source:CardInstance):CardInstance[] {
 return s.cards.filter(c=>c.zone===enkiduStackZone(source.instanceId) &&
   c.ownerPlayerId===source.ownerPlayerId && c.controllerPlayerId===source.controllerPlayerId &&
   runtime(s).pack.cards[c.definitionId]?.cardType==='basic_attack').reverse();
}
function enkiduPrefixCandidates(s:GameState,sourceId:string,a:AuthoringAbility|undefined):string[] {
 const source=card(s,sourceId), p=player(s,source.controllerPlayerId);
 if(!a || !isEnkiduArmamentDiscard(a,source.definitionId) || p.servantCardId!=='servant.enkidu' ||
    p.id!==source.ownerPlayerId || phase(s)!=='action' || runtime(s).preventEffects ||
    !['hand','skill','attack_area','field'].includes(source.zone) || runtime(s).cardState[sourceId]?.faceDown) return [];
 return enkiduStackContents(s,source).map(c=>c.instanceId);
}
function enkiduArmamentDefinition(s:GameState, source:CardInstance, original:AuthoringCard|undefined):AuthoringCard|undefined {
 if (original?.id!==ENKIDU_ARMAMENT_CARD || !original.abilities.some(a=>isEnkiduArmamentStack(a,original.id)) ||
     !['skill','attack_area','field'].includes(source.zone) || source.controllerPlayerId!==source.ownerPlayerId ||
     runtime(s).cardState[source.instanceId]?.faceDown) return original;
 let physical:CardInstance|undefined;
 for (let i=s.cards.length-1;i>=0;i--) {
   const c=s.cards[i]!;
   if(c.zone===enkiduStackZone(source.instanceId) && c.ownerPlayerId===source.ownerPlayerId &&
      c.controllerPlayerId===source.controllerPlayerId && runtime(s).pack.cards[c.definitionId]?.cardType==='basic_attack') {physical=c;break;}
 }
 const top = physical ? runtime(s).pack.cards[physical.definitionId] : undefined;
 if(!top) return original;
 return {...original,cardFace:{...original.cardFace,basePower:top.cardFace.basePower,cost:top.cardFace.cost,attributes:top.cardFace.attributes},
   abilities:[...original.abilities,...top.abilities.filter(a=>!original.abilities.some(intrinsic=>intrinsic.id===a.id))]};
}
function enkiduStackCandidates(s:GameState, sourceId:string, a:AuthoringAbility|undefined):string[] {
 const source=card(s,sourceId), p=player(s,source.controllerPlayerId);
 if(!a || !isEnkiduArmamentStack(a,source.definitionId) || p.servantCardId!=='servant.enkidu' ||
     p.id!==source.ownerPlayerId || phase(s)!=='action' || runtime(s).preventEffects || !active(s,sourceId) ||
     source.zone!=='attack_area' || runtime(s).cardState[sourceId]?.faceDown) return [];
 return s.cards.filter(c=>c.instanceId!==sourceId && c.zone==='hand' && c.ownerPlayerId===p.id && c.controllerPlayerId===p.id &&
   runtime(s).pack.cards[c.definitionId]?.cardType==='basic_attack' && !runtime(s).cardState[c.instanceId]?.temporaryAttack).map(c=>c.instanceId);
}
function definition(s: GameState, id: string, knownPhysical?: CardInstance): AuthoringCard | undefined {
  const physical = knownPhysical ?? s.cards.find(candidate => candidate.instanceId === id);
  if (physical) {
    const base = runtime(s).cardState[id]?.temporaryAttack
      ? effectiveCardDefinition(s, id)
      : runtime(s).pack.cards[physical.definitionId];
    return withPhaseReplacement(s, id, enkiduArmamentDefinition(s, physical, base));
  }
  const eventPlacement = eventRulePlacementByInstance(s, id);
  return eventPlacement ? runtime(s).pack.eventRules?.[eventPlacement.eventCardId] : undefined;
}
function availableCardAbilities(s: GameState, sourceId: string, activeGrantsOnly = false): AuthoringAbility[] {
  const authored = definition(s, sourceId)?.abilities ?? [];
  const granted = !activeGrantsOnly || active(s, sourceId)
    ? grantedBasicDoubleRemoveAbility(s, sourceId) : undefined;
  return granted ? [...authored, granted] : authored;
}
function abilityDefinition(s: GameState, source: string, abilityId: string): AuthoringAbility {
  const a = availableCardAbilities(s, source).find(a => a.id === abilityId);
  if (!a) reject('illegal_action', 'Ability is not available'); return a;
}
function nextId(s: GameState, label: string): string { return `${label}-${++runtime(s).sequence}`; }
function active(s: GameState, id: string): boolean {
  card(s, id);
  return isActiveCardSource(s, id);
}
function phase(s: GameState): string { return s.round.activePhase === 'battle' ? 'combat' : s.round.activePhase; }
function isAttack(d: AuthoringCard | undefined): boolean {
  return !!d && d.playTiming.mode !== 'ability_only' && ['servant_skill', 'servant_deck_card', 'servant_attack', 'basic_attack', 'master_deck_card'].includes(d.cardType);
}
function legacyCardPlayClassification(d: AuthoringCard | undefined): CardPlayClassification {
  if (d?.playTiming.mode === 'ability_only') return { playKind: 'ability_only', destinationZone: 'field' };
  if (!d) return { playKind: 'support', destinationZone: 'field' };
  const attributes = d.cardFace.attributes;
  const hasPowerFormula = typeof d.cardFace.basePower === 'object' && d.cardFace.basePower !== null;
  const hasOnPlayResidual = d.abilities.some(a => a.kind === 'residual' && a.activation.trigger === 'on_card_played');
  const attack = ['servant_deck_card', 'servant_attack', 'basic_attack', 'master_deck_card'].includes(d.cardType) ||
    hasOnPlayResidual ||
    ((Number(d.cardFace.basePower ?? 0) > 0 || hasPowerFormula) && Array.isArray(attributes) && attributes.length > 0) ||
    d.abilities.some(a => a.effects.some(effect => effect.type === 'append_only_rule'));
  return attack ? { playKind: 'attack', destinationZone: 'attack_area' } : { playKind: 'support', destinationZone: 'field' };
}
/** Stable play classification. Card type, rather than power or effects, owns destination semantics. */
export function classifyCardPlay(d: AuthoringCard | undefined): CardPlayClassification {
  if(d?.id===ENKIDU_ARMAMENT_CARD && d.abilities.some(a=>isEnkiduArmamentStack(a,d.id))) return {playKind:'attack',destinationZone:'attack_area'};
  if (d?.playTiming.mode === 'ability_only') return { playKind: 'ability_only', destinationZone: 'field' };
  if (hasRequiredAdditionalPlayMarker(d)) return { playKind: 'attack', destinationZone: 'attack_area' };
  if (d && 'playKind' in d && 'destinationZone' in d) {
    return {
      playKind: d.playKind as CardPlayClassification['playKind'],
      destinationZone: d.destinationZone as CardPlayClassification['destinationZone'],
    };
  }
  const attack = !!d && ['servant_skill', 'servant_deck_card', 'servant_attack', 'basic_attack', 'master_deck_card'].includes(d.cardType);
  return attack ? { playKind: 'attack', destinationZone: 'attack_area' } : { playKind: 'support', destinationZone: 'field' };
}
function cardPlayClassification(s: GameState, sourceId: string): CardPlayClassification {
  const d = definition(s, sourceId);
  return runtime(s).playRulesVersion === 'legacy-v0' ? legacyCardPlayClassification(d) : classifyCardPlay(d);
}
function entersAttackArea(s: GameState, sourceId: string): boolean {
  return cardPlayClassification(s, sourceId).playKind === 'attack';
}
function isCommandSpellCard(s: GameState, sourceId: string): boolean {
  return definition(s, sourceId)?.cardType === 'command_spell';
}
const SASAKI_TRIPLE_BLADE = 'servant.sasaki.skill.sc-sasaki-3';
const SASAKI_TRIPLE_BLADE_ABILITY = 'sc-sasaki-3.triple-blade';
const SASAKI_AGILITY = '\u8fc5\u6377';

const SASAKI_SILENCE = 'servant.sasaki.skill.sc-sasaki-2';
const SASAKI_SILENCE_ABILITY = 'sc-sasaki-2.same-battlefield-silence';
const SASAKI_SILENCE_TEXT = "行动阶段：与你位于同一战场的对手无法使用【行动阶段】和【战斗阶段】能力。（令咒为行动阶段能力）";
const SASAKI_TRIPLE_BLADE_TEXT = "你可于打出2张迅捷攻击时追加打出此牌。\n燕返·若【一之太刀】和【二之太刀】同时位于战场时，则【真名解放】并合计威力+3。";

function isSasakiSilenceAbility(a: AuthoringAbility): boolean {
  return a.id === SASAKI_SILENCE_ABILITY && a.kind === 'phase_action' && a.execution.mode === 'automatic' &&
    a.printedClause === SASAKI_SILENCE_TEXT &&
    a.activation.phase === 'action' && a.activation.opens === 'controller_action_window' &&
    a.activation.requiresSourceState === 'active' && Object.keys(a.activation).length === 3 &&
    a.lifecycle.duration === 'this_round' && Object.keys(a.lifecycle).length === 1 &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length &&
    !a.effects.length && !a.ruleModifiers.length && !a.bindings?.length &&
    !Object.keys(a.limit).length && !Object.keys(a.visibility).length &&
    (!Object.keys(a.responseWindow).length || (Object.keys(a.responseWindow).length === 2 &&
      a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window'));
}

function sasakiSilenceSource(s: GameState, sourceId: string, controllerId: string): boolean {
  const physical = s.cards.find(c => c.instanceId === sourceId);
  const d = physical && definition(s, sourceId, physical);
  return !!physical && physical.controllerPlayerId === controllerId && physical.definitionId === SASAKI_SILENCE &&
    d?.id === SASAKI_SILENCE && d.cardType === 'servant_skill' && 'ownerId' in d && d.ownerId === 'servant.sasaki' &&
    d.cardFace.cost === 3 && d.cardFace.basePower === 5 && Array.isArray(d.cardFace.attributes) &&
    d.cardFace.attributes.length === 1 && d.cardFace.attributes[0] === SASAKI_AGILITY &&
    d.abilities.length === 1 && !!d.abilities[0] && isSasakiSilenceAbility(d.abilities[0]) &&
    runtime(s).cardState[sourceId]?.faceDown !== true && active(s, sourceId);
}

function phaseAbilityUseKey(s: GameState, sourceId: string, abilityId: string): string {
  // A stolen attack has a fresh use for its new controller (§11.8).
  return abilityId === SASAKI_SILENCE_ABILITY ? sourceId + ':' + abilityId + ':' + card(s, sourceId).controllerPlayerId : sourceId + ':' + abilityId;
}

function sasakiSilenceDenies(s: GameState, controllerId: string, sourceId: string, ability: AuthoringAbility): boolean {
  // Count use of the seal, not spending a seal as another card's payment; an
  // explicit phase label identifies a phase ability, not its incidental event timing.
  const interaction = classifyAbilityInteraction(ability);
  const isRestrictedPhase = interaction.kind === 'phase_activation' &&
    (interaction.phase === 'action' || interaction.phase === 'combat');
  if (!isRestrictedPhase && !isCommandSpellCard(s, sourceId)) return false;
  const target = player(s, controllerId);
  return runtime(s).ongoingEffects.some(receipt => {
    if (receipt.abilityId !== SASAKI_SILENCE_ABILITY || receipt.controllerId === controllerId ||
        receipt.duration !== 'this_round' || receipt.startRound !== s.round.roundNumber ||
        receipt.expiresAtRound !== receipt.startRound + 1) return false;
    const owner = player(s, receipt.controllerId);
    return owner.status === 'active' && sameBattlefield(s, owner.locationId, target.locationId) &&
      !isClosedBattlefield(s, owner.locationId) && sasakiSilenceSource(s, receipt.sourceCardId, owner.id);
  });
}

function isNativeSasakiTripleBlade(s: GameState, playerId: string, sourceId: string): boolean {
  const source = s.cards.find(c => c.instanceId === sourceId);
  const d = definition(s, sourceId);
  const marker = d?.abilities[0];
  return player(s, playerId).servantCardId === 'servant.sasaki' &&
    source?.ownerPlayerId === playerId && source.controllerPlayerId === playerId &&
    source.generatedBy === undefined && runtime(s).cardState[sourceId]?.temporaryAttack === undefined &&
    d?.id === SASAKI_TRIPLE_BLADE && d.cardType === 'servant_skill' && d.additionalPlay !== true &&
    d.playTiming.phase === 'action' && d.playTiming.window === 'controller_play_card_window' &&
    d.cardFace.cost === 2 && d.cardFace.basePower === 3 && Array.isArray(d.cardFace.attributes) &&
    d.cardFace.attributes.length === 1 && d.cardFace.attributes[0] === SASAKI_AGILITY &&
    d.abilities.length === 1 && marker?.id === SASAKI_TRIPLE_BLADE_ABILITY &&
    marker.printedClause === SASAKI_TRIPLE_BLADE_TEXT && !marker.bindings?.length && isRequiredAdditionalPlayMarker(marker);
}

function sasakiAppendBatchAllowed(s: GameState, playerId: string, choices: readonly PlayCardAction[]): boolean {
  const triple = choices.filter(c => definition(s, c.cardInstanceId)?.id === SASAKI_TRIPLE_BLADE);
  if (!triple.length) return true;
  if (triple.length !== 1 || choices.length !== 3 || triple[0]!.faceDown ||
      new Set(choices.map(c => c.cardInstanceId)).size !== 3 ||
      !isNativeSasakiTripleBlade(s, playerId, triple[0]!.cardInstanceId)) return false;
  return choices.filter(c => c !== triple[0]).every(c => {
    const companion = s.cards.find(entry => entry.instanceId === c.cardInstanceId);
    return !c.faceDown && companion?.ownerPlayerId === playerId && companion.controllerPlayerId === playerId &&
      ['hand', 'skill'].includes(companion.zone) && entersAttackArea(s, c.cardInstanceId) &&
      getEffectiveCardAttributes(s, c.cardInstanceId).includes(SASAKI_AGILITY);
  });
}

function settleSasakiTripleBlade(s: GameState, playerId: string, sourceId: string): void {
  if (!isNativeSasakiTripleBlade(s, playerId, sourceId) || !active(s, sourceId) ||
      !isBattlefield(s, player(s, playerId).locationId)) return;
  const r = runtime(s);
  const nativeActive = (definitionId: string) => s.cards.filter(c => c.definitionId === definitionId &&
    c.ownerPlayerId === playerId && c.controllerPlayerId === playerId && c.generatedBy === undefined &&
    c.zone === 'attack_area' && active(s, c.instanceId) && !r.cardState[c.instanceId]?.faceDown &&
    r.cardState[c.instanceId]?.temporaryAttack === undefined && definition(s, c.instanceId)?.cardType === 'servant_skill').length === 1;
  if (!nativeActive('servant.sasaki.skill.sc-sasaki-1') || !nativeActive('servant.sasaki.skill.sc-sasaki-2')) return;
  if (r.ongoingEffects.some(effect => effect.sourceCardId === sourceId && effect.abilityId === SASAKI_TRIPLE_BLADE_ABILITY &&
      effect.startRound === s.round.roundNumber)) return;
  r.ongoingEffects.push({
    id: nextId(s, 'sasaki-triple-blade'), sourceCardId: sourceId, abilityId: SASAKI_TRIPLE_BLADE_ABILITY, controllerId: playerId,
    starts: 'immediate', duration: 'this_round', startRound: s.round.roundNumber, expiresAtRound: s.round.roundNumber + 1,
    cleanup: '', sourceMustRemainActive: false, publicZones: [],
    ruleModifiers: [{ sourceCardId: sourceId, controllerId: playerId, definition: {
      id: 'battle_total_power', operation: 'add', rule: 'battle.totalPower', scope: { subject: 'controller' }, value: 3,
    } }],
  });
  reveal(s, playerId);
}

function isRequiredAdditionalPlayCard(s: GameState, sourceId: string): boolean {
  return hasRequiredAdditionalPlayMarker(definition(s, sourceId));
}
function isOptionalAdditionalPlayCard(s: GameState, sourceId: string): boolean {
  const played=definition(s,sourceId);

  return played?.additionalPlay === true;
}
function isExemptFromAttackPlayLimit(s: GameState, sourceId: string): boolean {
  return isRequiredAdditionalPlayCard(s, sourceId) || isOptionalAdditionalPlayCard(s, sourceId);
}
function legacyAttackAreaCardsPlayedThisRound(s: GameState, playerId: string): number {
  return s.cards.filter(c =>
    c.controllerPlayerId === playerId &&
    c.zone === 'attack_area' &&
    runtime(s).cardState[c.instanceId]?.playedRound === s.round.roundNumber &&
    !isExemptFromAttackPlayLimit(s, c.instanceId)).length;
}
function attacksDeclaredThisRound(s: GameState, playerId: string): number {
  const r = runtime(s);
  if (r.playRulesVersion === 'legacy-v0') return legacyAttackAreaCardsPlayedThisRound(s, playerId);
  return r.playCounters?.round === s.round.roundNumber ? r.playCounters.attacksDeclaredByPlayer[playerId] ?? 0 : 0;
}
function extraAttackPlayAllowance(s: GameState, playerId: string): number {
  const entries = modeState(s).extraAttackPlaysThisRound;
  if (!entries || typeof entries !== 'object') return 0;
  const value = (entries as Record<string, unknown>)[playerId];
  return Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : 0;
}
function attackPlayAllowance(s: GameState, playerId: string): number {
  const normalAttackCount = runtime(s).playRulesVersion === 'legacy-v0' ? 1 : 2;
  return normalAttackCount + extraAttackPlayAllowance(s, playerId) + persistentExtraAttackAllowance(s, playerId) + optionalRoundPlays(s, playerId);
}
function attackPlayLimitReached(s: GameState, playerId: string, sourceId: string, ignoreStaged = false): boolean {
  if (!entersAttackArea(s, sourceId) || isExemptFromAttackPlayLimit(s, sourceId)) return false;
  const staged = ignoreStaged ? 0 : (peekStagedAttacks(s)[playerId] ?? []).filter(choice =>
    entersAttackArea(s, choice.cardInstanceId) && !isExemptFromAttackPlayLimit(s, choice.cardInstanceId)).length;

  return attacksDeclaredThisRound(s, playerId) + staged >= attackPlayAllowance(s, playerId);
}
function expectedPhaseWindow(abilityPhase: string): string | undefined {
  if (abilityPhase === 'combat') return 'controller_combat_action_window';
  if (abilityPhase === 'preparation' || abilityPhase === 'advance' || abilityPhase === 'action') return 'controller_action_window';
  return undefined;
}
function phaseClassification(abilityPhase: string): Pick<AbilityInteractionClassification, 'phase'> {
  return abilityPhase === 'preparation' || abilityPhase === 'advance' || abilityPhase === 'action' || abilityPhase === 'combat' ? { phase: abilityPhase } : {};
}
export function classifyAbilityInteraction(a: AuthoringAbility): AbilityInteractionClassification {
  const activation = node(a.activation);
  const response = node(a.responseWindow);
  const abilityPhase = str(activation.phase);
  const opens = str(activation.opens);
  const trigger = str(activation.trigger);
  const executionMode = str(a.execution?.mode || 'automatic');
  const phasePart = phaseClassification(abilityPhase);
  if (executionMode !== 'automatic') {
    return { kind: executionMode === 'host_adjudicated' ? 'host_directive' : 'unsupported', ...phasePart, window: opens, trigger, reason: executionMode };
  }
  if (a.kind === 'phase_action') {
    const expected = expectedPhaseWindow(abilityPhase);
    if (!expected) return { kind: 'unsupported', window: opens, reason: 'phase_action_missing_or_unknown_phase' };
    if (opens !== expected) return { kind: 'unsupported', ...phasePart, window: opens, reason: 'phase_action_window_mismatch' };
    return { kind: 'phase_activation', ...phasePart, window: opens, commandType: 'activate_ability' };
  }
  if (a.kind === 'passive' && abilityPhase) {
    const expected = expectedPhaseWindow(abilityPhase);
    if (!expected) return { kind: 'unsupported', window: opens, reason: 'passive_phase_missing_or_unknown_phase' };
    if (opens && opens !== expected) return { kind: 'unsupported', ...phasePart, window: opens, reason: 'passive_phase_window_mismatch' };
    return { kind: 'phase_activation', ...phasePart, window: opens || expected, commandType: 'activate_ability' };
  }
  if (a.kind === 'passive' && trigger && trigger !== 'while_active' && trigger !== 'when_play_requirements_checked') {
    return { kind: 'response_window', ...phasePart, window: str(response.opens) || trigger, trigger, commandType: 'resolve_response' };
  }
  if (a.kind === 'optional_trigger' || a.kind === 'response') {
    return { kind: 'response_window', ...phasePart, window: str(response.opens) || opens, trigger, commandType: 'resolve_response' };
  }
  if (a.kind === 'forced_trigger') return { kind: 'automatic_trigger', ...phasePart, window: opens, trigger };
  if (['passive', 'residual', 'declaration_reveal', 'conditional_reveal', 'continuous_formula'].includes(a.kind)) {
    return { kind: 'automatic_rule', ...phasePart, window: opens, trigger };
  }
  return { kind: 'unsupported', ...phasePart, window: opens, trigger, reason: `unknown_kind:${a.kind}` };
}
function isBattlefield(s: GameState, locationId: string | undefined): boolean {
  return !!locationId && getEnabledLocations(s.map, s.locationConfig).some(l => l.id === locationId && l.tags.includes('battlefield'));
}
function isClosedBattlefield(s: GameState, locationId: string | undefined): boolean {
  const closed = (s as GameState & { modeState?: { closedLocations?: string[] } }).modeState?.closedLocations;
  return !!locationId && closed?.includes(locationId) === true;
}
function sameBattlefield(s: GameState, a: string | undefined, b: string | undefined): boolean {
  return !!a && a === b && isBattlefield(s, a);
}
function context(s: GameState, sourceCardId: string, abilityId: string, event?: AbilityEvent): EffectContext {
  const physical = s.cards.find((candidate) => candidate.instanceId === sourceCardId);
  if (physical) {
    const ctx: EffectContext = { sourceCardId, abilityId, controllerId: physical.controllerPlayerId, variables: {}, selections: {}, ...(event ? { event } : {}) };
    const guard=event?.curseGuardPlayProtection;
    if (guard && event?.sourceCardId===sourceCardId && event.playerId===physical.controllerPlayerId &&
        guard.round===s.round.roundNumber && guard.abilityIds.includes(abilityId)) {
      const use={id:guard.useId,round:guard.round,sourceCardId,abilityId,controllerId:physical.controllerPlayerId};
      ctx.skillUse=use;
      ctx.skillUseProtection={use,recipientIds:guard.recipientIds};
    }
    return ctx;
  }
  const placement = eventRulePlacementByInstance(s, sourceCardId);
  if (!placement) reject('illegal_action', 'Ability source is not available');
  const ability = abilityDefinition(s, sourceCardId, abilityId);
  const controllerSource = str(ability.activation.eventController);
  const controllerId = controllerSource === 'placement_controller' ? placement.ruleControllerPlayerId :
    controllerSource === 'event_player' ? event?.playerId : undefined;
  if (!controllerId || !s.players.some((candidate) => candidate.id === controllerId)) {
    reject('invalid_event', 'Event rule requires a valid structural controller context');
  }
  return { sourceCardId, abilityId, controllerId, variables: {}, selections: {}, ...(event ? { event } : {}),
    eventSource: { ruleInstanceId: sourceCardId, definitionId: placement.eventCardId, locationId: placement.locationId } };
}
export function initializeAbilityRuntime(s: GameState, pack: AbilityDefinitionPack, options: { seed?: number; roomMode?: 'standard' | 'development'; playRulesVersion?: 'legacy-v0' | 'explicit-v1' } = {}): void {
  if (s.abilityRuntime) reject('already_initialized', 'Ability runtime already exists');
  s.abilityRuntime = { pack: structuredClone(pack), revision: 0, sequence: 0, randomState: (options.seed ?? 1) >>> 0 || 1,
    cardState: {}, playerStatusKeysByPlayer: {}, ongoingEffects: [], lifecycleTransitions: [], responseWindows: [], pendingDelayedActivations: [], pendingPresenceConcealmentDefeats: [], pendingPreBattleDefeats: [], pendingPostBattleEvents: [], trustedBattleResultSnapshots: {},
    eventRuleZoneRevision: 0, rulerSealBindings: [], rulerSealBindingHistory: {}, pendingRulerSealRewards: [],
    roundTotalPowerAdjustments: { round: s.round.roundNumber, byPlayer: {} }, pendingSourceCardReturns: [],
    usedAbilities: {}, processedEvents: [], revealedServants: [],
    events: [], calculations: [], preventEffects: false, manaCaps: {}, manaGainBlocked: [], hostRequests: [], roomMode: options.roomMode ?? 'standard',
    abilityUsage: {}, noblePhantasmCostsThisRound: {}, consecutivePlayRounds: {},
    movementDistanceThisRound: {}, battlefieldsPassedOrStayedThisRound: {},
    manaGainedThisRound: { round: s.round.roundNumber, byPlayer: {} },
    playersMovedThisRound: [],

    playRulesVersion: options.playRulesVersion ?? 'explicit-v1',
    playCounters: { round: s.round.roundNumber, cardsPlayedByPlayer: {}, faceUpCardsPlayedByPlayer: {}, attacksDeclaredByPlayer: {} },
    cardExposureLedger: [] };
  if (s.players.some(p=>p.servantCardId==='servant.shuten') &&
      pack.cards[SHUTEN_SOURCE]?.abilities.some(a=>isShutenDeckFraction(a,SHUTEN_SOURCE))) {
    modeState(s).shutenStartingDeckSizes=Object.fromEntries(s.players.map(p=>[p.id,
      s.cards.filter(c=>c.ownerPlayerId===p.id && c.zone==='deck').length]));
  }
  // Setup sources are already present in the initial card state, so give only
  // this semantic family an explicit canonical runtime state before game_start.
  // This lets the setup preflight distinguish a valid source from a deleted or
  // malformed card-state record without changing unrelated card initialization.
  for (const instance of s.cards) {
    const definition = pack.cards[instance.definitionId];
    if (!definition?.abilities.some(isSetupCreateToSkillCandidate)) continue;
    s.abilityRuntime.cardState[instance.instanceId] = {
      active: false,
      faceDown: false,
      playedRound: s.round.roundNumber,
    };
  }
  initializeEventRulePlacements(s, pack);
}
export function createBattleResult(data: BattleResultData): BattleResult {
  const winners = [...new Set(data.winners)]; const loserIds = [...new Set(data.loserIds)];
  return { winners, loserIds, didWin: id => winners.includes(id), isSoleWinner: id => winners.length === 1 && winners[0] === id };
}
function hasReverseArrowMovement(s: GameState, playerId: string | undefined): boolean {
  if (!playerId) return false;
  if (s.ruleOverrides?.reverseArrowMovementPlayerIds?.includes(playerId)) return true;
  // canonical: ruleModifiers add:movement.reverse_arrows（技能区被动也生效）
  if (hasActiveRuleModifier(s, playerId, 'movement.reverse_arrows', 'add')) return true;
  return s.cards.some(c => c.controllerPlayerId === playerId && active(s, c.instanceId) &&
    (runtime(s).pack.cards[c.definitionId]?.abilities ?? []).some(a =>
      [...a.effects, ...a.creates].some(effect => effect.type === 'movement_rule_override' && effect.rule === 'reverse_arrow_movement')));
}

/** Directed breadth-first traversal; disabled nodes are never traversed. */
export function getReachableLocationsAlongArrows(s: GameState, from: string, maxSteps: number, movingPlayerId?: string): LocationId[] {
  if (!Number.isInteger(maxSteps) || maxSteps < 0 || maxSteps > s.map.locations.length) reject('invalid_path', 'Invalid maximum steps');
  const locations = getEnabledLocations(s.map, s.locationConfig); const visited = new Set([from]);
  const queue = [{ id: from, distance: 0 }]; const result: LocationId[] = [];
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!; if (current.distance >= maxSteps) continue;
    const directLinks = locations.find(l => l.id === current.id)?.movementLinks ?? [];
    const reverseLinks = hasReverseArrowMovement(s, movingPlayerId)
      ? locations.filter(l => l.movementLinks.includes(current.id as LocationId)).map(l => l.id)
      : [];
    for (const link of [...directLinks, ...reverseLinks]) {
      if (visited.has(link) || !locations.some(l => l.id === link)) continue;
      if (movingPlayerId && isMovementEdgeForbidden(s, movingPlayerId, current.id, link)) continue;
      visited.add(link); result.push(link); queue.push({ id: link, distance: current.distance + 1 });
    }
  }
  return result;
}
const CARMILLA_IRON_MAIDEN = 'servant.carmilla.skill.sc-carmilla-3.steal-weaker-loser';
const CARMILLA_IRON_MAIDEN_PRINT = '战斗阶段：战斗结束后，偷取一名合计威力低于你的你战斗中的败者3点战果。你无法偷取你使用了【拷问技术】的战斗阶段能力的玩家。';
const CARMILLA_TORTURE_COMBAT = 'servant.carmilla.skill.sc-carmilla-2.activate-opponent-dark-attack';

function isPrintedCarmillaIronMaiden(s: GameState, ctx: EffectContext): boolean {
  const authored = definition(s, ctx.sourceCardId)?.abilities.find(a => a.id === ctx.abilityId);
  return ctx.abilityId === CARMILLA_IRON_MAIDEN && authored?.printedClause === CARMILLA_IRON_MAIDEN_PRINT;
}

function carmillaTortureCombatVictims(s: GameState, controllerId: string): Set<string> {
  const r = runtime(s);
  const round = String(s.round.roundNumber);
  return new Set(r.events.flatMap(event => {
    const victimId = event.details?.affectedControllerId;
    const source = event.sourceCardId && s.cards.find(c => c.instanceId === event.sourceCardId);
    const target = event.cardInstanceId && s.cards.find(c => c.instanceId === event.cardInstanceId);
    if (event.type !== 'carmilla_torture_combat_resolved' || event.playerId !== controllerId ||
        event.abilityId !== CARMILLA_TORTURE_COMBAT || event.details?.round !== round ||
        !source || source.definitionId !== 'servant.carmilla.skill.sc-carmilla-2' || !target ||
        !victimId || victimId === controllerId || !s.players.some(p => p.id === victimId) ||
        !definition(s, source.instanceId)?.abilities.some(a => a.id === CARMILLA_TORTURE_COMBAT &&
          a.kind === 'phase_action' && a.activation.phase === 'combat')) return [];
    return [victimId];
  }));
}

function constraint(s: GameState, ctx: EffectContext, candidate: CardInstance, c: RuleNode): boolean {
  const d = runtime(s).pack.cards[candidate.definitionId];
  switch (c.type) {
    case 'current_mana_cost_at_least': return !!d && isAttack(d) &&
      Number.isSafeInteger(c.value) && Number(c.value) >= 0 &&
      cardManaCost(s, candidate.instanceId) >= Number(c.value);
    case 'base_power_at_most': {
      if (!d || d.mode !== 'automatic' || !d.abilities.every(a => a.execution.mode === 'automatic') || d.cardFace.basePower === undefined) return false;
      try { return baseCardPower(s, candidate.instanceId).value <= Number(c.value); }
      catch (error) { if (error instanceof RuleRejection && error.code === 'uninitialized_card_value') return false; throw error; }
    }
    case 'has_card_id': return candidate.definitionId === c.cardId;
    case 'not_card_id': return candidate.definitionId !== c.cardId;
    case 'has_attribute': return getEffectiveCardAttributes(s, candidate.instanceId).includes(str(c.attribute));
    case 'card_used_ability_in_phase': {
      if (!isAcceptedUsedPhaseAbilityConstraint(c)) return false;
      const phases = (c.phases as string[]);
      const used = runtime(s).usedAbilities;
      return (definition(s, candidate.instanceId)?.abilities ?? []).some(ab =>
        used[`${candidate.instanceId}:${ab.id}`] === s.round.roundNumber &&
        phases.includes(effectiveActivationPhase(s, candidate.instanceId, ab))) ||
        phases.some(p => replacementWasUsed(s, candidate.instanceId, p));
    }
    case 'in_restricted_drawn_pool': {
      const entry = runtime(s).restrictedActionTurnPlayByPlayer?.[ctx.controllerId];
      return !!entry && entry.round === s.round.roundNumber && entry.allowedCardIds.includes(candidate.instanceId);
    }
    case 'not_source_card': return candidate.instanceId !== ctx.sourceCardId;
    case 'controlled_by_event_battle_opponent_at_controller_location': {
      if (!isEventBattleOpponentAttackConstraint(c)) return false;
      const event = ctx.event;
      const location = s.players.find(player => player.id === ctx.controllerId)?.locationId;
      const battle = event?.battleOutcomes?.find(outcome => outcome.battlefieldId === location &&
        outcome.participantPlayerIds?.includes(ctx.controllerId));
      const play = runtime(s).cardState[candidate.instanceId];
      return event?.type === 'after_battle_ended' && event.id === `battle-phase:${s.round.roundNumber}:after_battle_ended` &&
        runtime(s).processedEvents.includes(event.id) &&
        runtime(s).battleTerminalRefundEventId === event.id && candidate.controllerPlayerId !== ctx.controllerId &&
        battle?.participantPlayerIds?.includes(candidate.controllerPlayerId) === true &&
        play?.playedRound === s.round.roundNumber && typeof play.paidManaOnPlay === 'number' && Number.isSafeInteger(play.paidManaOnPlay) && play.paidManaOnPlay >= 0;
    }
    case 'controlled_by_battle_participant':
      return !!chironBattleCandidate(s,ctx,candidate,c.value === 'opponent');
    case 'played_this_round': return runtime(s).cardState[candidate.instanceId]?.playedRound === s.round.roundNumber;
    case 'not_card_type': return !!d && d.cardType !== c.cardType;
    case 'effect_playable_face_up':
      return candidate.ownerPlayerId === ctx.controllerId &&
        !playFailure(s, ctx.controllerId, candidate.instanceId, false, true, true, true, false, true);
    case 'is_attack': return isAttack(d) && (c.face !== 'face_down' || runtime(s).cardState[candidate.instanceId]?.faceDown === true);
    case 'card_active': return runtime(s).cardState[candidate.instanceId]?.active === true;
    case 'card_face_down': return runtime(s).cardState[candidate.instanceId]?.faceDown === true;
    case 'in_zone': return candidate.zone === str(c.zone);
    case 'or': return nodes(c.conditions).some(x => constraint(s, ctx, candidate, x));
    case 'and': return nodes(c.conditions).every(x => constraint(s, ctx, candidate, x));
    case 'not': return !constraint(s, ctx, candidate, node(c.condition));
    default: return reject('unsupported', `Unsupported target constraint: ${str(c.type)}`);
  }
}
/** Declarative player-set selectors shared by every primitive that accepts a player targetRef. */
export function selectorPlayerIds(s: GameState, ctx: EffectContext, selector: string): string[] | null {
  if (!selector) return null;
  const controller = player(s, ctx.controllerId);
  const sameField = (excludeSelf: boolean) => s.players
    .filter(candidate => candidate.status === 'active' && (!excludeSelf || candidate.id !== controller.id) &&
      sameBattlefield(s, candidate.locationId, controller.locationId)).map(candidate => candidate.id);
  switch (selector) {
    case 'all_players': return s.players.filter(candidate => candidate.status === 'active').map(candidate => candidate.id);
    case 'controller': case 'self': return [controller.id];
    case 'all_opponents': return s.players.filter(candidate => candidate.status === 'active' && candidate.id !== controller.id).map(candidate => candidate.id);
    case 'opponents_at_same_battlefield': case 'same_battlefield_opponents':
    case 'engaged_opponents': case 'engaged_opponents_same_battlefield': return sameField(true);
    case 'players_at_same_battlefield': return sameField(false);
    case 'battle_participants_at_current_battlefield':
      return phase(s) === 'combat' && !isClosedBattlefield(s, controller.locationId) ? sameField(false) : [];
    case 'deployment_event_player': {
      const e = ctx.event, entrant = s.players.find(q => q.id === e?.playerId);
      return e?.type === 'after_player_deployed_to_location' && entrant && e.locationId &&
        entrant.locationId === e.locationId && e.id === 'deploy-location:' + s.round.roundNumber + ':' + entrant.id
        ? [entrant.id] : [];
    }
    case 'frozen_battle_opponents':
      return [...new Set(frozenTerminalBattle(s, ctx.controllerId, ctx.event)?.participantPlayerIds ?? [])]
        .filter(id => id !== ctx.controllerId);
    case ENCOUNTERED_OPPONENT_SELECTOR: {
      const encounters = s.abilityRuntime?.battlefieldEncountersThisRound;
      const prior = encounters?.round === s.round.roundNumber ? encounters.byPlayer[controller.id] ?? [] : [];
      const eligible = new Set([...prior, ...sameField(true)]);
      return s.players.filter(candidate => candidate.status === 'active' && candidate.id !== controller.id &&
        eligible.has(candidate.id)).map(candidate => candidate.id);
    }
    case 'players_at_same_location': return s.players.filter(candidate => candidate.status === 'active' &&
      candidate.locationId === controller.locationId).map(candidate => candidate.id);
    case 'higher_power_tied_battle_opponents': {
      const event = ctx.event;
      const snapshot = event?.type === 'after_battle_power_calculated' ? trustedBattlePowerSnapshot(event) : undefined;
      if (!snapshot || !snapshot.participantIds.includes(controller.id)) return [];
      const opponents = snapshot.participantIds.filter(id => id !== controller.id);
      if (opponents.length < 2) return [];
      const ownPower = snapshot.powers[controller.id]!;
      const higher = opponents.filter(id => snapshot.powers[id]! > ownPower);
      if (higher.length === 0) return [];
      return new Set(higher.map(id => snapshot.powers[id]!)).size === 1 ? higher : [];
    }
    case 'zero_power_non_residual_battle_opponents': {
      const event = ctx.event;
      const snapshot = event?.type === 'after_battle_power_calculated' ? trustedBattlePowerSnapshot(event) : undefined;
      if (!snapshot || !snapshot.participantIds.includes(controller.id)) return [];
      return snapshot.participantIds.filter(oppId => oppId !== controller.id && s.cards.some(c =>
        c.controllerPlayerId === oppId &&
        c.zone === 'attack_area' &&
        active(s, c.instanceId) &&
        !runtime(s).cardState[c.instanceId]?.faceDown &&
        !residualAttackInstance(s, c.instanceId) &&
        calculateCardPower(s, c.instanceId).value === 0,
      ));
    }
    case 'weaker_battle_losers': {
      const event = ctx.event;
      const snapshots = runtime(s).trustedBattleResultSnapshots ?? {};
      const phaseId = `battle-phase:${s.round.roundNumber}`;
      const fullPrint = isPrintedCarmillaIronMaiden(s, ctx);
      const candidateSnapshots = Object.values(snapshots).filter(snap => snap.battlePhaseResolutionId === phaseId &&
        snap.battleParticipantIds.includes(controller.id) && (!fullPrint || event?.resultIds?.includes(snap.resultId)));
      if (fullPrint && (event?.type !== 'after_battle_ended' || event.id !== `${phaseId}:after_battle_ended` ||
          event.battlePhaseResolutionId !== phaseId || candidateSnapshots.length !== 1)) return [];
      const snapshot = fullPrint ? candidateSnapshots[0] :
        (event?.resultId ? snapshots[event.resultId] : undefined) ?? candidateSnapshots[0];
      const powers = snapshot?.battleParticipantPowers;
      if (!snapshot || !powers || !Number.isFinite(powers[controller.id])) return [];
      const controllerPower = powers[controller.id]!;
      const protectedVictims = fullPrint ? carmillaTortureCombatVictims(s, controller.id) : new Set<string>();
      return snapshot.loserIds.filter(loserId =>
        loserId !== controller.id && !protectedVictims.has(loserId) &&
        Number.isFinite(powers[loserId]) &&
        powers[loserId]! < controllerPower,
      );
    }
    default: reject('unsupported', `Unsupported player selector: ${selector}`);
  }
}
function hasTerrainAt(s: GameState, playerId: string, locationId: string | undefined): boolean {
  const assignments = (s as unknown as { modeState?: { terrainAssignments?: Record<string, string[]> } }).modeState?.terrainAssignments;
  if (!assignments || !locationId) return false;
  return (assignments[locationId] ?? []).includes(playerId);
}
/**
 * "不受其他玩家的能力影响"（求道者·冥想）。Checked at every primitive that mutates another
 * player: both ongoing rule modifiers and the passive carried by an active card are consulted,
 * so the guard does not depend on whether installOngoing already ran this round.
 */
/**
 * Generic reader for "does this player carry an active rule modifier X:Y?".
 * Used by rule consumers that live outside the interpreter (combat resolver, exemption checks).
 */
export function* matchingActiveRuleModifiers(s: GameState, playerId: string, rule: string, operation: string,
  options: { requireActivation?: boolean; sourceIds?: ReadonlySet<string> } = {}): Generator<RuleNode> {
  const applies = (controllerId: string, sourceCardId: string, abilityId: string, definition: RuleNode): boolean => {
    if (str(definition.rule) !== rule || str(definition.operation) !== operation) return false;
    const scope = node(definition.scope);
    const affected = str(scope.subject) ? subjectPlayerIds(s, scope, controllerId, sourceCardId) : [controllerId];
    if (!affected.includes(playerId)) return false;
    const ctx: EffectContext = { controllerId, sourceCardId, abilityId, variables: {}, selections: {} };
    return nodes(definition.conditions).every(c => condition(s, ctx, c));
  };
  for (const ongoing of liveOngoing(s)) {
    if (options.sourceIds && !options.sourceIds.has(ongoing.sourceCardId)) continue;
    for (const modifier of ongoing.ruleModifiers) {
      if (applies(modifier.controllerId, ongoing.sourceCardId, ongoing.abilityId, modifier.definition)) yield modifier.definition;
    }
  }
  for (const card of s.cards) {
    if (options.sourceIds && !options.sourceIds.has(card.instanceId)) continue;
    if (!['skill', 'field', 'attack_area'].includes(card.zone)) continue;
    if (runtime(s).cardState[card.instanceId]?.faceDown === true) continue;
    const cardDefinition = runtime(s).pack.cards[card.definitionId];
    for (const ability of cardDefinition?.abilities ?? []) {
      if (rule === 'immune_to_defeat' && operation === 'add' && card.controllerPlayerId === playerId &&
          active(s, card.instanceId) && isActiveDefeatIgnoreAbility({...ability}, true)) {
        yield {...ability.ruleModifiers[0], rule, operation};
      }
      if (options.requireActivation && (!['passive', 'residual'].includes(ability.kind) || ability.activation.trigger !== 'while_active' ||
        ability.execution.mode !== 'automatic' || !active(s, card.instanceId) ||
        !ability.conditions.every(entry => condition(s, { controllerId: card.controllerPlayerId, sourceCardId: card.instanceId, abilityId: ability.id, selections: {}, variables: {} }, entry)))) continue;
      for (const modifier of ability.ruleModifiers) {
        if (applies(card.controllerPlayerId, card.instanceId, ability.id, modifier as unknown as RuleNode)) yield modifier as unknown as RuleNode;
      }
    }
  }
}

export function hasActiveRuleModifier(s: GameState, playerId: string, rule: string, operation: string,
  options: { requireActivation?: boolean } = {}): boolean {
  return matchingActiveRuleModifiers(s, playerId, rule, operation, options).next().done === false;
}

/**
 * D2: "不受其他玩家能力影响" also covers information effects, but only when the effect
 * actually touches that player's private information. The victim set is explicit
 * (`targetRef`), otherwise the effect only concerns its own controller.
 */
export function informationSubjectIds(s: GameState, ctx: EffectContext, effect: RuleNode): string[] {
  const declared = referencedPlayerIds(s, ctx, effect);
  return declared.length ? declared : [ctx.controllerId];
}

function recordInformationInterception(s: GameState, ctx: EffectContext, effect: RuleNode): void {
  runtime(s).events.push({ type: 'effect_intercepted', playerId: ctx.controllerId,
    sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, details: { effectType: str(effect.type) } });
}

/** True when every information subject is protected from this controller (effect becomes a no-op). */
function informationBlockedForAll(s: GameState, ctx: EffectContext, effect: RuleNode, controllerId: string): boolean {
  const subjects = informationSubjectIds(s, ctx, effect);
  return subjects.length > 0 && subjects.every((id) => isProtectedFromOpponentEffects(s, id, controllerId));
}

/** A settled protection follows the authenticated effect origin, not the actor's other skills. */
function isProtectedFromThisSkillUse(ctx: EffectContext, recipientId: string): boolean {
  const use = ctx.skillUse;
  return !!use && use.controllerId === ctx.controllerId &&
    use.sourceCardId === ctx.sourceCardId && use.abilityId === ctx.abilityId &&
    protectsFromSkillUse(ctx.skillUseProtection, use, recipientId);
}

function isProtectedFromEffectContext(s: GameState, ctx: EffectContext, recipientId: string): boolean {
  return isProtectedFromThisSkillUse(ctx, recipientId) ||
    isProtectedFromOpponentEffects(s, recipientId, ctx.controllerId);
}

export function isProtectedFromOpponentEffects(s: GameState, protectedPlayerId: string, sourceControllerId: string): boolean {
  if (!protectedPlayerId || protectedPlayerId === sourceControllerId) return false;
  const applies = (controllerId: string, sourceCardId: string, abilityId: string, definition: RuleNode): boolean => {
    if (isSameLocationAbilityImmunity(definition)) {
      const source = s.players.find(entry => entry.id === sourceControllerId);
      const target = s.players.find(entry => entry.id === protectedPlayerId);
      return controllerId === protectedPlayerId && hasTemporaryServantConcealment(s, protectedPlayerId) &&
        !!target?.locationId && target.locationId === source?.locationId;
    }
    if (str(definition.rule) !== 'opponent_ability_effects' || str(definition.operation) !== 'ignore') return false;
    const scope = node(definition.scope);
    const protectedIds = str(scope.subject)
      ? subjectPlayerIds(s, scope, controllerId, sourceCardId)
      : [controllerId];
    if (!protectedIds.includes(protectedPlayerId)) return false;
    const ctx: EffectContext = { controllerId, sourceCardId, abilityId, variables: {}, selections: {} };
    return nodes(definition.conditions).every(c => condition(s, ctx, c));
  };
  for (const ongoing of liveOngoing(s)) {
    for (const modifier of ongoing.ruleModifiers) {
      if (applies(modifier.controllerId, ongoing.sourceCardId, ongoing.abilityId, modifier.definition)) return true;
    }
  }
  for (const card of s.cards) {
    if (card.controllerPlayerId !== protectedPlayerId) continue;
    if (!['skill', 'field', 'attack_area'].includes(card.zone)) continue;
    if (runtime(s).cardState[card.instanceId]?.faceDown === true) continue;
    const cardDefinition = runtime(s).pack.cards[card.definitionId];
    for (const ability of cardDefinition?.abilities ?? []) {
      for (const modifier of ability.ruleModifiers) {
        if (applies(protectedPlayerId, card.instanceId, ability.id, { ...modifier, operation: modifier.operation, rule: modifier.rule })) return true;
      }
    }
  }
  return false;
}
function recordBinding(ctx: EffectContext, effect: RuleNode, affectedCount: number,
  affectedPlayerIds: string[] = [], s?: GameState, affectedCardIds: string[] = []): void {
  const bindingId = str(effect.bind);
  if (!bindingId) return;
  const entry: EffectResultBinding = { effectType: str(effect.type), affectedCount, affectedPlayerIds };
  if (affectedCardIds.length) {
    entry.affectedCardIds = affectedCardIds;
    entry.affectedCards = s ? affectedCardIds.map(id => boundCardInfo(s, ctx.controllerId, id)) : affectedCardIds.map(id => ({ cardId: id, redacted: true }));
  }
  (ctx.bindings ??= {})[bindingId] = entry;
  ctx.variables[bindingId] = affectedCount;
}
function referencedPlayerIds(s: GameState, ctx: EffectContext, effect: RuleNode): string[] {
  const ref = str(effect.targetRef);
  if (!ref) return [];
  return (ctx.selections[ref] ?? []).filter(id => s.players.some(candidate => candidate.id === id));
}
/** A `to` value that is not a declared target may still be a fixed map location id. */
function literalLocationId(s: GameState, candidate: string): string | undefined {
  const map = (s as unknown as { map?: { locations?: Array<{ id: string }> } }).map;
  const known = map?.locations?.some(location => location.id === candidate);
  if (known) return candidate;
  return undefined;
}
function locationMatchesKind(location: { id: string; tags: string[] }, kind: string): boolean {
  if (!kind) reject('unsupported', 'Location kind constraint requires a non-empty locationKind');
  if (kind === 'workshop') return location.id === 'magic_workshop';
  if (kind === 'recon' || kind === '侦察' || kind === '侦查') return location.id === 'recon';
  if (kind === 'battlefield') return location.tags.includes('battlefield');
  return location.id === kind || location.tags.includes(kind);
}
function locationConstraint(location: { id: string; tags: string[] }, c: RuleNode): boolean {
  switch (c.type) {
    case 'any_enabled_location': return true;
    case 'from_location_in': return true;
    case 'ignore_engagement': return true;
    case 'not_location_kind':
      return !locationMatchesKind(location, str(c.locationKind));
    case 'location_kind':
      return locationMatchesKind(location, str(c.locationKind));
    default: return reject('unsupported', `Unsupported location constraint: ${str(c.type)}`);
  }
}

/** A bounded AST walker: no eval, Function, dynamic property traversal or expression strings. */
export function evaluateFormula(input: unknown, s: GameState, controllerId: string, sourceCardId: string,
  variables: Record<string, number> = {}, bindings: Record<string, EffectResultBinding> = {}): { value: number; lines: CalculationLine[] } {
  return evaluateFormulaWithCopyPowerDefault(input, s, controllerId, sourceCardId, variables, bindings, false);
}
/** Missing printed copy initialization is a power-only default, never a cost/ability value. */
function evaluateFormulaWithCopyPowerDefault(input: unknown, s: GameState, controllerId: string, sourceCardId: string,
  variables: Record<string, number>, bindings: Record<string, EffectResultBinding>, allowMissingCopyPower: boolean): { value: number; lines: CalculationLine[] } {
  const lines: CalculationLine[] = []; let budget = 128; let missingCopyPower = false;
  let inPrintedPower = allowMissingCopyPower;
  let resolvingBasePowerReference = false;
  const ctx: EffectContext = { controllerId, sourceCardId, abilityId: '', variables, selections: {}, bindings };
  const visit = (value: unknown): number => {
    if (--budget < 0) reject('unsupported', 'Formula AST budget exceeded');
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) reject('invalid_formula', 'Formula value must be finite'); return value;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) reject('unsupported', 'Formula must be a controlled AST');
    const n = node(value);
    if (n.formula !== undefined) return visit(n.formula);
    if (n.formulaRef === 'cardFace.basePower') {
      if (resolvingBasePowerReference) reject('invalid_formula', 'Recursive printed base-power reference');
      const previousPrintedPower = inPrintedPower;
      const previousMissing = missingCopyPower;
      resolvingBasePowerReference = true;
      inPrintedPower = !!runtime(s).cardState[sourceCardId]?.temporaryAttack?.copiedFrom;
      missingCopyPower = false;
      const firstLine = lines.length;
      const power = visit(definition(s, sourceCardId)?.cardFace.basePower ?? 0);
      const usedDefault = missingCopyPower;
      missingCopyPower = previousMissing;
      inPrintedPower = previousPrintedPower;
      resolvingBasePowerReference = false;
      if (!usedDefault) return power;
      lines.splice(firstLine, lines.length - firstLine, { label: '复制牌未触发存值初始化，基础威力为0', value: 0 });
      return 0;
    }
    if (n.formulaRef === 'card.storedValue') {
      const nativeId = firstActivationStoredValueId(definition(s, sourceCardId));
      if (nativeId !== undefined && n.id === nativeId && isStoredCardValueId(n.id)) {
        const fixed = runtime(s).firstActivationRoundByCard?.[sourceCardId];
        if (!Number.isSafeInteger(fixed) || Number(fixed) < 1 || Number(fixed) > s.round.roundNumber) reject('uninitialized_card_value', 'First activation value has not been initialized');
        return fixed!;
      }
      const source = card(s, sourceCardId), physical = runtime(s).cardState[sourceCardId];
      const declaration = definition(s, sourceCardId);
      if (!isStoredCardValueId(n.id) || !declaration || !declaredStoredCardValueIds(declaration as unknown as RuleNode).has(n.id) ||
        !['field','attack_area'].includes(source.zone) || physical?.active !== true || physical.faceDown === true) {
        reject('uninitialized_card_value', 'Stored card value is unavailable for this activation');
      }
      if (!physical.values || !Object.prototype.hasOwnProperty.call(physical.values, n.id)) {
        if (inPrintedPower) {
          missingCopyPower = true;
          // Internal unknown marker: keep visiting all operands so independent
          // invalid variables, divide-by-zero and AST limits still fail closed.
          return Number.NaN;
        }
        reject('uninitialized_card_value', 'Stored card value is unavailable for this activation');
      }
      if (!Number.isFinite(physical.values[n.id])) reject('invalid_formula', 'Stored card value must be finite');
      return physical.values[n.id]!;
    }
    if (n.formulaRef === 'ability.usesThisRound') {
      const counted = definition(s, sourceCardId)?.abilities.find(ability => ability.id === str(n.id));
      if (!counted || str(counted.limit?.type) !== 'per_round') reject('invalid_formula', 'Usage references require a same-card per_round ability');
      const uses = runtime(s).abilityUsage[abilityUsageKey(s, sourceCardId, counted, 'per_round')] ?? 0;
      if (!Number.isSafeInteger(uses) || uses < 0) reject('invalid_formula', 'Invalid ability usage count');
      return uses;
    }
    if (n.var !== undefined || n.op === 'var') {
      const name = str(n.var ?? n.name);
      // Check standard variables first
      if (name === 'controller.availableMana') return player(s, controllerId).mana;
      if (name === 'controller.deployment_bonus') return currentDeploymentBonus(s, controllerId);
      if (name === 'game.round_number') return s.round.roundNumber;
      if (name === 'source_card_active_round_count') {
        const source = s.cards.find((candidate) => candidate.instanceId === sourceCardId);
        const sourceState = runtime(s).cardState[sourceCardId];
        const currentRound = s.round.roundNumber;
        const playedRound = sourceState?.playedRound;
        if (!source || !['field', 'attack_area'].includes(source.zone) || sourceState?.active !== true || sourceState.faceDown === true ||
          !Number.isSafeInteger(currentRound) || currentRound < 1 || !Number.isSafeInteger(playedRound) ||
          (playedRound as number) < 1 || (playedRound as number) > currentRound) {
          reject('invalid_variable', 'source_card_active_round_count requires a valid active source-card round state');
        }
        return currentRound - (playedRound as number) + 1;
      }
      if (name === 'consecutive_play_rounds') {
        const r = runtime(s);
        return r.consecutivePlayRounds[sourceCardId] ?? 1;
      }
      if (name === 'controller.movement_distance_this_round') return runtime(s).movementDistanceThisRound[controllerId] ?? 0;
      if (name === 'controller.battlefields_passed_or_stayed_this_round') return runtime(s).battlefieldsPassedOrStayedThisRound[controllerId] ?? 0;
      if (name === 'round.number') return s.round.roundNumber;
      if (name.startsWith('result.')) {
        const [, bindingId, field] = name.split('.');
        const binding = ctx.bindings?.[bindingId ?? ''];
        if (!binding) reject('unknown_binding', `Unknown result binding '${bindingId ?? ''}'`);
        if (field === 'affectedCount') return binding.affectedCount;
        if (field === 'affectedPlayers') return binding.affectedPlayerIds.length;
        reject('invalid_result_field', `Unsupported result field '${field ?? ''}'`);
      }
      if (name === 'controller.mana_spent_this_round') return runtime(s).manaSpentThisRound?.[controllerId] ?? 0;
      if (name.startsWith('controller.counter.')) {
        const key = name.slice('controller.counter.'.length);
        return structuredCounterValue(s, controllerId, key);
      }
      if (name === 'controller.players_moved_in_this_round') {
        const locationId = player(s, controllerId).locationId;
        return runtime(s).playersMovedThisRound.filter((entry) => entry.playerId !== controllerId && entry.locationId === locationId).length;
      }
      const result = Object.prototype.hasOwnProperty.call(variables, name) ? variables[name] : undefined;
      if (typeof result !== 'number' || !Number.isFinite(result)) reject('invalid_variable', `Missing or invalid variable: ${name}`);
      return result;
    }
    if (n.op === 'const') return visit(n.value);
    if (n.op === 'count_cards') {
      if (n.scope === 'public_board') {
        if (n.controller !== undefined && n.controller !== 'self' &&
            n.controller !== 'engaged_opponents_same_battlefield') reject('unsupported','Unsupported public count controller');
        const engaged = n.controller === 'engaged_opponents_same_battlefield'
          ? new Set(selectorPlayerIds(s, ctx, 'engaged_opponents_same_battlefield') ?? []) : undefined;
        const count = s.cards.filter(c =>
          !isClosedTemporarySource(s, c.instanceId) &&
          ['attack_area', 'field'].includes(c.zone) &&
          c.visibility.scope === 'public' &&
          (n.controller !== 'self' || c.controllerPlayerId === controllerId) &&
          (!engaged || engaged.has(c.controllerPlayerId)) &&
          !runtime(s).cardState[c.instanceId]?.faceDown &&
          nodes(n.constraints).every(x => constraint(s, ctx, c, x))).length;
        lines.push({ label: '公开场上符合条件卡牌数量', value: count }); return count;
      }
      if (n.owner !== 'controller') reject('unsupported', 'Unsupported formula owner');
      const count = s.cards.filter(c => !isClosedTemporarySource(s, c.instanceId) && c.ownerPlayerId === controllerId && c.zone === n.zone && nodes(n.constraints).every(x => constraint(s, ctx, c, x))).length;
      lines.push({ label: n.zone === 'discard' ? '弃牌堆 Luck 数量' : `${str(n.zone)} 卡牌数量`, value: count }); return count;
    }
    const args = Array.isArray(n.args) ? n.args.map(visit) : n.left !== undefined ? [visit(n.left), visit(n.right)] : [];
    if (!args.length) reject('invalid_formula', 'Formula operands are required');
    let result: number;
    switch (n.op) {
      case 'add': result = args.reduce((a, b) => a + b, 0); break;
      case 'multiply': result = args.reduce((a, b) => a * b, 1); break;
      case 'min': result = Math.min(...args); break;
      case 'ceil': if (args.length !== 1) reject('invalid_formula', 'Ceil requires one operand'); result = Math.ceil(args[0]!); break;
      case 'floor': if (args.length !== 1) reject('invalid_formula', 'Floor requires one operand'); result = Math.floor(args[0]!); break;
      case 'divide': {
        if (args.length !== 2) reject('invalid_formula', 'Divide requires two operands');
        if (args[1] === 0) reject('invalid_formula', 'Divide by zero');
        result = args[0]! / args[1]!; break;
      }
      case 'gt': if (args.length !== 2) reject('invalid_formula', 'Comparison requires two operands'); result = Number(args[0]! > args[1]!); break;
      case 'lte': if (args.length !== 2) reject('invalid_formula', 'Comparison requires two operands'); result = Number(args[0]! <= args[1]!); break;
      default: return reject('unsupported', `Unsupported formula operation: ${str(n.op)}`);
    }
    if (!Number.isFinite(result) && !(args.some(Number.isNaN) && Number.isNaN(result))) reject('invalid_formula', 'Nonfinite formula result');
    lines.push({ label: n.op === 'min' ? `至少 ${args[args.length - 1]}` : args.join(n.op === 'multiply' ? ' × ' : n.op === 'add' ? ' + ' : ` ${str(n.op)} `), value: result }); return result;
  };
  const value = visit(input);
  return missingCopyPower ? { value: 0, lines: [{ label: '复制牌未触发存值初始化，基础威力为0', value: 0 }] } : { value, lines };
}
function numeric(s: GameState, ctx: EffectContext, input: unknown): number {
  const terminal = ctx.event?.type === 'after_battle_ended' &&
    abilityDefinition(s, ctx.sourceCardId, ctx.abilityId).targets.some(t => t.selector === 'frozen_battle_opponents')
    ? frozenTerminalBattle(s, ctx.controllerId, ctx.event) : undefined;
  const vars = terminal ? {...ctx.variables,
    battle_opponent_count: new Set(terminal.participantPlayerIds?.filter(id => id !== ctx.controllerId)).size,
  } : ctx.variables;
  return evaluateFormula(input, s, ctx.controllerId, ctx.sourceCardId, vars, ctx.bindings).value;
}
function abilityManaCost(s: GameState, ctx: EffectContext, cost: RuleNode): number {
  const amount = node(cost.amount);
  if (cost.type === 'pay_mana' && amount.formulaRef === 'card.currentManaCost') {
    if (Object.keys(amount).length !== 1) reject('invalid_cost', 'Invalid source card mana cost reference');
    return cardManaCost(s, ctx.sourceCardId);
  }
  return numeric(s, ctx, cost.amount);
}
const manaCostEvaluationStack = new WeakMap<GameState, Set<string>>();

function readsStaticManaCostAura(ability: AuthoringAbility): boolean {
  return ability.activation.trigger === 'while_active' &&
    (ability.kind === 'passive' || (ability.kind === 'residual' &&
      ability.lifecycle.duration === 'while_card_active' && ability.lifecycle.sourceValidity === undefined));
}

function atalantaOpenBoar(s: GameState, playerId:string): CardInstance|undefined {
  if (!s.players.some(p=>p.id===playerId && p.servantCardId===ATALANTA_SERVANT && p.status==='active')) return;
  const origin=node((s as GameState & {modeState?:{atalantaOpeningOrigin?:unknown}}).modeState?.atalantaOpeningOrigin);
  if (origin.playerId!==playerId) return;
  const members=node(origin.cards);
  return s.cards.find(c=>c.definitionId===ATALANTA_BOAR && members[c.instanceId]===ATALANTA_BOAR && c.controllerPlayerId===playerId &&
    ['attack_area','field'].includes(c.zone) && active(s,c.instanceId) && !runtime(s).cardState[c.instanceId]?.faceDown &&
    definition(s,c.instanceId)?.abilities.some(a=>isAtalantaBoarResidual(a,ATALANTA_BOAR)));
}
function isAtalantaBoostedAttack(s:GameState,c:CardInstance):boolean {
  if (c.definitionId===ATALANTA_BOAR) return false;
  const origin=node((s as GameState & {modeState?:{atalantaOpeningOrigin?:unknown}}).modeState?.atalantaOpeningOrigin);
  const members=node(origin.cards);
  return origin.playerId===c.controllerPlayerId && Object.prototype.hasOwnProperty.call(members,c.instanceId) &&
    entersAttackArea(s,c.instanceId) && !!atalantaOpenBoar(s,c.controllerPlayerId);
}
function continuousManaCostAddition(s: GameState, target: CardInstance, baseCost: number): number {
  if (target.zone !== 'hand' && target.zone !== 'skill') return 0;
  const targetId = target.instanceId;
  const payerId = target.controllerPlayerId;
  const r = runtime(s);
  let total = hasActivatedOrtlindeMana(s, target) ? -2 : 0;
  const applies = (sourceId: string, controllerId: string, abilityId: string, modifier: RuleNode): number => {
    if (modifier.rule !== 'card.manaCost') return 0;
    if (!validManaCostAuraModifier(modifier)) reject('invalid_cost', 'Invalid mana-cost aura');
    if (!active(s, sourceId) || player(s, controllerId).status !== 'active' || player(s, payerId).status !== 'active') return 0;
    const scope = node(modifier.scope), sourceLocation = r.cardState[sourceId]?.boardLocationId ?? player(s, controllerId).locationId;
    if (!sourceLocation || player(s, payerId).locationId !== sourceLocation || !Array.isArray(scope.zone) || !scope.zone.includes(target.zone) ||
        isProtectedFromOpponentEffects(s, payerId, controllerId)) return 0;
    const subject = str(scope.subject);
    const allowedPlayers = subject === 'all_players' ? s.players.filter(candidate => candidate.status === 'active').map(candidate => candidate.id)
      : ['controller', 'self'].includes(subject) ? [controllerId]
      : subject === 'players_at_same_location' ? s.players.filter(candidate => candidate.status === 'active' && candidate.locationId === sourceLocation).map(candidate => candidate.id)
      : subject === 'opponents_at_same_location' ? s.players.filter(candidate => candidate.status === 'active' && candidate.id !== controllerId && candidate.locationId === sourceLocation).map(candidate => candidate.id)
      : subject === 'players_at_same_battlefield' ? s.players.filter(candidate => candidate.status === 'active' && sameBattlefield(s, candidate.locationId, sourceLocation)).map(candidate => candidate.id)
      : subject === 'opponents_at_same_battlefield' ? s.players.filter(candidate => candidate.status === 'active' && candidate.id !== controllerId && sameBattlefield(s, candidate.locationId, sourceLocation)).map(candidate => candidate.id)
      : [];
    if (!allowedPlayers.includes(payerId)) return 0;
    const ctx: EffectContext = { controllerId, sourceCardId: sourceId, abilityId, variables: {}, selections: {} };
    const matches = (filter: RuleNode): boolean => {
      if (filter.type === 'is_attack') return entersAttackArea(s, targetId) &&
        (filter.face !== 'face_down' || runtime(s).cardState[targetId]?.faceDown === true);
      if (filter.type === 'and') return nodes(filter.conditions).every(matches);
      if (filter.type === 'or') return nodes(filter.conditions).some(matches);
      if (filter.type === 'not') return !matches(node(filter.condition));
      return constraint(s, ctx, target, filter);
    };
    if (!nodes(scope.constraints).every(matches) ||
        !nodes(modifier.conditions).every(filter => condition(s, ctx, filter))) return 0;
    const delta = Number(modifier.value);
    if (modifier.max !== undefined && delta > 0) {
      const running = baseCost + total;
      return Math.min(delta, Math.max(0, Number(modifier.max) - running));
    }
    return delta;
  };
  for (const source of s.cards) {
    if (source.zone !== 'field' && source.zone !== 'attack_area') continue;
    // Replacement overlays add phase actions only. Static auras follow the
    // physical card's active state, even when no ongoing record was installed.
    for (const ability of r.pack.cards[source.definitionId]?.abilities ?? []) {
      if (ability.execution.mode !== 'automatic' || !readsStaticManaCostAura(ability) ||
          !ability.ruleModifiers.some(modifier => modifier.rule === 'card.manaCost') ||
          !active(s, source.instanceId) || player(s, source.controllerPlayerId).status !== 'active' ||
          !ability.conditions.every(filter => condition(s, context(s, source.instanceId, ability.id), filter))) continue;
      for (const modifier of ability.ruleModifiers) total += applies(source.instanceId, source.controllerPlayerId, ability.id, modifier as unknown as RuleNode);
    }
  }
  for (const ongoing of r.ongoingEffects) {
    if (ongoing.abilityId === ORTLINDE_ACTION) continue; // exact reader above jointly scopes cost and the 8-mana gate
    if (!ongoing.ruleModifiers.some(modifier => modifier.definition.rule === 'card.manaCost') ||
        (ongoing.starts === 'next_round' && s.round.roundNumber < ongoing.startRound + 1) ||
        (ongoing.expiresAtRound !== undefined && s.round.roundNumber >= ongoing.expiresAtRound) ||
        !sourceBoundOngoingIsLive(s, ongoing)) continue;
    const ability = definition(s, ongoing.sourceCardId)?.abilities.find(candidate => candidate.id === ongoing.abilityId);
    if (ability && readsStaticManaCostAura(ability)) continue;
    for (const modifier of ongoing.ruleModifiers) total += applies(ongoing.sourceCardId, modifier.controllerId, ongoing.abilityId, modifier.definition);
  }
  return total;
}
function printedCardManaCost(s: GameState, source: CardInstance): number {
  const instanceId = source.instanceId;
  const printed = definition(s, instanceId)?.cardFace.cost ?? 0;
  const expression = node(printed).formula;
  const usesRound = (value: unknown): boolean => {
    const term = node(value);
    return ['round.number', 'game.round_number'].includes(str(term.var)) ||
      (Array.isArray(term.args) && term.args.some(usesRound));
  };
  const useMaximum = !!runtime(s).cardState[instanceId]?.temporaryAttack?.copiedFrom && usesRound(expression);
  const rawCost = typeof printed === 'number' ? printed : useMaximum
    ? Math.max(...Array.from({ length: 12 }, (_, roundNumber) =>
      evaluateFormula(printed, { ...s, round: { ...s.round, roundNumber } }, source.controllerPlayerId, instanceId).value))
    : evaluateFormula(printed, s, source.controllerPlayerId, instanceId).value;
  if (!Number.isSafeInteger(rawCost)) reject('invalid_cost', 'Printed mana cost must be a safe integer');
  return typeof printed === 'number' ? rawCost : Math.max(0, rawCost);
}

function isCuCostGrowthDefinition(d: AuthoringCard | undefined): boolean {
  return d?.id === 'servant.cu.skill.sc-cu-1' && d.abilities.some(a =>
    a.id === 'sc-cu-1.cost-increase' && a.kind === 'forced_trigger' && a.execution.mode === 'automatic' &&
    a.activation.trigger === 'on_card_played' && a.activation.opens === 'immediate' &&
    a.effects.length === 1 && a.effects[0]?.type === 'increase_this_card_mana_cost' && a.effects[0]?.amount === 2);
}
function cuCostGrowthFor(s: GameState, instanceId: string): number {
  const counts = node(modeState(s).cuPhysicalCostGrowth);
  return Object.prototype.hasOwnProperty.call(counts,instanceId) ? Number(counts[instanceId]) : 0;
}

function arthurExcaliburRemovals(s: GameState, sourceId: string): string[] {
  const d=definition(s,sourceId);
  if (!d?.abilities.some(a=>isArthurExcaliburGrowth(a,d.id))) return [];
  const rows=node(modeState(s).arthurExcaliburRemovals);
  if (!Object.prototype.hasOwnProperty.call(rows,sourceId)) return [];
  const ids=rows[sourceId];
  if (!Array.isArray(ids) || ids.length<1 || ids.length>3 || new Set(ids).size!==ids.length || !ids.every(id=>typeof id==='string'))
    reject('invalid_state','Invalid Excalibur removal receipt');
  return ids;
}
/** Shared quote used by preview and the transactional native play batch. */
export function cardManaCost(s: GameState, instanceId: string, gilBabylonX?: number): number {
  const stack = manaCostEvaluationStack.get(s) ?? new Set<string>();
  if (stack.has(instanceId)) reject('invalid_formula', 'Recursive card mana-cost reference');
  manaCostEvaluationStack.set(s, stack); stack.add(instanceId);
  try {
    const source = card(s, instanceId);
    const babylon = isGilBabylonSource(s, instanceId);
    const selectedX = source.zone === 'attack_area' && active(s,instanceId)
      ? runtime(s).cardState[instanceId]?.values?.[BABYLON_CHOICE] : undefined;
    const printed = babylon ? gilBabylonX ?? selectedX ?? 0 : printedCardManaCost(s, source);
    const saberDiscount=source.definitionId===SABER_WIND && source.ownerPlayerId===source.controllerPlayerId &&
      player(s,source.controllerPlayerId).servantCardId==='servant.saber' &&
      !runtime(s).revealedServants.includes(source.controllerPlayerId) &&
      definition(s,instanceId)?.abilities.some(a=>isSaberWindHiddenCost(a,SABER_WIND)) ? 2 : 0;
    const robinHidden = source.definitionId===ROBIN_BOW_CARD && source.ownerPlayerId===source.controllerPlayerId &&
      player(s,source.controllerPlayerId).servantCardId==='servant.robin' &&
      !runtime(s).revealedServants.includes(source.controllerPlayerId) &&
      definition(s,instanceId)?.abilities.some(a=>isRobinBowHiddenCost(a,ROBIN_BOW_CARD));
    const rawCost = robinHidden ? 0 : printed-saberDiscount;
    const replayGrowth = definition(s, instanceId)?.abilities.some(isAcceptedPhysicalCardReplayGrowthAbility)
      ? runtime(s).cardPlayCountByInstance?.[instanceId] ?? 0 : 0;
    const cuGrowth = isCuCostGrowthDefinition(definition(s,instanceId)) ? cuCostGrowthFor(s,instanceId) : 0;
    const replayCostStep = definition(s, instanceId)?.abilities.map(sourceReplayCostStep).find(step => step > 0) ?? 0;
    const permanentReplayCost = (runtime(s).cardPlayCountByInstance?.[instanceId] ?? 0) * replayCostStep;
    const base = rawCost + replayGrowth + cuGrowth + permanentReplayCost + 2 * arthurExcaliburRemovals(s,instanceId).length + (entersAttackArea(s,instanceId) && molayFridayActive(s,source.controllerPlayerId) ? 3 : 0);
    const atalantaPrintedPower = isAtalantaBoostedAttack(s,source) ? printedCardPower(s,instanceId).value : 0;
    const boostedBase = base + atalantaPrintedPower;
    const aura = continuousManaCostAddition(s, source, boostedBase), total = boostedBase + aura;
    if (!Number.isSafeInteger(rawCost) || !Number.isSafeInteger(replayGrowth) || replayGrowth < 0 ||
        !Number.isSafeInteger(cuGrowth) || cuGrowth < 0 || cuGrowth % 2 !== 0 || !Number.isSafeInteger(base) || base < 0 || !Number.isSafeInteger(aura) || !Number.isSafeInteger(total)) {
      reject('invalid_cost', 'Card mana cost must be a safe nonnegative integer');
    }
    return Math.max(0, total);
  } finally {
    stack.delete(instanceId);
    if (!stack.size) manaCostEvaluationStack.delete(s);
  }
}
function sourceBoundOngoingIsLive(s: GameState, ongoing: OngoingEffect): boolean {
  if (!ongoing.sourceValidityPolicyId) return ongoing.sourceMustRemainActive === false || active(s, ongoing.sourceCardId);
  if (!ongoing.sourceDefinitionIdAtInstall || !ongoing.policyKey || !Number.isInteger(ongoing.installedRevision)) {
    reject('resolution_failed', 'Corrupt source-bound lifecycle state');
  }
  const installTransition = lifecycleTransitions(s).find((entry) =>
    entry.lifecycleId === ongoing.id && entry.kind === 'install');
  if (!installTransition) reject('resolution_failed', 'Source-bound lifecycle install transition is missing');
  const validity = evaluateCardSourceValidity(s, {
    policyId: ongoing.sourceValidityPolicyId,
    sourceCardInstanceId: ongoing.sourceCardId,
    sourceAbilityId: ongoing.abilityId,
    controllerPlayerId: ongoing.controllerId,
    sourceDefinitionIdAtInstall: ongoing.sourceDefinitionIdAtInstall,
  });
  if (!validity.supported) reject('resolution_failed', 'Unknown lifecycle source-validity policy');
  return validity.valid;
}
function enumaOngoingLive(s:GameState,o:OngoingEffect):boolean {
 if(o.abilityId!==ENKIDU_ENUMA)return true;
 const states=runtime(s).cardState, src=states[o.sourceCardId], m=o.ruleModifiers[0], scope=node(m?.definition.scope);
 if(o.ruleModifiers.length!==1 || !src || !Number.isSafeInteger(src.playedAtSequence) || scope.enumaPlaySequence!==src.playedAtSequence)return false;
 if(m?.definition.rule===ENKIDU_ENUMA_LOCK)return player(s,o.controllerId).locationId===scope.locationId && isBattlefield(s,str(scope.locationId)) && !isClosedBattlefield(s,str(scope.locationId));
 const target=m?.sourceCardId?states[m.sourceCardId]:undefined, physical=m?.sourceCardId?s.cards.find(c=>c.instanceId===m.sourceCardId):undefined;
 return !!target && !!physical && physical.zone==='attack_area' && physical.controllerPlayerId===o.controllerId &&
   Number.isSafeInteger(target.playedAtSequence) && scope.companionPlaySequence===target.playedAtSequence;
}
function ongoingRetained(s: GameState, o: OngoingEffect): boolean {
  return enumaOngoingLive(s,o) && (o.abilityId !== SASAKI_SILENCE_ABILITY || sasakiSilenceSource(s, o.sourceCardId, o.controllerId)) &&
    sourceBoundOngoingIsLive(s, o) &&
    (!o.publicZones.includes('hand') || s.round.activePhase !== 'round_end' || roundEndDispatchInProgress.has(s) ||
      !!runtime(s).pendingDecision || runtime(s).responseWindows.length > 0 || runtime(s).hostRequests.length > 0) &&
    (o.expiresAtRound === undefined || s.round.roundNumber < o.expiresAtRound);
}
export function protectedFromOngoingSkillUse(o: OngoingEffect, recipientId:string):boolean {
  const protection=o.skillUseProtection;
  return !!protection && protectsFromSkillUse(protection,{id:protection.use.id,round:o.startRound,
    sourceCardId:o.sourceCardId,abilityId:o.abilityId,controllerId:o.controllerId},recipientId);
}

export function liveOngoing(s: GameState): OngoingEffect[] {
  return runtime(s).ongoingEffects.filter(o =>
    ongoingRetained(s, o) &&
    (o.starts !== 'next_round' || s.round.roundNumber >= o.startRound + 1));
}
/** Resolve a modifier scope to the player ids it applies to. Single source of truth for "对谁". */
export function subjectPlayerIds(s: GameState, scope: RuleNode, controllerId: string, sourceCardId?: string): string[] {
  const subject = str(scope.subject);
  const controller = player(s, controllerId);
  const sameBattlefieldPlayers = (excludeSelf: boolean): string[] => s.players
    .filter(candidate => candidate.status === 'active' && (!excludeSelf || candidate.id !== controllerId) &&
      sameBattlefield(s, candidate.locationId, controller.locationId))
    .map(candidate => candidate.id);
  switch (subject) {
    case '': case 'controller': case 'self': return [controllerId];
    case 'all_players': return s.players.filter(candidate => candidate.status === 'active').map(candidate => candidate.id);
    case 'source_card': return [controllerId];
    case 'source_card_owner': {
      const owner = sourceCardId
        ? s.cards.find(candidate => candidate.instanceId === sourceCardId)?.ownerPlayerId ??
          dissolvedTemporarySource(s, sourceCardId)?.details?.ownerPlayerId
        : undefined;
      return owner ? [owner] : [];
    }
    case 'opponents_same_battlefield': case 'engaged_opponents_same_battlefield': case 'opponents_at_same_battlefield':
      return sameBattlefieldPlayers(true);
    case 'explicit_ids':
      return (Array.isArray(scope.playerIds) ? scope.playerIds : []).map(String);
    case 'opponents_same_location':
      return s.players.filter(candidate => candidate.status === 'active' && candidate.id !== controllerId && candidate.locationId === controller.locationId).map(candidate => candidate.id);
    default: reject('unsupported', `Unsupported modifier subject: ${subject}`);
  }
}
function modifierControllerApplies(s: GameState, modifierControllerId: string, source: CardInstance, scope: RuleNode): boolean {
  if (str(scope.subject) && str(scope.subject) !== 'source_card') {
    return subjectPlayerIds(s, scope, modifierControllerId, source.instanceId).includes(source.controllerPlayerId);
  }
  const scoped = str(scope.controller);
  if (!scoped || scoped === 'self' || scoped === 'controller') return modifierControllerId === source.controllerPlayerId;
  if (['engaged_opponents_same_battlefield', 'opponents_at_same_battlefield'].includes(scoped)) {
    return modifierControllerId !== source.controllerPlayerId &&
      sameBattlefield(s, player(s, modifierControllerId).locationId, player(s, source.controllerPlayerId).locationId);
  }
  return false;
}
function orderedCardPowerModifiers(s: GameState, source: CardInstance) {
  const starter = s.round.startingSeat ?? 1;
  const playerOrder = (controllerId: string): number => {
    if (controllerId === source.controllerPlayerId) return 0;
    const seat = s.players.find(candidate => candidate.id === controllerId)?.seat;
    return seat === undefined ? Number.MAX_SAFE_INTEGER : seat < starter ? seat + s.players.length : seat;
  };
  return liveOngoing(s).flatMap(o => o.ruleModifiers).sort((a, b) =>
    Number(node(a.definition.priority).tier === 'explicit_exception') - Number(node(b.definition.priority).tier === 'explicit_exception') ||
    playerOrder(a.controllerId) - playerOrder(b.controllerId) ||
    Number(a.definition.operation === 'multiply') - Number(b.definition.operation === 'multiply'));
}
function printedCardPower(s: GameState, instanceId: string): { value: number; lines: CalculationLine[] } {
  const source = card(s, instanceId);
  return evaluateFormulaWithCopyPowerDefault(definition(s, instanceId)?.cardFace.basePower ?? 0, s,
    source.controllerPlayerId, instanceId, {}, {}, !!runtime(s).cardState[instanceId]?.temporaryAttack?.copiedFrom);
}
function baseCardPower(s: GameState, sourceId: string, modifiers = orderedCardPowerModifiers(s, card(s, sourceId)), castleMultiplier = sourceLocationBasicAttackBasePowerMultiplier(s, sourceId)): { value: number; lines: CalculationLine[] } {
  const source = card(s, sourceId);
  const result = printedCardPower(s, sourceId);
  if (isAtalantaBoostedAttack(s,source)) {
    result.value += 4;
    result.lines.push({label:'神罚的野猪：基本威力 +4',value:result.value});
  }
  if (runtime(s).cardState[sourceId]?.reactionMovementBasePowerDoubled && active(s, sourceId)) {
    result.value *= 2;
    result.lines.push({label: 'paid_movement_base_power_multiplier', value: result.value});
  }
  if (castleMultiplier !== 1) {
    result.value *= castleMultiplier;
    result.lines.push({label: 'source_location_basic_base_power_multiplier', value: result.value});
  }
  if (runtime(s).cardState[sourceId]?.removeAfterBattleRound === s.round.roundNumber) {
    result.value *= 2;
    result.lines.push({label: 'revealed_source_base_power_multiplier', value: result.value});
  }
  for (const modifier of ((source as unknown as { powerModifiers?: Array<Record<string, unknown>> }).powerModifiers ?? [])) {
    const value = Number(modifier.value ?? 0);
    if (!Number.isFinite(value)) reject('invalid_modifier', 'Card power modifier must be finite');
    if (modifier.kind === 'set') result.value = value;
    else if (modifier.kind === 'add') continue; // Legacy card additions are current power, outside the printed base layer.
    else if (modifier.kind === 'reverse_situation_event') continue;
    else reject('unsupported', `Unsupported card power modifier: ${str(modifier.kind)}`);
    result.lines.push({ label: str(modifier.sourceId) || str(modifier.id) || 'card_power_modifier', value: result.value });
  }
  for (const modifier of modifiers) {
    const m = modifier.definition; const scope = node(m.scope);
    if (m.rule !== 'attack.basePower' || modifier.sourceCardId !== sourceId) continue;
    if (scope.object !== 'source_card' || Object.keys(scope).length !== 1 || m.operation !== 'multiply' || m.value !== 2 ||
        Object.keys(m).some(k => !['id','operation','rule','scope','value'].includes(k)) ||
        !runtime(s).ongoingEffects.some(o => o.ruleModifiers.includes(modifier) && o.sourceMustRemainActive === true &&
          o.duration === 'this_round' && o.expiresAtRound === o.startRound + 1)) {
      reject('unsupported', 'Unsupported attack.basePower modifier');
    }
    if (!modifierControllerApplies(s, modifier.controllerId, source, scope) ||
        isProtectedFromOpponentEffects(s, source.controllerPlayerId, modifier.controllerId)) continue;
    result.value *= 2;
    result.lines.push({ label: str(m.printedClause) || str(m.id) || 'attack.basePower', value: result.value });
  }
  return result;
}
export function applyMorganAvalonAttackAttributes(s:GameState,sourceId:string):void {
  if (!morganAvalonQualifyingAttack(s,sourceId)) return;
  const physical=runtime(s).cardState[sourceId]!;
  const attributes=getEffectiveCardAttributes(s,sourceId);
  if (attributes.includes('宝具')) return;
  physical.attributeOverrides=[...attributes,'宝具'];
  physical.attributeOverrideExpiresAtRound=s.round.roundNumber;
}

function currentPowerModifierContext(s: GameState, source: CardInstance, modifier: OngoingEffect['ruleModifiers'][number]): EffectContext | undefined {
  const m = modifier.definition; const scope = node(m.scope);
  if (!modifierControllerApplies(s,modifier.controllerId,source,scope)) return undefined;
  if (['source_card','this_card'].includes(str(scope.object)) && modifier.sourceCardId!==source.instanceId) return undefined;
  if (scope.object==='attack_card' && !isAttack(definition(s,source.instanceId))) return undefined;
  const detached = !s.cards.some(candidate=>candidate.instanceId===modifier.sourceCardId) &&
    !!dissolvedTemporarySource(s,modifier.sourceCardId);
  const ctx: EffectContext = detached
    ? { controllerId:modifier.controllerId,sourceCardId:modifier.sourceCardId,abilityId:'',variables:{},selections:{} }
    : context(s,modifier.sourceCardId,'');
  return nodes(scope.constraints).every(c=>constraint(s,ctx,source,c)) ? ctx : undefined;
}

export function calculateCardPower(s: GameState, sourceId: string, environmentalPower = 0): { value: number; lines: CalculationLine[] } {
  if (runtime(s).cardState[sourceId]?.faceDown) return { value: 0, lines: [{ label: '暗置攻击无伤害结算', value: 0 }] };
  const source = card(s, sourceId); const d = definition(s, sourceId);
  const persistentLock = s.ruleOverrides?.masterSkillPowerLockIfSituationForbidsByPlayer?.[source.controllerPlayerId];
  if (d?.cardType === 'master_skill' && persistentLock && situationForbidsAttribute(s, persistentLock.attribute)) {
    return { value: persistentLock.value, lines: [{ label: 'persistent_situation_attribute_power_lock', value: persistentLock.value }] };
  }
  const modifiers = orderedCardPowerModifiers(s, source);
  const castleMultiplier = sourceLocationBasicAttackBasePowerMultiplier(s, sourceId);
  const multipliesBase = isAtalantaBoostedAttack(s,source) || castleMultiplier !== 1 ||
    (runtime(s).cardState[sourceId]?.reactionMovementBasePowerDoubled === true && active(s, sourceId)) || runtime(s).cardState[sourceId]?.removeAfterBattleRound === s.round.roundNumber || modifiers.some(modifier => modifier.sourceCardId === sourceId && modifier.definition.rule === 'attack.basePower');
  const result = multipliesBase ? baseCardPower(s, sourceId, modifiers, castleMultiplier)
    : printedCardPower(s, sourceId);
  for (const modifier of ((source as unknown as { powerModifiers?: Array<Record<string, unknown>> }).powerModifiers ?? [])) {
    const value = Number(modifier.value ?? 0);
    if (!Number.isFinite(value)) reject('invalid_modifier', 'Card power modifier must be finite');
    if (modifier.kind === 'add') result.value += value;
    else if (multipliesBase || modifier.kind === 'reverse_situation_event') continue;
    else if (modifier.kind === 'set') result.value = value;
    else reject('unsupported', `Unsupported card power modifier: ${str(modifier.kind)}`);
    result.lines.push({ label: str(modifier.sourceId) || str(modifier.id) || 'card_power_modifier', value: result.value });
  }
  if (!Number.isFinite(environmentalPower)) reject('invalid_modifier', 'Environmental power must be finite');
  result.value += environmentalPower;
  if (morganAvalonQualifyingAttack(s,sourceId)) {
    result.value+=3;
    result.lines.push({label:MORGAN_AVALON_ABILITY,value:result.value});
  }
  if (runtime(s).usedAbilities[ryoumaBladePowerKey(s,sourceId)] === s.round.roundNumber) {
    result.value += 2;
    result.lines.push({label:RYOUMA_BLADE_BONUS,value:result.value});
  }
  const growth = runtime(s).cardState[sourceId]?.roundPowerBonus;
  const jointPower = runtime(s).cardState[sourceId]?.jointPlayPower;
  if (jointPower?.round === s.round.roundNumber && active(s, sourceId)) {
    const power = jointPower.sources.filter(id => active(s, id) &&
      card(s, id).controllerPlayerId === jointPower.controllerId && !!jointOtherAttackModifier(definition(s, id))).length;
    result.value += power;
    result.lines.push({ label: JOINT_OTHER_ATTACK_MODIFIER_EFFECT, value: result.value });
  }
  if (growth?.round === s.round.roundNumber) {
    result.value += growth.amount;
    result.lines.push({ label: growth.sourceAbilityId, value: result.value });
  }
  const grownBy=5 * arthurExcaliburRemovals(s,sourceId).length;
  if (grownBy) { result.value += grownBy; result.lines.push({label:ARTHUR_GROWTH,value:result.value}); }
  const permBonus = runtime(s).cardState[sourceId]?.permanentPowerBonus;
  if (typeof permBonus === 'number' && permBonus > 0) {
    result.value += permBonus;
    result.lines.push({ label: 'permanent_power_bonus', value: result.value });
  }
  const sourceCardState = runtime(s).cardState[sourceId];
  if (definition(s, sourceId)?.cardType === 'basic_attack' && source.zone === 'attack_area' &&
      active(s, sourceId) && !sourceCardState?.faceDown && sourceCardState?.playedRound === s.round.roundNumber) {
    const seq = sourceCardState.playedAtSequence ?? 0;
    for (const buff of runtime(s).postActivationBasicPowerBuffs ?? []) {
      if (buff.round === s.round.roundNumber && buff.controllerId === source.controllerPlayerId && seq > buff.activatedAtSequence) {
        result.value += buff.basicPowerBonus;
        result.lines.push({ label: buff.abilityId, value: result.value });
      }
    }
  }
  const ignoresOpposingCurrentPower = isAttack(d) && modifiers.some(modifier =>
    modifier.definition.rule==='attack.currentPower' && modifier.definition.operation==='ignore' &&
    currentPowerModifierContext(s,source,modifier)!==undefined);
  for (const modifier of modifiers) {
    const m = modifier.definition; const scope = node(m.scope);
    // Ignore is a guard, not an arithmetic operation. Aggregate/environmental power is separate.
    if ((m.rule!=='card.currentPower' && m.rule!=='attack.currentPower') || m.operation==='ignore') continue;
    if (ignoresOpposingCurrentPower && source.controllerPlayerId!==modifier.controllerId) continue;
    if (isProtectedFromOpponentEffects(s,source.controllerPlayerId,modifier.controllerId)) continue;
    const ctx = currentPowerModifierContext(s,source,modifier);
    if (!ctx) continue;
    const amount = numeric(s, ctx, m.value);
    if (m.operation === 'set') result.value = amount;
    else if (m.operation === 'add') result.value += amount;
    else if (m.operation === 'multiply' && m.rule === 'attack.currentPower' && scope.object === 'source_card' && amount === 2) result.value *= amount;
    else reject('unsupported', 'Unsupported power operation');
    result.lines.push({ label: str(m.printedClause) || str(m.id), value: result.value });
  }
  return result;
}

function lockedBattlefieldIdsForMovement(s: GameState, playerId: string): Set<string> {  const locked = new Set<string>();
  for (const ongoing of liveOngoing(s)) {
    for (const modifier of ongoing.ruleModifiers) {
      const definition = modifier.definition;
      if (definition.operation !== 'forbid' || definition.rule !== 'enter_or_leave_current_battlefield') continue;
      const controllerLocation = player(s, modifier.controllerId).locationId;
      const source = card(s, modifier.sourceCardId);
      if (!controllerLocation || !active(s, source.instanceId)) continue;
      const scope = node(definition.scope);
      const subject = scope.subject;
      const appliesToAll = subject === 'all_players';
      const appliesToDuelPair = Array.isArray(subject) && (subject.includes('controller') || subject.includes('single_opponent'));
      const sameBattlefield = player(s, playerId).locationId === controllerLocation;
      if (appliesToAll || (appliesToDuelPair && sameBattlefield)) locked.add(controllerLocation);
    }
  }
  const r = runtime(s);
  for (const source of s.cards) {
    if (source.zone !== 'field' || !active(s, source.instanceId)) continue;
    const boardLocation = r.cardState[source.instanceId]?.boardLocationId;
    if (!boardLocation) continue;
    const controller = player(s, source.controllerPlayerId);
    if (controller.status !== 'active' || controller.locationId !== boardLocation) continue;
    if (playerId === controller.id || isProtectedFromOpponentEffects(s, playerId, controller.id)) continue;
    for (const ability of r.pack.cards[source.definitionId]?.abilities ?? []) {
      if (ability.kind !== 'passive' || ability.activation.trigger !== 'while_active' || ability.execution.mode !== 'automatic' ||
          !ability.conditions.every(filter => condition(s, context(s, source.instanceId, ability.id), filter))) continue;
      if (ability.ruleModifiers.some((m) =>
        m.operation === 'forbid' && m.rule === 'enter_or_leave_current_battlefield' &&
        node(m.scope).subject === 'opponents_at_placed_location')) {
        locked.add(boardLocation);
      }
    }
  }
  return locked;
}
function isMovementEdgeForbidden(s: GameState, playerId: string, from: string | undefined, to: string | undefined): boolean {
  if (!from || !to) return false;
  const matchesModifier = (controllerId: string, m: RuleNode): boolean => {
    if (m.operation !== 'forbid' || m.rule !== 'movement.forbid_edges' || !isAcceptedMovementForbidEdgesModifier(m)) return false;
    const subject = str(node(m.scope).subject);
    const applies = subject === 'all_players'
      || ((subject === 'controller' || subject === 'self') && playerId === controllerId)
      || (subject === 'all_opponents' && playerId !== controllerId && !isProtectedFromOpponentEffects(s, playerId, controllerId));
    if (!applies) return false;
    const fromIds = m.fromLocationIds as string[];
    const toIds = m.toLocationIds as string[];
    return (fromIds.includes(from) && toIds.includes(to)) ||
      (m.bidirectional === true && fromIds.includes(to) && toIds.includes(from));
  };
  for (const ongoing of liveOngoing(s)) {
    if (ongoing.ruleModifiers.some(mod => matchesModifier(mod.controllerId, mod.definition))) return true;
  }
  const r = runtime(s);
  for (const source of s.cards) {
    for (const ability of r.pack.cards[source.definitionId]?.abilities ?? []) {
      if (ability.kind !== 'passive' || ability.activation.trigger !== 'while_active' || ability.execution.mode !== 'automatic') continue;
      if (ability.activation.requiresSourceState === 'active') {
        if ((source.zone !== 'field' && source.zone !== 'attack_area') || !active(s, source.instanceId)) continue;
      } else if (!['skill', 'hand', 'field', 'attack_area'].includes(source.zone) ||
          (['field', 'attack_area'].includes(source.zone) && !active(s, source.instanceId)) ||
          r.cardState[source.instanceId]?.faceDown) {
        continue;
      }
      if (!ability.conditions.every(filter => condition(s, context(s, source.instanceId, ability.id), filter))) continue;
      if (ability.ruleModifiers.some(m => matchesModifier(source.controllerPlayerId, m as unknown as RuleNode))) return true;
    }
  }
  return false;
}
function abilityExplicitlyIgnoresCardMovementRestrictions(a: AuthoringAbility): boolean {
  return a.ruleModifiers.some((modifier) =>
    modifier.operation === 'ignore' && modifier.rule === 'enter_or_leave_current_battlefield');
}
function persistentMovementLockBlocksTarget(s: GameState, ctx: EffectContext, target: RuleNode): boolean {
  if (!movementLockedByPersistentRule(s, ctx.controllerId) && !rulerSealMovementLocked(s, ctx.controllerId)) return false;
  const a = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
  const isMovementTarget = a.effects.some((effect) => effect.type === 'move_player' && str(effect.to) === str(target.id));
  return isMovementTarget && !abilityExplicitlyIgnoresCardMovementRestrictions(a);
}
// Printed Fierce March changes the cost only in this selected-play resolution.
function fierceMarchDiscount(s: GameState, ctx: EffectContext, effect: RuleNode | undefined, instanceId: string): number {
  if (ctx.abilityId !== 'sc-hijikata-2.fierce-march' || effect?.type !== 'play_selected_cards' ||
      effect.target !== 'play-cards' || effect.face === 'face_down') return 0;
  const source = s.cards.find(entry => entry.instanceId === ctx.sourceCardId);
  if (source?.definitionId !== 'servant.hijikata.skill.sc-hijikata-2' || source.controllerPlayerId !== ctx.controllerId) return 0;
  const ability = definition(s, ctx.sourceCardId)?.abilities.find(entry => entry.id === ctx.abilityId);
  if (ability?.kind !== 'phase_action' || ability.activation.phase !== 'action' ||
      ability.effects.length !== 2 || ability.effects[0]?.type !== 'draw_cards' ||
      ability.effects[0]?.count !== 1 || ability.effects[1]?.type !== 'play_selected_cards' ||
      ability.effects[1]?.target !== 'play-cards' || ability.effects[1]?.face === 'face_down') return 0;
  return s.cards.find(entry => entry.instanceId === instanceId)?.definitionId === 'card.x-berserker' ? 1 : 0;
}

/** Printed "play two" is not optional when a legal pair can be paid. */
function hasPayableFierceMarchPair(s:GameState,ctx:EffectContext,effect:RuleNode,choices:readonly string[]):boolean {
  if(ctx.abilityId!=='sc-hijikata-2.fierce-march'||effect.type!=='play_selected_cards'||effect.target!=='play-cards'||
    effect.face==='face_down'||definition(s,ctx.sourceCardId)?.id!=='servant.hijikata.skill.sc-hijikata-2'||
    card(s,ctx.sourceCardId).controllerPlayerId!==ctx.controllerId||
    hasEffectDefeat(s,ctx.controllerId)||faceUpCardPlayLimitReached(s,ctx.controllerId,2))return false;
  for(let i=0;i<choices.length;i++)for(let j=i+1;j<choices.length;j++){
    const ids=[choices[i]!,choices[j]!];
    if(!ids.every(id=>canPlaySelectedEffectCard(s,ctx,effect,id))||!cardsCanPlayInAuthoredBatch(s,ids))continue;
    const batch=ids.map(cardInstanceId=>({type:'play_card' as const,cardInstanceId,faceDown:false}));
    if(batchSealCost(s,batch)>availablePlaySeals(s,ctx.controllerId)||!requiredPlayClosures(s,ctx.controllerId,batch))continue;
    const adjustments=jointAttackAdjustments(s,batch);
    const total=ids.reduce((sum,id)=>sum+Math.max(0,cardManaCost(s,id)+(adjustments.get(id)?.mana??0)-
      fierceMarchDiscount(s,ctx,effect,id)),0);
    if(total<=player(s,ctx.controllerId).mana)return true;
  }
  return false;
}

function canPlaySelectedEffectCard(s: GameState, ctx: EffectContext, effect: RuleNode, instanceId: string): boolean {
  const discount = fierceMarchDiscount(s, ctx, effect, instanceId);
  const failure = playFailure(s, ctx.controllerId, instanceId, effect.face === 'face_down', true, true, true, false, discount > 0);
  if (failure) return false;
  return discount === 0 || Math.max(0, cardManaCost(s, instanceId) - discount) <= player(s, ctx.controllerId).mana;
}

function carmillaVampirismCandidates(s: GameState, ctx: EffectContext): string[] {
  const a = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
  const winners = isCarmillaVampirism(a) ? vampirismTrustedWinners(s, ctx.sourceCardId, ctx.controllerId, ctx.event) : [];
  return winners.filter(id => {
    const donor = s.players.find(candidate => candidate.id === id && candidate.status === 'active');
    return !!donor && !isProtectedFromOpponentEffects(s, id, ctx.controllerId) &&
      vampirismTransferAmount(s, ctx, donor.mana) > 0;
  });
}
function candidates(s: GameState, ctx: EffectContext, target: RuleNode): string[] {
  if (target.id===MEDUSA_BELLEROPHON_TARGET) return ctx.abilityId===MEDUSA_BELLEROPHON_ABILITY
    ? bellerophonOptions(s,ctx,abilityDefinition(s,ctx.sourceCardId,ctx.abilityId)).map(o=>o.id) : [];
  if (target.id===ENKIDU_ENUMA_OPTION || target.id===ENKIDU_ENUMA_COMPANION) {
    const a=definition(s,ctx.sourceCardId)?.abilities.find(a=>a.id===ctx.abilityId);
    if (!a || !enumaReady(s,ctx.sourceCardId,a)) return [];
    const pairs=enumaCompanions(s,ctx.sourceCardId,ctx.controllerId);
    if (target.id===ENKIDU_ENUMA_COMPANION) return pairs;
    const loc=player(s,ctx.controllerId).locationId;
    return [...(pairs.length?['double']:[]),...(isBattlefield(s,loc)&&!isClosedBattlefield(s,loc)?['lock']:[])];
  }
  if (target.id===ENKIDU_ARMAMENT_PREFIX) return enkiduPrefixCandidates(s,ctx.sourceCardId,definition(s,ctx.sourceCardId)?.abilities.find(a=>a.id===ctx.abilityId));
  if (target.id===ENKIDU_ARMAMENT_HAND) return enkiduStackCandidates(s,ctx.sourceCardId,definition(s,ctx.sourceCardId)?.abilities.find(a=>a.id===ctx.abilityId));
  if (ctx.abilityId === BABYLON_CHOICE && target.id === BABYLON_CHOICE) {
    const options = availableBabylonOptions(s,ctx.controllerId,ctx.sourceCardId);
    return options.length ? babylonTarget(options).options.map(o=>o.id) : [];
  }
  if (ctx.abilityId === CARMILLA_VAMPIRISM)
    return target.id === CARMILLA_WINNER ? carmillaVampirismCandidates(s, ctx) : [];
  if (ctx.abilityId === HILDR_RECALL_ABILITY) {
    const hildr = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
    if (!isHildrRecallAbility(hildr)) return [];
    if (target.id === HILDR_ZONE) return hildrRecallZones(s, ctx.controllerId, ctx.sourceCardId);
    const chosenZone = hildrZone(ctx.selections[HILDR_ZONE]?.[0]);
    return chosenZone && target.id === hildrTargetId(chosenZone) ? hildrRecallOptions(s, ctx.controllerId, ctx.sourceCardId, chosenZone) : [];
  }
  if (nodes(target.conditions).some(c => !condition(s, ctx, c))) return [];
  if (target.type === 'choice') {
    const ability = ctx.abilityId ? abilityDefinition(s, ctx.sourceCardId, ctx.abilityId) : undefined;
    if (ability && isAcceptedDefinitionSetRelocationAbility(ability) && !canRelocateDefinitionSet(s, ctx, ability)) return [];
    const openingEffect = ability?.effects[0];
    return nodes(target.options).filter(option => {
      if (option.conditions !== undefined) {
        if (!isMovedThisRoundChoiceOptionGate(option.conditions) && !isManaThresholdChoiceOptionGate(option.conditions)) return false;
        if (!condition(s, ctx, option.conditions[0]!)) return false;
      }
      if (openingEffect?.type !== 'branch') return true;
      const branch = nodes(openingEffect.branches).find(branch => {
        const gate = node(branch.if);
        return gate.type === 'choice_is' && gate.choiceId === target.id && gate.value === str(option.id);
      });
      const payment = nodes(branch?.then)[0];
      if (payment?.type !== 'pay_mana' || typeof payment.amount !== 'number') return true;
      const amount = payment.amount;
      return Number.isSafeInteger(amount) && amount >= 0 && amount <= player(s, ctx.controllerId).mana;
    }).map(option => str(option.id));
  }
  if (target.type === 'event_card') {
    const rawZones = node(target.scope).zones;
    const zones = (Array.isArray(rawZones) ? rawZones : []).map((zone: unknown) => str(zone)) as EventRuleZone[];
    if (!zones.length || zones.some((zone) => !['event_deck', 'event_discard', 'event_outside_game', 'event_battlefield'].includes(zone))) {
      reject('unsupported', 'Event-card selection requires supported event zones');
    }
    return listEventRuleCandidates(s, runtime(s).pack, zones)
      .filter((candidate) => nodes(target.constraints).every((entry) => {
        if (entry.type === 'event_has_tag') return candidate.tags.includes(str(entry.tag));
        if (entry.type === 'event_in_set') return candidate.eventSetIds.includes(str(entry.eventSetId));
        return reject('unsupported', `Unsupported event-card constraint: ${str(entry.type)}`);
      }))
      .map((candidate) => candidate.token);
  }
  if (target.type === 'player') {


    const selectorIds = selectorPlayerIds(s, ctx, str(target.selector));
    const sourceAbility = target.selector === ENCOUNTERED_OPPONENT_SELECTOR && ctx.abilityId
      ? definition(s, ctx.sourceCardId)?.abilities.find(a => a.id === ctx.abilityId) : undefined;
    const encounterMove = sourceAbility && isAcceptedEncounterDiscardPowerAbility(sourceAbility);
    return s.players.filter(candidate => (selectorIds === null || selectorIds.includes(candidate.id)) &&
      (target.selector === 'frozen_battle_opponents' || candidate.status === 'active') &&
      (!encounterMove || canMoveEncounteredOpponent(s, ctx.controllerId, candidate)) &&
      nodes(target.constraints).every(c => {
        if (c.type === 'not_controller') return candidate.id !== ctx.controllerId;
        if (c.type === 'least_ruler_binding_count') return eligibleLeastBoundPlayerIds(s, ctx.controllerId, 2).includes(candidate.id);
        if (c.type === 'bound_by_controller_ruler_seal') return unspentRulerSealBindings(s, ctx.controllerId, candidate.id).length > 0;
        if (c.type === 'has_terrain') return hasTerrainAt(s, candidate.id, candidate.locationId) === (c.value !== false);

        if (c.type === 'at_battlefield') return isBattlefield(s, candidate.locationId);
        if (c.type === 'same_battlefield_as_controller') {
          const controllerLocationId = player(s, ctx.controllerId).locationId;
          return isBattlefield(s, controllerLocationId) && candidate.locationId === controllerLocationId;
        }
        if (c.type === 'existing_attack_controlled_by_target') {
          const filters = nodes(c.constraints);
          if (c.constraints !== undefined && (!Array.isArray(c.constraints) || !filters.length ||
              filters.some(rule => rule.type !== 'has_attribute' || !str(rule.attribute).trim() || Object.keys(rule).length !== 2))) return false;
          return s.cards.some(attack =>
            attack.controllerPlayerId === candidate.id &&
            ['field', 'attack_area'].includes(attack.zone) &&
            active(s, attack.instanceId) &&
            isAttack(definition(s, attack.instanceId)) &&
            filters.every(rule => constraint(s, ctx, attack, rule)));
        }
        return condition(s, { ...ctx, controllerId: candidate.id }, c);
      }))
      .map(candidate => candidate.id);
  }
  if (target.type === 'location') {
    const d=definition(s,ctx.sourceCardId), a=d?.abilities.find(x=>x.id===ctx.abilityId);
    if (target.id==='banquet-battlefield' && d && a && isShutenBanquetAbility(a,d.id)) {
      return getEnabledLocations(s.map,s.locationConfig).filter(l=>isBattlefield(s,l.id) && !isClosedBattlefield(s,l.id)).map(l=>l.id);
    }
    if (persistentMovementLockBlocksTarget(s, ctx, target)) return [];
    const setConstraints = nodes(target.constraints).filter(c =>
      c.type === 'any_enabled_location' || c.type === 'from_location_in' || c.type === 'not_location_kind' || c.type === 'location_kind' || c.type === 'ignore_engagement');
    if (setConstraints.some(c => c.type === 'any_enabled_location' || c.type === 'from_location_in')) {

      const from = player(s, ctx.controllerId).locationId;
      const enabled = getEnabledLocations(s.map, s.locationConfig);
      if (!from || !enabled.some(l => l.id === from)) return [];
      const requiredOrigins = nodes(target.constraints).filter(c => c.type === 'from_location_in')
        .flatMap(c => (Array.isArray(c.locationIds) ? c.locationIds : []).map(String));
      if (requiredOrigins.length > 0 && !requiredOrigins.includes(from)) return [];
      const locked = lockedBattlefieldIdsForMovement(s, ctx.controllerId);
      if (locked.has(from)) return [];
      // D5 · movement_lock：离开被锁的地点时没有任何合法目的地。
      if (movementLockAt(s, from, ctx.controllerId).blocksExit) return [];
      const constraints = nodes(target.constraints);
      const ignoresEngagement = constraints.some(c => c.type === 'ignore_engagement');
      const overrides = s.ruleOverrides
        ? ignoresEngagement
          ? { ...s.ruleOverrides, engagedPlayerIds: (s.ruleOverrides.engagedPlayerIds ?? []).filter(id => id !== ctx.controllerId) }
          : s.ruleOverrides
        : ignoresEngagement ? { engagedPlayerIds: [] as string[] } : undefined;
      const closed = new Set(Array.isArray(modeState(s).closedLocations) ? (modeState(s).closedLocations as string[]) : []);
      return enabled.filter(l => l.id !== from && !closed.has(l.id) && !locked.has(l.id) && !isMovementEdgeForbidden(s, ctx.controllerId, from, l.id) && !movementLockAt(s, l.id, ctx.controllerId).blocksEntry && constraints.every(c => locationConstraint(l, c)) && canOccupyLocation({
        map: s.map, config: s.locationConfig, locationId: l.id, movingPlayerId: ctx.controllerId,
        occupyingPlayerIds: s.players.filter(p => p.status === 'active' && p.id !== ctx.controllerId && p.locationId === l.id).map(p => p.id),
        ...(overrides ? { ruleOverrides: overrides } : {}),
      })).map(l => l.id);
    }
    const path = nodes(target.constraints).find(c => c.type === 'reachable_along_arrows');
    if (!path) reject('unsupported', 'Location selection requires a path constraint');
    const kindConstraints = nodes(target.constraints).filter(c => c.type === 'not_location_kind' || c.type === 'location_kind');
    const locked = lockedBattlefieldIdsForMovement(s, ctx.controllerId);
    const from = player(s, ctx.controllerId).locationId ?? '';
    if (locked.has(from) || movementLockAt(s, from, ctx.controllerId).blocksExit) return [];
    return getReachableLocationsAlongArrows(s, player(s, ctx.controllerId).locationId ?? '', Number(path.maxSteps), ctx.controllerId)
      .filter(id => { const l = s.map.locations.find(l => l.id === id)!;
        if (!kindConstraints.every(c => locationConstraint(l, c))) return false;
        if (locked.has(id) || isMovementEdgeForbidden(s, ctx.controllerId, from, id)) return false;
        if (movementLockAt(s, id, ctx.controllerId).blocksEntry) return false;
        return !l.occupancyLimit || s.players.filter(p => p.status === 'active' && p.id !== ctx.controllerId && p.locationId === id).length < l.occupancyLimit;
      });
  }
  const basePowerMatches = target.selector === 'same_base_power_non_residual_attacks'
    ? new Set(sameBasePowerCloseTargets(s, ctx)) : undefined;
  const scope = node(target.scope);
  const zones = (Array.isArray(scope.zone) ? scope.zone : [scope.zone]).map((entry) => str(entry) === 'battle_area' ? 'attack_area' : str(entry));
  const alreadySelected = new Set(Object.values(ctx.selections).flat());
  const ability = definition(s, ctx.sourceCardId)?.abilities.find((entry) => entry.id === ctx.abilityId);
  const recallTargetIds = target.id === 'active_definition_card' && ability && isAcceptedRecallActiveDefinitionJoinSourceAbility(ability)
    ? new Set(phase(s) === 'combat' && commanderSkillSourceAvailable(s, ctx.sourceCardId, ctx.controllerId)
      ? recallDefinitionSetCandidateIds(s, ctx.controllerId, ability) : []) : undefined;
  const faceDownEffectTarget = !!ability && isPlayActionRouteCandidate(ability) && str(ability.effects[0]?.target) === str(target.id);
  const playSelectedEffect = ability?.effects.find(e => e.type === 'play_selected_cards' && str(e.target) === str(target.id));
  const restrictedSkillSwapEffect = ability?.effects.find(e => e.type === 'discard_restricted_draw_to_play_skill' && str(e.skillTarget) === str(target.id));
  const restrictedSkillDiscount = restrictedSkillSwapEffect
    ? (restrictedSkillSwapEffect.manaDiscount === undefined ? 2 : Number(restrictedSkillSwapEffect.manaDiscount))
    : 0;
  const isCloseCardsTarget = !!ability?.effects.some(e => e.type === 'close_cards' && str(e.target) === str(target.id));
  const engagedOpponentIds = scope.controller === 'engaged_opponents_same_battlefield'
    ? new Set(selectorPlayerIds(s, ctx, 'engaged_opponents_same_battlefield') ?? [])
    : undefined;
  const revealBinding = typeof target.targetsFromBinding === 'string' ? ctx.bindings?.[target.targetsFromBinding] : undefined;
  const group = ability && approvedAdvanceGroup(ability);
  return s.cards.filter(c =>
    !isClosedTemporarySource(s, c.instanceId) &&
    (!hasTemporaryCopyTarget(ability, target.id) ||
      !!temporaryCopySource(s, ctx.controllerId, ctx.sourceCardId, c.instanceId)) &&
    (!recallTargetIds || recallTargetIds.has(c.instanceId)) &&
    (!basePowerMatches || basePowerMatches.has(c.instanceId)) &&
    (!group || group.target !== target.id || canPlayAdvanceGroup(s, ctx, c.instanceId, group)) &&
    (typeof target.targetsFromBinding !== 'string' || revealBinding?.effectType === 'reveal_hands' &&
      (revealBinding.revealedCards ?? []).some(entry => entry.cardId === c.instanceId && canPlayRevealedHandCard(s, ctx, entry))) &&
    !alreadySelected.has(c.instanceId) &&
    (engagedOpponentIds
      ? engagedOpponentIds.has(c.controllerPlayerId) && active(s, c.instanceId) && !runtime(s).cardState[c.instanceId]?.faceDown &&
        !isProtectedFromOpponentEffects(s, c.controllerPlayerId, ctx.controllerId) && (!isCloseCardsTarget || !isCardCloseForbidden(s, c.instanceId, ctx.controllerId))
      : (scope.controller === 'any' || c.controllerPlayerId === ctx.controllerId)) &&
    (scope.owner === 'any' || c.ownerPlayerId === ctx.controllerId || !scope.owner) &&
    zones.includes(c.zone) &&
    nodes(target.constraints).every(x => constraint(s, ctx, c, x)) &&
    (!faceDownEffectTarget || faceDownEffectPlayFailure(s, ctx.controllerId, c.instanceId) === undefined) &&
    (!playSelectedEffect || faceDownEffectTarget || canPlaySelectedEffectCard(s, ctx, playSelectedEffect, c.instanceId)) &&
    (!restrictedSkillSwapEffect || (playFailure(s, ctx.controllerId, c.instanceId, false, true, true, true, false, true, false, ['skill'], true) === undefined &&
      Math.max(0, cardManaCost(s, c.instanceId) - restrictedSkillDiscount) <= player(s, ctx.controllerId).mana))).map(c => c.instanceId);
}
// Read only successful server round-opening placement receipts, not the cards currently on the field.


const BATCH3_BLOOM = {
  'sc-mordred-3.noble-bloom': ['servant.mordred','servant.mordred.skill.sc-mordred-3'],

} as const;
function batch3BloomSource(abilityId:string) {
  return Object.prototype.hasOwnProperty.call(BATCH3_BLOOM,abilityId) ? BATCH3_BLOOM[abilityId as keyof typeof BATCH3_BLOOM] : undefined;
}
function batch3BattleHighestPaidNp(s: GameState, ctx: EffectContext): number | undefined {
  const event = ctx.event, r = runtime(s), round = s.round.roundNumber;
  const source = card(s,ctx.sourceCardId);
  const binding=batch3BloomSource(ctx.abilityId);
  if (!binding || source.definitionId !== binding[1] ||
      source.ownerPlayerId !== ctx.controllerId || source.controllerPlayerId !== ctx.controllerId ||
      player(s,ctx.controllerId).servantCardId !== binding[0] ||
      event?.type !== 'after_battle_result_determined' || !event.resultId || event.id !== event.resultId ||
      event.battlePhaseResolutionId !== 'battle-phase:' + round) return undefined;
  const proof = r.trustedBattleResultSnapshots?.[event.resultId];
  if (!proof || proof.battleId !== event.battleId || proof.battlePhaseResolutionId !== event.battlePhaseResolutionId ||
      proof.battlefieldId !== event.battlefieldId || event.locationId !== proof.battlefieldId) return undefined;
  const terminal = r.pendingBattleTerminalEvent;
  const battle = terminal?.battlePhaseResolutionId === proof.battlePhaseResolutionId && terminal.resultIds?.includes(proof.resultId)
    ? terminal.battleOutcomes?.find(row => row.battlefieldId === proof.battlefieldId) : undefined;
  const participants = new Set(battle?.participantPlayerIds);
  if (!participants.has(ctx.controllerId)) return undefined;
  let highest = -1, own = -1;
  for (const instance of s.cards) {
    const state = r.cardState[instance.instanceId], paid = state?.paidManaOnPlay;
    if (!participants.has(instance.controllerPlayerId) || instance.zone !== 'attack_area' ||
        state?.active !== true || state.faceDown || state.playedRound !== round || state.temporaryAttack ||
        typeof paid !== 'number' || !Number.isSafeInteger(paid) || paid < 0 ||
        !r.attackPlayFacts?.some(fact => fact.round === round && fact.instanceId === instance.instanceId &&
          fact.playerId === instance.controllerPlayerId && !fact.faceDown) ||
        !getEffectiveCardAttributes(s,instance.instanceId).includes('宝具')) continue;
    highest = Math.max(highest,paid);
    if (instance.controllerPlayerId === ctx.controllerId) own = Math.max(own,paid);
  }
  return own >= 0 && own === highest ? own : undefined;
}

function chironBattleCandidate(s: GameState, ctx: EffectContext, candidate: CardInstance, opponent: boolean): boolean {
  const event = ctx.event;
  if (phase(s) !== 'combat' || event?.type !== 'after_battle_result_determined' || !event.resultId ||
      event.id !== event.resultId || !event.battlefieldId || !event.battleId?.startsWith('battle-phase:' + s.round.roundNumber + ':battle:' + event.battlefieldId + ':') ||
      card(s,ctx.sourceCardId).definitionId !== 'servant.chiron.skill.sc-chiron-2' ||
      card(s,ctx.sourceCardId).controllerPlayerId !== ctx.controllerId || card(s,ctx.sourceCardId).zone !== 'skill') return false;
  const proof = runtime(s).trustedBattleResultSnapshots?.[event.resultId];
  const fact = runtime(s).battleBasicCardFacts?.[event.battlefieldId];
  const state = runtime(s).cardState[candidate.instanceId];
  return !!proof && proof.battleId === event.battleId && proof.battlefieldId === event.battlefieldId &&
    proof.battlePhaseResolutionId === 'battle-phase:' + s.round.roundNumber && fact?.round === s.round.roundNumber &&
    Object.prototype.hasOwnProperty.call(fact.byPlayer,ctx.controllerId) && Object.prototype.hasOwnProperty.call(fact.byPlayer,candidate.controllerPlayerId) &&
    (opponent ? candidate.controllerPlayerId !== ctx.controllerId : candidate.controllerPlayerId === ctx.controllerId) &&
    fact.byPlayer[candidate.controllerPlayerId]?.includes(candidate.instanceId) === true &&
    candidate.zone === 'attack_area' && state?.active === true && !state.faceDown && !state.temporaryAttack &&
    definition(s,candidate.instanceId)?.cardType === 'basic_attack' &&
    player(s,candidate.controllerPlayerId).status === 'active' &&
    !isProtectedFromOpponentEffects(s,candidate.controllerPlayerId,ctx.controllerId);
}

function trustedBattlePowerSnapshot(event: AbilityEvent | undefined): { participantIds: string[]; powers: Record<string, number> } | undefined {
  const participantIds = event?.battleParticipantIds;
  const powers = event?.battleParticipantPowers;
  if (!Array.isArray(participantIds) || !powers || new Set(participantIds).size !== participantIds.length) return undefined;
  if (Object.keys(powers).length !== participantIds.length || participantIds.some((playerId) => !Number.isFinite(powers[playerId]))) return undefined;
  return { participantIds: [...participantIds], powers: { ...powers } };
}

function controllerIsStrictSecondBattlePower(event: AbilityEvent | undefined, controllerId: string): boolean {
  const snapshot = trustedBattlePowerSnapshot(event);
  if (!snapshot || snapshot.participantIds.length < 3 || !snapshot.participantIds.includes(controllerId)) return false;
  const opponents = snapshot.participantIds.filter((playerId) => playerId !== controllerId);
  const ownPower = snapshot.powers[controllerId]!;
  const highest = Math.max(...opponents.map((playerId) => snapshot.powers[playerId]!));
  if (!Number.isFinite(ownPower) || !Number.isFinite(highest) || ownPower >= highest) return false;
  return !opponents.some((playerId) => snapshot.powers[playerId] !== highest && snapshot.powers[playerId]! > ownPower);
}

function highestPowerOpponents(event: AbilityEvent, controllerId: string): string[] {
  const snapshot = trustedBattlePowerSnapshot(event);
  if (!snapshot || !controllerIsStrictSecondBattlePower(event, controllerId)) reject('invalid_event', 'Presence Concealment requires a trusted strict-second battle Power snapshot');
  const opponents = snapshot.participantIds.filter((playerId) => playerId !== controllerId);
  const highest = Math.max(...opponents.map((playerId) => snapshot.powers[playerId]!));
  return opponents.filter((playerId) => snapshot.powers[playerId] === highest);
}

export function isEventPlayerRelationCondition(c: RuleNode): boolean {
  return ['event_player_is_controller', 'event_player_is_opponent'].includes(str(c.type)) &&
    Object.keys(c).every((key) => key === 'type');
}

function eventPlayerRelationCondition(s: GameState, ctx: EffectContext, c: RuleNode): boolean {
  if (!isEventPlayerRelationCondition(c)) reject('unsupported', 'Unsupported event-player relation condition shape');
  const eventPlayerId = ctx.event?.playerId;
  if (!eventPlayerId || !s.players.some((candidate) => candidate.id === eventPlayerId)) return false;
  return c.type === 'event_player_is_controller'
    ? eventPlayerId === ctx.controllerId
    : eventPlayerId !== ctx.controllerId;
}

export function isSourceStateCondition(c: RuleNode): boolean {
  return ['source_active', 'source_owned'].includes(str(c.type)) &&
    Object.keys(c).every((key) => key === 'type');
}

function sourceStateCondition(s: GameState, ctx: EffectContext, c: RuleNode): boolean {
  if (!isSourceStateCondition(c)) reject('unsupported', 'Unsupported source-state condition shape');
  const source = s.cards.find((candidate) => candidate.instanceId === ctx.sourceCardId);
  if (!source) return false;
  return c.type === 'source_active'
    ? active(s, source.instanceId)
    : source.ownerPlayerId === ctx.controllerId;
}

export function isEventCombatOutcomeCondition(c: RuleNode): boolean {
  return ['event_player_won_combat', 'event_player_lost_combat'].includes(str(c.type)) &&
    Object.keys(c).every((key) => key === 'type');
}

function eventCombatOutcomeCondition(s: GameState, ctx: EffectContext, c: RuleNode): boolean {
  if (!isEventCombatOutcomeCondition(c)) reject('unsupported', 'Unsupported event combat outcome condition shape');
  const eventPlayerId = ctx.event?.playerId;
  const result = ctx.event?.battleResult;
  if (!eventPlayerId || !s.players.some((candidate) => candidate.id === eventPlayerId) || !result ||
    !Array.isArray(result.winners) || !Array.isArray(result.loserIds)) return false;
  const knownPlayerIds = new Set(s.players.map((candidate) => candidate.id));
  const winners = result.winners;
  const losers = result.loserIds;
  if ([...winners, ...losers].some((playerId) => !knownPlayerIds.has(playerId)) ||
    new Set(winners).size !== winners.length || new Set(losers).size !== losers.length ||
    winners.some((playerId) => losers.includes(playerId))) return false;
  return c.type === 'event_player_won_combat'
    ? winners.includes(eventPlayerId)
    : losers.includes(eventPlayerId);
}

/** Public preview of legal target candidates for a declared target node (UI/verification use). */
export function resolveTargetCandidates(s: GameState, controllerId: string, sourceCardId: string, target: RuleNode): string[] {
  const ctx: EffectContext = { controllerId, sourceCardId, abilityId: '', variables: {}, selections: {} };
  return candidates(s, ctx, target);
}

function condition(s: GameState, ctx: EffectContext, c: RuleNode): boolean {
  if (!c || typeof c !== 'object') reject('unsupported', 'Unsupported condition');
  if (c.expr === 'controller_at_battlefield') return isBattlefield(s, player(s, ctx.controllerId).locationId);
  if (c.negated === true) {
    return c.type === 'controller_at_battlefield'
      ? Boolean(player(s, ctx.controllerId).locationId) && !isBattlefield(s, player(s, ctx.controllerId).locationId)
      : !condition(s, ctx, { ...c, negated: undefined });
  }
  const p = player(s, ctx.controllerId);
  switch (c.type) {
    case 'close_active_controlled_card':
      return isCloseActiveControlledCardRequirement(c) && !!activeClosePrerequisite(s, ctx.controllerId, c);
    case 'robin_no_other_skill_in_batch': return Object.keys(c).length===1 && definition(s,ctx.sourceCardId)?.id===ROBIN_MASK;
    case 'skill_zone_mana_at_least': {
      if (card(s, ctx.sourceCardId).zone !== 'skill' || p.mana >= Number(c.value)) return true;
      const cardDef = definition(s, ctx.sourceCardId);
      if (c.value === 8 && Object.keys(c).every(k => k === 'type' || k === 'value' || (k === 'negated' && c.negated === undefined)) &&
          hasActivatedOrtlindeMana(s, card(s, ctx.sourceCardId))) return true;
      if (cardDef && (hasPlayRuleException(cardDef, 'skill_zone_mana_at_least') || hasControllerSkillManaException(s, ctx.controllerId))) return true;
      return false;
    }
    case 'event_location_is_source_event_battlefield': return !!ctx.eventSource &&
      (ctx.event?.locationId ?? ctx.event?.battlefieldId) === ctx.eventSource.locationId;
    case 'combat_occurs_at_source_event_battlefield': return !!ctx.eventSource &&
      (ctx.event?.battlefieldId ?? ctx.event?.locationId) === ctx.eventSource.locationId;
    case 'has_terrain': return hasTerrainAt(s, p.id, p.locationId) === (c.value !== false);
    case 'controller_at_battlefield': return isBattlefield(s, p.locationId);
    case 'molay_is_foreigner': return ctx.abilityId==='sc-molay-3.foreigner-defeat' && molayIsForeigner(s,p.id);
    case 'ryouma_blade_was_used':
      return ctx.abilityId===RYOUMA_BLADE_CLOSE && exactRyoumaSource(s,ctx.sourceCardId,ctx.abilityId) &&
        ctx.event?.type==='round_end' && runtime(s).usedAbilities[ryoumaBladeUsedKey(ctx.sourceCardId)]===s.round.roundNumber;
    case 'nursery_grief_matches_engaged_basic': {
      const terminal = runtime(s).pendingBattleTerminalEvent;
      const expected = 'battle-phase:' + s.round.roundNumber + ':after_battle_ended';
      if (ctx.abilityId !== NURSERY_GRIEF_ABILITY || !isNurseryGriefSource(s, ctx.sourceCardId) ||
          !active(s, ctx.sourceCardId) || terminal?.id !== expected || ctx.event?.id !== expected ||
          runtime(s).battleTerminalRefundEventId !== expected) return false;
      return (terminal.battleOutcomes ?? []).some(battle => battle.participantPlayerIds?.includes(p.id) &&
        s.cards.some(attack => attack.zone === 'attack_area' && attack.controllerPlayerId !== p.id &&
          battle.participantPlayerIds?.includes(attack.controllerPlayerId) &&
          active(s, attack.instanceId) && !runtime(s).cardState[attack.instanceId]?.faceDown &&
          definition(s, attack.instanceId)?.cardType === 'basic_attack' &&
          runtime(s).abilityUsage[nurseryGriefMarker(s, ctx.sourceCardId, attack.definitionId)] === 1));
    }
    case 'kotarou_used_presence_concealment': {
      const terminal = runtime(s).pendingBattleTerminalEvent;
      const expected = 'battle-phase:' + s.round.roundNumber + ':after_battle_ended';
      if (ctx.abilityId !== 'sc-kotarou-2.wind-crane' ||
          card(s, ctx.sourceCardId).definitionId !== 'servant.kotarou.skill.sc-kotarou-2' ||
          !active(s, ctx.sourceCardId) || terminal?.id !== expected || ctx.event?.id !== expected ||
          runtime(s).battleTerminalRefundEventId !== expected) return false;
      return s.cards.some(physical => {
        if (physical.controllerPlayerId !== p.id || physical.ownerPlayerId !== p.id ||
            physical.definitionId !== 'servant.kotarou.skill.sc-kotarou-1') return false;
        const ability = definition(s, physical.instanceId)?.abilities.find(a => a.id === 'sc-kotarou-1.presence-concealment');
        return !!ability && (runtime(s).abilityUsage[abilityUsageKey(s, physical.instanceId, ability, 'per_round')] ?? 0) > 0;
      });
    }
    case 'edison_wfd_has_battle_magic': {
      const source = card(s, ctx.sourceCardId);
      const terminal = runtime(s).pendingBattleTerminalEvent;
      const phaseId = `battle-phase:${s.round.roundNumber}`;
      if (source.definitionId !== 'servant.edison.skill.sc-edison-3' ||
          ctx.abilityId !== 'sc-edison-3.close-after-magic-battle' || !active(s, source.instanceId) ||
          terminal?.id !== ctx.event?.id || terminal?.id !== `${phaseId}:after_battle_ended` ||
          runtime(s).battleTerminalRefundEventId !== terminal.id) return false;
      return (terminal.battleOutcomes ?? []).some(battle =>
        battle.participantPlayerIds?.includes(p.id) && s.cards.some(attack =>
          attack.zone === 'attack_area' && battle.participantPlayerIds?.includes(attack.controllerPlayerId) &&
          active(s, attack.instanceId) && !runtime(s).cardState[attack.instanceId]?.faceDown &&
          isAttack(definition(s, attack.instanceId)) && getEffectiveCardAttributes(s, attack.instanceId).includes('魔术')));
    }
    case 'controller_engaged_in_battle': return Array.isArray(ctx.event?.battleParticipantIds) && ctx.event.battleParticipantIds.includes(ctx.controllerId);
    case 'card_placed_at_other_location': {
      const targetCardId = str(c.cardId);
      const currentLoc = p.locationId;
      if (!targetCardId || !currentLoc) return false;
      return s.cards.some(entry =>
        entry.controllerPlayerId === ctx.controllerId &&
        entry.zone === 'field' &&
        entry.definitionId === targetCardId &&
        active(s, entry.instanceId) &&
        !!runtime(s).cardState[entry.instanceId]?.boardLocationId &&
        runtime(s).cardState[entry.instanceId]!.boardLocationId !== currentLoc);
    }
    // D5 · 「进入某地点时」类触发用：判据是**触发事件发生的地点**，不是施动者此刻所在的位置。
    case 'event_location_is': return !!ctx.event && str(ctx.event.locationId) === str(c.locationId);
    case 'controller_at_battlefield_with_exactly_one_opponent': return isBattlefield(s, p.locationId) &&
      s.players.filter(other => other.id !== p.id && other.status === 'active' && sameBattlefield(s, p.locationId, other.locationId)).length === 1;
    case 'controller_alone_at_battlefield': return isBattlefield(s, p.locationId) &&
      !s.players.some(other => other.id !== p.id && other.status === 'active' && other.locationId === p.locationId) &&
      !s.ruleOverrides?.engagedPlayerIds?.includes(p.id);
    case 'played_with_basic_attack': return ctx.event?.playedCards?.some(c => c.instanceId !== ctx.sourceCardId &&
      c.controllerId === ctx.controllerId && c.cardType === 'basic_attack' && !c.faceDown) ?? false;
    case 'event_played_card_has_attribute': return ctx.event?.playedCards?.some((played) => {
      if (played.instanceId === ctx.sourceCardId || played.controllerId !== ctx.controllerId || played.faceDown) return false;
      return getEffectiveCardAttributes(s, played.instanceId).includes(str(c.attribute));
    }) ?? false;
    case 'controller_mana_at_least': case 'min_mana': return p.mana >= Number(c.value);
    case 'source_card_in_zone': return card(s, ctx.sourceCardId).zone === c.zone || (c.zone === 'field' && card(s, ctx.sourceCardId).zone === 'attack_area');
    case 'controller_has_two_distinct_attribute_basic_attacks': return hijikataDistinctBasicAttacks(s, ctx.controllerId);
    case 'card_not_on_board': return !s.cards.some(candidate => candidate.definitionId === c.cardId && candidate.controllerPlayerId === ctx.controllerId && ['field','attack_area'].includes(candidate.zone));
    case 'card_on_controller_battlefield': return s.cards.some(candidate => candidate.definitionId === c.cardId && candidate.controllerPlayerId === ctx.controllerId && ['field','attack_area'].includes(candidate.zone) && runtime(s).cardState[candidate.instanceId]?.boardLocationId === p.locationId);
    case 'controller_at_location_kind': {
      const kind = str(c.locationKind);
      if (kind === '侦察' || kind === '侦查') return p.locationId === 'recon';
      if (!kind) return false;
      // A2/D3：地点种类既可按 canonical id（如 magic_workshop），也可按 tag（如 support_location）。
      const current = s.map.locations.find((location) => location.id === p.locationId);
      if (!current) return false;
      return current.id === kind || (current.tags ?? []).includes(kind) ||
        (kind === 'workshop' && current.id === 'magic_workshop');
    }
    case 'controller_servant_revealed': return runtime(s).revealedServants.includes(ctx.controllerId);
    case 'active_opponents_count_equals': return s.players.filter(pl => pl.status === 'active' && pl.id !== ctx.controllerId).length === Number(c.count);
    case 'sole_play_this_round':
      return !s.cards.some(entry => entry.controllerPlayerId === ctx.controllerId &&
        runtime(s).cardState[entry.instanceId]?.playedRound === s.round.roundNumber);
    case 'source_revealed':
      return isSourceRevealedCondition(c) && card(s, ctx.sourceCardId).ownerPlayerId === ctx.controllerId &&
        card(s, ctx.sourceCardId).controllerPlayerId === ctx.controllerId && physicalCardWasRevealed(s, ctx.sourceCardId);
    case 'source_reversed': {
      const reversed = runtime(s).cardState[ctx.sourceCardId]?.reversed === true;
      return c.negated === true ? !reversed : reversed;
    }
    case 'can_adjust_mana': return !timedResourceSuppressed(s,'mana_gain',p.id) && !runtime(s).manaGainBlocked.includes(p.id) &&
      !isManaGainForbiddenByActiveSourceLocationAura(s, p.id) && p.mana < (runtime(s).manaCaps[p.id] ?? 12);
    case 'controller_strict_second_battle_power': return controllerIsStrictSecondBattlePower(ctx.event, p.id);
    case STRONGER_MATCHING_ATTACK_WIN_CONDITION: {
      const terminal = runtime(s).pendingBattleTerminalEvent;
      const phaseId = `battle-phase:${s.round.roundNumber}`;
      return !!terminal && ctx.event?.id === terminal.id && terminal.id === `${phaseId}:after_battle_ended` &&
        ctx.event.type === 'after_battle_ended' && terminal.battlePhaseResolutionId === phaseId &&
        (s.abilityRuntime?.pendingPostBattleEvents?.length ?? 0) === 0 &&
        terminal.battleOutcomes?.some(outcome => outcome.strongerMatchingAttackWinnerIds?.includes(ctx.controllerId)) === true;
    }
    case 'has_player_status': {
      const id = str(c.statusId);
      return hasPlayerStatus(s, p.id, id) || (id === 'poisoned' && liveOngoing(s).some(item => {
        if (item.abilityId !== ROBIN_BOW_POISON || item.sourceMustRemainActive !== false ||
            item.expiresAtRound !== item.startRound + 2 || item.startRound > s.round.roundNumber) return false;
        const origin = s.cards.find(card => card.instanceId === item.sourceCardId);
        return origin?.definitionId === ROBIN_BOW_CARD && item.ruleModifiers.some(m =>
          m.definition.rule === ROBIN_BOW_EFFECT && Array.isArray(m.definition.targetPlayerIds) &&
          m.definition.targetPlayerIds.includes(p.id));
      }));
    }
    case 'controller_won_terminal_battle':
      return frozenTerminalBattle(s, p.id, ctx.event)?.winnerPlayerIds.includes(p.id) ?? false;
    case 'controller_won_battle': return ctx.event?.battleResult?.winners.includes(p.id) ?? false;
    case 'controller_used_command_spell_this_round': {
      const directives = (modeState(s).masterDirectives as Array<Record<string, unknown>> | undefined) ?? [];
      return directives.some(entry => entry.controllerId === p.id && str(entry.directive) === 'spend_command_spell' &&
        Number(entry.round ?? s.round.roundNumber) === s.round.roundNumber);
    }
    case 'directive_recorded_this_round': {
      const entries = (modeState(s).masterDirectives as Array<Record<string, unknown>> | undefined) ?? [];
      return entries.some(entry => entry.controllerId === p.id && entry.directive === str(c.directive) &&
        Number(entry.round ?? s.round.roundNumber) === s.round.roundNumber);
    }
    case 'binding_cards_lack_attribute': {
      const binding = ctx.bindings?.[str(c.binding)];
      const wanted = Array.isArray(c.attributes) ? c.attributes.map(String) : [];
      const cards = (binding?.affectedCards ?? []).filter(card => !card.redacted);
      if (cards.length === 0) return false;
      return cards.every(card => !(card.attributes ?? []).some(attribute => wanted.includes(attribute)));
    }
    case 'controller_loses_battle': return !(ctx.event?.battleResult?.winners.includes(p.id) ?? true);
    case 'controller_sole_winner': return ctx.event?.battleResult?.winners.length === 1 && ctx.event.battleResult.winners[0] === p.id;
    case 'event_player_is_controller':
    case 'event_player_is_opponent': return eventPlayerRelationCondition(s, ctx, c);
    case 'event_battlefield_equals_controller':
      return terminalBattleOpponentCount(s, ctx.controllerId, ctx.event) !== undefined;
    case 'event_battle_opponent_count_at_least':
      return c.count === 2 && (terminalBattleOpponentCount(s, ctx.controllerId, ctx.event) ?? -1) >= c.count;
    case 'card_count_at_least': return definitionSetActiveCountCondition(s, ctx, c);
    case 'source_active':
    case 'source_owned': return sourceStateCondition(s, ctx, c);
    case 'event_player_won_combat':
    case 'event_player_lost_combat': return eventCombatOutcomeCondition(s, ctx, c);
    case 'event_controller_was_engaged_before_entry': {
      if (!isAcceptedPreEntryEngagementCondition(c)) reject('unsupported', 'Unsupported pre-entry engagement condition');
      if (ctx.event?.type !== 'after_controller_enters_location') return false;
      const ids = ctx.event.preEntryEngagedPlayerIds;
      if (!Array.isArray(ids) || new Set(ids).size !== ids.length || ids.some(id =>
          typeof id !== 'string' || !s.players.some(player => player.id === id))) {
        return reject('invalid_event', 'Pre-entry engagement requires a trusted movement snapshot');
      }
      return ids.includes(ctx.controllerId);
    }
    case 'event_location_equals_controller': {
      if (!isAcceptedEventLocationEqualsControllerCondition(c)) {
        return reject('unsupported', 'Unsupported event-location relation condition shape');
      }
      return eventLocationEqualsController(s, ctx.controllerId, ctx.event);
    }
    case 'player_flag_number_not_current_round': {
      if (isAcceptedCurrentRoundCombatLossAbsenceCondition(c)) return currentRoundCombatLossAbsent(s, ctx.controllerId, ctx.event);
      if (isAcceptedCurrentRoundCombatWinAbsenceCondition(c)) return currentRoundCombatWinAbsent(s, ctx.controllerId, ctx.event);
      return reject('unsupported', c.key === 'combatWinRound'
        ? 'Unsupported current-round combat-win absence condition shape'
        : 'Unsupported current-round combat-loss absence condition shape');
    }
    case 'controller_seat_in_first_half': {
      const activePlayers = orderedRoundPlayers(s);
      const firstHalfCount = Math.floor(activePlayers.length / 2);
      const playerIndex = activePlayers.findIndex(candidate => candidate.id === ctx.controllerId);
      return playerIndex >= 0 && playerIndex < firstHalfCount;
    }
    case 'exists_target': {
      const t = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId).targets.find(t => t.id === c.targetRef);
      return !!t && candidates(s, ctx, t).length > 0;
    }
    case 'not': {
      const inner = node(c.condition);
      if (inner.type === 'controller_at_battlefield') return Boolean(p.locationId) && !isBattlefield(s, p.locationId);
      return !condition(s, ctx, inner);
    }
    case 'or': return nodes(c.conditions).some(x => condition(s, ctx, x));
    case 'and': return nodes(c.conditions).every(x => condition(s, ctx, x));
    case 'not_controller': return true;
    case 'at_battlefield': return isBattlefield(s, p.locationId);
    case 'selected_count_at_least': return (ctx.selections[str(c.targetRef)] ?? []).length >= Number(c.value ?? 1);
    case 'choice_is': return (ctx.selections[str(c.choiceId)] ?? []).includes(str(c.value));
    case 'controller_played_highest_cost_noble_phantasm_in_battle_this_round': {
      if (batch3BloomSource(ctx.abilityId)) return batch3BattleHighestPaidNp(s,ctx) !== undefined;
      const costs = runtime(s).noblePhantasmCostsThisRound[ctx.controllerId] ?? [];
      return costs.length > 0 && costs.some(entry => entry.cost === Math.max(...costs.map(entry => entry.cost)));
    }
    case 'highest_cost_noble_phantasm_cost_at_least': {
      if (batch3BloomSource(ctx.abilityId)) return (batch3BattleHighestPaidNp(s,ctx) ?? -1) >= Number(c.value ?? 0);
      const costs = runtime(s).noblePhantasmCostsThisRound[ctx.controllerId] ?? [];
      return costs.length > 0 && Math.max(...costs.map(entry => entry.cost)) >= Number(c.value ?? 0);
    }
    case 'gt': case 'lte': {
      const left = typeof c.left === 'string' ? { var: c.left } : c.left;
      const right = typeof c.right === 'string' ? { var: c.right } : c.right;
      return numeric(s, ctx, { op: c.type, args: [left, right] }) === 1;
    }
    default: {
      // Try extended conditions handler
      if (checkExtendedCondition(s, ctx.controllerId, c)) return true;
      return reject('unsupported', `Unsupported condition: ${str(c.type)}`);
    }
  }
}
function hasPlayRuleException(d: AuthoringCard, rule: string): boolean {
  const equivalent = rule === 'skill_zone_mana_at_least' ? ['skill_zone_mana_at_least', 'skill_zone_mana_requirement'] : [rule];
  return d.abilities.some(a => a.execution.mode === 'automatic' && a.ruleModifiers.some(m =>
    m.operation === 'ignore' && equivalent.includes(str(m.rule)) && ['this_card', 'source_card', ''].includes(str(node(m.scope).object))));
}
const ROBIN_MASK = 'servant.robin.skill.sc-robin-2';
function cardsCanPlayInAuthoredBatch(s: GameState, ids: readonly string[]): boolean {
  if (!cardsCanPlayTogether(s, ids)) return false;
  const definitions = ids.map(id=>definition(s,id));
  return !definitions.some((d,i)=>d?.id===ROBIN_MASK &&
    d.playRequirements.some(r=>r.type==='robin_no_other_skill_in_batch') &&
    definitions.some((other,j)=>j!==i && (other?.cardType==='servant_skill'||other?.cardType==='master_skill')));
}
function hasControllerSkillManaException(s: GameState, controllerId: string): boolean {
  const controller = player(s,controllerId);
  if (controller.status !== 'active') return false;
  return s.cards.some(source => {
    if (source.controllerPlayerId !== controllerId || source.ownerPlayerId !== controllerId) return false;
    const d = definition(s,source.instanceId) as ExecutableCardDefinition | undefined;
    if (!d || !d.abilities.some(a=>isAcceptedControllerSkillManaException(a))) return false;
    if (d.cardType === 'master_skill') return source.zone === 'skill' && d.ownerId === controller.masterCardId && !runtime(s).cardState[source.instanceId]?.faceDown;
    return active(s,source.instanceId);
  });
}
function shutenDeliriumApplies(s:GameState,id:string):boolean {
  return runtime(s).ongoingEffects.some(o=>o.abilityId==='sc-shuten-2.delirium' && ongoingRetained(s,o) && o.startRound===s.round.roundNumber &&
    o.ruleModifiers.some(m=>m.definition.rule===SHUTEN_DELIRIUM && (node(m.definition.scope).cardIds as string[] | undefined)?.includes(id)));
}
function usedDuringShutenDelirium(s:GameState,id:string):boolean {
  return (runtime(s).attackPlayFacts??[]).some(f=>f.instanceId===id && f.round===s.round.roundNumber);
}
/** Before Session's ordinary attack-area sweep, consume used physical non-residual attacks. */
function settleShutenDeliriumCleanup(s:GameState):void {
  const r=runtime(s);
  if (!r.ongoingEffects.some(o=>o.abilityId==='sc-shuten-2.delirium')) return;
  const used=new Set((r.attackPlayFacts??[]).filter(f=>f.round===s.round.roundNumber).map(f=>f.instanceId));
  for (const c of s.cards) {
    const id=c.instanceId, cs=r.cardState[id];
    if (!cs || c.zone==='removed_from_game' || cs.temporaryAttack || !used.has(id) ||
        !shutenDeliriumApplies(s,id) || residualAttackInstance(s,id)) continue;
    if (c.zone==='attack_area') cs.removeAtRoundEnd=true;
    else {
      moveCard(s,id,'removed_from_game');
      c.controllerPlayerId=c.ownerPlayerId;
      cs.faceDown=false;
      r.events.push({type:'attack_area_card_removed',playerId:c.ownerPlayerId,cardInstanceId:id,toZone:'removed_from_game'});
    }
  }
}

function perGamePlayLimit(d: AuthoringCard): { key: string; uses: number } | undefined {
  const limiter = d.abilities.find(a => a.execution.mode === 'automatic' && node(a.limit).type === 'per_game' && node(a.limit).scope === 'this_card');
  return limiter ? { key: limiter.id, uses: Number(node(limiter.limit).uses ?? 1) } : undefined;
}
const BOUDICA_WHEEL_CARD = 'servant.boudica.skill.sc-boudica-1';
const BOUDICA_WHEEL_RELEASE = BOUDICA_WHEEL_CARD + '.release';
function hasExactBoudicaWheelPlayLimit(d: AuthoringCard | undefined): boolean {
  return d?.id === BOUDICA_WHEEL_CARD && d.cardType === 'servant_skill' &&
    d.abilities.some(a => a.id === BOUDICA_WHEEL_RELEASE && a.kind === 'declaration_reveal' &&
      a.execution.mode === 'automatic' && a.activation.trigger === 'on_use_declared' &&
      a.limit.type === 'per_game' && a.limit.scope === 'this_card' && a.limit.uses === 1);
}
function acceptedSkillUseForbidApplies(s: GameState, modifierControllerId: string, modifierSourceId: string, targetPlayerId: string, targetSourceId: string, modifier: RuleNode): boolean {
  const variant = classifyAcceptedSkillUseForbidModifier(modifier);
  if (!variant) return false;
  const source = s.cards.find((candidate) => candidate.instanceId === modifierSourceId);
  const target = s.cards.find((candidate) => candidate.instanceId === targetSourceId);
  const targetDefinition = definition(s, targetSourceId);
  if (!source || !target || !targetDefinition || !['master_skill', 'servant_skill'].includes(targetDefinition.cardType)) return false;
  if (source.controllerPlayerId !== modifierControllerId) return false;
  const sourceLocation = player(s, source.controllerPlayerId).locationId;
  const targetLocation = player(s, targetPlayerId).locationId;
  if (!sourceLocation || targetLocation !== sourceLocation) return false;
  if (variant === 'same_location_true_name_off_attack') {
    return target.zone !== 'attack_area' && definitionHasStructuralTrueNameRelease(targetDefinition);
  }
  return targetPlayerId !== modifierControllerId && target.zone === 'skill' && runtime(s).cardState[targetSourceId]?.faceDown === true;
}
/** Narrow existing normalized contract; extra phase/cost/selector semantics are not ignored. */
function isStaticWhileActiveAttributeForbid(a: AuthoringAbility): boolean {
  if (!['passive', 'residual'].includes(a.kind) || a.execution.mode !== 'automatic' ||
      a.activation.trigger !== 'while_active' || Object.keys(a.activation).some(k => k !== 'trigger') ||
      a.effects.length || a.targets.length || a.cost.length || a.creates.length || (a.bindings?.length ?? 0) ||
      Object.keys(a.lifecycle).length || Object.keys(a.limit).length || Object.keys(a.visibility).length ||
      Object.keys(a.responseWindow).some(k => !['order', 'passBehavior'].includes(k)) ||
      (a.responseWindow.order !== undefined && a.responseWindow.order !== 'turn_order') ||
      (a.responseWindow.passBehavior !== undefined && a.responseWindow.passBehavior !== 'decline_this_window') ||
      Object.keys(a.execution).some(k => !['mode', 'allowedOperations', 'hostOps'].includes(k)) || a.ruleModifiers.length !== 1) return false;
  if (!a.conditions.every(c => c.type === 'controller_mana_at_least' &&
      Object.keys(c).every(k => ['type', 'value', 'negated'].includes(k)) &&
      typeof c.value === 'number' && Number.isSafeInteger(c.value) && c.value >= 0 &&
      (c.negated === undefined || typeof c.negated === 'boolean'))) return false;
  for (const key of ['hostOps', 'allowedOperations']) {
    const operations = node(a.execution)[key];
    if (operations === undefined) continue;
    if (!Array.isArray(operations) || (operations.length !== 0 &&
        !(operations.length === hostOperations.length && hostOperations.every((op, i) => operations[i] === op)))) return false;
  }
  const m = a.ruleModifiers[0]!, scope = node(m.scope), lifecycle = node(m.lifecycle);
  return Object.keys(m).every(k => ['id', 'printedClause', 'type', 'operation', 'rule', 'scope', 'lifecycle'].includes(k)) &&
    (m.type === undefined || m.type === 'restriction') && m.operation === 'forbid' && m.rule === 'play_card_attribute' &&
    scope.subject === 'engaged_opponents_same_battlefield' && typeof scope.attribute === 'string' &&
    Object.keys(scope).every(k => ['subject', 'attribute'].includes(k)) &&
    Object.keys(lifecycle).every(k => k === 'duration') && lifecycle.duration === 'while_active';
}
function staticWhileActiveSkillUseForbidRules(s: GameState, playerId: string, sourceId: string): string[] {
  // Attribute prohibitions include non-skill attacks; the skill-only contract
  // keeps its narrower filter below. Both paths recheck current source state.
  const targetDefinition = definition(s, sourceId);
  if (!targetDefinition) return [];
  const rules: string[] = [];
  for (const source of s.cards) {
    // Necessary condition of the canonical active-source policy, not a substitute
    // for it. Off-board cards cannot contribute a while-active prohibition.
    if (source.zone !== 'field' && source.zone !== 'attack_area') continue;
    if (!active(s, source.instanceId)) continue;
    const sourceDefinition = definition(s, source.instanceId);
    if (!sourceDefinition) continue;
    for (const ability of sourceDefinition.abilities) {
      // Read this supported static declaration from its live source. Installing
      // it once at mana<8 would either miss it or latch an obsolete condition.
      if (isStaticWhileActiveAttributeForbid(ability)) {
        if (!ability.conditions.every(c => condition(s, context(s, source.instanceId, ability.id), c))) continue;
        const modifier = ability.ruleModifiers[0]!;
        const scope = node(modifier.scope);
        if (source.controllerPlayerId !== playerId &&
            sameBattlefield(s, player(s, source.controllerPlayerId).locationId, player(s, playerId).locationId) &&
            Array.isArray(targetDefinition.cardFace.attributes) && targetDefinition.cardFace.attributes.includes(str(scope.attribute))) {
          rules.push('play_card_attribute');
        }
        continue;
      }
      if (!['master_skill', 'servant_skill'].includes(targetDefinition.cardType) ||
          !isAcceptedStaticWhileActiveSkillUseForbidAbility(ability)) continue;
      const modifier = ability.ruleModifiers[0]!;
      if (acceptedSkillUseForbidApplies(s, source.controllerPlayerId, source.instanceId, playerId, sourceId, modifier)) rules.push('skill_use');
    }
  }
  return rules;
}
// Affected players are captured at resolution, not recomputed after movement.
function noblePhantasmBound(s:GameState, playerId:string, cardId:string):boolean {
  const receiver=player(s,playerId);
  if (getEffectiveCardAttributes(s,cardId).includes('宝具') && liveOngoing(s).some(o=>{
    if(o.abilityId!==ENKIDU_ENUMA || o.controllerId===playerId || o.startRound!==s.round.roundNumber || !o.sourceMustRemainActive) return false;
    const source=s.cards.find(c=>c.instanceId===o.sourceCardId && c.definitionId===ENKIDU_CHAINS_CARD && c.controllerPlayerId===o.controllerId);
    const issuer=player(s,o.controllerId);
    return !!source && issuer.status==='active' && isBattlefield(s,issuer.locationId) && receiver.locationId===issuer.locationId &&
      o.ruleModifiers.some(m=>m.definition.rule===ENKIDU_ENUMA_LOCK && node(m.definition.scope).locationId===issuer.locationId);
  })) return true;
  return runtime(s).ongoingEffects.some(o => o.abilityId===ENKIDU_CHAINS_ABILITY &&
    o.controllerId!==playerId && o.sourceMustRemainActive===false &&
    o.starts==='immediate' && o.duration==='round_count' && o.startRound<=s.round.roundNumber &&
    o.expiresAtRound===o.startRound+2 && s.round.roundNumber<o.expiresAtRound &&
    o.ruleModifiers.some(m=>m.definition.rule===ENKIDU_CHAINS_EFFECT &&
      m.sourceCardId===o.sourceCardId && m.controllerId===o.controllerId &&
      Array.isArray(node(m.definition.scope).playerIds) && (node(m.definition.scope).playerIds as unknown[]).includes(playerId)) &&
    s.cards.some(c=>c.instanceId===o.sourceCardId && c.definitionId===ENKIDU_CHAINS_CARD)) &&
    getEffectiveCardAttributes(s,cardId).includes('\u5b9d\u5177');
}
function ongoingCardPlayForbidRules(s: GameState, playerId: string, sourceId: string): string[] {
  const d = definition(s, sourceId); if (!d) return ['missing_definition'];
  const targetPlayer = player(s, playerId);
  const ongoingRules = liveOngoing(s).flatMap(ongoing => ongoing.ruleModifiers.flatMap(({ controllerId, sourceCardId, definition: m }) => {
    const controller = player(s, controllerId); const scope = node(m.scope);
    const appliesToSameBattlefieldOpponent = ['opponents_at_same_battlefield', 'engaged_opponents_same_battlefield'].includes(str(scope.subject)) ||
      ['opponents_at_same_battlefield', 'engaged_opponents_same_battlefield'].includes(str(scope.object));
    if (appliesToSameBattlefieldOpponent && (controllerId === playerId || !sameBattlefield(s, controller.locationId, targetPlayer.locationId))) return [];
    if (m.operation !== 'forbid') return [];
    const sourceAbility = definition(s, sourceCardId)?.abilities.find(a => a.id === ongoing.abilityId);
    // Identity is source+ability, never a possibly missing/reused modifier ID.
    // Unsupported static variants cannot fall back to an old latched snapshot.
    if (m.rule === 'play_card_attribute' && sourceAbility?.activation.trigger === 'while_active' &&
        ['passive', 'residual'].includes(sourceAbility.kind)) return [];

    if (m.rule === 'skill_use' && acceptedSkillUseForbidApplies(s, controllerId, sourceCardId, playerId, sourceId, m)) return ['skill_use'];
    if (m.rule === 'situation_restrictions' || m.rule === 'situation_play_forbid') return [str(m.rule)];
    if (m.rule === 'use_skill_card') return d.cardType === 'servant_skill' ? [str(m.rule)] : [];
    if (m.rule === 'play_card_attribute') {
      const attribute = str(m.attribute ?? scope.attribute);
      return Array.isArray(d.cardFace.attributes) && d.cardFace.attributes.includes(attribute) ? [str(m.rule)] : [];
    }
    return [];
  }));
  const matchRules = Array.isArray((s as unknown as { modeState?: { cardPlayForbids?: unknown[] } }).modeState?.cardPlayForbids)
    ? (s as unknown as { modeState: { cardPlayForbids: Array<{ sourceId?: string; sourceType?: string; locationId?: string; attribute?: string; rule?: string }> } }).modeState.cardPlayForbids.flatMap((entry) => {
        if (entry.locationId && entry.locationId !== targetPlayer.locationId) return [];
        if (!entry.attribute || !Array.isArray(d.cardFace.attributes) || !d.cardFace.attributes.includes(entry.attribute)) return [];
        if (entry.sourceType === 'situation' && ignoresSituationPlayForbid(s, playerId, entry.attribute)) return [];
        return [entry.rule ?? (entry.sourceType === 'situation' ? 'situation_play_forbid' : 'play_card_attribute')];
      })
    : [];
  return staticWhileActiveSkillUseForbidRules(s, playerId, sourceId).concat(ongoingRules, matchRules);
}
function abilityUsageKey(s: GameState, sourceId: string, a: AuthoringAbility, limitType: string): string {
  const scopePrefix = str(a.limit?.scope) === 'definition'
    ? `def:${card(s, sourceId).controllerPlayerId}:${card(s, sourceId).definitionId}`
    : sourceId;
  return limitType === 'per_round' ? `${scopePrefix}:${a.id}:round:${s.round.roundNumber}` : `${scopePrefix}:${a.id}`;
}
function effectivePerRoundAbilityUses(s: GameState, sourceId: string, a: AuthoringAbility): number {
  let limit = str(a.limit?.type) === 'per_round' ? Number(a.limit?.uses ?? 1) : 1;
  const source = card(s, sourceId);
  const cs = runtime(s).cardState[sourceId];
  if (phase(s) === 'combat' && str(a.activation.phase) === 'action' &&
      cs?.facedownActivatedInCombatRound === s.round.roundNumber && active(s, sourceId)) {
    limit = Math.max(limit, cs.facedownActionUsesInCombat ?? 1);
  }
  if (a.effects.some(e => e.type === 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss' && Number(e.extraUseManaCost ?? 0) > 0)) {
    limit = Math.max(limit, 2);
  }
  for (const mod of matchingActiveRuleModifiers(s, source.controllerPlayerId, 'card.ability_uses_per_round', 'set', { requireActivation: true })) {
    if (str(node(mod.scope).cardId) === source.definitionId && Number.isSafeInteger(mod.value) && Number(mod.value) >= 1) {
      limit = Math.max(limit, Number(mod.value));
    }
  }
  return limit;
}

function abilityLimitReached(s: GameState, sourceId: string, a: AuthoringAbility): boolean {
  const limitType = str(a.limit?.type);
  if (limitType !== 'per_game' && limitType !== 'per_round') return false;
  const usageKey = abilityUsageKey(s, sourceId, a, limitType);
  const maxUses = limitType === 'per_round' ? effectivePerRoundAbilityUses(s, sourceId, a) : Number(a.limit?.uses ?? 1);
  return (runtime(s).abilityUsage[usageKey] ?? 0) >= maxUses;
}
export function removeConsumedDefinitionSetRelocationSources(s: GameState): void {
  for (const source of s.cards) {
    if (source.zone === 'removed_from_game') continue;
    const relocation = definition(s, source.instanceId)?.abilities.find(isAcceptedDefinitionSetRelocationAbility);
    if (!relocation || !abilityLimitReached(s, source.instanceId, relocation)) continue;
    moveCard(s, source.instanceId, 'removed_from_game');
    runtime(s).events.push({ type: 'used_skill_removed_at_round_end', playerId: source.ownerPlayerId, sourceCardId: source.instanceId, abilityId: relocation.id });
  }
}
function definitionIdsFromNode(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0) : [];
}
function liveOwnedDefinitionSetCards(s: GameState, controllerId: string, definitionIds: readonly string[]): CardInstance[] {
  return s.cards.filter((physical) => physical.ownerPlayerId === controllerId && physical.controllerPlayerId === controllerId &&
    physical.zone === 'attack_area' && definitionIds.includes(physical.definitionId) &&
    runtime(s).cardState[physical.instanceId]?.active === true && runtime(s).cardState[physical.instanceId]?.faceDown !== true);
}
function recallDefinitionSetCandidateIds(s: GameState, controllerId: string, ability: AuthoringAbility): string[] {
  if (!isAcceptedRecallActiveDefinitionJoinSourceAbility(ability)) return [];
  return liveOwnedDefinitionSetCards(s, controllerId, definitionIdsFromNode(ability.effects[0]?.definitionIds)).map((entry) => entry.instanceId);
}
function commanderSkillSourceAvailable(s: GameState, id: string, controllerId: string): boolean {
  const source = s.cards.find(entry => entry.instanceId === id);
  const state = runtime(s).cardState[id];
  return !!source && source.zone === 'skill' && source.ownerPlayerId === controllerId &&
    source.controllerPlayerId === controllerId && state?.active !== true && state?.faceDown !== true;
}
function canRelocateDefinitionSet(s: GameState, ctx: EffectContext, ability: AuthoringAbility): boolean {
  return phase(s) === 'advance' && commanderSkillSourceAvailable(s, ctx.sourceCardId, ctx.controllerId) &&
    definitionSetRelocationPreflight(s, ctx.controllerId, ability);
}
function definitionSetRelocationPreflight(s: GameState, controllerId: string, ability: AuthoringAbility): boolean {
  if (!isAcceptedDefinitionSetRelocationAbility(ability)) return false;
  const ids = definitionIdsFromNode(ability.effects[0]?.definitionIds);
  return ids.every((definitionId) => s.cards.filter((physical) => physical.definitionId === definitionId &&
    physical.ownerPlayerId === controllerId && physical.controllerPlayerId === controllerId).length === 1);
}
function definitionSetActiveCountCondition(s: GameState, ctx: EffectContext, value: RuleNode): boolean {
  if (!isDefinitionSetActiveCardCountAtLeastCondition(value)) reject('unsupported', 'Unsupported definition-set active-card count condition');
  return liveOwnedDefinitionSetCards(s, ctx.controllerId, definitionIdsFromNode(value.definitionIds)).length >= Number(value.value);
}

function effectiveActivationPhase(s: GameState, sourceId: string, a: AuthoringAbility): string {
  const basePhase = str(a.activation.phase);
  const helmContinuation = mordredHelmActionScope.get(s);
  if (basePhase === 'action' && phase(s) === 'combat' && helmContinuation?.sourceId === sourceId &&
      helmContinuation.abilityId === a.id) return 'combat';
  if (basePhase === 'action' && phase(s) === 'combat' &&
      runtime(s).cardState[sourceId]?.facedownActivatedInCombatRound === s.round.roundNumber &&
      active(s, sourceId)) return 'combat';
  if (basePhase === 'action' && phase(s) === 'combat' && battleDrawnPhaseWindow(s)?.cardInstanceId === sourceId &&
      runtime(s).cardState[sourceId]?.actionAbilityAllowedInCombatRound === s.round.roundNumber &&
      active(s, sourceId) && runtime(s).battleCloseDrawImmediatePlayHistory?.some(entry =>
        entry.cardInstanceId === sourceId && entry.round === s.round.roundNumber &&
        entry.playerId === card(s, sourceId).controllerPlayerId)) return 'combat';
  if (definition(s, sourceId)?.cardType !== 'command_spell' || basePhase !== 'action') return basePhase;
  const controllerId = card(s, sourceId).controllerPlayerId;
  const persistentPhase = commandSpellPhaseOverride(s, controllerId);
  if (persistentPhase) return persistentPhase;
  for (const ongoing of liveOngoing(s)) {
    if (ongoing.controllerId !== controllerId) continue;
    for (const modifier of ongoing.ruleModifiers) {
      if (modifier.definition.rule !== 'command_spell_phase') continue;
      const forced = str(modifier.definition.value);
      if (forced) return forced;
    }
  }
  // 也被技能区的被动直接承载（不依赖 installOngoing 的生命周期）
  for (const card of s.cards) {
    if (card.controllerPlayerId !== controllerId) continue;
    if (!['skill', 'field', 'attack_area'].includes(card.zone)) continue;
    if (runtime(s).cardState[card.instanceId]?.faceDown === true) continue;
    for (const ability of runtime(s).pack.cards[card.definitionId]?.abilities ?? []) {
      for (const modifier of ability.ruleModifiers) {
        if (str(modifier.rule) !== 'command_spell_phase') continue;
        const forced = str(modifier.value);
        if (forced) return forced;
      }
    }
  }

  const usesAdvanceCommandSpells = s.cards.some((candidate) =>
    candidate.controllerPlayerId === controllerId &&
    ['skill', 'field', 'attack_area'].includes(candidate.zone) &&
    (runtime(s).pack.cards[candidate.definitionId]?.abilities ?? []).some((ability) =>
      ability.execution.mode === 'automatic' &&
      ability.effects.some((effect) =>
        effect.type === 'record_master_directive' &&
        effect.directive === 'command_spells_used_in_preparation_phase')));
  return usesAdvanceCommandSpells ? 'advance' : basePhase;
}
function isInfernoStatusPlan(a:AuthoringAbility):boolean {
  return a.id==='sc-tomoe-2.inferno-fire' && a.kind==='phase_action' && a.execution.mode==='automatic' && !(a.bindings?.length) &&
    Object.keys(a.activation).length===3 && a.activation.phase==='action' && a.activation.opens==='controller_action_window' && a.activation.requiresSourceState==='active' &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length && !Object.keys(a.lifecycle).length && !Object.keys(a.limit).length && !Object.keys(a.visibility).length &&
    a.effects.length===1 && Object.keys(a.effects[0]!).length===4 && a.effects[0]!.type==='create_status' && a.effects[0]!.statusId==='inferno_fire' && a.effects[0]!.duration==='next_round' && a.effects[0]!.scope==='opponents_deploying_to_this_battlefield';
}
/** Innate master sources remain usable only in their owner's current skill zone. */
function convergenceSourceAvailable(s:GameState,sourceId:string,a:AuthoringAbility):boolean {
 const c=s.cards.find(c=>c.instanceId===sourceId),d=definition(s,sourceId);
 const seal=d?.cardType==='command_spell';
 const square=a.id==='square-accel.combat';
 if(!seal&&!square)return true;
 if(!c||c.zone!=='skill'||c.ownerPlayerId!==c.controllerPlayerId||runtime(s).cardState[sourceId]?.faceDown)return false;
 const owner=s.players.find(p=>p.id===c.controllerPlayerId&&p.status==='active');
 const authoredOwner=(d as ExecutableCardDefinition|undefined)?.ownerId;
 return !!owner&&(!authoredOwner||owner.masterCardId===authoredOwner)&&(!square||d?.cardType==='master_skill');
}
function placementEffects(value: unknown): RuleNode[] {
  if (Array.isArray(value)) return value.flatMap(placementEffects);
  if (!value || typeof value !== 'object') return [];
  const n = node(value);
  return [...(n.placement !== undefined ? [n] : []), ...Object.values(n).flatMap(placementEffects)];
}
function battlefieldPlacementFailure(s: GameState, ctx: EffectContext, a: AuthoringAbility): string | undefined {
  for (const effect of placementEffects(a.effects)) {
    if (!isAcceptedBattlefieldPlacement(effect)) return 'Unsupported battlefield placement payload';
    const targets = implicitCardTargets(s,ctx,effect.target);
    if (targets.length !== 1) return 'Field placement requires one associated physical card';
    const target = card(s,targets[0]!);
    if (!['field','attack_area','skill'].includes(target.zone)) return 'Absent field source must remain in its associated skill zone';
    const targetDef = definition(s, target.instanceId);
    const locId = player(s, ctx.controllerId).locationId;
    const validLocation = supportsAnchoredLocationPlacement(targetDef)
      ? !!locId && getEnabledLocations(s.map, s.locationConfig).some(l => l.id === locId)
      : isBattlefield(s, locId);
    if (!supportsBattlefieldPlacement(targetDef) ||
        (targetDef as ExecutableCardDefinition | undefined)?.ownerId !== (definition(s,ctx.sourceCardId) as ExecutableCardDefinition | undefined)?.ownerId ||
        target.ownerPlayerId !== card(s,ctx.sourceCardId).ownerPlayerId || !validLocation) return 'Unsupported field definition, source association or battlefield';
  }
  return undefined;
}
function installAnchoredReversal(s: GameState, ctx: EffectContext): void {
  if (!supportsNetherworldPlacement(definition(s,ctx.sourceCardId)) || !active(s,ctx.sourceCardId)) reject('unsupported','Unsupported static battlefield definition');
  const state = runtime(s).cardState[ctx.sourceCardId]!;
  const locationId = state.boardLocationId ?? player(s,ctx.controllerId).locationId;
  // Ordinary play away from a battlefield is legal but establishes no field effect.
  // Explicit placement is separately preflighted to require a real battlefield.
  if (!locationId || !isBattlefield(s,locationId)) return;
  state.boardLocationId = locationId;
  const store = (s as unknown as {modeState:Record<string,unknown>}).modeState;
  const entries = (store.reversedModifierLocations as RuleNode[] | undefined) ?? [];
  store.reversedModifierLocations = [...entries.filter(e => e.sourceCardId !== ctx.sourceCardId),
    {locationId,sourceCardId:ctx.sourceCardId,sourceControllerId:ctx.controllerId,exemptPlayers:[ctx.controllerId],duration:'while_active'}];
}
function exactVpTransferPlan(s: GameState, ctx: EffectContext, cost: RuleNode): { recipientId: string; amount: number } | undefined {
  if (!isExactVpTransferCost(cost)) return undefined;
  const source = card(s, ctx.sourceCardId), payer = player(s, ctx.controllerId);
  const identity = str(node(cost.recipient).masterId);
  const recipients = s.players.filter(p => p.status === 'active' && p.masterCardId === identity);
  const recipient = recipients[0];
  if (recipients.length !== 1 || !recipient || payer.status !== 'active' || !active(s, source.instanceId) ||
      source.controllerPlayerId !== payer.id || source.ownerPlayerId !== recipient.id || (definition(s, source.instanceId) as ExecutableCardDefinition | undefined)?.ownerId !== identity) return undefined;
  const amount = payer.masterCardId === str(node(cost.exemptIf).controllerMasterId) ? 0 : Number(cost.amount);
  return payer.vp >= amount ? { recipientId: recipient.id, amount } : undefined;
}
/** Shared denial contract; both action projection and dispatch use the latest state. */
function activationContractFailure(s:GameState,sourceId:string,a:AuthoringAbility,event?:AbilityEvent):{code:string;message:string}|undefined {
 const ctx=context(s,sourceId,a.id,event);
 if (a.id === SASAKI_SILENCE_ABILITY && (!isSasakiSilenceAbility(a) || !sasakiSilenceSource(s, sourceId, ctx.controllerId))) {
   return {code:'invalid_source',message:'Declaring Sasaki silence requires the active face-up Second Blade'};
 }
 if (sasakiSilenceDenies(s, ctx.controllerId, sourceId, a)) {
   return {code:'ability_forbidden_by_sasaki',message:'A same-battlefield opponent has sealed action and battle abilities with Sasaki'};
 }
 if (isAcceptedDiscardBasicReplayCounterAbility(a) && !active(s, sourceId)) {
   return {code: 'invalid_source', message: 'Discard replay requires an active face-up source'};
 }
 if(isActualLossPowerCandidate(a)&&!lowerActualLossPower(a))return {code:'unsupported',message:'Unsupported actual-loss power contract'};
 const fieldFailure=battlefieldPlacementFailure(s,ctx,a); if(fieldFailure)return {code:'invalid_source',message:fieldFailure};
 for (const cost of a.cost.filter(c => c.type === 'transfer_vp_to_owner')) if (!exactVpTransferPlan(s,ctx,cost)) return {code:'invalid_cost',message:'Exact VP cost requires a valid unique recipient and sufficient balance'};
 if(!convergenceSourceAvailable(s,sourceId,a))return {code:'invalid_source',message:'Ability source is not in its current owner skill zone'};
 const first=a.effects[0],ref=first?.type==='move_player'?str(first.to):str(first?.target)||str(first?.targetRef);
 const firstTarget=a.targets.find(t=>t.id===ref);
 if(firstTarget&&Number(node(firstTarget.count).min??firstTarget.count??1)>0&&!candidates(s,ctx,firstTarget).length)return {code:'illegal_action',message:'The required initial target is unavailable'};

 if(isFixedControllerManaCostComponent(a)&&!hasAvailableManaForFixedCosts(s,ctx,a))return {code:'insufficient_mana',message:`Ability requires ${Number(a.cost[0]!.amount)} mana plus any mandatory printed play cost`};
 if((normalizeSquareAccelPlan(a)||normalizeSealPlan(a,definition(s,sourceId)?.cardType)?.kind==='movement')&&!hasMandatoryTargetAvailability(s,ctx,a))return {code:'no_legal_target',message:'Required target or mandatory continuation is unavailable'};
 return undefined;
}
const CARMILLA_TORTURE = 'servant.carmilla.skill.sc-carmilla-2.activate-opponent-dark-attack';
const CARMILLA_TORTURE_CARD = 'servant.carmilla.skill.sc-carmilla-2';
const CARMILLA_TORTURE_PRINT = '战斗阶段：激活一张你的交战对手的暗置攻击，若此牌为基础攻击，你获得其控制权直至回合结束。';
const CARMILLA_TORTURE_TARGET = {id:'carmilla_opponent_dark_attack_slot',type:'card_instance',count:{min:0,max:1}};
const carmillaLease = (round:number,id:string) => 'carmilla-control:' + round + ':' + id;

function carmillaTortureAvailable(s:GameState,ctx:EffectContext):boolean {
  const src=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
  const actor=s.players.find(p=>p.id===ctx.controllerId);
  const def=src && definition(s,src.instanceId);
  const a=def?.abilities.find(a=>a.id===CARMILLA_TORTURE);
  return ctx.abilityId===CARMILLA_TORTURE && actor?.status==='active' && actor.servantCardId==='servant.carmilla' &&
    s.round.prioritySeat===actor.seat && phase(s)==='combat' && isBattlefield(s,actor.locationId) &&
    src?.ownerPlayerId===actor.id && src.controllerPlayerId===actor.id && src.zone==='attack_area' && active(s,src.instanceId) &&
    !runtime(s).cardState[src.instanceId]?.faceDown && def?.id===CARMILLA_TORTURE_CARD && def.cardType==='servant_skill' &&
    a?.printedClause===CARMILLA_TORTURE_PRINT && a.kind==='phase_action' && a.activation.phase==='combat' &&
    a.activation.opens==='controller_combat_action_window' && a.activation.requiresSourceState==='active' &&
    Object.keys(a.activation).length===3 && a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
    [a.effects,a.targets,a.conditions,a.creates,a.cost,a.ruleModifiers,a.bindings??[]].every(nodes=>!nodes.length) &&
    [a.limit,a.visibility,a.lifecycle].every(node=>!Object.keys(node).length) && !runtime(s).preventEffects;
}
function isDemonstrablyDarkAttackPlay(s:GameState,c:CardInstance):boolean {
  const r=runtime(s), state=r.cardState[c.instanceId];
  if (state?.faceDown!==true || state.active || state.revealedByFaceUpPlay ||
    (r.cardExposureLedger??[]).some(e=>e.instanceId===c.instanceId && e.scope==='public' &&
      e.firstExposedRound===s.round.roundNumber)) return false;
  const facts=r.attackPlayFacts??[];
  for(let i=facts.length-1;i>=0;i--){
    const play=facts[i]!;
    if (play.instanceId!==c.instanceId || play.round!==s.round.roundNumber) continue;
    return play.faceDown && play.definitionId===c.definitionId && play.playerId===c.controllerPlayerId;
  }
  return false;
}
function carmillaDarkSlots(s:GameState,ctx:EffectContext):string[] {
  if (!carmillaTortureAvailable(s,ctx)) return [];
  const actor=player(s,ctx.controllerId);
  return s.cards.flatMap((c,i)=>{
    const opp=s.players.find(p=>p.id===c.controllerPlayerId);
    return c.zone==='attack_area' && isDemonstrablyDarkAttackPlay(s,c) &&
      cardPlayClassification(s,c.instanceId).playKind==='attack' && opp?.status==='active' && opp.id!==actor.id &&
      sameBattlefield(s,actor.locationId,opp.locationId) && !isProtectedFromOpponentEffects(s,opp.id,actor.id)
      ? ['hidden-field-'+i]:[];
  });
}
function validCarmillaTortureDecision(s:GameState,d:PendingDecision):boolean {
  return !d.interaction && d.controllerId===d.context.controllerId && !d.context.event &&
    d.context.abilityId===CARMILLA_TORTURE && !Object.keys(d.context.variables).length &&
    !Object.keys(d.context.selections).length && !d.remainingEffects.length && d.min===0 && d.max===1 &&
    d.candidates.length>0 && exactRestoreValue(d.target,CARMILLA_TORTURE_TARGET) &&
    exactRestoreValue(d.candidates,carmillaDarkSlots(s,d.context));
}
function chooseCarmillaTorture(s:GameState,d:PendingDecision,chosen:string[]):void {
  if (!validCarmillaTortureDecision(s,d) || !Array.isArray(chosen) || chosen.length>1 ||
    chosen.some(id=>!d.candidates.includes(id))) reject('illegal_target','Carmilla Torture dark attack slot is unavailable');
  const r=runtime(s);
  delete r.pendingDecision;
  if (!chosen.length) return;
  const c=s.cards[Number(chosen[0]!.slice('hidden-field-'.length))]!;
  const target=r.cardState[c.instanceId]!;
  const previousController=c.controllerPlayerId;
  target.active=true;
  target.faceDown=false;
  delete target.facedownActivatedInCombatRound;
  delete target.facedownActionUsesInCombat;
  delete target.actionAbilityAllowedInCombatRound;
  c.visibility={scope:'public'};
  recordCardExposure(s,c.instanceId,'public',[],true);
  recordFirstActivationRound(s,c.instanceId);
  if (definition(s,c.instanceId)?.cardType==='basic_attack') {
    c.controllerPlayerId=d.controllerId;
    r.abilityUsage[carmillaLease(s.round.roundNumber,c.instanceId)]=1;
  }
  r.usedAbilities[d.context.sourceCardId+':'+CARMILLA_TORTURE]=s.round.roundNumber;
  const phaseUse='phase_action:'+s.round.roundNumber+':'+d.context.sourceCardId+':'+CARMILLA_TORTURE;
  r.abilityUsage[phaseUse]=(r.abilityUsage[phaseUse]??0)+1;
  r.events.push({type:'carmilla_torture_combat_resolved',playerId:d.controllerId,
    sourceCardId:d.context.sourceCardId,abilityId:CARMILLA_TORTURE,cardInstanceId:c.instanceId,
    details:{round:String(s.round.roundNumber),affectedControllerId:previousController}});
}
function restoreCarmillaOwnership(s:GameState,round:number):void {
  const r=runtime(s);
  for(const c of s.cards) {
    const key=carmillaLease(round,c.instanceId);
    if (r.abilityUsage[key]!==1) continue;
    delete r.abilityUsage[key];
    // Return only control still attributable to this lease, and never modify physical owner.
    const event=r.events.find(e=>e.type==='carmilla_torture_combat_resolved' && e.abilityId===CARMILLA_TORTURE &&
      e.cardInstanceId===c.instanceId && e.details?.round===String(round) && e.playerId===c.controllerPlayerId);
    if (event) c.controllerPlayerId=c.ownerPlayerId;
  }
}

const SKADI_HURRICANE = 'sc-skadi-1.staged-rune-choice';
const SKADI_RUNE_BRANCH = { id:'skadi_rune_branch',type:'choice',count:{min:1,max:1} };
const SKADI_RUNE_TRAVEL = { id:'skadi_rune_destination',type:'location',count:{min:1,max:1},constraints:[{type:'any_enabled_location'}] };
type UnifiedSkadiRune = 'far-journey'|'hurricane'|'freeze'|'mystic'|'enlightenment'|'death-thorn';
const SKADI_ROUTED_LABELS:Record<UnifiedSkadiRune,string> = {
  'far-journey':'远行',hurricane:'飓风',freeze:'冰冻',mystic:'秘仪',enlightenment:'启明','death-thorn':'死棘',
};
function skadiRouteFromLabel(label:string):UnifiedSkadiRune {
  const rune=(Object.keys(SKADI_ROUTED_LABELS) as UnifiedSkadiRune[]).find(r=>SKADI_ROUTED_LABELS[r]===label);
  if(!rune)reject('illegal_target','Unknown Skadi rune');
  return rune;
}
function skadiJourneyLocations(s:GameState,ctx:EffectContext):string[] {
  if(movementLockedByPersistentRule(s,ctx.controllerId) || rulerSealMovementLocked(s,ctx.controllerId)) return [];
  return candidates(s,ctx,SKADI_RUNE_TRAVEL);
}
function skadiRuneLabels(s:GameState,ctx:EffectContext,pair:readonly string[]):string[] {
  if(player(s,ctx.controllerId).mana<SKADI_RUNE_ACTION_COST)return [];
  const routes=availableSkadiRunes(skadiHurricanePairFacts(s,ctx),pair);
  const labels:string[]=[];
  if(routes.includes('far-journey') && skadiJourneyLocations(s,ctx).length)labels.push('远行');
  if(routes.includes('hurricane')){
    const preview=structuredClone(s);
    spendMana(preview,ctx.controllerId,SKADI_RUNE_ACTION_COST);
    if(skadiHurricaneCards(preview,ctx).length)labels.push('飓风');
  }
  for(const rune of ['freeze','mystic','enlightenment','death-thorn'] as const) if(routes.includes(rune)) labels.push(SKADI_ROUTED_LABELS[rune]);
  return labels;
}
const SKADI_WISDOM_HURRICANE_PRINT = '被动/行动阶段：花费3点魔力，分别选择你本回合打出的2张基础攻击的一种属性，根据其属性组合获得【原初之卢恩】的相应效果。';
const SKADI_HURRICANE_PAIR = { id:'skadi_hurricane_rune_pair', type:'card_instance', count:{min:2,max:2} };
const SKADI_HURRICANE_CARD = { id:'skadi_hurricane_attack_to_play', type:'card_instance', count:{min:1,max:1} };
const SKADI_HURRICANE_FACE = { id:'skadi_hurricane_attack_face', type:'choice', count:{min:1,max:1} };
const skadiHurricaneReceipt = (round:number,ctx:EffectContext) => 'skadi-hurricane-paid:'+round+':'+ctx.sourceCardId;
function isSkadiHurricaneSource(s:GameState,ctx:EffectContext):boolean {
  const c=s.cards.find(c=>c.instanceId===ctx.sourceCardId), p=s.players.find(p=>p.id===ctx.controllerId);
  const def=c && definition(s,c.instanceId), a=def?.abilities.find(a=>a.id===SKADI_HURRICANE);
  return ctx.abilityId===SKADI_HURRICANE && p?.status==='active' && p.servantCardId==='servant.skadi' &&
    c?.ownerPlayerId===p.id && c.controllerPlayerId===p.id && c.zone==='skill' &&
    def?.id==='servant.skadi.skill.sc-skadi-1' && def.playTiming.mode==='ability_only' &&
    a?.kind==='phase_action' && a.printedClause===SKADI_WISDOM_HURRICANE_PRINT && a.activation.phase==='action' &&
    a.activation.opens==='controller_action_window' && Object.keys(a.activation).length===2 &&
    a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
    [a.cost,a.conditions,a.targets,a.effects,a.creates,a.ruleModifiers,a.bindings??[]].every(nodes=>!nodes.length) &&
    [a.limit,a.visibility,a.lifecycle].every(n=>!Object.keys(n).length) &&
    !runtime(s).cardState[c.instanceId]?.faceDown && !runtime(s).preventEffects &&
    phase(s)==='action' && s.round.prioritySeat===p.seat;
}
// A genuine face-up play remains a play after closure; read live attributes when choosing.
function skadiHurricanePairFacts(s:GameState,ctx:EffectContext):Map<string,readonly string[]> {
  const r=runtime(s), facts=new Map<string,readonly string[]>();
  for(const f of r.attackPlayFacts??[]){
    const c=s.cards.find(c=>c.instanceId===f.instanceId);
    if(f.playerId!==ctx.controllerId || f.round!==s.round.roundNumber || f.faceDown ||
      c?.definitionId!==f.definitionId || c.ownerPlayerId!==ctx.controllerId ||
      c.controllerPlayerId!==ctx.controllerId ||
      definition(s,c.instanceId)?.cardType!=='basic_attack') continue;
    const attrs=getEffectiveCardAttributes(s,c.instanceId).filter(a=>a==='迅捷' || a==='魔术' || a==='特殊');
    if(attrs.length) facts.set(c.instanceId,attrs);
  }
  return facts;
}
function skadiHurricanePairOptions(s:GameState,ctx:EffectContext):string[] {
  const ids=[...skadiHurricanePairFacts(s,ctx).keys()];
  return ids.filter(a=>ids.some(b=>skadiRuneLabels(s,ctx,[a,b]).length));
}
function skadiHurricaneFaces(s:GameState,ctx:EffectContext,id:string):string[] {
  const c=s.cards.find(c=>c.instanceId===id);
  if(!c || c.ownerPlayerId!==ctx.controllerId || c.controllerPlayerId!==ctx.controllerId ||
    !['hand','skill'].includes(c.zone) || !entersAttackArea(s,id)) return [];
  const choices:string[]=[];
  for(const faceDown of [false,true]){
    const failure=faceDown ? faceDownEffectPlayFailure(s,ctx.controllerId,id) :
      playFailure(s,ctx.controllerId,id,false,true,true,true);
    const batch=[{ type:'play_card' as const,cardInstanceId:id,faceDown }];
    if(!failure && cardsCanPlayInAuthoredBatch(s,[id]) && requiredPlayClosures(s,ctx.controllerId,batch))
      choices.push(faceDown?'暗置':'明置');
  }
  return choices;
}
function skadiHurricaneCards(s:GameState,ctx:EffectContext):string[] {
  return s.cards.filter(c=>skadiHurricaneFaces(s,ctx,c.instanceId).length).map(c=>c.instanceId);
}
function canBeginSkadiHurricane(s:GameState,ctx:EffectContext):boolean {
  return isSkadiHurricaneSource(s,ctx) && skadiRuneUnused(runtime(s).abilityUsage,s.round.roundNumber,ctx.controllerId) &&
    player(s,ctx.controllerId).mana>=SKADI_RUNE_ACTION_COST && skadiHurricanePairOptions(s,ctx).length>=2;
}
function skadiHurricaneDecisionOptions(s:GameState,d:PendingDecision):string[] {
  const pair=d.context.selections[SKADI_HURRICANE_PAIR.id];
  if(d.target.id===SKADI_HURRICANE_PAIR.id) return skadiHurricanePairOptions(s,d.context);
  if(d.target.id===SKADI_RUNE_BRANCH.id) return pair ? skadiRuneLabels(s,d.context,pair) : [];
  if(d.target.id===SKADI_RUNE_TRAVEL.id) return skadiJourneyLocations(s,d.context);
  if(d.target.id===SKADI_HURRICANE_CARD.id) return skadiHurricaneCards(s,d.context);
  if(d.target.id===SKADI_HURRICANE_FACE.id) return skadiHurricaneFaces(s,d.context,d.context.selections[SKADI_HURRICANE_CARD.id]?.[0]??'');
  return [];
}
function validSkadiHurricaneDecision(s:GameState,d:PendingDecision):boolean {
  const ctx=d.context;
  if(!isSkadiHurricaneSource(s,ctx) || d.controllerId!==ctx.controllerId || d.interaction || ctx.event ||
    d.remainingEffects.length || Object.keys(ctx.variables).length) return false;
  const options=skadiHurricaneDecisionOptions(s,d);
  if(!exactRestoreValue(d.candidates,options)||!options.length) return false;
  const usage=runtime(s).abilityUsage, round=s.round.roundNumber;
  const receipt=usage[skadiHurricaneReceipt(round,ctx)], keys=Object.keys(ctx.selections).length;
  const unused=skadiRuneUnused(usage,round,ctx.controllerId);
  if(exactRestoreValue(d.target,SKADI_HURRICANE_PAIR)) return d.min===2 && d.max===2 && options.length>=2 && !receipt && unused && !keys;
  const pair=ctx.selections[SKADI_HURRICANE_PAIR.id];
  if(d.min!==1 || d.max!==1 || pair?.length!==2) return false;
  if(exactRestoreValue(d.target,SKADI_RUNE_BRANCH)) return unused && !receipt && keys===1 && options.length>1;
  if(receipt!==1) return false;
  const available=availableSkadiRunes(skadiHurricanePairFacts(s,ctx),pair);
  if(exactRestoreValue(d.target,SKADI_RUNE_TRAVEL)) return keys===1 && available.includes('far-journey') &&
    hasSkadiRuneUse(usage,round,ctx.controllerId,'far-journey');
  if(!available.includes('hurricane') || !hasSkadiRuneUse(usage,round,ctx.controllerId,'hurricane'))return false;
  if(exactRestoreValue(d.target,SKADI_HURRICANE_CARD)) return keys===1;
  return exactRestoreValue(d.target,SKADI_HURRICANE_FACE) && keys===2 && ctx.selections[SKADI_HURRICANE_CARD.id]?.length===1;
}
function paySkadiRune(s:GameState,ctx:EffectContext,pair:string[],route:UnifiedSkadiRune):void {
  const r=runtime(s), round=s.round.roundNumber;
  if(!skadiRuneLabels(s,ctx,pair).includes(SKADI_ROUTED_LABELS[route]) ||
     !claimSkadiRuneUse(r.abilityUsage,round,ctx.controllerId,route))
    reject('illegal_target','Selected Skadi rune is no longer legal');
  spendMana(s,ctx.controllerId,SKADI_RUNE_ACTION_COST);
  r.usedAbilities[ctx.sourceCardId+':'+ctx.abilityId]=round;
  const phaseKey='phase_action:'+round+':'+ctx.sourceCardId+':'+ctx.abilityId;
  r.abilityUsage[phaseKey]=(r.abilityUsage[phaseKey]??0)+1;
  delete r.pendingDecision;
  if(route==='death-thorn')return;
  if(route==='freeze'){
    const from=player(s,ctx.controllerId).locationId;
    const nearby=from ? s.players.filter(p=>p.id!==ctx.controllerId && p.status==='active' && p.locationId===from).map(p=>p.id) : [];
    if(nearby.length)resolveEffect(s,{...ctx,selections:{nearby}}, {type:'adjust_mana',targetRef:'nearby',amount:-2});
    return;
  }
  if(route==='mystic'){
    resolveEffect(s,ctx,{type:'create_modifier',modifier:{type:'terrain_multiplier',operation:'multiply',amount:3,duration:'this_round',scope:{subject:'controller'}}});
    return;
  }
  if(route==='enlightenment'){
    resolveEffect(s,ctx,{type:'adjust_victory_points',amount:4});
    return;
  }
  r.abilityUsage[skadiHurricaneReceipt(round,ctx)]=1;
  const target=route==='far-journey'?SKADI_RUNE_TRAVEL:SKADI_HURRICANE_CARD;
  r.pendingDecision={id:nextId(s,'skadi-rune-effect'),controllerId:ctx.controllerId,target,
    candidates:route==='far-journey'?skadiJourneyLocations(s,ctx):skadiHurricaneCards(s,ctx),min:1,max:1,
    context:{...ctx,selections:{[SKADI_HURRICANE_PAIR.id]:pair}},remainingEffects:[]};
}
function chooseSkadiHurricane(s:GameState,d:PendingDecision,selected:string[]):void {
  if(!validSkadiHurricaneDecision(s,d) || !Array.isArray(selected) || selected.length!==d.min ||
    selected.some(id=>!d.candidates.includes(id))) reject('illegal_target','Invalid Skadi rune selection');
  const r=runtime(s), ctx=d.context, key=skadiHurricaneReceipt(s.round.roundNumber,ctx);
  if(d.target.id===SKADI_HURRICANE_PAIR.id){
    const modes=skadiRuneLabels(s,ctx,selected);
    if(!modes.length)reject('illegal_target','Skadi rune pair is unavailable');
    if(modes.length===1)paySkadiRune(s,ctx,selected,skadiRouteFromLabel(modes[0]!));
    else r.pendingDecision={id:nextId(s,'skadi-rune-branch'),controllerId:d.controllerId,target:SKADI_RUNE_BRANCH,
      candidates:modes,min:1,max:1,context:{...ctx,selections:{[SKADI_HURRICANE_PAIR.id]:selected}},remainingEffects:[]};
  } else if(d.target.id===SKADI_RUNE_BRANCH.id){
    paySkadiRune(s,ctx,ctx.selections[SKADI_HURRICANE_PAIR.id]!,skadiRouteFromLabel(selected[0]!));
  } else if(d.target.id===SKADI_RUNE_TRAVEL.id){
    delete r.abilityUsage[key];
    delete r.pendingDecision;
    resolveEffect(s,{...ctx,selections:{...ctx.selections,[SKADI_RUNE_TRAVEL.id]:selected}},
      {type:'move_player',player:'controller',to:SKADI_RUNE_TRAVEL.id});
  } else if(d.target.id===SKADI_HURRICANE_CARD.id){
    r.pendingDecision={id:nextId(s,'skadi-hurricane-face'),controllerId:d.controllerId,target:SKADI_HURRICANE_FACE,
      candidates:skadiHurricaneFaces(s,ctx,selected[0]!),min:1,max:1,
      context:{...ctx,selections:{...ctx.selections,[SKADI_HURRICANE_CARD.id]:selected}},remainingEffects:[]};
  } else {
    const id=ctx.selections[SKADI_HURRICANE_CARD.id]![0]!;
    delete r.abilityUsage[key];
    delete r.pendingDecision;
    playBatch(s,ctx.controllerId,[{type:'play_card',cardInstanceId:id,faceDown:selected[0]==='暗置'}],'effect',false,false,['hand','skill']);
  }
}

const SKADI_STAGED_THORN='sc-skadi-1.staged-death-thorn-settle';
const SKADI_THORN_TARGET = {id:'lone_opponent',type:'player',selector:'engaged_opponents_same_battlefield',selection:'all',count:{min:1,max:1}};
const SKADI_THORN_EFFECT = {type:'apply_defeat_status',targetRef:'lone_opponent'};
const skadiThornSettled=(round:number,actor:string)=>'phase_action:'+round+':skadi-thorn-settled:'+actor;
const SKADI_THORN_PRINT='迅捷和特殊属性-死棘 - 战斗阶段：如果与你同一战场的有且仅有一名交战对手，使其【败北】。';
function skadiDeathThornTarget(s:GameState,ctx:EffectContext):string|undefined {
  const source=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
  const p=s.players.find(p=>p.id===ctx.controllerId);
  const a=source && definition(s,source.instanceId)?.abilities.find(a=>a.id===SKADI_STAGED_THORN);
  const r=runtime(s);
  if(!p || p.status!=='active' || p.servantCardId!=='servant.skadi' || s.round.prioritySeat!==p.seat ||
    phase(s)!=='combat' || !isBattlefield(s,p.locationId) || isClosedBattlefield(s,p.locationId!) ||
    source?.definitionId!=='servant.skadi.skill.sc-skadi-1' || source.ownerPlayerId!==p.id || source.controllerPlayerId!==p.id ||
    source.zone!=='skill' || r.cardState[source.instanceId]?.faceDown || r.preventEffects ||
    !hasSkadiRuneUse(r.abilityUsage,s.round.roundNumber,p.id,'death-thorn') ||
    r.abilityUsage[skadiThornSettled(s.round.roundNumber,p.id)]===1 ||
    a?.kind!=='phase_action' || a.printedClause!==SKADI_THORN_PRINT || a.activation.phase!=='combat' ||
    a.activation.opens!=='controller_combat_action_window' || Object.keys(a.activation).length!==2 ||
    a.execution.mode!=='automatic' || a.execution.allowedOperations.length ||
    !exactRestoreValue(a.targets,[SKADI_THORN_TARGET]) || !exactRestoreValue(a.effects,[SKADI_THORN_EFFECT]) || [a.cost,a.conditions,a.creates,a.ruleModifiers,a.bindings??[]].some(nodes=>nodes.length) ||
    [a.limit,a.visibility,a.lifecycle].some(node=>Object.keys(node).length)) return;
  const others=s.players.filter(other=>other.id!==p.id && other.status==='active' && sameBattlefield(s,p.locationId,other.locationId));
  return others.length===1 ? others[0]!.id : undefined;
}



function enumaBatchFlag(s:GameState,sourceId:string,companionId:string):string|null {
 const states=runtime(s).cardState, a=states[sourceId], b=states[companionId];
 if(a?.playedRound!==s.round.roundNumber || b?.playedRound!==s.round.roundNumber ||
    !Number.isSafeInteger(a.playedAtSequence) || !Number.isSafeInteger(b.playedAtSequence)) return null;
 return JSON.stringify(['enkidu-enuma-regular-pair-v2',s.round.roundNumber,sourceId,a.playedAtSequence,companionId,b.playedAtSequence]);
}
function enumaReady(s:GameState,sourceId:string,a:AuthoringAbility):boolean {
 const c=card(s,sourceId), p=player(s,c.controllerPlayerId);
 return isEnkiduEnuma(a,c.definitionId) && c.ownerPlayerId===p.id && p.servantCardId==='servant.enkidu' &&
   p.status==='active' && c.zone==='attack_area' && active(s,sourceId) && !runtime(s).cardState[sourceId]?.faceDown &&
   runtime(s).cardState[sourceId]?.playedRound===s.round.roundNumber && Number.isSafeInteger(runtime(s).cardState[sourceId]?.playedAtSequence) &&
   phase(s)==='action' && !runtime(s).preventEffects;
}
function hasEnumaCompanionPower(s:GameState,id:string):boolean {
  if (!isAttack(definition(s,id))) return false;
  try { return printedCardPower(s,id).value>0; } catch { return false; }
}
function enumaCompanions(s:GameState,sourceId:string,controllerId:string):string[] {
 return s.cards.filter(c=>{
   if(c.instanceId===sourceId || c.zone!=='attack_area' || c.controllerPlayerId!==controllerId || !hasEnumaCompanionPower(s,c.instanceId)) return false;
   const key=enumaBatchFlag(s,sourceId,c.instanceId);
   return !!key && runtime(s).usedAbilities[key]===s.round.roundNumber;
 }).map(c=>c.instanceId);
}
function canActivate(s: GameState, sourceId: string, a: AuthoringAbility, event?: AbilityEvent): boolean {
  if (a.id === ROBIN_BOW_POISON && definition(s, sourceId)?.id === ROBIN_BOW_CARD) {
    const location = player(s, card(s, sourceId).controllerPlayerId).locationId;
    if (event || !location || !isBattlefield(s, location) || isClosedBattlefield(s, location) ||
        runtime(s).cardState[sourceId]?.faceDown) return false;
  }
  if (a.id===ENKIDU_ENUMA && (event || !enumaReady(s,sourceId,a) || !candidates(s,context(s,sourceId,a.id),a.targets[0]!).length)) return false;
  if (a.id===ENKIDU_ARMAMENT_DISCARD && a.effects[0]?.type===ENKIDU_ARMAMENT_DISCARD_EFFECT && (event || !enkiduPrefixCandidates(s,sourceId,a).length)) return false;
  if (a.id===ENKIDU_ARMAMENT_STACK && a.effects[0]?.type===ENKIDU_ARMAMENT_STACK_EFFECT && (event || !enkiduStackCandidates(s,sourceId,a).length)) return false;



  if (a.id === MORDRED_HELM_PLAY &&
      (event || !mordredHelmReady(s, sourceId, a) || !mordredHelmCandidates(s, sourceId).length)) return false;
  if (a.kind==='phase_action' && definition(s,sourceId)?.id===ATALANTA_INDEPENDENT &&
      atalantaOpenBoar(s,card(s,sourceId).controllerPlayerId)) return false;
  if ((a.kind==='phase_action' || (a.kind==='passive' && a.activation.phase)) &&
      noblePhantasmBound(s,card(s,sourceId).controllerPlayerId,sourceId)) return false;
  if (a.id===ENKIDU_CHAINS_ABILITY) {
    const c=card(s,sourceId), p=player(s,c.controllerPlayerId);
    if (!isEnkiduChains(a,c.definitionId) || !isBattlefield(s,p.locationId) || isClosedBattlefield(s,p.locationId) ||
        !selectorPlayerIds(s,context(s,sourceId,a.id),'engaged_opponents')?.length) return false;
  }
  if(a.id===SKADI_STAGED_THORN && (event || !skadiDeathThornTarget(s,context(s,sourceId,a.id))))return false;
  if(a.id.startsWith('sc-skadi-1.staged-') && definition(s,sourceId)?.id==='servant.skadi.skill.sc-skadi-1' &&
    (a.id!==SKADI_STAGED_THORN && (a.id!==SKADI_HURRICANE || event || !canBeginSkadiHurricane(s,context(s,sourceId,a.id))))) return false;
  if(a.id===SKADI_HURRICANE && definition(s,sourceId)?.id!=='servant.skadi.skill.sc-skadi-1') return false;
  if (a.id===MORGAN_AVALON_ABILITY) return !event && morganAvalonSealQuote(s,card(s,sourceId).controllerPlayerId,sourceId,a)!==undefined;
  if (a.id===ISKANDAR_REPLACE && (event || !canReplaceIskandarEvent(s,sourceId))) return false;
  if (a.id===CARMILLA_TORTURE && (event || !carmillaDarkSlots(s,context(s,sourceId,a.id)).length)) return false;
  if (a.id === NITO_RESTORE_ABILITY && (event || !nitocrisRestorationRows(s, sourceId, card(s,sourceId).controllerPlayerId,a))) return false;
  try {
    if (a.id === CARMILLA_VAMPIRISM && !carmillaVampirismCandidates(s, context(s, sourceId, a.id, event)).length) return false;
    if (isCommanderResidueId(a.id) && !canUseCommanderResidue(s, card(s, sourceId), a, card(s, sourceId).controllerPlayerId)) return false;
    if (a.id === ORTLINDE_ACTION && (!isOrtlindeManaAbility(a) || runtime(s).preventEffects ||
        !isOrtlindeManaSource(s, card(s, sourceId), card(s, sourceId).controllerPlayerId))) return false;
    if (a.id === HILDR_RECALL_ABILITY && (!isHildrRecallAbility(a) || !hildrRecallZones(s, card(s, sourceId).controllerPlayerId, sourceId).length)) return false;
    return canActivateWithAvailableValues(s, sourceId, a, event);
  }
  catch (error) { if (error instanceof RuleRejection && error.code === 'uninitialized_card_value') return false; throw error; }
}
function reactionCounterSpend(s: GameState, playerId: string, key: string, amount: number): void {
  const current = reactionCounterValue(s, playerId, key);
  if (current < amount) reject('insufficient_resource', 'Reaction counter is insufficient');
  setReactionCounterValue(s, playerId, key, current - amount);
}
function reactionMoveDestination(s: GameState, controllerId: string, direction: 'forward' | 'backward'): LocationId | undefined {
  const controller = player(s, controllerId);
  const from = controller.locationId;
  const locations = getEnabledLocations(s.map, s.locationConfig);
  const origin = locations.find(location => location.id === from);
  if (!from || !origin) return undefined;
  const locked = lockedBattlefieldIdsForMovement(s, controllerId);
  const closed = (s as GameState & {modeState?: {closedLocations?: string[]}}).modeState?.closedLocations;
  if (locked.has(from) || movementLockAt(s, from, controllerId).blocksExit ||
      movementLockedByPersistentRule(s, controllerId) || rulerSealMovementLocked(s, controllerId)) return undefined;
  const links = direction === 'forward' ? origin.movementLinks : locations.filter(location => location.movementLinks.includes(origin.id)).map(location => location.id);
  return links.find(target => {
    if (!locations.some(location => location.id === target) || locked.has(target) || closed?.includes(target) ||
        isMovementEdgeForbidden(s, controllerId, from, target) || movementLockAt(s, target, controllerId).blocksEntry) return false;
    const occupants = s.players.filter(entry => entry.status === 'active' && entry.id !== controllerId && entry.locationId === target).map(entry => entry.id);
    return canOccupyLocation({map: s.map, config: s.locationConfig, locationId: target,
      movingPlayerId: controllerId, occupyingPlayerIds: occupants, ...(s.ruleOverrides ? {ruleOverrides: s.ruleOverrides} : {})});
  });
}
function executeReactionCounterCapability(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  if (!isAcceptedReactionCounterCapabilityAbility(a)) reject('resolution_failed', 'Unsupported reaction-counter semantic shape');
  const effect = a.effects[0]!; const controller = player(s, ctx.controllerId); const key = str(effect.counterKey);
  if (isAcceptedReactionCounterArmAbility(a)) {
    armReactionCounter(s, ctx.controllerId, ctx.sourceCardId, a);
    runtime(s).events.push({ type: 'reaction_counter_armed', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId });
    return;
  }
  if (isAcceptedReactionCounterHalveAbility(a)) {
    const current = reactionCounterValue(s, ctx.controllerId, key); const lost = Math.ceil(current / 2);
    setReactionCounterValue(s, ctx.controllerId, key, current - lost);
    runtime(s).events.push({ type: 'reaction_counter_halved_after_battle', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, before: current, after: current - lost, delta: -lost });
    return;
  }
  if (isAcceptedReactionCounterGainAbility(a)) {
    if (controller.mana < 1) reject('insufficient_mana', 'Cannot pay reaction-counter mana cost');
    spendMana(s, ctx.controllerId, 1);
    reveal(s, ctx.controllerId);
    setReactionCounterValue(s, ctx.controllerId, key, reactionCounterValue(s, ctx.controllerId, key) + 2);
    runtime(s).events.push({ type: 'reaction_counter_gained', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, delta: 2 }); return;
  }
  if (isAcceptedReactionCounterMoveAbility(a)) {
    const direction = effect.direction as 'forward' | 'backward'; const target = reactionMoveDestination(s, ctx.controllerId, direction);
    if (!target) reject('illegal_movement', 'No legal one-step reaction movement exists');
    const from = controller.locationId;
    const preEntry = preEntryEngagedPlayerIds(s, from, target);
    reactionCounterSpend(s, ctx.controllerId, key, Number(effect.amount));
    controller.locationId = target;
    recordMovementForAbilityRuntime(s, ctx.controllerId, from, target, false, true);
    processEvent(s, { id: nextId(s, 'reaction-move'), type: 'after_controller_enters_location', playerId: ctx.controllerId, locationId: target, locationChanged: from !== target, preEntryEngagedPlayerIds: preEntry });
    runtime(s).events.push({ type: 'reaction_counter_spent_for_movement', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, delta: -Number(effect.amount) }); return;
  }
  if (isAcceptedReactionCounterPlayTopAbility(a)) {
    const top = s.cards.find((entry) => entry.ownerPlayerId === ctx.controllerId && entry.controllerPlayerId === ctx.controllerId && entry.zone === 'deck');
    if (!top) reject('no_legal_target', 'No deck-top card is available');
    reactionCounterSpend(s, ctx.controllerId, key, 4);
    playBatch(s, ctx.controllerId, [{ type: 'play_card', cardInstanceId: top.instanceId }], 'effect', false, false, ['deck']); return;
  }
  if (isAcceptedReactionCounterPlayHandAbility(a)) {
    const pending = findPendingTarget(s, ctx, a, a.effects); if (pending) { runtime(s).pendingDecision = pending; return; }
    const targetId = ctx.selections[str(effect.target)]?.[0];
    if (!targetId || !s.cards.some((entry) => entry.instanceId === targetId && entry.ownerPlayerId === ctx.controllerId && entry.controllerPlayerId === ctx.controllerId && entry.zone === 'hand')) reject('invalid_target', 'Selected reaction free-play card is no longer in hand');
    reactionCounterSpend(s, ctx.controllerId, key, 7);
    playBatch(s, ctx.controllerId, [{ type: 'play_card', cardInstanceId: targetId }], 'effect', true, false, ['hand']); return;
  }
  if (isAcceptedMovedSourceDoubleAbility(a)) {
    if ((runtime(s).movementDistanceThisRound[ctx.controllerId] ?? 0) < 3) reject('illegal_action', 'Movement distance requirement is not met');
    const source = card(s, ctx.sourceCardId); const state = runtime(s).cardState[source.instanceId];
    if (!state?.active || state.faceDown || state.reactionMovementBasePowerDoubled || !['field','attack_area'].includes(source.zone)) reject('invalid_state', 'Source must be active for base-power doubling');
    state.reactionMovementBasePowerDoubled = true; runtime(s).events.push({ type: 'source_base_power_doubled_after_movement', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId }); return;
  }
}

function canActivateWithAvailableValues(s: GameState, sourceId: string, a: AuthoringAbility, event?: AbilityEvent): boolean {
  if (containsBattleLuckCloseDrawPlayNode(a) && !isAcceptedBattleLuckCloseDrawPlayAbility(a)) return false;
  if (isAcceptedBattleLuckCloseDrawPlayAbility(a) && !canActivateBattleCloseDrawPlay(s, sourceId, a)) return false;
  if (containsCommanderLifecyclePrivilegedNode(a) && !isAcceptedCommanderLifecyclePrivilegedAbility(a)) return false;
  if (isAcceptedRetriggerActiveDefinitionSetAbility(a) && !active(s, sourceId)) return false;
  if (isAcceptedDefinitionSetRelocationAbility(a) &&
      !canRelocateDefinitionSet(s, context(s, sourceId, a.id), a)) return false;
  if (isAcceptedRecallActiveDefinitionJoinSourceAbility(a)) {
    const source = card(s, sourceId);
    const controllerId = source.controllerPlayerId;
    if (!commanderSkillSourceAvailable(s, sourceId, controllerId) ||
        player(s, controllerId).mana < cardManaCost(s, sourceId) ||
        recallDefinitionSetCandidateIds(s, controllerId, a).length < 1) return false;
  }
  if (containsJointBattlefieldAttackPrivilegedNode(a) && !isAcceptedJointBattlefieldAttackAbility(a)) return false;
  if (isAcceptedSameBattlefieldTurnOrderAttackAbility(a) &&
      (!isBattlefield(s, player(s, card(s, sourceId).controllerPlayerId).locationId) || runtime(s).pendingBattlefieldAttackOfferTransaction)) return false;
  if (isAcceptedDefeatAllEngagedOpponentsAbility(a) && !isBattlefield(s, player(s, card(s, sourceId).controllerPlayerId).locationId)) return false;
  if (containsDeckRecycleReplayGrowthPrivilegedNode(a) && !isAcceptedDeckRecycleReplayGrowthAbility(a)) return false;
  if (containsManaTransactionPrivilegedNode(a) && !isAcceptedManaTransactionAbility(a)) return false;
  if (isAcceptedGrantSameLocationOpponentsManaAbility(a)) {
    const controllerId = card(s,sourceId).controllerPlayerId;
    if (!player(s,controllerId).locationId || a.kind === 'phase_action' &&
        (runtime(s).preventEffects || !manaGrantOpponents(s,controllerId).some(id => manaGrantHasEffect(s,id,2)))) return false;
  }
  if (isAcceptedSpendCounterIgnoreBattleLossAbility(a) &&
      structuredCounterValue(s, card(s, sourceId).controllerPlayerId, str(a.effects[0]?.counterKey)) < 1) return false;
  if (a.execution.mode !== 'automatic') return false;
  if (selectsAttackToClose(a)) {
    const source = card(s, sourceId);
    if (source.ownerPlayerId !== source.controllerPlayerId ||
        !soleOpponentAttackCloseTarget(s, source.controllerPlayerId)) return false;
  }
  if (a.kind === 'phase_action' && replacementWasUsed(s, sourceId, a.activation.phase)) return false;
  if (a.effects.some(effect => effect.type === 'schedule_at_player_action_end') &&
      runtime(s).playerActionEnds?.[card(s, sourceId).controllerPlayerId] === s.round.roundNumber) return false;
  if (a.id === CHALDEAS_SWAP && !maySwapMatchReveal(s, sourceId, event)) return false;
  if (!convergenceSourceAvailable(s,sourceId,a)) return false;
  if (a.id===BOUDICA_OATH_ADVANCE) {
    const c=card(s,sourceId), p=player(s,c.controllerPlayerId);
    if (event || !isBoudicaOathAdvance(a,c.definitionId) || c.ownerPlayerId!==p.id ||
        c.zone!=='skill' || p.servantCardId!=='servant.boudica' ||
        runtime(s).ongoingEffects.some(o=>o.abilityId===a.id && o.controllerId===p.id && o.startRound===s.round.roundNumber)) return false;
  }
  if (a.id==='sc-shuten-1.place-banquet') {
    const c=card(s,sourceId), p=player(s,c.controllerPlayerId);
    if (!isShutenBanquetAbility(a,c.definitionId) || c.ownerPlayerId!==p.id || c.zone!=='skill' ||
        p.servantCardId!=='servant.shuten' || p.mana<2) return false;
  }
  if (a.id==='sc-nero-3.emperor-privilege' && (!isNeroPreparationOrder(a,card(s,sourceId).definitionId) ||
      card(s,sourceId).ownerPlayerId!==card(s,sourceId).controllerPlayerId ||
      player(s,card(s,sourceId).controllerPlayerId).mana<2 || readNeroRoundOrder(s)?.round===s.round.roundNumber)) return false;
  if (containsReactionCounterPrivilegedNode(a) && !isAcceptedReactionCounterCapabilityAbility(a)) return false;
  if (isAcceptedReactionCounterCapabilityAbility(a)) {
    const effect = a.effects[0]!;
    const controllerId = card(s, sourceId).controllerPlayerId;
    const balance = reactionCounterValue(s, controllerId, str(effect.counterKey));
    if (isAcceptedReactionCounterGainAbility(a) && player(s, controllerId).mana < 1) return false;
    if (isAcceptedReactionCounterMoveAbility(a) &&
        (balance < Number(effect.amount) || !reactionMoveDestination(s, controllerId, effect.direction as 'forward' | 'backward'))) return false;
    if (isAcceptedReactionCounterPlayTopAbility(a)) {
      const top = s.cards.find(entry => entry.ownerPlayerId === controllerId && entry.controllerPlayerId === controllerId && entry.zone === 'deck');
      if (balance < 4 || !top) return false;
      try {
        playBatch(structuredClone(s), controllerId, [{type: 'play_card', cardInstanceId: top.instanceId}], 'effect', false, false, ['deck']);
      } catch { return false; }
    }
    if (isAcceptedReactionCounterPlayHandAbility(a) &&
        (balance < 7 || !hasMandatoryTargetAvailability(s, context(s, sourceId, a.id), a))) return false;
    if (isAcceptedMovedSourceDoubleAbility(a) && ((runtime(s).movementDistanceThisRound[controllerId] ?? 0) < 3 ||
        !active(s, sourceId) || runtime(s).cardState[sourceId]?.reactionMovementBasePowerDoubled)) return false;
  }
  if (activationContractFailure(s,sourceId,a,event)) return false;
  if (a.id==='sc-tomoe-2.inferno-fire' && (!isInfernoStatusPlan(a) || !isBattlefield(s,player(s,card(s,sourceId).controllerPlayerId).locationId))) return false;
  if (a.id === 'square-accel.combat' && (!normalizeSquareAccelPlan(a) || !hasMandatoryTargetAvailability(s, context(s,sourceId,a.id,event),a))) return false;
  const sealPlan = normalizeSealPlan(a, definition(s, sourceId)?.cardType);
  if (isCommandSpellCard(s, sourceId) && ['command-spell.free-move', 'command-spell.power-victory'].includes(a.id) && !sealPlan) return false;
  if (sealPlan?.kind === 'movement' && !hasMandatoryTargetAvailability(s, context(s, sourceId, a.id, event), a)) return false;
  if (isPlayActionStructuralCandidate(a) && !isPlayActionRouteCandidate(a) &&
      !isOkitaSincerityFlag(a,definition(s,sourceId)?.id ?? '')) return false;
  if (isPlaySourceCardWithCostResponseStructuralCandidate(a) && !isPlaySourceCardWithCostResponseRouteCandidate(a)) return false;
  if (isAddToAttackStructuralCandidate(a) && !isAddToAttackRouteCandidate(a)) return false;
  if (isFixedControllerAdvanceDrawActionCandidate(a) && !isFixedControllerAdvanceDrawActionSemantic(a)) return false;
  if (isAnyLocationExceptWorkshopMovementCandidate(a) && !isAnyLocationExceptWorkshopMovementSemantic(a)) return false;
  if (isResultBindingProductionBridgeRouteCandidate(a) && !isResultBindingProductionBridgeSemantic(a)) return false;
  if (isResultBindingProductionBridgeSemantic(a) && !hasMandatoryTargetAvailability(s, context(s, sourceId, a.id, event), a)) return false;
  if (isMagicResistancePowerModifierCandidate(a) && !isMagicResistancePowerModifierSemantic(a, definition(s, sourceId)?.id)) return false;
  if (isPresenceConcealmentAssassinationCandidate(a) && !isPresenceConcealmentAssassinationSemantic(a)) return false;
  if (isPreBattleDefeatCandidate(a) && !isAcceptedPreBattleDefeatAbility(a, 'compiled')) return false;
  if (isBattleLossVpWinnerRewardCandidate(a) && !isAcceptedBattleLossVpWinnerRewardAbility(a, 'compiled')) return false;
  if (isControllerDefeatedVpRewardCandidate(a) && !isAcceptedControllerDefeatedVpRewardAbility(a, 'compiled')) return false;
  if (isCombatOpponentPowerVpRewardCandidate(a) && !isAcceptedCombatOpponentPowerVpRewardAbility(a, 'compiled')) return false;
  if (isAcceptedCombatOpponentPowerVpRewardAbility(a, 'compiled') &&
    !trustedCombatOpponentPowerRewardFacts(s, card(s, sourceId).controllerPlayerId, event)) return false;
  if (isAlterEgoTransformCandidate(a) && !isAlterEgoTransformSemantic(a)) return false;
  if (isGameStartRuleOverrideCandidate(a) && !isGameStartRuleOverrideSemantic(a)) return false;
  if (isGameStartFixedControllerManaSetCandidate(a) && !isGameStartFixedControllerManaSetSemantic(a)) return false;
  if (isGameStartSkillProvisioningCandidate(a) &&
    (!isGameStartSkillProvisioningSemantic(a) || !gameStartSkillProvisioningPreflight(s, sourceId, a))) return false;
  if (isGameStartPlayerStatusAssignmentCandidate(a) &&
    (!isGameStartPlayerStatusAssignmentSemantic(a) ||
      !gameStartPlayerStatusAssignments(s, card(s, sourceId).controllerPlayerId, a))) return false;
  if (isOuterGodLifeAbilityCandidate(a) && !isOuterGodLifeAbilitySemantic(a)) return false;
  if (hasControllerMasterSkillDefinitionReturnCandidate(a)) return false;
  const isOwnCloseTrigger = event?.type === 'on_source_card_closed' && event.sourceCardId === sourceId && a.activation.trigger === 'on_source_card_closed';
  if (a.activation.requiresSourceState === 'active' && !active(s, sourceId) && !isOwnCloseTrigger) return false;
  if (isAcceptedPreBattleDefeatAbility(a, 'compiled')) {
    const controller = player(s, card(s, sourceId).controllerPlayerId);
    if (controller.status !== 'active' || !isBattlefield(s, controller.locationId)) return false;
  }
  if (runtime(s).cardState[sourceId]?.faceDown && !isOwnCloseTrigger) return false;
  const activationPhase = effectiveActivationPhase(s, sourceId, a);
  if (activationPhase && activationPhase !== phase(s)) return false;
  if (definition(s, sourceId)?.cardType === 'command_spell' &&
    Number((player(s, card(s, sourceId).controllerPlayerId) as unknown as { commandSpells?: number }).commandSpells ?? 3) <= 0) return false;
  if (isBattleLossResourceTriggerSemantic(a) &&
    Number((player(s, card(s, sourceId).controllerPlayerId) as unknown as { commandSpells?: number }).commandSpells ?? 3) <= 0) return false;
  if (!isRulerSealUseSemantic(a) && !isCommandSpellCard(s, sourceId) && (!isAcceptedReactionCounterCapabilityAbility(a) || isAcceptedReactionCounterGainAbility(a) || isAcceptedReactionCounterArmAbility(a)) && !a.effects.some(e => e.type === 'discard_restricted_draw_to_play_skill') && a.kind === 'phase_action' && !isCommanderResidueId(a.id)) {
    const perRoundUses = effectivePerRoundAbilityUses(s, sourceId, a);
    if (perRoundUses > 1) {
      if ((runtime(s).abilityUsage[`phase_action:${s.round.roundNumber}:${sourceId}:${a.id}`] ?? 0) >= perRoundUses) return false;
    } else if (runtime(s).usedAbilities[phaseAbilityUseKey(s, sourceId, a.id)] === s.round.roundNumber) {
      return false;
    }
  }
  if (abilityLimitReached(s, sourceId, a)) return false;
  if ((isPlayActionRouteCandidate(a) || isAddToAttackRouteCandidate(a) || isAnyLocationExceptWorkshopMovementSemantic(a) ||
    isRulerSealBindingSemantic(a) || isRulerSealUseSemantic(a)) &&
    !hasMandatoryTargetAvailability(s, context(s, sourceId, a.id, event), a)) return false;
  if (isPlaySourceCardWithCostResponseRouteCandidate(a)) {
    const ctx = context(s, sourceId, a.id, event);
    if (!hasPlayableSourceCardInHand(s, ctx)) return false;
    if (playFailure(s, ctx.controllerId, sourceId, false, true, true, true)) return false;
    if (!hasAvailableManaForFixedCosts(s, ctx, a)) return false;
  }
  if (isFixedControllerAdvanceDrawActionSemantic(a) &&
    !hasAvailableManaForFixedCosts(s, context(s, sourceId, a.id, event), a)) return false;
  if (isCloseSourceCardOnPlayedTrigger(a) && closeSourceStateError(s, sourceId, card(s, sourceId).controllerPlayerId)) return false;
  if (isAlterEgoTransformSemantic(a)) {
    const ctx = context(s, sourceId, a.id, event);
    if (!alterEgoTriggerTarget(s, sourceId, event)) return false;
    if (classifyAlterEgoTransformVariant(a) === 'ex' && !hasAvailableManaForFixedCosts(s, ctx, a)) return false;
  }
  const activationContext = context(s, sourceId, a.id, event);
  if ([RYOUMA_BLADE_READY,RYOUMA_DRAGON_READY].includes(a.id) && !ryoumaExtraPlayOptions(s,activationContext).length) return false;
  if (isAcceptedCombatOpponentPowerVpRewardAbility(a, 'compiled')) return !faceUpEffectPlayLimitReached(s, activationContext, a);
  if (a.effects.some(isGrantedBasicDoubleRemoveEffect) && !hasAvailableManaForFixedCosts(s, activationContext, a)) return false;
  if (a.effects.some(isGainManaEqualSelectedPaidCostEffect) && !hasMandatoryTargetAvailability(s, activationContext, a)) return false;
  if (a.effects[0]?.type === 'close_source_card' && a.effects.some(e => e.type === 'play_selected_cards') &&
    (isCardCloseForbidden(s, sourceId) || !hasMandatoryTargetAvailability(s, activationContext, a))) return false;
  if (a.effects.some(e => e.type === 'discard_restricted_draw_to_play_skill') && !hasMandatoryTargetAvailability(s, activationContext, a)) return false;
  for (const eff of a.effects.filter(e => e.type === 'temporarily_remove_attack_and_place_hand_card')) {
    const removeT = a.targets.find(t => t.id === str(eff.removeTarget));
    const placeT = a.targets.find(t => t.id === str(eff.placeTarget));
    if (!removeT || !placeT) return false;
    const removable = candidates(s, activationContext, removeT).filter(id => {
      const d = definition(s, id);
      return !(d && perGamePlayLimit(d)) && cardManaCost(s, id) <= player(s, activationContext.controllerId).mana;
    });
    const placeable = candidates(s, activationContext, placeT);
    if (removable.length === 0 || placeable.length === 0) return false;
  }
  for (const eff of a.effects.filter(e => e.type === 'activate_facedown_attack_in_combat')) {
    const targetT = a.targets.find(t => t.id === str(eff.target));
    if (!targetT) return false;
    const manaAvail = player(s, activationContext.controllerId).mana;
    const affordable = candidates(s, activationContext, targetT).filter(id => {
      const due = eff.fixedManaCost !== undefined ? Number(eff.fixedManaCost) : cardManaCost(s, id) * Number(eff.costMultiplier);
      return due <= manaAvail;
    });
    if (affordable.length === 0) return false;
  }
  for (const eff of a.effects.filter(e => e.type === 'close_same_battlefield_basic_and_both_lose_vp')) {
    const targetT = a.targets.find(t => t.id === str(eff.target));
    const ctrl = player(s, activationContext.controllerId);
    if (!targetT || !isBattlefield(s, ctrl.locationId)) return false;
    const eligible = candidates(s, activationContext, targetT).filter(id => {
      const c = card(s, id);
      const d = definition(s, id);
      return c.zone === 'attack_area' && active(s, id) && !runtime(s).cardState[id]?.faceDown &&
        d?.cardType === 'basic_attack' && !isCardCloseForbidden(s, id, ctrl.id) &&
        sameBattlefield(s, ctrl.locationId, player(s, c.controllerPlayerId).locationId) &&
        (c.controllerPlayerId === ctrl.id || !isProtectedFromOpponentEffects(s, c.controllerPlayerId, ctrl.id));
    });
    if (eligible.length === 0) return false;
  }
  for (const eff of a.effects.filter(e => e.type === 'gain_next_round_total_power_from_selected_attack')) {
    const targetT = a.targets.find(t => t.id === str(eff.target));
    const ctrl = player(s, activationContext.controllerId);
    if (!targetT || !isBattlefield(s, ctrl.locationId)) return false;
    const eligible = candidates(s, activationContext, targetT).filter(id => {
      const c = card(s, id);
      return c.zone === 'attack_area' && active(s, id) && !runtime(s).cardState[id]?.faceDown &&
        c.controllerPlayerId !== ctrl.id &&
        sameBattlefield(s, ctrl.locationId, player(s, c.controllerPlayerId).locationId) &&
        !isProtectedFromOpponentEffects(s, c.controllerPlayerId, ctrl.id);
    });
    if (eligible.length === 0) return false;
  }
  for (const eff of a.effects.filter(e => e.type === 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss')) {
    const targetT = a.targets.find(t => t.id === str(eff.target));
    const attr = str(eff.attribute);
    if (!targetT || !attr) return false;
    const extraCost = Number(eff.extraUseManaCost ?? 0);
    const usedCount = runtime(s).abilityUsage[`phase_action:${s.round.roundNumber}:${sourceId}:${a.id}`] ?? 0;
    if (usedCount >= 1 && extraCost > 0 && player(s, activationContext.controllerId).mana < extraCost) return false;
    const eligible = candidates(s, activationContext, targetT).filter(id => matchesResidualAttributeBasic(s, id, attr));
    if (eligible.length === 0) return false;
  }
  for (const eff of a.effects.filter(e => e.type === 'close_same_location_skill_with_volunteer_mana')) {
    const skillT = a.targets.find(t => t.id === str(eff.target));
    const maxHelper = eff.maxHelperManaPerPlayer === undefined ? 1 : Number(eff.maxHelperManaPerPlayer);
    if (!skillT || sameLocationCloseableSkillCandidates(s, activationContext, skillT, maxHelper).length === 0) return false;
  }
  if (!a.conditions.every(c => condition(s, activationContext, c))) return false;
  if (a.cost.some(cost => cost.type === 'pay_mana' && node(cost.amount).formulaRef === 'card.currentManaCost')) {
    const required = a.cost.filter(cost => cost.type === 'pay_mana').reduce((sum, cost) => {
      const amount = node(cost.amount);
      return sum + (amount.var ? 0 : abilityManaCost(s, activationContext, cost));
    }, 0);
    if (!Number.isSafeInteger(required) || required < 0 || player(s, activationContext.controllerId).mana < required) return false;
  }
  return !faceUpEffectPlayLimitReached(s, activationContext, a);
}
function isGameStartRuleOverrideCandidate(a: AuthoringAbility): boolean {
  return a.effects.some((effect) => effect.type === 'install_rule_override');
}
export function isGameStartRuleOverrideSemantic(a: AuthoringAbility): boolean {
  if (!isGameStartRuleOverrideCandidate(a) || a.kind !== 'forced_trigger' || a.execution.mode !== 'automatic' ||
    !Array.isArray(a.execution.allowedOperations) || a.execution.allowedOperations.length) return false;
  if (str(a.activation.trigger) !== 'game_start' || Object.keys(a.activation).some((key) => key !== 'trigger')) return false;
  if (a.conditions.length || a.targets.length || a.cost.length || a.creates.length || a.ruleModifiers.length) return false;
  const responseKeys = Object.keys(a.responseWindow);
  if (responseKeys.some((key) => !['order', 'passBehavior'].includes(key)) ||
    (a.responseWindow.order !== undefined && a.responseWindow.order !== 'turn_order') ||
    (a.responseWindow.passBehavior !== undefined && a.responseWindow.passBehavior !== 'decline_this_window') ||
    Object.keys(a.limit).length || Object.keys(a.visibility).length || Object.keys(a.lifecycle).length) return false;
  if (!a.effects.length || !a.effects.every((effect) => isExactGameStartRuleOverrideEffect(effect))) return false;
  const rules = a.effects.map((effect) => str(effect.rule));
  return new Set(rules).size === rules.length;
}

function provisionedSkillCardIsValid(s: GameState, instance: CardInstance, controllerId: string): boolean {
  const state = runtime(s).cardState[instance.instanceId];
  return instance.ownerPlayerId === controllerId && instance.controllerPlayerId === controllerId &&
    instance.zone === 'skill' && instance.visibility.scope === 'owner_only' &&
    instance.visibility.ownerPlayerId === controllerId && state?.active !== true && state?.faceDown !== true;
}

function gameStartSkillProvisioningPreflight(s: GameState, sourceId: string, a: AuthoringAbility): boolean {
  const source = card(s, sourceId); const controller = player(s, source.controllerPlayerId);
  const sourceDefinition = definition(s, sourceId) as ExecutableCardDefinition | undefined;
  if (source.ownerPlayerId !== controller.id || source.zone !== 'skill' || sourceDefinition?.cardType !== 'master_skill' ||
    sourceDefinition.ownerId !== controller.masterCardId) return false;
  const targets = a.effects[0]?.targetDefinitionIds;
  if (!Array.isArray(targets)) return false;
  for (const definitionId of targets) {
    if (typeof definitionId !== 'string') return false;
    const target = runtime(s).pack.cards[definitionId] as ExecutableCardDefinition | undefined;
    if (!target || target.mode !== 'automatic' || target.cardType !== 'master_skill' ||
      target.ownerId !== controller.masterCardId || target.initialZone !== undefined) return false;
    const existing = s.cards.filter((candidate) => candidate.definitionId === definitionId);
    if (existing.length > 1 || (existing.length === 1 && !provisionedSkillCardIsValid(s, existing[0]!, controller.id))) return false;
  }
  return true;
}

function provisionGameStartSkillCards(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  if (!isGameStartSkillProvisioningSemantic(a) || !gameStartSkillProvisioningPreflight(s, ctx.sourceCardId, a)) {
    reject('resolution_failed', 'Unsupported game-start skill-provisioning semantic shape');
  }
  const targets = a.effects[0]!.targetDefinitionIds as string[];
  for (const definitionId of targets) {
    if (s.cards.some((candidate) => candidate.definitionId === definitionId)) continue;
    const instanceId = nextId(s, 'provisioned-skill');
    s.cards.push({
      instanceId, definitionId, ownerPlayerId: ctx.controllerId, controllerPlayerId: ctx.controllerId,
      zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: ctx.controllerId }, generatedBy: ctx.sourceCardId,
    });
    runtime(s).cardState[instanceId] = { active: false, faceDown: false, playedRound: s.round.roundNumber };
    runtime(s).events.push({
      type: 'card_created', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
      cardInstanceId: instanceId, toZone: 'skill', movedCount: 1,
    });
  }
}

function isPassiveRecycleSource(definition: AuthoringCard | undefined): boolean {
  return !!definition && definition.abilities.some(isAcceptedAutomaticRecycleKeepGainCounterAbility) &&
    definition.abilities.every(ability => isAcceptedAutomaticRecycleKeepGainCounterAbility(ability) ||
      isAcceptedSpendCounterIgnoreBattleLossAbility(ability));
}
function isActivationOnlyDefinition(s: GameState, definitionId: string): boolean {
  return Object.values(runtime(s).pack.cards).some((source) =>
    source.abilities.some((ability) =>
      isActivateCardByIdTrigger(ability) &&
      ability.effects.some((effect) => effect.type === 'activate_card_by_id' && effect.definitionId === definitionId)));
}
function allHandFaceUpForbiddenByEffect(s: GameState, playerId: string): boolean {
  const hand = s.cards.filter(c => c.controllerPlayerId === playerId && c.zone === 'hand' && entersAttackArea(s, c.instanceId));
  return hand.length > 0 && hand.every(c => {
    const d = definition(s, c.instanceId);
    return !!d && (faceUpCardPlayLimitReached(s, playerId) || ongoingCardPlayForbidRules(s, playerId, c.instanceId).some(rule =>
      ['situation_restrictions', 'situation_play_forbid', 'play_card_attribute'].includes(rule) && !hasPlayRuleException(d, rule)));
  });
}
function hasAddedCombatPlayPhase(s: GameState, playerId: string, cardInstanceId: string): boolean {
  const c = s.cards.find(candidate => candidate.instanceId === cardInstanceId);
  if (!c || c.controllerPlayerId !== playerId || c.zone !== 'hand') return false;
  return liveOngoing(s).some(o =>
    o.startRound === s.round.roundNumber &&
    o.ruleModifiers.some(m => {
      const def = m.definition;
      if (str(def.rule) !== 'card.playPhase' || str(def.operation) !== 'add' || str(def.value) !== 'combat') return false;
      const scope = node(def.scope);
      if (str(scope.subject) !== 'all_players' || str(scope.zone) !== 'hand') return false;
      const modCtx = context(s, o.sourceCardId, o.abilityId);
      return nodes(scope.constraints).every(x => constraint(s, modCtx, c, x));
    }));
}
function allowsFaceDownSkillPlay(s: GameState, controllerId: string, definitionId: string): boolean {
  for (const c of s.cards) {
    if (c.controllerPlayerId !== controllerId) continue;
    if (c.zone === 'skill') {
      // Passive permission on skill card applies from skill zone
    } else if ((c.zone === 'attack_area' || c.zone === 'field') && active(s, c.instanceId) && !runtime(s).cardState[c.instanceId]?.faceDown) {
      // Also applies while active face-up on board
    } else {
      continue;
    }
    const def = definition(s, c.instanceId);
    if (!def) continue;
    for (const ab of def.abilities) {
      if (ab.kind !== 'passive') continue;
      for (const mod of ab.ruleModifiers) {
        if (str(mod.rule) === 'card.allow_face_down_play' && str(mod.operation) === 'add' &&
            mod.value === true && str(node(mod.scope).cardId) === definitionId) {
          return true;
        }
      }
    }
  }
  return false;
}
const NURSERY_GRIEF_CARD = 'servant.nursery.skill.sc-nursery-3';
const NURSERY_GRIEF_ABILITY = 'sc-nursery-3.same-basic-close';
const NURSERY_GRIEF_SELECT_CARD = 'nursery_grief_basic_attack';
const NURSERY_GRIEF_SELECT_PLAYER = 'nursery_grief_recipient';

function isNurseryGriefSource(s: GameState, id: string): boolean {
  return definition(s, id)?.id === NURSERY_GRIEF_CARD &&
    definition(s, id)?.abilities.some(a => a.id === NURSERY_GRIEF_ABILITY &&
      a.conditions.some(c => c.type === 'nursery_grief_matches_engaged_basic')) === true;
}
function nurseryGriefMarker(s: GameState, sourceId: string, definitionId: string): string {
  return JSON.stringify(['nursery-grief', sourceId, runtime(s).cardState[sourceId]?.playedAtSequence, definitionId]);
}
function nurseryGriefBasicOptions(s: GameState, playerId: string, choices: PlayCardAction[]): string[] {
  return s.cards.filter(c => c.zone === 'hand' && c.ownerPlayerId === playerId && c.controllerPlayerId === playerId &&
    !choices.some(ch => ch.cardInstanceId === c.instanceId) && definition(s, c.instanceId)?.cardType === 'basic_attack')
    .map(c => c.instanceId).sort();
}
function nurseryGriefRecipientOptions(s: GameState, playerId: string): string[] {
  const locationId = player(s, playerId).locationId;
  return s.players.filter(p => !!locationId && p.id !== playerId && p.status === 'active' &&
    p.locationId === locationId).map(p => p.id).sort();
}
function nurseryGriefChoices(s: GameState, d: PendingDecision): PlayCardAction[] {
  return d.context.variables.staged === 1 ? peekStagedAttacks(s)[d.controllerId] ?? [] :
    [{type: 'play_card', cardInstanceId: d.context.sourceCardId}];
}
function nurseryGriefPendingOptions(s: GameState, d: PendingDecision): string[] {
  return d.target.id === NURSERY_GRIEF_SELECT_CARD
    ? nurseryGriefBasicOptions(s, d.controllerId, nurseryGriefChoices(s, d))
    : nurseryGriefRecipientOptions(s, d.controllerId);
}
function isNurseryGriefDecision(d: PendingDecision): boolean {
  return [NURSERY_GRIEF_SELECT_CARD, NURSERY_GRIEF_SELECT_PLAYER].includes(str(d.target.id));
}
function validNurseryGriefDecision(s: GameState, d: PendingDecision): boolean {
  const ctx = d.context;
  const source = s.cards.find(c => c.instanceId === ctx.sourceCardId && c.controllerPlayerId === d.controllerId);
  if (!source || !isNurseryGriefSource(s, source.instanceId) || ctx.controllerId !== d.controllerId ||
      ctx.abilityId !== NURSERY_GRIEF_ABILITY || d.remainingEffects.length || d.interaction ||
      ctx.variables.round !== s.round.roundNumber || ![0, 1].includes(ctx.variables.staged!) ||
      d.min !== 0 || d.max !== 1 || node(d.target.count).min !== 0 || node(d.target.count).max !== 1 ||
      playFailure(s, d.controllerId, source.instanceId, false, ctx.variables.staged === 1)) return false;
  const choices = nurseryGriefChoices(s, d);
  if (!choices.some(ch => ch.cardInstanceId === source.instanceId && !ch.faceDown)) return false;
  if (d.target.id === NURSERY_GRIEF_SELECT_CARD) {
    if (d.target.type !== 'card_instance' || Object.keys(ctx.selections).length !== 0) return false;
  } else if (d.target.type !== 'player' || Object.keys(ctx.selections).length !== 1 ||
      ctx.selections.grief?.length !== 1 ||
      !nurseryGriefBasicOptions(s, d.controllerId, choices).includes(ctx.selections.grief[0]!)) return false;
  return exactPlayerArray(d.candidates, nurseryGriefPendingOptions(s, d));
}
function stageNurseryGriefChoice(s: GameState, p: string, sourceId: string, staged: boolean, grief?: string): void {
  const ctx = context(s, sourceId, NURSERY_GRIEF_ABILITY);
  ctx.variables = {round:s.round.roundNumber, staged:staged ? 1 : 0};
  ctx.selections = grief ? {grief:[grief]} : {};
  const decision: PendingDecision = {id:nextId(s,'nursery-grief'),controllerId:p,
    target:{id:grief ? NURSERY_GRIEF_SELECT_PLAYER : NURSERY_GRIEF_SELECT_CARD,type:grief ? 'player' : 'card_instance',count:{min:0,max:1}},
    candidates:[],min:0,max:1,context:ctx,remainingEffects:[]};
  decision.candidates = nurseryGriefPendingOptions(s, decision);
  if (!decision.candidates.length || !validNurseryGriefDecision(s, decision)) reject('play_requirement','Jabberwock needs a legal basic attack and opponent');
  runtime(s).pendingDecision = decision;
}
type BabylonPlay = PlayCardAction & { gilBabylonChoice?: string };
const BABYLON_CANCEL = 'gil-babylon-cancel';
const babylonOptions = () => Array.from({ length: 1 << GIL_BABYLON_ATTRIBUTES.length }, (_, mask) => ({
  id: 'gil-babylon:' + mask,
  attributes: GIL_BABYLON_ATTRIBUTES.filter((_, index) => (mask & 1 << index) !== 0),
}));
function isGilBabylonSource(s: GameState, id: string): boolean {
  const d = definition(s, id);
  return !!d && d.mode === 'automatic' && isGilBabylonChoiceCost(d.id, d.cardFace);
}
function babylonOption(play: BabylonPlay) {
  return play.gilBabylonChoice === undefined ? undefined : babylonOptions().find(option => option.id === play.gilBabylonChoice);
}
function quotePlay(s: GameState, play: BabylonPlay): number {
  return play.faceDown ? 0 : cardManaCost(s, play.cardInstanceId, babylonOption(play)?.attributes.length);
}
function availableBabylonOptions(s: GameState, playerId: string, sourceId: string) {
  const staged = peekStagedAttacks(s)[playerId] ?? [];
  if (staged.some(play => play.cardInstanceId === sourceId) ||
      !isGilBabylonSource(s, sourceId) || playFailure(s, playerId, sourceId)) return [];
  return babylonOptions().filter(option => {
    const batch: BabylonPlay[] = [...staged, {type:'play_card', cardInstanceId:sourceId, gilBabylonChoice:option.id}];
    if (!cardsCanPlayInAuthoredBatch(s, batch.map(play => play.cardInstanceId)) || !sasakiAppendBatchAllowed(s, playerId, batch)) return false;
    if (regularTurn(s, playerId) && !regularAttackPlan(s, playerId, batch)) return false;
    const adjustments = jointAttackAdjustments(s, batch);
    return batch.reduce((sum, play) => sum + quotePlay(s, play) + (play.faceDown ? 0 : adjustments.get(play.cardInstanceId)?.mana ?? 0), 0) <= player(s, playerId).mana;
  }).map(({ id, attributes }) => ({
    id, label: (attributes.length ? attributes.join('、') : '不附加属性') + '（X = ' + attributes.length + '）',
  }));
}
function babylonTarget(options: {id:string;label:string}[]) {
  return {id:BABYLON_CHOICE,type:'choice',options:[...options,{id:BABYLON_CANCEL,label:'取消暂存'}],count:{min:1,max:1}};
}
function validBabylonDecision(s: GameState, d: PendingDecision): boolean {
  const ctx = d.context;
  if (!s.cards.some(c => c.instanceId === ctx.sourceCardId && c.controllerPlayerId === d.controllerId) ||
      ctx.controllerId !== d.controllerId || ctx.abilityId !== BABYLON_CHOICE ||
      !exactRestoreValue(ctx.variables,{round:s.round.roundNumber}) || Object.keys(ctx.selections).length ||
      ctx.event || d.interaction || d.remainingEffects.length || d.min !== 1 || d.max !== 1) return false;
  const options = availableBabylonOptions(s,d.controllerId,ctx.sourceCardId);
  if (!options.length) return false;
  const target = babylonTarget(options);
  return exactRestoreValue(d.target,target) && exactPlayerArray(d.candidates,target.options.map(o=>o.id));
}
function openBabylonDecision(s: GameState, playerId: string, sourceId: string): void {
  const options = availableBabylonOptions(s,playerId,sourceId);
  if (!options.length) reject('insufficient_mana','No legal Babylon attribute choice can be staged');
  const target = babylonTarget(options), ctx = context(s,sourceId,BABYLON_CHOICE);
  ctx.variables = {round:s.round.roundNumber};
  runtime(s).pendingDecision = {id:nextId(s,BABYLON_CHOICE),controllerId:playerId,target,context:ctx,
    candidates:target.options.map(o=>o.id),min:1,max:1,remainingEffects:[]};
}
const MOLAY = 'servant.molay';
const MOLAY_PILGRIMAGE = MOLAY+'.skill.sc-molay-1';
const MOLAY_FRIDAY = MOLAY+'.skill.sc-molay-2';
const MOLAY_ORDINATION = MOLAY+'.skill.sc-molay-3';
const MOLAY_OUTER_LIFE = MOLAY+'.skill.sc-molay-4';
const MOLAY_CLOSE_TARGET = 'molay_pilgrimage_close';
function molayMark(...parts:string[]):string { return JSON.stringify(parts); }
function molayFridayActive(s:GameState,id:string):boolean {
  return s.players.some(p=>p.id===id && p.servantCardId===MOLAY) && s.cards.some(c=>c.definitionId===MOLAY_FRIDAY &&
    c.ownerPlayerId===id && c.controllerPlayerId===id && c.zone==='attack_area' &&
    active(s,c.instanceId) && !runtime(s).cardState[c.instanceId]?.faceDown);
}
function molayIsForeigner(s:GameState,id:string):boolean {
  return player(s,id).servantCardId===MOLAY && (molayFridayActive(s,id) ||
    runtime(s).usedAbilities[molayMark('molay-foreigner',id)]===s.round.roundNumber);
}
function molayCloseOptions(s:GameState,ctx:EffectContext):string[] {
  if (!molayIsForeigner(s,ctx.controllerId) || !active(s,ctx.sourceCardId)) return [];
  return s.cards.filter(c=>c.controllerPlayerId===ctx.controllerId && ['attack_area','field'].includes(c.zone) &&
    (c.instanceId===ctx.sourceCardId || definition(s,c.instanceId)?.cardFace.semanticCategory==='outer_god_life') &&
    active(s,c.instanceId) && !runtime(s).cardState[c.instanceId]?.faceDown &&
    !isCardCloseForbidden(s,c.instanceId)).map(c=>c.instanceId).sort();
}
function validMolayClose(s:GameState,d:PendingDecision):boolean {
  const ctx=d.context;
  return d.controllerId===ctx.controllerId && ctx.abilityId==='sc-molay-1.pre-combat-close' &&
    definition(s,ctx.sourceCardId)?.id===MOLAY_PILGRIMAGE && phase(s)==='combat' &&
    ctx.event?.type==='controller_combat_action_window' && runtime(s).processedEvents.includes(ctx.event.id) &&
    !d.interaction && d.target.id===MOLAY_CLOSE_TARGET && d.target.type==='card_instance' &&
    d.min===1 && d.max===1 && node(d.target.count).min===1 && node(d.target.count).max===1 &&
    !d.remainingEffects.length && d.candidates.length>0 && exactPlayerArray(d.candidates,molayCloseOptions(s,ctx));
}
function createMolayOuterLife(s:GameState,source:CardInstance,id:string):void {
  const r=runtime(s);
  const d=r.pack.cards[MOLAY_OUTER_LIFE];
  const ability=d?.abilities.find(isOuterGodLifeAbilitySemantic);
  if (!d || !ability || player(s,id).status!=='active') return;
  const instanceId=nextId(s,'molay-outer-life');
  s.cards.push({instanceId,definitionId:MOLAY_OUTER_LIFE,ownerPlayerId:id,controllerPlayerId:id,
    zone:'attack_area',visibility:{scope:'public'},generatedBy:source.instanceId});
  r.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,playedAtSequence:++r.sequence};
  recordFirstActivationRound(s,instanceId);
  // Creation and activation are not a play declaration (§11.10).
  applyOuterGodLifeUse(s,context(s,instanceId,ability.id),ability);
  r.events.push({type:'molay_temporary_outer_life_activated',playerId:id,sourceCardId:source.instanceId,
    cardInstanceId:instanceId});
}
function dissolveMolayOuterLife(s:GameState,id:string):void {
  const r=runtime(s);
  const c=s.cards.find(card=>card.instanceId===id && card.definitionId===MOLAY_OUTER_LIFE && card.generatedBy);
  if (!c) return;
  s.cards=s.cards.filter(card=>card.instanceId!==id);
  delete r.cardState[id];
  r.events.push({type:'molay_temporary_outer_life_dissolved',playerId:c.controllerPlayerId,
    sourceCardId:c.generatedBy!,cardInstanceId:id});
}
function dissolveMolayClosedOuterLife(s:GameState):void {
  for (const c of s.cards.filter(c=>c.definitionId===MOLAY_OUTER_LIFE && c.generatedBy)) {
    if (!['attack_area','field'].includes(c.zone) || !active(s,c.instanceId) || runtime(s).cardState[c.instanceId]?.faceDown) {
      dissolveMolayOuterLife(s,c.instanceId);
    }
  }
}
function settleMolayRound(s:GameState,event:AbilityEvent):void {
  const r=runtime(s),round=s.round.roundNumber;
  if (event.type==='round_end') {
    for(const c of s.cards.filter(c=>c.definitionId===MOLAY_OUTER_LIFE && c.generatedBy)) dissolveMolayOuterLife(s,c.instanceId);
    return;
  }
  if (event.type!=='round_start' || event.id!=='round-start:'+round) return;
  for (const source of s.cards.filter(c=>c.definitionId===MOLAY_ORDINATION && c.ownerPlayerId===c.controllerPlayerId)) {
    if (!definition(s,source.instanceId)?.abilities.some(a=>a.id==='sc-molay-3.temptation' && a.effects[0]?.type==='molay_tempt_location') ||
        player(s,source.controllerPlayerId).servantCardId!==MOLAY || player(s,source.controllerPlayerId).status!=='active') continue;
    for (const target of s.players) {
      const key=molayMark('molay-tempted',source.instanceId,target.id);
      if (r.usedAbilities[key]!==round) continue;
      delete r.usedAbilities[key];
      r.usedAbilities[molayMark('molay-foreigner',source.controllerPlayerId)] = round;
      if(target.status==='active') createMolayOuterLife(s,source,target.id);
    }
  }
}
const RYOUMA_DRAGON_CARD = 'servant.ryouma.skill.sc-ryouma-3';
const RYOUMA_DRAGON_WRATH = 'sc-ryouma-3.dragon-wrath';
const RYOUMA_DRAGON_DISCARD = 'ryouma_dragon_wrath_discard';
const RYOUMA_BLADE_CARD = 'servant.ryouma.skill.sc-ryouma-2';
const RYOUMA_EXTRA_PLAY = 'ryouma_matched_batch_extra';
const RYOUMA_BLADE_READY = 'sc-ryouma-2.double-strength';
const RYOUMA_DRAGON_READY = 'sc-ryouma-3.double-agility';
const RYOUMA_BLADE_BONUS = 'sc-ryouma-2.ship-plans';
const RYOUMA_BLADE_CLOSE = 'sc-ryouma-2.ship-plans-close';
function ryoumaBladeUsedKey(id:string):string { return JSON.stringify(['ryouma-blade-used',id]); }
function ryoumaBladePowerKey(s:GameState,id:string):string {
  return JSON.stringify(['ryouma-blade-power',id,runtime(s).cardState[id]?.playedAtSequence]);
}
function exactRyoumaSource(s:GameState,id:string,abilityId:string):boolean {
  const source = s.cards.find(c=>c.instanceId===id);
  const expected = [RYOUMA_DRAGON_READY,RYOUMA_DRAGON_WRATH].includes(abilityId) ? RYOUMA_DRAGON_CARD : RYOUMA_BLADE_CARD;
  return !!source && source.definitionId===expected && source.ownerPlayerId===source.controllerPlayerId &&
    definition(s,id)?.abilities.some(a=>a.id===abilityId)===true;
}
function ryoumaBatchMatches(s:GameState,ctx:EffectContext, attr:string, basicOnly=false):string[] {
  const event=ctx.event;
  if (event?.type!=='on_card_played' || event.playerId!==ctx.controllerId ||
      !runtime(s).processedEvents.includes(event.id) || !Array.isArray(event.playedCards)) return [];
  const ids=event.playedCards.filter(entry=>entry.controllerId===ctx.controllerId && !entry.faceDown &&
    s.cards.some(c=>c.instanceId===entry.instanceId && c.controllerPlayerId===ctx.controllerId && c.zone==='attack_area') &&
    active(s,entry.instanceId) && runtime(s).cardState[entry.instanceId]?.playedRound===s.round.roundNumber &&
    (basicOnly ? definition(s,entry.instanceId)?.cardType==='basic_attack' : isAttack(definition(s,entry.instanceId))) &&
    getEffectiveCardAttributes(s,entry.instanceId).includes(attr)).map(entry=>entry.instanceId);
  return new Set(ids).size===ids.length && ids[ids.length - 1]===event.sourceCardId ? ids : [];
}
function ryoumaExtraPlayOptions(s:GameState,ctx:EffectContext):string[] {
  const blade=ctx.abilityId===RYOUMA_BLADE_READY;
  const allowed=blade?['魔术','迅捷']:['力量','特殊'];
  if (![RYOUMA_BLADE_READY,RYOUMA_DRAGON_READY].includes(ctx.abilityId) ||
      !exactRyoumaSource(s,ctx.sourceCardId,ctx.abilityId) ||
      !['skill','attack_area'].includes(card(s,ctx.sourceCardId).zone) ||
      ryoumaBatchMatches(s,ctx,blade?'力量':'迅捷').length!==2) return [];
  return s.cards.filter(c=>c.controllerPlayerId===ctx.controllerId && ['hand','skill'].includes(c.zone) &&
    entersAttackArea(s,c.instanceId) && getEffectiveCardAttributes(s,c.instanceId).some(attr=>allowed.includes(attr)) &&
    !isNurseryGriefSource(s,c.instanceId) && !playFailure(s,ctx.controllerId,c.instanceId,false,true,true,true))
    .map(c=>c.instanceId).sort();
}
function validRyoumaExtraPlay(s:GameState,d:PendingDecision):boolean {
  return d.controllerId===d.context.controllerId && d.target.id===RYOUMA_EXTRA_PLAY && d.target.type==='card_instance' &&
    d.min===0 && d.max===1 && node(d.target.count).min===0 && node(d.target.count).max===1 &&
    !d.interaction && !d.remainingEffects.length && exactPlayerArray(d.candidates,ryoumaExtraPlayOptions(s,d.context)) && d.candidates.length>0;
}


function ryoumaDiscardOptions(s: GameState, id: string): string[] {
  return s.cards.filter(c => c.zone === 'hand' && c.ownerPlayerId === id && c.controllerPlayerId === id).map(c=>c.instanceId).sort();
}
function validRyoumaDiscard(s: GameState, d: PendingDecision): boolean {
  const ctx = d.context;
  const physical = s.cards.find(c => c.instanceId === ctx.sourceCardId && c.controllerPlayerId === d.controllerId);
  if (!physical || physical.definitionId !== RYOUMA_DRAGON_CARD || !active(s,physical.instanceId) ||
      ctx.controllerId !== d.controllerId || ctx.abilityId !== RYOUMA_DRAGON_WRATH ||
      !definition(s,physical.instanceId)?.abilities.some(a => a.id === RYOUMA_DRAGON_WRATH &&
        a.effects[1]?.type === 'ryouma_discard_strength_for_power') ||
      !runtime(s).abilityUsage['phase_action:'+s.round.roundNumber+':'+physical.instanceId+':'+ctx.abilityId] ||
      d.target.id !== RYOUMA_DRAGON_DISCARD || d.target.type !== 'card_instance' || d.interaction ||
      ctx.variables.round !== s.round.roundNumber || Object.keys(ctx.selections).length || d.remainingEffects.length) return false;
  const live = ryoumaDiscardOptions(s,d.controllerId);
  return d.min === 0 && d.max === live.length && node(d.target.count).min === 0 && node(d.target.count).max === live.length &&
    exactPlayerArray(d.candidates,live);
}
function playFailure(s: GameState, p: string, sourceId: string, faceDown = false, ignoreStagedAttackLimit = false, ignoreAttackLimit = false, ignoreTiming = false, allowRequiredAdditionalPlay = false, ignoreManaCost = false, advanceGroupException = false, sourceZones: readonly string[] = ['hand', 'skill'], ignoreRestrictedDrawLock = false): string | undefined {
  if (hasEffectDefeat(s, p)) return 'defeated_cannot_play';
  const restricted = !ignoreRestrictedDrawLock ? runtime(s).restrictedActionTurnPlayByPlayer?.[p] : undefined;
  if (restricted && restricted.round === s.round.roundNumber && !restricted.allowedCardIds.includes(sourceId)) return 'restricted_to_drawn_cards';
  const c = card(s, sourceId); const d = definition(s, sourceId); if (!d) return 'unsupported';
  if (isNurseryGriefSource(s, sourceId) && (faceDown || phase(s) !== 'action' ||
      !nurseryGriefBasicOptions(s, p, []).length || !nurseryGriefRecipientOptions(s, p).length)) return 'play_requirement';
  if (d.id===ATALANTA_INDEPENDENT && atalantaOpenBoar(s,p)) return 'play_forbidden';
  if (d.id===ATALANTA_BOAR && d.abilities.some(a=>isAtalantaBoarResidual(a,d.id)) &&
      (faceDown || node((s as GameState & {modeState?:{atalantaOpeningOrigin?:unknown}}).modeState?.atalantaOpeningOrigin).playerId !== p)) return 'play_requirement';
  if (isGilBabylonSource(s, sourceId) && (faceDown || phase(s) !== 'action' || ignoreTiming)) return 'play_requirement';
  if (d.playTiming.mode === 'ability_only') return 'activation_only';
  if (d.mode !== 'automatic') return d.mode;
  if (c.controllerPlayerId !== p || !sourceZones.includes(c.zone) || player(s, p).status !== 'active') return 'illegal_action';
  if (d.abilities.some(isAcceptedDefinitionSetRelocationAbility)) return 'activation_only';
  if (isPassiveRecycleSource(d) || d.abilities.some(isRulerSealUseSemantic) || (c.zone === 'skill' && isActivationOnlyDefinition(s, c.definitionId))) return 'activation_only';
  const hasLegacyAppendOnlyMarker = d.abilities.some(a => a.effects.some(effect => effect.type === 'append_only_rule' && effect.rule !== 'ignore_battle_loss_effects'));
  const requiredAdditionalPlay = hasRequiredAdditionalPlayMarker(d);
  if (d.id === SASAKI_TRIPLE_BLADE && (!allowRequiredAdditionalPlay || faceDown || !isNativeSasakiTripleBlade(s, p, sourceId))) return 'append_only';
  if (hasLegacyAppendOnlyMarker && (!allowRequiredAdditionalPlay || !requiredAdditionalPlay)) return 'append_only';
  const grantedCombatPlay = !faceDown && phase(s) === 'combat' && hasAddedCombatPlayPhase(s, p, sourceId);
  if (!ignoreTiming && ((phase(s) !== d.playTiming.phase && !grantedCombatPlay) || s.round.prioritySeat !== player(s, p).seat)) return 'illegal_timing';
  if (faceDown && (!isAttack(d) || (d.cardType === 'servant_skill' && !allowsFaceDownSkillPlay(s, p, c.definitionId)))) return 'illegal_face_down';
  if (noblePhantasmBound(s,p,sourceId)) return 'play_forbidden';
  const forbidRules = ongoingCardPlayForbidRules(s, p, sourceId);
  const faceDownAttributeException = faceDown && !ignoreTiming && !!regularTurn(s, p) && c.zone === 'hand' && allHandFaceUpForbiddenByEffect(s, p);
  if (forbidRules.some(rule => !hasPlayRuleException(d, rule) &&
    !(faceDownAttributeException && ['situation_restrictions', 'situation_play_forbid', 'play_card_attribute'].includes(rule)))) return 'play_forbidden';
  if (!faceDown && faceUpCardPlayLimitReached(s, p)) return 'face_up_card_play_limit_reached';
  const seals = cardPlayCommandSealCost(d);
  if (!faceDown && seals && availablePlaySeals(s, p) < seals.amount) return 'insufficient_command_seals';
  const limit = perGamePlayLimit(d);
  if (limit && (runtime(s).abilityUsage[`play:${sourceId}:${limit.key}`] ?? 0) >= limit.uses) return 'card_limit_reached';
  if (shutenDeliriumApplies(s,sourceId) && usedDuringShutenDelirium(s,sourceId)) return 'card_limit_reached';
  if (!ignoreAttackLimit && !grantedCombatPlay && attackPlayLimitReached(s, p, sourceId, ignoreStagedAttackLimit)) return 'attack_play_limit_reached';
  // The condition reader applies the controller exception once, only below
  // the threshold; previewing ordinary affordable skills needs no roster scan.
  if (s.cards.some(entry => entry.controllerPlayerId === p &&
      runtime(s).cardState[entry.instanceId]?.playedRound === s.round.roundNumber &&
      (definition(s, entry.instanceId)?.playRequirements ?? []).some(req => req.type === 'sole_play_this_round'))) {
    return 'sole_play_this_round_active';
  }
  const requirements = d.playRequirements.concat(nodes(d.cardFace.requirements)).filter(r => str(r.type));
  if (!requirements.every(r => advanceGroupException && r.type === 'controller_seat_in_first_half' || condition(s, context(s, sourceId, ''), r))) return 'play_requirement';

  if (!faceDown && (!ignoreManaCost || typeof d.cardFace.cost === 'object')) {
    let cost: number;
    try { cost = cardManaCost(s, sourceId); } catch { return 'invalid_cost'; }
    if (!ignoreManaCost && player(s, p).mana < cost) return 'insufficient_mana';
  }
  const unconfirmed = d.abilities.find(a => ['unsupported', 'text_unconfirmed'].includes(a.execution.mode));
  if (unconfirmed) return unconfirmed.execution.mode;
  if (!faceDown) {
    const blocked = d.abilities.find(a => a.execution.mode !== 'automatic'); if (blocked) return blocked.execution.mode;
  }
  return undefined;
}
function faceDownEffectPlayFailure(s: GameState, playerId: string, cardId: string): string | undefined {
  return playFailure(s, playerId, cardId, true, true, true, true);
}
/** Recheck the revealed physical instance and every ordinary play restriction using native play rules. */
function canPlayRevealedHandCard(s: GameState, ctx: EffectContext, entry: RevealedHandCard): boolean {
  if (!isRevealedHandCard(entry) || !matchesRevealedHandInstance(s, entry) ||
      isProtectedFromOpponentEffects(s, entry.ownerPlayerId, ctx.controllerId)) return false;
  const ability = definition(s, ctx.sourceCardId)?.abilities.find(candidate => candidate.id === ctx.abilityId);
  if (!ability || card(s, ctx.sourceCardId).controllerPlayerId !== ctx.controllerId ||
      (ability.activation.requiresSourceState === 'active' && !active(s, ctx.sourceCardId)) || !convergenceSourceAvailable(s, ctx.sourceCardId, ability)) return false;
  const preview = structuredClone(s);
  card(preview, entry.cardId).controllerPlayerId = ctx.controllerId;
  return playFailure(preview, ctx.controllerId, entry.cardId, false, true, true) === undefined;
}
function canPlayAdvanceGroup(s: GameState, ctx: EffectContext, companionId: string, effect: RuleNode): boolean {
  if (!isApprovedAdvanceGroupEffect(effect) || phase(s) !== 'advance' || companionId === ctx.sourceCardId) return false;
  const source = s.cards.find(candidate => candidate.instanceId === ctx.sourceCardId);
  const companion = s.cards.find(candidate => candidate.instanceId === companionId);
  if (!source || !companion || [source, companion].some(candidate => candidate.ownerPlayerId !== ctx.controllerId ||
      candidate.controllerPlayerId !== ctx.controllerId || !['hand', 'skill'].includes(candidate.zone))) return false;
  if (faceUpCardPlayLimitReached(s, ctx.controllerId, 2)) return false;
  if (!cardsCanPlayInAuthoredBatch(s, [source.instanceId, companion.instanceId])) return false;
  if ([source, companion].some(candidate => playFailure(s, ctx.controllerId, candidate.instanceId, false, true, true, true, false, false, true))) return false;
  try { return cardManaCost(s, source.instanceId) + cardManaCost(s, companion.instanceId) <= player(s, ctx.controllerId).mana; }
  catch { return false; }
}
function regularAttackOptions(s: GameState, playerId: string): PlayCardAction[][] {
  return s.cards.filter(c => c.controllerPlayerId === playerId && ['hand', 'skill'].includes(c.zone) &&
    entersAttackArea(s, c.instanceId) && !isExemptFromAttackPlayLimit(s, c.instanceId)).flatMap(c => {
    const options = [false, true].filter(faceDown =>
      // Keep only payment as a planning constraint; all timing, source and effect restrictions still apply.
      !playFailure(s, playerId, c.instanceId, faceDown, true, true, false, false, true)).map(faceDown =>
      ({ type: 'play_card' as const, cardInstanceId: c.instanceId, ...(faceDown ? { faceDown: true } : {}) }));
    return options.length ? [options] : [];
  });
}
function activeClosePrerequisite(s: GameState, playerId: string, requirement: RuleNode, reserved = new Set<string>()): string | undefined {
  return s.cards.find(candidate => candidate.controllerPlayerId === playerId && candidate.definitionId === requirement.cardId &&
    !reserved.has(candidate.instanceId) && active(s, candidate.instanceId) &&
    (candidate.zone === 'attack_area' || candidate.zone === 'field') &&
    !isCardCloseForbidden(s, candidate.instanceId))?.instanceId;
}

function requiredPlayClosures(s: GameState, playerId: string, choices: readonly PlayCardAction[]): string[] | undefined {
  const reserved = new Set(choices.map(choice => choice.cardInstanceId));
  const closures: string[] = [];
  for (const choice of choices) {
    const requirements = definition(s, choice.cardInstanceId)?.playRequirements ?? [];
    for (const requirement of requirements.filter(isCloseActiveControlledCardRequirement)) {
      const instanceId = activeClosePrerequisite(s, playerId, requirement, reserved);
      if (!instanceId) return undefined;
      reserved.add(instanceId);
      closures.push(instanceId);
    }
  }
  return closures;
}

/** Find a complete legal simultaneous batch without executing triggers or paying any costs. */
function regularAttackPlanContext(s: GameState, playerId: string) {
  const groups = regularAttackOptions(s, playerId);
  const hand = s.cards.filter(c => c.controllerPlayerId === playerId && c.zone === 'hand' && entersAttackArea(s, c.instanceId) && !isExemptFromAttackPlayLimit(s, c.instanceId));
  const mandatory = hand.length <= 2 ? hand.filter(c => groups.some(group => group[0]!.cardInstanceId === c.instanceId)).map(c => c.instanceId) : [];
  const mana = player(s, playerId).mana;
  const battlefield = isBattlefield(s, player(s, playerId).locationId);
  const requireFaceUp = battlefield && !allHandFaceUpForbiddenByEffect(s, playerId);
  const allowance = Math.max(0, attackPlayAllowance(s, playerId) - attacksDeclaredThisRound(s, playerId));
  const hasHandAttack = hand.length > 0;
  return { groups, mandatory, hasHandAttack, mana, requireFaceUp, allowance, optional: optionalRoundPlays(s, playerId) };
}
function regularAttackPlan(s: GameState, playerId: string, required: PlayCardAction[] = [], exact = false,
  planContext = regularAttackPlanContext(s, playerId)): PlayCardAction[] | undefined {
  const { groups, mandatory, hasHandAttack, mana, requireFaceUp, allowance, optional } = planContext;
  const ordinaryRequired = required.filter(choice => !isExemptFromAttackPlayLimit(s, choice.cardInstanceId));
  if (new Set(required.map(choice => choice.cardInstanceId)).size !== required.length) return undefined;
  if (ordinaryRequired.some(choice => !groups.some(group => group.some(option =>
    option.cardInstanceId === choice.cardInstanceId && !!option.faceDown === !!choice.faceDown)))) return undefined;
  const costOf = (choice: PlayCardAction) => quotePlay(s, choice);
  let extraCost: number;
  try {
    extraCost = required.filter(choice => isExemptFromAttackPlayLimit(s, choice.cardInstanceId))
      .reduce((sum, choice) => sum + costOf(choice), 0);
  } catch {
    return undefined;
  }
  const find = (target: number, fixed: PlayCardAction[], additionalCost = 0, budget = mana, skipMandatory = false): PlayCardAction[] | undefined => {
    const fixedIds = new Set(fixed.map(choice => choice.cardInstanceId));
    const remaining = groups.filter(group => !fixedIds.has(group[0]!.cardInstanceId));
    const visit = (index: number, picked: PlayCardAction[], cost: number): PlayCardAction[] | undefined => {
      if (cost > budget || picked.length > target || picked.length + remaining.length - index < target) return undefined;
      if (picked.length === target) {
        if (!skipMandatory && mandatory.some(id => !picked.some(choice => choice.cardInstanceId === id))) return undefined;
        const batch = [...picked, ...required.filter(choice => isExemptFromAttackPlayLimit(s, choice.cardInstanceId))];
        if (!cardsCanPlayInAuthoredBatch(s, batch.map(choice => choice.cardInstanceId)) || !sasakiAppendBatchAllowed(s, playerId, batch)) return undefined;
        if (additionalCost !== 0 || batch.length !== picked.length) {
          const adjustments = jointAttackAdjustments(s, batch);
          if (cost + [...adjustments.values()].reduce((sum, adjustment) => sum + adjustment.mana, 0) > budget) return undefined;
        }
        if (batchSealCost(s, batch) > availablePlaySeals(s, playerId)) return undefined;
        const faceUpCount = picked.filter(choice => !choice.faceDown).length + required.filter(choice => isExemptFromAttackPlayLimit(s, choice.cardInstanceId) && !choice.faceDown).length;
        if (requireFaceUp && picked.length > 0 && !faceUpCount || faceUpCount > 0 && faceUpCardPlayLimitReached(s, playerId, faceUpCount)) return undefined;
        return requiredPlayClosures(s, playerId, picked) ? picked : undefined;
      }
      const group = remaining[index];
      if (!group) return undefined;
      for (const choice of group) {
        const found = visit(index + 1, [...picked, choice], cost + costOf(choice));
        if (found) return found;
      }
      return mandatory.includes(group[0]!.cardInstanceId) ? undefined : visit(index + 1, picked, cost);
    };
    return visit(0, fixed, fixed.reduce((sum, choice) => sum + costOf(choice), additionalCost));
  };
  if (allowance >= 1 && required.length === 1 && ordinaryRequired.length === 1 &&
      (definition(s, required[0]!.cardInstanceId)?.playRequirements ?? []).some(req => req.type === 'sole_play_this_round')) {
    return find(1, ordinaryRequired, extraCost, mana, true);
  }
  const baselineAllowance = Math.max(0, allowance - optional);
  for (let target = Math.min(baselineAllowance, groups.length); target >= 0; target--) {
    // Determine the required batch without the optional cards, then allow explicitly selected extras.
    if (!find(target, [])) continue;
    const selectedCount = ordinaryRequired.length;
    const minRequiredTarget = hasHandAttack ? target : 0;
    if (selectedCount > target + optional || (exact && selectedCount < minRequiredTarget)) return undefined;
    const minSize = Math.max(selectedCount, minRequiredTarget);
    const maxSize = exact ? minSize : Math.max(minSize, target);
    let found: PlayCardAction[] | undefined;
    for (let size = minSize; size <= maxSize; size++) {
      found = find(size, ordinaryRequired, extraCost);
      if (found) break;
    }
    if (found && required.every(choice => !isRequiredAdditionalPlayCard(s, choice.cardInstanceId) ||
      !playFailure(s, playerId, choice.cardInstanceId, !!choice.faceDown, true, true, false, found.length > 0))) return found;
    return undefined;
  }
  // User cost exception: only an otherwise legal but unaffordable mandatory hand batch may be reduced.
  // Re-run the same maximum-batch search without mandatory inclusion; zero-cost face-down options remain legal.
  if (mandatory.length) {
    for (let target = Math.min(allowance, groups.length); target > 0; target--) {
      if (find(target, [], 0, Infinity)) {
        return regularAttackPlan(s, playerId, required, exact, { ...planContext, mandatory: [] });
      }
    }
  }
  return undefined;
}
function hasPendingDecisionReadShape(decision: PendingDecision | undefined): decision is PendingDecision {
  return !!decision && isPlainRecord(decision.target) && isPlainRecord(decision.context);
}

const CURSE_GUARD_TARGET = 'curse_guard_skill_use';
const CURSE_GUARD_HIDDEN_USE = 'opaque-face-down-skill-use';
const curseGuardLabels = { ask:'询问是否支付 2 点魔力', pass:'不发动', pay:'支付 2 点魔力', refuse:'不支付' } as const;

function curseGuardAbility(s: GameState, sourceId: string): AuthoringAbility | undefined {
  const c = s.cards.find(c => c.instanceId === sourceId && c.definitionId === BRADAMANTE_RING_CARD &&
    ['hand','skill','attack_area'].includes(c.zone));
  if (!c || (c.zone === 'attack_area' && !active(s, c.instanceId) && !runtime(s).cardState[c.instanceId]?.faceDown)) return;
  return definition(s,sourceId)?.abilities.find(a => isCurseGuard(c.definitionId,a));
}

function isGuardableSkillEffect(a:AuthoringAbility,e:RuleNode):boolean {
  if (e.type===TIMED_GLOBAL_RESOURCE_SUPPRESSION) return isAcceptedTimedGlobalResourceSuppression(a);
  if (['adjust_mana','adjust_victory_points','adjust_command_seals'].includes(str(e.type))) {
    return typeof e.targetRef==='string' && Number.isSafeInteger(e.amount) &&
      a.targets.some(t=>t.id===e.targetRef && t.type==='player');
  }
  const declared=(ref:unknown,type:string)=>typeof ref==='string' && a.targets.some(t=>t.id===ref && t.type===type);
  if (e.type==='move_player') return declared(e.targetRef,'player') && typeof e.to==='string' && !!e.to &&
    Object.keys(e).every(k=>['type','targetRef','to','bind'].includes(k));
  if (e.type==='close_cards') return declared(e.target,'card_instance') &&
    Object.keys(e).every(k=>['type','target','bind'].includes(k));
  if (e.type==='draw_cards') return declared(e.targetRef,'player') && Number.isSafeInteger(e.count) && Number(e.count)>=0 &&
    Object.keys(e).every(k=>['type','targetRef','count'].includes(k));
  if (e.type==='steal_vp') return declared(e.target,'player') && Number.isSafeInteger(e.amount) && Number(e.amount)>0 &&
    Object.keys(e).every(k=>['type','target','amount','bind'].includes(k));
  if (e.type==='move_card') {
    const to=node(e.to);
    return declared(e.target,'card_instance') && Object.keys(to).length===1 &&
      ['hand','discard','removed_from_game','deck'].includes(str(to.zone)) &&
      (e.face===undefined || e.face==='face_up' || e.face==='face_down') &&
      (e.activate===undefined || e.activate===true) && (e.deactivate===undefined || e.deactivate===true) &&
      Object.keys(e).every(k=>['type','target','to','bind','face','activate','deactivate'].includes(k));
  }
  if (e.type==='opponents_random_discard') return Number.isSafeInteger(e.count) && Number(e.count)>0 &&
    Object.keys(e).every(k=>['type','count','bind'].includes(k));
  if (e.type==='apply_defeat_status') return declared(e.targetRef,'player') &&
    (e.includeController===undefined || typeof e.includeController==='boolean') &&
    Object.keys(e).every(k=>['type','targetRef','includeController'].includes(k));
  const modifier=node(e.modifier);
  // Only this existing modifier consumer understands lasting per-recipient protection.
  return e.type==='create_modifier' && Object.keys(e).every(k=>['type','modifier','bind'].includes(k)) &&
    modifier.type==='power_bonus' && modifier.aggregate==='total' &&
    ['add','set'].includes(str(modifier.operation)) && Number.isSafeInteger(modifier.amount) &&
    ['this_round','next_round'].includes(str(modifier.duration)) &&
    Object.keys(modifier).every(k=>['id','type','aggregate','operation','amount','duration','scope'].includes(k)) &&
    Object.keys(node(modifier.scope)).length===1 &&
    ['all_players','opponents_same_battlefield','opponents_same_location'].includes(str(node(modifier.scope).subject));
}

/** Bounded gateway: only effects whose actual recipient-specific consumers are wired. */
function isGuardableDirectSkill(s: GameState, ctx: EffectContext, a: AuthoringAbility | undefined): a is AuthoringAbility {
  const source = s.cards.find(c => c.instanceId === ctx.sourceCardId && c.controllerPlayerId === ctx.controllerId);
  const d = source && definition(s, source.instanceId);
  return !!source && !!d && ['servant_skill','master_skill'].includes(d.cardType) &&
    !!a && a.kind === 'phase_action' && a.execution.mode === 'automatic' &&
    a.cost.length <= 1 && a.cost.every(c=>c.type==='pay_mana' && Object.keys(c).length===2 &&
      Number.isSafeInteger(c.amount) && Number(c.amount)>=0) &&
    !a.creates.length && !a.ruleModifiers.length && !Object.keys(a.lifecycle).length &&
    !Object.keys(a.visibility).length && !Object.keys(ctx.variables).length &&
    a.effects.length > 0 && a.effects.every(e=>isGuardableSkillEffect(a,e));
}

function makeCurseGuardDecision(s: GameState, ctx: EffectContext, x: PendingSkillUseProtection): PendingDecision | undefined {
  const payer = s.players.find(p => p.id === ctx.controllerId && p.status === 'active');
  if (!payer) return;
  const d = readSkillUseProtectionDecision(x, s.round.roundNumber, payer.mana);
  if (!d) return;
  return {id:d.id, controllerId:d.actorId, target:{id:CURSE_GUARD_TARGET,type:'choice',count:{min:1,max:1},
    options:d.options.map(id=>({id,label:curseGuardLabels[id]}))}, candidates:[...d.options],
    min:1,max:1,context:ctx,remainingEffects:[],skillUseGuard:x};
}

function validCurseGuardDecision(s: GameState, d: PendingDecision): boolean {
  const x = d.skillUseGuard;
  if (!x || d.target.id !== CURSE_GUARD_TARGET || !x.use || !Array.isArray(x.offers) ||
      x.offers.length > s.players.length - 1 || !Array.isArray(x.recipientIds) || !Number.isSafeInteger(x.index) || x.index < 0 || x.index >= x.offers.length ||
      !['offer','payment'].includes(x.stage) || x.use.round !== s.round.roundNumber ||
      x.use.sourceCardId !== d.context.sourceCardId || x.use.abilityId !== d.context.abilityId ||
      x.use.controllerId !== d.context.controllerId || typeof x.use.id !== 'string' || !x.use.id.startsWith('skill-use-') ||
      d.context.skillUse !== undefined || d.context.skillUseProtection !== undefined ||
      d.context.event !== undefined || Object.keys(d.context.selections).length > 0 ||
      x.offers.some(o=>!o || typeof o.protectorId !== 'string' || typeof o.sourceCardId !== 'string') ||
      new Set(x.recipientIds).size !== x.recipientIds.length) return false;
  const ability = definition(s,d.context.sourceCardId)?.abilities.find(a=>a.id===d.context.abilityId);
  if (!validCurseGuardSkillOrigin(s,d.context,ability) || new Set(x.offers.map(o=>o?.protectorId)).size !== x.offers.length) return false;
  const guard = x.offers[x.index];
  const source = guard && s.cards.find(c=>c.instanceId===guard.sourceCardId && c.controllerPlayerId===guard.protectorId);
  const sourceAbility = source && curseGuardAbility(s,source.instanceId);
  if (!guard || !source || !sourceAbility || guard.protectorId===x.use.controllerId ||
      !s.players.some(p=>p.id===guard.protectorId && p.status==='active') ||
      abilityLimitReached(s,source.instanceId,sourceAbility) !== (x.stage==='payment') ||
      !x.recipientIds.every(id=>x.offers.slice(0,x.index).some(o=>o?.protectorId===id))) return false;
  return exactRestoreValue(d,makeCurseGuardDecision(s,d.context,x));
}

function hasCommittedGuardedSkill(s: GameState, ctx: EffectContext): boolean {
  return runtime(s).usedAbilities[phaseAbilityUseKey(s,ctx.sourceCardId,ctx.abilityId)] === s.round.roundNumber;
}

function validCurseGuardSkillOrigin(s:GameState,ctx:EffectContext,ability:AuthoringAbility|undefined):boolean {
  if (!ctx.curseGuardPlay) return isGuardableDirectSkill(s,ctx,ability) && hasCommittedGuardedSkill(s,ctx);
  const play=ctx.curseGuardPlay;
  if (!Array.isArray(play.events) || !validCurseGuardPlayPair(s,play.events) || !Array.isArray(play.abilityIds) ||
      play.events[0].sourceCardId!==ctx.sourceCardId || play.events[0].playerId!==ctx.controllerId) return false;
  const dark=isCurseGuardDarkPair(play.events);
  if (dark) return play.dark===true && ctx.abilityId===CURSE_GUARD_HIDDEN_USE && play.abilityIds.length===0;
  if (play.dark!==undefined) return false;
  const ids=directGuardablePlayAbilityIds(s,ctx.sourceCardId);
  return ids.length>0 && ctx.abilityId===ids[0] && exactPlayerArray(ids,play.abilityIds);
}

function startCurseGuardForCommittedUse(s: GameState, ctx: EffectContext): boolean {
  if (!runtime(s).pack.cards[BRADAMANTE_RING_CARD]) return false;
  const actors = [...s.players].filter(p=>p.status==='active' && p.id!==ctx.controllerId).sort((a,b)=>a.seat-b.seat);
  const offers = actors.flatMap(p=>{
    const source = s.cards.find(c=>{
      const guard = c.controllerPlayerId===p.id && curseGuardAbility(s,c.instanceId);
      return guard && !abilityLimitReached(s,c.instanceId,guard);
    });
    return source ? [{protectorId:p.id,sourceCardId:source.instanceId}] : [];
  });
  if (!offers.length) return false;
  const r = runtime(s);
  const use = {id:nextId(s,'skill-use'),round:s.round.roundNumber,controllerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,abilityId:ctx.abilityId};
  r.pendingCurseGuardResume={ context:structuredClone(ctx), transaction:createSkillUseProtection(use,offers,new Set()) };
  resumeCurseGuardAfterNestedWork(s);
  return true;
}

function settleCurseGuardChoice(s:GameState,d:PendingDecision,actor:string,selected:string[]):void {
  const x=d.skillUseGuard;
  if (!x || !validCurseGuardDecision(s,d) || !Array.isArray(selected) || selected.length!==1 || !d.candidates.includes(selected[0]!))
    reject('illegal_decision','Curse Guard choice is no longer available');
  const p=player(s,x.use.controllerId);
  const step=advanceSkillUseProtection(x,s.round.roundNumber,p.mana,{type:selected[0] as SkillUseProtectionCommand['type'],actorId:actor,decisionId:d.id});
  if (!step) reject('illegal_decision','Invalid Curse Guard choice');
  const r=runtime(s);
  delete r.pendingDecision;
  if (step.consumeRoundUseFor) {
    const source=x.offers[x.index]!.sourceCardId;
    const a=curseGuardAbility(s,source);
    if (!a) reject('invalid_source','Curse Guard source is unavailable');
    const key=abilityUsageKey(s,source,a,'per_round');
    r.abilityUsage[key]=(r.abilityUsage[key]??0)+1;
    if (d.context.curseGuardPlay?.dark) {
      recordCardExposure(s,source,'private_viewers',[step.consumeRoundUseFor,x.use.controllerId],true);
    } else recordCardExposure(s,source,'public',[],true);
  }
  // Commit the transaction continuation before spending: native mana listeners may
  // require their own response window before the interrupted skill can continue.
  r.pendingCurseGuardResume={context:d.context,transaction:step.pending};
  if (step.manaPayment) spendMana(s,step.manaPayment.playerId,step.manaPayment.amount);
  resumeCurseGuardAfterNestedWork(s);
}

export function isCanonicalCurseGuardResume(s: GameState): boolean {
  const saved = s.abilityRuntime?.pendingCurseGuardResume;
  if (saved === undefined) return true;
  if (!saved || typeof saved !== 'object' || !saved.context || !saved.transaction) return false;
  const {context:ctx,transaction:x}=saved;
  if (!x.use || !Array.isArray(x.offers) || !Array.isArray(x.recipientIds) ||
      !Number.isSafeInteger(x.index) || x.index<0 || x.index>x.offers.length ||
      x.offers.length===0 || x.offers.length>=s.players.length ||
      typeof x.use.id!=='string' || !/^skill-use-\d+$/.test(x.use.id) ||
      x.use.round!==s.round.roundNumber || x.use.controllerId!==ctx.controllerId ||
      x.use.sourceCardId!==ctx.sourceCardId || x.use.abilityId!==ctx.abilityId ||
      !ctx.variables || !ctx.selections || Object.keys(ctx.selections).length ||
      ctx.event!==undefined || ctx.skillUse!==undefined || ctx.skillUseProtection!==undefined ||
      (x.stage==='settled')!==(x.index===x.offers.length) ||
      new Set(x.recipientIds).size!==x.recipientIds.length ||
      x.offers.some(o=>!o || typeof o.protectorId!=='string' || typeof o.sourceCardId!=='string') ||
      new Set(x.offers.map(o=>o.protectorId)).size!==x.offers.length ||
      x.offers.some(o=>o.protectorId===ctx.controllerId || !s.players.some(p=>p.id===o.protectorId) ||
        !s.cards.some(c=>c.instanceId===o.sourceCardId && c.definitionId===BRADAMANTE_RING_CARD)) ||
      !x.recipientIds.every(id=>x.offers.slice(0,x.index).some(o=>o.protectorId===id))) return false;
  const ability=definition(s,ctx.sourceCardId)?.abilities.find(a=>a.id===ctx.abilityId);
  if (!validCurseGuardSkillOrigin(s,ctx,ability)) return false;
  if (x.stage==='settled') return true;
  return (x.stage==='offer' || x.stage==='payment') && !!makeCurseGuardDecision(s,ctx,x);
}

function resumeCurseGuardAfterNestedWork(s: GameState): void {
  const r=runtime(s);
  const saved=r.pendingCurseGuardResume;
  if (!saved || r.pendingDecision || r.responseWindows.length || r.hostRequests.length) return;
  if (!isCanonicalCurseGuardResume(s)) reject('resolution_failed','Invalid interrupted skill continuation');
  const {context:ctx,transaction:x}=saved;
  delete r.pendingCurseGuardResume;
  if (x.stage!=='settled') {
    const next=makeCurseGuardDecision(s,ctx,x);
    if (!next || !validCurseGuardDecision(s,next)) reject('resolution_failed','Curse Guard source changed during resolution');
    r.pendingDecision=next;
    return;
  }
  if (ctx.curseGuardPlay) {
    // An actual face-down use may be answered, but it must not manufacture the
    // ordinary face-up activation events or expose the source card.
    if (ctx.curseGuardPlay.dark) {
      for (const e of ctx.curseGuardPlay.events) runtime(s).processedEvents.push(e.id);
      return;
    }
    const guard={useId:x.use.id,round:x.use.round,abilityIds:ctx.curseGuardPlay.abilityIds,recipientIds:x.recipientIds};
    for (const e of ctx.curseGuardPlay.events) processEvent(s,{...e,curseGuardPlayProtection:guard});
    return;
  }
  const a=abilityDefinition(s,ctx.sourceCardId,ctx.abilityId);
  finishCommittedAbility(s,{...ctx,skillUse:x.use,skillUseProtection:{use:x.use,recipientIds:x.recipientIds}},a);
}

function directGuardablePlayAbilityIds(s: GameState, sourceId:string): string[] {
  const def=definition(s,sourceId);
  if (!def || !['servant_skill','master_skill'].includes(def.cardType)) return [];
  const play=def.abilities.filter(a=>['on_use_declared','on_card_played'].includes(str(a.activation.trigger)));
  // Do not advertise the passive for unverified or continuously installed effects.
  if (!play.length || !play.every(a=>a.kind==='forced_trigger' && a.execution.mode==='automatic' &&
    !a.cost.length && !a.creates.length && !a.ruleModifiers.length && !Object.keys(a.lifecycle).length &&
    !Object.keys(a.visibility).length && a.effects.length>0 && a.effects.every(e=>isGuardableSkillEffect(a,e)))) return [];
  return play.map(a=>a.id);
}

function isCurseGuardDarkPair(pair:[AbilityEvent,AbilityEvent]):boolean {
  return pair[0].playedCards?.some(c=>c.instanceId===pair[0].sourceCardId && c.faceDown)===true;
}

function guardSkillCardType(type:string|undefined):boolean {
  return type==='servant_skill' || type==='master_skill';
}

function validCurseGuardPlayPair(s:GameState,pair:readonly AbilityEvent[]):pair is [AbilityEvent,AbilityEvent] {
  if (pair.length!==2) return false;
  const [declare,play]=pair;
  if (!declare || !play || !/^declare-\d+$/.test(declare.id) || !/^play-\d+$/.test(play.id) ||
      declare.type!=='on_use_declared' || play.type!=='on_card_played' ||
      declare.playerId!==play.playerId || declare.sourceCardId!==play.sourceCardId ||
      !declare.sourceCardId || !declare.playerId || !Array.isArray(declare.playedCards) ||
      !exactRestoreValue(declare.playedCards,play.playedCards) ||
      declare.curseGuardPlayProtection || play.curseGuardPlayProtection ||
      runtime(s).processedEvents.includes(declare.id) || runtime(s).processedEvents.includes(play.id)) return false;
  const physical=s.cards.find(c=>c.instanceId===declare.sourceCardId);
  const witness=declare.playedCards.find(c=>c?.instanceId===declare.sourceCardId);
  const state=physical && runtime(s).cardState[physical.instanceId];
  return !!physical && !!witness && typeof witness.faceDown==='boolean' && witness.controllerId===declare.playerId &&
    witness.cardType===definition(s,physical.instanceId)?.cardType &&
    (!witness.faceDown || (guardSkillCardType(witness.cardType) && physical.controllerPlayerId===declare.playerId &&
      physical.zone==='attack_area' && !!state?.faceDown && !state.active)) &&
    state?.playedRound===s.round.roundNumber;
}

export function isCanonicalCurseGuardPlayQueue(s:GameState): boolean {
  const rows=s.abilityRuntime?.pendingCurseGuardPlayQueue;
  return rows===undefined || Array.isArray(rows) && rows.length>0 && rows.length<=2 &&
    rows.every(pair=>Array.isArray(pair) && validCurseGuardPlayPair(s,pair)) &&
    new Set(rows.flat().map(e=>e.id)).size===rows.length*2;
}

function drainCurseGuardPlayQueue(s: GameState):void {
  const r=runtime(s);
  while (r.pendingCurseGuardPlayQueue?.length && !r.pendingDecision && !r.responseWindows.length &&
      !r.hostRequests.length && !r.pendingCurseGuardResume) {
    if (!isCanonicalCurseGuardPlayQueue(s)) reject('resolution_failed','Invalid skill play continuation');
    const pair=r.pendingCurseGuardPlayQueue.shift()!;
    if (!r.pendingCurseGuardPlayQueue.length) delete r.pendingCurseGuardPlayQueue;
    const d=pair[0];
    const dark=isCurseGuardDarkPair(pair);
    const abilityIds=dark?[]:directGuardablePlayAbilityIds(s,d.sourceCardId!);
    const id=dark?CURSE_GUARD_HIDDEN_USE:abilityIds[0];
    const physical=s.cards.find(c=>c.instanceId===d.sourceCardId && c.controllerPlayerId===d.playerId);
    if (id && physical && (dark || active(s,physical.instanceId))) {
      const ctx=context(s,physical.instanceId,id);
      ctx.curseGuardPlay={events:pair,abilityIds,...(dark?{dark:true as const}:{})};
      if (startCurseGuardForCommittedUse(s,ctx)) return;
    }
    if (!dark) for (const e of pair) processEvent(s,e);
  }
}

export function getLegalActions(s: GameState, playerId: string): LegalAction[] {
  const r = runtime(s); const p = s.players.find(p => p.id === playerId); if (!p || p.status !== 'active') return [];
  const pending = r.pendingDecision;
  if (pending) {
    if (pending.controllerId !== playerId || !hasPendingDecisionReadShape(pending)) return [];
    const projectedCandidates = pending.context.abilityId===SKADI_HURRICANE ? skadiHurricaneDecisionOptions(s,pending) : pending.context.abilityId===CARMILLA_TORTURE ? carmillaDarkSlots(s,pending.context) : pending.target.id === MOLAY_CLOSE_TARGET ? molayCloseOptions(s,pending.context) : pending.target.id === RYOUMA_EXTRA_PLAY ? ryoumaExtraPlayOptions(s,pending.context) : pending.target.id === RYOUMA_DRAGON_DISCARD ? ryoumaDiscardOptions(s, playerId) : isNurseryGriefDecision(pending) ? nurseryGriefPendingOptions(s, pending) : (pending.interaction || pending.skillUseGuard) ? pending.candidates : candidates(s, pending.context, pending.target);
    return pending.controllerId === playerId
      ? [{ type: 'choose_target', decisionId: pending.id, candidates: [...projectedCandidates], min: pending.min, max: pending.max }]
      : [];
  }
  const window = r.responseWindows[0];
  if (window && isCarmillaBloodbathWindow(window)) {
    if (window.controllerId!==playerId) return [];
    const choice=window.choices[0];
    return [...(choice && validCarmillaBloodbathWindow(s,window) ? [{ type:'resolve_response' as const,
      windowId:window.id, cardInstanceId:choice.cardInstanceId, abilityId:choice.abilityId }] : []),
      {type:'decline_this_window',windowId:window.id}];
  }
  if (window) return window.controllerId === playerId ? [
    ...window.choices.filter(c => c.abilityId === ALBION_STARFALL_ABILITY ? window.id === starfallWindow(window.event.id) && starfallDestinations(s, context(s, c.cardInstanceId, c.abilityId, window.event)).length > 0 : (c.abilityId !== CHALDEAS_SWAP || maySwapMatchReveal(s, c.cardInstanceId, window.event)) &&
      canActivate(s, c.cardInstanceId, abilityDefinition(s, c.cardInstanceId, c.abilityId), window.event))
      .map(c => ({ type: 'resolve_response' as const, windowId: window.id, cardInstanceId: c.cardInstanceId, abilityId: c.abilityId })),
    { type: 'decline_this_window', windowId: window.id },
  ] : [];
  if (r.hostRequests.length) return [];
  const phaseWindow = battleDrawnPhaseWindow(s);
  if (phaseWindow) {
    if (phaseWindow.playerId !== playerId) return [];
    const physical = s.cards.find(c => c.instanceId === phaseWindow.cardInstanceId);
    const actions: LegalAction[] = [];
    if (physical?.controllerPlayerId === playerId && active(s, physical.instanceId)) {
      for (const ability of availableCardAbilities(s, physical.instanceId)) {
        if (!isDrawnCardPhaseAbility(ability) || !canActivate(s, physical.instanceId, ability)) continue;
        const costs = ability.cost.filter(x => x.type === 'pay_mana' && node(x.amount).var)
          .map(x => ({ name: str(node(x.amount).var), min: 0, max: p.mana }));
        actions.push({ type: 'activate_ability', cardInstanceId: physical.instanceId, abilityId: ability.id,
          ...(costs.length ? { variableCosts: costs } : {}) });
      }
    }
    return [...actions, { type: 'decline_this_window', windowId: phaseWindow.id }];
  }
  const result: LegalAction[] = [];
  const staged = peekStagedAttacks(s)[playerId] ?? [];
  const turn = regularTurn(s, playerId);
  // This memo is scoped to this read only. Every command and confirmation rebuilds from authoritative state.
  const planContext = turn && turn.movement !== 'pending' && turn.regularPlay === 'pending'
    ? regularAttackPlanContext(s, playerId) : undefined;
  if (turn && s.round.prioritySeat === p.seat && turn.movement === 'pending' && !staged.length) {
    result.push({ type: 'skip_normal_move' });
    for (const location of getEnabledLocations(s.map, s.locationConfig)) {
      const moved = normalMovementResult(s, playerId, location.id);
      if (moved?.moved) result.push({ type: 'normal_move', locationId: location.id, manaCost: moved.manaSpent });
    }
  }

  if (staged.length && s.round.prioritySeat === p.seat) {
    const stagedIds = staged.map(entry => entry.cardInstanceId);
    if (cardsCanPlayInAuthoredBatch(s, stagedIds) && sasakiAppendBatchAllowed(s, playerId, staged) && (!turn || regularAttackPlan(s, playerId, staged, true, planContext))) {
      result.push({ type: 'confirm_staged_attack' });
    }
    result.push({ type: 'cancel_staged_attack' });
    const hasOrdinaryStagedAttack = staged.some((entry) =>
      entersAttackArea(s, entry.cardInstanceId) && !isExemptFromAttackPlayLimit(s, entry.cardInstanceId));
    for (const c of s.cards.filter(c => c.controllerPlayerId === playerId && !staged.some(entry => entry.cardInstanceId === c.instanceId))) {
      if (!cardsCanPlayInAuthoredBatch(s, [...stagedIds, c.instanceId])) continue;
      const allowRequiredAdditional = hasOrdinaryStagedAttack && isRequiredAdditionalPlayCard(s, c.instanceId);
      if (!sasakiAppendBatchAllowed(s, playerId, [...staged, { type: 'play_card', cardInstanceId: c.instanceId }])) continue;
      if (!playFailure(s, playerId, c.instanceId, false, false, false, false, allowRequiredAdditional) && entersAttackArea(s, c.instanceId) &&
          (!turn || regularAttackPlan(s, playerId, [...staged, { type: 'play_card', cardInstanceId: c.instanceId }], false, planContext))) {
        result.push({ type: 'stage_attack_card', cardInstanceId: c.instanceId });
      }
      if (!playFailure(s, playerId, c.instanceId, true, false, false, false, allowRequiredAdditional) && entersAttackArea(s, c.instanceId) &&
          (!turn || regularAttackPlan(s, playerId, [...staged, { type: 'play_card', cardInstanceId: c.instanceId, faceDown: true }], false, planContext))) {
        result.push({ type: 'stage_attack_card', cardInstanceId: c.instanceId, faceDown: true });
      }
    }
    return result;
  }
  if (turn && turn.movement !== 'pending' && turn.regularPlay === 'pending' && s.round.prioritySeat === p.seat && regularAttackPlan(s, playerId, [], true, planContext)) {
    result.push({ type: 'complete_empty_regular_play' });
  }
  for (const c of s.cards.filter(c => c.controllerPlayerId === playerId)) {
    const alreadyStaged = staged.some((entry) => entry.cardInstanceId === c.instanceId);
    const attack = entersAttackArea(s, c.instanceId);
    const canRegularPlay = !turn || !attack || turn.movement !== 'pending' && turn.regularPlay === 'pending';
    if (canRegularPlay && !alreadyStaged && !playFailure(s, playerId, c.instanceId)) {
      const grantedCombatPlay = phase(s) === 'combat' && hasAddedCombatPlayPhase(s, playerId, c.instanceId);
      if (!isGilBabylonSource(s,c.instanceId) && (!turn || !attack || regularAttackPlan(s, playerId, [{ type: 'play_card', cardInstanceId: c.instanceId }], true, planContext))) result.push({ type: 'play_card', cardInstanceId: c.instanceId });
      if (!grantedCombatPlay && s.round.prioritySeat === p.seat && entersAttackArea(s, c.instanceId) && !staged.some((entry) => entry.cardInstanceId === c.instanceId && !entry.faceDown)) {
        if (!turn || regularAttackPlan(s, playerId, [{ type: 'play_card', cardInstanceId: c.instanceId }], false, planContext)) result.push({ type: 'stage_attack_card', cardInstanceId: c.instanceId });
      }
    }
    if (canRegularPlay && !alreadyStaged && !playFailure(s, playerId, c.instanceId, true)) {
      if (!turn || regularAttackPlan(s, playerId, [{ type: 'play_card', cardInstanceId: c.instanceId, faceDown: true }], true, planContext)) result.push({ type: 'play_card', cardInstanceId: c.instanceId, faceDown: true });
      if (s.round.prioritySeat === p.seat && entersAttackArea(s, c.instanceId) && !staged.some((entry) => entry.cardInstanceId === c.instanceId && entry.faceDown === true)) {
        if (!turn || regularAttackPlan(s, playerId, [{ type: 'play_card', cardInstanceId: c.instanceId, faceDown: true }], false, planContext)) result.push({ type: 'stage_attack_card', cardInstanceId: c.instanceId, faceDown: true });
      }
    }
    for (const a of availableCardAbilities(s, c.instanceId, true)) {
      const interaction = classifyAbilityInteraction(a);
      if (interaction.kind !== 'phase_activation' || effectiveActivationPhase(s, c.instanceId, a) !== phase(s) ||
          (s.round.prioritySeat !== p.seat && !approvedAdvanceGroup(a)) || !canActivate(s, c.instanceId, a)) continue;
      const costs = a.cost.filter(x => x.type === 'pay_mana' && node(x.amount).var).map(x => {
        const amount=node(x.amount);
        const printedMordredMax = c.definitionId==='servant.mordred.skill.sc-mordred-2' &&
          a.id==='servant.mordred.skill.sc-mordred-2.mana-burst' && amount.var==='X' &&
          nodes(amount.constraints).some(c=>c.type==='integer' && c.min===0 && c.max===10);
        return {name:str(amount.var),min:0,max:printedMordredMax ? Math.min(p.mana,10) : p.mana};
      });
      result.push({ type: 'activate_ability', cardInstanceId: c.instanceId, abilityId: a.id, ...(costs.length ? { variableCosts: costs } : {}) });
    }
  }
  return result;
}

function manaGrantOpponents(s: GameState, controllerId: string): string[] {
  const location = player(s,controllerId).locationId;
  if (!location) return [];
  return s.players.filter(target => target.id !== controllerId && target.status === 'active' &&
    target.locationId === location && !isProtectedFromOpponentEffects(s,target.id,controllerId)).map(target => target.id);
}

export function resolveMandatoryCombatManaGrants(s: GameState, playerId: string): boolean {
  if (s.round.activePhase !== 'battle' || s.round.prioritySeat !== player(s,playerId).seat) return true;
  if (!s.cards.some(source => source.controllerPlayerId === playerId &&
    definition(s, source.instanceId)?.abilities.some(ability =>
      ability.kind === 'phase_action' && isAcceptedGrantSameLocationOpponentsManaAbility(ability)))) return true;
  const copy=structuredClone(s);
  copyOpponentCloseToOneServerAuthority(s,copy);
  copyBattlefieldAttackOfferServerAuthority(s,copy);
  copyBattleCloseDrawPlayServerAuthority(s,copy);
  let resolved=false;
  try {
    for (const legal of getLegalActions(copy,playerId)) {
      if (legal.type !== 'activate_ability') continue;
      const a=abilityDefinition(copy,legal.cardInstanceId,legal.abilityId);
      if (a.kind !== 'phase_action' || !isAcceptedGrantSameLocationOpponentsManaAbility(a) ||
          !canActivate(copy,legal.cardInstanceId,a)) continue;
      executeAbility(copy,context(copy,legal.cardInstanceId,a.id));
      resolved=true;
    }
    if (resolved) {
      runtime(copy).revision++;
      Object.assign(s,copy);
      copyOpponentCloseToOneServerAuthority(copy,s);
      copyBattlefieldAttackOfferServerAuthority(copy,s);
      copyBattleCloseDrawPlayServerAuthority(copy,s);
    }
    return true;
  } catch (error) {
    if (error instanceof RuleRejection) return false;
    throw error;
  }
}

export function triggerEventScopeMatches(a: AuthoringAbility, event: AbilityEvent): boolean {
  const eventLocationId = str(a.activation.eventLocationId);
  if (eventLocationId && event.locationId !== eventLocationId) return false;
  return true;
}
function battleEventControllerEligibleAfterScoring(s: GameState, event: AbilityEvent, controllerId: string): boolean {
  if (player(s, controllerId).status === 'active') return true;
  const perBattleScoped = !!event.battlePhaseResolutionId && !!event.battleId && !!event.resultId &&
    ['after_battle_result_determined', 'after_controller_wins_battle', 'after_controller_loses_battle', CONTROLLER_DEFEATED_TRIGGER, 'after_controller_first_loses_battle', 'after_controller_gains_victory'].includes(event.type);
  const phaseTerminalScoped = !!event.battlePhaseResolutionId && event.type === 'after_battle_ended';
  return (perBattleScoped || phaseTerminalScoped) && event.battleParticipantIds?.includes(controllerId) === true;
}

function thrudRetriggerKey(s: GameState, source: CardInstance): string {
  return `${source.instanceId}:${THRUD_TERMINAL}:${source.controllerPlayerId}:round:${s.round.roundNumber}`;
}

function isPlayedThrudTerminal(s: GameState, source: CardInstance, a: AuthoringAbility, event?: AbilityEvent): boolean {
  const r = runtime(s);
  const phaseId = `battle-phase:${s.round.roundNumber}`;
  const authored = r.pack.cards[THRUD];
  return source.definitionId === THRUD && isThrudTerminalAbility(a) &&
    !!authored && 'ownerId' in authored && authored.ownerId === 'servant.valkyrie' &&
    event?.type === 'after_battle_ended' && event.battlePhaseResolutionId === phaseId &&
    event.id === `${phaseId}:after_battle_ended` && r.pendingBattleTerminalEvent?.id === event.id &&
    ((r.attackPlayFacts ?? []).some(fact => fact.instanceId === source.instanceId && fact.definitionId === THRUD &&
      fact.round === s.round.roundNumber && fact.playerId === source.controllerPlayerId && !fact.faceDown) ||
      r.abilityUsage[thrudRetriggerKey(s, source)] === 1);
}

export function collectTriggeredAbilities(s: GameState, event: AbilityEvent): TriggeredAbility[] {
  const found: TriggeredAbility[] = [];
  for (const c of s.cards) {
    if (!battleEventControllerEligibleAfterScoring(s, event, c.controllerPlayerId)) continue;
    const sourceDefinition = definition(s, c.instanceId, c);
    for (const a of sourceDefinition?.abilities ?? []) {
      if (a.activation.trigger === 'after_player_deployed_to_battlefield' && supportsBattlefieldPlacement(sourceDefinition)) {
        const anchor = runtime(s).cardState[c.instanceId]?.boardLocationId;
        if (anchor && isBattlefield(s,anchor) && event.type === 'after_player_deployed_to_battlefield' && active(s,c.instanceId) &&
            anchor === event.locationId) found.push({cardInstanceId:c.instanceId,abilityId:a.id,controllerId:c.controllerPlayerId});
        continue;
      }
      if (a.id === THRUD_TERMINAL && !isPlayedThrudTerminal(s, c, a, event)) continue;
      const ordinaryMatch = a.activation.trigger === event.type || (!a.activation.trigger && a.kind === 'phase_action' && a.activation.opens === event.type);
      if (!ordinaryMatch && event.type !== 'after_battle_ended') continue;
      const matches = isCrowdedTerminalCloseAbility({...a}, true)
        ? event.type === 'after_battle_ended'
        : ordinaryMatch;
      if (!matches) continue;
      if (event.type === 'while_active') {
        const transformed = runtime(s).transformedReturnSilenceSourceCardIds?.includes(c.instanceId) === true;
        const isSoulDragState = a.effects.some((effect) => effect.type === 'soul_drag_power_bonus');
        const isReturnSilenceState = a.effects.some((effect) => effect.type === 'return_silence_battle_start');
        if ((transformed && isSoulDragState) || (!transformed && isReturnSilenceState)) continue;
      }
      if (event.type === 'after_battle_power_calculated' &&
        (!Array.isArray(event.battleParticipantIds) || !event.battleParticipantIds.includes(c.controllerPlayerId))) continue;
      if (event.type === 'after_battle_result_determined' &&
        (isOptionalBattleResultVpTriggerSemantic(a) || isOptionalBattleResultExtraVpTriggerSemantic(a)) &&
        Array.isArray(event.battleParticipantIds) && !event.battleParticipantIds.includes(c.controllerPlayerId)) continue;
      if (event.type === 'after_battle_ended' && isBattleEndSourceReturnCandidate(a) && !battleEndSourceReturnTriggerEligible(s, c.instanceId)) continue;
      if (event.type === 'after_battle_ended' && isBattleEndMobilePlayersRewardSemantic(a) &&
        Array.isArray(event.battleParticipantIds) && !event.battleParticipantIds.includes(c.controllerPlayerId)) continue;
      if (event.type === 'after_player_deployed_to_battlefield' && isDeploymentResourceRewardCandidate(a) &&
        event.playerId !== c.controllerPlayerId) continue;
      if (event.type === 'on_source_card_closed' && event.sourceCardId !== c.instanceId) continue;
      if (event.type === 'on_card_enters_skill_zone' && event.sourceCardId !== c.instanceId) continue;
      if (event.type === 'before_controller_loses_battle' && event.playerId !== c.controllerPlayerId) continue;
      if (event.type === 'on_true_name_revealed' && (event.playerId !== c.controllerPlayerId ||
          !(['skill', 'attack_area'].includes(c.zone) || c.zone === 'field' && firstActivationStoredValueId(sourceDefinition) !== undefined && active(s, c.instanceId)))) continue;
      if (event.type === 'on_controller_action_turn_start' && event.playerId !== c.controllerPlayerId) continue;
      if (event.type === 'on_engaged_opponent_eliminated') {
        const eliminatedId = event.playerId;
        if (!eliminatedId || eliminatedId === c.controllerPlayerId) continue;
        const engagedThisRound = Object.values(runtime(s).trustedBattleResultSnapshots ?? {}).some(snapshot =>
          snapshot.battlePhaseResolutionId === `battle-phase:${s.round.roundNumber}` &&
          snapshot.battleParticipantIds.includes(c.controllerPlayerId) &&
          snapshot.battleParticipantIds.includes(eliminatedId),
        );
        if (!engagedThisRound) continue;
      }
      if (event.type === 'after_player_deployed_to_location' && event.playerId !== c.controllerPlayerId &&
          !isEdisonMassProduction(c, a)) continue;
      if (event.type === 'after_controller_loses_battle' && isBattleLossStateTransformCandidate(a) &&
        !battleLossStateTransformTriggerEligible(s, c.instanceId)) continue;
      if (event.type === 'on_card_played' &&
          (isAcceptedLoseAllManaRoundPowerAbility(a) || (a.kind === 'forced_trigger' && isAcceptedGrantSameLocationOpponentsManaAbility(a))) &&
          (event.sourceCardId !== c.instanceId || event.playerId !== c.controllerPlayerId)) continue;
      if (event.type === 'on_card_played' && isSourcePlayBasicAttackDrawTriggerCandidate(a) &&
        !sourcePlayBasicAttackDrawEventScopeMatches(s, event, a, c.instanceId, c.controllerPlayerId)) continue;
      // Preserve the actual round-end boundary for the composed Banquet cleanup.
      if (a.id === 'sc-shuten-1.round-cleanup' && c.definitionId === 'servant.shuten.skill.sc-shuten-1' &&
          (phase(s) !== 'round_end' || event.type !== 'round_end')) continue;
      if (a.targets.some(t => t.selector === 'frozen_battle_opponents') &&
          !frozenTerminalBattle(s, c.controllerPlayerId, event)) continue;
      if (!matches || !canActivate(s, c.instanceId, a, event) || !triggerEventScopeMatches(a, event)) continue;
      if (['on_card_played', 'on_use_declared'].includes(event.type) && event.sourceCardId !== c.instanceId &&
        !a.conditions.some((condition) => condition.type === 'event_played_card_has_attribute') &&
        ![RYOUMA_BLADE_READY,RYOUMA_DRAGON_READY,RYOUMA_BLADE_BONUS].includes(a.id) && !isAlterEgoTransformSemantic(a)) continue;
      const allowsOpponentMovementEvent = event.type === 'after_controller_enters_location' &&
        a.conditions.some((entry) => isEventPlayerRelationCondition(entry) && entry.type === 'event_player_is_opponent');
      if (event.type.startsWith('after_controller_') && event.playerId !== c.controllerPlayerId &&
        !allowsOpponentMovementEvent) continue;
      found.push({ cardInstanceId: c.instanceId, abilityId: a.id, controllerId: c.controllerPlayerId });
    }
  }
  const turnSeats = s.players.slice().sort((a, b) => a.seat - b.seat); const start = turnSeats.findIndex(p => p.seat === s.round.prioritySeat);
  const ordered = [...turnSeats.slice(Math.max(0, start)), ...turnSeats.slice(0, Math.max(0, start))];
  return found.sort((a, b) => ordered.findIndex(p => p.id === a.controllerId) - ordered.findIndex(p => p.id === b.controllerId));
}
function collectTriggeredEventRuleAbilities(s: GameState, event: AbilityEvent): Array<{ ruleInstanceId: string; abilityId: string; controllerId: string }> {
  const found: Array<{ ruleInstanceId: string; abilityId: string; controllerId: string }> = [];
  for (const placement of s.eventPlacements) {
    if (!placement.ruleInstanceId) continue;
    const eventDefinition = runtime(s).pack.eventRules?.[placement.eventCardId];
    if (!eventDefinition) continue;
    for (const ability of eventDefinition.abilities) {
      if (ability.activation.trigger !== event.type) continue;
      const interaction = classifyAbilityInteraction(ability);
      if (!['automatic_trigger', 'automatic_rule'].includes(interaction.kind)) {
        reject('unsupported', 'Executable event rules currently require an automatic trigger/rule interaction');
      }
      const ctx = context(s, placement.ruleInstanceId, ability.id, event);
      if (event.type.startsWith('after_controller_') && event.playerId !== ctx.controllerId) continue;
      if (!ability.conditions.every((entry) => condition(s, ctx, entry))) continue;
      found.push({ ruleInstanceId: placement.ruleInstanceId, abilityId: ability.id, controllerId: ctx.controllerId });
    }
  }
  return found.sort((a, b) => a.ruleInstanceId.localeCompare(b.ruleInstanceId) || a.abilityId.localeCompare(b.abilityId));
}

function executeEventRuleAbility(s: GameState, sourceId: string, abilityId: string, event: AbilityEvent): void {
  const ability = abilityDefinition(s, sourceId, abilityId);
  if (ability.execution.mode !== 'automatic') reject(ability.execution.mode, 'Event rule requires automatic execution');
  if (ability.cost.length || ability.targets.length || ability.creates.length || ability.ruleModifiers.length || Object.keys(ability.lifecycle).length) {
    reject('unsupported', 'FB2-28 event-rule bridge currently accepts trigger/condition/effect rules without card-interaction or ongoing lifecycle fields');
  }
  const ctx = context(s, sourceId, abilityId, event);
  if (!ability.conditions.every((entry) => condition(s, ctx, entry))) return;
  for (const effect of ability.effects) resolveEffect(s, ctx, effect);
}

function replaceHandForViolatedLaw(
  s: GameState, playerId: string, sourceCardId: string, abilityId: string, definitionId: string, count: number,
): void {
  const r = runtime(s);
  if (!r.pack.cards[definitionId]) reject('invalid_definition', `Unknown replacement card definition: ${definitionId}`);
  moveCard(s, sourceCardId, 'removed_from_game');
  for (const prior of s.cards.filter(entry => entry.ownerPlayerId === playerId && entry.zone === 'hand')) {
    const visibility = prior.visibility;
    moveCard(s, prior.instanceId, 'removed_from_game');
    // Replacing the hand does not reveal its former contents.
    prior.visibility = visibility;
  }
  // FD owner ruling 2026-12-05: each law supplies a fresh pair. Do not draw from a shared stock or relocate attacks already in play.
  for (let i = 0; i < count; i += 1) {
    const id = nextId(s, 'created');
    s.cards.push({ instanceId: id, definitionId, ownerPlayerId: playerId, controllerPlayerId: playerId,
      zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: playerId }, generatedBy: sourceCardId });
    r.cardState[id] = { active: false, faceDown: false, playedRound: 0 };
  }
  r.events.push({ type: 'law_violated_hand_replaced', playerId, sourceCardId, abilityId });
}

function hijikataDistinctBasicAttacks(s: GameState, playerId: string): boolean {
  const basics = s.cards.filter(entry =>
    entry.controllerPlayerId === playerId &&
    entry.zone === 'attack_area' &&
    active(s, entry.instanceId) &&
    !runtime(s).cardState[entry.instanceId]?.faceDown &&
    definition(s, entry.instanceId)?.cardType === 'basic_attack');
  for (let i = 0; i < basics.length; i += 1) {
    const attrsA = getEffectiveCardAttributes(s, basics[i]!.instanceId);
    if (!attrsA.length) continue;
    for (let j = i + 1; j < basics.length; j += 1) {
      const attrsB = getEffectiveCardAttributes(s, basics[j]!.instanceId);
      if (attrsB.length > 0 && attrsA.every(attr => !attrsB.includes(attr))) return true;
    }
  }
  return false;

}

function hijikataHarmonyLaw(s: GameState, playerId: string) {
  const r = runtime(s);
  const definitionId = 'servant.hijikata.skill.sc-hijikata-3';
  const abilityId = definitionId + '.law-of-harmony';
  const definition = r.pack.cards[definitionId];
  const laws = definition?.abilities.filter(entry => entry.id === abilityId);
  const law = laws?.[0];
  const payout = law?.effects[0];
  // Accelerate only the exact legacy Harmony. The skill-zone clause is the one deliberate override (FD §4.3).
  if (definition?.cardType !== 'servant_skill' || laws?.length !== 1 || law?.kind !== 'forced_trigger' ||
      law.execution.mode !== 'automatic' || Object.keys(law.execution).some(key => !['mode', 'allowedOperations'].includes(key)) ||
      (law.execution.allowedOperations.length !== 0 &&
        !(law.execution.allowedOperations.length === hostOperations.length &&
          hostOperations.every((op, index) => law.execution.allowedOperations[index] === op))) ||
      law.activation.trigger !== 'after_controller_action_turn_ended' || Object.keys(law.activation).length !== 1 ||
      law.effects.length !== 1 || law.conditions.length !== 2 ||
      !law.conditions.some(entry => entry.type === 'source_card_in_zone' && entry.zone === 'skill' && Object.keys(entry).length === 2) ||
      !law.conditions.some(entry => entry.type === 'controller_has_two_distinct_attribute_basic_attacks' && Object.keys(entry).length === 1) ||
      law.cost.length || law.targets.length || law.creates.length || law.ruleModifiers.length || law.bindings?.length ||
      Object.keys(law.lifecycle).length || Object.keys(law.limit).length || Object.keys(law.visibility).length ||
      Object.keys(law.responseWindow).length !== 2 || law.responseWindow.order !== 'turn_order' ||
      law.responseWindow.passBehavior !== 'decline_this_window' ||
      payout?.type !== 'remove_source_and_replace_hand_with_cards' || payout.cardId !== 'card.x-berserker' || payout.count !== 2 ||
      Object.keys(payout).length !== 3 ||
      !hijikataDistinctBasicAttacks(s, playerId)) return;
  const sources = s.cards.filter(entry => entry.definitionId === definitionId && entry.ownerPlayerId === playerId &&
    entry.controllerPlayerId === playerId && entry.generatedBy === undefined && r.cardState[entry.instanceId]?.temporaryAttack === undefined &&
    (['skill', 'hand'].includes(entry.zone) ||
      (entry.zone === 'attack_area' && active(s, entry.instanceId) && !r.cardState[entry.instanceId]?.faceDown)));
  if (sources.length !== 1) return;
  return { source: sources[0]!, abilityId, payout };
}

type HijikataLaw = { source: CardInstance; abilityId: string; payout: RuleNode };
type HijikataBatch = NonNullable<AbilityEvent['playedCards']>;
const HIJIKATA_LAW_ORDER = 'hijikata-law-order';

function hijikataHasOtherBatchTriggers(s: GameState, playerId: string, batch: HijikataBatch): boolean {
  return batch.some(c => !c.faceDown && ['on_use_declared', 'on_card_played'].some(type => {
    const event: AbilityEvent = { id: 'hijikata-law-trigger-check', type, playerId, sourceCardId: c.instanceId, playedCards: batch };
    return collectTriggeredAbilities(s, event).length > 0 || collectTriggeredEventRuleAbilities(s, event).length > 0;
  }));
}

function applyHijikataLaw(s: GameState, playerId: string, law: HijikataLaw): void {
  recordCardExposure(s, law.source.instanceId, 'public', [], true);
  replaceHandForViolatedLaw(s, playerId, law.source.instanceId, law.abilityId, str(law.payout.cardId), Number(law.payout.count));
}

function settleHijikataHarmony(s: GameState, playerId: string, batch?: HijikataBatch): void {
  const law = hijikataHarmonyLaw(s, playerId);
  if (!law || (batch && (!batch.some(c => !c.faceDown && c.cardType === 'basic_attack') ||
      batch.some(c => c.faceDown) || hijikataHasOtherBatchTriggers(s, playerId, batch)))) return;
  applyHijikataLaw(s, playerId, law);
}

function hijikataOrderTarget(ids: readonly string[]): RuleNode {
  return { id: HIJIKATA_LAW_ORDER, type: 'choice', count: { min: 1, max: 1 },
    options: [{ id: ids[0]!, label: '法度：诚' }, { id: ids[1]!, label: '法度：和' }] };
}

function validHijikataLawOrder(s: GameState, d: PendingDecision): boolean {
  const p = s.players.find(p => p.id === d.controllerId);
  const r = runtime(s);
  if (!p || phase(s) !== 'action' || s.round.prioritySeat !== p.seat ||
      !new RegExp('^' + HIJIKATA_LAW_ORDER + '-[0-9]+$').test(d.id) || d.interaction ||
      d.context.controllerId !== p.id || !exactRestoreValue(d.context.variables, { round: s.round.roundNumber }) ||
      Object.keys(d.context.selections).length !== 1 || d.context.event || d.context.bindings ||
      d.context.eventSource || d.context.snapshotApplied || d.remainingEffects.length || d.min !== 1 || d.max !== 1) return false;
  const sincerity = hijikataSincerityLaw(s, p.id);
  const harmony = hijikataHarmonyLaw(s, p.id);
  if (!sincerity || !harmony || d.context.abilityId !== sincerity.abilityId || d.context.sourceCardId !== sincerity.source.instanceId) return false;
  const ids = [sincerity.source.instanceId, harmony.source.instanceId];
  if (!exactRestoreValue(d.target, hijikataOrderTarget(ids)) || !exactRestoreValue(d.candidates, ids)) return false;
  const facts = (r.attackPlayFacts ?? []).slice(-2);
  if (facts.length !== 2 || facts[0]!.instanceId === facts[1]!.instanceId ||
      !exactRestoreValue(d.context.selections.batch, facts.map(f => f.instanceId)) ||
      !facts.some(f => f.faceDown) || !facts.some(f => !f.faceDown && r.pack.cards[f.definitionId]?.cardType === 'basic_attack')) return false;
  if (!facts.every(f => f.round === s.round.roundNumber && f.playerId === p.id && !!r.pack.cards[f.definitionId] &&
      r.cardState[f.instanceId]?.active === !f.faceDown && r.cardState[f.instanceId]?.faceDown === f.faceDown &&
      s.cards.some(c => c.instanceId === f.instanceId && c.definitionId === f.definitionId && c.zone === 'attack_area' &&
        c.controllerPlayerId === p.id))) return false;
  return !hijikataHasOtherBatchTriggers(s, p.id, facts.map(f => ({
    instanceId: f.instanceId, controllerId: p.id, cardType: r.pack.cards[f.definitionId]!.cardType, faceDown: f.faceDown,
  })));
}

function openHijikataLawOrder(s: GameState, playerId: string, batch: HijikataBatch): boolean {
  const r = runtime(s);
  if (batch.length !== 2 || r.pendingDecision || r.responseWindows.length || r.hostRequests.length) return false;
  const sincerity = hijikataSincerityLaw(s, playerId);
  const harmony = hijikataHarmonyLaw(s, playerId);
  if (!sincerity || !harmony) return false;
  const ids = [sincerity.source.instanceId, harmony.source.instanceId];
  const decision: PendingDecision = { id: nextId(s, HIJIKATA_LAW_ORDER), controllerId: playerId, target: hijikataOrderTarget(ids),
    candidates: ids, min: 1, max: 1, context: { controllerId: playerId, sourceCardId: ids[0]!, abilityId: sincerity.abilityId,
      variables: { round: s.round.roundNumber }, selections: { batch: batch.map(c => c.instanceId) } }, remainingEffects: [] };
  if (!validHijikataLawOrder(s, decision)) return false;
  r.pendingDecision = decision;
  return true;
}

function chooseHijikataLawOrder(s: GameState, d: PendingDecision, selected: string[]): void {
  if (!validHijikataLawOrder(s, d) || !Array.isArray(selected) || selected.length !== 1 || !d.candidates.includes(selected[0]!))
    reject('illegal_target', 'Select which Hijikata law to resolve first');
  delete runtime(s).pendingDecision;
  if (selected[0] === d.candidates[0]) {
    settleHijikataSincerity(s, d.controllerId);
    settleHijikataHarmony(s, d.controllerId);
  } else {
    settleHijikataHarmony(s, d.controllerId);
    settleHijikataSincerity(s, d.controllerId);
  }
}


// Native movement supplies the fact; merely reaching the same location or becoming last does not.
function settleHijikataDiscipline(s: GameState, playerId: string, destination: string): void {
  const controller = player(s, playerId);
  if (controller.servantCardId !== 'servant.hijikata' || controller.status !== 'active' ||
      !regularTurn(s, playerId) || s.round.prioritySeat !== controller.seat ||
      controller.locationId !== destination || !isBattlefield(s, destination)) return;
  // Owner adjudication: rank the whole active table, but the unique lowest player must be an opponent.
  const activePlayers = s.players.filter(entry => entry.status === 'active');
  const lowest = Math.min(...activePlayers.map(entry => entry.vp));
  const last = activePlayers.filter(entry => entry.vp === lowest);
  if (last.length !== 1 || last[0]!.id === playerId || last[0]!.locationId !== destination) return;
  const r = runtime(s);
  const definitionId = 'servant.hijikata.skill.sc-hijikata-1';
  const abilityId = 'sc-hijikata-1.law-of-discipline';
  const authored = r.pack.cards[definitionId];
  const law = authored?.abilities.find(entry => entry.id === abilityId);
  if (authored?.cardType !== 'servant_skill' || law?.kind !== 'passive' || law.execution.mode !== 'automatic' ||
      Object.keys(law.activation).length || law.cost.length || law.conditions.length || law.targets.length ||
      law.effects.length || law.creates.length || law.ruleModifiers.length || law.bindings?.length ||
      Object.keys(law.lifecycle).length || Object.keys(law.limit).length || Object.keys(law.visibility).length) return;
  const sources = s.cards.filter(entry => entry.definitionId === definitionId && entry.ownerPlayerId === playerId &&
    entry.controllerPlayerId === playerId && entry.zone === 'skill' && entry.generatedBy === undefined &&
    !r.cardState[entry.instanceId]?.temporaryAttack);
  const harmony = 'servant.hijikata.skill.sc-hijikata-3';
  const payout = r.pack.cards[harmony]?.abilities.find(entry => entry.id === harmony + '.law-of-harmony')?.effects[0];
  if (sources.length !== 1 || payout?.type !== 'remove_source_and_replace_hand_with_cards' ||
      payout.cardId !== 'card.x-berserker' || payout.count !== 2) return;
  const source = sources[0]!;
  recordCardExposure(s, source.instanceId, 'public', [], true);
  replaceHandForViolatedLaw(s, playerId, source.instanceId, abilityId, payout.cardId, payout.count);
}


// Native because a committed face-down play deliberately does not emit ordinary on-play abilities.
function hijikataSincerityLaw(s: GameState, playerId: string) {
  const controller = player(s, playerId);
  if (controller.servantCardId !== 'servant.hijikata' || !isBattlefield(s, controller.locationId)) return;
  const r = runtime(s);
  const flagDefinitionId = 'servant.hijikata.skill.sc-hijikata-2';
  const harmonyDefinitionId = 'servant.hijikata.skill.sc-hijikata-3';
  const sincerityId = 'sc-hijikata-2.law-of-sincerity';
  const definition = r.pack.cards[flagDefinitionId];
  const marker = definition?.abilities.find(entry => entry.id === sincerityId);
  if (definition?.cardType !== 'servant_skill' || marker?.kind !== 'passive' ||
      marker.execution.mode !== 'automatic' || Object.keys(marker.activation).length !== 0 ||
      marker.effects.length !== 0 || marker.ruleModifiers.length !== 0 || marker.cost.length !== 0 ||
      marker.conditions.length !== 0 || marker.targets.length !== 0 || marker.creates.length !== 0) return;
  const sources = s.cards.filter(entry => entry.definitionId === flagDefinitionId && entry.ownerPlayerId === playerId &&
    entry.controllerPlayerId === playerId && entry.generatedBy === undefined &&
    r.cardState[entry.instanceId]?.temporaryAttack === undefined &&
    (['skill', 'hand'].includes(entry.zone) ||
      (entry.zone === 'attack_area' && active(s, entry.instanceId) && !r.cardState[entry.instanceId]?.faceDown)));
  if (sources.length !== 1) return;
  const flag = sources[0]!;
  const payout = r.pack.cards[harmonyDefinitionId]?.abilities
    .find(entry => entry.id === harmonyDefinitionId + '.law-of-harmony')?.effects[0];
  if (payout?.type !== 'remove_source_and_replace_hand_with_cards' || payout.cardId !== 'card.x-berserker' || payout.count !== 2) return;
  // Law of Harmony says the shared consequence cannot become invalid on Hijikata; don't require its source to be active.
  // A hidden passive shows the affected card, but it is not a use or a True Name release (FD §§4.3, 11.9).
  return { source: flag, abilityId: sincerityId, payout };
}

function settleHijikataSincerity(s: GameState, playerId: string): void {
  const law = hijikataSincerityLaw(s, playerId);
  if (law) applyHijikataLaw(s, playerId, law);
}

function removeCommanderRoundEffectsOnSourceExit(s: GameState, sourceId: string): void {
  const r = runtime(s);
  const expiresOnSourceExit = (o: OngoingEffect) => o.sourceCardId === sourceId && (o.abilityId === ORTLINDE_ACTION || isCommanderResidueId(o.abilityId));
  if (r.ongoingEffects.some(expiresOnSourceExit)) r.ongoingEffects = r.ongoingEffects.filter(o => !expiresOnSourceExit(o));
}
function isOkitaWeaknessInHand(s:GameState,c:CardInstance):boolean {
  if (c.definitionId!==OKITA_WEAKNESS || c.zone!=='hand') return false;
  const d=s.abilityRuntime?.pack.cards[c.definitionId];
  return !!d && d.mode==='automatic' && isOkitaWeaknessRules(d.id,d.cardFace);
}
export function okitaWeaknessHandIds(s:GameState,playerId:string):string[] {
  return s.cards.filter(c=>c.ownerPlayerId===playerId && c.controllerPlayerId===playerId && isOkitaWeaknessInHand(s,c)).map(c=>c.instanceId);
}
export function revealOkitaBattleWeakness(s:GameState,id:string,playerId:string,battlefieldId:string):void {
  const c=s.cards.find(x=>x.instanceId===id);
  if (!c || c.ownerPlayerId!==playerId || c.controllerPlayerId!==playerId || !isOkitaWeaknessInHand(s,c)) return;
  recordCardExposure(s,id,'public',[],true);
  runtime(s).events.push({type:'okita_weakness_revealed',playerId,battlefieldId,sourceCardId:id,
    revealedCards:[{instanceId:id,definitionId:OKITA_WEAKNESS}]});
}
export function discardRevealedOkitaBattleWeakness(s:GameState,id:string,playerId:string):void {
  const c=s.cards.find(x=>x.instanceId===id);
  if (c?.ownerPlayerId===playerId && c.controllerPlayerId===playerId && isOkitaWeaknessInHand(s,c)) moveCard(s,id,'discard');
}
function moveCard(s: GameState, id: string, zone: string): number {
  if (zone==='removed_from_game' && isOkitaWeaknessInHand(s,card(s,id))) zone='discard';
  if (['attack_area', 'field'].includes(card(s, id).zone) && !['attack_area', 'field'].includes(zone))
    removeCommanderRoundEffectsOnSourceExit(s, id);
  if (!['hand', 'deck', 'discard', 'field', 'skill', 'attack_area', 'removed_from_game', 'looked_cards'].includes(zone)) reject('unsupported', 'Unmapped destination zone');
  const c = card(s, id); const moved = c.zone === zone ? 0 : 1; const enteredSkillZone = moved === 1 && zone === 'skill'; c.zone = zone;
  c.visibility = zone === 'field' || zone === 'attack_area' || zone === 'removed_from_game' ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: c.ownerPlayerId };
  if (!['field', 'attack_area'].includes(zone)) {
    if (runtime(s).cardState[id]) { runtime(s).cardState[id]!.active = false; delete runtime(s).cardState[id]!.boardLocationId; }
    clearTransientCardTransformState(s, id);
    if (runtime(s).cardState[id]) {
      delete runtime(s).cardState[id]!.reactionMovementBasePowerDoubled;
      delete runtime(s).cardState[id]!.actionAbilityAllowedInCombatRound;
      delete runtime(s).cardState[id]!.facedownActivatedInCombatRound;
      delete runtime(s).cardState[id]!.facedownActionUsesInCombat;
      delete runtime(s).cardState[id]!.residualUntilBattleLoss;
    }
    clearReturnSilenceTransformForSource(s, id);
  }
  if (enteredSkillZone) emitSkillZoneEntry(s, id);

  return moved;
}
/** A4 = 进入技能区：技能卡进入技能区是一次可观测的状态迁移（开局已在技能区同样算一次进入）。 */
export function enterSkillZone(s: GameState, cardInstanceId: string): void {
  if (card(s, cardInstanceId).zone !== 'skill') reject('invalid_zone', 'Card is not in the skill zone');
  emitSkillZoneEntry(s, cardInstanceId);
}
function emitSkillZoneEntry(s: GameState, cardInstanceId: string): void {
  processEvent(s, {
    id: nextId(s, 'skill_enter'), type: 'on_card_enters_skill_zone',
    playerId: card(s, cardInstanceId).controllerPlayerId, sourceCardId: cardInstanceId,
  });
}
function implicitCardTargets(s: GameState, ctx: EffectContext, target: unknown): string[] {
  const targetId = str(target);
  if (!targetId) return [];
  if (targetId === 'this_card' || targetId === 'source_card') return [ctx.sourceCardId];
  return s.cards.filter(c => c.controllerPlayerId === ctx.controllerId &&
    (c.definitionId === targetId || c.definitionId.endsWith(`.${targetId}`) || c.definitionId.endsWith(`.skill.${targetId}`))).map(c => c.instanceId);
}
function installCreatedPowerModifier(s: GameState, ctx: EffectContext, effect: RuleNode): void {
  const modifier = node(effect.modifier);
  if (modifier.type === 'power_bonus' && modifier.operation === 'multiply' && !isAcceptedSourceCardModifier(modifier)) reject('unsupported', 'Unsupported source card multiplier');
  if (modifier.layer !== undefined && !isAcceptedTerrainLayer(modifier)) reject('unsupported', 'Unsupported terrain layer shape');
  if (modifier.sourceMustRemainActive !== undefined && (!isAcceptedSourceBoundAggregate(modifier) && !isAcceptedSourceCardModifier(modifier) || abilityDefinition(s,ctx.sourceCardId,ctx.abilityId).activation.requiresSourceState !== 'active' || !active(s,ctx.sourceCardId))) reject('unsupported','Unsupported source-bound aggregate shape');
  let scope = node(modifier.scope);
  const legacyTarget = str(modifier.target ?? effect.target);
  const bindingScope = node(scope.targetsFromBinding);
  const bindingId = str(bindingScope.binding);
  const boundTargets = bindingId
    ? ((ctx.bindings?.[bindingId]?.byTarget ?? [])
        .filter(entry => entry.flags[str(bindingScope.flag)] === true)
        .map(entry => entry.playerId))
    : [];
  const explicitTargets = [...new Set([...referencedPlayerIds(s, ctx, effect), ...boundTargets])]
    .filter(id => !isProtectedFromOpponentEffects(s, id, ctx.controllerId));
  // A binding-driven target set with no matches must not fall back to the controller.
  if (bindingId && explicitTargets.length === 0) return;
  const subject = explicitTargets.length ? 'explicit_ids'
    : str(scope.subject) || (legacyTarget === 'this_card' ? 'source_card' : 'controller');
  if (explicitTargets.length) scope = { ...scope, subject, playerIds: explicitTargets };
  const operation = str(modifier.operation) || 'add';
  const duration = str(modifier.duration) || 'this_round';
  const constraints = nodes(scope.constraints);
  const aggregate = str(modifier.aggregate) || 'per_card';
  const terrainExpiry = (): number | undefined => {
    if (duration === 'this_round') return s.round.roundNumber + 1;
    if (duration === 'next_round') return s.round.roundNumber + 2;
    if (duration === 'round_count') {
      const rounds = Number(node(modifier.rounds).value ?? modifier.rounds ?? 1);
      return s.round.roundNumber + Math.max(1, Number.isFinite(rounds) ? rounds : 1);
    }
    return undefined;
  };
  if (modifier.type === 'terrain_multiplier') {
    const store = s as unknown as { modeState?: { terrainMultipliers?: Array<Record<string, unknown>> } };
    store.modeState ??= {};
    store.modeState.terrainMultipliers ??= [];
    for (const playerId of subjectPlayerIds(s, { subject }, ctx.controllerId, ctx.sourceCardId)) {
      store.modeState.terrainMultipliers.push({
        playerId, multiplier: Number(modifier.amount ?? modifier.value ?? 2),
        sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, duration, ...(terrainExpiry() !== undefined ? { expiresAtRound: terrainExpiry() } : {}),
      });
    }
    return;
  }
  // A2 裁决："获得 N 点地利" = 该地点地利数值 +N（与 multiplier 相乘后再累加）。
  if (modifier.type === 'terrain_bonus') {
    const store = s as unknown as { modeState?: { terrainBonuses?: Array<Record<string, unknown>> } };
    store.modeState ??= {};
    store.modeState.terrainBonuses ??= [];
    // A2："于某地点获得 N 点地利" 必须带地点；`location`/`locationId` 均可。
    const locationId = str(modifier.location) || str(modifier.locationId) || str(node(modifier.scope).locationId);
    for (const playerId of subjectPlayerIds(s, { subject }, ctx.controllerId, ctx.sourceCardId)) {
      store.modeState.terrainBonuses.push({
        playerId, bonus: Number(modifier.amount ?? modifier.value ?? 0),
        ...(modifier.layer === 'base' ? { layer:'base', sourceMustRemainActive:true } : {}),
        ...(locationId ? { locationId } : {}),
        sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, duration, ...(terrainExpiry() !== undefined ? { expiresAtRound: terrainExpiry() } : {}),
      });
    }
    return;
  }
  if (modifier.type === 'attribute_bonus') {
    if (!isAcceptedSourceCardModifier(modifier)) reject('unsupported', 'Unsupported source attribute modifier');
    const binding = ctx.bindings?.[str(modifier.attributesFromBinding)];
    if (!binding || binding.effectType !== 'move_all_remaining' || !Array.isArray(binding.affectedCards) ||
        binding.affectedCards.some(c => c.redacted || !Array.isArray(c.attributes))) reject('invalid_binding', 'Actual visible discard binding is required');
    const attributes = [...new Set(binding.affectedCards!.flatMap(c => c.attributes!))];
    runtime(s).ongoingEffects.push({id:nextId(s,'created-attributes'),sourceCardId:ctx.sourceCardId,abilityId:ctx.abilityId,controllerId:ctx.controllerId,
      starts:'immediate',duration:'this_round',startRound:s.round.roundNumber,expiresAtRound:s.round.roundNumber+1,cleanup:'expire_after_duration',sourceMustRemainActive:true,publicZones:[],
      ruleModifiers:[{sourceCardId:ctx.sourceCardId,controllerId:ctx.controllerId,definition:{rule:'card.attributes',operation:'add',scope:{object:'source_card'},attributes}}]});
    return;
  }
  if (modifier.type !== 'power_bonus') reject('unsupported', 'Unsupported created modifier');
  const starts: 'immediate' | 'next_round' = str(modifier.starts) === 'next_round' || duration === 'next_round' ? 'next_round' : 'immediate';
  const effectiveStart = starts === 'next_round' ? s.round.roundNumber + 1 : s.round.roundNumber;
  const modifierExpiresAtRound = duration === 'round_count'
    ? effectiveStart + Math.max(1, Number(node(modifier.rounds).value ?? modifier.rounds ?? 1))
    : effectiveStart + 1;
  const amount = numeric(s, ctx, modifier.amount ?? modifier.value ?? 0);
  const retainSettledPower = !!runtime(s).cardState[ctx.sourceCardId]?.temporaryAttack?.copiedFrom &&
    subject !== 'source_card' && modifier.sourceMustRemainActive !== true && duration === 'this_round' && ['add', 'set'].includes(operation) && Number.isFinite(amount);
  if (aggregate === 'total') {
    // This belongs to the installed effect, not the caster, card, or player in general.
    const skillUseProtection=ctx.skillUseProtection && ctx.skillUseProtection.recipientIds
      .filter(id=>isProtectedFromThisSkillUse(ctx,id));
    runtime(s).ongoingEffects.push({
      id: nextId(s, 'created-total-power'), sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, controllerId: ctx.controllerId,
      ...(ctx.skillUse && skillUseProtection?.length ? {skillUseProtection:{use:{...ctx.skillUse},recipientIds:skillUseProtection}} : {}),
      starts, duration, startRound: s.round.roundNumber, expiresAtRound: modifierExpiresAtRound,
      cleanup: retainSettledPower ? '' : 'expire_after_duration', sourceMustRemainActive: modifier.sourceMustRemainActive === true,
      ruleModifiers: [{
        sourceCardId: ctx.sourceCardId, controllerId: ctx.controllerId,
        definition: { id: str(modifier.id) || 'battle_total_power', operation, rule: 'battle.totalPower',
          scope: { ...scope, subject }, value: amount },
      }],
      publicZones: [],
    });
    return;
  }
  const cardScope: Record<string, unknown> = subject === 'source_card'
    ? { object: 'source_card' }
    : subject === 'explicit_ids'
      ? { subject, playerIds: explicitTargets }
      : subject === 'opponents_same_battlefield' || subject === 'engaged_opponents_same_battlefield'
        ? { controller: 'engaged_opponents_same_battlefield' }
        : { controller: 'self' };
  if (constraints.length) cardScope.constraints = constraints;
  runtime(s).ongoingEffects.push({
    id: nextId(s, 'created-modifier'),
    sourceCardId: ctx.sourceCardId,
    abilityId: ctx.abilityId,
    controllerId: ctx.controllerId,
    starts,
    duration,
    startRound: s.round.roundNumber,
    expiresAtRound: modifierExpiresAtRound,
    cleanup: retainSettledPower ? '' : 'expire_after_duration',
    sourceMustRemainActive: subject === 'source_card',
    ruleModifiers: [{
      sourceCardId: ctx.sourceCardId,
      controllerId: ctx.controllerId,
      definition: { id: str(modifier.id) || 'created_card_power', operation, rule: isAcceptedSourceCardModifier(modifier) ? str(modifier.rule) : 'card.currentPower', scope: cardScope, value: amount },
    }],
    publicZones: [],
  });
}
function payEffectCost(s: GameState, ctx: EffectContext, cost: RuleNode, selectedCount: number): void {
  if (!selectedCount) return;
  if (str(cost.type) !== 'pay_mana') reject('unsupported', 'Only optional mana payments are supported');
  const p = player(s, ctx.controllerId);
  const value = numeric(s, ctx, cost.amount);
  if (!Number.isSafeInteger(value) || value < 0 || value > p.mana) reject('insufficient_mana', 'Cannot pay optional mana cost');
  spendMana(s, p.id, value);
}
function shuffle(s: GameState, ownerId: string): void {
  const r = runtime(s); const indexes = s.cards.map((c, i) => c.ownerPlayerId === ownerId && c.zone === 'deck' ? i : -1).filter(i => i >= 0);
  const deck = indexes.map(i => s.cards[i]!);
  for (let i = deck.length - 1; i > 0; i--) {
    let x = r.randomState; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; r.randomState = x >>> 0;
    const j = Math.floor((r.randomState / 0x100000000) * (i + 1)); [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  indexes.forEach((index, i) => { s.cards[index] = deck[i]!; });
}
function pickRandom(s: GameState, ids: string[], count: number): string[] {
  const r = runtime(s); const pool = [...ids];
  for (let i = pool.length - 1; i > 0; i--) {
    let x = r.randomState; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; r.randomState = x >>> 0;
    const j = Math.floor((r.randomState / 0x100000000) * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, Math.max(0, Math.min(count, pool.length)));
}
function shortestPath(s: GameState, from: string, to: string): string[] {
  if (from === to) return [from];
  const locations = getEnabledLocations(s.map, s.locationConfig);
  const queue: string[][] = [[from]];
  const seen = new Set([from]);
  for (let i = 0; i < queue.length; i++) {
    const path = queue[i]!;
    const current = path[path.length - 1]!;
    for (const next of locations.find(l => l.id === current)?.movementLinks ?? []) {
      if (seen.has(next) || !locations.some(l => l.id === next)) continue;
      const candidate = [...path, next];
      if (next === to) return candidate;
      seen.add(next);
      queue.push(candidate);
    }
  }
  return [from, to];
}
const ALBION_CALAMITY = 'servant.albion.skill.sc-albion-2';
const ALBION_ORIGIN = 'servant.melusine.skill.sc-melusine-1';
const ALBION_CALAMITY_ABILITY = 'sc-albion-2.first-move-calamity';
const ALBION_CALAMITY_PRINT = '<每局游戏限一次>\n被动：当你于每回合第一次进行移动后，此攻击获得等于你移动距离的威力直至游戏结束。';

const ALBION_STARFALL = 'servant.albion.skill.sc-albion-1';
const ALBION_STARFALL_ABILITY = 'sc-albion-1.recon-starfall';
const ALBION_STARFALL_PRINT = '星陨-被动：当你进入侦查时，你可以将此牌加入攻击。若如此做，你获得4点魔力与2点战果并移动至除侦查外的任意地点且你于战斗阶段结束后失去8点魔力。';
const ALBION_STARFALL_TARGET = { id: 'albion_starfall_destination', type: 'location', count: { min: 0, max: 1 },
  constraints: [{ type: 'any_enabled_location' }, { type: 'not_location_kind', locationKind: 'recon' }] };
const starfallDebt = (round: number, id: string) => 'albion-starfall-debt:' + round + ':' + id;
const starfallWindow = (event: string) => 'albion-starfall-window:' + event;

function nativeStarfall(s: GameState, id: string, owner: string, needAvailable: boolean): boolean {
  const r = runtime(s);
  const c = s.cards.find(card => card.instanceId === id);
  if (!c || c.definitionId !== ALBION_STARFALL || c.ownerPlayerId !== owner || r.cardState[id]?.temporaryAttack) return false;
  const def = r.pack.cards[c.definitionId];
  const a = def?.abilities[0];
  if (!def || def.cardType !== 'servant_skill' || def.cardFace.cost !== 13 || def.cardFace.basePower !== 3 ||
    !Array.isArray(def.cardFace.attributes) || def.cardFace.attributes.length !== 1 || def.cardFace.attributes[0] !== '特殊' || def.abilities.length !== 1 ||
    !a || a.id !== ALBION_STARFALL_ABILITY || a.printedClause !== ALBION_STARFALL_PRINT ||
    a.kind !== 'passive' || a.execution.mode !== 'automatic' || a.execution.allowedOperations.length ||
    [a.effects, a.conditions, a.targets, a.cost, a.creates, a.ruleModifiers, a.bindings ?? []].some(list => list.length) ||
    [a.activation, a.limit, a.lifecycle, a.visibility].some(value => Object.keys(value).length) ||
    Object.entries(a.responseWindow ?? {}).some(([key, value]) =>
      !(key === 'order' && value === 'turn_order' || key === 'passBehavior' && value === 'decline_this_window'))) return false;
  const origin = s.cards.find(card => card.instanceId === c.generatedBy);
  if (origin?.definitionId !== ALBION_ORIGIN || origin.ownerPlayerId !== owner || origin.zone !== 'removed_from_game') return false;
  return !needAvailable || ['skill','hand'].includes(c.zone) && c.controllerPlayerId === owner &&
    s.players.some(p => p.id === owner && p.status === 'active' && p.servantCardId === 'servant.albion');
}

function starfallDestinations(s: GameState, ctx: EffectContext): string[] {
  const e = ctx.event;
  const r = runtime(s);
  if (!e || e.type !== 'after_controller_enters_location' || e.locationChanged !== true || e.playerId !== ctx.controllerId ||
    e.locationId !== 'recon' || !r.processedEvents.includes(e.id) || r.preventEffects ||
    !nativeStarfall(s, ctx.sourceCardId, ctx.controllerId, true) || player(s, ctx.controllerId).locationId !== 'recon') return [];
  return candidates(s, ctx, ALBION_STARFALL_TARGET);
}

function queueStarfall(s: GameState, e: AbilityEvent): void {
  const owner = e.playerId;
  if (e.type !== 'after_controller_enters_location' || e.locationChanged !== true || e.locationId !== 'recon' || !owner) return;
  const sources = s.cards.filter(c => c.ownerPlayerId === owner && nativeStarfall(s, c.instanceId, owner, true));
  if (sources.length !== 1) return;
  const ctx = context(s, sources[0]!.instanceId, ALBION_STARFALL_ABILITY, e);
  if (!starfallDestinations(s, ctx).length) return;
  runtime(s).responseWindows.push({ id: starfallWindow(e.id), kind: 'response', opens: 'albion_starfall', controllerId: owner,
    choices: [{ cardInstanceId: ctx.sourceCardId, abilityId: ctx.abilityId, controllerId: owner }],
    event: e, order: 'turn_order', passBehavior: 'decline_this_window' });
}

function validStarfallDecision(s: GameState, d: PendingDecision): boolean {
  return !d.interaction && d.controllerId === d.context.controllerId && Boolean(d.context.event) &&
    d.id === starfallWindow(d.context.event!.id) + ':location' &&
    !Object.keys(d.context.variables).length && !Object.keys(d.context.selections).length &&
    !d.remainingEffects.length && d.min === 0 && d.max === 1 && d.candidates.length > 0 &&
    exactRestoreValue(d.target, ALBION_STARFALL_TARGET) && exactRestoreValue(d.candidates, starfallDestinations(s, d.context));
}

function finishStarfall(s: GameState, ctx: EffectContext, destination: string): void {
  const r = runtime(s);
  const fromZone = card(s, ctx.sourceCardId).zone;
  moveCard(s, ctx.sourceCardId, 'attack_area');
  r.cardState[ctx.sourceCardId] = { active: true, faceDown: false, playedRound: s.round.roundNumber, paidManaOnPlay: 0 };
  const debt = starfallDebt(s.round.roundNumber, ctx.sourceCardId);
  r.abilityUsage[debt] = (r.abilityUsage[debt] ?? 0) + 1;
  r.events.push({ type: 'source_card_added_to_attack_area', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId,
    abilityId: ctx.abilityId, fromZone, toZone: 'attack_area' });
  resolveEffect(s, ctx, { type: 'adjust_mana', amount: 4 });
  resolveEffect(s, ctx, { type: 'adjust_victory_points', amount: 2 });
  resolveEffect(s, { ...ctx, selections: { [ALBION_STARFALL_TARGET.id]: [destination] } },
    { type: 'move_player', player: 'controller', to: ALBION_STARFALL_TARGET.id });
}

function settleStarfallDebt(s: GameState, e: AbilityEvent): void {
  const r = runtime(s);
  if (e.type !== 'after_battle_ended' || e.id !== 'battle-phase:' + s.round.roundNumber + ':after_battle_ended' ||
    e.battlePhaseResolutionId !== 'battle-phase:' + s.round.roundNumber || r.pendingBattleTerminalEvent?.id !== e.id) return;
  for (const c of s.cards) {
    const debt = starfallDebt(s.round.roundNumber, c.instanceId);
    const count = r.abilityUsage[debt] ?? 0;
    if (c.definitionId !== ALBION_STARFALL || !Number.isSafeInteger(count) || count < 1 ||
      !nativeStarfall(s, c.instanceId, c.ownerPlayerId, false)) continue;
    delete r.abilityUsage[debt];
    const p = player(s, c.ownerPlayerId), lost = Math.min(8 * count, p.mana);
    p.mana -= lost;
    r.events.push({ type: 'albion_starfall_mana_lost_after_battle_phase', playerId: p.id, sourceCardId: c.instanceId,
      abilityId: ALBION_STARFALL_ABILITY, delta: -lost });
  }
}

function exactAlbionCalamity(def: AuthoringCard | undefined): boolean {
  if (!def || def.id !== ALBION_CALAMITY || def.cardType !== 'servant_skill' ||
      def.cardFace.cost !== 0 || def.cardFace.basePower !== 7 ||
      !Array.isArray(def.cardFace.attributes) || def.cardFace.attributes.length !== 1 ||
      def.cardFace.attributes[0] !== '宝具' || def.abilities.length !== 1) return false;
  const a = def.abilities[0]!;
  return a.id === ALBION_CALAMITY_ABILITY && a.printedClause === ALBION_CALAMITY_PRINT &&
    a.kind === 'passive' && a.execution.mode === 'automatic' && !a.execution.allowedOperations.length &&
    !Object.keys(a.activation).length && a.limit.type === 'per_game' && a.limit.uses === 1 &&
    a.limit.scope === 'this_card' && Object.keys(a.limit).length === 3 &&
    [a.effects, a.conditions, a.targets, a.cost, a.creates, a.ruleModifiers, a.bindings ?? []].every(list => !list.length) &&
    [a.lifecycle, a.visibility].every(node => !Object.keys(node).length) &&
    Object.entries(a.responseWindow ?? {}).every(([key, value]) =>
      key === 'order' && value === 'turn_order' || key === 'passBehavior' && value === 'decline_this_window');
}

function isNativeAlbionCalamity(s: GameState, instanceId: string, playerId: string): boolean {
  const source = s.cards.find(entry => entry.instanceId === instanceId);
  if (source?.definitionId !== ALBION_CALAMITY || source.ownerPlayerId !== playerId ||
      source.controllerPlayerId !== playerId || player(s, playerId).servantCardId !== 'servant.albion' ||
      !exactAlbionCalamity(runtime(s).pack.cards[source.definitionId]) || runtime(s).cardState[instanceId]?.temporaryAttack) return false;
  const origin = s.cards.find(entry => entry.instanceId === source.generatedBy);
  return origin?.definitionId === ALBION_ORIGIN && origin.ownerPlayerId === playerId && origin.zone === 'removed_from_game';
}

function settleAlbionCalamityFirstMovement(s: GameState, playerId: string, distance: number): void {
  const r = runtime(s);
  if (r.preventEffects || player(s, playerId).servantCardId !== 'servant.albion') return;
  const sources = s.cards.filter(entry => entry.definitionId === ALBION_CALAMITY &&
    isNativeAlbionCalamity(s, entry.instanceId, playerId) &&
    (entry.zone === 'skill' || entry.zone === 'hand' ||
      entry.zone === 'attack_area' && active(s, entry.instanceId) && !r.cardState[entry.instanceId]?.faceDown));
  if (sources.length !== 1) return;
  const id = sources[0]!.instanceId;
  const state = r.cardState[id] ?? (r.cardState[id] = { active: false, faceDown: false, playedRound: 0 });
  const key = 'albion-calamity:' + id + ':' + s.round.roundNumber;
  if (r.abilityUsage[key]) return;
  r.abilityUsage[key] = 1;
  state.permanentPowerBonus = (state.permanentPowerBonus ?? 0) + distance;
  const source = sources[0]!;
  if (source.visibility.scope !== 'public') {
    source.visibility = { scope: 'public' };
    recordCardExposure(s, id, 'public', [], true);
    r.events.push({ type: 'source_card_revealed', playerId, sourceCardId: id, abilityId: ALBION_CALAMITY_ABILITY });
  }
  r.events.push({ type: 'source_permanent_power_incremented', playerId, sourceCardId: id, abilityId: ALBION_CALAMITY_ABILITY });
}

function recordMovementForAbilityRuntime(s: GameState, playerId: string, from: string | undefined, to: string | undefined, movementAlreadyLogged = false, exactStep = false): void {
  if (from !== to) releaseTerrain(s,playerId);
  if (!from || !to || from === to) return;
  const path = exactStep ? [from, to] : shortestPath(s, from, to);
  const distance = Math.max(0, path.length - 1);
  const r = runtime(s);
  const wasFirstMovement = (r.movementDistanceThisRound[playerId] ?? 0) === 0;
  r.movementDistanceThisRound[playerId] = (r.movementDistanceThisRound[playerId] ?? 0) + distance;
  if (wasFirstMovement && distance > 0) settleAlbionCalamityFirstMovement(s, playerId, distance);
  const battlefields = path.slice(1).filter(locationId => isBattlefield(s, locationId)).length;
  r.battlefieldsPassedOrStayedThisRound[playerId] = (r.battlefieldsPassedOrStayedThisRound[playerId] ?? 0) + battlefields;
  r.playersMovedThisRound = r.playersMovedThisRound.filter(entry => entry.playerId !== playerId);
  r.playersMovedThisRound.push({ playerId, locationId: to as LocationId });
  settleHijikataDiscipline(s, playerId, to);
  if (!movementAlreadyLogged) s.log.push({ type: 'movement', message: `player:${playerId}:effect_move:${from}->${to}`, payload: { playerId, from, to, movementKind: 'effect', manaSpent: 0, roundNumber: s.round.roundNumber } });
}
function lifecycleTransitions(s: GameState) {
  const r = runtime(s);
  r.lifecycleTransitions ??= [];
  return r.lifecycleTransitions;
}
function pushLifecycleTransition(s: GameState, ongoing: OngoingEffect, kind: 'install' | 'source_invalidated'): void {
  const transitions = lifecycleTransitions(s);
  if (kind === 'source_invalidated' && transitions.some((entry) => entry.lifecycleId === ongoing.id && entry.kind === kind)) return;
  transitions.push({
    transitionId: nextId(s, `lifecycle-${kind}`),
    lifecycleId: ongoing.id,
    kind,
    causationId: `${ongoing.sourceCardId}:${ongoing.abilityId}:${runtime(s).revision}`,
    createdRevision: runtime(s).revision,
    roundId: s.round.roundNumber,
  });
}

/** Resolution-start snapshots so later clauses read pre-effect values (Medea-style "original" checks). */
export function applyResolutionSnapshots(s: GameState, ctx: EffectContext, a: AuthoringAbility): boolean {
  if (ctx.snapshotApplied) return true;
  for (const snapshot of nodes((a as unknown as { bindings?: unknown }).bindings)) {
    const id = str(snapshot.id);
    if (!id) continue;
    const read = str(snapshot.read);
    const selectedPlayerId = Object.values(ctx.selections).flat().find(value => s.players.some(candidate => candidate.id === value));
    switch (read) {
      case 'controller.mana': ctx.variables[id] = player(s, ctx.controllerId).mana; break;
      case 'controller.command_seals': ctx.variables[id] = Number((player(s, ctx.controllerId) as unknown as { commandSpells?: number }).commandSpells ?? 0); break;
      case 'round.number': ctx.variables[id] = s.round.roundNumber; break;
      case 'target.mana': {
        if (!selectedPlayerId) return false;
        ctx.variables[id] = player(s, selectedPlayerId).mana; break;
      }
      case 'target.command_seals': {
        if (!selectedPlayerId) return false;
        ctx.variables[id] = Number((player(s, selectedPlayerId) as unknown as { commandSpells?: number }).commandSpells ?? 0); break;
      }
      case 'target.base_power': {
        const ref = str(snapshot.targetRef), selection = ctx.selections[ref];
        if (!selection || selection.length !== 1 || !['own','other'].includes(ref)) return false;
        const selected = card(s, selection[0]!);
        if (!chironBattleCandidate(s,ctx,selected,ref === 'other')) return false;
        ctx.variables[id] = baseCardPower(s,selected.instanceId).value;
        break;
      }
      default: reject('unsupported', `Unsupported snapshot source: ${read}`);
    }
  }
  ctx.snapshotApplied = true;
  return true;

}
function installOngoing(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  if (isAtalantaBoarResidual(a,definition(s,ctx.sourceCardId)?.id ?? '')) return; // Derived live from the exact residual source.
  const applicableModifiers = a.ruleModifiers.filter(m => m.rule !== 'effect_prevention' && nodes(m.conditions).every(c => condition(s, ctx, c)));
  const duration = str(a.lifecycle.duration) || str(node(applicableModifiers[0]?.lifecycle).duration);
  if (!duration) return;
  const r = runtime(s);
  if (hasOnlyRoundHandVisibilityLifecycle(a)) return;
  const sourceValidity = node(a.lifecycle.sourceValidity);
  const usesResolvedSourceValidity = a.lifecycle.sourceValidity !== undefined;
  if (usesResolvedSourceValidity) {
    const cleanup = str(a.lifecycle.cleanup);
    const policyId = str(sourceValidity.policyId);
    if (duration !== 'while_card_active' || !['when_card_leaves_active_area', 'remain_active'].includes(cleanup) ||
      sourceValidity.kind !== 'accepted_source_state_policy' || sourceValidity.owner !== 'card_zone_source_state' ||
      policyId !== ACTIVE_CARD_SOURCE_VALIDITY_POLICY_ID) {
      reject('resolution_failed', 'Unsupported resolved source-bound lifecycle policy');
    }
    const source = card(s, ctx.sourceCardId);
    const policyKey = `while_card_active:${cleanup}:${policyId}`;
    if (r.ongoingEffects.some(o =>
      o.sourceCardId === ctx.sourceCardId && o.abilityId === a.id && o.policyKey === policyKey)) return;
    const validity = evaluateCardSourceValidity(s, {
      policyId,
      sourceCardInstanceId: ctx.sourceCardId,
      sourceAbilityId: a.id,
      controllerPlayerId: ctx.controllerId,
      sourceDefinitionIdAtInstall: source.definitionId,
    });
    if (!validity.supported || !validity.valid) reject('resolution_failed', 'Lifecycle source is not valid at installation');
    const ongoing: OngoingEffect = {
      id: nextId(s, 'lifecycle'),
      sourceCardId: ctx.sourceCardId,
      abilityId: a.id,
      controllerId: ctx.controllerId,
      starts: 'immediate',
      duration,
      startRound: s.round.roundNumber,
      cleanup,
      ruleModifiers: applicableModifiers.map(m => ({ sourceCardId: ctx.sourceCardId, controllerId: ctx.controllerId, definition: m })),
      publicZones: [],
      sourceMustRemainActive: true,
      policyKey,
      sourceDefinitionIdAtInstall: source.definitionId,
      sourceValidityPolicyId: policyId,
      installedRevision: r.revision,
    };
    r.ongoingEffects.push(ongoing);
    pushLifecycleTransition(s, ongoing, 'install');
    return;
  }
  const key = a.activation.trigger === 'on_engaged_opponent_eliminated' && ctx.event?.id
    ? `${ctx.sourceCardId}:${a.id}:${ctx.event.id}`
    : phaseAbilityUseKey(s, ctx.sourceCardId, a.id);
  if (r.ongoingEffects.some(o => o.id === key)) return;
  const starts: 'immediate' | 'next_round' = str(a.lifecycle.starts) === 'next_round' || duration === 'next_round' ? 'next_round' : 'immediate';
  const effectiveStart = starts === 'next_round' ? s.round.roundNumber + 1 : s.round.roundNumber;
  const expiresAtRound = duration === 'this_round' || duration === 'next_round'
    ? effectiveStart + 1
    : duration === 'round_count'
      ? effectiveStart + Math.max(1, Number(a.lifecycle.rounds))
      : undefined;
  const ruleModifiers = applicableModifiers.map(m => ({ sourceCardId: ctx.sourceCardId, controllerId: ctx.controllerId, definition: m }));
  r.ongoingEffects.push({ id: key, sourceCardId: ctx.sourceCardId, abilityId: a.id, controllerId: ctx.controllerId,
    starts, duration, startRound: s.round.roundNumber, ...(expiresAtRound !== undefined ? { expiresAtRound } : {}),
    cleanup: str(a.lifecycle.cleanup), ruleModifiers, publicZones: [] });
}
function cleanupOngoing(s: GameState): void {
  const r = runtime(s);
  for (const o of r.ongoingEffects) {
    if (o.sourceValidityPolicyId) {
      if (!o.sourceDefinitionIdAtInstall || !o.policyKey) reject('resolution_failed', 'Corrupt source-bound lifecycle state');
      const validity = evaluateCardSourceValidity(s, {
        policyId: o.sourceValidityPolicyId,
        sourceCardInstanceId: o.sourceCardId,
        sourceAbilityId: o.abilityId,
        controllerPlayerId: o.controllerId,
        sourceDefinitionIdAtInstall: o.sourceDefinitionIdAtInstall,
      });
      if (!validity.supported) reject('resolution_failed', 'Unknown lifecycle source-validity policy');
      if (!validity.valid) pushLifecycleTransition(s, o, 'source_invalidated');
      continue;
    }
    if (o.expiresAtRound !== undefined && s.round.roundNumber >= o.expiresAtRound && o.cleanup && active(s, o.sourceCardId)) {
      moveCard(s, o.sourceCardId, o.cleanup === 'remove_from_game' ? 'removed_from_game' : definition(s, o.sourceCardId)?.cardType === 'servant_skill' ? 'skill' : 'discard');
      if (o.cleanup === 'close_at_round_end') {
        const closedState = r.cardState[o.sourceCardId];
        if (closedState) closedState.active = false;
        emitSourceCardClosed(s, o.controllerId, o.sourceCardId);
      }
    }
  }
  r.ongoingEffects = r.ongoingEffects.filter(o => ongoingRetained(s, o));
  for (const physical of Object.values(r.cardState)) {
    const jointPower = physical.jointPlayPower;
    if (!jointPower) continue;
    jointPower.sources = jointPower.sources.filter(id => active(s, id) &&
      card(s, id).controllerPlayerId === jointPower.controllerId && !!jointOtherAttackModifier(definition(s, id)));
    if (jointPower.sources.length === 0) delete physical.jointPlayPower;
  }
}
function reveal(s: GameState, controllerId: string, options: { suppressTriggers?: boolean } = {}): void {
  if (hasTemporaryServantConcealment(s, controllerId) || isArthurServantRevealForbidden(s, controllerId)) return;
  const r = runtime(s); if (r.revealedServants.includes(controllerId)) return;
  r.revealedServants.push(controllerId); r.events.push({ type: 'servant_package_revealed', playerId: controllerId });
  if (!options.suppressTriggers && s.cards.some(c => c.controllerPlayerId === controllerId &&
      (['skill', 'attack_area'].includes(c.zone) || c.zone === 'field' && firstActivationStoredValueId(definition(s, c.instanceId)) !== undefined && active(s, c.instanceId)) &&
      definition(s, c.instanceId)?.abilities.some(a => a.activation.trigger === 'on_true_name_revealed'))) {
    processEvent(s, { id: nextId(s, 'true-name-revealed'), type: 'on_true_name_revealed', playerId: controllerId });
  }
}


function bellerophonOptions(s:GameState,ctx:EffectContext,a:AuthoringAbility) {
  const src=card(s,ctx.sourceCardId), p=player(s,ctx.controllerId), r=runtime(s), from=p.locationId;
  if (!isMedusaBellerophon(a,src.definitionId) || src.ownerPlayerId!==p.id || src.controllerPlayerId!==p.id ||
      p.servantCardId!=='servant.medusa' || p.status!=='active' || !from || phase(s)!=='action' ||
      src.zone!=='attack_area' || !active(s,src.instanceId) || r.cardState[src.instanceId]?.faceDown || r.preventEffects ||
      r.usedAbilities['bellerophon-commit:'+src.instanceId]===r.cardState[src.instanceId]?.playedAtSequence) return [];
  const enabled=getEnabledLocations(s.map,s.locationConfig), locked=lockedBattlefieldIdsForMovement(s,p.id);
  if (!enabled.some(l=>l.id===from)) return [];
  const options:Array<{id:string;label:string;location:LocationId;slots:number[]}>=[];
  for (const l of enabled) {
    const dest=l.id as LocationId, same=dest===from, field=isBattlefield(s,dest);
    if (isClosedBattlefield(s,dest) || (same&&!field)) continue;
    if (!same && (locked.has(from)||locked.has(dest)||movementLockedByPersistentRule(s,p.id)||rulerSealMovementLocked(s,p.id)||
        movementLockAt(s,from,p.id).blocksExit||movementLockAt(s,dest,p.id).blocksEntry||
        isMovementEdgeForbidden(s,p.id,from,dest)||!canOccupyLocation({
          map:s.map,config:s.locationConfig,locationId:dest,movingPlayerId:p.id,
          occupyingPlayerIds:s.players.filter(other=>other.status==='active'&&other.locationId===dest&&other.id!==p.id).map(other=>other.id),
          ...(s.ruleOverrides?{ruleOverrides:s.ruleOverrides}:{}),
        }))) continue;
    if (!field) {
      options.push({id:dest,label:l.displayName+'：仅移动',location:dest,slots:[]});
      continue;
    }
    const bonuses=l.terrainBonuses??[];
    for(let i=0;i<bonuses.length;i++)for(let j=i+1;j<bonuses.length;j++) {
      options.push({id:dest+':'+i+':'+j,label:l.displayName+'：地利 +'+bonuses[i]+' 与 +'+bonuses[j],location:dest,slots:[i,j]});
    }
  }
  return options;
}
function settleBellerophon(s:GameState,ctx:EffectContext,a:AuthoringAbility):void {
  const picks=ctx.selections[MEDUSA_BELLEROPHON_TARGET];
  const chosen=picks?.length===1 ? bellerophonOptions(s,ctx,a).find(o=>o.id===picks[0]) : undefined;
  if (!chosen) reject('illegal_target','Select a legal destination and exactly two distinct terrain slots at a battlefield');
  const r=runtime(s), p=player(s,ctx.controllerId), from=p.locationId, to=chosen.location;
  const sequence=r.cardState[ctx.sourceCardId]?.playedAtSequence;
  if (!Number.isSafeInteger(sequence)) reject('illegal_action','Bellerophon requires an actual face-up play');
  const preEntry=preEntryEngagedPlayerIds(s,from,to);
  const original=chosen.slots.length ? occupiedTerrainSlots(s,to) : [];
  r.usedAbilities['bellerophon-commit:'+ctx.sourceCardId]=sequence!;
  p.locationId=to;
  recordMovementForAbilityRuntime(s,p.id,from,to);
  if (chosen.slots.length) {
    normalizeTerrainState(s);
    const slots=occupiedTerrainSlots(s,to).map((owner,index)=>chosen.slots.includes(index)?p.id:owner===p.id?null:owner);
    const m=modeState(s);
    m.terrainAssignments[to]=slots;
    r.events.push({type:'bellerophon_terrain_claimed',playerId:p.id,sourceCardId:ctx.sourceCardId,abilityId:a.id,
      battlefieldId:to,details:{slots:JSON.stringify(chosen.slots),
        displaced:JSON.stringify(chosen.slots.flatMap(i=>original[i]&&original[i]!==p.id?[original[i]]:[]))}});
  }
  if (from!==to) processEvent(s,{id:nextId(s,'bellerophon-enter'),type:'after_controller_enters_location',
    playerId:p.id,locationId:to,locationChanged:true,preEntryEngagedPlayerIds:preEntry});
  if (chosen.slots.length) processEvent(s,{id:nextId(s,'bellerophon-deploy'),type:'after_player_deployed_to_battlefield',playerId:p.id,locationId:to});
}

const MEDUSA_EYES_CARD = 'servant.medusa.skill.sc-medusa-2';
const MEDUSA_EYES_ORIGINAL = 'sc-medusa-2.petrifying-mystic-eyes';
const MEDUSA_HISTORY_PREFIX = 'medusa-special-history:';
const MEDUSA_ARM_PREFIX = 'medusa-eyes-arm:';
const MEDUSA_SPECIAL = '特殊';
function tracksMedusaOriginalEyes(s: GameState): boolean {
  return runtime(s).pack.cards[MEDUSA_EYES_CARD]?.abilities.some(a =>
    a.id === MEDUSA_EYES_ORIGINAL && preBattleDefeatAttribute(a) === MEDUSA_SPECIAL) === true;
}
function medusaAttackEntries(s: GameState): Map<string, string> {
  const r = runtime(s);
  return new Map(s.cards.flatMap(c => c.zone === 'attack_area' && c.visibility.scope === 'public' &&
    r.cardState[c.instanceId]?.active === true && !r.cardState[c.instanceId]?.faceDown
    ? [[c.instanceId, c.controllerPlayerId] as const] : []));
}
function recordMedusaSpecialEntry(s: GameState, instanceId: string, controllerId: string): void {
  const c = s.cards.find(entry => entry.instanceId === instanceId), r = runtime(s), physical = r.cardState[instanceId];
  if (c?.zone !== 'attack_area' || c.controllerPlayerId !== controllerId || c.visibility.scope !== 'public' ||
      physical?.active !== true || physical.faceDown ||
      (!entersAttackArea(s, instanceId) && !physical.temporaryAttack)) return;
  const attrs = physical.attributeOverrides ?? physical.temporaryAttack?.attributes ?? definition(s, instanceId)?.cardFace.attributes;
  if (Array.isArray(attrs) && attrs.includes(MEDUSA_SPECIAL))
    r.usedAbilities[MEDUSA_HISTORY_PREFIX + controllerId] = s.round.roundNumber;
}
function medusaEyesArmKey(c: CardInstance): string {
  return MEDUSA_ARM_PREFIX + JSON.stringify([c.instanceId, c.controllerPlayerId]);
}
function armMedusaOriginalEyes(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  const c = card(s, ctx.sourceCardId), p = player(s, ctx.controllerId);
  if (c.definitionId !== MEDUSA_EYES_CARD || c.ownerPlayerId !== p.id || c.controllerPlayerId !== p.id ||
      p.servantCardId !== 'servant.medusa' || phase(s) !== 'action' ||
      c.zone !== 'attack_area' || !active(s, c.instanceId) || preBattleDefeatAttribute(a) !== MEDUSA_SPECIAL)
    reject('illegal_action', 'Original Mystic Eyes require Medusa’s own active attack');
  runtime(s).usedAbilities[medusaEyesArmKey(c)] = s.round.roundNumber;
}
function settleMedusaOriginalEyesAtBattleStart(s: GameState): void {
  if (!tracksMedusaOriginalEyes(s)) return;
  const r = runtime(s), round = s.round.roundNumber;
  for (const c of s.cards) {
    if (c.definitionId !== MEDUSA_EYES_CARD || r.usedAbilities[medusaEyesArmKey(c)] !== round) continue;
    delete r.usedAbilities[medusaEyesArmKey(c)];
    const p = player(s, c.controllerPlayerId), battlefieldId = p.locationId;
    if (c.ownerPlayerId !== p.id || p.servantCardId !== 'servant.medusa' || p.status !== 'active' ||
        !battlefieldId || !isBattlefield(s, battlefieldId) || isClosedBattlefield(s, battlefieldId) ||
        r.preventEffects) continue;
    const targetPlayerIds = s.players.filter(enemy => enemy.id !== p.id && enemy.status === 'active' &&
      enemy.locationId === battlefieldId && r.usedAbilities[MEDUSA_HISTORY_PREFIX + enemy.id] !== round &&
      !immuneToEffectDefeat(s, enemy.id, battlefieldId) && !isProtectedFromOpponentEffects(s, enemy.id, p.id))
      .map(enemy => enemy.id);
    if (targetPlayerIds.length) (r.pendingPreBattleDefeats ??= []).push({
      round, battlefieldId, controllerId: p.id, sourceCardId: c.instanceId,
      abilityId: MEDUSA_EYES_ORIGINAL, targetPlayerIds,
    });
  }
}

function playerHasRoundAttackWithAttribute(s: GameState, playerId: string, attribute: string): boolean {
  return s.cards.some((candidate) => {
    if (candidate.controllerPlayerId !== playerId) return false;
    const state = runtime(s).cardState[candidate.instanceId];
    if (state?.playedRound !== s.round.roundNumber) return false;
    const d = definition(s, candidate.instanceId);
    return classifyCardPlay(d).playKind === 'attack' && Array.isArray(d?.cardFace.attributes) && d.cardFace.attributes.includes(attribute);
  });
}

function stagePreBattleDefeat(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  if (!isAcceptedPreBattleDefeatAbility(a, 'compiled')) reject('resolution_failed', 'Unsupported pre-battle defeat semantic shape');
  const attribute = preBattleDefeatAttribute(a);
  const controller = player(s, ctx.controllerId);
  if (!attribute || controller.status !== 'active' || !controller.locationId || !isBattlefield(s, controller.locationId)) {
    reject('invalid_state', 'Pre-battle defeat requires an active controller at a battlefield');
  }
  const targetPlayerIds = s.players
    .filter((candidate) => candidate.status === 'active' && candidate.id !== ctx.controllerId && candidate.locationId === controller.locationId)
    .filter((candidate) => !playerHasRoundAttackWithAttribute(s, candidate.id, attribute))
    .map((candidate) => candidate.id);
  if (!targetPlayerIds.length) return;
  const ledger = runtime(s).pendingPreBattleDefeats ??= [];
  const existing = ledger.find((entry) => entry.round === s.round.roundNumber && entry.battlefieldId === controller.locationId &&
    entry.controllerId === ctx.controllerId && entry.sourceCardId === ctx.sourceCardId && entry.abilityId === ctx.abilityId);
  if (existing) {
    existing.targetPlayerIds = [...new Set([...existing.targetPlayerIds, ...targetPlayerIds])];
    return;
  }
  ledger.push({
    round: s.round.roundNumber, battlefieldId: controller.locationId, controllerId: ctx.controllerId,
    sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, targetPlayerIds,
  });
}

function settleBattleLossVpWinnerReward(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  if (!isAcceptedBattleLossVpWinnerRewardAbility(a, 'compiled')) {
    reject('resolution_failed', 'Unsupported battle-loss VP winner-reward semantic shape');
  }
  const amounts = battleLossVpWinnerRewardAmounts(a);
  const facts = trustedBattleLossVpWinnerRewardFacts(s, ctx.controllerId, ctx.event);
  if (!amounts || !facts) reject('invalid_event', 'Battle-loss VP winner reward requires trusted same-battle result provenance');

  const r = runtime(s);
  if (r.preventEffects) {
    r.events.push({ type: 'effect_prevented', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId });
    return;
  }

  const controller = player(s, ctx.controllerId);
  if (!Number.isSafeInteger(controller.vp) || controller.vp < 0) reject('invalid_state', 'Controller VP must be a nonnegative safe integer');
  const controllerBefore = controller.vp;
  const controllerAfter = Math.max(0, controllerBefore - amounts.lossAmount);
  const actualLoss = controllerBefore - controllerAfter;

  const winnerBalances = facts.winnerPlayerIds.map((winnerPlayerId) => {
    const winner = player(s, winnerPlayerId);
    if (!Number.isSafeInteger(winner.vp) || winner.vp < 0) reject('invalid_state', 'Winner VP must be a nonnegative safe integer');
    const after = actualLoss > 0 ? winner.vp + amounts.winnerRewardAmount : winner.vp;
    if (!Number.isSafeInteger(after)) reject('invalid_state', 'Winner VP reward would exceed safe integer range');
    return { winner, before: winner.vp, after };
  });

  controller.vp = controllerAfter;
  r.events.push({
    type: 'victory_points_adjusted', playerId: controller.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
    resource: 'victory_points', delta: actualLoss === 0 ? 0 : -actualLoss, requestedDelta: -amounts.lossAmount, before: controllerBefore, after: controllerAfter,
    triggerEventId: ctx.event!.id, battlePhaseResolutionId: facts.battlePhaseResolutionId, battleId: facts.battleId,
    battlefieldId: facts.battlefieldId, resultId: facts.resultId,
  });
  if (actualLoss === 0) return;

  for (const { winner, before, after } of winnerBalances) {
    winner.vp = after;
    r.events.push({
      type: 'victory_points_adjusted', playerId: winner.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
      resource: 'victory_points', delta: amounts.winnerRewardAmount, requestedDelta: amounts.winnerRewardAmount,
      before, after, triggerEventId: ctx.event!.id, battlePhaseResolutionId: facts.battlePhaseResolutionId,
      battleId: facts.battleId, battlefieldId: facts.battlefieldId, resultId: facts.resultId,
    });
  }
}

function settleControllerDefeatedVpReward(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  if (!isAcceptedControllerDefeatedVpRewardAbility(a, 'compiled')) {
    reject('resolution_failed', 'Unsupported controller-defeated VP reward semantic shape');
  }
  const amount = controllerDefeatedVpRewardAmount(a);
  const facts = trustedControllerDefeatedFacts(s, ctx.controllerId, ctx.event);
  if (!amount || !facts) reject('invalid_event', 'Controller-defeated VP reward requires trusted actual-defeat provenance');

  const r = runtime(s);
  if (r.preventEffects) {
    r.events.push({ type: 'effect_prevented', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId });
    return;
  }

  const controller = player(s, ctx.controllerId);
  if (!Number.isSafeInteger(controller.vp) || controller.vp < 0) reject('invalid_state', 'Controller VP must be a nonnegative safe integer');
  const before = controller.vp;
  const after = before + amount;
  if (!Number.isSafeInteger(after)) reject('invalid_state', 'Controller VP reward would exceed safe integer range');

  controller.vp = after;
  r.events.push({
    type: 'victory_points_adjusted', playerId: controller.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
    resource: 'victory_points', delta: amount, requestedDelta: amount, before, after,
    triggerEventId: ctx.event!.id, battlePhaseResolutionId: facts.battlePhaseResolutionId, battleId: facts.battleId,
    battlefieldId: facts.battlefieldId, resultId: facts.resultId,
  });
}

function checkFormulaTriggers(s: GameState): void {
  for (const t of collectTriggeredAbilities(s, { id: 'formula-check', type: 'when_formula_condition_met' })) {
    if (runtime(s).revealedServants.includes(t.controllerId)) continue;
    executeAbility(s, context(s, t.cardInstanceId, t.abilityId));
  }
}
function canMoveEncounteredOpponent(s: GameState, controllerId: string, target: GameState['players'][number]): boolean {
  const destination = player(s, controllerId).locationId;
  if (!destination || !target.locationId || !isBattlefield(s, destination) || destination === target.locationId) return false;
  const closed = (s as GameState & { modeState?: { closedLocations?: string[] } }).modeState?.closedLocations;
  if (closed?.includes(destination) || isProtectedFromOpponentEffects(s, target.id, controllerId) ||
      movementLockedByPersistentRule(s, target.id) || rulerSealMovementLocked(s, target.id) ||
      isMovementEdgeForbidden(s, target.id, target.locationId, destination) ||
      movementLockAt(s, destination, target.id).blocksEntry || movementLockAt(s, target.locationId, target.id).blocksExit) return false;
  return canOccupyLocation({ map: s.map, config: s.locationConfig, locationId: destination,
    movingPlayerId: target.id, occupyingPlayerIds: s.players.filter(candidate =>
      candidate.id !== target.id && candidate.status === 'active' && candidate.locationId === destination).map(candidate => candidate.id),
    ...(s.ruleOverrides ? { ruleOverrides: s.ruleOverrides } : {}) });
}

/** Executes one validated effect; continuation and choices are managed by executeEffects. Server-only. */


function recordDirectEffectDefeat(s: GameState, ctx: EffectContext, battlefieldId: LocationId, targetPlayerIds: string[]): void {
  if (!targetPlayerIds.length) return;
  const r = runtime(s);
  const ordinal = (r.effectDefeats ??= []).push({
    round: s.round.roundNumber,
    battlefieldId,
    controllerId: ctx.controllerId,
    sourceCardId: ctx.sourceCardId,
    sourceDefinitionId: card(s, ctx.sourceCardId).definitionId,
    abilityId: ctx.abilityId,
    targetPlayerIds,
  });
  for (const id of targetPlayerIds) {
    if (r.responseWindows.some(window => window.controllerId === id && isCarmillaBloodbathWindow(window))) continue;
    const offer = buildCarmillaBloodbathWindow(s, id, ordinal);
    if (offer) r.responseWindows.push(offer);
  }
}

export function resolveEffect(s: GameState, ctx: EffectContext, effect: RuleNode): void {
  const before = tracksMedusaOriginalEyes(s) ? medusaAttackEntries(s) : undefined;
  resolveEffectMutable(s, ctx, effect);
  if (before) for (const [instanceId, controllerId] of medusaAttackEntries(s)) {
    if (before.get(instanceId) !== controllerId) recordMedusaSpecialEntry(s, instanceId, controllerId);
  }
}
function resolveEffectMutable(s: GameState, ctx: EffectContext, effect: RuleNode): void {
  const p = player(s, ctx.controllerId); const r = runtime(s); const a = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
  const unpreventable = a.ruleModifiers.some(m => m.rule === 'effect_prevention' && m.operation === 'ignore' && node(m.priority).tier === 'explicit_exception');
  if (a.id === HILDR_RECALL_ABILITY) {
    const zone = hildrZone(ctx.selections[HILDR_ZONE]?.[0]);
    const selected = zone ? ctx.selections[hildrTargetId(zone)] : undefined;
    const id = selected?.[0];
    if (!isHildrRecallAbility(a) || !zone || !id || selected?.length !== 1 || r.preventEffects) reject('illegal_target', 'No legal Commander recall is selected');
    if (effect.type === 'close_source_card') {
      if (!hildrRecallOptions(s, ctx.controllerId, ctx.sourceCardId, zone).includes(id)) reject('illegal_target', 'Hildr or its selected Commander is no longer eligible');
      closeOwnAttack(s, ctx.controllerId, ctx.sourceCardId);
      ctx.sourceCloseApplied = true;
      return;
    }
    if (effect.type !== 'move_card' || effect.target !== hildrTargetId(zone) || node(effect.to).zone !== 'hand' || !ctx.sourceCloseApplied ||
        !isHildrRecallPhysicalTarget(s, ctx.controllerId, ctx.sourceCardId, zone, id)) reject('illegal_target', 'Hildr recall target changed while closing');
    moveCard(s, id, 'hand');
    return;
  }
  if (r.preventEffects && !unpreventable) { r.events.push({ type: 'effect_prevented', playerId: p.id }); return; }
  switch (effect.type) {
    case BATTLE_LUCK_CLOSE_DRAW_PLAY_EFFECT:
      if (!isAcceptedBattleLuckCloseDrawPlayAbility(a)) reject('unsupported', 'Unsupported battle close/refund/draw/immediate-play effect');
      startBattleCloseDrawPlay(s, ctx);
      break;
    case SOURCE_PLAY_VP_LOSS: {
      const event = ctx.event;
      const count = r.cardPlayCountByInstance?.[ctx.sourceCardId];
      if (!isSourcePlayVpLossAbility(a) || event?.type !== 'on_card_played' ||
          event.sourceCardId !== ctx.sourceCardId || event.playerId !== p.id ||
          !active(s, ctx.sourceCardId) || !count || !Number.isSafeInteger(count)) {
        reject('invalid_event', 'Physical play-count loss requires its own completed face-up play');
      }
      const before = p.vp;
      p.vp = Math.max(0, before - count);
      r.events.push({ type: 'victory_points_adjusted', playerId: p.id, sourceCardId: ctx.sourceCardId,
        abilityId: a.id, resource: 'victory_points', before, after: p.vp, delta: p.vp - before });
      break;
    }
    case TEMPORARY_SERVANT_CONCEALMENT:
      if (!isTemporaryConcealmentAbility(a) || !active(s, ctx.sourceCardId)) reject('unsupported', 'Unsupported temporary concealment');
      concealServantForRound(s, p.id);
      r.events.push({ type: 'servant_true_name_temporarily_hidden', playerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: a.id });
      break;
    case 'hide_servant_true_name':
      r.revealedServants = r.revealedServants.filter(id => id !== p.id);
      clearTemporaryServantConcealmentPrior(s, p.id);
      r.events.push({ type: 'servant_true_name_hidden', playerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: a.id });
      break;
    case 'activate_source_skill_and_gain_first_activation_round_vp': {
      if (!hasFirstActivationRoundInitializer(definition(s, ctx.sourceCardId))) reject('unsupported', 'Source has no native first activation initializer');
      const source = card(s, ctx.sourceCardId);
      if (source.controllerPlayerId !== p.id || !['skill', 'field', 'attack_area'].includes(source.zone)) {
        reject('invalid_target', 'Source skill must be controlled by controller in skill or attack_area');
      }
      const wasActive = active(s, ctx.sourceCardId);
      if (source.zone !== 'attack_area') {
        moveCard(s, ctx.sourceCardId, 'attack_area');
      }
      source.visibility = { scope: 'public' };
      const physical = r.cardState[ctx.sourceCardId] ??= { active: false, faceDown: false, playedRound: s.round.roundNumber };
      physical.active = true; physical.faceDown = false;
      if (!wasActive) { physical.playedRound = s.round.roundNumber; physical.paidManaOnPlay = 0; }
      const capturedX = recordFirstActivationRound(s, ctx.sourceCardId)!;
      const before = p.vp;
      const gainedVp = isLocationResourceGainForbidden(s, p.id, 'vp') ? 0 : capturedX;
      p.vp += gainedVp;
      r.events.push({
        type: 'victory_points_adjusted',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: a.id,
        resource: 'victory_points',
        before,
        after: p.vp,
        delta: gainedVp,
      });
      break;
    }
    case REVEAL_SELECTED_HAND_FOR_PRINTED_POWER: {
      if (!isAcceptedSelectedHandPowerAbility(a) || !active(s, ctx.sourceCardId)) {
        reject('unsupported', 'Unsupported selected hand reveal and printed power ability');
      }
      if (card(s, ctx.sourceCardId).controllerPlayerId !== ctx.controllerId) {
        reject('invalid_target', 'Source card is no longer controlled by the selecting player');
      }
      const selectedIds = ctx.selections[str(effect.targetRef)];
      if (!selectedIds || selectedIds.length > 3 || new Set(selectedIds).size !== selectedIds.length) {
        reject('invalid_target', 'Invalid selected hand cards');
      }
      const selected = selectedIds.map(id => card(s, id));
      if (selected.some(entry => entry.zone !== 'hand' || entry.ownerPlayerId !== p.id || entry.controllerPlayerId !== p.id)) {
        reject('invalid_target', 'Selected card is no longer in the controller hand');
      }
      const powers = selected.map(entry => printedCardPower(s, entry.instanceId).value);
      if (selected.length === 0) break;
      const amount = powers.length === 3 && powers.every(power => power === 3)
        ? 15 : powers.reduce((sum, power) => sum + power, 0);
      installCreatedPowerModifier(s, ctx, {
        modifier: { type: 'power_bonus', operation: 'add', scope: { subject: 'source_card' }, duration: 'this_round', amount },
      });
      r.events.push({
        type: 'hands_revealed', playerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
        details: { round: String(s.round.roundNumber), cards: JSON.stringify(selected.map(entry => ({
          cardId: entry.instanceId, definitionId: entry.definitionId, controllerPlayerId: entry.controllerPlayerId,
          ownerPlayerId: entry.ownerPlayerId, name: definition(s, entry.instanceId)?.name ?? entry.definitionId,
        }))) },
      });
      break;
    }
    case REVEAL_HAND_ROUND_POWER_EFFECT: {
      if (!isAcceptedRevealHandRoundPowerAbility(a) || !isRevealHandRoundPowerEffect(effect) || !active(s, ctx.sourceCardId)) {
        reject('unsupported', 'Unsupported hand reveal and printed power ability');
      }
      const hand = s.cards.filter(card => card.zone === 'hand' && card.controllerPlayerId === p.id);
      const qualifying = hand.filter(entry => {
        try { return printedCardPower(s, entry.instanceId).value >= Number(effect.minBasePower); }
        catch (error) { if (error instanceof RuleRejection) return false; throw error; }
      });
      r.events.push({
        type: 'hands_revealed', playerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
        details: { round: String(s.round.roundNumber), cards: JSON.stringify(hand.map(entry => ({
          cardId: entry.instanceId, definitionId: entry.definitionId, controllerPlayerId: entry.controllerPlayerId,
          ownerPlayerId: entry.ownerPlayerId, name: definition(s, entry.instanceId)?.name ?? entry.definitionId,
        }))) },
      });
      const amount = Math.min(Number(effect.max), qualifying.length * Number(effect.perCard));
      if (amount > 0) {
        installCreatedPowerModifier(s, ctx, {
          modifier: { type: 'power_bonus', operation: 'add', aggregate: 'total', scope: { subject: 'controller' },
            duration: 'this_round', sourceMustRemainActive: true, amount },
        });
      }
      break;
    }
    case 'copy_temporary_attack': {
      const selected=ctx.selections[str(effect.target)]??[];
      if(selected.length!==1)reject('illegal_target','Copy requires exactly one actually played attack');
      const original=card(s,selected[0]!);
      const copySource=temporaryCopySource(s,p.id,ctx.sourceCardId,original.instanceId);
      if(!copySource)reject('illegal_target','Copy requires a proven automatically executable canonical attack');
      const {index:copiedPlayIndex,definition:printed}=copySource;
      const id=nextId(s,'temporary-attack');
      s.cards.push({instanceId:id,definitionId:printed.id,ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'attack_area',visibility:{scope:'public'},generatedBy:ctx.sourceCardId});
      r.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber,paidManaOnPlay:0,temporaryAttack:{version:2,sourceCardId:ctx.sourceCardId,sourceDefinitionId:card(s,ctx.sourceCardId).definitionId,creatorPlayerId:p.id,abilityId:ctx.abilityId,createdRound:s.round.roundNumber,basePower:typeof printed.cardFace.basePower==='number'?printed.cardFace.basePower:0,attributes:structuredClone((printed.cardFace.attributes??[]) as string[]),basic:printed.cardType==='basic_attack',copiedFrom:original.instanceId,copiedPlayIndex}};
      recordFirstActivationRound(s, id);
      // A copied printed formula must be consumable before this transaction is published.
      // Printed power alone applies the user-approved missing-initializer default; invalid formulas still reject atomically.
      calculateCardPower(s, id);
      break;
    }
    case 'create_temporary_attack': {

      if (!Number.isSafeInteger(effect.count) || Number(effect.count)<1 || Number(effect.count)>20 || !Number.isSafeInteger(effect.basePower) || Number(effect.basePower)<0 || Number(effect.basePower)>100 || !['力量','迅捷','魔术','特殊'].includes(str(effect.attribute)) || typeof effect.basic!=='boolean') reject('invalid_state','Invalid temporary attack specification');
      const requestedCardId = str(effect.cardId);
      const isResidual = effect.residual === true;
      const template = requestedCardId
        ? r.pack.cards[requestedCardId]
        : Object.values(r.pack.cards).find(d=>d.cardType==='basic_attack' && d.abilities.length===0);
      if(!template)reject('invalid_state','Canonical attack template unavailable');
      for(let i=0;i<Number(effect.count);i++){
        const id=nextId(s,'temporary-attack');
        s.cards.push({instanceId:id,definitionId:template.id,ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'attack_area',visibility:{scope:'public'},generatedBy:ctx.sourceCardId});
        r.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber,paidManaOnPlay:0,...(isResidual?{residual:true}:{}),temporaryAttack:{version:1,sourceCardId:ctx.sourceCardId,sourceDefinitionId:card(s,ctx.sourceCardId).definitionId,creatorPlayerId:p.id,abilityId:ctx.abilityId,createdRound:s.round.roundNumber,basePower:Number(effect.basePower),attributes:[str(effect.attribute)],basic:effect.basic,...(isResidual?{residual:true}:{}),...(requestedCardId?{templateDefinitionId:requestedCardId}:{})}};
      recordFirstActivationRound(s, id);
      }
      break;
    }
    case 'kotarou_offer_stratagem':
    case SAME_BATTLEFIELD_TURN_ORDER_ATTACK_EFFECT:
      startBattlefieldAttackOffer(s, ctx, abilityDefinition(s, ctx.sourceCardId, ctx.abilityId));
      break;
    case JOINT_OTHER_ATTACK_MODIFIER_EFFECT:
    case CARD_PLAY_COMMAND_SEAL_COST_EFFECT: {
      const ability = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
      const accepted = effect.type === JOINT_OTHER_ATTACK_MODIFIER_EFFECT ? isAcceptedJointOtherAttackModifierAbility : isAcceptedCardPlayCommandSealCostAbility;
      if (!accepted(ability)) reject('unsupported', 'Unsupported card-play cost or power shape');
      break;
    }
    case SABER_ARM_WIN:
    case SABER_DECLARE_WIN: {
      const source=card(s,ctx.sourceCardId);
      if (!isSaberExcaliburVictoryRoute(a,source.definitionId,effect.type) ||
          source.ownerPlayerId!==p.id || source.controllerPlayerId!==p.id ||
          p.servantCardId!=='servant.saber' || !active(s,source.instanceId) ||
          r.cardState[source.instanceId]?.faceDown) break;
      if (s.round.roundNumber!==11 || phase(s)!=='combat' || !p.locationId || !isBattlefield(s,p.locationId)) break;
      const store=modeState(s);
      if (effect.type===SABER_ARM_WIN) {
        if (!ctx.event) store.saberExcaliburDeclaration={playerId:p.id,sourceCardId:source.instanceId,battlefieldId:p.locationId,round:11};
      } else {
        const result=trustedBattleOutcome(s,ctx.event,p.id,'win');
        const declaration=node(store.saberExcaliburDeclaration);
        if (result?.battlePhaseResolutionId==='battle-phase:11' && declaration.round===11 &&
            declaration.playerId===p.id && declaration.sourceCardId===source.instanceId &&
            declaration.battlefieldId===result.battlefieldId && !store.saberExcaliburVictory) {
          store.saberExcaliburVictory={...declaration,resultId:result.resultId};
        }
      }
      break;
    }
    case ROBIN_BOW_EFFECT: {
      const source = card(s,ctx.sourceCardId);
      const battlefield = p.locationId;
      if (!isRobinPoisonBow(a,source.definitionId) || phase(s)!=='combat' || !battlefield || !isBattlefield(s,battlefield) ||
          isClosedBattlefield(s,battlefield) || ctx.event || source.controllerPlayerId!==p.id ||
          !active(s,source.instanceId) || r.cardState[source.instanceId]?.faceDown) {
        reject('illegal_action','Robin Poison Bow requires its active source in battle');
      }
      const engaged=s.players.filter(q=>q.status==='active' && q.id!==p.id && q.locationId===battlefield &&
        !isProtectedFromOpponentEffects(s,q.id,p.id));
      const round=s.round.roundNumber;
      const poisoned=new Set<string>();
      for (const item of liveOngoing(s)) {
        if (item.abilityId!==ROBIN_BOW_POISON || item.sourceMustRemainActive!==false ||
            item.expiresAtRound!==item.startRound+2 || item.startRound>round) continue;
        const origin=s.cards.find(c=>c.instanceId===item.sourceCardId);
        if (origin?.definitionId!==ROBIN_BOW_CARD ||
            !definition(s,origin.instanceId)?.abilities.some(x=>isRobinPoisonBow(x,origin.definitionId))) continue;
        for (const modifier of item.ruleModifiers) {
          if (modifier.definition.rule!==ROBIN_BOW_EFFECT) continue;
          const ids=modifier.definition.targetPlayerIds;
          if (Array.isArray(ids)) for (const id of ids) if (typeof id==='string') poisoned.add(id);
        }
      }
      recordDirectEffectDefeat(s,ctx,battlefield,engaged.filter(q=>poisoned.has(q.id)&&!immuneToEffectDefeat(s,q.id,battlefield)).map(q=>q.id));
      if (engaged.length) r.ongoingEffects.push({
        id:nextId(s,'robin-poison'),sourceCardId:source.instanceId,abilityId:a.id,controllerId:p.id,
        starts:'immediate',duration:'next_round',startRound:round,expiresAtRound:round+2,cleanup:'',
        sourceMustRemainActive:false,publicZones:[],
        ruleModifiers:[{controllerId:p.id,sourceCardId:source.instanceId,
          definition:{rule:ROBIN_BOW_EFFECT,targetPlayerIds:engaged.map(q=>q.id)}}],
      });
      break;
    }
    case 'apply_player_status': {
      const id = str(effect.statusId);
      if (id !== 'poisoned' || !['until_end_of_this_round','until_end_of_next_round'].includes(str(effect.duration))) {
        reject('unsupported', 'Unsupported named player status duration');
      }
      for (const targetPlayerId of new Set(referencedPlayerIds(s, ctx, effect))) {
        if (isProtectedFromOpponentEffects(s, targetPlayerId, p.id)) continue;
        installStatus(s, { id, controllerId: p.id, targetPlayerId, sourceCardId: ctx.sourceCardId,
          sourceAbilityId: a.id, duration: 'rounds', rounds: effect.duration === 'until_end_of_next_round' ? 2 : 1 });
      }
      break;
    }
    case DEFEAT_ALL_ENGAGED_OPPONENTS_EFFECT:
    case 'apply_defeat_status': {
      const battlefieldId = p.locationId;
      if (!battlefieldId || !isBattlefield(s, battlefieldId)) reject('invalid_state', 'Effect defeat requires a battlefield');
      if (a.targets.some(target => target.id === effect.targetRef && target.selector === 'battle_participants_at_current_battlefield') &&
          isClosedBattlefield(s, battlefieldId)) {
        reject('invalid_state', 'Participant defeat requires an open battlefield');
      }
      const allEngaged = effect.type === DEFEAT_ALL_ENGAGED_OPPONENTS_EFFECT;
      if (allEngaged && !isAcceptedDefeatAllEngagedOpponentsAbility(abilityDefinition(s, ctx.sourceCardId, ctx.abilityId))) {
        reject('unsupported', 'Unsupported engaged-opponent defeat shape');
      }
      const ids = allEngaged
        ? s.players.filter(other => other.id !== p.id && other.status === 'active' && sameBattlefield(s, battlefieldId, other.locationId)).map(other => other.id)
        : [...new Set(referencedPlayerIds(s, ctx, effect))].filter(id => effect.includeController === true || id !== p.id);


      if (ids.some(id => player(s, id).status !== 'active' || player(s, id).locationId !== battlefieldId)) {
        reject('illegal_target', 'Defeat target left the battlefield');
      }
      const targetPlayerIds = ids.filter(id => !immuneToEffectDefeat(s, id, battlefieldId) && !isProtectedFromEffectContext(s,ctx,id));
      recordDirectEffectDefeat(s, ctx, battlefieldId, targetPlayerIds);
      break;
    }
    case MEDUSA_BELLEROPHON_EFFECT: { settleBellerophon(s,ctx,a); break; }
    case 'defeat_player': {
      if (a.id === MEDUSA_EYES_ORIGINAL) armMedusaOriginalEyes(s, ctx, a);
      else stagePreBattleDefeat(s, ctx, a);
      break;
    }
    case 'defeat_highest_power_opponents': {
      if (!isPresenceConcealmentAssassinationSemantic(a)) reject('resolution_failed', 'Unsupported Presence Concealment semantic shape');
      const event = ctx.event;
      const snapshot = trustedBattlePowerSnapshot(event);
      if (!event || event.type !== 'after_battle_power_calculated' || !event.resultId || !event.battlefieldId || !snapshot) {
        reject('invalid_event', 'Presence Concealment requires trusted pre-scoring battle identity and Power facts');
      }
      const targetPlayerIds = highestPowerOpponents(event, ctx.controllerId);
      const pending = r.pendingPresenceConcealmentDefeats ??= [];
      if (!pending.some((entry) => entry.triggerEventId === event.id && entry.sourceCardId === ctx.sourceCardId && entry.abilityId === ctx.abilityId)) {
        pending.push({
          controllerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, triggerEventId: event.id,
          resultId: event.resultId, battlefieldId: event.battlefieldId, participantIds: snapshot.participantIds, participantPowers: snapshot.powers, targetPlayerIds,
        });
        for (const id of targetPlayerIds) {
          if (r.responseWindows.some(window=>window.controllerId===id && isCarmillaBloodbathWindow(window))) continue;
          const offer=buildCarmillaBloodbathWindow(s,id,pending.length,event.resultId);
          if (offer) {
            rememberCarmillaPresenceWitness(s,offer);
            r.responseWindows.push(offer);
          }
        }
      }
      break;
    }
    case 'claim_and_discard_location_events': {
      const placements = s.eventPlacements.filter(e => e.locationId === p.locationId);
      if (placements.some(e => !Number.isSafeInteger(e.victoryPoints))) reject('missing_event_vp', 'Content layer must supply every event printed VP');
      const total = placements.reduce((sum, e) => sum + e.victoryPoints!, 0);
      p.vp = Math.max(0, p.vp + total);
      r.calculations.push({ controllerId: p.id, lines: [{ label: '当前战场事件牌战果合计', value: total }] });
      s.eventDiscardPile = [...(s.eventDiscardPile ?? []), ...placements];
      s.eventPlacements = s.eventPlacements.filter(e => e.locationId !== p.locationId);
      break;
    }
    case 'move_source_event': {
      if (!ctx.eventSource || ctx.eventSource.ruleInstanceId !== ctx.sourceCardId) reject('invalid_event', 'move_source_event requires an event-rule source');
      const to = node(effect.to);
      const destination = str(to.zone) as EventRuleZone;
      const token = listEventRuleCandidates(s, r.pack, ['event_battlefield'])
        .find((candidate) => candidate.ruleInstanceId === ctx.eventSource!.ruleInstanceId)?.token;
      if (!token) reject('invalid_event', 'Event-rule source placement is no longer active');
      let locationId = str(to.locationId);
      const locationRef = str(to.locationRef);
      if (locationRef) locationId = ctx.selections[locationRef]?.[0] ?? '';
      if (!locationId && str(to.location) === 'controller') locationId = player(s, ctx.controllerId).locationId ?? '';
      moveEventRuleCandidate(s, r.pack, token, destination, {
        ...(locationId ? { locationId } : {}),
        ...(['self', 'controller'].includes(str(to.controller)) ? { ruleControllerPlayerId: ctx.controllerId } : {}),
        ...(['public', 'hidden_until_trigger'].includes(str(to.visibility)) ? { visibility: str(to.visibility) as 'public' | 'hidden_until_trigger' } : {}),
      });
      break;
    }
    case 'move_event_card': {
      const selected = ctx.selections[str(effect.target)] ?? [];
      if (!selected.length) reject('invalid_target', 'move_event_card requires one or more selected events');
      const to = node(effect.to);
      const destination = str(to.zone) as EventRuleZone;
      let locationId = str(to.locationId);
      const locationRef = str(to.locationRef);
      if (locationRef) locationId = ctx.selections[locationRef]?.[0] ?? '';
      if (!locationId && str(to.location) === 'controller') locationId = player(s, ctx.controllerId).locationId ?? '';
      const assignController = ['self', 'controller'].includes(str(to.controller));
      moveEventRuleCandidates(s, r.pack, selected, destination, {
        ...(locationId ? { locationId } : {}),
        ...(assignController ? { ruleControllerPlayerId: ctx.controllerId } : {}),
        ...(['public', 'hidden_until_trigger'].includes(str(to.visibility)) ? { visibility: str(to.visibility) as 'public' | 'hidden_until_trigger' } : {}),
      });
      break;
    }
    case 'return_card_by_definition': resolveControllerMasterSkillDefinitionReturn(s, ctx, effect); break;
    case 'molay_pilgrimage_close': {
      if (a.id!=='sc-molay-1.pre-combat-close' || card(s,ctx.sourceCardId).definitionId!==MOLAY_PILGRIMAGE ||
          phase(s)!=='combat' || ctx.event?.type!=='controller_combat_action_window') break;
      const candidates=molayCloseOptions(s,ctx);
      if (!candidates.length) break;
      if (candidates.length===1) {
        const id=candidates[0]!;
        if (card(s,id).definitionId===MOLAY_OUTER_LIFE && card(s,id).generatedBy) dissolveMolayOuterLife(s,id);
        else closeOwnAttack(s,p.id,id);
        break;
      }
      r.pendingDecision={id:nextId(s,'molay-close'),controllerId:p.id,context:ctx,
        target:{id:MOLAY_CLOSE_TARGET,type:'card_instance',count:{min:1,max:1}},candidates,min:1,max:1,remainingEffects:[]};
      break;
    }
    case 'molay_special_penalty': {
      if (a.id!=='sc-molay-1.special-penalty' || card(s,ctx.sourceCardId).definitionId!==MOLAY_PILGRIMAGE ||
          !active(s,ctx.sourceCardId) || !isBattlefield(s,p.locationId)) break;
      const participants=[p.id,...(selectorPlayerIds(s,ctx,'engaged_opponents')??[])];
      const totals=r.roundTotalPowerAdjustments;
      if (totals.round!==s.round.roundNumber) reject('invalid_state','Round power adjustment ledger is stale');
      for (const id of participants) {
        if (isProtectedFromOpponentEffects(s,id,p.id)) continue;
        if (s.cards.some(c=>c.controllerPlayerId===id && c.zone==='attack_area' && active(s,c.instanceId) &&
            !r.cardState[c.instanceId]?.faceDown && !isBattleCloseDrawPlayLuck(c) &&
            getEffectiveCardAttributes(s,c.instanceId).includes('特殊'))) totals.byPlayer[id]=(totals.byPlayer[id]??0)-5;
      }
      break;
    }
    case 'molay_friday_after_loss': {
      const source=card(s,ctx.sourceCardId);
      if (a.id!=='sc-molay-2.friday-defeat' || source.definitionId!==MOLAY_FRIDAY || source.zone!=='skill' ||
          !molayIsForeigner(s,p.id) || !trustedBattleOutcome(s,ctx.event,p.id,'lose')) break;
      moveCard(s,source.instanceId,'attack_area');
      r.cardState[source.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,playedAtSequence:++r.sequence};
      recordFirstActivationRound(s,source.instanceId);
      recordCardExposure(s,source.instanceId,'public',[],true);
      reveal(s,p.id);
      break;
    }
    case 'molay_friday_preparation': {
      const source=card(s,ctx.sourceCardId);
      const key=molayMark('molay-preparation',source.instanceId);
      if (a.id!=='sc-molay-2.preparation' || source.definitionId!==MOLAY_FRIDAY ||
          phase(s)!=='preparation' || ctx.event?.type!=='phase_changed' || !molayFridayActive(s,p.id) ||
          r.usedAbilities[key]===s.round.roundNumber) break;
      r.usedAbilities[key]=s.round.roundNumber;
      const start=s.round.startingSeat ?? 1;
      const ordered=s.players.filter(p=>p.status==='active').sort((x,y)=>Number(x.seat<start)-Number(y.seat<start)||x.seat-y.seat);
      for (const target of ordered.slice(0,2)) createMolayOuterLife(s,source,target.id);
      break;
    }
    case 'molay_tempt_location': {
      const source=card(s,ctx.sourceCardId);
      if (a.id!=='sc-molay-3.temptation' || source.definitionId!==MOLAY_ORDINATION ||
          !active(s,source.instanceId) || !isBattlefield(s,p.locationId)) break;
      for (const target of s.players) {
        if (target.status!=='active' || target.locationId!==p.locationId || isProtectedFromOpponentEffects(s,target.id,p.id)) continue;
        r.usedAbilities[molayMark('molay-tempted',source.instanceId,target.id)]=s.round.roundNumber+1;
        r.events.push({type:'molay_player_tempted',playerId:target.id,controllerId:p.id,sourceCardId:source.instanceId,abilityId:a.id});
      }
      break;
    }
    case 'ryouma_matched_batch_offer': {
      const candidates = ryoumaExtraPlayOptions(s,ctx);
      if (!candidates.length) break;
      r.pendingDecision = {id:nextId(s,'ryouma-extra-play'),controllerId:p.id,
        target:{id:RYOUMA_EXTRA_PLAY,type:'card_instance',count:{min:0,max:1}},candidates,min:0,max:1,context:ctx,remainingEffects:[]};
      break;
    }
    case 'ryouma_blade_agility_bonus': {
      if (a.id!==RYOUMA_BLADE_BONUS || !exactRyoumaSource(s,ctx.sourceCardId,a.id) || !active(s,ctx.sourceCardId)) break;
      const sourceSequence = r.cardState[ctx.sourceCardId]?.playedAtSequence;
      const matching = ryoumaBatchMatches(s,ctx,'迅捷',true).filter(id=>
        (r.cardState[id]?.playedAtSequence ?? 0) > (sourceSequence ?? 0));
      if (matching.length) {
        for(const id of matching) r.usedAbilities[ryoumaBladePowerKey(s,id)] = s.round.roundNumber;
        r.usedAbilities[ryoumaBladeUsedKey(ctx.sourceCardId)] = s.round.roundNumber;
      }
      break;
    }
    case 'ryouma_discard_strength_for_power': {
      const candidates = ryoumaDiscardOptions(s,p.id);
      if (!candidates.length) break;
      const decision:PendingDecision = {id:nextId(s,'ryouma-discard'),controllerId:p.id,
        target:{id:RYOUMA_DRAGON_DISCARD,type:'card_instance',count:{min:0,max:candidates.length}},candidates,min:0,max:candidates.length,
        context:{...ctx,variables:{round:s.round.roundNumber},selections:{}},remainingEffects:[]};
      if (!validRyoumaDiscard(s,decision)) reject('resolution_failed','Dragon Wrath discard continuation is unavailable');
      r.pendingDecision = decision;
      break;
    }
    case 'draw_cards': {
      const count = numeric(s, ctx, effect.count);
      if (!Number.isSafeInteger(count) || count < 0) reject('invalid_count', 'Invalid draw count');
      if (effect.targetRef) {
        const ref = str(effect.targetRef);
        const targetIds = resolveDrawTargetPlayerIds(s, ctx, a, effect, ref);
        for (const targetId of targetIds) {
          if (player(s, targetId).status !== 'active' || isProtectedFromThisSkillUse(ctx, targetId)) continue;
          drawCardsWithAutomaticRecycle(s, ctx, count, [], undefined, targetId);
        }
      } else {
        drawCardsWithAutomaticRecycle(s, ctx, count, []);
      }
      break;
    }
    case 'draw_restricted_play_pool': {
      const count = numeric(s, ctx, effect.count);
      if (!Number.isSafeInteger(count) || count < 1 || count > 10) reject('invalid_count', 'Invalid restricted draw count');
      const entry = (r.restrictedActionTurnPlayByPlayer ??= {})[p.id] = {
        round: s.round.roundNumber,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        allowedCardIds: [] as string[],
      };
      drawCardsWithAutomaticRecycle(s, ctx, count, [], (drawnId) => {
        if (!entry.allowedCardIds.includes(drawnId)) entry.allowedCardIds.push(drawnId);
      });
      break;
    }
    case 'discard_restricted_draw_to_play_skill': {
      const discardId = ctx.selections[str(effect.discardTarget)]?.[0];
      const skillId = ctx.selections[str(effect.skillTarget)]?.[0];
      const discount = effect.manaDiscount === undefined ? 2 : Number(effect.manaDiscount);
      const entry = r.restrictedActionTurnPlayByPlayer?.[p.id];
      if (!entry || entry.round !== s.round.roundNumber || !discardId || !skillId) {
        reject('invalid_target', 'Restricted draw skill swap requires an active draw pool and valid targets');
      }
      const discardCard = card(s, discardId);
      if (discardCard.controllerPlayerId !== p.id || discardCard.zone !== 'hand' ||
          !entry.allowedCardIds.includes(discardId) || getEffectiveCardAttributes(s, discardId).includes('特殊')) {
        reject('invalid_target', 'Discarded card must be a non-特殊 card drawn by the restricted draw effect');
      }
      const skillCard = card(s, skillId);
      if (skillCard.controllerPlayerId !== p.id || skillCard.zone !== 'skill') {
        reject('invalid_target', 'Selected skill card must be in controller skill zone');
      }
      const failure = playFailure(s, p.id, skillId, false, true, true, true, false, true, false, ['skill'], true);
      if (failure) reject(failure, 'Selected skill card cannot be played');
      const discountedCost = Math.max(0, cardManaCost(s, skillId) - discount);
      if (discountedCost > p.mana) reject('insufficient_mana', 'Cannot pay discounted skill mana cost');
      moveCard(s, discardId, 'discard');
      playBatch(s, p.id, [{ type: 'play_card', cardInstanceId: skillId }], 'effect', false, false, ['skill'], true, discount);
      break;
    }
    case 'play_selected_cards': playSelectedAbilityCards(s,ctx,effect); break;
    case 'play_card_group': {
      const selected = ctx.selections[str(effect.target)] ?? [];
      if (!approvedAdvanceGroup(a) || selected.length !== 1 || !canPlayAdvanceGroup(s, ctx, selected[0]!, effect)) {
        reject('illegal_target', 'Advance group cannot be legally paid and played');
      }
      playBatch(s, p.id, [
        { type: 'play_card', cardInstanceId: ctx.sourceCardId },
        { type: 'play_card', cardInstanceId: selected[0]! },
      ], 'effect', false, true);
      break;
    }
    case 'replace_phase_abilities': {
      const selected = ctx.selections[str(effect.target)] ?? [];
      if (selected.length !== 1 || selected[0] === ctx.sourceCardId || !phaseSourceActive(s, ctx.sourceCardId, p.id) ||
          !phaseSourceActive(s, selected[0]!, p.id)) reject('illegal_target', 'Replacement requires a distinct active controlled target');
      const targetDefinition = definition(s, selected[0]!);
      if (!targetDefinition?.abilities.some(candidate => candidate.kind === 'phase_action' && candidate.activation.phase === effect.phase)) {
        reject('illegal_target', 'Target has no replaceable phase action');
      }
      const entry = { sourceCardId: ctx.sourceCardId, sourceAbilityId: ctx.abilityId, templateId: str(effect.id),
        targetCardId: selected[0]!, controllerId: p.id, round: s.round.roundNumber };
      const id = replacementId(entry), entries = r.phaseAbilityReplacements ??= [];
      if (!entries.some(candidate => candidate.id === id)) entries.push({ id, ...entry });
      if (!validPhaseTemplateState(s)) reject('unsupported', 'Invalid canonical replacement template');
      break;
    }
    case 'schedule_at_player_action_end': {
      if (phase(s) !== 'action' || s.round.prioritySeat !== p.seat || r.playerActionEnds?.[p.id] === s.round.roundNumber ||
          !phaseSourceActive(s, ctx.sourceCardId, p.id) || !actionEndTemplate(s, ctx)) {
        reject('illegal_action', 'Action-end promise is not declarable now');
      }
      const id = `action-end:${s.round.roundNumber}:${p.id}:${ctx.sourceCardId}:${ctx.abilityId}`;
      const entries = r.pendingPlayerActionEnds ??= [];
      if (entries.some(candidate => candidate.id === id)) reject('ability_limit_reached', 'Action-end promise is already armed');
      entries.push({ id, controllerId: p.id, round: s.round.roundNumber,
        context: { controllerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, selections: {}, variables: {} } });
      break;
    }
    case 'schedule_at_phase': {
      if (!isOkitaHaoriSchedule(a,definition(s,ctx.sourceCardId)?.id ?? '') || phase(s)!=='advance')
        reject('unsupported','Haori draw requires a real advance action');
      const flags=node(modeState(s).okitaHaoriDraw);
      modeState(s).okitaHaoriDraw={...flags,[p.id]:{sourceId:ctx.sourceCardId,round:s.round.roundNumber}};
      break;
    }
    case 'schedule_round_bonus': {
      const event = ctx.event;
      if (!isRoundPlayBonusEffect(effect) || event?.type !== 'on_card_played' ||
          event.playerId !== p.id || event.sourceCardId !== ctx.sourceCardId ||
          !event.playedCards?.some(entry => entry.instanceId === ctx.sourceCardId && !entry.faceDown)) {
        reject('invalid_event', 'Round bonus requires a successful face-up play');
      }
      const bonuses = r.roundPlayBonuses ??= [];
      if (!bonuses.some(entry => entry.playEventId === event.id)) {
        bonuses.push({beneficiaryId: p.id, dueRound: s.round.roundNumber + 1, playEventId: event.id, drawn: false});
      }
      break;
    }
    case 'reveal_hands': {
      const issue = handRevealContractIssue(a);
      if (issue) reject('unsupported', issue);
      const subjects = referencedPlayerIds(s, ctx, effect).filter(id => player(s, id).status === 'active' && !isProtectedFromEffectContext(s, ctx, id));
      const revealed = s.cards.filter(c => c.zone === 'hand' && subjects.includes(c.ownerPlayerId)).map(c => ({
        cardId: c.instanceId, definitionId: c.definitionId, ownerPlayerId: c.ownerPlayerId, controllerPlayerId: c.controllerPlayerId,
        name: r.pack.cards[c.definitionId]?.name ?? c.definitionId,
      }));
      for (const entry of revealed) {
        recordCardExposure(s, entry.cardId, 'private_viewers', [p.id], true);
      }
      (ctx.bindings ??= {})[str(effect.bind)] = {
        effectType: 'reveal_hands', affectedCount: revealed.length, affectedPlayerIds: subjects,
        affectedCardIds: revealed.map(c => c.cardId), revealedCards: revealed,
        affectedCards: revealed.map(c => boundCardInfo(s, c.ownerPlayerId, c.cardId)),
      };
      r.events.push({ type: 'hands_revealed', playerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
        details: { cards: JSON.stringify(revealed), round: String(s.round.roundNumber) } });
      break;
    }
    case 'play_revealed_card': {
      const issue = handRevealContractIssue(a);
      if (issue || !validHandRevealBindings(s, ctx, a)) reject('unsupported', issue ?? 'Invalid hand-reveal binding');
      const selected = ctx.selections[str(effect.target)] ?? [];
      if (!selected.length) break;
      const binding = ctx.bindings?.[str(effect.binding)];
      const entry = binding?.effectType === 'reveal_hands' ? binding.revealedCards?.find(candidate => candidate.cardId === selected[0]) : undefined;
      if (selected.length !== 1 || !entry || !canPlayRevealedHandCard(s, ctx, entry)) {
        reject('illegal_target', 'Selected hand card is no longer legally playable from this reveal');
      }
      card(s, entry.cardId).controllerPlayerId = p.id;
      playBatch(s, p.id, [{ type: 'play_card', cardInstanceId: entry.cardId }], 'effect');
      runtime(s).events.push({ type: 'revealed_card_played', playerId: p.id, sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId, cardInstanceId: entry.cardId, details: { round: String(s.round.roundNumber) } });
      break;
    }
    case 'play_source_card': {
      if (definition(s, ctx.sourceCardId)?.playTiming.mode === 'ability_only') reject('activation_only', 'Ability-only sources cannot be played');
      if (hasEffectDefeat(s, p.id)) reject('defeated_cannot_play', 'A defeated player cannot play cards');
      const source = card(s, ctx.sourceCardId);
      if (source.controllerPlayerId !== p.id || source.zone !== 'hand') reject('illegal_action', 'Source card is not playable from hand');
      if (definition(s, source.instanceId)?.abilities.some(isAcceptedDefinitionSetRelocationAbility)) reject('activation_only', 'Advance-only source cannot be played');
      if (isPassiveRecycleSource(definition(s, source.instanceId))) reject('activation_only', 'Passive recycle sources cannot be played');
      if (isRequiredAdditionalPlayCard(s, ctx.sourceCardId)) reject('append_only', 'Required additional-play cards are not effect-playable');
      if (effect.face !== 'face_down' && faceUpCardPlayLimitReached(s, p.id)) reject('face_up_card_play_limit_reached', 'Face-up card play limit reached for this round');
      const closures = requiredPlayClosures(s, p.id, [{type: 'play_card', cardInstanceId: ctx.sourceCardId}]);
      if (!closures) reject('play_requirement', 'Required active controlled card is unavailable');
      for (const instanceId of closures) closeOwnAttack(s, p.id, instanceId);
      if (cardPlayClassification(s, ctx.sourceCardId).playKind === 'attack') (r.attackPlayFacts ??= []).push({ instanceId: ctx.sourceCardId, definitionId: source.definitionId, playerId: p.id, round: s.round.roundNumber, faceDown: effect.face === 'face_down' });
      recordConsecutivePlay(s, ctx.sourceCardId, effect.face === 'face_down');
      moveCard(s, ctx.sourceCardId, cardPlayClassification(s, ctx.sourceCardId).destinationZone);
      r.cardState[ctx.sourceCardId] = { active: effect.face === 'face_down' ? false : true, faceDown: effect.face === 'face_down', playedRound: s.round.roundNumber, paidManaOnPlay: 0, ...(effect.face !== 'face_down' || r.cardState[ctx.sourceCardId]?.revealedByFaceUpPlay ? {revealedByFaceUpPlay: true as const} : {}), ...(runtime(s).cardState[ctx.sourceCardId]?.removeAfterBattleRound === s.round.roundNumber ? {removeAfterBattleRound: s.round.roundNumber} : {}) };
      recordFirstActivationRound(s, ctx.sourceCardId);
      recordPhysicalCardPlayCount(s, ctx.sourceCardId, effect.face === 'face_down');
      applyMorganAvalonAttackAttributes(s,ctx.sourceCardId);
      recordMorganResidualPhysicalPlay(s, p.id, ctx.sourceCardId, residualAttackInstance(s, ctx.sourceCardId));
      if (effect.face === 'face_down') {
        source.visibility = { scope: 'owner_only', ownerPlayerId: p.id };
        if (cardPlayClassification(s, ctx.sourceCardId).playKind === 'attack') settleHijikataSincerity(s, p.id);
      }
      else {
        recordCompletedFaceUpCardPlay(s, p.id);
        recordCardExposure(s, ctx.sourceCardId, 'public', [], true);
        if (tracksMedusaOriginalEyes(s)) recordMedusaSpecialEntry(s, ctx.sourceCardId, p.id);
      }
      processEvent(s, { id: nextId(s, 'declare'), type: 'on_use_declared', playerId: p.id, sourceCardId: ctx.sourceCardId, playedCards: [{ instanceId: ctx.sourceCardId, controllerId: p.id, cardType: definition(s, ctx.sourceCardId)!.cardType, faceDown: effect.face === 'face_down' }] });
      processEvent(s, { id: nextId(s, 'play'), type: 'on_card_played', playerId: p.id, sourceCardId: ctx.sourceCardId, playedCards: [{ instanceId: ctx.sourceCardId, controllerId: p.id, cardType: definition(s, ctx.sourceCardId)!.cardType, faceDown: effect.face === 'face_down' }] });
      break;
    }
    case 'reveal_information': {
      const revealSubject = str(effect.subject);
      if (revealSubject !== 'target.servant' && effect.scope !== 'servant_package') reject('unsupported', 'Unknown reveal scope');
      if (informationBlockedForAll(s, ctx, effect, p.id)) { recordInformationInterception(s, ctx, effect); break; }
      for (const subjectId of informationSubjectIds(s, ctx, effect)) {
        if (isProtectedFromOpponentEffects(s, subjectId, p.id) && subjectId !== p.id) continue;
        reveal(s, subjectId);
      }
      break;
    }
    case 'set_zone_visibility': {
      if (effect.zone === 'hand') {
        if (effect.owner !== 'controller' || effect.visibility !== 'public' || a.lifecycle.duration !== 'this_round') {
          reject('unsupported', 'Public hand visibility requires the controller and this_round lifecycle');
        }
        if (informationBlockedForAll(s, ctx, effect, p.id)) { recordInformationInterception(s, ctx, effect); break; }
        const round = s.round.roundNumber;
        const id = `hand-public:${round}:${p.id}:${ctx.sourceCardId}:${ctx.abilityId}`;
        if (!r.ongoingEffects.some(effect => effect.id === id)) {
          r.ongoingEffects.push({
            id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, controllerId: p.id,
            starts: 'immediate', duration: 'this_round', startRound: round, expiresAtRound: round + 1,
            cleanup: '', sourceMustRemainActive: false, ruleModifiers: [], publicZones: ['hand'],
          });
        }
        break;
      }
      const ongoing = r.ongoingEffects.find(o => o.sourceCardId === ctx.sourceCardId && o.abilityId === ctx.abilityId);
      if (!ongoing || effect.visibility !== 'public') reject('unsupported', 'Visibility requires an ongoing public effect');
      if (informationBlockedForAll(s, ctx, effect, p.id)) { recordInformationInterception(s, ctx, effect); break; }
      ongoing.publicZones.push(str(effect.zone)); break;
    }
    case 'look_at_deck_top': {
      const calculated = evaluateFormula(effect.count, s, p.id, ctx.sourceCardId, ctx.variables);
      r.calculations.push({ controllerId: p.id, lines: calculated.lines });
      const count = calculated.value; if (!Number.isSafeInteger(count) || count < 0) reject('invalid_count', 'Invalid deck look count');
      if (informationBlockedForAll(s, ctx, effect, p.id)) { recordInformationInterception(s, ctx, effect); break; }
      const observers = informationSubjectIds(s, ctx, effect)
        .filter(id => !isProtectedFromOpponentEffects(s, id, p.id) || id === p.id);
      for (const observerId of observers) {
        const top = s.cards.filter(c => c.ownerPlayerId === observerId && c.zone === 'deck').slice(0, count);
        top.forEach(c => moveCard(s, c.instanceId, str(effect.resultZone)));
      }
      break;
    }
    case 'move_card': {
      if (effect.placement !== undefined) {
        const failure = battlefieldPlacementFailure(s,ctx,{...abilityDefinition(s,ctx.sourceCardId,ctx.abilityId),effects:[effect]});
        if (failure) reject('unsupported',failure);
        const id = implicitCardTargets(s,ctx,effect.target)[0]!;
        const target = card(s,id);
        if (['field','attack_area'].includes(target.zone)) reject('illegal_target','Field card already on board');
        if (target.zone !== 'skill') reject('invalid_source','Placement card must remain in its associated skill zone');
        moveCard(s,id,'field');
        target.visibility = {scope:'public'};
        runtime(s).cardState[id] = {active:true,faceDown:false,playedRound:s.round.roundNumber,boardLocationId:player(s,ctx.controllerId).locationId!};
        recordFirstActivationRound(s, id);
        if (supportsNetherworldPlacement(definition(s,id))) {
          const residual = definition(s,id)!.abilities.find(a => a.kind === 'residual')!;
          installAnchoredReversal(s,{...ctx,sourceCardId:id,abilityId:residual.id});
        }
        runtime(s).events.push({type:'card_placed',playerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,abilityId:ctx.abilityId,cardInstanceId:id,toZone:'field',details:{locationId:player(s,ctx.controllerId).locationId}});
        break;
      }
      const randomSource = str(effect.random);
      let selected: string[];
      if (randomSource) {
        const subject = str(node(effect.scope).subject) || 'opponents_same_battlefield';
        const owners = new Set(subjectPlayerIds(s, { subject }, ctx.controllerId, ctx.sourceCardId));
        const fromZone = randomSource === 'any_hand' ? 'hand' : randomSource;
        const pool = s.cards.filter(c => c.zone === fromZone && owners.has(c.controllerPlayerId)).map(c => c.instanceId);
        selected = pickRandom(s, pool, numeric(s, ctx, effect.count ?? 1));
      } else {
        selected = ctx.selections[str(effect.target)] ?? implicitCardTargets(s, ctx, effect.target);
      }
      if (effect.optionalCost) payEffectCost(s, ctx, node(effect.optionalCost), selected.length);
      const affectedCards: string[] = [];
      const destination = str(node(effect.to).zone);
      let moved = 0;
      for (const id of new Set(selected)) {
        const physical = card(s,id);
        if (isProtectedFromEffectContext(s,ctx,physical.controllerPlayerId)) continue;
        const before = runtime(s).cardState[id];
        const wasActive = before?.active;
        const wasFaceDown = before?.faceDown;
        const wasPublic = physical.visibility.scope === 'public';
        const hadValues = before?.values !== undefined;
        // Same-zone movement alone is a no-op; explicit activation/closing is not.
        const expectedDestination = destination === 'removed_from_game' && isOkitaWeaknessInHand(s,physical) ? 'discard' : destination;
        const actualMove = physical.zone === expectedDestination ? 0 : moveCard(s,id,destination);
        moved += actualMove;
        if (effect.activate === true || effect.face === 'face_up') {
          const zone = physical.zone;
          // A skill entering the board for the first time may have no runtime row yet.
          const state = runtime(s).cardState[id] ?? (['field','attack_area'].includes(zone)
            ? (runtime(s).cardState[id] = { active: true, faceDown: false, playedRound: 0 }) : undefined);
          if (state) { state.active = true; state.faceDown = false; recordFirstActivationRound(s,id); }
          physical.visibility = { scope: 'public' };
        }
        if (effect.deactivate === true || effect.face === 'face_down') {
          const state = runtime(s).cardState[id];
          if (state) { state.active = false; state.faceDown = true; delete state.values; }
        }
        const after = runtime(s).cardState[id];
        if (actualMove || wasActive !== after?.active || wasFaceDown !== after?.faceDown ||
            wasPublic !== (physical.visibility.scope === 'public') || hadValues !== (after?.values !== undefined)) {
          affectedCards.push(id);
        }
      }
      if (str(effect.resultVar)) ctx.variables[str(effect.resultVar)] = (ctx.variables[str(effect.resultVar)] ?? 0) + moved;
      const affectedPlayers = [...new Set(affectedCards.map(id => card(s,id).controllerPlayerId))];
      recordBinding(ctx,effect,affectedCards.length,affectedPlayers,s,affectedCards);
      break;
    }
    case 'move_all_remaining': {
      const excluded = Array.isArray(effect.excluding) ? effect.excluding.flatMap(x => ctx.selections[str(x)] ?? []) : [];
      const selected = s.cards.filter(c => c.ownerPlayerId === p.id && c.zone === effect.from && !excluded.includes(c.instanceId));
      const binding = str(effect.bind);
      const affectedCards: ReturnType<typeof boundCardInfo>[] = [];
      let moved = 0;
      for (const candidate of selected) {
        const info = binding ? boundCardInfo(s, ctx.controllerId, candidate.instanceId) : undefined;
        const snapshot = info && !info.redacted
          ? {...info, attributes: getEffectiveCardAttributes(s, candidate.instanceId)} : info;
        if (moveCard(s, candidate.instanceId, str(node(effect.to).zone)) !== 1) continue;
        moved++;
        if (snapshot) affectedCards.push(snapshot);
      }
      if (binding) {
        recordBinding(ctx, effect, moved, [p.id]);
        ctx.bindings![binding]!.affectedCards = affectedCards;
      }
      if (str(effect.resultVar)) ctx.variables[str(effect.resultVar)] = (ctx.variables[str(effect.resultVar)] ?? 0) + moved;
      break;
    }
    case LOSE_ALL_MANA_ROUND_POWER_EFFECT: {
      if (!isAcceptedLoseAllManaRoundPowerAbility(a) || ctx.event?.sourceCardId !== ctx.sourceCardId ||
          ctx.event.type !== 'on_card_played' || ctx.event.playerId !== p.id) reject('invalid_event', 'Expected own play event');
      const lost = p.mana;
      if (!Number.isSafeInteger(lost) || lost < 0) reject('invalid_state','Invalid mana loss');
      p.mana = 0;
      if (lost > 0) addManaTransactionRoundPower(s, p.id, lost);
      r.events.push({type:'controller_mana_lost_for_round_power', playerId:p.id, sourceCardId:ctx.sourceCardId, abilityId:a.id,
        resource:'mana', requestedDelta:-lost, delta:-lost, before:lost, after:0});
      break;
    }
    case GRANT_SAME_LOCATION_OPPONENTS_MANA_EFFECT: {
      if (!isAcceptedGrantSameLocationOpponentsManaAbility(a)) reject('unsupported', 'Invalid mana grant ability');
      if (a.kind === 'forced_trigger' && (ctx.event?.sourceCardId !== ctx.sourceCardId || ctx.event.playerId !== p.id)) {
        reject('invalid_event', 'Expected own play event');
      }
      if (!p.locationId) reject('invalid_state', 'Same-location grant requires a location');
      for (const targetId of manaGrantOpponents(s,p.id)) {
        const result=grantMana(s,targetId,2,{source:'generic'});
        r.events.push({type:'same_location_opponent_mana_granted',playerId:targetId,controllerId:p.id,sourceCardId:ctx.sourceCardId,
          abilityId:a.id,resource:'mana',requestedDelta:2,delta:result.actualAmount,before:result.before,after:result.after});
      }
      break;
    }
    case 'drain_entering_opponent_mana': {
      if (!isAcceptedLocationManaTrigger(a) || !active(s, ctx.sourceCardId)) break;
      const event = ctx.event;
      const entrant = s.players.find(candidate => candidate.id === event?.playerId);
      if (event?.type !== 'after_controller_enters_location' || event.locationChanged !== true ||
          !entrant || entrant.id === p.id || entrant.status !== 'active' || entrant.locationId !== event.locationId ||
          p.locationId !== event.locationId || !isBattlefield(s, p.locationId) ||
          isProtectedFromOpponentEffects(s, entrant.id, p.id)) break;
      const before = entrant.mana;
      entrant.mana = Math.max(0, before - 2);
      r.events.push({ type: 'entering_opponent_mana_drained', playerId: entrant.id, sourceCardId: ctx.sourceCardId,
        abilityId: a.id, delta: entrant.mana - before, before, after: entrant.mana, resource: 'mana' });
      break;
    }
    case 'grant_same_location_mana_then_close_source': {
      if (!isAcceptedLocationManaTrigger(a) || !active(s, ctx.sourceCardId) || !p.locationId) break;
      if (!trustedBattleOutcome(s, ctx.event, p.id, 'lose')) break;
      for (const recipient of s.players) {
        if (recipient.status !== 'active' || recipient.locationId !== p.locationId ||
            isProtectedFromOpponentEffects(s, recipient.id, p.id) || r.manaGainBlocked.includes(recipient.id)) continue;
        const grant = grantMana(s, recipient.id, 3, { source: 'generic' });
        r.events.push({ type: 'same_location_mana_granted_before_close', playerId: recipient.id, sourceCardId: ctx.sourceCardId,
          abilityId: a.id, delta: grant.actualAmount, before: grant.before, after: grant.after, resource: 'mana' });
      }
      closeOwnAttack(s, p.id, ctx.sourceCardId);
      break;
    }
    case 'adjust_mana': {
      const amount = numeric(s, ctx, effect.amount);
      const recipients = referencedPlayerIds(s, ctx, effect)
        .filter(id => !isProtectedFromEffectContext(s, ctx, id));
      const targets = recipients.length ? recipients.map(id => player(s, id)) : (referencedPlayerIds(s, ctx, effect).length ? [] : [p]);
      let applied = 0;
      for (const target of targets) {
        if (amount > 0 && !r.manaGainBlocked.includes(target.id)) {
          const before = target.mana;
          grantMana(s, target.id, amount, { source: 'generic' });
          const next = target.mana;
          if (next !== before) applied += 1;
        } else if (amount < 0) {
          const next = Math.max(0, target.mana + amount);
          if (next !== target.mana) applied += 1;
          target.mana = next;
        }
      }
      recordBinding(ctx, effect, applied, targets.map(target => target.id));
      break;

    }
    case TIMED_GLOBAL_RESOURCE_SUPPRESSION: {
      if (!isAcceptedTimedGlobalResourceSuppression(a) || !a.effects.some(candidate=>exactRestoreValue(candidate,effect)) || phase(s)!=='action' || !active(s,ctx.sourceCardId) ||
        card(s,ctx.sourceCardId).controllerPlayerId!==ctx.controllerId || p.status!=='active' ||
        p.seat!==s.round.prioritySeat || !a.conditions.every(c=>condition(s,ctx,c))) {
        reject('illegal_action','Invalid timed resource suppression');
      }
      const resource=effect.resource as 'normal_card_draw'|'mana_gain';
      applyTimedGlobalResourceSuppression(s,resource,ctx.sourceCardId,a.id,ctx.controllerId,ctx.skillUseProtection);
      r.events.push({type:'timed_global_resource_suppression',playerId:p.id,sourceCardId:ctx.sourceCardId,abilityId:a.id,
        details:{resource,round:String(s.round.roundNumber),throughRound:String(s.round.roundNumber+1)}});
      break;
    }
    case 'install_rule_override': {
      if (!isExactGameStartRuleOverrideEffect(effect)) reject('resolution_failed', 'Unsupported persistent RuleOverride shape');
      installGameStartRuleOverride(s, ctx.controllerId, effect);
      break;
    }
    case 'adjust_command_seals': {
      const amount = numeric(s, ctx, effect.amount);
      const targetRef = str(effect.targetRef);
      const targets = targetRef ? referencedPlayerIds(s, ctx, effect).map(id => player(s, id)) : [p];
      for (const target of targets) {
        if (isProtectedFromEffectContext(s, ctx, target.id)) continue;
        const current = Number((target as unknown as { commandSpells?: number }).commandSpells ?? 3);
        const next = Math.max(0, current + amount);
        (target as unknown as { commandSpells: number }).commandSpells = next;
        if (target.id === p.id && next < current && effect.directive === 'spend_command_spell' &&
            isCommandSpellCard(s, ctx.sourceCardId)) notifyReactionCounterCommandSealUse(s, target.id);
        pushModeDirective(s, {
          controllerId: target.id,
          directive: str(effect.directive) || 'adjust_command_seals',
          round: s.round.roundNumber,
          sourceCardId: ctx.sourceCardId,
          abilityId: ctx.abilityId,
          amount,
          commandSpells: next,
          consumed: true,
        });
        if (current > 0 && next === 0) {
          processEvent(s, { id: nextId(s, 'empty-seals'), type: 'after_controller_loses_all_command_seals', playerId: target.id });
        }
      }
      break;
    }
    case 'pay_mana': {
      const amount = numeric(s, ctx, effect.amount);
      if (!Number.isSafeInteger(amount) || amount < 0 || amount > p.mana) reject('insufficient_mana', 'Cannot pay mana');
      spendMana(s, p.id, amount);
      break;
    }
    case 'forbid_other_players_at_active_source_location_mana_gain':
      if (!isAcceptedSourceLocationManaGainForbidAbility(a)) reject('unsupported', 'Invalid source-location mana aura');
      break;
    case 'set_source_location_basic_base_power_multiplier_from_choice': {
      const selected = ctx.selections[str(effect.target)] ?? [];
      const attribute = selected[0] as SourceLocationBasePowerAttribute;
      const source = card(s, ctx.sourceCardId);
      if (!isAcceptedSourceLocationBasicPowerAbility(a) || selected.length !== 1 ||
          !SOURCE_LOCATION_BASE_POWER_ATTRIBUTES.includes(attribute) || source.zone !== 'attack_area' ||
          !active(s, source.instanceId) || source.ownerPlayerId !== p.id || source.controllerPlayerId !== p.id ||
          phase(s) !== 'advance') reject('invalid_state', 'Invalid source-location power choice');
      r.cardState[source.instanceId]!.sourceLocationBasicBasePowerMultiplier = {
        attribute, multiplier: 2, round: s.round.roundNumber, controllerId: p.id,
      };
      break;
    }
    case 'double_source_base_power_and_remove_after_battle': {
      const source = card(s, ctx.sourceCardId);
      if (!isGrantedBasicDoubleRemoveEffect(effect) || source.zone !== 'attack_area' || source.ownerPlayerId !== p.id ||
          source.controllerPlayerId !== p.id || !active(s, source.instanceId)) reject('invalid_state', 'Basic attack is no longer eligible');
      r.cardState[source.instanceId]!.removeAfterBattleRound = s.round.roundNumber;
      break;
    }
    case 'gain_mana_equal_selected_card_paid_cost': {
      if (!isAcceptedBattlePaidCostRefundAbility(a) || !isGainManaEqualSelectedPaidCostEffect(effect)) reject('unsupported', 'Unsupported paid-cost refund shape');
      const target = a.targets.find(entry => entry.id === effect.target);
      const selected = ctx.selections[str(effect.target)];
      const selections = {...ctx.selections};
      delete selections[str(effect.target)];
      if (!target || selected?.length !== 1 || !condition(s, ctx, {type: 'source_revealed'}) ||
          !candidates(s, {...ctx, selections}, target).includes(selected[0]!)) {
        reject('illegal_target', 'Refund attack no longer matches the battle and paid play');
      }
      grantMana(s, p.id, r.cardState[selected[0]!]!.paidManaOnPlay!, {source: 'generic'});
      break;
    }
    case 'edison_galvanic_battery': {
      const source = card(s, ctx.sourceCardId);
      if (source.definitionId !== 'servant.edison.skill.sc-edison-1' || a.id !== 'sc-edison-1.galvanic-battery' ||
          phase(s) !== 'combat' || !active(s, source.instanceId)) reject('unsupported', 'Invalid Galvanic Battery source');
      const opponents = new Set(selectorPlayerIds(s, ctx, 'engaged_opponents_same_battlefield') ?? []);
      const count = s.cards.filter(attack => opponents.has(attack.controllerPlayerId) && attack.zone === 'attack_area' &&
        active(s, attack.instanceId) && !r.cardState[attack.instanceId]?.faceDown && isAttack(definition(s, attack.instanceId)) &&
        cardManaCost(s, attack.instanceId) >= 1).length;
      if (!count) break;
      grantMana(s, p.id, count, { source: 'generic' });
      const modifier = { id: 'battle_total_power', operation: 'add', rule: 'battle.totalPower', scope: { subject: 'controller' }, value: count * 2 };
      r.ongoingEffects.push({id:nextId(s,'edison-battery'),sourceCardId:source.instanceId,abilityId:a.id,controllerId:p.id,
        starts:'immediate',duration:'this_round',startRound:s.round.roundNumber,expiresAtRound:s.round.roundNumber+1,
        cleanup:'expire_after_duration',sourceMustRemainActive:false,publicZones:[],
        ruleModifiers:[{sourceCardId:source.instanceId,controllerId:p.id,definition:modifier}]});
      break;
    }
    case 'edison_mass_production': {
      const source = card(s, ctx.sourceCardId);
      const event = ctx.event;
      const entrant = event?.playerId && s.players.find(candidate => candidate.id === event.playerId);
      if (!isEdisonMassProduction(source, a) || !active(s,source.instanceId) || p.mana < 2 ||
          event?.type !== 'after_player_deployed_to_location' || !entrant || entrant.id === p.id ||
          event.locationId !== 'magic_workshop' || entrant.locationId !== event.locationId ||
          event.id !== `deploy-location:${s.round.roundNumber}:${entrant.id}`) break;
      if (!isProtectedFromOpponentEffects(s, entrant.id, p.id)) grantMana(s, entrant.id, 1, { source:'generic' });
      if (!isLocationResourceGainForbidden(s, p.id, 'vp')) p.vp += 2;
      p.mana = Math.max(0, p.mana - 3);
      closeEdisonBelowTwoMana(s);
      break;
    }
    case 'exchange_cards_to_hands': {
      const own = ctx.selections.own?.[0], other = ctx.selections.other?.[0];
      if (!own || !other || own === other || effect.target !== 'own' || effect.targetRef !== 'other' ||
          !applyResolutionSnapshots(s,ctx,a)) reject('illegal_target','Both exchange cards must still be eligible');
      const first = card(s,own), second = card(s,other);
      const firstAttributes = getEffectiveCardAttributes(s,own), secondAttributes = getEffectiveCardAttributes(s,other);
      const validationContext = {...ctx,selections:{}};
      if (!chironBattleCandidate(s,ctx,first,false) || !chironBattleCandidate(s,ctx,second,true) ||
          !a.targets.every(target => candidates(s,validationContext,target).includes(ctx.selections[str(target.id)]?.[0] ?? '')) ||
          !firstAttributes.some(attribute => secondAttributes.includes(attribute))) reject('illegal_target','Both exchange cards must still match');
      const firstRecipient = second.controllerPlayerId, secondRecipient = first.controllerPlayerId;
      for (const [physical,recipient] of [[first,firstRecipient],[second,secondRecipient]] as const) {
        moveCard(s,physical.instanceId,'hand');
        physical.ownerPlayerId = recipient;
        physical.controllerPlayerId = recipient;
        physical.visibility = {scope:'owner_only',ownerPlayerId:recipient};
      }
      recordCardExposure(s,ctx.sourceCardId,'public',[],true);
      break;
    }
    case 'adjust_victory_points': {
      const burialVp = a.id === NITO_FESTIVAL_ABILITY ? nitocrisFestivalVp(s,ctx.sourceCardId,ctx.controllerId,a) : undefined;
      if (a.id === NITO_FESTIVAL_ABILITY && (burialVp === undefined || effect.amount !== 1))
        reject('illegal_action','Nitocris cannot use Holy Festival now');
      const amount = numeric(s, ctx, effect.amount) * (burialVp ?? 1);
      const requested = referencedPlayerIds(s, ctx, effect);
      const recipients = requested.filter(id => !isProtectedFromEffectContext(s, ctx, id));
      const targets = str(effect.targetRef) ? recipients.map(id => player(s, id)) : [p];
      // Rule 4.3: Wither's previously hidden source is shown when it actually
      // takes VP. Expose only the source as intel, not the whole servant or skill zone.
      if (a.id === 'sc-hassanser-2.wither' && effect.targetRef === 'opponents' && amount === -1 &&
          targets.some(target => target.id !== p.id && target.vp > 0)) {
        const source = card(s, ctx.sourceCardId);
        if (source.definitionId === 'servant.hassanser.skill.sc-hassanser-2' &&
            source.ownerPlayerId === p.id && source.controllerPlayerId === p.id &&
            ['skill', 'attack_area'].includes(source.zone) &&
            !r.cardExposureLedger?.some(entry => entry.instanceId === source.instanceId && entry.scope === 'public')) {
          recordCardExposure(s, source.instanceId, 'public', [], true);
          r.events.push({ type: 'source_card_revealed', playerId: p.id, sourceCardId: source.instanceId, abilityId: a.id });
        }
      }
      for (const target of targets) {
        if (amount > 0 && isLocationResourceGainForbidden(s, target.id, 'vp')) continue;
        target.vp = Math.max(0, target.vp + amount);
      }
      recordBinding(ctx, effect, targets.length, targets.map(target => target.id));
      break;
    }
    case 'steal_vp': {
      const selected = ctx.selections[str(effect.target)] ?? [];
      const requested = numeric(s, ctx, effect.amount);
      if (!Number.isSafeInteger(requested) || requested < 1) reject('invalid_amount', 'steal_vp requires a positive integer amount');
      let totalStolen = 0;
      const affected: string[] = [];
      for (const victimId of selected) {
        if (victimId === p.id || isProtectedFromEffectContext(s, ctx, victimId)) continue;
        const victim = player(s, victimId);
        const stolen = Math.min(victim.vp, requested);
        if (stolen <= 0) continue;
        const vBefore = victim.vp;
        victim.vp -= stolen;
        r.events.push({ type: 'victory_points_adjusted', playerId: victim.id, sourceCardId: ctx.sourceCardId, abilityId: a.id, resource: 'victory_points', before: vBefore, after: victim.vp, delta: -stolen });
        if (!isLocationResourceGainForbidden(s, p.id, 'vp')) {
          const pBefore = p.vp;
          p.vp += stolen;
          r.events.push({ type: 'victory_points_adjusted', playerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: a.id, resource: 'victory_points', before: pBefore, after: p.vp, delta: stolen });
        }
        totalStolen += stolen;
        affected.push(victim.id);
      }
      recordBinding(ctx, effect, totalStolen, affected);
      break;
    }
    case 'close_engaged_opponent_attacks_with_pay_or_refund': {
      const attrs = Array.isArray(effect.attributes) ? effect.attributes.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
      const preventManaCost = effect.preventManaCost === undefined ? 3 : Number(effect.preventManaCost);
      const refundManaBonus = effect.refundManaBonus === undefined ? 1 : Number(effect.refundManaBonus);
      const opponentIds = selectorPlayerIds(s, ctx, 'engaged_opponents_same_battlefield') ?? [];
      const queue: Array<{ cardInstanceId: string; ownerPlayerId: PlayerId }> = [];
      for (const oppId of opponentIds) {
        if (isProtectedFromOpponentEffects(s, oppId, p.id)) continue;
        for (const c of s.cards) {
          if (c.controllerPlayerId !== oppId || c.zone !== 'attack_area') continue;
          if (!active(s, c.instanceId) || r.cardState[c.instanceId]?.faceDown || isCardCloseForbidden(s, c.instanceId, p.id)) continue;
          const cardAttrs = getEffectiveCardAttributes(s, c.instanceId);
          if (!attrs.some(attr => cardAttrs.includes(attr))) continue;
          queue.push({ cardInstanceId: c.instanceId, ownerPlayerId: oppId });
        }
      }
      if (queue.length > 0) {
        r.pendingCloseOrPayChoices = {
          sourceCardId: ctx.sourceCardId,
          abilityId: ctx.abilityId,
          controllerId: p.id,
          preventManaCost,
          refundManaBonus,
          queue,
        };
        stageNextCloseOrPayChoice(s, ctx);
      }
      break;
    }
    case 'reveal_source_card': {
      const source = card(s, ctx.sourceCardId);
      if (source.ownerPlayerId !== p.id || source.controllerPlayerId !== p.id || !['skill', 'attack_area'].includes(source.zone)) break;
      const requiredServantId = str(effect.requiredServantId) || (definition(s, ctx.sourceCardId) as { ownerId?: string } | undefined)?.ownerId;
      if (requiredServantId && p.servantCardId !== requiredServantId) break;
      source.visibility = { scope: 'public' };
      r.cardState[ctx.sourceCardId] = {
        ...(r.cardState[ctx.sourceCardId] ?? { active: false, faceDown: false, playedRound: 0 }),
        revealedByFaceUpPlay: true,
      };
      r.events.push({ type: 'source_card_revealed', playerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId });
      break;
    }
    case 'replace_controller_servant': {
      const source = card(s, ctx.sourceCardId);
      if (source.ownerPlayerId !== p.id || source.controllerPlayerId !== p.id || !['skill', 'attack_area'].includes(source.zone)) break;
      const requiredServantId = str(effect.requiredServantId) || (definition(s, ctx.sourceCardId) as { ownerId?: string } | undefined)?.ownerId;
      if (requiredServantId && p.servantCardId !== requiredServantId) break;
      const servantId = str(effect.servantId);
      const deckCardIds = Array.isArray(effect.deckCardIds) ? effect.deckCardIds.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
      const skillCardIds = Array.isArray(effect.skillCardIds) ? effect.skillCardIds.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
      if (!servantId || deckCardIds.length === 0 || skillCardIds.length === 0) {
        reject('invalid_state', 'replace_controller_servant requires servantId, deckCardIds, and skillCardIds');
      }
      for (const defId of [...deckCardIds, ...skillCardIds]) {
        if (!r.pack.cards[defId]) reject('invalid_state', `replace_controller_servant missing card definition: ${defId}`);
      }
      p.servantCardId = servantId;

      const removedSkillIds = new Set<string>();
      for (const c of s.cards) {
        if (c.ownerPlayerId === p.id && c.zone !== 'removed_from_game' && definition(s, c.instanceId)?.cardType === 'servant_skill') {
          c.zone = 'removed_from_game';
          c.controllerPlayerId = p.id;
          if (r.cardState[c.instanceId]) {
            r.cardState[c.instanceId] = { ...r.cardState[c.instanceId]!, active: false, faceDown: false };
          }
          removedSkillIds.add(c.instanceId);
        }
      }
      if (removedSkillIds.size > 0) {
        r.ongoingEffects = r.ongoingEffects.filter(o => !removedSkillIds.has(o.sourceCardId));
      }

      const provisionedSkillIds: string[] = [];
      for (const skillDefId of skillCardIds) {
        const instanceId = nextId(s, 'servant-replace-skill');
        s.cards.push({
          instanceId,
          definitionId: skillDefId,
          ownerPlayerId: p.id,
          controllerPlayerId: p.id,
          zone: 'skill',
          visibility: { scope: 'owner_only', ownerPlayerId: p.id },
          generatedBy: ctx.sourceCardId,
        });
        r.cardState[instanceId] = { active: false, faceDown: false, playedRound: 0 };
        provisionedSkillIds.push(instanceId);
      }

      const prevHandCount = s.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'hand').length;
      for (const c of s.cards) {
        if (c.ownerPlayerId === p.id && ['deck', 'hand', 'discard'].includes(c.zone)) {
          c.zone = 'removed_from_game';
          c.controllerPlayerId = p.id;
          if (r.cardState[c.instanceId]) {
            r.cardState[c.instanceId] = { ...r.cardState[c.instanceId]!, active: false, faceDown: false };
          }
        } else if (c.ownerPlayerId === p.id && c.zone === 'attack_area' &&
            !['master_skill', 'command_spell'].includes(definition(s, c.instanceId)?.cardType ?? '')) {
          r.cardState[c.instanceId] = {
            ...(r.cardState[c.instanceId] ?? { active: false, faceDown: false, playedRound: s.round.roundNumber }),
            removeAtRoundEnd: true,
          };
        }
      }
      for (const deckDefId of deckCardIds) {
        const instanceId = nextId(s, 'servant-replace-deck');
        s.cards.push({
          instanceId,
          definitionId: deckDefId,
          ownerPlayerId: p.id,
          controllerPlayerId: p.id,
          zone: 'deck',
          visibility: { scope: 'hidden_until_trigger' },
          generatedBy: ctx.sourceCardId,
        });
      }
      shuffle(s, p.id);
      let drawnCount = 0;
      for (let i = 0; i < prevHandCount; i++) {
        const top = s.cards.find(c => c.ownerPlayerId === p.id && c.zone === 'deck');
        if (!top) break;
        moveCard(s, top.instanceId, 'hand');
        drawnCount++;
      }

      if (effect.revealTrueName !== false) {
        reveal(s, p.id);
      }
      r.events.push({
        type: 'servant_replaced',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        movedCount: drawnCount,
      });
      for (const instanceId of provisionedSkillIds) {
        emitSkillZoneEntry(s, instanceId);
      }
      break;
    }
    case 'remove_selected_cards_and_accumulate_base_power': {
      const targetRef = str(effect.target);
      const counterKey = str(effect.counterKey);
      if (!targetRef || !counterKey) reject('invalid_state', 'remove_selected_cards_and_accumulate_base_power requires target and counterKey');
      const selected = ctx.selections[targetRef] ?? [];
      let sumBasePower = 0;
      for (const id of selected) {
        sumBasePower += Math.max(0, printedCardPower(s, id).value);
        moveCard(s, id, 'removed_from_game');
        r.cardState[id] = {
          ...(r.cardState[id] ?? { active: false, faceDown: false, playedRound: s.round.roundNumber }),
          removedForCounterKey: counterKey,
        };
      }
      if (sumBasePower > 0) {
        setStructuredCounter(s, p.id, counterKey, structuredCounterValue(s, p.id, counterKey) + sumBasePower);
        if (effect.grantSourcePower !== false) {
          const prevBonus = r.cardState[ctx.sourceCardId]?.roundPowerBonus;
          const prevAmount = prevBonus && prevBonus.round === s.round.roundNumber ? prevBonus.amount : 0;
          r.cardState[ctx.sourceCardId] = {
            ...(r.cardState[ctx.sourceCardId] ?? { active: true, faceDown: false, playedRound: s.round.roundNumber }),
            roundPowerBonus: { round: s.round.roundNumber, amount: prevAmount + sumBasePower, sourceAbilityId: ctx.abilityId },
          };
        }
      }
      recordFirstActivationRound(s, ctx.sourceCardId);
      r.events.push({
        type: 'cards_removed_and_power_accumulated',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        movedCount: selected.length,
        delta: sumBasePower,
      });
      break;
    }
    case 'temporarily_remove_attack_and_place_hand_card': {
      const removeRef = str(effect.removeTarget);
      const placeRef = str(effect.placeTarget);
      const removeId = ctx.selections[removeRef]?.[0];
      const placeId = ctx.selections[placeRef]?.[0];
      if (!removeId || !placeId) reject('invalid_target', 'temporarily_remove_attack_and_place_hand_card requires removeTarget and placeTarget');
      const removeCard = card(s, removeId);
      const placeCard = card(s, placeId);
      const removeDef = definition(s, removeId);
      if (removeCard.zone !== 'attack_area' || !active(s, removeId) || r.cardState[removeId]?.faceDown || (removeDef && perGamePlayLimit(removeDef))) {
        reject('invalid_target', 'Removed attack must be an active, face-up, non-per_game attack');
      }
      if (placeCard.zone !== 'hand' || placeCard.controllerPlayerId !== p.id) {
        reject('invalid_target', 'Placed card must be in controller hand');
      }
      const cost = cardManaCost(s, removeId);
      if (p.mana < cost) reject('insufficient_mana', 'Insufficient mana to temporarily remove selected attack');
      if (cost > 0) spendMana(s, p.id, cost);
      const returnZone: 'skill' | 'discard' = (removeDef?.cardType === 'servant_skill' || removeDef?.cardType === 'master_skill') ? 'skill' : 'discard';
      removeCard.zone = 'removed_from_game';
      removeCard.controllerPlayerId = removeCard.ownerPlayerId;
      r.cardState[removeId] = {
        ...(r.cardState[removeId] ?? { active: false, faceDown: false, playedRound: s.round.roundNumber }),
        active: false,
        faceDown: false,
        temporaryRemovedUntilRoundEnd: { round: s.round.roundNumber, returnZone },
      };
      placeCard.zone = 'attack_area';
      placeCard.visibility = { scope: 'public' };
      r.cardState[placeId] = {
        active: true,
        faceDown: false,
        playedRound: s.round.roundNumber,
        paidManaOnPlay: 0,
        revealedByFaceUpPlay: true,
      };
      recordFirstActivationRound(s, placeId);
      r.events.push({
        type: 'card_temporarily_removed_and_replaced',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        cardInstanceId: placeId,
        movedCount: 1,
        details: {
          removedCardId: removeId,
          removedDefinitionId: removeCard.definitionId,
          removedCardName: removeDef?.name ?? removeCard.definitionId,
          removedOwnerPlayerId: removeCard.ownerPlayerId,
          returnZone,
        },
      });
      break;
    }
    case 'override_card_attributes_until_round_end': {
      const attrs = Array.isArray(effect.attributes) ? effect.attributes.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
      const maxAssignments = effect.maxAssignments === undefined ? 3 : Number(effect.maxAssignments);
      if (attrs.length > 0 && maxAssignments >= 1) {
        r.pendingColorTokenAssignments = {
          sourceCardId: ctx.sourceCardId,
          abilityId: ctx.abilityId,
          controllerId: p.id,
          remainingAssignments: maxAssignments,
          availableAttributes: [...new Set(attrs)],
          assignedCardIds: [],
        };
        stageNextColorTokenChoice(s, ctx);
      }
      break;
    }
    case 'close_same_location_skill_with_volunteer_mana': {
      const targetRef = str(effect.target);
      const targetId = ctx.selections[targetRef]?.[0];
      if (!targetId) reject('invalid_target', 'close_same_location_skill_with_volunteer_mana requires target skill card');
      const targetCard = card(s, targetId);
      const targetDef = definition(s, targetId);
      if (targetCard.zone !== 'attack_area' || !active(s, targetId) || r.cardState[targetId]?.faceDown ||
          isCardCloseForbidden(s, targetId, p.id) ||
          !['servant_skill', 'master_skill'].includes(targetDef?.cardType ?? '') ||
          player(s, targetCard.controllerPlayerId).locationId !== p.locationId ||
          (targetCard.controllerPlayerId !== p.id && isProtectedFromOpponentEffects(s, targetCard.controllerPlayerId, p.id))) {
        reject('invalid_target', 'Target must be an active same-location closeable skill card');
      }
      const totalCost = cardManaCost(s, targetId);
      const maxHelperManaPerPlayer = effect.maxHelperManaPerPlayer === undefined ? 1 : Number(effect.maxHelperManaPerPlayer);
      const helperRewardVp = effect.helperRewardVp === undefined ? 1 : Number(effect.helperRewardVp);
      const eligibleHelpers = s.players
        .filter(pl => pl.status === 'active' && pl.id !== p.id && pl.mana >= 1)
        .map(pl => pl.id);
      if (totalCost === 0 || eligibleHelpers.length === 0) {
        if (p.mana < totalCost) reject('insufficient_mana', 'Insufficient mana to close selected skill card');
        if (totalCost > 0) spendMana(s, p.id, totalCost);
        closeOwnAttack(s, targetCard.controllerPlayerId, targetId);
        r.events.push({ type: 'skill_closed_with_volunteer_mana', playerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, cardInstanceId: targetId });
        break;
      }
      r.pendingVolunteerMana = {
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        controllerId: p.id,
        targetCardId: targetId,
        totalCost,
        maxHelperManaPerPlayer,
        helperRewardVp,
        queue: p.mana >= totalCost ? [p.id, ...eligibleHelpers] : eligibleHelpers,
        pledgedHelpers: [],
      };
      stageNextVolunteerManaChoice(s, ctx);
      break;
    }
    case 'restart_round_from_preparation': {
      if (!active(s, ctx.sourceCardId)) break;
      const carmillaHistory=captureCarmillaNurseryRestartHistory(s,ctx);
      closeOwnAttack(s, p.id, ctx.sourceCardId);
      for (const c of s.cards) {
        if (c.zone !== 'attack_area') continue;
        const cDef = definition(s, c.instanceId);
        const isResidual = residualAttackInstance(s, c.instanceId) ||
          r.cardState[c.instanceId]?.temporaryAttack?.residual === true;
        if (isResidual) continue;
        if (r.cardState[c.instanceId]?.temporaryAttack) {
          c.zone = 'removed_from_game';
        } else {
          const closesToSkill = cDef?.cardType === 'servant_skill' || cDef?.cardType === 'master_skill';
          c.zone = closesToSkill ? 'skill' : 'discard';
        }
        c.controllerPlayerId = c.ownerPlayerId;
        c.visibility = { scope: 'public' };
        if (r.cardState[c.instanceId]) {
          r.cardState[c.instanceId] = { ...r.cardState[c.instanceId]!, active: false, faceDown: false };
        }
        clearTransientCardTransformState(s, c.instanceId);
      }
      for (const pl of s.players) delete pl.locationId;
      s.battleResults = [];
      delete r.pendingPostBattleEvents;
      delete r.pendingBattleTerminalEvent;
      delete r.pendingCloseOrPayChoices;
      delete r.pendingColorTokenAssignments;
      delete r.pendingVolunteerMana;
      delete r.pendingShopAuction;
      delete r.postActivationBasicPowerBuffs;
      const curRound = s.round.roundNumber;
      const roundEventPrefixes = [
        `battle:${curRound}:`,
        `battle-power:${curRound}:`,
        `battle-result:${curRound}:`,
        `before-lose:${curRound}:`,
        `battle-phase:${curRound}`,
        `battle-terminal:${curRound}`,
      ];
      r.processedEvents = r.processedEvents.filter(id => !roundEventPrefixes.some(prefix => id.startsWith(prefix)));
      for (const [k, roundVal] of Object.entries(r.usedAbilities)) {
        if (roundVal === curRound) delete r.usedAbilities[k];
      }
      for (const k of Object.keys(r.abilityUsage)) {
        if (k.startsWith(`phase_action:${curRound}:`) || k.endsWith(`:round:${curRound}`) || k.includes(`:round:${curRound}:`)) {
          delete r.abilityUsage[k];
        }
      }
      delete r.battlefieldEncountersThisRound;
      r.movementDistanceThisRound = {};
      r.battlefieldsPassedOrStayedThisRound = {};
      r.playersMovedThisRound = [];
      r.roundTotalPowerAdjustments = { round: curRound, byPlayer: {} };
      r.pendingPreBattleDefeats = [];
      r.attackPlayFacts = [];
      delete r.manaSpentThisRound;
      delete r.restrictedActionTurnPlayByPlayer;
      delete r.battleTerminalRefundEventId;
      delete r.effectDefeatImmunityRoundByPlayer;
      delete r.effectDefeats;
      r.manaGainedThisRound = { round: curRound, byPlayer: {} };
      r.playCounters = { round: curRound, cardsPlayedByPlayer: {}, faceUpCardsPlayedByPlayer: {}, attacksDeclaredByPlayer: {} };
      for (const cs of Object.values(r.cardState)) {
        delete cs.facedownActivatedInCombatRound;
        delete cs.facedownActionUsesInCombat;
      }
      const ms = modeState(s);
      delete ms.actionTurns;
      ms.terrainAssignments = {};
      const firstActiveSeat = s.players.filter(pl => pl.status === 'active').map(pl => pl.seat).sort((x, y) => x - y)[0] ?? 1;
      s.round = { roundNumber: curRound, activePhase: 'preparation', prioritySeat: firstActiveSeat };
      advanceAbilityPhase(s, 'preparation', curRound);
      runtime(s).events.push({
        type: 'round_restarted_from_preparation',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
      });
      attachCarmillaNurseryRestartHistory(s,ctx,carmillaHistory);
      break;
    }
    case 'activate_facedown_attack_in_combat': {
      const targetRef = str(effect.target);
      const targetId = ctx.selections[targetRef]?.[0];
      if (!targetId) reject('invalid_target', 'activate_facedown_attack_in_combat requires target card');
      const targetCard = card(s, targetId);
      const cs = r.cardState[targetId];
      if (targetCard.zone !== 'attack_area' || targetCard.controllerPlayerId !== p.id || !cs?.faceDown) {
        reject('invalid_target', 'Target must be a controller face-down card in attack_area');
      }
      const manaDue = effect.fixedManaCost !== undefined
        ? Number(effect.fixedManaCost)
        : cardManaCost(s, targetId) * Number(effect.costMultiplier);
      if (p.mana < manaDue) reject('insufficient_mana', 'Insufficient mana to activate face-down attack');
      if (manaDue > 0) spendMana(s, p.id, manaDue);
      targetCard.visibility = { scope: 'public' };
      const uses = effect.actionAbilityUses === undefined ? 1 : Math.max(1, Number(effect.actionAbilityUses));
      r.cardState[targetId] = {
        ...cs,
        active: true,
        faceDown: false,
        revealedByFaceUpPlay: true,
        facedownActivatedInCombatRound: s.round.roundNumber,
        facedownActionUsesInCombat: uses,
      };
      recordFirstActivationRound(s, targetId);
      r.events.push({
        type: 'facedown_attack_activated_in_combat',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        cardInstanceId: targetId,
      });
      break;
    }
    case 'settle_facedown_stratagems': {
      if (!isBattlefield(s, p.locationId)) break;
      const loc = p.locationId;
      const stealAmount = effect.stealVpAmount === undefined ? 2 : Math.max(1, Number(effect.stealVpAmount));
      const sameBattlefieldPlayers = s.players.filter(pl => pl.status === 'active' && pl.locationId === loc);
      const stratagemsByPlayer = new Map<string, CardInstance[]>();
      for (const pl of sameBattlefieldPlayers) {
        const cards = s.cards.filter(c =>
          c.controllerPlayerId === pl.id &&
          c.zone === 'attack_area' &&
          (r.cardState[c.instanceId]?.faceDown === true || active(s, c.instanceId)) &&
          isKotarouStratagem(s, ctx.sourceCardId, c.instanceId));
        stratagemsByPlayer.set(pl.id, cards);
      }
      const powerByPlayer = new Map<string, number>();
      for (const pl of sameBattlefieldPlayers) {
        const cards = stratagemsByPlayer.get(pl.id) ?? [];
        let total = 0;
        for (const c of cards) {
          c.visibility = { scope: 'public' };
          r.cardState[c.instanceId] = { ...r.cardState[c.instanceId]!, active: true, faceDown: false };
          recordFirstActivationRound(s, c.instanceId);
          total += Math.max(0, calculateCardPower(s, c.instanceId).value);
        }
        powerByPlayer.set(pl.id, total);
      }
      const controllerPower = powerByPlayer.get(p.id) ?? 0;
      const vpGainBlocked = isLocationResourceGainForbidden(s, p.id, 'vp');
      for (const opp of sameBattlefieldPlayers) {
        if (opp.id === p.id) continue;
        if (isProtectedFromOpponentEffects(s, opp.id, p.id)) continue;
        const oppPower = powerByPlayer.get(opp.id) ?? 0;
        if (oppPower < controllerPower) {
          const stolen = Math.min(opp.vp, stealAmount);
          if (stolen > 0) {
            opp.vp -= stolen;
            if (!vpGainBlocked) p.vp += stolen;
          }
        }
      }
      for (const cards of stratagemsByPlayer.values()) {
        for (const c of cards) {
          delete r.usedAbilities[kotarouStratagemKey(s, ctx.sourceCardId, c.instanceId)];
          recordCardExposure(s, c.instanceId, 'public', [], true);
          moveCard(s, c.instanceId, 'discard');
          c.visibility = { scope: 'public' };
        }
      }
      r.events.push({
        type: 'facedown_stratagems_settled',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
      });
      break;
    }
    case 'remove_source_and_replace_hand_with_cards': {
      replaceHandForViolatedLaw(s, p.id, ctx.sourceCardId, ctx.abilityId, str(effect.cardId), Math.max(1, Number(effect.count)));
      break;
    }
    case 'start_shop_auction': {
      const deckCardIds = Array.isArray(effect.shopDeckCardIds) ? effect.shopDeckCardIds.map(String) : [];
      if (!deckCardIds.length) reject('invalid_definition', 'start_shop_auction requires non-empty shopDeckCardIds');
      for (const defId of deckCardIds) {
        if (!r.pack.cards[defId]) reject('invalid_definition', `Unknown shop card definition: ${defId}`);
      }
      const drawCount = effect.drawCount === undefined ? 3 : Math.max(1, Number(effect.drawCount));
      const buyoutVpCost = effect.buyoutVpCost === undefined ? 2 : Math.max(1, Number(effect.buyoutVpCost));
      const awardZone = effect.awardZone === 'hand' ? 'hand' : 'skill';
      const instantWinCardId = typeof effect.instantWinCardId === 'string' && effect.instantWinCardId.length > 0
        ? effect.instantWinCardId
        : undefined;
      const shopDecks = (r.shopDecks ??= Object.create(null));
      if (!shopDecks[p.id]) {
        shopDecks[p.id] = { deck: [...deckCardIds], discard: [] };
      }
      const shopDeck = shopDecks[p.id]!;
      if (shopDeck.deck.length < drawCount && shopDeck.discard.length > 0) {
        shopDeck.deck.push(...shopDeck.discard);
        shopDeck.discard = [];
      }
      const drawn = shopDeck.deck.splice(0, Math.min(drawCount, shopDeck.deck.length));
      if (drawn.length === 0) break;
      r.pendingShopAuction = {
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        controllerId: p.id,
        offeredCardIds: drawn,
        buyoutVpCost,
        awardZone,
        ...(instantWinCardId ? { instantWinCardId } : {}),
        stage: 'controller_pick',
        queue: [p.id],
      };
      stageNextShopAuctionStep(s, ctx);
      break;
    }
    case 'drain_engaged_opponents_mana_or_defeat': {
      const battlefieldId = p.locationId;
      if (!battlefieldId || !isBattlefield(s, battlefieldId)) break;
      const threshold = effect.manaLossThreshold === undefined ? 8 : Math.max(1, Number(effect.manaLossThreshold));
      const opponents = s.players.filter(other =>
        other.id !== p.id &&
        other.status === 'active' &&
        sameBattlefield(s, battlefieldId, other.locationId));
      const defeatedIds: string[] = [];
      for (const opp of opponents) {
        if (isProtectedFromOpponentEffects(s, opp.id, p.id)) continue;
        const before = Math.max(0, opp.mana);
        opp.mana = 0;
        const lost = before;
        if (lost < threshold && !immuneToEffectDefeat(s, opp.id, battlefieldId)) {
          defeatedIds.push(opp.id);
        }
      }
      recordDirectEffectDefeat(s, ctx, battlefieldId, defeatedIds);
      r.events.push({
        type: 'engaged_opponents_mana_drained_or_defeated',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
      });
      break;
    }
    case 'close_same_battlefield_basic_and_both_lose_vp': {
      const battlefieldId = p.locationId;
      if (!battlefieldId || !isBattlefield(s, battlefieldId)) reject('invalid_state', 'Requires controller at a battlefield');
      const targetRef = str(effect.target);
      const targetId = ctx.selections[targetRef]?.[0];
      if (!targetId) reject('invalid_target', 'close_same_battlefield_basic_and_both_lose_vp requires target card');
      const targetCard = card(s, targetId);
      const targetDef = definition(s, targetId);
      if (targetCard.zone !== 'attack_area' || !active(s, targetId) || r.cardState[targetId]?.faceDown ||
          targetDef?.cardType !== 'basic_attack' || isCardCloseForbidden(s, targetId, p.id) ||
          !sameBattlefield(s, battlefieldId, player(s, targetCard.controllerPlayerId).locationId) ||
          (targetCard.controllerPlayerId !== p.id && isProtectedFromOpponentEffects(s, targetCard.controllerPlayerId, p.id))) {
        reject('invalid_target', 'Target must be an active closeable basic_attack at the same battlefield');
      }
      const vpLoss = effect.vpLoss === undefined ? 1 : Math.max(1, Number(effect.vpLoss));
      closeOwnAttack(s, targetCard.controllerPlayerId, targetId);
      p.vp = Math.max(0, p.vp - vpLoss);
      if (targetCard.ownerPlayerId !== p.id) {
        const ownerPlayer = player(s, targetCard.ownerPlayerId);
        ownerPlayer.vp = Math.max(0, ownerPlayer.vp - vpLoss);
      }
      r.events.push({
        type: 'same_battlefield_basic_closed_both_lost_vp',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        cardInstanceId: targetId,
      });
      break;
    }
    case 'optional_pay_mana_or_close_source': {
      if (!active(s, ctx.sourceCardId)) break;
      const manaCost = Math.max(1, Number(effect.manaCost));
      if (p.mana < manaCost) {
        closeOwnAttack(s, p.id, ctx.sourceCardId);
        break;
      }
      const id = nextId(s, 'upkeep');
      r.pendingDecision = {
        id,
        controllerId: p.id,
        target: { id: 'upkeep_pay_or_close', type: 'choice', count: { min: 1, max: 1 }, options: [{ id: 'pay' }, { id: 'close' }] },
        candidates: ['pay', 'close'],
        min: 1,
        max: 1,
        context: structuredClone(ctx),
        remainingEffects: [],
        interaction: {
          kind: 'upkeep_pay_or_close_v1',
          template: 'target',
          visibility: 'owner_only',
          cancelPolicy: 'forbidden',
          sourceCardInstanceId: ctx.sourceCardId,
          abilityId: ctx.abilityId,
          createdRevision: r.revision + 1,
          continuationRef: `${id}:continuation`,
          controllerId: p.id,
          manaCost,
          constraints: { kind: 'target', targetKind: 'choice', min: 1, max: 1, distinct: true },
        },
      };
      break;
    }
    case 'increment_source_permanent_power': {
      const amount = effect.amount === undefined ? 1 : Math.max(1, Number(effect.amount));
      const maxBonus = effect.maxBonus === undefined ? 7 : Math.max(1, Number(effect.maxBonus));
      const cs = r.cardState[ctx.sourceCardId] ?? (r.cardState[ctx.sourceCardId] = { active: false, faceDown: false, playedRound: 0 });
      cs.permanentPowerBonus = Math.min(maxBonus, (cs.permanentPowerBonus ?? 0) + amount);
      r.events.push({
        type: 'source_permanent_power_incremented',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
      });
      break;
    }
    case 'defeat_and_close_attribute_controllers_at_battlefield': {
      const battlefieldId = p.locationId;
      if (!battlefieldId || !isBattlefield(s, battlefieldId)) break;
      const attr = str(effect.attribute);
      const defeatedIds: string[] = [];
      for (const targetPlayer of s.players) {
        if (targetPlayer.status !== 'active' || !sameBattlefield(s, battlefieldId, targetPlayer.locationId)) continue;
        if (targetPlayer.id !== p.id && isProtectedFromOpponentEffects(s, targetPlayer.id, p.id)) continue;
        const matchingCards = s.cards.filter(c =>
          c.controllerPlayerId === targetPlayer.id &&
          c.zone === 'attack_area' &&
          active(s, c.instanceId) &&
          !r.cardState[c.instanceId]?.faceDown &&
          getEffectiveCardAttributes(s, c.instanceId).includes(attr));
        if (matchingCards.length === 0) continue;
        for (const mc of matchingCards) {
          if (!isCardCloseForbidden(s, mc.instanceId, p.id)) {
            closeOwnAttack(s, targetPlayer.id, mc.instanceId);
          }
        }
        if (!immuneToEffectDefeat(s, targetPlayer.id, battlefieldId)) {
          defeatedIds.push(targetPlayer.id);
        }
      }
      recordDirectEffectDefeat(s, ctx, battlefieldId, defeatedIds);
      r.events.push({
        type: 'attribute_controllers_defeated_and_closed',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
      });
      break;
    }
    case 'gain_next_round_total_power_from_selected_attack': {
      const battlefieldId = p.locationId;
      if (!battlefieldId || !isBattlefield(s, battlefieldId)) reject('invalid_state', 'Requires controller at a battlefield');
      const targetRef = str(effect.target);
      const targetId = ctx.selections[targetRef]?.[0];
      if (!targetId) reject('invalid_target', 'gain_next_round_total_power_from_selected_attack requires target attack');
      const targetCard = card(s, targetId);
      if (targetCard.zone !== 'attack_area' || !active(s, targetId) || r.cardState[targetId]?.faceDown ||
          targetCard.controllerPlayerId === p.id ||
          !sameBattlefield(s, battlefieldId, player(s, targetCard.controllerPlayerId).locationId) ||
          isProtectedFromOpponentEffects(s, targetCard.controllerPlayerId, p.id)) {
        reject('invalid_target', 'Target must be an active opponent attack at the same battlefield');
      }
      const power = Math.max(0, calculateCardPower(s, targetId).value);
      r.ongoingEffects.push({
        id: nextId(s, 'next-round-total-power'),
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        controllerId: p.id,
        starts: 'next_round',
        duration: 'next_round',
        startRound: s.round.roundNumber,
        expiresAtRound: s.round.roundNumber + 2,
        cleanup: 'expire_after_duration',
        sourceMustRemainActive: false,
        ruleModifiers: [{
          sourceCardId: ctx.sourceCardId,
          controllerId: p.id,
          definition: {
            id: 'battle_total_power',
            operation: 'add',
            rule: 'battle.totalPower',
            scope: { subject: 'controller' },
            value: power,
          },
        }],
        publicZones: [],
      });
      r.events.push({
        type: 'next_round_total_power_scheduled',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        cardInstanceId: targetId,
      });
      break;
    }
    case 'grant_post_activation_basic_power_and_same_attr_bonus': {
      const basicPowerBonus = effect.basicPowerBonus === undefined ? 2 : Math.max(1, Number(effect.basicPowerBonus));
      const sameAttributeTotalPowerBonus = effect.sameAttributeTotalPowerBonus === undefined ? 3 : Math.max(1, Number(effect.sameAttributeTotalPowerBonus));
      const minSameAttributeAttacks = effect.minSameAttributeAttacks === undefined ? 2 : Math.max(2, Number(effect.minSameAttributeAttacks));
      const seq = ++r.sequence;
      (r.postActivationBasicPowerBuffs ??= []).push({
        round: s.round.roundNumber,
        controllerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        activatedAtSequence: seq,
        basicPowerBonus,
        sameAttributeTotalPowerBonus,
        minSameAttributeAttacks,
      });
      r.events.push({
        type: 'post_activation_basic_power_buff_granted',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
      });
      break;
    }
    case 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss': {
      const targetRef = str(effect.target);
      const attr = str(effect.attribute);
      const targetId = ctx.selections[targetRef]?.[0];
      if (!targetId) reject('invalid_target', 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss requires target card');
      const targetCard = card(s, targetId);
      definition(s, targetId);
      if (targetCard.controllerPlayerId !== p.id || !['hand', 'deck'].includes(targetCard.zone) ||
          !matchesResidualAttributeBasic(s, targetId, attr)) {
        reject('invalid_target', 'Target must be a controller basic_attack with matching attribute in hand or deck');
      }
      const extraCost = Number(effect.extraUseManaCost ?? 0);
      const phaseActionKey = `phase_action:${s.round.roundNumber}:${ctx.sourceCardId}:${ctx.abilityId}`;
      const usedCount = r.abilityUsage[phaseActionKey] ?? 0;
      if (usedCount >= 2 && extraCost > 0) {
        if (p.mana < extraCost) reject('insufficient_mana', 'Insufficient mana for extra use');
        spendMana(s, p.id, extraCost);
      }
      moveCard(s, targetId, 'attack_area');
      targetCard.visibility = { scope: 'public' };
      r.cardState[targetId] = {
        active: true,
        faceDown: false,
        playedRound: s.round.roundNumber,
        playedAtSequence: ++r.sequence,
        revealedByFaceUpPlay: true,
        residualUntilBattleLoss: true,
      };
      recordFirstActivationRound(s, targetId);
      r.events.push({
        type: 'residual_attribute_basic_added_to_attack',
        playerId: p.id,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        cardInstanceId: targetId,
      });
      break;
    }
    case ENCOUNTER_DISCARD_POWER_EFFECT: {
      const target = a.targets[0];
      const selected = referencedPlayerIds(s, ctx, effect);
      if (!isAcceptedEncounterDiscardPowerAbility(a) || phase(s) !== 'combat' ||
          !active(s, ctx.sourceCardId) || !target || selected.length !== 1 ||
          !candidates(s, ctx, target).includes(selected[0]!)) {
        reject('illegal_target', 'Encountered opponent is no longer eligible');
      }
      const opponentId = selected[0]!;
      const handIds = () => s.cards.filter(card => card.ownerPlayerId === opponentId && card.zone === 'hand').map(card => card.instanceId);
      if (!handIds().length) reject('resolution_failed', 'Empty-hand outcome awaits the encounter-discard rule');
      const destination = p.locationId!;
      resolveEffect(s, ctx, { type: 'move_player', targetRef: effect.targetRef, to: destination });
      if (player(s, opponentId).locationId !== destination || isProtectedFromOpponentEffects(s, opponentId, ctx.controllerId)) break;
      const liveHand = handIds();
      if (!liveHand.length) reject('resolution_failed', 'Empty-hand outcome awaits the encounter-discard rule');
      const [discarded] = pickRandom(s, liveHand, 1);
      const basePower = baseCardPower(s, discarded!).value;
      moveCard(s, discarded!, 'discard');
      const discardedCard = card(s, discarded!);
      discardedCard.visibility = { scope: 'public' };
      const physical = runtime(s).cardState[discarded!];
      if (physical) physical.faceDown = false;
      const opponents = (selectorPlayerIds(s, ctx, 'opponents_at_same_battlefield') ?? []).filter(id =>
        !isProtectedFromOpponentEffects(s, id, ctx.controllerId));
      if (opponents.length) installCreatedPowerModifier(s, ctx, {
        modifier: { type: 'power_bonus', operation: 'add', aggregate: 'total', amount: -basePower,
          scope: { subject: 'explicit_ids', playerIds: opponents } },
      });
      break;
    }
    case 'move_player': {
      const requestedMovers = referencedPlayerIds(s, ctx, effect);
      const moverIds = requestedMovers.filter(id => !isProtectedFromEffectContext(s,ctx,id));
      const movers = requestedMovers.length ? moverIds.map(id => player(s, id)) : [p];
      const toRef = str(effect.to);
      const destination = ctx.selections[toRef]?.[0] ?? (toRef ? literalLocationId(s, toRef) : undefined);
      for (const mover of movers) {
        if (!destination) break;
        const from = mover.locationId;
        // D5 · movement_lock：进入被锁地点或从被锁地点离开，都不是合法移动。
        if (movementLockAt(s, destination, mover.id).blocksEntry || movementLockAt(s, from, mover.id).blocksExit ||
            isMovementEdgeForbidden(s, mover.id, from, destination)) {
          reject('movement_locked', 'An event or card modifier forbids movement along this edge');
        }
        const preEntry = preEntryEngagedPlayerIds(s, from, destination);
        mover.locationId = destination as LocationId;
        recordMovementForAbilityRuntime(s, mover.id, from, destination);
        processEvent(s, { id: nextId(s, 'enter-location'), type: 'after_controller_enters_location', playerId: mover.id, locationId: destination, locationChanged: from !== destination, preEntryEngagedPlayerIds: preEntry });

      }
      recordBinding(ctx, effect, destination && movers.length ? movers.length : 0, movers.map(mover => mover.id));
      break;
    }
    case 'shuffle_zone_into_deck':
      s.cards.filter(c => c.ownerPlayerId === p.id && c.zone === node(effect.from).zone).forEach(c => moveCard(s, c.instanceId, 'deck'));
      shuffle(s, p.id); break;
    case 'shuffle_deck': shuffle(s, p.id); break;
    case 'store_card_value': {
      const source = card(s, ctx.sourceCardId), physical = r.cardState[ctx.sourceCardId];
      if (!isStoredCardValueId(effect.id) || !declaredStoredCardValueIds(definition(s, ctx.sourceCardId) as unknown as RuleNode).has(effect.id) ||
        !['field','attack_area'].includes(source.zone) || physical?.active !== true || physical.faceDown === true) {
        reject('invalid_card_value', 'Stored card value requires a declared active physical source');
      }
      const value = numeric(s, ctx, effect.value);
      if (!Number.isFinite(value)) reject('invalid_card_value', 'Stored card values must be finite');
      (physical.values ??= Object.create(null))[effect.id] = value;
      break;
    }
    case 'create_card': {
      // count 默认 1；允许多张（"将 2 张游戏外的起源弹加入手牌"）。
      const copies = Math.max(1, Math.trunc(numeric(s, ctx, effect.count ?? 1)));
      const zone = str(node(effect.to).zone);
      const created: string[] = [];
      for (let index = 0; index < copies; index += 1) {
        const id = nextId(s, 'created');
        s.cards.push({ instanceId: id, definitionId: str(effect.cardId), ownerPlayerId: p.id, controllerPlayerId: p.id,
          zone, visibility: { scope: 'owner_only', ownerPlayerId: p.id }, generatedBy: ctx.sourceCardId });
        created.push(id);
      }
      recordBinding(ctx, effect, created.length, [p.id], s, created);
      // 升华技解锁 = 卡牌被放进技能区，这就是 A4 的进入时点。
      if (zone === 'skill') for (const id of created) emitSkillZoneEntry(s, id);
      for (const next of nodes(effect.then)) resolveEffect(s, ctx, next); break;
    }
    case 'reverse_situation_and_event_power_modifiers': {
      installAnchoredReversal(s,ctx);
      break;
    }
    case 'close_cards': {
      if (a.id === THRUD_TERMINAL) {
        if (!isPlayedThrudTerminal(s, card(s, ctx.sourceCardId), a, ctx.event))
          reject('unsupported', 'Not a trusted Thrud terminal close');
        const ids = s.cards.filter(target => target.instanceId !== ctx.sourceCardId &&
          THRUD_CLOSE_IDS.includes(target.definitionId) && ['attack_area', 'field'].includes(target.zone) &&
          active(s, target.instanceId)).map(target => target.instanceId);
        for (const id of ids) {
          const target = s.cards.find(c => c.instanceId === id);
          if (target && ['attack_area', 'field'].includes(target.zone) && active(s, id) && !isBoudicaOpponentCloseForbidden(s, id, p.id))
            closeOwnAttack(s, target.controllerPlayerId, id);
        }
        break;
      }
      if (effect.selection === 'all' && Array.isArray(effect.cardIds) && effect.cardIds.length > 0) {
        const wanted = new Set(effect.cardIds.map(String));
        const matching = s.cards.filter(c =>
          c.controllerPlayerId === ctx.controllerId &&
          wanted.has(c.definitionId) &&
          ['attack_area', 'field'].includes(c.zone) &&
          runtime(s).cardState[c.instanceId]?.active === true &&
          !runtime(s).cardState[c.instanceId]?.faceDown);
        let closed = 0;
        for (const candidate of matching) {
          if (isCardCloseForbidden(s, candidate.instanceId)) continue;
          closeOwnAttack(s, candidate.controllerPlayerId, candidate.instanceId);
          closed++;
        }
        if (str(effect.resultVar)) ctx.variables[str(effect.resultVar)] = closed;
        recordBinding(ctx, effect, closed);
        break;
      }
      if (effect.ratio === 'half_ceil' && str(effect.cardId)) {
        const targetDefId = str(effect.cardId);
        const matching = s.cards.filter(c =>
          c.controllerPlayerId === ctx.controllerId &&
          c.definitionId === targetDefId &&
          ['attack_area', 'field'].includes(c.zone) &&
          runtime(s).cardState[c.instanceId]?.active === true &&
          !runtime(s).cardState[c.instanceId]?.faceDown);
        const toCloseCount = Math.ceil(matching.length / 2);
        let closed = 0;
        for (const candidate of matching) {
          if (closed >= toCloseCount) break;
          if (isCardCloseForbidden(s, candidate.instanceId)) continue;
          closeOwnAttack(s, candidate.controllerPlayerId, candidate.instanceId);
          closed++;
        }
        if (str(effect.resultVar)) ctx.variables[str(effect.resultVar)] = closed;
        recordBinding(ctx, effect, closed);
        break;
      }
      const ref = str(effect.target), declaration = a.targets.find(t => t.id === ref && t.type === 'card_instance');
      if (!declaration || !Object.prototype.hasOwnProperty.call(ctx.selections, ref)) reject('invalid_target', 'Closing requires a declared selected card target');
      const ids = [...new Set(ctx.selections[ref] ?? [])];
      for (const id of ids) {
        const target = card(s,id), state = runtime(s).cardState[id];
        if (id === ctx.sourceCardId || !['attack_area','field'].includes(target.zone) || !state?.active || state.faceDown) reject('illegal_target','Close target is no longer an active board card');
      }
      let closed = 0;
      const affectedPlayers = new Set<string>();
      const affectedCards: string[] = [];
      for (const id of ids) {
        const target = card(s,id);
        if (isProtectedFromEffectContext(s,ctx,target.controllerPlayerId) || isCardCloseForbidden(s,id,ctx.controllerId)) continue;
        affectedPlayers.add(target.controllerPlayerId);
        affectedCards.push(id);
        closeOwnAttack(s,target.controllerPlayerId,id);closed++;
      }
      if (str(effect.resultVar)) ctx.variables[str(effect.resultVar)] = ids.length;
      if (ctx.skillUseProtection) recordBinding(ctx,effect,closed,[...affectedPlayers],s,affectedCards);
      else recordBinding(ctx,effect,closed);
      break;
    }


    case ENKIDU_ARMAMENT_DISCARD_EFFECT: {
      const selected=ctx.selections[ENKIDU_ARMAMENT_PREFIX]??[];
      const available=enkiduPrefixCandidates(s,ctx.sourceCardId,a);
      const prefix=available.slice(0,selected.length);
      if(!available.length || selected.length!==prefix.length || new Set(selected).size!==selected.length || prefix.some(id=>!selected.includes(id)))
        reject('illegal_target','Enkidu can discard only consecutive cards from the top of this physical stack');
      if(!prefix.length)break;
      const attrs=[...new Set(prefix.flatMap(id=>{
        const d=r.pack.cards[card(s,id).definitionId];
        return Array.isArray(d?.cardFace.attributes)?d.cardFace.attributes.filter((v):v is string=>typeof v==='string'):[];
      }))];
      for(const id of prefix)moveCard(s,id,'discard');
      const physical=r.cardState[ctx.sourceCardId];
      const top=enkiduStackContents(s,card(s,ctx.sourceCardId))[0];
      if(physical){
        const next=top?r.pack.cards[top.definitionId]?.cardFace.attributes:undefined;
        if(Array.isArray(next))physical.attributeOverrides=[...next];
        else delete physical.attributeOverrides;
      }
      if(attrs.length)for(const receiver of s.cards.filter(c=>c.controllerPlayerId===p.id && c.zone==='attack_area' &&
          active(s,c.instanceId) && !r.cardState[c.instanceId]?.faceDown && isAttack(definition(s,c.instanceId)))) {
        r.ongoingEffects.push({id:nextId(s,'enkidu-armament-attributes'),sourceCardId:receiver.instanceId,abilityId:a.id,controllerId:p.id,
          starts:'immediate',duration:'this_round',startRound:s.round.roundNumber,expiresAtRound:s.round.roundNumber+1,
          cleanup:'expire_after_duration',sourceMustRemainActive:true,publicZones:[],
          ruleModifiers:[{sourceCardId:receiver.instanceId,controllerId:p.id,definition:{rule:'card.attributes',operation:'add',scope:{object:'source_card'},attributes:attrs}}]});
      }
      break;
    }
    case ENKIDU_ARMAMENT_STACK_EFFECT: {
      const chosen=ctx.selections[ENKIDU_ARMAMENT_HAND]??[];
      if(chosen.length!==1 || !enkiduStackCandidates(s,ctx.sourceCardId,a).includes(chosen[0]!))
        reject('illegal_target','Enkidu can only stack a physical basic attack from their own hand');
      const physical=card(s,chosen[0]!);
      physical.zone=enkiduStackZone(ctx.sourceCardId);
      physical.visibility={scope:'owner_only',ownerPlayerId:p.id};
      // Moving the chosen hand instance to the end records stack order without disturbing the deck or other hand cards.
      s.cards=s.cards.filter(c=>c.instanceId!==physical.instanceId).concat(physical);
      const top=definition(s,ctx.sourceCardId)?.cardFace.attributes;
      r.cardState[ctx.sourceCardId]!.attributeOverrides=Array.isArray(top)?[...top]:[];
      break;
    }
    case SHUTEN_PLACE: {
      const c=card(s,ctx.sourceCardId), selected=ctx.selections['banquet-battlefield'] ?? [], field=selected[0];
      if (!isShutenBanquetAbility(a,c.definitionId) || c.ownerPlayerId!==p.id || c.controllerPlayerId!==p.id ||
          p.servantCardId!=='servant.shuten' || c.zone!=='skill' || phase(s)!=='preparation' ||
          s.round.prioritySeat!==p.seat || selected.length!==1 || !isBattlefield(s,field) ||
          !getEnabledLocations(s.map,s.locationConfig).some(l=>l.id===field) || isClosedBattlefield(s,field!))
        reject('illegal_target','Banquet must be placed at an enabled battlefield from its own skill zone');
      if (p.mana<2) reject('insufficient_mana','Banquet costs 2 mana');
      spendMana(s,p.id,2);
      moveCard(s,c.instanceId,'field');
      r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,boardLocationId:field!};
      r.events.push({type:'card_placed',playerId:p.id,sourceCardId:c.instanceId,abilityId:a.id,cardInstanceId:c.instanceId,toZone:'field',details:{locationId:field!}});
      break;
    }
    case ENKIDU_ENUMA_DOUBLE:
    case ENKIDU_ENUMA_LOCK: {
      if(!enumaReady(s,ctx.sourceCardId,a))reject('illegal_action','Enuma Elish requires the live original attack in the action phase');
      const r=runtime(s);
      if (effect.type===ENKIDU_ENUMA_DOUBLE) {
        const ids=ctx.selections[ENKIDU_ENUMA_COMPANION]??[];
        if ((ctx.selections[ENKIDU_ENUMA_OPTION]??[])[0]!=='double' ||
            ids.length!==1 || !enumaCompanions(s,ctx.sourceCardId,p.id).includes(ids[0]!))
          reject('illegal_target','Select the other powered physical attack from the two regular attack slots');
        const receiver=ids[0]!;
        r.ongoingEffects.push({id:nextId(s,'enkidu-enuma-double'),sourceCardId:ctx.sourceCardId,abilityId:a.id,controllerId:p.id,
          starts:'immediate',duration:'this_round',startRound:s.round.roundNumber,expiresAtRound:s.round.roundNumber+1,
          cleanup:'expire_after_duration',sourceMustRemainActive:true,publicZones:[],
          ruleModifiers:[{sourceCardId:receiver,controllerId:p.id,definition:{rule:'attack.currentPower',operation:'multiply',scope:{object:'source_card',enumaPlaySequence:r.cardState[ctx.sourceCardId]?.playedAtSequence,companionPlaySequence:r.cardState[receiver]?.playedAtSequence},value:2}}]});
      } else {
        const loc=p.locationId;
        if ((ctx.selections[ENKIDU_ENUMA_OPTION]??[])[0]!=='lock' || !loc || !isBattlefield(s,loc) || isClosedBattlefield(s,loc))
          reject('illegal_action','Enuma Elish lock requires an open battlefield');
        r.ongoingEffects.push({id:nextId(s,'enkidu-enuma-lock'),sourceCardId:ctx.sourceCardId,abilityId:a.id,controllerId:p.id,
          starts:'immediate',duration:'this_round',startRound:s.round.roundNumber,expiresAtRound:s.round.roundNumber+1,
          cleanup:'expire_after_duration',sourceMustRemainActive:true,publicZones:[],
          ruleModifiers:[{sourceCardId:ctx.sourceCardId,controllerId:p.id,definition:{rule:ENKIDU_ENUMA_LOCK,scope:{locationId:loc,enumaPlaySequence:r.cardState[ctx.sourceCardId]?.playedAtSequence}}}]});
      }
      break;
    }
    case ENKIDU_CHAINS_EFFECT: {
      const source=card(s,ctx.sourceCardId);
      if (!isEnkiduChains(a,source.definitionId) || effect.targetRef!=='opponents' ||
          phase(s)!=='combat' || source.controllerPlayerId!==p.id || !active(s,source.instanceId) ||
          !isBattlefield(s,p.locationId) || isClosedBattlefield(s,p.locationId))
        reject('illegal_action','Chains of Heaven requires a live battle-phase source');
      const live=selectorPlayerIds(s,ctx,'engaged_opponents') ?? [];
      const chosen=referencedPlayerIds(s,ctx,effect);
      if (chosen.length!==live.length || new Set(chosen).size!==chosen.length || chosen.some(id=>!live.includes(id)))
        reject('illegal_target','Chains of Heaven binds only the current engaged opponents');
      const playerIds=chosen.filter(id=>!isProtectedFromOpponentEffects(s,id,p.id));
      if (!playerIds.length) break;
      const startRound=s.round.roundNumber;
      r.ongoingEffects.push({id:nextId(s,'enkidu-chains'),sourceCardId:source.instanceId,abilityId:a.id,
        controllerId:p.id,starts:'immediate',duration:'round_count',startRound,expiresAtRound:startRound+2,cleanup:'',sourceMustRemainActive:false,
        ruleModifiers:[{controllerId:p.id,sourceCardId:source.instanceId,
          definition:{rule:ENKIDU_CHAINS_EFFECT,scope:{playerIds}}}],publicZones:[]});
      break;
    }
    case BOUDICA_OATH_ARM: {
      const source=card(s,ctx.sourceCardId), selection=ctx.selections.luck??[];
      const discarded=selection.length===1?s.cards.find(c=>c.instanceId===selection[0]):undefined;
      if (!isBoudicaOathAdvance(a,source.definitionId) || phase(s)!=='advance' ||
          source.ownerPlayerId!==p.id || source.controllerPlayerId!==p.id ||
          p.servantCardId!=='servant.boudica' || !discarded || discarded.ownerPlayerId!==p.id ||
          !isBattleCloseDrawPlayLuck(discarded)) reject('invalid_target','Oath Sword requires the successfully discarded Luck card');
      // When draw recycles the discard pile, Luck need not still be in discard.
      const ordering=orderedRoundPlayers(s), index=ordering.findIndex(x=>x.id===p.id);
      if (index<0) break;
      const startRound=s.round.roundNumber;
      if (r.ongoingEffects.some(o=>o.abilityId===a.id && o.controllerId===p.id && o.startRound===startRound)) break;
      r.ongoingEffects.push({id:nextId(s,'boudica-oath'),sourceCardId:source.instanceId,abilityId:a.id,controllerId:p.id,
        starts:'immediate',duration:'this_round',startRound,expiresAtRound:startRound+1,cleanup:'',sourceMustRemainActive:false,publicZones:[],
        ruleModifiers:[{controllerId:p.id,sourceCardId:source.instanceId,
          definition:{rule:'battle.totalPower',operation:'add',value:5,scope:{subject:'controller'}}},
          {controllerId:p.id,sourceCardId:source.instanceId,definition:{rule:BOUDICA_OATH_ARM,laterPlayers:ordering.length-index-1}}]});
      break;
    }

    case SHUTEN_DELIRIUM: {
      const source=card(s,ctx.sourceCardId);
      if (!isShutenDelirium(a,source.definitionId) || !shutenBattleStart.has(s) ||
          ctx.event?.type!=='controller_combat_action_window' || phase(s)!=='combat' ||
          p.servantCardId!=='servant.shuten' || p.status!=='active' ||
          source.zone!=='attack_area' || !active(s,source.instanceId) || r.cardState[source.instanceId]?.faceDown ||
          source.controllerPlayerId!==p.id || !isBattlefield(s,p.locationId) || isClosedBattlefield(s,p.locationId)) break;
      const participants=selectorPlayerIds(s,ctx,'battle_participants_at_current_battlefield')??[];
      if (participants.length<2) break;
      const cardIds=s.cards.filter(c=>participants.includes(c.controllerPlayerId) &&
        !isProtectedFromOpponentEffects(s,c.controllerPlayerId,p.id) && c.zone==='attack_area' &&
        definition(s,c.instanceId)?.cardType==='basic_attack' && active(s,c.instanceId) &&
        !r.cardState[c.instanceId]?.faceDown && !r.cardState[c.instanceId]?.temporaryAttack).map(c=>c.instanceId);
      if (!cardIds.length) break;
      const startRound=s.round.roundNumber;
      r.ongoingEffects.push({id:nextId(s,'shuten-delirium'),sourceCardId:source.instanceId,abilityId:a.id,
        controllerId:p.id,starts:'immediate',duration:'round_count',startRound,expiresAtRound:startRound+1,cleanup:'',
        ruleModifiers:[{controllerId:p.id,sourceCardId:source.instanceId,
          definition:{rule:SHUTEN_DELIRIUM,scope:{cardIds}}}],publicZones:[]});
      break;
    }

    case SHUTEN_PAYOUT: {
      const c=card(s,ctx.sourceCardId), cs=r.cardState[c.instanceId], event=ctx.event, terminal=r.pendingBattleTerminalEvent;
      const phaseId='battle-phase:'+s.round.roundNumber, location=cs?.boardLocationId;
      if (!isShutenBanquetAbility(a,c.definitionId) || c.zone!=='field' || !active(s,c.instanceId) ||
          c.ownerPlayerId!==p.id || c.controllerPlayerId!==p.id || cs?.playedRound!==s.round.roundNumber ||
          !location || !isBattlefield(s,location) || event?.type!=='after_battle_ended' || terminal?.id!==event.id ||
          event.id!==phaseId+':after_battle_ended' || terminal.battlePhaseResolutionId!==phaseId) break;
      const recipients=s.players.filter(q=>q.status==='active' && q.locationId===location)
        .filter(q=>!isProtectedFromOpponentEffects(s,q.id,p.id) && !isLocationResourceGainForbidden(s,q.id,'vp'));
      for (const q of recipients) {
        q.vp+=1;
        r.events.push({type:'victory_points_adjusted',playerId:q.id,sourceCardId:c.instanceId,abilityId:a.id,delta:1});
      }
      break;
    }
    case SHUTEN_RETURN: {
      const c=card(s,ctx.sourceCardId);
      if (isShutenBanquetAbility(a,c.definitionId) && ctx.event?.type==='round_end' && phase(s)==='round_end' &&
          c.zone==='field' && r.cardState[c.instanceId]?.playedRound===s.round.roundNumber) moveCard(s,c.instanceId,'skill');
      break;
    }
    case SHUTEN_DECK_EFFECT: {
      const source=card(s,ctx.sourceCardId), targets=ctx.selections['engaged-opponent'] ?? [];
      const target=targets.length===1 ? s.players.find(q=>q.id===targets[0]) : undefined;
      const field=p.locationId;
      if (!isShutenDeckFraction(a,source.definitionId) || !active(s,source.instanceId) ||
          p.servantCardId!=='servant.shuten' || source.ownerPlayerId!==p.id || source.controllerPlayerId!==p.id ||
          !target || target.id===p.id || target.status!=='active' || !field || target.locationId!==field ||
          !isBattlefield(s,field) || isClosedBattlefield(s,field) || phase(s)!=='combat')
        reject('illegal_target','Shuten requires one engaged opponent on the same open battlefield');
      const size=node(modeState(s).shutenStartingDeckSizes)[target.id];
      if (!Number.isSafeInteger(size) || Number(size)<1) reject('invalid_state','Missing Shuten starting deck receipt');
      if (isProtectedFromOpponentEffects(s,target.id,p.id)) break;
      const deck=s.cards.filter(c=>c.ownerPlayerId===target.id && c.zone==='deck');
      const remove=deck.slice(0,Math.ceil(Number(size)/4));
      remove.forEach(c=>moveCard(s,c.instanceId,'removed_from_game'));
      if (remove.length===deck.length && !immuneToEffectDefeat(s,target.id,field))
        recordDirectEffectDefeat(s,ctx,field,[target.id]);
      break;
    }
    case NERO_ORDER: {
      const source=card(s,ctx.sourceCardId), selected=ctx.selections.position ?? [];
      const position=selected[0];
      if (!isNeroPreparationOrder(a,source.definitionId) || s.round.activePhase!=='preparation' ||
          s.round.prioritySeat!==p.seat || p.servantCardId!=='servant.nero' || source.ownerPlayerId!==p.id ||
          source.controllerPlayerId!==p.id || !['hand','skill'].includes(source.zone) ||
          readNeroRoundOrder(s)?.round===s.round.roundNumber || selected.length!==1 || (position!=='first' && position!=='last'))
        reject('illegal_target','Invalid Nero turn-order choice');
      if (p.mana<2) reject('insufficient_mana','Emperor Privilege costs 2 mana');
      spendMana(s,p.id,2);
      modeState(s).neroRoundOrder={round:s.round.roundNumber,playerId:p.id,sourceId:source.instanceId,position} satisfies NeroRoundOrder;
      break;
    }
    case ARTHUR_GROWTH: {
      const source=card(s,ctx.sourceCardId);
      if (!isArthurExcaliburGrowth(a,source.definitionId) || source.ownerPlayerId!==p.id ||
          source.controllerPlayerId!==p.id || !active(s,source.instanceId)) reject('illegal_target','Invalid Excalibur source');
      const ids=ctx.selections.skills ?? [];
      const bought=arthurExcaliburRemovals(s,source.instanceId);
      if (new Set(ids).size!==ids.length || bought.length+ids.length>3 ||
          ids.some(id=>{const c=card(s,id); return bought.includes(id) || !ARTHUR_SKILLS.includes(c.definitionId) ||
            c.ownerPlayerId!==p.id || c.controllerPlayerId!==p.id || !['skill','attack_area','hand','deck','discard'].includes(c.zone);}))
        reject('illegal_target','Select only distinct own Arthur skills still in play');
      const moved=ids.filter(id=>moveCard(s,id,'removed_from_game')===1);
      if (moved.length) modeState(s).arthurExcaliburRemovals={...node(modeState(s).arthurExcaliburRemovals),[source.instanceId]:[...bought,...moved]};
      break;
    }
    case 'increase_this_card_mana_cost': {
      const event = ctx.event, source = card(s,ctx.sourceCardId);
      const physicalPlay = event?.playedCards?.some(c=>c.instanceId===source.instanceId && c.controllerId===p.id && !c.faceDown);
      // Synthetic repeats of an on-play effect are not a fresh paid/waived physical play.
      if (a.id !== 'sc-cu-1.cost-increase' || !isCuCostGrowthDefinition(definition(s,source.instanceId)) ||
          event?.type !== 'on_card_played' || !/^play-\d+$/.test(event.id) || event.sourceCardId !== source.instanceId ||
          event.playerId !== p.id || source.controllerPlayerId !== p.id || !physicalPlay || !active(s,source.instanceId)) break;
      const next = cuCostGrowthFor(s,source.instanceId) + 2;
      if (!Number.isSafeInteger(next) || next < 2 || next % 2 !== 0) reject('invalid_state','Invalid Cu cost growth');
      modeState(s).cuPhysicalCostGrowth = {...node(modeState(s).cuPhysicalCostGrowth),[source.instanceId]:next};
      break;
    }
    case 'settle_cu_participant_vp': {
      const source = card(s,ctx.sourceCardId), terminal = r.pendingBattleTerminalEvent;
      const phaseId = 'battle-phase:' + s.round.roundNumber;
      if (source.definitionId !== 'servant.cu.skill.sc-cu-3' || source.controllerPlayerId !== p.id ||
          a.id !== 'sc-cu-3.gouging-soaring-spear' || !active(s,source.instanceId) || !terminal ||
          terminal.id !== phaseId+':after_battle_ended' || terminal.battlePhaseResolutionId !== phaseId ||
          ctx.event?.type !== 'after_battle_ended' || ctx.event.id !== terminal.id ||
          r.battleTerminalRefundEventId !== terminal.id) break;
      // Frozen outcomes, not current positions: post-battle movement must not change the affected seats.
      const outcomes = (terminal.battleOutcomes ?? []).filter(outcome => outcome.participantPlayerIds?.includes(p.id));
      if (outcomes.length !== 1) break;
      const outcome = outcomes[0]!;
      const opponents = [...new Set(outcome.participantPlayerIds)].filter(id => id !== p.id);
      if (!opponents.length || opponents.some(id => !s.players.some(candidate => candidate.id === id))) break;
      const n = opponents.length;
      resolveEffect(s, ctx, {type:'adjust_victory_points', amount:n});
      if (outcome.winnerPlayerIds.includes(p.id)) {
        const target = '__cu_terminal_opponents';
        resolveEffect(s, {...ctx,selections:{...ctx.selections,[target]:opponents}}, {type:'adjust_victory_points',targetRef:target,amount:-n});
      }
      break;
    }
    case 'replace_location_event_from_deck': {
      const source=card(s,ctx.sourceCardId);
      if (a.id!==ISKANDAR_REPLACE || source.controllerPlayerId!==p.id || !canReplaceIskandarEvent(s,source.instanceId) ||
          s.round.activePhase!=='action' || ctx.event || Object.keys(ctx.variables).length || Object.keys(ctx.selections).length) reject('illegal_action','Event replacement needs an action battlefield and two event cards');
      const options=iskandarPlacementOptions(s,p.locationId!);
      if (!options.length) reject('illegal_target','There is no event at the current battlefield');
      openIskandarDecision(s,ctx,ISKANDAR_DISCARD_EVENT,options);
      break;
    }
    case 'schedule_deployment_on_battle_win': {
      const source = card(s,ctx.sourceCardId);
      if (a.id !== VLAD_DEFEND || source.definitionId !== VLAD_SOURCE || source.ownerPlayerId !== p.id ||
          source.controllerPlayerId !== p.id || s.round.activePhase !== 'battle' || !isBattlefield(s,p.locationId)) {
        reject('illegal_action','Deferred deployment requires Vlad at a battlefield in combat');
      }
      const rows = vladDeployments(s).filter(row => row.sourceId !== ctx.sourceCardId);
      rows.push({sourceId:ctx.sourceCardId,playerId:p.id,locationId:p.locationId!,round:s.round.roundNumber,due:s.round.roundNumber+1,confirmed:false});
      modeState(s).vladDeployments=rows;
      break;
    }
    case 'create_modifier': {
      if (node(effect.modifier).rule === 'card.manaCost') {
        const step = sourceReplayCostStep(a), event = ctx.event, source = card(s,ctx.sourceCardId);
        if (!step || !exactRestoreValue(a.effects[0],effect)) reject('unsupported', 'Unsupported permanent physical source cost modifier');
        if (event?.type !== 'on_card_played' || !/^play-\d+$/.test(event.id) ||
            event.sourceCardId !== source.instanceId || event.playerId !== p.id ||
            source.controllerPlayerId !== p.id || !active(s,source.instanceId) ||
            !event.playedCards?.some(x=>x.instanceId===source.instanceId && x.controllerId===p.id && !x.faceDown)) break;
        const counts = (r.cardPlayCountByInstance ??= {});
        const next = (counts[source.instanceId] ?? 0) + 1;
        if (!Number.isSafeInteger(next * step)) reject('invalid_state','Physical source cost growth overflow');
        counts[source.instanceId] = next;
        break;
      }
      if (a.id === VLAD_DEFEND && card(s,ctx.sourceCardId).definitionId === VLAD_SOURCE &&
          node(node(effect.modifier).scope).subject === 'players_moved_into_current_battlefield') {
        const totals=r.roundTotalPowerAdjustments;
        if (totals.round!==s.round.roundNumber) reject('invalid_state','Round power adjustment ledger is stale');
        const moved = new Set(r.playersMovedThisRound.filter(entry=>entry.locationId===p.locationId).map(entry=>entry.playerId));
        for (const peer of s.players) if (peer.status==='active' && peer.locationId===p.locationId && moved.has(peer.id) &&
            !isProtectedFromOpponentEffects(s,peer.id,p.id)) totals.byPlayer[peer.id]=(totals.byPlayer[peer.id]??0)-4;
        break;
      }
      installCreatedPowerModifier(s, ctx, effect);
      const scope = node(node(effect.modifier).scope);
      const affected = (str(scope.subject) ? subjectPlayerIds(s, scope, p.id, ctx.sourceCardId) : [p.id])
        .filter(id=>!isProtectedFromThisSkillUse(ctx,id));
      recordBinding(ctx, effect, affected.length, affected);
      break;
    }
    default: {
      if (effect.type === 'close_source_card' && isCardCloseForbidden(s, ctx.sourceCardId)) {
        reject('resolution_failed', 'Close source card is forbidden by a live rule modifier.');
      }
      const isRyoumaOncePerGameClose = a.id === 'sc-ryouma-1.mana-close' &&
        a.activation.trigger === 'round_end' &&
        card(s, ctx.sourceCardId).definitionId === 'servant.ryouma.skill.sc-ryouma-1';
      if (effect.type === 'close_source_card' && a.id === BOUDICA_WHEEL_CARD + '.close-after-battle' &&
          a.activation.trigger === 'after_battle_ended' && hasExactBoudicaWheelPlayLimit(definition(s, ctx.sourceCardId))) {
        const terminal = r.pendingBattleTerminalEvent;
        const phaseId = `battle-phase:${s.round.roundNumber}`;
        if (terminal?.id === `${phaseId}:after_battle_ended` &&
            terminal.id === ctx.event?.id && terminal.battlePhaseResolutionId === phaseId &&
            r.battleTerminalRefundEventId === terminal.id &&
            r.abilityUsage[`play:${ctx.sourceCardId}:${BOUDICA_WHEEL_RELEASE}`] === 1) {
          closeOwnAttack(s, ctx.controllerId, ctx.sourceCardId);
        }
        break;
      }
      const isKotarouWindCraneClose = a.id === 'sc-kotarou-2.wind-crane' &&
        a.activation.trigger === 'after_battle_ended' &&
        card(s, ctx.sourceCardId).definitionId === 'servant.kotarou.skill.sc-kotarou-2';
      if (effect.type === 'close_source_card' &&
          (isCrowdedTerminalCloseAbility({...a}, true) || isRyoumaOncePerGameClose || isKotarouWindCraneClose ||
            (a.id === NURSERY_GRIEF_ABILITY && isNurseryGriefSource(s, ctx.sourceCardId)) ||
            (a.id === RYOUMA_BLADE_CLOSE && exactRyoumaSource(s,ctx.sourceCardId,a.id)))) {
        closeOwnAttack(s, ctx.controllerId, ctx.sourceCardId);
        break;
      }
      // Final Rules 9.2: declining power comparison does not end engagement.
      const discardOpponentIds = effect.type === 'opponents_random_discard'
        ? (selectorPlayerIds(s, ctx, 'opponents_at_same_battlefield') ?? [])
            .filter(id => !isProtectedFromEffectContext(s,ctx,id))
        : undefined;
      const wasActiveBeforeClose = effect.type === 'close_source_card' && active(s, ctx.sourceCardId);
      // Try extended effects handler
      try {
        resolveExtendedEffect(s, ctx.controllerId, effect, {
          sourceCardId: ctx.sourceCardId,
          abilityId: ctx.abilityId,
          selections: ctx.selections,
          ...(discardOpponentIds ? { discardOpponentIds } : {}),
          bindings: (ctx.bindings ??= {}),
          ...(ctx.event ? { event: ctx.event } : {}),
        });
      } catch (e) {
        reject('unsupported', `Unsupported effect: ${str(effect.type)}`);
      }
      if (wasActiveBeforeClose && !active(s, ctx.sourceCardId)) {
        emitSourceCardClosed(s, ctx.controllerId, ctx.sourceCardId);
      }
    }
  }
  if (effect.type === 'close_source_card' && isClosedTemporarySource(s, ctx.sourceCardId)) ctx.sourceCloseApplied = true;
  dissolveTemporaryAttacks(s, { preserveSourceId: ctx.sourceCardId, expireAtRoundEnd: false });
  r.events.push({ type: 'effect_resolved', playerId: p.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, unpreventable,
    ...(effect.type === 'look_at_deck_top' || effect.type === 'move_card' || effect.type === 'move_all_remaining' ? { visibility: p.id } : {}) });
}
interface PendingTargetRestoreSpec {
  target: RuleNode;
  candidates: string[];
  min: number;
  max: number;
  remainingEffects: RuleNode[];
}

function neroFireRoute(s:GameState,ctx:EffectContext,a:AuthoringAbility): boolean {
  return isNeroPrimordialFire(a) && card(s,ctx.sourceCardId).definitionId==='servant.nero.skill.sc-nero-2';
}
function neroAttackBasePower(s:GameState,controllerId:string,id:string): number | undefined {
  const c=s.cards.find(entry=>entry.instanceId===id && entry.zone==='hand' &&
    entry.ownerPlayerId===controllerId && entry.controllerPlayerId===controllerId);
  if (!c || !isAttack(definition(s,id)) || definition(s,id)?.cardFace.basePower===undefined) return undefined;
  try {
    const value=baseCardPower(s,id).value;
    return Number.isFinite(value)?value:undefined;
  } catch (error) {
    if (isUninitializedCardValue(error)) return undefined;
    throw error;
  }
}

function findPendingTargetRestoreSpec(
  s: GameState,
  ctx: EffectContext,
  a: AuthoringAbility,
  effects: RuleNode[],
): PendingTargetRestoreSpec | undefined {
  if (a.id===MEDUSA_BELLEROPHON_ABILITY && effects[0]?.type===MEDUSA_BELLEROPHON_EFFECT) {
    if (Object.prototype.hasOwnProperty.call(ctx.selections,MEDUSA_BELLEROPHON_TARGET)) return undefined;
    const options=bellerophonOptions(s,ctx,a).map(({id,label})=>({id,label}));
    if (!options.length) reject('no_legal_target','No legal Bellerophon destination remains');
    return {target:{...a.targets[0]!,options},candidates:options.map(x=>x.id),min:1,max:1,remainingEffects:effects};
  }
  if (neroFireRoute(s,ctx,a) && effects[0]?.type==='play_selected_cards' &&
      !Object.prototype.hasOwnProperty.call(ctx.selections,'selected_attacks')) {
    const target=a.targets[0]!;
    const eligible=candidates(s,ctx,target).filter(id=>neroAttackBasePower(s,ctx.controllerId,id)!==undefined);
    return {target,candidates:eligible,min:0,max:eligible.length,remainingEffects:effects};
  }
  if (a.id === HILDR_RECALL_ABILITY && effects[0]?.type === 'close_source_card') {
    const zone = hildrZone(ctx.selections[HILDR_ZONE]?.[0]);
    const target = zone && a.targets.find(node => node.id === hildrTargetId(zone));
    if (!isHildrRecallAbility(a) || !zone || !target || effects.length !== 2 ||
        effects[1]?.type !== 'move_card' || effects[1]?.target !== target.id) reject('resolution_failed', 'Invalid Hildr recall continuation');
    if (Object.prototype.hasOwnProperty.call(ctx.selections, String(target.id))) return undefined;
    const choices = hildrRecallOptions(s, ctx.controllerId, ctx.sourceCardId, zone);
    if (!choices.length) reject('no_legal_target', 'No eligible Commander remains in the selected zone');
    return { target, candidates: choices, min: 1, max: 1, remainingEffects: effects };
  }
  if (normalizeSealPlan(a, definition(s, ctx.sourceCardId)?.cardType)?.kind === 'movement') {
    const target = a.targets[0]!;
    if (Object.prototype.hasOwnProperty.call(ctx.selections, str(target.id))) return undefined;
    const choices = candidates(s, ctx, target);
    if (!choices.length) reject('no_legal_target', 'No legal seal movement destination remains');
    return {target, candidates:choices, min:1, max:1, remainingEffects:effects};
  }

  for (const target of a.targets.filter(t => t.type === 'choice')) {
    const targetRef = str(target.id);
    if (Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) continue;
    const count = node(target.count); const min = Number(count.min ?? 1); const max = Number(count.max ?? 1);
    const choices = candidates(s, ctx, target);
    if (choices.length < min) reject('no_legal_target', 'No legal target remains');
    return { target, candidates: choices, min, max, remainingEffects: effects };

  }
  for (let index = 0; index < effects.length; index++) {
    const effect = effects[index]!;
    if (effect.type === 'exchange_cards_to_hands') {
      for (const ref of ['own','other']) {
        if (Object.prototype.hasOwnProperty.call(ctx.selections,ref)) continue;
        const target = a.targets.find(entry => entry.id === ref);
        if (!target) reject('resolution_failed','Missing exchange target');
        const choices = candidates(s,ctx,target);
        if (!choices.length) reject('no_legal_target','No eligible exchange card remains');
        return {target,candidates:choices,min:0,max:1,remainingEffects:effects};
      }
      continue;
    }
    if (effect.type === 'discard_restricted_draw_to_play_skill') {
      for (const ref of [str(effect.discardTarget), str(effect.skillTarget)]) {
        if (!ref || Object.prototype.hasOwnProperty.call(ctx.selections, ref)) continue;
        const target = a.targets.find(t => t.id === ref);
        if (!target) continue;
        const count = node(target.count); const min = Number(count.min ?? 1); const max = Number(count.max ?? 1);
        const choices = candidates(s, ctx, target);
        if (choices.length < min) reject('no_legal_target', 'No legal target remains');
        return { target, candidates: choices, min, max, remainingEffects: effects };
      }
      continue;
    }
    if (effect.type === 'temporarily_remove_attack_and_place_hand_card') {
      const removeRef = str(effect.removeTarget);
      if (removeRef && !Object.prototype.hasOwnProperty.call(ctx.selections, removeRef)) {
        const target = a.targets.find(t => t.id === removeRef);
        if (target) {
          const choices = candidates(s, ctx, target).filter(id => {
            const d = definition(s, id);
            return !(d && perGamePlayLimit(d)) && cardManaCost(s, id) <= player(s, ctx.controllerId).mana;
          });
          if (choices.length < 1) reject('no_legal_target', 'No affordable non-per_game attack available');
          return { target, candidates: choices, min: 1, max: 1, remainingEffects: effects };
        }
      }
      const placeRef = str(effect.placeTarget);
      if (placeRef && !Object.prototype.hasOwnProperty.call(ctx.selections, placeRef)) {
        const target = a.targets.find(t => t.id === placeRef);
        if (target) {
          const choices = candidates(s, ctx, target);
          if (choices.length < 1) reject('no_legal_target', 'No legal hand card available to place');
          return { target, candidates: choices, min: 1, max: 1, remainingEffects: effects };
        }
      }
      continue;
    }
    if (effect.type === 'activate_facedown_attack_in_combat') {
      const targetRef = str(effect.target);
      if (targetRef && !Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) {
        const target = a.targets.find(t => t.id === targetRef);
        if (target) {
          const manaAvail = player(s, ctx.controllerId).mana;
          const choices = candidates(s, ctx, target).filter(id => {
            const due = effect.fixedManaCost !== undefined ? Number(effect.fixedManaCost) : cardManaCost(s, id) * Number(effect.costMultiplier);
            return due <= manaAvail;
          });
          if (choices.length < 1) reject('no_legal_target', 'No affordable face-down attack available');
          return { target, candidates: choices, min: 1, max: 1, remainingEffects: effects };
        }
      }
      continue;
    }
    if (effect.type === 'close_same_battlefield_basic_and_both_lose_vp') {
      const targetRef = str(effect.target);
      if (targetRef && !Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) {
        const target = a.targets.find(t => t.id === targetRef);
        if (target) {
          const ctrl = player(s, ctx.controllerId);
          const choices = candidates(s, ctx, target).filter(id => {
            const c = card(s, id);
            const d = definition(s, id);
            return c.zone === 'attack_area' && active(s, id) && !runtime(s).cardState[id]?.faceDown &&
              d?.cardType === 'basic_attack' && !isCardCloseForbidden(s, id, ctrl.id) &&
              sameBattlefield(s, ctrl.locationId, player(s, c.controllerPlayerId).locationId) &&
              (c.controllerPlayerId === ctrl.id || !isProtectedFromOpponentEffects(s, c.controllerPlayerId, ctrl.id));
          });
          if (choices.length < 1) reject('no_legal_target', 'No closeable same-battlefield basic attack available');
          return { target, candidates: choices, min: 1, max: 1, remainingEffects: effects };
        }
      }
      continue;
    }
    if (effect.type === 'gain_next_round_total_power_from_selected_attack') {
      const targetRef = str(effect.target);
      if (targetRef && !Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) {
        const target = a.targets.find(t => t.id === targetRef);
        if (target) {
          const ctrl = player(s, ctx.controllerId);
          const choices = candidates(s, ctx, target).filter(id => {
            const c = card(s, id);
            return c.zone === 'attack_area' && active(s, id) && !runtime(s).cardState[id]?.faceDown &&
              c.controllerPlayerId !== ctrl.id &&
              sameBattlefield(s, ctrl.locationId, player(s, c.controllerPlayerId).locationId) &&
              !isProtectedFromOpponentEffects(s, c.controllerPlayerId, ctrl.id);
          });
          if (choices.length < 1) reject('no_legal_target', 'No eligible opponent attack at this battlefield');
          return { target, candidates: choices, min: 1, max: 1, remainingEffects: effects };
        }
      }
      continue;
    }
    if (effect.type === 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss') {
      const targetRef = str(effect.target);
      const attr = str(effect.attribute);
      if (targetRef && !Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) {
        const target = a.targets.find(t => t.id === targetRef);
        if (target) {
          const choices = candidates(s, ctx, target).filter(id => matchesResidualAttributeBasic(s, id, attr));
          if (choices.length < 1) reject('no_legal_target', 'No matching basic attack in hand or deck');
          return { target, candidates: choices, min: 1, max: 1, remainingEffects: effects };
        }
      }
      continue;
    }
    if (effect.type === 'override_card_attributes_until_round_end') {
      continue;
    }
    if (effect.type === 'close_same_location_skill_with_volunteer_mana') {
      const targetRef = str(effect.target);
      if (targetRef && !Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) {
        const target = a.targets.find(t => t.id === targetRef);
        if (target) {
          const maxHelper = effect.maxHelperManaPerPlayer === undefined ? 1 : Number(effect.maxHelperManaPerPlayer);
          const choices = sameLocationCloseableSkillCandidates(s, ctx, target, maxHelper);
          if (choices.length < 1) reject('no_legal_target', 'No closeable same-location skill card available');
          return { target, candidates: choices, min: 1, max: 1, remainingEffects: effects };
        }
      }
      continue;
    }
    if (effect.type === 'branch') {
      const branches = nodes(effect.branches);
      const selectedIndex = branches.findIndex(branch => branch.else !== undefined || condition(s, ctx, node(branch.if)));
      const branch = branches[selectedIndex];
      const traceStart = ctx.branchTrace?.length ?? 0;
      const expanded = [...(branch ? nodes(branch.then ?? branch.else) : []), ...effects.slice(index + 1)];
      const pending = findPendingTargetRestoreSpec(s, ctx, a, expanded);
      if (pending) (ctx.branchTrace ??= []).splice(traceStart, 0, { branchSignature: JSON.stringify(effect), selectedIndex });
      return pending;
    }
    if (effect.type === 'reveal_hands' && ctx.bindings?.[str(effect.bind)]?.effectType !== 'reveal_hands') {
      const revealTarget = a.targets.find(target => target.id === effect.targetRef);
      const revealRef = str(effect.targetRef);
      if (revealTarget?.selection === 'all' && !Object.prototype.hasOwnProperty.call(ctx.selections, revealRef)) {
        const choices = candidates(s, ctx, revealTarget);
        const count = node(revealTarget.count);
        if (choices.length < Number(count.min ?? 1) || choices.length > Number(count.max ?? 1)) reject('invalid_count', 'All-player reveal exceeds its declared target count');
        ctx.selections[revealRef] = choices;
      }
      if (Object.prototype.hasOwnProperty.call(ctx.selections, revealRef)) return undefined;
    }
    if (effect.type === 'move_player') {
      // move_player names its mover through targetRef and its destination either through a location
      // target named by `to` or through a fixed map location id; resolve every declared target in order.
      for (const targetRef of [str(effect.targetRef), str(effect.to)].filter(Boolean)) {
        const target = a.targets.find(t => t.id === targetRef);
        if (!target) continue;
        if (Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) continue;
        const count = node(target.count); const min = Number(count.min ?? 1); const max = Number(count.max ?? 1);
        const choices = candidates(s, ctx, target);
        if (choices.length < min) reject('no_legal_target', 'No legal target remains');
            return { target, candidates: choices, min, max, remainingEffects: effects };
      }
      continue;
    }
    const targetRef = str(effect.target) || str(effect.targetRef);
    const target = a.targets.find(t => t.id === targetRef);
    // An effect that declares no resolvable target ends target collection for this window.
    if (!target) return undefined;
    // Automatic player sets are evaluated when the effect executes, after preceding state changes.
    if (target.type === 'player' && target.selection === 'all') return undefined;
    if (Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) {
      if (effect.type === 'close_cards') return undefined; // Produce closure results before reading a dependent branch.
      continue;
    }
    const count = node(target.count); const min = Number(count.min ?? 1); const max = Number(count.max ?? 1);
    const choices = candidates(s, ctx, target);
    if (choices.length < min) reject('no_legal_target', 'No legal target remains');
    if (effect.type === 'close_cards' && target.selector === 'same_base_power_non_residual_attacks') {
      if (choices.length > max) reject('invalid_count','Automatic close targets exceed the declared bound');
      ctx.selections[targetRef] = choices;return undefined;
    }
    if (target.type === 'card_instance' && target.selection === 'all' && effect.type === 'move_card') {
      if (choices.length > max) reject('invalid_count', 'All-card move targets exceed the declared bound');
      ctx.selections[targetRef] = choices;
      continue;
    }
    if (a.activation.trigger === 'on_card_enters_skill_zone' && min === 0 && choices.length === 0) { ctx.selections[targetRef] = []; continue; }
    return { target, candidates: choices, min:hasPayableFierceMarchPair(s,ctx,effect,choices)?2:min, max, remainingEffects: effects };
  }
  return undefined;
}

function pendingPlayBudget(s: GameState, pending: PendingDecision, choices: string[]): { mana: number; costs: Record<string, number> } | undefined {
  if (pending.interaction?.kind === 'discard_basic_replay_choice_v1') {
    return {
      mana: player(s, pending.controllerId).mana,
      costs: Object.fromEntries(choices.map(id => [id, cardManaCost(s, id)])),
    };
  }
  if (pending.interaction || !Array.isArray(pending.remainingEffects)) return undefined;
  const first = pending.remainingEffects[0];
  if (pending.target.type !== 'card_instance' || !['play_selected_cards', 'play_revealed_card', 'play_card_group',
      RECALL_ACTIVE_DEFINITION_AND_JOIN_SOURCE_EFFECT].includes(str(first?.type)) ||
      str(first?.target) !== str(pending.target.id)) return undefined;
  const costs: Record<string, number> = {};
  for (const id of choices) {
    try {
      if (first!.type === RECALL_ACTIVE_DEFINITION_AND_JOIN_SOURCE_EFFECT) costs[id] = cardManaCost(s, pending.context.sourceCardId);
      else if (first!.type === 'play_card_group') costs[id] = cardManaCost(s, pending.context.sourceCardId) + cardManaCost(s, id);
      else if (first!.type === 'play_revealed_card') {
        const preview = structuredClone(s);
        card(preview, id).controllerPlayerId = pending.controllerId;
        costs[id] = cardManaCost(preview, id);
      } else costs[id] = first!.face === 'face_down' ? 0 : Math.max(0, cardManaCost(s, id) - fierceMarchDiscount(s, pending.context, first, id));
    } catch { /* Missing quotes remain absent so clients cannot confirm them. */ }
  }
  return { mana: player(s, pending.controllerId).mana, costs };
}

function findPendingTarget(s: GameState, ctx: EffectContext, a: AuthoringAbility, effects: RuleNode[]): PendingDecision | undefined {
  const pending = findPendingTargetRestoreSpec(s, ctx, a, effects);
  if (!pending) return undefined;
  return {
    id: nextId(s, 'decision'),
    controllerId: ctx.controllerId,
    target: pending.target,
    candidates: pending.candidates,
    min: pending.min,
    max: pending.max,
    context: structuredClone(ctx),
    remainingEffects: pending.remainingEffects,
  };

}

function exactRestoreValue(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((entry, index) => exactRestoreValue(entry, right[index]));
  }
  if (left && right && typeof left === 'object' && typeof right === 'object') {
    const leftRecord = left as Record<string, unknown>;
    const rightRecord = right as Record<string, unknown>;
    const leftKeys = Object.keys(leftRecord).sort();
    const rightKeys = Object.keys(rightRecord).sort();
    return leftKeys.length === rightKeys.length && leftKeys.every((key, index) =>
      key === rightKeys[index] && exactRestoreValue(leftRecord[key], rightRecord[key]));
  }
  return Object.is(left, right);
}

function restoredPhysicalSource(s: GameState, sourceCardId: string, controllerId?: string): CardInstance | undefined {
  const source = s.cards.find((candidate) => candidate.instanceId === sourceCardId);
  if (!source || (controllerId !== undefined && source.controllerPlayerId !== controllerId)) return undefined;
  return source;
}

function restoredAbility(s: GameState, sourceCardId: string, abilityId: string): AuthoringAbility | undefined {
  try {
    return abilityDefinition(s, sourceCardId, abilityId);
  } catch {
    return undefined;

  }
}

function exactStringSequence(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((entry, index) => entry === right[index]);
}

function exactNumberMap(left: Record<string, number>, right: Record<string, number>): boolean {
  const leftKeys = Object.keys(left).sort(); const rightKeys = Object.keys(right).sort();
  return leftKeys.length === rightKeys.length && leftKeys.every((key, index) =>
    key === rightKeys[index] && left[key] === right[key]);
}

/** Restore-time semantic/provenance gate for executable deferred AbilityRuntime state. */
export function isDeferredAbilityRuntimeProvenanceValidForRestore(s: GameState): boolean {
  try {
    const r = runtime(s);
    if (!Object.entries(r.battleBasicCardFacts ?? {}).every(([battlefieldId,fact]) => {
      if (fact.round > s.round.roundNumber || !isBattlefield(s,battlefieldId) || fact.battlefieldId !== battlefieldId) return false;
      const all = Object.values(fact.byPlayer).flat();
      return new Set(all).size === all.length &&
        Object.keys(fact.byPlayer).every(id => s.players.some(p => p.id === id)) &&
        all.every(id => s.cards.some(c => c.instanceId === id && r.pack.cards[c.definitionId]?.cardType === 'basic_attack'));
    })) return false;
    if (!isTimedGlobalResourceSuppressionValidForRestore(s)) return false;
    // Restore validators must not initialize fields before persisted signatures are checked.
    const storedMode = (s as GameState & { modeState?: Record<string, any> }).modeState;
    const shutenDeck = storedMode?.shutenStartingDeckSizes;
    const shutenDeckExpected=s.players.some(p=>p.servantCardId==='servant.shuten') &&
      !!r.pack.cards[SHUTEN_SOURCE]?.abilities.some(a=>isShutenDeckFraction(a,SHUTEN_SOURCE));
    if (shutenDeckExpected && shutenDeck===undefined) return false;
    if (shutenDeck!==undefined && (!shutenDeck || typeof shutenDeck!=='object' || Array.isArray(shutenDeck) ||
        !shutenDeckExpected ||
        Object.keys(shutenDeck).length!==s.players.length || s.players.some(p=>!Number.isSafeInteger(shutenDeck[p.id]) || shutenDeck[p.id]<1))) return false;
    const nero=readNeroRoundOrder(s);
    if (nero!==undefined) {
      if (!nero || Object.keys(nero).sort().join(',')!=='playerId,position,round,sourceId' || nero.round!==s.round.roundNumber ||
          (nero.position!=='first' && nero.position!=='last') || !s.players.some(p=>p.id===nero.playerId && p.servantCardId==='servant.nero') ||
          !s.cards.some(c=>c.instanceId===nero.sourceId && c.ownerPlayerId===nero.playerId && c.definitionId===NERO_ORDER_SOURCE) ||
          !r.pack.cards[NERO_ORDER_SOURCE]?.abilities.some(a=>isNeroPreparationOrder(a,NERO_ORDER_SOURCE))) return false;
    }
    const excalibur = storedMode?.arthurExcaliburRemovals;
    if (excalibur !== undefined && (excalibur===null || typeof excalibur!=='object' || Array.isArray(excalibur) ||
        !Object.entries(excalibur).every(([id,ids])=>{
          const source=s.cards.find(c=>c.instanceId===id && c.definitionId===ARTHUR_EXCALIBUR);
          return !!source && !!r.pack.cards[source.definitionId]?.abilities.some(a=>isArthurExcaliburGrowth(a,source.definitionId)) &&
            Array.isArray(ids) && ids.length>=1 && ids.length<=3 && new Set(ids).size===ids.length && ids.every(removed=>
              typeof removed==='string' && s.cards.some(c=>c.instanceId===removed && c.ownerPlayerId===source.ownerPlayerId &&
                c.controllerPlayerId===source.ownerPlayerId && c.zone==='removed_from_game' && ARTHUR_SKILLS.includes(c.definitionId)));
        }))) return false;
    const cuGrowth = storedMode?.cuPhysicalCostGrowth;
    if (cuGrowth !== undefined && (cuGrowth === null || typeof cuGrowth !== 'object' || Array.isArray(cuGrowth) ||
        !Object.entries(cuGrowth).every(([id,amount]) => typeof amount === 'number' && Number.isSafeInteger(amount) &&
          amount >= 2 && amount % 2 === 0 && s.cards.some(card => card.instanceId === id &&
            isCuCostGrowthDefinition(r.pack.cards[card.definitionId]))))) return false;
    const playerIds = new Set(s.players.map((candidate) => candidate.id));
    const locationIds = new Set<string>(s.map.locations.map((candidate) => candidate.id));
    const hasPlayers = (ids: readonly string[]) => ids.every((id) => playerIds.has(id)) && new Set(ids).size === ids.length;
    const battleTx = r.pendingBattleCloseDrawPlayTransaction;
    if (battleTx) {
      if (!battleCloseDrawPlayTransactionLiveValid(s, battleTx)) return false;
      if (battleTx.phaseWindowId !== undefined &&
          (!battleDrawnPhaseWindow(s) || battleTx.pendingDrawDecisionId || battleTx.closeIndex !== battleTx.opponentIds.length ||
            isBattleCloseDrawPlayInteraction(r.pendingDecision))) return false;
      if (battleTx.pendingDrawDecisionId !== undefined) {
        if (!battleCloseDrawPlayPendingRecycleReward(s, battleTx, r.pendingDecision)) return false;
      } else if (isBattleCloseDrawPlayInteraction(r.pendingDecision)) {
        if (!isBattleCloseDrawPlayPendingDecisionLiveValid(s, r.pendingDecision!)) return false;
      } else {
        const previousPlayerId = battleTx.opponentIds[battleTx.playIndex - 1];
        const precedingDraw = battleTx.rewards.find(entry => entry.playerId === previousPlayerId)?.drawnCardId;
        const previousPlay = (r.battleCloseDrawImmediatePlayHistory ?? []).some(entry =>
          entry.transactionId === battleTx.transactionId && entry.sourceCardId === battleTx.sourceCardId && entry.abilityId === battleTx.abilityId &&
          entry.playerId === previousPlayerId && entry.cardInstanceId === precedingDraw && entry.round === battleTx.round);
        if (!previousPlay || battleTx.closeIndex !== battleTx.opponentIds.length ||
            !(battleTx.phaseWindowId || r.pendingDecision || r.responseWindows.length || r.hostRequests.length)) return false;
      }
    } else if (isBattleCloseDrawPlayInteraction(r.pendingDecision)) return false;
    if (!battleCloseDrawImmediatePlayHistoryValidForRestore(s)) return false;
    const offerTx = r.pendingBattlefieldAttackOfferTransaction;
    if (offerTx !== undefined) {
      const nested = !!(r.pendingDecision || r.responseWindows.length || r.hostRequests.length) &&
        r.pendingDecision?.interaction?.kind !== 'battlefield_attack_offer_choice_v1';
      if (!nested && !battlefieldAttackOfferTransactionLiveValid(s, offerTx)) return false;
      if (r.pendingDecision?.interaction?.kind === 'battlefield_attack_offer_choice_v1' &&
          !isBattlefieldAttackOfferPendingDecisionLiveValid(s, r.pendingDecision)) return false;
    } else if (r.pendingDecision?.interaction?.kind === 'battlefield_attack_offer_choice_v1') return false;
    if (!(r.battlefieldAttackOfferSettlements ?? []).every((entry) => {
      const source = restoredPhysicalSource(s, entry.sourceCardId);
      const ability = source ? restoredAbility(s, entry.sourceCardId, entry.abilityId) : undefined;
      return !!source && source.ownerPlayerId === entry.controllerId && !!ability && isAcceptedSameBattlefieldTurnOrderAttackAbility(ability) &&
        entry.round === s.round.roundNumber && locationIds.has(entry.battlefieldId) && hasPlayers(entry.playedPlayerIds) &&
        entry.playedPlayerIds.length > 0;
    })) return false;
    const exactParticipantPowerMap = (ids: readonly string[], powers: Record<string, number>) =>
      Object.keys(powers).length === ids.length && Object.keys(powers).every((id) => ids.includes(id)) &&
      Object.values(powers).every((power) => Number.isFinite(power));

    if (!(r.rulerSealBindings ?? []).every((binding) => {
      const source = restoredPhysicalSource(s, binding.sourceCardId, binding.issuerPlayerId);
      const ability = restoredAbility(s, binding.sourceCardId, binding.abilityId);
      return !!source && !!ability && isRulerSealBindingSemantic(ability) && playerIds.has(binding.boundPlayerId) &&
        binding.grantedRound <= s.round.roundNumber &&
        (binding.spent
          ? binding.spentRound !== undefined && binding.spentRound >= binding.grantedRound && binding.spentRound <= s.round.roundNumber
          : binding.spentRound === undefined);
    })) return false;

    const bindingById = new Map((r.rulerSealBindings ?? []).map((binding) => [binding.id, binding] as const));
    if (bindingById.size !== (r.rulerSealBindings ?? []).length) return false;
    if (!(r.pendingRulerSealRewards ?? []).every((reward) => {
      const source = restoredPhysicalSource(s, reward.sourceCardId, reward.issuerPlayerId);
      const ability = restoredAbility(s, reward.sourceCardId, reward.abilityId);
      const binding = bindingById.get(reward.sealId);
      return !!source && !!ability && isRulerSealUseSemantic(ability) && reward.rewardVp === 2 &&
        reward.round === s.round.roundNumber && !!binding && binding.spent === true && binding.spentRound === reward.round &&
        binding.issuerPlayerId === reward.issuerPlayerId && binding.boundPlayerId === reward.boundPlayerId;
    })) return false;

    if (!(r.pendingSourceCardReturns ?? []).every((entry) => {
      const source = restoredPhysicalSource(s, entry.sourceCardId);
      const ability = restoredAbility(s, entry.sourceCardId, entry.abilityId);
      if (!source || source.generatedBy || !ability || !isOuterGodLifeAbilitySemantic(ability)) return false;
      const definition = r.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
      const recipient = s.players.find((candidate) => candidate.id === entry.recipientPlayerId);
      return !!definition && ['servant_skill', 'servant_deck_card'].includes(definition.cardType) && definition.cardFace.semanticCategory === 'outer_god_life' &&
        typeof definition.ownerId === 'string' && !!recipient && recipient.servantCardId === definition.ownerId;
    })) return false;

    if (!(r.pendingDelayedActivations ?? []).every((entry) => {
      const source = restoredPhysicalSource(s, entry.sourceCardId, entry.controllerId);
      const ability = restoredAbility(s, entry.sourceCardId, entry.abilityId);
      const triggerSuffix = `:first-loss:${entry.controllerId}`;
      if (!source || source.ownerPlayerId !== entry.controllerId || !ability || !isActivateCardByIdTrigger(ability) ||
          (source.visibility.scope === 'owner_only' && source.visibility.ownerPlayerId !== entry.controllerId) ||
          str(ability.effects[0]?.definitionId) !== entry.definitionId || entry.round !== s.round.roundNumber ||
          !r.processedEvents.includes(entry.triggerEventId) || !entry.triggerEventId.endsWith(triggerSuffix)) return false;
      const resultId = entry.triggerEventId.slice(0, -triggerSuffix.length);
      const trusted = r.trustedBattleResultSnapshots?.[resultId];
      if (!trusted || trusted.resultId !== resultId || trusted.battlePhaseResolutionId !== `battle-phase:${entry.round}` ||
          trusted.loserIds.indexOf(entry.controllerId) < 0 || trusted.battleId.length === 0 || trusted.battlefieldId.length === 0) return false;
      const orderOf = (candidate: typeof trusted): [number, number] | undefined => {
        const roundMatch = /^battle-phase:(\d+)$/.exec(candidate.battlePhaseResolutionId);
        const prefix = `${candidate.battlePhaseResolutionId}:battle:${candidate.battlefieldId}:`;
        if (!roundMatch || !candidate.battleId.startsWith(prefix)) return undefined;
        const ordinalText = candidate.battleId.slice(prefix.length);
        if (!/^[1-9]\d*$/.test(ordinalText)) return undefined;
        const round = Number(roundMatch[1]); const ordinal = Number(ordinalText);
        return Number.isSafeInteger(round) && Number.isSafeInteger(ordinal) ? [round, ordinal] : undefined;
      };
      const currentOrder = orderOf(trusted);
      if (!currentOrder || currentOrder[0] !== entry.round) return false;
      return !Object.values(r.trustedBattleResultSnapshots ?? {}).some((candidate) => {
        if (candidate.resultId === resultId || !candidate.loserIds.includes(entry.controllerId)) return false;
        const candidateOrder = orderOf(candidate);
        return !!candidateOrder && (candidateOrder[0] < currentOrder[0] ||
          (candidateOrder[0] === currentOrder[0] && candidateOrder[1] < currentOrder[1]));
      });
    })) return false;

    if (!(r.pendingPresenceConcealmentDefeats ?? []).every((entry) => {
      const source = restoredPhysicalSource(s, entry.sourceCardId, entry.controllerId);
      const ability = restoredAbility(s, entry.sourceCardId, entry.abilityId);
      if (!source || !ability || !isPresenceConcealmentAssassinationSemantic(ability) ||
          !locationIds.has(entry.battlefieldId) || !hasPlayers(entry.participantIds) || !hasPlayers(entry.targetPlayerIds) ||
          !entry.participantIds.includes(entry.controllerId) || !exactParticipantPowerMap(entry.participantIds, entry.participantPowers) ||
          entry.triggerEventId !== `battle-power:${s.round.roundNumber}:${entry.battlefieldId}` ||
          entry.resultId !== `battle-result:${s.round.roundNumber}:${entry.battlefieldId}` ||
          !r.processedEvents.includes(entry.triggerEventId)) return false;
      const opponents = entry.participantIds.filter((id) => id !== entry.controllerId);
      if (opponents.length < 2) return false;
      const ownPower = entry.participantPowers[entry.controllerId];
      const highest = Math.max(...opponents.map((id) => entry.participantPowers[id]!));
      if (!Number.isFinite(ownPower) || ownPower! >= highest ||
          opponents.some((id) => entry.participantPowers[id] !== highest && entry.participantPowers[id]! > ownPower!)) return false;
      const expectedTargets = opponents.filter((id) => entry.participantPowers[id] === highest);
      return exactStringSequence(entry.targetPlayerIds, expectedTargets);
    })) return false;

    if (!(r.pendingPreBattleDefeats ?? []).every((entry) => {
      const source = restoredPhysicalSource(s, entry.sourceCardId, entry.controllerId);
      const ability = restoredAbility(s, entry.sourceCardId, entry.abilityId);
      return !!source && !!ability && isAcceptedPreBattleDefeatAbility(ability, 'compiled') &&
        locationIds.has(entry.battlefieldId) && hasPlayers(entry.targetPlayerIds);
    })) return false;

    if (!(r.pendingCombatOpponentPowerVpRewards ?? []).every((entry) => {
      const source = restoredPhysicalSource(s, entry.sourceCardId, entry.controllerId);
      const ability = restoredAbility(s, entry.sourceCardId, entry.abilityId);
      const trusted = r.trustedBattleResultSnapshots?.[entry.resultId];
      const expectedOpponents = entry.participantIds.filter((id) => id !== entry.controllerId);
      return !!source && !!ability && isAcceptedCombatOpponentPowerVpRewardAbility(ability, 'compiled') &&
        entry.triggerEventId === entry.resultId && r.processedEvents.includes(entry.triggerEventId) &&
        locationIds.has(entry.battlefieldId) && hasPlayers(entry.participantIds) && entry.participantIds.includes(entry.controllerId) &&
        exactStringSequence(entry.opponentIds, expectedOpponents) && exactParticipantPowerMap(entry.participantIds, entry.participantPowers) &&
        !!trusted && trusted.battlePhaseResolutionId === entry.battlePhaseResolutionId && trusted.battleId === entry.battleId &&
        trusted.resultId === entry.resultId && trusted.battlefieldId === entry.battlefieldId &&
        exactStringSequence(trusted.battleParticipantIds, entry.participantIds) && !!trusted.battleParticipantPowers &&
        exactNumberMap(trusted.battleParticipantPowers, entry.participantPowers);
    })) return false;

    if (!(r.pendingOpponentCloseToOne ?? []).every((entry) => {
      const source = restoredPhysicalSource(s, entry.sourceCardId, entry.initiatingControllerId);
      const ability = restoredAbility(s, entry.sourceCardId, entry.abilityId);
      return !!source && source.ownerPlayerId === entry.initiatingControllerId && !!ability &&
        isAcceptedOpponentCloseToOneAbility(ability, 'compiled') && locationIds.has(entry.battlefieldId) &&
        playerIds.has(entry.decisionPlayerId) && hasPlayers(entry.remainingDecisionPlayerIds);
    })) return false;

    return true;
  } catch {
    return false;
  }
}

/** Match only effect suffixes that executeEffects can actually expose as a continuation boundary. */
function runtimeContinuationSequenceMatches(
  s: GameState,
  ctx: EffectContext,
  effects: RuleNode[],
  remainingEffects: RuleNode[],
  depth = 0,
  sourceCloseSeen = false,
  traceCursor = 0,
): boolean {
  if (depth > 32) return false;
  for (let index = 0; index < effects.length; index++) {
    if (exactRestoreValue(effects.slice(index), remainingEffects)) {
      return (!ctx.sourceCloseApplied || sourceCloseSeen) && traceCursor === (ctx.branchTrace?.length ?? 0);
    }
    const effect = effects[index]!;
    if (effect.type === 'close_source_card') sourceCloseSeen = true;
    if (effect.type !== 'branch') continue;
    const arms = nodes(effect.branches);
    const record = ctx.branchTrace?.[traceCursor];
    if (record && (record.branchSignature !== JSON.stringify(effect) || record.selectedIndex < -1 ||
        record.selectedIndex >= arms.length || !Number.isSafeInteger(record.selectedIndex))) return false;
    if (!record && ctx.branchTrace) return false;
    const arm = record ? arms[record.selectedIndex] : arms.find(candidate => candidate.else !== undefined || condition(s, ctx, node(candidate.if)));
    const expanded = [...(arm ? nodes(arm.then ?? arm.else) : []), ...effects.slice(index + 1)];
    return runtimeContinuationSequenceMatches(s, ctx, expanded, remainingEffects, depth + 1, sourceCloseSeen, traceCursor + Number(!!record));
  }
  return false;
}

function contextVariablesBelongToAbility(ability: AuthoringAbility, ctx: EffectContext): boolean {
  const allowed = new Set<string>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    if (typeof record.var === 'string' && record.var.length > 0) allowed.add(record.var);
    if (typeof record.resultVar === 'string' && record.resultVar.length > 0) allowed.add(record.resultVar);
    Object.values(record).forEach(visit);
  };
  visit(ability);
  return Object.keys(ctx.variables).every((name) => allowed.has(name));
}

function inputVariableCalculationsMatch(s: GameState, ability: AuthoringAbility, ctx: EffectContext): boolean {
  const names = ability.cost
    .filter((cost) => cost.type === 'pay_mana')
    .map((cost) => str(node(cost.amount).var))
    .filter(Boolean);
  if (!names.length) return true;
  if (names.some((name) => !Object.prototype.hasOwnProperty.call(ctx.variables, name))) return false;
  const latest = [...runtime(s).calculations].reverse().find((entry) =>
    entry.controllerId === ctx.controllerId &&
    entry.lines.length === names.length &&
    entry.lines.every((line, index) => line.label === names[index]));
  return !!latest && latest.lines.every((line) => ctx.variables[line.label] === line.value);
}

/** Generic pending decisions are executable continuations; restore only if the current compiled ability can stage the exact persisted suffix. */
function isBattlefieldAttackOfferPendingDecisionLiveValid(s: GameState, decision: PendingDecision): boolean {
  const meta = decision.interaction; const tx = runtime(s).pendingBattlefieldAttackOfferTransaction;
  if (!meta || meta.kind !== 'battlefield_attack_offer_choice_v1' || !tx || !battlefieldAttackOfferTransactionLiveValid(s, tx)) return false;
  const currentPlayerId = tx.orderPlayerIds[tx.nextIndex];
  const candidates = currentPlayerId ? battlefieldAttackOfferCandidateIds(s, currentPlayerId, tx) : [];
  const count = node(decision.target.count);
  return currentPlayerId === meta.decisionPlayerId && decision.controllerId === meta.decisionPlayerId &&
    decision.context.controllerId === meta.initiatingControllerId && decision.context.sourceCardId === meta.sourceCardInstanceId &&
    decision.context.abilityId === meta.abilityId && meta.initiatingControllerId === tx.controllerId &&
    meta.sourceCardInstanceId === tx.sourceCardId && meta.abilityId === tx.abilityId && meta.battlefieldId === tx.battlefieldId &&
    meta.round === tx.round && meta.template === 'target' && meta.visibility === 'owner_only' && meta.cancelPolicy === 'forbidden' &&
    meta.createdRevision === runtime(s).revision && meta.continuationRef === `${decision.id}:continuation` &&
    meta.constraints.kind === 'target' && meta.constraints.targetKind === 'card' && meta.constraints.min === 0 && meta.constraints.max === 1 &&
    meta.constraints.distinct === true && decision.target.id === 'battlefield_attack_offer_card' && decision.target.type === 'card_instance' &&
    count.min === 0 && count.max === 1 && decision.min === 0 && decision.max === 1 && decision.remainingEffects.length === 0 &&
    exactPlayerArray(meta.candidateIds, candidates) && exactPlayerArray(decision.candidates, candidates);
}
function isBattleCloseDrawPlayInteraction(decision: PendingDecision | undefined): boolean {
  const kind = decision?.interaction?.kind;
  return kind === 'battle_luck_discard_choice_v1' || kind === 'battle_opponent_close_reward_choice_v1' ||
    kind === 'battle_drawn_card_optional_play_v1';
}

export function isCanonicalGenericPendingDecisionForRestore(s: GameState, decision: PendingDecision): boolean {
  if (decision.skillUseGuard || decision.target.id === CURSE_GUARD_TARGET) return validCurseGuardDecision(s,decision);
  if (decision.context.abilityId===MORDRED_HELM_PLAY || [MORDRED_HELM_TARGET,MORDRED_HELM_VALUE].includes(str(decision.target.id)))
    return validMordredHelmDecision(s,decision);
  if (decision.target.id === ISKANDAR_DISCARD_EVENT || decision.target.id === ISKANDAR_PLACE_EVENT) return validIskandarDecision(s,decision);
  if (decision.target.id === MOLAY_CLOSE_TARGET) return validMolayClose(s,decision);
  if (decision.target.id === RYOUMA_EXTRA_PLAY) return validRyoumaExtraPlay(s,decision);
  if (decision.target.id === RYOUMA_DRAGON_DISCARD) return validRyoumaDiscard(s, decision);
  if (decision.target.id === BABYLON_CHOICE || decision.context.abilityId === BABYLON_CHOICE) return validBabylonDecision(s, decision);
  if (isNurseryGriefDecision(decision)) return validNurseryGriefDecision(s, decision);
  if (decision.target.id===NITO_RESTORE_TARGET) return !!nitocrisRestorationPending(s,decision);
  if (decision.target.id===MORGAN_AVALON_PAYMENT) return !!morganAvalonPaymentOptions(s,decision);
  if(decision.context.abilityId===SKADI_HURRICANE) return validSkadiHurricaneDecision(s,decision);
  if (decision.target.id===HIJIKATA_LAW_ORDER) return validHijikataLawOrder(s,decision);
  if (decision.context.abilityId===CARMILLA_TORTURE) return validCarmillaTortureDecision(s,decision);
  if (decision.context.abilityId === ALBION_STARFALL_ABILITY) return validStarfallDecision(s, decision);
  if (isBattleCloseDrawPlayInteraction(decision)) return isBattleCloseDrawPlayPendingDecisionLiveValid(s, decision);
  if (decision.interaction?.kind === 'battlefield_attack_offer_choice_v1') return isBattlefieldAttackOfferPendingDecisionLiveValid(s, decision);
  const interaction = decision.interaction;
  if (interaction?.kind === 'automatic_recycle_keep_v1' || interaction?.kind === 'counter_spend_choice_v1' ||
      interaction?.kind === 'discard_basic_replay_choice_v1') {
    const source = s.cards.find(card => card.instanceId === interaction.sourceCardInstanceId);
    const ability = source && definition(s, source.instanceId)?.abilities.find(ability => ability.id === interaction.abilityId);
    if (!source || !ability || source.controllerPlayerId !== interaction.controllerId ||
        decision.controllerId !== interaction.controllerId || decision.context.controllerId !== interaction.controllerId ||
        interaction.createdRevision !== runtime(s).revision || interaction.continuationRef !== `${decision.id}:continuation` ||
        ability.effects[0]?.counterKey !== interaction.counterKey) return false;
    if (interaction.kind === 'automatic_recycle_keep_v1') {
      const candidates = s.cards.filter(card => card.ownerPlayerId === interaction.controllerId && card.zone === 'discard').map(card => card.instanceId);
      return isAcceptedAutomaticRecycleKeepGainCounterAbility(ability) && source.zone === 'skill' &&
        decision.target.id === 'recycle_keep' && decision.min === 0 && decision.max === Math.min(3, candidates.length - 1) &&
        sameSuzukaIds(interaction.candidateIds, candidates) && sameSuzukaIds(decision.candidates, candidates);
    }
    if (!isAcceptedDiscardBasicReplayCounterAbility(ability) || !active(s, source.instanceId) || decision.context.sourceCardId !== source.instanceId ||
        decision.context.abilityId !== ability.id || decision.remainingEffects.length) return false;
    const counter = structuredCounterValue(s, interaction.controllerId, interaction.counterKey);
    if (interaction.kind === 'counter_spend_choice_v1') {
      const options = Array.from({length:Math.min(2,counter)+1}, (_, index) => `counter:${index}`);
      return decision.target.id === 'counter_spend' && decision.min === 1 && decision.max === 1 &&
        sameSuzukaIds(interaction.options, options) && sameSuzukaIds(decision.candidates, options);
    }
    const candidates = controllerDiscardBasicAttackIds(s, interaction.controllerId);
    return decision.target.id === 'discard_basic_replay' && interaction.counterSpent <= counter &&
      decision.min === 0 && decision.max === Math.min(3 + interaction.counterSpent, candidates.length) &&
      sameSuzukaIds(interaction.candidateIds, candidates) && sameSuzukaIds(decision.candidates, candidates);
  }
  if (interaction) return true;
  try {
    if (decision.controllerId !== decision.context.controllerId) return false;
    const source = restoredPhysicalSource(s, decision.context.sourceCardId);
    if (source) {
      if (source.controllerPlayerId !== decision.context.controllerId || decision.context.eventSource !== undefined) return false;
    } else {
      const placement = eventRulePlacementByInstance(s, decision.context.sourceCardId);
      const eventSource = decision.context.eventSource;
      if (!placement || !eventSource || eventSource.ruleInstanceId !== decision.context.sourceCardId ||
          eventSource.definitionId !== placement.eventCardId || eventSource.locationId !== placement.locationId) return false;
    }
    const ability = restoredAbility(s, decision.context.sourceCardId, decision.context.abilityId);
    if (ability && !validHandRevealBindings(s, decision.context, ability, true)) return false;
    if (!ability || !convergenceSourceAvailable(s, decision.context.sourceCardId, ability) || !contextVariablesBelongToAbility(ability, decision.context) ||
        !inputVariableCalculationsMatch(s, ability, decision.context)) return false;
    const targetIds = new Set(ability.targets.map((target) => str(target.id)).filter(Boolean));
    if (Object.entries(decision.context.selections).some(([targetId, selectedIds]) =>
      !targetIds.has(targetId) || !Array.isArray(selectedIds) || new Set(selectedIds).size !== selectedIds.length)) return false;
    const canonicalEffects = [...ability.effects, ...ability.creates];
    if (decision.context.sourceCloseApplied && !isTemporaryContinuationAnchor(s, decision.context.sourceCardId)) return false;
    if (!runtimeContinuationSequenceMatches(s, decision.context, canonicalEffects, decision.remainingEffects)) return false;
    const expected = findPendingTargetRestoreSpec(s, structuredClone(decision.context), ability, decision.remainingEffects);
    return !!expected && decision.min === expected.min && decision.max === expected.max &&
      exactRestoreValue(decision.target, expected.target) && exactRestoreValue(decision.candidates, expected.candidates) &&
      exactRestoreValue(decision.remainingEffects, expected.remainingEffects);
  } catch {
    return false;
  }
}

function createSameBattlefieldPrivateHandReturnInteraction(s: GameState, ctx: EffectContext, a: AuthoringAbility): PendingDecision {
  if (!isSameBattlefieldPrivateHandReturnInteractionSemantic(a)) reject('resolution_failed', 'Unsupported same-battlefield private hand-return interaction semantic shape');
  const playerTarget = a.targets[0]!;
  const playerTargetId = str(playerTarget.id);
  const selectedPlayerIds = ctx.selections[playerTargetId] ?? [];
  if (selectedPlayerIds.length !== 1) reject('resolution_failed', 'Private hand inspection requires exactly one selected player');
  const selectedPlayerId = selectedPlayerIds[0]!;
  const selectedPlayer = s.players.find((candidate) => candidate.id === selectedPlayerId && candidate.status === 'active');
  const controllerLocationId = player(s, ctx.controllerId).locationId;
  if (!selectedPlayer || !isBattlefield(s, controllerLocationId) || selectedPlayer.locationId !== controllerLocationId) {
    reject('illegal_target', 'Selected player is no longer at the controller battlefield');
  }
  const snapshot = s.cards.filter((candidate) => candidate.ownerPlayerId === selectedPlayerId && candidate.zone === 'hand').map((candidate) => candidate.instanceId);
  for (const inspectedId of snapshot) {
    recordCardExposure(s, inspectedId, 'private_viewers', [ctx.controllerId], false);
  }
  const id = nextId(s, 'interaction');
  const target: RuleNode = {
    id: 'inspected_hand_card', type: 'card_instance', scope: { zone: 'hand', owner: 'any', controller: 'any' },
    count: { min: 0, max: 1 }, visibility: 'private_to_controller',
  };
  return {
    id, controllerId: ctx.controllerId, target, candidates: [...snapshot], min: 0, max: 1,
    context: structuredClone(ctx), remainingEffects: [],
    interaction: {
      kind: 'same_battlefield_private_hand_return_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
      sourceCardInstanceId: ctx.sourceCardId, abilityId: ctx.abilityId, createdRevision: runtime(s).revision + 1,
      continuationRef: `${id}:continuation`, playerTargetId, selectedPlayerId,
      constraints: { kind: 'target', targetKind: 'card', min: 0, max: 1, distinct: true },
    },
  };
}

function createPrivateOptionalHandPlayInteraction(s: GameState, ctx: EffectContext, a: AuthoringAbility, effects: RuleNode[]): PendingDecision {
  if (!isPrivateOptionalHandPlayInteractionSemantic(a)) reject('resolution_failed', 'Unsupported private optional hand-play interaction semantic shape');
  const target = a.targets[0]!;
  const count = node(target.count);
  const min = Number(count.min); const max = Number(count.max);
  const snapshot = candidates(s, ctx, target);
  const id = nextId(s, 'interaction');
  return {
    id, controllerId: ctx.controllerId, target, candidates: [...snapshot], min, max,
    context: structuredClone(ctx), remainingEffects: effects,
    interaction: {
      kind: 'private_optional_hand_play_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
      sourceCardInstanceId: ctx.sourceCardId, abilityId: ctx.abilityId, createdRevision: runtime(s).revision + 1,
      continuationRef: `${id}:continuation`,
      constraints: { kind: 'target', targetKind: 'card', min, max, distinct: true },
    },
  };
}

function rulerFreePlayCandidates(s: GameState, boundPlayerId: string): string[] {
  return s.cards.filter((candidate) => candidate.controllerPlayerId === boundPlayerId && candidate.zone === 'hand' &&
    !playFailure(s, boundPlayerId, candidate.instanceId, false, true, true, true, false, true)).map((candidate) => candidate.instanceId);
}

function findRulerSealUseCardDef(pack: AbilityRuntime['pack'], issuerServant?: string): ExecutableCardDefinition | undefined {
  const cards = Object.values(pack.cards) as ExecutableCardDefinition[];
  return cards.find(def =>
    def.abilities.some(isRulerSealUseSemantic) && (!def.ownerId || (issuerServant !== undefined && def.ownerId === issuerServant)))
    ?? cards.find(def => def.abilities.some(isRulerSealUseSemantic));
}

function ensureRulerSealUseCardForIssuer(s: GameState, issuerPlayerId: PlayerId): void {
  const r = runtime(s);
  const alreadyPresent = s.cards.some(c =>
    c.controllerPlayerId === issuerPlayerId &&
    c.zone !== 'removed_from_game' &&
    !!r.pack.cards[c.definitionId]?.abilities.some(isRulerSealUseSemantic));
  if (alreadyPresent) return;
  const issuerServant = player(s, issuerPlayerId).servantCardId;
  const sealDef = findRulerSealUseCardDef(r.pack, issuerServant);
  if (!sealDef) return;
  const instanceId = nextId(s, 'ruler-seal-card');
  s.cards.push({
    instanceId,
    definitionId: sealDef.id,
    ownerPlayerId: issuerPlayerId,
    controllerPlayerId: issuerPlayerId,
    zone: 'skill',
    visibility: { scope: 'owner_only', ownerPlayerId: issuerPlayerId },
  });
  r.cardState[instanceId] = { active: false, faceDown: false, playedRound: s.round.roundNumber };
}

function grantRulerSealBindings(s: GameState, ctx: EffectContext): void {
  const selected = ctx.selections.bound_players ?? [];
  if (!isLeastBoundSelection(s, ctx.controllerId, selected, 2)) reject('illegal_target', 'Ruler binding must select exactly the two least-bound eligible players');
  const r = runtime(s);
  ensureRulerSealUseCardForIssuer(s, ctx.controllerId);
  for (const boundPlayerId of selected) {
    const id = nextId(s, 'ruler-seal');
    r.rulerSealBindings.push({ id, issuerPlayerId: ctx.controllerId, boundPlayerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, grantedRound: s.round.roundNumber, spent: false });
    const issuerHistory = r.rulerSealBindingHistory[ctx.controllerId] ??= {};
    issuerHistory[boundPlayerId] = (issuerHistory[boundPlayerId] ?? 0) + 1;
    r.events.push({ type: 'ruler_seal_granted', playerId: boundPlayerId, controllerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId });
  }
}

function settleRulerSealUse(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  const option = ctx.selections.ruler_seal_option ?? []; const bound = ctx.selections.bound_player ?? [];
  if (option.length !== 1 || bound.length !== 1) reject('resolution_failed', 'Ruler seal use requires one option and one bound player');
  const boundPlayerId = bound[0]!; const branch = option[0]!;
  const binding = unspentRulerSealBindings(s, ctx.controllerId, boundPlayerId)[0];
  if (!binding) reject('illegal_target', 'No unspent Ruler seal exists for this issuer and bound player');
  const effect = a.effects[0]!; const destinations = Array.isArray(effect.moveDestinations) ? effect.moveDestinations.filter((entry): entry is string => typeof entry === 'string') : [];
  const r = runtime(s);
  if (branch === 'move') {
    const firstOptionOverride = [...matchingActiveRuleModifiers(s, ctx.controllerId, 'ruler_seal.first_option_add_attack_card', 'set')]
      .map(m => str(m.cardId))
      .find(Boolean);
    if (firstOptionOverride) {
      if (!r.pack.cards[firstOptionOverride]) reject('resolution_failed', `Ruler seal override card '${firstOptionOverride}' is not in pack`);
      binding.spent = true; binding.spentRound = s.round.roundNumber;
      const createdId = nextId(s, 'created');
      s.cards.push({
        instanceId: createdId,
        definitionId: firstOptionOverride,
        ownerPlayerId: ctx.controllerId,
        controllerPlayerId: ctx.controllerId,
        zone: 'attack_area',
        visibility: { scope: 'public' },
        generatedBy: ctx.sourceCardId,
      });
      r.cardState[createdId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
      recordFirstActivationRound(s, createdId);
      r.events.push({ type: 'ruler_seal_attack_added', playerId: ctx.controllerId, sourceCardId: createdId, abilityId: ctx.abilityId });
    } else {
      if (rulerSealMovementLocked(s, boundPlayerId)) reject('movement_locked', 'Bound player cannot move this round');
      const enabled = getEnabledLocations(s.map, s.locationConfig).map((location) => location.id);
      const legalDestinations = destinations.filter((id) => enabled.includes(id as LocationId));
      if (legalDestinations.length !== 2) reject('resolution_failed', 'Ruler seal move destinations are unavailable');
      binding.spent = true; binding.spentRound = s.round.roundNumber;
      const id = nextId(s, 'ruler-seal-move');
      r.pendingDecision = {
        id, controllerId: ctx.controllerId, target: { id: 'ruler_seal_destination', type: 'choice', count: { min: 1, max: 1 }, options: legalDestinations.map((destination) => ({ id: destination })) },
        candidates: legalDestinations, min: 1, max: 1, context: structuredClone(ctx), remainingEffects: [],
        interaction: { kind: 'ruler_seal_move_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
          sourceCardInstanceId: ctx.sourceCardId, abilityId: ctx.abilityId, createdRevision: r.revision + 1, continuationRef: `${id}:continuation`,
          sealId: binding.id, issuerPlayerId: ctx.controllerId, boundPlayerId, destinations: legalDestinations,
          constraints: { kind: 'target', targetKind: 'location', min: 1, max: 1, distinct: true } },
      };
    }
  } else if (branch === 'lock_movement') {
    binding.spent = true; binding.spentRound = s.round.roundNumber;
    installRulerSealMovementLock(s, boundPlayerId);
  } else if (branch === 'free_play_reward') {
    binding.spent = true; binding.spentRound = s.round.roundNumber;
    const rewardVp = Number(effect.rewardVp);
    if (rewardVp !== 2) reject('resolution_failed', 'Ruler seal reward must be exactly 2 VP');
    if (r.pendingRulerSealRewards.some((entry) => entry.sealId === binding.id)) reject('resolution_failed', 'Ruler seal reward already armed');
    r.pendingRulerSealRewards.push({ sealId: binding.id, issuerPlayerId: ctx.controllerId, boundPlayerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, round: s.round.roundNumber, rewardVp });
    const id = nextId(s, 'ruler-seal-free-play'); const snapshot = rulerFreePlayCandidates(s, boundPlayerId);
    r.pendingDecision = { id, controllerId: boundPlayerId, target: { id: 'ruler_free_play_card', type: 'card_instance', scope: { zone: 'hand', controller: 'self' }, count: { min: 0, max: 1 }, visibility: 'private_to_controller' },
      candidates: snapshot, min: 0, max: 1, context: structuredClone(ctx), remainingEffects: [],
      interaction: { kind: 'ruler_seal_free_play_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
        sourceCardInstanceId: ctx.sourceCardId, abilityId: ctx.abilityId, createdRevision: r.revision + 1, continuationRef: `${id}:continuation`,
        sealId: binding.id, issuerPlayerId: ctx.controllerId, boundPlayerId, rewardVp, constraints: { kind: 'target', targetKind: 'card', min: 0, max: 1, distinct: true } },
    };
  } else reject('resolution_failed', 'Unsupported Ruler seal option');
  r.events.push({ type: 'ruler_seal_spent', playerId: boundPlayerId, controllerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId });
}

function settlePendingRulerSealRewards(s: GameState, event: AbilityEvent): void {
  if (event.type !== 'after_battle_result_determined' || !event.battleResult) return;
  const r = runtime(s); const participants = new Set(event.battleParticipantIds ?? [...event.battleResult.winners, ...event.battleResult.loserIds]);
  const remaining = [];
  for (const reward of r.pendingRulerSealRewards) {
    if (reward.round !== s.round.roundNumber || !participants.has(reward.boundPlayerId)) { remaining.push(reward); continue; }
    if (event.battleResult.winners.includes(reward.boundPlayerId)) {
      if (hasActiveRuleModifier(s, reward.issuerPlayerId, 'ruler_seal.vp_reward', 'forbid') || isLocationResourceGainForbidden(s, reward.issuerPlayerId, 'vp')) {
        r.events.push({ type: 'ruler_seal_vp_blocked', playerId: reward.issuerPlayerId, sourceCardId: reward.sourceCardId, abilityId: reward.abilityId, triggerEventId: event.id });
      } else {
        const recipient = player(s, reward.issuerPlayerId); const before = recipient.vp; recipient.vp += reward.rewardVp;
        r.events.push({ type: 'victory_points_adjusted', playerId: reward.issuerPlayerId, sourceCardId: reward.sourceCardId, abilityId: reward.abilityId, delta: reward.rewardVp, before, after: recipient.vp, triggerEventId: event.id });
      }
    }
  }
  r.pendingRulerSealRewards = remaining;
}

function exactPlayerArray(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
function isExactFrozenCardIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length >= 1 &&
    value.every((id) => typeof id === 'string' && id.length > 0) && new Set(value).size === value.length;
}
function exactFrozenCardIdList(left: unknown, right: unknown): boolean {
  return isExactFrozenCardIdList(left) && isExactFrozenCardIdList(right) && exactPlayerArray(left, right);
}
function isExactOpponentCloseToOneConstraints(value: unknown): boolean {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return exactPlayerArray(keys, ['distinct', 'kind', 'max', 'min', 'targetKind']) &&
    record.kind === 'target' && record.targetKind === 'card' && record.min === 1 && record.max === 1 && record.distinct === true;
}
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function isExactOpponentCloseToOneContext(value: unknown): value is EffectContext {
  if (!isPlainRecord(value) || !isPlainRecord(value.variables) || !isPlainRecord(value.selections)) return false;
  const keys = Object.keys(value).sort();
  return exactPlayerArray(keys, ['abilityId', 'controllerId', 'selections', 'sourceCardId', 'variables']) &&
    typeof value.controllerId === 'string' && value.controllerId.length > 0 &&
    typeof value.sourceCardId === 'string' && value.sourceCardId.length > 0 &&
    typeof value.abilityId === 'string' && value.abilityId.length > 0 &&
    Object.keys(value.variables).length === 0 && Object.keys(value.selections).length === 0;
}
function isExactOpponentCloseToOneTarget(value: unknown): value is RuleNode {
  if (!isPlainRecord(value) || !isPlainRecord(value.count)) return false;
  const keys = Object.keys(value).sort();
  const countKeys = Object.keys(value.count).sort();
  return exactPlayerArray(keys, ['count', 'id', 'type']) && exactPlayerArray(countKeys, ['max', 'min']) &&
    ['frozen_non_residual_attack_to_keep', 'frozen_non_residual_attack_to_close'].includes(str(value.id)) && value.type === 'card_instance' &&
    value.count.min === 1 && value.count.max === 1;
}
function exactPlayerPowerMap(left: Record<string, number>, right: Record<string, number>, ids: readonly string[]): boolean {
  return Object.keys(left).length === ids.length && Object.keys(right).length === ids.length &&
    ids.every((id) => Object.prototype.hasOwnProperty.call(left, id) && Object.prototype.hasOwnProperty.call(right, id) && left[id] === right[id]);
}
function isExactPlayerOwnerMap(value: unknown, ids: readonly string[]): value is Record<string, string> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return Object.keys(record).length === ids.length && ids.every((id) =>
    Object.prototype.hasOwnProperty.call(record, id) && typeof record[id] === 'string' && record[id]!.length > 0);
}
function exactPlayerOwnerMap(left: unknown, right: unknown, ids: unknown): boolean {
  if (!isExactFrozenCardIdList(ids)) return false;
  return isExactPlayerOwnerMap(left, ids) && isExactPlayerOwnerMap(right, ids) && ids.every((id) => left[id] === right[id]);
}
function livePlayerOwnersMatchFrozen(s: GameState, frozen: unknown, ids: unknown): boolean {
  if (!isExactFrozenCardIdList(ids) || !isExactPlayerOwnerMap(frozen, ids)) return false;
  return ids.every((instanceId) => {
    const current = s.cards.find((candidate) => candidate.instanceId === instanceId);
    return !!current && current.ownerPlayerId === frozen[instanceId];
  });
}
function isExactNonEmptyPlayerIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length >= 1 &&
    value.every((id) => typeof id === 'string' && id.length > 0) && new Set(value).size === value.length;
}
function isValidOpponentCloseToOneSourceCardState(value: unknown): value is CardRuntimeState {
  return isPlainRecord(value) && typeof value.active === 'boolean' && typeof value.faceDown === 'boolean' &&
    Number.isSafeInteger(value.playedRound);
}
function opponentCloseToOneQueueMatchesServerAuthority(s: GameState, queue: PendingOpponentCloseToOne[]): boolean {
  const authority = getOpponentCloseToOneServerAuthority(s);
  if (!authority || !Number.isSafeInteger(authority.nextIndex) || authority.nextIndex < 0 || authority.nextIndex >= authority.entries.length) return false;
  const remaining = authority.entries.slice(authority.nextIndex);
  if (remaining.length !== queue.length) return false;
  const remainingPlayerIds = remaining.map((entry) => entry.decisionPlayerId);
  if (!exactPlayerArray(queue.map((entry) => entry.decisionPlayerId), remainingPlayerIds)) return false;
  return queue.every((entry, index) => {
    const frozen = remaining[index]!;
    return entry.initiatingControllerId === frozen.initiatingControllerId &&
      entry.decisionPlayerId === frozen.decisionPlayerId && entry.sourceCardId === frozen.sourceCardId &&
      entry.abilityId === frozen.abilityId && entry.battlefieldId === frozen.battlefieldId &&
      exactFrozenCardIdList(entry.qualifyingCardIds, frozen.qualifyingCardIds) &&
      exactPlayerOwnerMap(entry.qualifyingCardOwners, frozen.qualifyingCardOwners, frozen.qualifyingCardIds) &&
      exactPlayerArray(entry.remainingDecisionPlayerIds, remainingPlayerIds.slice(index));
  });
}
function hasExactOpponentCloseToOneDecisionRootKeys(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  return exactPlayerArray(Object.keys(value).sort(), ['candidates', 'context', 'controllerId', 'id', 'interaction', 'max', 'min', 'remainingEffects', 'target']);
}
function hasExactOpponentCloseToOneInteractionRootKeys(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  return exactPlayerArray(Object.keys(value).sort(), ['abilityId', 'battlefieldId', 'cancelPolicy', 'constraints', 'continuationRef', 'createdRevision', 'decisionPlayerId', 'initiatingControllerId', 'kind', 'qualifyingCardIds', 'qualifyingCardOwners', 'remainingDecisionPlayerIds', 'sourceCardInstanceId', 'template', 'visibility']);
}
function isExactOpponentCloseToOneQueueEntry(value: unknown): value is PendingOpponentCloseToOne {
  if (!isPlainRecord(value)) return false;
  const keys = Object.keys(value).sort();
  return exactPlayerArray(keys, ['abilityId', 'battlefieldId', 'decisionPlayerId', 'initiatingControllerId', 'qualifyingCardIds', 'qualifyingCardOwners', 'remainingDecisionPlayerIds', 'sourceCardId']) &&
    typeof value.initiatingControllerId === 'string' && value.initiatingControllerId.length > 0 &&
    typeof value.decisionPlayerId === 'string' && value.decisionPlayerId.length > 0 && value.decisionPlayerId !== value.initiatingControllerId &&
    typeof value.sourceCardId === 'string' && value.sourceCardId.length > 0 &&
    typeof value.abilityId === 'string' && value.abilityId.length > 0 &&
    typeof value.battlefieldId === 'string' && value.battlefieldId.length > 0 &&
    isExactFrozenCardIdList(value.qualifyingCardIds) && isExactPlayerOwnerMap(value.qualifyingCardOwners, value.qualifyingCardIds) &&
    isExactNonEmptyPlayerIdList(value.remainingDecisionPlayerIds);
}
function isExactOpponentCloseToOneQueue(s: GameState, value: unknown): value is PendingOpponentCloseToOne[] {
  if (!Array.isArray(value) || value.length < 1) return false;
  let priorSeat = -Infinity;
  const decisionPlayerIds = new Set<string>();
  let first: PendingOpponentCloseToOne | undefined;
  for (const rawEntry of value) {
    if (!isExactOpponentCloseToOneQueueEntry(rawEntry)) return false;
    const entry = rawEntry;
    first ??= entry;
    if (entry.initiatingControllerId !== first.initiatingControllerId || entry.sourceCardId !== first.sourceCardId ||
        entry.abilityId !== first.abilityId || entry.battlefieldId !== first.battlefieldId ||
        decisionPlayerIds.has(entry.decisionPlayerId)) return false;
    const decisionPlayer = s.players.find((candidate) => candidate.id === entry.decisionPlayerId);
    const closeOne = selectsAttackToClose(definition(s, entry.sourceCardId)?.abilities.find(ability => ability.id === entry.abilityId));
    if ((!closeOne && entry.qualifyingCardIds.length < 2) ||
        (closeOne && (value.length !== 1 || soleOpponentAttackCloseTarget(s, entry.initiatingControllerId) !== entry.decisionPlayerId))) return false;
    if (!decisionPlayer || decisionPlayer.status !== 'active' || decisionPlayer.locationId !== entry.battlefieldId ||
        decisionPlayer.seat <= priorSeat ||
        !exactFrozenCardIdList(qualifyingOpponentCloseToOneCardIds(s, entry.decisionPlayerId, closeOne, entry.initiatingControllerId), entry.qualifyingCardIds) ||
        !livePlayerOwnersMatchFrozen(s, entry.qualifyingCardOwners, entry.qualifyingCardIds)) return false;
    priorSeat = decisionPlayer.seat;
    decisionPlayerIds.add(entry.decisionPlayerId);
  }
  const queueDecisionPlayerIds = value.map((entry) => entry.decisionPlayerId);
  if (value.some((entry, index) => !exactPlayerArray(entry.remainingDecisionPlayerIds, queueDecisionPlayerIds.slice(index)))) return false;
  const initiatingController = s.players.find((candidate) => candidate.id === first!.initiatingControllerId);
  return !!initiatingController && initiatingController.status === 'active' && initiatingController.locationId === first!.battlefieldId;
}
function stageNextCombatOpponentPowerVpRewardDecision(s: GameState): void {
  const r = runtime(s);
  if (r.pendingDecision) return;
  const pending = r.pendingCombatOpponentPowerVpRewards?.[0];
  if (!pending) return;
  const id = nextId(s, 'combat-opponent-power-vp-reward');
  const target: RuleNode = { id: 'resolved_battle_opponent', type: 'player', count: { min: 1, max: 1 } };
  r.pendingDecision = {
    id, controllerId: pending.controllerId, target, candidates: [...pending.opponentIds], min: 1, max: 1,
    context: { controllerId: pending.controllerId, sourceCardId: pending.sourceCardId, abilityId: pending.abilityId, variables: {}, selections: {} },
    remainingEffects: [],
    interaction: {
      kind: 'combat_opponent_power_vp_reward_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
      sourceCardInstanceId: pending.sourceCardId, abilityId: pending.abilityId, createdRevision: r.revision + 1,
      continuationRef: `${id}:continuation`, triggerEventId: pending.triggerEventId,
      battlePhaseResolutionId: pending.battlePhaseResolutionId, battleId: pending.battleId, resultId: pending.resultId, battlefieldId: pending.battlefieldId,
      participantIds: [...pending.participantIds], participantPowers: { ...pending.participantPowers }, opponentIds: [...pending.opponentIds],
      divisor: COMBAT_OPPONENT_POWER_VP_REWARD_DIVISOR,
      constraints: { kind: 'target', targetKind: 'player', min: 1, max: 1, distinct: true },
    },
  };
}
function stageCombatOpponentPowerVpReward(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  if (!isAcceptedCombatOpponentPowerVpRewardAbility(a, 'compiled')) reject('resolution_failed', 'Unsupported frozen combat-opponent power VP reward semantic shape');
  const facts = trustedCombatOpponentPowerRewardFacts(s, ctx.controllerId, ctx.event);
  if (!facts) reject('invalid_event', 'Combat-opponent power reward requires a trusted resolved-battle root snapshot');
  const r = runtime(s);
  const queue = r.pendingCombatOpponentPowerVpRewards ??= [];
  if (queue.some((entry) => entry.sourceCardId === ctx.sourceCardId && entry.abilityId === ctx.abilityId && entry.triggerEventId === ctx.event!.id)) return;
  queue.push({
    controllerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, triggerEventId: ctx.event!.id,
    battlePhaseResolutionId: facts.battlePhaseResolutionId, battleId: facts.battleId, resultId: facts.resultId, battlefieldId: facts.battlefieldId,
    participantIds: [...facts.participantIds], participantPowers: { ...facts.participantPowers }, opponentIds: [...facts.opponentIds],
  });
  stageNextCombatOpponentPowerVpRewardDecision(s);
}

function isResidualAttackCardDefinition(cardDefinition: AuthoringCard | undefined): boolean {
  return !!cardDefinition && cardDefinition.abilities.some((ability) =>
    ability.kind === 'residual' && (
      !['discard_at_round_end', 'close_at_round_end'].includes(str(ability.lifecycle?.cleanup)) ||
      (ability.lifecycle?.duration === 'round_count' && Number.isInteger(ability.lifecycle.rounds) && Number(ability.lifecycle.rounds) >= 2)
    ));
}
function soleOpponentAttackCloseTarget(s: GameState, controllerId: string): string | undefined {
  const locationId = player(s, controllerId).locationId;
  if (!isBattlefield(s, locationId)) return undefined;
  const opponents = s.players.filter(candidate => candidate.status === 'active' &&
    candidate.locationId === locationId && candidate.id !== controllerId);
  const opponent = opponents[0];
  return opponents.length === 1 && opponent &&
    !isProtectedFromOpponentEffects(s, opponent.id, controllerId) &&
    qualifyingOpponentCloseToOneCardIds(s, opponent.id, true, controllerId).length > 0 ? opponent.id : undefined;
}

function qualifyingOpponentCloseToOneCardIds(s: GameState, decisionPlayerId: string, closeOne = false, initiatorId?: string): string[] {
  const r = runtime(s);
  return s.cards.filter((candidate) => {
    if (candidate.controllerPlayerId !== decisionPlayerId || candidate.zone !== 'attack_area') return false;
    const cardDefinition = r.pack.cards[candidate.definitionId];
    if (!cardDefinition || residualAttackInstance(s, candidate.instanceId)) return false;
    const state: unknown = r.cardState[candidate.instanceId];
    if (!isValidOpponentCloseToOneSourceCardState(state)) {
      if (closeOne) return false;
      reject('resolution_failed', 'Malformed opponent close-to-one qualifying card runtime state');
    }
    return state.active === true && state.faceDown === false && !isBoudicaOpponentCloseForbidden(s, candidate.instanceId, initiatorId) && (!closeOne || !isCardCloseForbidden(s, candidate.instanceId));
  }).map((candidate) => candidate.instanceId);
}
function stageNextOpponentCloseToOneDecision(s: GameState): void {
  const r = runtime(s);
  if (r.pendingDecision) return;
  const queue: unknown = r.pendingOpponentCloseToOne;
  if (queue === undefined) return;
  if (!Array.isArray(queue)) reject('resolution_failed', 'Corrupt opponent close-to-one queue state');
  if (queue.length === 0) return;
  if (!isExactOpponentCloseToOneQueue(s, queue)) reject('resolution_failed', 'Corrupt or stale opponent close-to-one queue state');
  if (!opponentCloseToOneQueueMatchesServerAuthority(s, queue)) {
    reject('resolution_failed', 'Corrupt or stale opponent close-to-one server authority');
  }
  const pending = queue[0]!;
  const id = nextId(s, 'opponent-close-to-one');
  const closeOne = selectsAttackToClose(abilityDefinition(s, pending.sourceCardId, pending.abilityId));
  const target: RuleNode = { id: closeOne ? 'frozen_non_residual_attack_to_close' : 'frozen_non_residual_attack_to_keep',
    type: 'card_instance', count: { min: 1, max: 1 } };
  r.pendingDecision = {
    id, controllerId: pending.decisionPlayerId, target, candidates: [...pending.qualifyingCardIds], min: 1, max: 1,
    context: { controllerId: pending.initiatingControllerId, sourceCardId: pending.sourceCardId, abilityId: pending.abilityId, variables: {}, selections: {} },
    remainingEffects: [],
    interaction: {
      kind: 'opponent_close_non_residual_to_one_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
      sourceCardInstanceId: pending.sourceCardId, abilityId: pending.abilityId, createdRevision: r.revision + 1,
      continuationRef: `${id}:continuation`, initiatingControllerId: pending.initiatingControllerId,
      decisionPlayerId: pending.decisionPlayerId, battlefieldId: pending.battlefieldId, qualifyingCardIds: [...pending.qualifyingCardIds],
      qualifyingCardOwners: { ...pending.qualifyingCardOwners }, remainingDecisionPlayerIds: [...pending.remainingDecisionPlayerIds],
      constraints: { kind: 'target', targetKind: 'card', min: 1, max: 1, distinct: true },
    },
  };
}
function stageOpponentCloseToOne(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  if (!isAcceptedOpponentCloseToOneAbility(a, 'compiled')) reject('resolution_failed', 'Unsupported opponent close-to-one interaction semantic shape');
  const controller = player(s, ctx.controllerId);
  const source = s.cards.find((candidate) => candidate.instanceId === ctx.sourceCardId);
  const r = runtime(s);
  const sourceState: unknown = source ? r.cardState[source.instanceId] : undefined;
  if (controller.status !== 'active' || !isBattlefield(s, controller.locationId) || !source ||
      !isValidOpponentCloseToOneSourceCardState(sourceState) ||
      source.ownerPlayerId !== ctx.controllerId || source.controllerPlayerId !== ctx.controllerId || sourceState.faceDown) {
    reject('invalid_state', 'Opponent close-to-one requires a controller-owned source at an active battlefield');
  }
  const battlefieldId = controller.locationId!;
  const existingQueue: unknown = r.pendingOpponentCloseToOne;
  if (existingQueue !== undefined && !Array.isArray(existingQueue)) reject('resolution_failed', 'Corrupt opponent close-to-one queue state');
  if (getOpponentCloseToOneServerAuthority(s)) reject('pending_resolution', 'Opponent close-to-one server authority is already active');
  const queue = r.pendingOpponentCloseToOne ??= [];
  if (queue.length) reject('pending_resolution', 'Opponent close-to-one queue is already active');
  const opponents = s.players.filter((candidate) => candidate.id !== controller.id && candidate.status === 'active' &&
    candidate.locationId === battlefieldId).sort((left, right) => left.seat - right.seat);
  const closeOne = selectsAttackToClose(a);
  const closeOneTarget = closeOne ? soleOpponentAttackCloseTarget(s, controller.id) : undefined;
  if (closeOne && (!closeOneTarget || sourceState.active !== true)) return;
  const frozenEntries: Array<Omit<PendingOpponentCloseToOne, 'remainingDecisionPlayerIds'>> = [];
  for (const opponent of opponents) {
    if (closeOne && opponent.id !== closeOneTarget) continue;
    const qualifyingCardIds = qualifyingOpponentCloseToOneCardIds(s, opponent.id, closeOne, controller.id);
    if (qualifyingCardIds.length < (closeOne ? 1 : 2)) continue;
    const qualifyingCardOwners = Object.fromEntries(qualifyingCardIds.map((instanceId) =>
      [instanceId, card(s, instanceId).ownerPlayerId]));
    frozenEntries.push({ initiatingControllerId: controller.id, decisionPlayerId: opponent.id, sourceCardId: ctx.sourceCardId,
      abilityId: ctx.abilityId, battlefieldId, qualifyingCardIds, qualifyingCardOwners });
  }
  const frozenDecisionPlayerIds = frozenEntries.map((entry) => entry.decisionPlayerId);
  for (const [index, entry] of frozenEntries.entries()) {
    queue.push({ ...entry, remainingDecisionPlayerIds: frozenDecisionPlayerIds.slice(index) });
  }
  installOpponentCloseToOneServerAuthority(s, queue);
  stageNextOpponentCloseToOneDecision(s);
}
function sameBasePowerCloseTargets(s: GameState, ctx: EffectContext): string[] {
  const location = player(s, ctx.controllerId).locationId;
  if (!isBattlefield(s, location)) return [];
  const atBattlefield = new Set(s.players.filter(p => p.status === 'active' && p.locationId === location).map(p => p.id));
  const pool = s.cards.filter(c => c.zone === 'attack_area' && active(s, c.instanceId) &&
    !runtime(s).cardState[c.instanceId]?.faceDown && isAttack(definition(s, c.instanceId)) && atBattlefield.has(c.controllerPlayerId));
  const values = new Map(pool.map(c => [c.instanceId, baseCardPower(s, c.instanceId).value]));
  return pool.filter(c => c.instanceId !== ctx.sourceCardId && !residualAttackInstance(s, c.instanceId) &&
    pool.some(other => other.instanceId !== c.instanceId && values.get(other.instanceId) === values.get(c.instanceId)))
    .map(c => c.instanceId);
}

function residualAttackInstance(s: GameState, instanceId: string): boolean {
  const cardState = runtime(s).cardState[instanceId] as { residual?: boolean; residualUntilBattleLoss?: true } | undefined;
  return hasCommanderResidue(s, card(s, instanceId)) || cardState?.residualUntilBattleLoss === true || (cardState?.residual ?? isResidualAttackCardDefinition(definition(s, instanceId)));
}

function emitSourceCardClosed(s: GameState, controllerId: string, instanceId: string): void {
  const d = definition(s, instanceId);
  if (!d?.abilities.some(a => a.activation.trigger === 'on_source_card_closed')) return;
  processEvent(s, { id: nextId(s, 'source-closed'), type: 'on_source_card_closed', playerId: controllerId, sourceCardId: instanceId });
}

const MORDRED_HELM_TARGET = 'mordred_helm_paid_card';
const MORDRED_HELM_VALUE = 'mordred_helm_burst_mana';
const MORDRED_BURST_ACTION = 'servant.mordred.skill.sc-mordred-2.mana-burst';
const mordredHelmActionScope = new WeakMap<GameState,{sourceId:string; abilityId:string}>();
const mordredHelmCardTarget = {id:MORDRED_HELM_TARGET,type:'card_instance',count:{min:0,max:1}};

function mordredHelmReady(s:GameState, sourceId:string, a:AuthoringAbility): boolean {
  const src=s.cards.find(c=>c.instanceId===sourceId);
  const actor=s.players.find(p=>p.id===src?.controllerPlayerId);
  return !!src && !!actor && actor.status==='active' && actor.seat===s.round.prioritySeat &&
    actor.servantCardId==='servant.mordred' && src.ownerPlayerId===actor.id &&
    phase(s)==='combat' && !!actor.locationId && isBattlefield(s,actor.locationId) &&
    isMordredHelmPlay(a,src.definitionId) && !runtime(s).preventEffects &&
    !hasEffectDefeat(s,actor.id) && !closeSourceStateError(s,sourceId,actor.id) &&
    !isCardCloseForbidden(s,sourceId) && runtime(s).usedAbilities[phaseAbilityUseKey(s,sourceId,a.id)]!==s.round.roundNumber;
}

function mordredHelmPrintedActions(s:GameState, targetId:string): AuthoringAbility[] {
  return (definition(s,targetId)?.abilities ?? []).filter(a => a.activation.phase==='action' &&
    ['phase_action','passive'].includes(a.kind) && classifyAbilityInteraction(a).kind==='phase_activation');
}
function mordredHelmCandidates(s:GameState, sourceId:string): string[] {
  const src=card(s,sourceId), actor=src.controllerPlayerId;
  return s.cards.filter(c=>c.instanceId!==sourceId && c.ownerPlayerId===actor &&
    c.controllerPlayerId===actor && ['hand','skill'].includes(c.zone) &&
    !playFailure(s,actor,c.instanceId,false,true,true,true)).map(c=>c.instanceId);
}

function mordredHelmBurstTarget(s:GameState, controllerId:string, targetId:string): RuleNode {
  const max=Math.max(0,Math.min(10,player(s,controllerId).mana-quotePlay(s,{type:'play_card',cardInstanceId:targetId})));
  return {id:MORDRED_HELM_VALUE,type:'choice',count:{min:0,max:1},options:Array.from({length:max+1},(_,x)=>
    ({id:'mordred-helm-x:'+x,label:'支付 '+x+' 魔力'}))};
}
function mordredHelmDecisionShape(s:GameState,ctx:EffectContext,targetId?:string) {
  const a=restoredAbility(s,ctx.sourceCardId,ctx.abilityId);
  const source=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
  if (!a || ctx.abilityId!==MORDRED_HELM_PLAY || source?.controllerPlayerId!==ctx.controllerId ||
      !mordredHelmReady(s,source.instanceId,a) || ctx.event || Object.keys(ctx.variables).length) return undefined;
  const candidates=mordredHelmCandidates(s,source.instanceId);
  if (!candidates.length) return undefined;
  if (targetId===undefined && Object.keys(ctx.selections).length===0) return {target:mordredHelmCardTarget,candidates};
  if (!targetId || !candidates.includes(targetId) || Object.keys(ctx.selections).length!==1 ||
      !exactStringSequence(ctx.selections[MORDRED_HELM_TARGET]??[],[targetId]) ||
      card(s,targetId).definitionId!==MORDRED_NP || !mordredHelmPrintedActions(s,targetId).some(a=>a.id===MORDRED_BURST_ACTION))
    return undefined;
  const target=mordredHelmBurstTarget(s,ctx.controllerId,targetId);
  return {target,candidates:nodes(target.options).map(option=>str(option.id))};
}
function stageMordredHelmDecision(s:GameState, ctx:EffectContext,targetId?:string) {
  const shape=mordredHelmDecisionShape(s,ctx,targetId);
  if(!shape || runtime(s).pendingDecision) reject('no_legal_target','No paid Mordred helm play is available');
  runtime(s).pendingDecision={id:nextId(s,'mordred-helm'),controllerId:ctx.controllerId,
    target:shape.target,candidates:shape.candidates,min:0,max:1,context:structuredClone(ctx),remainingEffects:[]};
}
function validMordredHelmDecision(s:GameState,d:PendingDecision):boolean {
  const targetId=d.target.id===MORDRED_HELM_VALUE?d.context.selections[MORDRED_HELM_TARGET]?.[0]:undefined;
  const shape=mordredHelmDecisionShape(s,d.context,targetId);
  return !!shape && d.controllerId===d.context.controllerId && !d.interaction && !d.remainingEffects.length &&
    d.min===0 && d.max===1 && exactRestoreValue(d.target,shape.target) && exactStringSequence(d.candidates,shape.candidates);
}
function settleMordredHelmPlay(s:GameState,ctx:EffectContext,targetId:string,burst?:number) {
  const a=abilityDefinition(s,ctx.sourceCardId,ctx.abilityId);
  if (!mordredHelmReady(s,ctx.sourceCardId,a) || !mordredHelmCandidates(s,ctx.sourceCardId).includes(targetId))
    reject('illegal_target','The paid helm play is no longer available');
  const actions=mordredHelmPrintedActions(s,targetId);
  if (actions.some(action=>action.execution.mode!=='automatic' ||
      (action.id!==MORDRED_BURST_ACTION && action.cost.some(cost=>cost.type==='pay_mana' && typeof node(cost.amount).var==='string'))))
    reject('unsupported','The selected card requires a separate action choice adapter');
  if (actions.some(action=>action.id===MORDRED_BURST_ACTION) !== (burst!==undefined))
    reject('invalid_cost','Select the exact burst cost for this card');
  const key=phaseAbilityUseKey(s,ctx.sourceCardId,a.id);
  runtime(s).usedAbilities[key]=s.round.roundNumber;
  closeOwnAttack(s,ctx.controllerId,ctx.sourceCardId);
  if (runtime(s).pendingDecision || runtime(s).responseWindows.length || runtime(s).hostRequests.length)
    reject('pending_resolution','A nested close window prevents an atomic helm play');
  playBatch(s,ctx.controllerId,[{type:'play_card',cardInstanceId:targetId}],'effect');
  if (actions.length && (runtime(s).pendingDecision || runtime(s).responseWindows.length || runtime(s).hostRequests.length))
    reject('pending_resolution','A nested play window prevents an atomic helm action');
  for(const action of actions){
    const next=context(s,targetId,action.id);
    if(action.id===MORDRED_BURST_ACTION) next.variables={X:burst!};
    mordredHelmActionScope.set(s,{sourceId:targetId,abilityId:action.id});
    try{
      if (!canActivate(s,targetId,action)) reject('illegal_action','The selected card action is not available');
      executeAbility(s,next);
    }finally{mordredHelmActionScope.delete(s);}
    if (action!==actions[actions.length - 1] && (runtime(s).pendingDecision || runtime(s).responseWindows.length || runtime(s).hostRequests.length))
      reject('pending_resolution','Multiple interrupted helm actions need a separate adapter');
  }
  runtime(s).events.push({type:'mordred_helm_paid_play_completed',playerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,
    abilityId:a.id,cardInstanceId:targetId});
}

/** Canonical self-close consumer: an owner's required close is not opponent prevention. */
function closeOwnAttack(s: GameState, controllerId:string, instanceId:string):void {
 const target=card(s,instanceId),d=definition(s,instanceId),r=runtime(s),state=r.cardState[instanceId];
 if(target.controllerPlayerId!==controllerId||!['attack_area','field'].includes(target.zone)||!d||!state?.active||state.faceDown)reject('illegal_target','Required own attack is no longer active');
 const spentDeliriumResidual=shutenDeliriumApplies(s,instanceId) && residualAttackInstance(s,instanceId) &&
   (usedDuringShutenDelirium(s,instanceId) || (state.playedRound<s.round.roundNumber && state.playedAtSequence!==undefined));
 state.active=false;delete state.residualUntilBattleLoss;clearTransientCardTransformState(s,instanceId);
 removeCommanderRoundEffectsOnSourceExit(s, instanceId);
 const limiter=perGamePlayLimit(d);
 if(spentDeliriumResidual || (residualAttackInstance(s,instanceId)&&limiter&&(r.abilityUsage[`play:${instanceId}:${limiter.key}`]??0)>=limiter.uses)){target.zone='removed_from_game';target.visibility={scope:'public'};state.faceDown=false;}
 else if(['servant_skill','master_skill'].includes(d.cardType)){target.controllerPlayerId=target.ownerPlayerId;state.faceDown=false;moveCard(s,instanceId,'skill');}
 else {state.faceDown=true;target.visibility={scope:'owner_only',ownerPlayerId:target.ownerPlayerId};}
 runtime(s).events.push({type:'attack_closed',playerId:controllerId,sourceCardId:instanceId});
 emitSourceCardClosed(s, controllerId, instanceId);
}
function isBattleCloseDrawPlayLuck(card: CardInstance): boolean {
  return ['basic.luck', 'card.luck', 'card.cardluck'].includes(card.definitionId);
}
function matchesResidualAttributeBasic(s: GameState, instanceId: string, attr: string): boolean {
  const d = definition(s, instanceId);
  if (d?.cardType !== 'basic_attack') return false;
  if (Array.isArray(d.cardFace.attributes) && d.cardFace.attributes.includes(attr)) return true;
  return attr === '幸运' && isBattleCloseDrawPlayLuck(card(s, instanceId));
}
function battleCloseDrawPlayLuckCardIds(s: GameState, controllerId: PlayerId): string[] {
  return s.cards.filter((candidate) => candidate.controllerPlayerId === controllerId && candidate.ownerPlayerId === controllerId && candidate.zone === 'hand' &&
    isBattleCloseDrawPlayLuck(candidate)).map((candidate) => candidate.instanceId).sort();
}
function battleCloseDrawPlayOpponentIds(s: GameState, controllerId: PlayerId): PlayerId[] {
  const controller = s.players.find((candidate) => candidate.id === controllerId && candidate.status === 'active');
  if (!controller?.locationId || !isBattlefield(s, controller.locationId)) return [];
  return s.players.filter((candidate) => candidate.id !== controllerId && candidate.status === 'active' && candidate.locationId === controller.locationId)
    .sort((left, right) => Number(left.seat < (s.round.startingSeat ?? 1)) - Number(right.seat < (s.round.startingSeat ?? 1)) || left.seat - right.seat).map((candidate) => candidate.id);
}
function battleCloseDrawPlayCloseCandidateIds(s: GameState, opponentId: PlayerId, controllerId: PlayerId): string[] {
  if (isProtectedFromOpponentEffects(s, opponentId, controllerId)) return [];
  const r = runtime(s);
  return s.cards.filter((candidate) => {
    if (candidate.controllerPlayerId !== opponentId || candidate.zone !== 'attack_area') return false;
    const definition = r.pack.cards[candidate.definitionId]; const state = r.cardState[candidate.instanceId];
    if (!definition || !state || state.active !== true || state.faceDown !== false || cardPlayClassification(s, candidate.instanceId).playKind !== 'attack') return false;
    if (perGamePlayLimit(definition)) return false;
    return !isCardCloseForbidden(s, candidate.instanceId, controllerId);
  }).map((candidate) => candidate.instanceId).sort();
}
function canActivateBattleCloseDrawPlay(s: GameState, sourceId: string, ability: AuthoringAbility): boolean {
  if (!isAcceptedBattleLuckCloseDrawPlayAbility(ability) || runtime(s).pendingBattleCloseDrawPlayTransaction) return false;
  const source = s.cards.find((candidate) => candidate.instanceId === sourceId); if (!source) return false;
  const controller = s.players.find((candidate) => candidate.id === source.controllerPlayerId);
  return !!controller && controller.status === 'active' && !!controller.locationId && isBattlefield(s, controller.locationId) &&
    source.ownerPlayerId === controller.id && runtime(s).cardState[sourceId]?.active === true && runtime(s).cardState[sourceId]?.faceDown === false &&
    battleCloseDrawPlayLuckCardIds(s, controller.id).length > 0 && battleCloseDrawPlayOpponentIds(s, controller.id).length > 0;
}
function recordBattleCloseDrawPlayCard(
  s: GameState, tx: PendingBattleCloseDrawPlayTransaction, reward: BattleCloseDrawPlayReward, drawnCardId: string,
): void {
  reward.drawnCardId = drawnCardId;
  rememberBattleCloseDrawPlayDrawAuthority(s, {
    transactionId: tx.transactionId, controllerId: tx.controllerId, sourceCardId: tx.sourceCardId,
    abilityId: tx.abilityId, round: tx.round, playerId: reward.playerId, closedCardId: reward.closedCardId,
    refundMana: reward.refundMana, drawnCardId,
  });
}

function battleCloseDrawPlayPendingRecycleReward(
  s: GameState, tx: PendingBattleCloseDrawPlayTransaction, pending: PendingDecision | undefined,
): BattleCloseDrawPlayReward | undefined {
  if (!pending || pending.id !== tx.pendingDrawDecisionId || tx.playIndex !== 0 ||
      pending.interaction?.kind !== 'automatic_recycle_keep_v1' || pending.interaction.remainingDraws !== 1 ||
      pending.remainingEffects.length !== 0 || pending.context.sourceCardId !== pending.interaction.sourceCardInstanceId ||
      pending.context.abilityId !== pending.interaction.abilityId ||
      !isCanonicalGenericPendingDecisionForRestore(s, pending) ||
      s.cards.some(card => card.ownerPlayerId === pending.controllerId && card.zone === 'deck')) return undefined;
  const playerId = tx.opponentIds[tx.closeIndex - 1];
  return tx.rewards.find(reward => reward.playerId === playerId && reward.playerId === pending.controllerId && !reward.drawnCardId);
}
function closeBattleCloseDrawPlayCard(s: GameState, opponentId: PlayerId, instanceId: string, controllerId: PlayerId): void {
  if (!battleCloseDrawPlayCloseCandidateIds(s, opponentId, controllerId).includes(instanceId)) reject('resolution_failed', 'Battle close/draw/play target is no longer eligible');
  closeOwnAttack(s, opponentId, instanceId);
}
function battleCloseDrawPlayContext(tx: PendingBattleCloseDrawPlayTransaction): EffectContext {
  return { controllerId: tx.controllerId, sourceCardId: tx.sourceCardId, abilityId: tx.abilityId, variables: {}, selections: {} };
}
function stageBattleCloseDrawPlayLuckChoice(s: GameState, tx: PendingBattleCloseDrawPlayTransaction): void {
  const r = runtime(s); const luckIds = battleCloseDrawPlayLuckCardIds(s, tx.controllerId);
  if (luckIds.length === 0) reject('resolution_failed', 'Battle close/draw/play lost its required Luck discard');
  if (luckIds.length === 1) { tx.discardedLuckCardId = luckIds[0]!; moveCard(s, luckIds[0]!, 'discard'); stageNextBattleCloseDrawPlayCloseChoice(s); return; }
  const id = nextId(s, 'battle-luck-discard');
  r.pendingDecision = { id, controllerId: tx.controllerId, target: { id: 'luck_to_discard', type: 'card_instance', count: { min: 1, max: 1 } }, candidates: luckIds,
    min: 1, max: 1, context: battleCloseDrawPlayContext(tx), remainingEffects: [], interaction: {
      kind: 'battle_luck_discard_choice_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden', sourceCardInstanceId: tx.sourceCardId,
      abilityId: tx.abilityId, createdRevision: r.revision + 1, continuationRef: `${id}:continuation`, controllerId: tx.controllerId, luckCardIds: [...luckIds],
      constraints: { kind: 'target', targetKind: 'card', min: 1, max: 1, distinct: true },
    } };
}
function stageNextBattleCloseDrawPlayCloseChoice(s: GameState): void {
  const r = runtime(s); const tx = r.pendingBattleCloseDrawPlayTransaction; if (!tx || r.pendingDecision) return;
  while (tx.closeIndex < tx.opponentIds.length) {
    const opponentId = tx.opponentIds[tx.closeIndex]!; const candidates = battleCloseDrawPlayCloseCandidateIds(s, opponentId, tx.controllerId);
    if (candidates.length === 0) { tx.closeIndex++; continue; }
    const id = nextId(s, 'battle-close-reward');
    r.pendingDecision = { id, controllerId: tx.controllerId, target: { id: 'opponent_attack_to_close', type: 'card_instance', count: { min: 0, max: 1 } }, candidates,
      min: 0, max: 1, context: battleCloseDrawPlayContext(tx), remainingEffects: [], interaction: {
        kind: 'battle_opponent_close_reward_choice_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden', sourceCardInstanceId: tx.sourceCardId,
        abilityId: tx.abilityId, createdRevision: r.revision + 1, continuationRef: `${id}:continuation`, controllerId: tx.controllerId, opponentId,
        candidateIds: [...candidates], constraints: { kind: 'target', targetKind: 'card', min: 0, max: 1, distinct: true },
      } };
    return;
  }
  stageNextBattleCloseDrawPlayPlayChoice(s);
}
function isDrawnCardPhaseAbility(ability: AuthoringAbility): boolean {
  return classifyAbilityInteraction(ability).kind === 'phase_activation' &&
    (ability.activation.phase === 'action' || ability.activation.phase === 'combat');
}

export function battleDrawnPhaseWindow(s: GameState) {
  const r = s.abilityRuntime;
  const tx = r?.pendingBattleCloseDrawPlayTransaction;
  if (!tx?.phaseWindowId) return undefined;
  const playerId = tx.opponentIds[tx.playIndex - 1];
  const cardInstanceId = tx.rewards.find(entry => entry.playerId === playerId)?.drawnCardId;
  if (!playerId || !cardInstanceId || !r?.battleCloseDrawImmediatePlayHistory?.some(entry =>
    entry.transactionId === tx.transactionId && entry.round === tx.round &&
    entry.playerId === playerId && entry.cardInstanceId === cardInstanceId)) return undefined;
  return { id: tx.phaseWindowId, playerId, cardInstanceId };
}

function stageNextBattleCloseDrawPlayPlayChoice(s: GameState): void {
  const r = runtime(s); const tx = r.pendingBattleCloseDrawPlayTransaction;
  if (!tx || tx.phaseWindowId || r.pendingDecision || r.responseWindows.length || r.hostRequests.length) return;
  while (tx.playIndex < tx.opponentIds.length) {
    const playerId = tx.opponentIds[tx.playIndex]!; const reward = tx.rewards.find((entry) => entry.playerId === playerId);
    if (!reward?.drawnCardId) { tx.playIndex++; continue; }
    const drawn = s.cards.find((candidate) => candidate.instanceId === reward.drawnCardId);
    if (!drawn || drawn.ownerPlayerId !== playerId || drawn.controllerPlayerId !== playerId || drawn.zone !== 'hand' ||
        playFailure(s, playerId, drawn.instanceId, false, true, true, true)) { tx.playIndex++; continue; }
    const id = nextId(s, 'battle-drawn-play');
    r.pendingDecision = { id, controllerId: playerId, target: { id: 'drawn_card_optional_play', type: 'card_instance', count: { min: 0, max: 1 } },
      candidates: [drawn.instanceId], min: 0, max: 1, context: battleCloseDrawPlayContext(tx), remainingEffects: [], interaction: {
        kind: 'battle_drawn_card_optional_play_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden', sourceCardInstanceId: tx.sourceCardId,
        abilityId: tx.abilityId, createdRevision: r.revision + 1, continuationRef: `${id}:continuation`, playerId, drawnCardId: drawn.instanceId,
        constraints: { kind: 'target', targetKind: 'card', min: 0, max: 1, distinct: true },
      } };
    return;
  }
  retireBattleCloseDrawPlayDrawAuthorityForTransaction(s, tx.transactionId);
  delete r.pendingBattleCloseDrawPlayTransaction;
}
function resumeBattleCloseDrawPlayAfterNestedWork(s: GameState): void {
  const r = runtime(s); const tx = r.pendingBattleCloseDrawPlayTransaction;
  if (!tx || tx.pendingDrawDecisionId || r.pendingDecision || r.responseWindows.length || r.hostRequests.length) return;
  if (tx.closeIndex < tx.opponentIds.length) stageNextBattleCloseDrawPlayCloseChoice(s);
  else stageNextBattleCloseDrawPlayPlayChoice(s);
}
function startBattleCloseDrawPlay(s: GameState, ctx: EffectContext): void {
  const r = runtime(s); const ability = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
  if (!canActivateBattleCloseDrawPlay(s, ctx.sourceCardId, ability) || r.pendingBattleCloseDrawPlayTransaction || r.pendingDecision) reject('resolution_failed', 'Battle close/draw/play preflight failed');
  const controller = player(s, ctx.controllerId); const opponentIds = battleCloseDrawPlayOpponentIds(s, ctx.controllerId);
  const tx: PendingBattleCloseDrawPlayTransaction = { transactionId: nextId(s, 'battle-close-draw-play'), controllerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
    round: s.round.roundNumber, battlefieldId: controller.locationId!, opponentIds, closeIndex: 0, playIndex: 0, rewards: [] };
  r.pendingBattleCloseDrawPlayTransaction = tx; stageBattleCloseDrawPlayLuckChoice(s, tx);
}

function battleCloseDrawPlayTransactionLiveValid(s: GameState, tx: PendingBattleCloseDrawPlayTransaction): boolean {
  const r = runtime(s); const source = s.cards.find((candidate) => candidate.instanceId === tx.sourceCardId);
  const controller = s.players.find((candidate) => candidate.id === tx.controllerId);
  const ability = source ? r.pack.cards[source.definitionId]?.abilities.find((candidate) => candidate.id === tx.abilityId) : undefined;
  const closingAttacks = tx.closeIndex < tx.opponentIds.length;
  if (!tx.transactionId || !/^battle-close-draw-play-\d+$/.test(tx.transactionId) || !source || !controller || !ability || !isAcceptedBattleLuckCloseDrawPlayAbility(ability) ||
      source.ownerPlayerId !== tx.controllerId || source.controllerPlayerId !== tx.controllerId ||
      !isBattlefield(s, tx.battlefieldId) || tx.round !== s.round.roundNumber || phase(s) !== 'combat' ||
      (closingAttacks && (controller.status !== 'active' || controller.locationId !== tx.battlefieldId ||
        r.cardState[source.instanceId]?.active !== true || r.cardState[source.instanceId]?.faceDown !== false ||
        !exactPlayerArray(tx.opponentIds, battleCloseDrawPlayOpponentIds(s, tx.controllerId)))) ||
      !Number.isSafeInteger(tx.closeIndex) || tx.closeIndex < 0 || tx.closeIndex > tx.opponentIds.length ||
      !Number.isSafeInteger(tx.playIndex) || tx.playIndex < 0 || tx.playIndex > tx.opponentIds.length ||
      tx.opponentIds.length === 0 || tx.opponentIds.some(id => id === tx.controllerId || !s.players.some(candidate => candidate.id === id)) ||
      new Set(tx.opponentIds).size !== tx.opponentIds.length) return false;
  if (tx.discardedLuckCardId !== undefined) {
    const luck = s.cards.find((candidate) => candidate.instanceId === tx.discardedLuckCardId);
    if (!luck || luck.ownerPlayerId !== tx.controllerId || luck.controllerPlayerId !== tx.controllerId || (closingAttacks && (luck.zone !== 'discard' ||
        !isBattleCloseDrawPlayLuck(luck)))) return false;
  }
  const rewardPlayers = new Set<string>();
  for (const reward of tx.rewards) {
    const opponentIndex = tx.opponentIds.indexOf(reward.playerId);
    if (opponentIndex < 0 || opponentIndex >= tx.closeIndex || rewardPlayers.has(reward.playerId) ||
        !Number.isSafeInteger(reward.refundMana) || reward.refundMana < 0) return false;
    rewardPlayers.add(reward.playerId);
    const closed = s.cards.find((candidate) => candidate.instanceId === reward.closedCardId);
    const closedState = closed ? r.cardState[closed.instanceId] : undefined;
    if (closingAttacks && (!closed || closed.controllerPlayerId !== reward.playerId || closedState?.active !== false)) return false;
    if (closingAttacks && reward.drawnCardId !== undefined) {
      const drawn = s.cards.find((candidate) => candidate.instanceId === reward.drawnCardId);
      if (!drawn || drawn.ownerPlayerId !== reward.playerId || drawn.controllerPlayerId !== reward.playerId) return false;
    }
  }
  return true;
}
function isBattleCloseDrawPlayPendingDecisionLiveValid(s: GameState, decision: PendingDecision): boolean {
  const r = runtime(s); const tx = r.pendingBattleCloseDrawPlayTransaction; const meta = decision.interaction;
  if (!tx || !meta || !battleCloseDrawPlayTransactionLiveValid(s, tx) || decision.remainingEffects.length !== 0 ||
      decision.context.controllerId !== tx.controllerId || decision.context.sourceCardId !== tx.sourceCardId || decision.context.abilityId !== tx.abilityId ||
      meta.sourceCardInstanceId !== tx.sourceCardId || meta.abilityId !== tx.abilityId || meta.template !== 'target' ||
      meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' || meta.continuationRef !== `${decision.id}:continuation` ||
      meta.createdRevision !== r.revision) return false;
  const count = node(decision.target.count);
  if (meta.kind === 'battle_luck_discard_choice_v1') {
    const live = battleCloseDrawPlayLuckCardIds(s, tx.controllerId);
    return tx.discardedLuckCardId === undefined && tx.closeIndex === 0 && tx.playIndex === 0 && tx.rewards.length === 0 &&
      decision.controllerId === tx.controllerId && meta.controllerId === tx.controllerId && decision.target.id === 'luck_to_discard' &&
      decision.target.type === 'card_instance' && count.min === 1 && count.max === 1 && decision.min === 1 && decision.max === 1 &&
      exactPlayerArray(meta.luckCardIds, live) && exactPlayerArray(decision.candidates, live);
  }
  if (meta.kind === 'battle_opponent_close_reward_choice_v1') {
    const opponentId = tx.opponentIds[tx.closeIndex]; if (!opponentId) return false;
    const live = battleCloseDrawPlayCloseCandidateIds(s, opponentId, tx.controllerId);
    return !!tx.discardedLuckCardId && tx.playIndex === 0 && decision.controllerId === tx.controllerId && meta.controllerId === tx.controllerId &&
      meta.opponentId === opponentId && decision.target.id === 'opponent_attack_to_close' && decision.target.type === 'card_instance' &&
      count.min === 0 && count.max === 1 && decision.min === 0 && decision.max === 1 &&
      exactPlayerArray(meta.candidateIds, live) && exactPlayerArray(decision.candidates, live);
  }
  if (meta.kind === 'battle_drawn_card_optional_play_v1') {
    if (tx.closeIndex !== tx.opponentIds.length) return false;
    const playerId = tx.opponentIds[tx.playIndex]; const reward = tx.rewards.find((entry) => entry.playerId === playerId);
    const drawn = reward?.drawnCardId ? s.cards.find((candidate) => candidate.instanceId === reward.drawnCardId) : undefined;
    return !!playerId && !!drawn && drawn.ownerPlayerId === playerId && drawn.controllerPlayerId === playerId && drawn.zone === 'hand' &&
      decision.controllerId === playerId && meta.playerId === playerId && meta.drawnCardId === drawn.instanceId &&
      decision.target.id === 'drawn_card_optional_play' && decision.target.type === 'card_instance' && count.min === 0 && count.max === 1 &&
      decision.min === 0 && decision.max === 1 && decision.candidates.length === 1 && decision.candidates[0] === drawn.instanceId;
  }
  return false;
}
function battleCloseDrawImmediatePlayHistoryValidForRestore(s: GameState): boolean {
  const r = runtime(s); const history = r.battleCloseDrawImmediatePlayHistory ?? [];
  const seen = new Set<string>();
  for (const entry of history) {
    const key = `${entry.transactionId}:${entry.cardInstanceId}`; if (seen.has(key) || !Number.isSafeInteger(entry.round) || entry.round < 1 || entry.round > s.round.roundNumber) return false;
    seen.add(key);
    const source = s.cards.find((candidate) => candidate.instanceId === entry.sourceCardId);
    const cardEntry = s.cards.find((candidate) => candidate.instanceId === entry.cardInstanceId);
    const ability = source ? r.pack.cards[source.definitionId]?.abilities.find((candidate) => candidate.id === entry.abilityId) : undefined;
    if (!source || !ability || !isAcceptedBattleLuckCloseDrawPlayAbility(ability) || source.ownerPlayerId !== entry.controllerId ||
        !cardEntry || cardEntry.ownerPlayerId !== entry.playerId) return false;
  }
  for (const [cardInstanceId, state] of Object.entries(r.cardState)) {
    if (state.actionAbilityAllowedInCombatRound === undefined) continue;
    const cardEntry = s.cards.find((candidate) => candidate.instanceId === cardInstanceId);
    if (!cardEntry) return false;
    if (!history.some(entry => entry.cardInstanceId === cardInstanceId &&
        entry.round === state.actionAbilityAllowedInCombatRound && entry.playerId === cardEntry.controllerPlayerId)) return false;
  }
  return true;
}
const KOTAROU_STRATAGEM_OFFER = 'sc-kotarou-3.offer-stratagem';
function isKotarouStratagemOffer(ability: AuthoringAbility): boolean {
  return ability.id === KOTAROU_STRATAGEM_OFFER && ability.kind === 'forced_trigger' &&
    ability.activation.trigger === 'on_card_played' && ability.activation.requiresSourceState === 'active' &&
    ability.effects.length === 1 && ability.effects[0]?.type === 'kotarou_offer_stratagem';
}
function kotarouStratagemKey(s: GameState, sourceId: string, selectedId: string): string {
  const states = runtime(s).cardState;
  return JSON.stringify(['kotarou-stratagem', sourceId, states[sourceId]?.playedAtSequence,
    selectedId, states[selectedId]?.playedAtSequence]);
}
function isKotarouStratagem(s: GameState, sourceId: string, selectedId: string): boolean {
  const states = runtime(s).cardState;
  return Number.isSafeInteger(states[sourceId]?.playedAtSequence) &&
    Number.isSafeInteger(states[selectedId]?.playedAtSequence) &&
    runtime(s).usedAbilities[kotarouStratagemKey(s, sourceId, selectedId)] === s.round.roundNumber;
}
function battlefieldAttackOfferOrder(s: GameState, battlefieldId: string, allPlayers = false): string[] {
  const starter = s.round.startingSeat ?? 1;
  return s.players.filter(candidate => candidate.status === 'active' && (allPlayers || candidate.locationId === battlefieldId))
    .sort((a, b) => Number(a.seat < starter) - Number(b.seat < starter) || a.seat - b.seat)
    .map(candidate => candidate.id);
}
function battlefieldAttackOfferCandidateIds(s: GameState, playerId: string, tx: PendingBattlefieldAttackOfferTransaction): string[] {
  const stratagem = tx.abilityId === KOTAROU_STRATAGEM_OFFER;
  return s.cards.filter((candidate) => {
    if (stratagem) return candidate.ownerPlayerId === playerId && candidate.controllerPlayerId === playerId &&
      candidate.zone === 'hand' && entersAttackArea(s, candidate.instanceId) &&
      !faceDownEffectPlayFailure(s, playerId, candidate.instanceId);
    if (candidate.controllerPlayerId !== playerId || !['hand', 'skill'].includes(candidate.zone)) return false;
    const definition = runtime(s).pack.cards[candidate.definitionId];
    if (!definition || hasRequiredAdditionalPlayMarker(definition) || cardPlayClassification(s, candidate.instanceId).playKind !== 'attack') return false;
    return !playFailure(s, playerId, candidate.instanceId, false, true, true, true);
  }).map((candidate) => candidate.instanceId).sort();
}
function battlefieldAttackOfferTransactionLiveValid(s: GameState, tx: PendingBattlefieldAttackOfferTransaction): boolean {
  const r = runtime(s); const source = s.cards.find((candidate) => candidate.instanceId === tx.sourceCardId);
  const controller = s.players.find((candidate) => candidate.id === tx.controllerId);
  const ability = source ? r.pack.cards[source.definitionId]?.abilities.find((candidate) => candidate.id === tx.abilityId) : undefined;
  return /^battlefield-attack-offer-tx-\d+$/.test(tx.transactionId) && !!source && !!controller && !!ability &&
    (isAcceptedSameBattlefieldTurnOrderAttackAbility(ability) ||
      (source.definitionId === 'servant.kotarou.skill.sc-kotarou-3' && isKotarouStratagemOffer(ability))) &&
    source.ownerPlayerId === tx.controllerId && source.controllerPlayerId === tx.controllerId &&
    r.cardState[source.instanceId]?.active === true && r.cardState[source.instanceId]?.faceDown === false &&
    controller.status === 'active' && controller.locationId === tx.battlefieldId && isBattlefield(s, tx.battlefieldId) &&
    tx.round === s.round.roundNumber && Number.isSafeInteger(tx.nextIndex) && tx.nextIndex >= 0 && tx.nextIndex <= tx.orderPlayerIds.length &&
    new Set(tx.orderPlayerIds).size === tx.orderPlayerIds.length && new Set(tx.playedPlayerIds).size === tx.playedPlayerIds.length &&
    tx.playedPlayerIds.every((id) => tx.orderPlayerIds.includes(id));
}
function battlefieldAttackOfferContext(tx: PendingBattlefieldAttackOfferTransaction): EffectContext {
  return { controllerId: tx.controllerId, sourceCardId: tx.sourceCardId, abilityId: tx.abilityId, variables: {}, selections: {} };
}
function finishBattlefieldAttackOffer(s: GameState, tx: PendingBattlefieldAttackOfferTransaction): void {
  const r = runtime(s);
  if (tx.abilityId !== KOTAROU_STRATAGEM_OFFER && tx.playedPlayerIds.length > 0) {
    const settlements = r.battlefieldAttackOfferSettlements ??= [];
    rememberBattlefieldAttackOfferCompletedAuthority(s, tx);
    settlements.push({ transactionId: tx.transactionId, controllerId: tx.controllerId, sourceCardId: tx.sourceCardId, abilityId: tx.abilityId,
      round: tx.round, battlefieldId: tx.battlefieldId, playedPlayerIds: [...tx.playedPlayerIds] });
  } else {
    rememberBattlefieldAttackOfferCompletedAuthority(s, tx);
    retireBattlefieldAttackOfferAuthority(s, tx.transactionId);
  }
  delete r.pendingBattlefieldAttackOfferTransaction;
}
function stageNextBattlefieldAttackOfferDecision(s: GameState): void {
  const r = runtime(s); const tx = r.pendingBattlefieldAttackOfferTransaction;
  if (!tx || r.pendingDecision || r.responseWindows.length || r.hostRequests.length) return;
  if (!isBattlefieldAttackOfferServerAuthorityConsistent(s)) reject('resolution_failed', 'Battlefield attack-offer transaction lost authoritative provenance');
  if (!battlefieldAttackOfferTransactionLiveValid(s, tx)) {
    finishBattlefieldAttackOffer(s, tx);
    return;
  }
  while (tx.nextIndex < tx.orderPlayerIds.length) {
    const decisionPlayerId = tx.orderPlayerIds[tx.nextIndex]!;
    const decisionPlayer = s.players.find((candidate) => candidate.id === decisionPlayerId && candidate.status === 'active' &&
      (tx.abilityId === KOTAROU_STRATAGEM_OFFER || candidate.locationId === tx.battlefieldId));
    if (!decisionPlayer) { tx.nextIndex++; rememberBattlefieldAttackOfferProgressAuthority(s, tx); continue; }
    const candidates = battlefieldAttackOfferCandidateIds(s, decisionPlayerId, tx);
    if (candidates.length === 0) { tx.nextIndex++; rememberBattlefieldAttackOfferProgressAuthority(s, tx); continue; }
    const id = nextId(s, 'battlefield-attack-offer');
    r.pendingDecision = { id, controllerId: decisionPlayerId,
      target: { id: 'battlefield_attack_offer_card', type: 'card_instance', count: { min: 0, max: 1 } },
      candidates, min: 0, max: 1, context: battlefieldAttackOfferContext(tx), remainingEffects: [], interaction: {
        kind: 'battlefield_attack_offer_choice_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
        sourceCardInstanceId: tx.sourceCardId, abilityId: tx.abilityId, createdRevision: r.revision + 1,
        continuationRef: `${id}:continuation`, initiatingControllerId: tx.controllerId, decisionPlayerId,
        battlefieldId: tx.battlefieldId, round: tx.round, candidateIds: [...candidates],
        constraints: { kind: 'target', targetKind: 'card', min: 0, max: 1, distinct: true },
      } };
    return;
  }
  finishBattlefieldAttackOffer(s, tx);
}
function resumeBattlefieldAttackOfferAfterNestedWork(s: GameState): void {
  const r = runtime(s); const tx = r.pendingBattlefieldAttackOfferTransaction;
  if (!tx || r.pendingDecision || r.responseWindows.length || r.hostRequests.length) return;
  stageNextBattlefieldAttackOfferDecision(s);
}
function startBattlefieldAttackOffer(s: GameState, ctx: EffectContext, ability: AuthoringAbility): void {
  const r = runtime(s); const source = s.cards.find((candidate) => candidate.instanceId === ctx.sourceCardId);
  const controller = s.players.find((candidate) => candidate.id === ctx.controllerId && candidate.status === 'active');
  if (!source || !controller?.locationId || !isBattlefield(s, controller.locationId) ||
      !(isAcceptedSameBattlefieldTurnOrderAttackAbility(ability) ||
        (isKotarouStratagemOffer(ability) && source.definitionId === 'servant.kotarou.skill.sc-kotarou-3' &&
          ctx.event?.type === 'on_card_played' && ctx.event.sourceCardId === source.instanceId && ctx.event.playerId === controller.id)) ||
      source.ownerPlayerId !== ctx.controllerId || source.controllerPlayerId !== ctx.controllerId ||
      r.cardState[source.instanceId]?.active !== true || r.cardState[source.instanceId]?.faceDown !== false ||
      r.pendingBattlefieldAttackOfferTransaction || r.pendingDecision || r.responseWindows.length || r.hostRequests.length) {
    reject('resolution_failed', 'Battlefield attack-offer preflight failed');
  }
  const orderPlayerIds = battlefieldAttackOfferOrder(s, controller.locationId, isKotarouStratagemOffer(ability));
  const tx: PendingBattlefieldAttackOfferTransaction = { transactionId: nextId(s, 'battlefield-attack-offer-tx'), controllerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
    round: s.round.roundNumber, battlefieldId: controller.locationId, orderPlayerIds, nextIndex: 0, playedPlayerIds: [] };
  r.pendingBattlefieldAttackOfferTransaction = tx;
  rememberBattlefieldAttackOfferStartAuthority(s, tx);
  stageNextBattlefieldAttackOfferDecision(s);
}
function settleBattlefieldAttackOffers(s: GameState, event: AbilityEvent): void {
  const r = runtime(s);
  if (event.type === 'round_end') {
    const expired = (r.battlefieldAttackOfferSettlements ?? []).filter((entry) => entry.round <= s.round.roundNumber);
    for (const entry of expired) retireBattlefieldAttackOfferAuthority(s, entry.transactionId);
    r.battlefieldAttackOfferSettlements = (r.battlefieldAttackOfferSettlements ?? []).filter((entry) => entry.round > s.round.roundNumber);
    return;
  }
  if (event.type !== 'after_battle_result_determined' || !event.resultId || event.id !== event.resultId ||
      !r.trustedBattleResultSnapshots?.[event.resultId] || !event.battlefieldId || !Array.isArray(event.battleParticipantIds) ||
      !Array.isArray(event.battleResult?.loserIds)) return;
  if (!isBattlefieldAttackOfferServerAuthorityConsistent(s)) reject('resolution_failed', 'Battlefield attack-offer settlement lost server authority');
  const settlements = r.battlefieldAttackOfferSettlements ?? [];
  const matching = settlements.filter((entry) => entry.round === s.round.roundNumber && entry.battlefieldId === event.battlefieldId);
  if (!matching.length) return;
  const participants = new Set(event.battleParticipantIds); const losers = new Set(event.battleResult.loserIds);
  for (const entry of matching) {
    const source = s.cards.find((candidate) => candidate.instanceId === entry.sourceCardId);
    const ability = source ? r.pack.cards[source.definitionId]?.abilities.find((candidate) => candidate.id === entry.abilityId) : undefined;
    if (!source || !ability || !isAcceptedSameBattlefieldTurnOrderAttackAbility(ability) || source.ownerPlayerId !== entry.controllerId) {
      reject('resolution_failed', 'Battlefield attack-offer settlement lost source provenance');
    }
    let opponentLostVp = false;
    for (const playerId of entry.playedPlayerIds) {
      if (!participants.has(playerId) || !losers.has(playerId)) continue;
      const target = player(s, playerId); const before = target.vp; target.vp = Math.max(0, target.vp - 2);
      const delta = target.vp - before;
      if (delta !== 0) r.events.push({ type: 'victory_points_adjusted', playerId, controllerId: entry.controllerId,
        sourceCardId: entry.sourceCardId, abilityId: entry.abilityId, delta, before, after: target.vp, triggerEventId: event.id });
      if (playerId !== entry.controllerId && delta < 0) opponentLostVp = true;
    }
    if (opponentLostVp) {
      const controller = player(s, entry.controllerId); const before = controller.vp; controller.vp += 2;
      r.events.push({ type: 'victory_points_adjusted', playerId: controller.id, sourceCardId: entry.sourceCardId,
        abilityId: entry.abilityId, delta: 2, before, after: controller.vp, triggerEventId: event.id });
    }
  }
  const settledSet = new Set(matching);
  for (const entry of matching) retireBattlefieldAttackOfferAuthority(s, entry.transactionId);
  r.battlefieldAttackOfferSettlements = settlements.filter((entry) => !settledSet.has(entry));
}

function closeOpponentCardForCloseToOne(s: GameState, decisionPlayerId: string, instanceId: string): void {
  const target = card(s, instanceId);
  const r = runtime(s);
  const cardDefinition = r.pack.cards[target.definitionId];
  const state: unknown = r.cardState[instanceId];
  if (target.controllerPlayerId !== decisionPlayerId || target.zone !== 'attack_area' || !cardDefinition ||
      !isValidOpponentCloseToOneSourceCardState(state) || state.active !== true || state.faceDown !== false ||
      residualAttackInstance(s, instanceId) || isCardCloseForbidden(s, instanceId)) {
    reject('resolution_failed', 'Opponent close-to-one target can no longer be closed');
  }
  state.active = false;
  clearTransientCardTransformState(s, instanceId);
  if (['servant_skill', 'master_skill'].includes(cardDefinition.cardType)) {
    target.zone = 'skill';
    target.controllerPlayerId = target.ownerPlayerId;
    target.visibility = { scope: 'owner_only', ownerPlayerId: target.ownerPlayerId };
    state.faceDown = false;
  } else {
    state.faceDown = true;
    target.visibility = { scope: 'owner_only', ownerPlayerId: target.ownerPlayerId };
  }
}

const directResourcePrimitiveTypes = new Set(['adjust_mana', 'adjust_victory_points']);
const fixedControllerResourcePrimitiveTypes = new Set(['adjust_mana', 'adjust_victory_points']);

export function isFixedControllerResourceAdjustmentComponent(effect: AuthoringAbility['effects'][number]): boolean {
  if (!fixedControllerResourcePrimitiveTypes.has(str(effect.type))) return false;
  if (effect.player !== undefined && effect.player !== 'controller') return false;
  if (!Number.isSafeInteger(effect.amount)) return false;
  return Object.keys(effect).every((key) => ['type', 'player', 'amount'].includes(key));
}

export function isFixedControllerCommandSealAdjustmentComponent(effect: AuthoringAbility['effects'][number]): boolean {
  if (str(effect.type) !== 'adjust_command_seals') return false;
  if (effect.player !== undefined && effect.player !== 'controller') return false;
  if (!Number.isSafeInteger(effect.amount) || Number(effect.amount) === 0) return false;
  if (effect.directive !== undefined && (typeof effect.directive !== 'string' || effect.directive.length === 0)) return false;
  return Object.keys(effect).every((key) => ['type', 'player', 'amount', 'directive'].includes(key));
}

export function isFixedControllerManaSetComponent(effect: AuthoringAbility['effects'][number]): boolean {
  if (str(effect.type) !== 'set_mana') return false;
  if (effect.player !== undefined && effect.player !== 'controller') return false;
  if (!Number.isSafeInteger(effect.amount) || Number(effect.amount) < 0) return false;
  return Object.keys(effect).every((key) => ['type', 'player', 'amount'].includes(key));
}

function isGameStartFixedControllerManaSetCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' && a.effects.some((effect) => str(effect.type) === 'set_mana');
}

export function isGameStartFixedControllerManaSetSemantic(a: AuthoringAbility): boolean {
  if (!isGameStartFixedControllerManaSetCandidate(a) || a.execution.mode !== 'automatic' ||
    !Array.isArray(a.execution.allowedOperations) || a.execution.allowedOperations.length !== 0) return false;
  if (str(a.activation.trigger) !== 'game_start' || Object.keys(a.activation).some((key) => key !== 'trigger')) return false;
  if (a.conditions.length !== 0 || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  const responseKeys = Object.keys(a.responseWindow);
  if (responseKeys.some((key) => !['order', 'passBehavior'].includes(key)) ||
    (a.responseWindow.order !== undefined && a.responseWindow.order !== 'turn_order') ||
    (a.responseWindow.passBehavior !== undefined && a.responseWindow.passBehavior !== 'decline_this_window') ||
    Object.keys(a.lifecycle).length !== 0 || Object.keys(a.limit).length !== 0 || Object.keys(a.visibility).length !== 0) return false;
  return a.effects.length === 1 && isFixedControllerManaSetComponent(a.effects[0]!);
}

export function isFixedControllerDrawCardsComponent(effect: AuthoringAbility['effects'][number]): boolean {
  if (str(effect.type) !== 'draw_cards') return false;
  if (effect.owner !== undefined && effect.owner !== 'controller') return false;
  if (effect.player !== undefined && effect.player !== 'controller') return false;
  if (effect.owner !== undefined && effect.player !== undefined) return false;
  if (!Number.isSafeInteger(effect.count) || Number(effect.count) <= 0) return false;
  return Object.keys(effect).every((key) => ['type', 'owner', 'player', 'count'].includes(key));
}

export function isFixedControllerSourceRemovalComponent(effect: AuthoringAbility['effects'][number]): boolean {
  if (str(effect.type) !== 'move_source_card') return false;
  const destination = node(effect.to);
  if (str(destination.zone) !== 'removed_from_game') return false;
  if (destination.owner !== undefined && destination.owner !== 'controller') return false;
  if (!Object.keys(destination).every((key) => ['zone', 'owner'].includes(key))) return false;
  return Object.keys(effect).every((key) => ['type', 'to'].includes(key));
}

export function isControllerMasterSkillDefinitionReturnComponent(effect: AuthoringAbility['effects'][number]): boolean {
  if (str(effect.type) !== 'return_card_by_definition') return false;
  const definitionId = str(effect.definitionId);
  const linkedSkillId = str(effect.linkedSkillId);
  if (Boolean(definitionId) === Boolean(linkedSkillId)) return false;
  if (effect.target !== 'controller' || effect.destination !== 'master-skills' || effect.createIfMissing !== true ||
    effect.face !== 'up' || effect.active !== false) return false;
  return Object.keys(effect).every((key) =>
    ['type', 'target', 'definitionId', 'linkedSkillId', 'destination', 'createIfMissing', 'face', 'active'].includes(key));
}

function containsControllerMasterSkillDefinitionReturnCandidate(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsControllerMasterSkillDefinitionReturnCandidate);
  if (!value || typeof value !== 'object') return false;
  const current = node(value);
  if (str(current.type) === 'return_card_by_definition') return true;
  return Object.values(current).some(containsControllerMasterSkillDefinitionReturnCandidate);
}

function hasControllerMasterSkillDefinitionReturnCandidate(a: AuthoringAbility): boolean {
  return containsControllerMasterSkillDefinitionReturnCandidate(a.effects) ||
    containsControllerMasterSkillDefinitionReturnCandidate(a.creates);
}

function resolveControllerMasterSkillDefinitionReturn(s: GameState, ctx: EffectContext, effect: RuleNode): void {
  if (!isControllerMasterSkillDefinitionReturnComponent(effect)) {
    reject('resolution_failed', 'Unsupported controller master-skill definition-return component shape');
  }
  const r = runtime(s); const controller = player(s, ctx.controllerId); const source = card(s, ctx.sourceCardId);
  const sourceDefinition = r.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
  if (source.ownerPlayerId !== controller.id || source.controllerPlayerId !== controller.id || source.zone !== 'skill' ||
    !sourceDefinition || sourceDefinition.cardType !== 'master_skill' || sourceDefinition.ownerId !== controller.masterCardId) {
    reject('invalid_source', 'Definition-return source must be a current controller-owned master_skill in the skill zone');
  }
  const targetDefinitionId = str(effect.definitionId) || str(effect.linkedSkillId);
  const targetDefinition = r.pack.cards[targetDefinitionId] as ExecutableCardDefinition | undefined;
  if (!targetDefinition || targetDefinition.cardType !== 'master_skill' || targetDefinition.ownerId !== controller.masterCardId) {
    reject('invalid_target', 'Definition-return target must be a controller-owned master_skill definition');
  }
  const physical = s.cards.filter((candidate) => candidate.definitionId === targetDefinitionId && candidate.ownerPlayerId === controller.id);
  if (physical.length > 1) reject('invalid_target', 'Definition-return target has duplicate controller-owned physical instances');
  if (physical.length === 1) {
    const target = physical[0]!;
    const fromZone = target.zone;
    target.ownerPlayerId = controller.id;
    target.controllerPlayerId = controller.id;
    target.zone = 'skill';
    target.visibility = { scope: 'owner_only', ownerPlayerId: controller.id };
    clearTransientCardTransformState(s, target.instanceId);
    r.cardState[target.instanceId] = { ...(r.cardState[target.instanceId] ?? { active: false, faceDown: false, playedRound: s.round.roundNumber }), active: false, faceDown: false };
    r.events.push({ type: 'card_returned_by_definition', playerId: controller.id, sourceCardId: ctx.sourceCardId,
      abilityId: ctx.abilityId, cardInstanceId: target.instanceId, fromZone, toZone: 'skill', movedCount: fromZone === 'skill' ? 0 : 1 });
    return;
  }
  const instanceId = nextId(s, 'definition-return');
  s.cards.push({ instanceId, definitionId: targetDefinitionId, ownerPlayerId: controller.id, controllerPlayerId: controller.id,
    zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: controller.id }, generatedBy: ctx.sourceCardId });
  r.cardState[instanceId] = { active: false, faceDown: false, playedRound: s.round.roundNumber };
  r.events.push({ type: 'card_created', playerId: controller.id, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
    cardInstanceId: instanceId, toZone: 'skill', movedCount: 1 });
}

function isSourcePlayBasicAttackDrawTriggerCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'on_card_played' &&
    str(a.activation.requiresSourceState) === 'active' &&
    (a.conditions.some((condition) => str(condition.type) === 'played_with_basic_attack') ||
      a.effects.some((effect) => str(effect.type) === 'draw_cards'));
}

export function isSourcePlayBasicAttackDrawTriggerSemantic(a: AuthoringAbility): boolean {
  if (!isSourcePlayBasicAttackDrawTriggerCandidate(a)) return false;
  if (!Object.keys(a.activation).every((key) => ['trigger', 'requiresSourceState'].includes(key))) return false;
  if (a.conditions.length !== 1 || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || str(a.responseWindow.opens) || Object.keys(a.limit).length !== 0 || Object.keys(a.visibility).length !== 0) return false;
  const conditionNode = a.conditions[0]!;
  const basicCompanion = str(conditionNode.type) === 'played_with_basic_attack' && Object.keys(conditionNode).length === 1;
  const magecraftCompanion = str(conditionNode.type) === 'event_played_card_has_attribute' &&
    str(conditionNode.attribute) === '魔术' && Object.keys(conditionNode).every((key) => ['type', 'attribute'].includes(key));
  if (!basicCompanion && !magecraftCompanion) return false;
  if (a.effects.length !== 1) return false;
  const effect = a.effects[0]!;
  return isFixedControllerDrawCardsComponent(effect) && Number(effect.count) === 1;
}

function sourcePlayBasicAttackDrawEventScopeMatches(s: GameState, event: AbilityEvent, a: AuthoringAbility, sourceCardId: string, controllerId: string): boolean {
  if (event.type !== 'on_card_played' || event.sourceCardId !== sourceCardId || event.playerId !== controllerId) return false;
  const playedCards = event.playedCards ?? [];
  const sourcePlayedFaceUp = playedCards.some((played) =>
    played.instanceId === sourceCardId && played.controllerId === controllerId && !played.faceDown);
  const conditionType = str(a.conditions[0]?.type);
  const companion = playedCards.some((played) =>
    played.instanceId !== sourceCardId && played.controllerId === controllerId && !played.faceDown &&
    (conditionType === 'played_with_basic_attack' ? played.cardType === 'basic_attack'
      : s.cards.some((card) => card.instanceId === played.instanceId && card.controllerPlayerId === controllerId &&
          card.zone === 'attack_area' && entersAttackArea(s, played.instanceId) &&
          getEffectiveCardAttributes(s, played.instanceId).includes('魔术'))));
  return sourcePlayedFaceUp && companion;
}

function isDeploymentResourceRewardCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'after_player_deployed_to_battlefield' &&
    !!str(a.activation.eventLocationId);
}

export function isDeploymentResourceRewardSemantic(a: AuthoringAbility): boolean {
  if (!isDeploymentResourceRewardCandidate(a)) return false;
  if (str(a.activation.phase) || str(a.activation.opens) || str(a.activation.requiresSourceState)) return false;
  if (a.conditions.length !== 0 || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || str(a.responseWindow.opens) || Object.keys(a.limit).length !== 0) return false;
  if (a.effects.length < 1 || a.effects.length > 2) return false;
  return a.effects.every((effect) =>
    isFixedControllerResourceAdjustmentComponent(effect) && Number(effect.amount) > 0);
}

function isResourceNumericTriggerCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'after_controller_enters_location' &&
    !!str(a.activation.eventLocationId);
}

export function isResourceNumericTriggerSemantic(a: AuthoringAbility): boolean {
  if (!isResourceNumericTriggerCandidate(a)) return false;
  if (a.conditions.length !== 0 || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || str(a.responseWindow.opens) || Object.keys(a.limit).length !== 0) return false;
  if (a.effects.length !== 1) return false;
  const effect = a.effects[0]!;
  return effect.type === 'adjust_mana' && isFixedControllerResourceAdjustmentComponent(effect);
}

export function isMagicResistancePowerModifierCandidate(a: AuthoringAbility): boolean {
  if (a.kind !== 'phase_action' || a.ruleModifiers.length === 0) return false;
  return a.ruleModifiers.some((modifier) => {
    const scope = node(modifier.scope);
    return str(modifier.type) === 'combat_power_modifier' ||
      (str(modifier.operation) === 'set' && str(modifier.rule) === 'attack.currentPower' &&
        str(scope.controller) === 'engaged_opponents_same_battlefield');
  });
}

export function isMagicResistancePowerModifierSemantic(a: AuthoringAbility, sourceDefinitionId?: string): boolean {
  if (!isMagicResistancePowerModifierCandidate(a)) return false;
  if (str(a.activation.phase) !== 'combat' || str(a.activation.opens) !== 'controller_combat_action_window' ||
    str(a.activation.requiresSourceState) !== 'active') return false;
  if (!Object.keys(a.activation).every((key) => ['phase', 'opens', 'requiresSourceState'].includes(key))) return false;
  if ((a.conditions.length !== 0 && !isStoredModeGate(a.conditions)) || a.targets.length !== 0 || a.cost.length !== 0 || a.effects.length !== 0 || a.creates.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || Object.keys(a.limit).length !== 0 || Object.keys(a.visibility).length !== 0) return false;
  if (str(a.responseWindow.opens) ||
    (a.responseWindow.order !== undefined && a.responseWindow.order !== 'turn_order') ||
    (a.responseWindow.passBehavior !== undefined && a.responseWindow.passBehavior !== 'decline_this_window') ||
    !Object.keys(a.responseWindow).every((key) => ['order', 'passBehavior'].includes(key))) return false;
  if (a.ruleModifiers.length !== 1) return false;

  const modifier = a.ruleModifiers[0]!;
  const scope = node(modifier.scope);
  const constraints = nodes(scope.constraints);
  const modifierLifecycle = node(modifier.lifecycle);
  const isSetZero = modifier.operation === 'set' && Number(modifier.value) === 0;
  const isAddNegative = modifier.operation === 'add' && Number.isSafeInteger(modifier.value) && Number(modifier.value) < 0;
  if (str(modifier.type) !== 'combat_power_modifier' || (!isSetZero && !isAddNegative) || modifier.rule !== 'attack.currentPower' ||
    !Number.isFinite(Number(modifier.value))) return false;
  if (str(scope.controller) !== 'engaged_opponents_same_battlefield' || str(scope.object) !== 'attack_card' ||
    !Object.keys(scope).every((key) => ['controller', 'object', 'constraints'].includes(key))) return false;
  const c0 = constraints[0];
  if (modifier.id === 'set_engaged_opponent_strength_attack_power_zero' || ['sc-arthur-2.invisible-air','sc-saber-2.invisible-air'].includes(a.id)) {
    if (!isExactWindKingStrengthRoute(sourceDefinitionId??'',a.id) ||
        modifier.id !== 'set_engaged_opponent_strength_attack_power_zero' || c0?.attribute !== '力量') return false;
  }
  const isNotMagic = !!c0 && str(c0.type) === 'not' && Object.keys(c0).every((key) => ['type', 'condition'].includes(key)) &&
    str(node(c0.condition).type) === 'has_attribute' && str(node(c0.condition).attribute) === '魔术' &&
    Object.keys(node(c0.condition)).every((key) => ['type', 'attribute'].includes(key));
  const validConstraint = constraints.length === 1 && (
    (str(c0!.type) === 'has_attribute' && str(c0!.attribute) === '魔术' &&
      Object.keys(c0!).every((key) => ['type', 'attribute'].includes(key))) ||
    (isExactWindKingStrengthRoute(sourceDefinitionId??'',a.id) && modifier.id === 'set_engaged_opponent_strength_attack_power_zero' &&
     modifier.operation === 'set' && modifier.value === 0 && a.conditions.length === 0 &&
     str(c0!.type) === 'has_attribute' && str(c0!.attribute) === '力量' &&
     Object.keys(c0!).every(key => ['type','attribute'].includes(key))) ||
    isNotMagic ||
    isAcceptedUsedPhaseAbilityConstraint(c0!));
  if (!validConstraint) return false;
  if (str(modifierLifecycle.duration) !== 'this_round' ||
    !Object.keys(modifierLifecycle).every((key) => key === 'duration')) return false;
  return Object.keys(modifier).every((key) =>
    ['id', 'printedClause', 'type', 'operation', 'rule', 'scope', 'value', 'lifecycle'].includes(key));
}

function isBattleLossResourceTriggerCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'after_controller_loses_battle' &&
    a.effects.length === 1 &&
    str(a.effects[0]?.type) === 'adjust_command_seals';
}

export function isBattleLossResourceTriggerSemantic(a: AuthoringAbility): boolean {
  if (!isBattleLossResourceTriggerCandidate(a)) return false;
  if (a.conditions.length !== 0 || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || str(a.responseWindow.opens) || Object.keys(a.limit).length !== 0) return false;
  if (a.effects.length !== 1) return false;
  const effect = a.effects[0]!;
  return isFixedControllerCommandSealAdjustmentComponent(effect);
}

function isBattleLossUnpreventableVpTriggerCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'after_controller_loses_battle' &&
    a.effects.length === 1 &&
    str(a.effects[0]?.type) === 'adjust_victory_points';
}

export function isBattleLossUnpreventableVpTriggerSemantic(a: AuthoringAbility): boolean {
  if (!isBattleLossUnpreventableVpTriggerCandidate(a)) return false;
  if (str(a.activation.phase) || str(a.activation.opens) || str(a.activation.requiresSourceState)) return false;
  // The explicit six-zone variant encodes the same played-source guard as the native reader below.
  if(a.conditions.length===1&&a.targets.length===6&&!a.cost.length&&!a.creates.length&&!Object.keys(a.lifecycle).length&&
    !str(a.responseWindow.opens)&&a.limit.type==='per_round'&&a.limit.uses===1&&a.limit.scope==='this_card'&&Object.keys(a.limit).length===3){
    const zones=['skill','attack_area','hand','discard','deck','removed_from_game'];
    const predicates=nodes(a.conditions[0]!.conditions),refs=new Set(predicates.map(c=>str(c.targetRef)));
    const effect=a.effects[0]!,modifier=a.ruleModifiers[0];
    const guarded=a.conditions[0]!.type==='or'&&predicates.length===6&&predicates.every(c=>c.type==='exists_target'&&Object.keys(c).length===2)&&refs.size===6&&
      a.targets.every(t=>refs.has(str(t.id))&&t.type==='card_instance'&&node(t.count).min===0&&node(t.count).max===1&&
        node(t.scope).owner==='any'&&node(t.scope).controller==='any'&&zones.includes(str(node(t.scope).zone))&&
        nodes(t.constraints).length===2&&nodes(t.constraints).some(c=>c.type==='played_this_round'&&Object.keys(c).length===1)&&
        nodes(t.constraints).some(c=>c.type==='not'&&node(c.condition).type==='not_source_card'&&Object.keys(c).length===2&&Object.keys(node(c.condition)).length===1))&&
      new Set(a.targets.map(t=>str(node(t.scope).zone))).size===6;
    if(guarded&&effect.amount===-5&&(effect.player===undefined||effect.player==='controller')&&Object.keys(effect).every(k=>['type','amount','player'].includes(k))&&
      a.ruleModifiers.length===1&&modifier?.operation==='ignore'&&modifier.rule==='effect_prevention'&&modifier.scope===undefined&&
      node(modifier.priority).tier==='explicit_exception'&&Object.keys(node(modifier.priority)).length===1&&
      Object.keys(modifier).every(k=>['id','operation','rule','priority'].includes(k)))return true;
  }
  if (a.conditions.length !== 0 || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || str(a.responseWindow.opens) || Object.keys(a.limit).length !== 0) return false;

  const effect = a.effects[0]!;
  const effectKeys = Object.keys(effect);
  if (effect.type !== 'adjust_victory_points' || effect.player !== 'controller' || effect.amount !== -5 ||
    effectKeys.some((key) => !['type', 'player', 'amount'].includes(key))) return false;

  if (a.ruleModifiers.length !== 1) return false;
  const modifier = a.ruleModifiers[0]!;
  const scope = node(modifier.scope); const priority = node(modifier.priority);
  if (modifier.operation !== 'ignore' || modifier.rule !== 'effect_prevention' ||
    scope.object !== 'this_effect' || Object.keys(scope).length !== 1 ||
    priority.tier !== 'explicit_exception' || Object.keys(priority).length !== 1) return false;
  return Object.keys(modifier).every((key) => ['id', 'printedClause', 'operation', 'rule', 'scope', 'priority'].includes(key));
}

function isBattleLossServantRevealCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'after_controller_loses_battle' &&
    a.effects.length === 1 &&
    str(a.effects[0]?.type) === 'reveal_information';
}

export function isBattleLossServantRevealSemantic(a: AuthoringAbility): boolean {
  if (!isBattleLossServantRevealCandidate(a)) return false;
  if (str(a.activation.phase) || str(a.activation.opens) || str(a.activation.requiresSourceState)) return false;
  if (a.conditions.length !== 0 || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || str(a.responseWindow.opens) || Object.keys(a.limit).length !== 0) return false;
  const effect = a.effects[0]!;
  return str(effect.scope) === 'servant_package' && str(effect.subject) === 'controller.servant';
}

function isSharedVictoryVpTriggerCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'after_battle_result_determined' &&
    a.effects.length === 1 &&
    str(a.effects[0]?.type) === 'adjust_victory_points';
}

function hasSharedVictoryConditions(a: AuthoringAbility): boolean {
  if (a.conditions.length !== 2) return false;
  const hasWon = a.conditions.some((condition) => str(condition.type) === 'controller_won_battle');
  const hasNotSole = a.conditions.some((condition) =>
    str(condition.type) === 'not' && str(node(condition.condition).type) === 'controller_sole_winner');
  return hasWon && hasNotSole;
}

export function isSharedVictoryVpTriggerSemantic(a: AuthoringAbility): boolean {
  if (!isSharedVictoryVpTriggerCandidate(a)) return false;
  if (str(a.activation.phase) !== 'combat' || str(a.activation.opens) !== 'immediate' || str(a.activation.requiresSourceState) !== 'active') return false;
  if (!hasSharedVictoryConditions(a) || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || str(a.responseWindow.opens) || Object.keys(a.limit).length !== 0) return false;
  const effect = a.effects[0]!;
  return effect.type === 'adjust_victory_points' &&
    (effect.player === undefined || effect.player === 'controller') &&
    effect.amount === 2 && Number.isSafeInteger(effect.amount);
}

const ALTER_EGO_MUTABLE_ATTRIBUTES = ['力量', '迅捷', '魔术'] as const;
export type AlterEgoTransformVariant = 'regular' | 'ex';

function isExactAlterEgoTransformEffect(effect: RuleNode | undefined): boolean {
  return !!effect && str(effect.type) === 'transform_event_source_card' && Object.keys(effect).every((key) => key === 'type');
}
function isExactCloseSourceEffect(effect: RuleNode | undefined): boolean {
  return !!effect && str(effect.type) === 'close_source_card' && Object.keys(effect).every((key) => key === 'type');
}
function isAlterEgoTransformCandidate(a: AuthoringAbility): boolean {
  return a.effects.some((effect) => str(effect.type) === 'transform_event_source_card');
}
export function classifyAlterEgoTransformVariant(a: AuthoringAbility): AlterEgoTransformVariant | undefined {
  if (!isAlterEgoTransformCandidate(a)) return undefined;
  const activationKeys = Object.keys(a.activation);
  const responseKeys = Object.keys(a.responseWindow);
  if (a.kind !== 'optional_trigger' || str(a.activation.phase) !== 'action' ||
    str(a.activation.trigger) !== 'on_card_played' || str(a.activation.requiresSourceState) !== 'active' ||
    activationKeys.some((key) => !['phase', 'trigger', 'requiresSourceState'].includes(key)) ||
    a.conditions.length !== 0 || a.targets.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0 ||
    Object.keys(a.lifecycle).length !== 0 || Object.keys(a.visibility).length !== 0 ||
    str(a.responseWindow.opens) !== 'on_card_played' || str(a.responseWindow.order) !== 'turn_order' ||
    str(a.responseWindow.passBehavior) !== 'decline_this_window' ||
    responseKeys.some((key) => !['opens', 'order', 'passBehavior'].includes(key)) ||
    !isExactAlterEgoTransformEffect(a.effects[0])) return undefined;

  if (a.effects.length === 2 && isExactCloseSourceEffect(a.effects[1]) && a.cost.length === 0 && Object.keys(a.limit).length === 0) return 'regular';
  const limitKeys = Object.keys(a.limit);
  if (a.effects.length === 1 && isFixedControllerManaCostComponent(a) && Number(a.cost[0]?.amount) === 3 &&
    str(a.limit.type) === 'per_round' && Number(a.limit.uses) === 1 && str(a.limit.scope) === 'this_card' &&
    limitKeys.every((key) => ['type', 'uses', 'scope'].includes(key))) return 'ex';
  return undefined;
}
export function isAlterEgoTransformSemantic(a: AuthoringAbility): boolean {
  return classifyAlterEgoTransformVariant(a) !== undefined;
}

function alterEgoTriggerTarget(s: GameState, sourceCardId: string, event: AbilityEvent | undefined): CardInstance | undefined {
  const source = s.cards.find((candidate) => candidate.instanceId === sourceCardId);
  if (!source || !event || event.type !== 'on_card_played' || event.playerId !== source.controllerPlayerId ||
    !event.sourceCardId || event.sourceCardId === sourceCardId ||
    event.playedCards?.some((candidate) => candidate.instanceId === sourceCardId)) return undefined;
  const played = event.playedCards?.find((candidate) =>
    candidate.instanceId === event.sourceCardId && candidate.controllerId === source.controllerPlayerId && !candidate.faceDown);
  if (!played) return undefined;
  const target = s.cards.find((candidate) => candidate.instanceId === event.sourceCardId);
  const targetState = target ? runtime(s).cardState[target.instanceId] : undefined;
  if (!target || target.controllerPlayerId !== source.controllerPlayerId || target.zone !== 'attack_area' ||
    !targetState?.active || targetState.faceDown || targetState.playedRound !== s.round.roundNumber ||
    !runtime(s).pack.cards[target.definitionId]) return undefined;
  return target;
}

function alterEgoSourceSettlementError(s: GameState, ctx: EffectContext, a: AuthoringAbility): string | undefined {
  const variant = classifyAlterEgoTransformVariant(a);
  if (!variant) return 'Unsupported Alter Ego transform semantic shape.';
  if (!active(s, ctx.sourceCardId)) return 'Alter Ego source must remain active and face up.';
  if (!alterEgoTriggerTarget(s, ctx.sourceCardId, ctx.event)) return 'Trusted just-played Alter Ego target is no longer valid.';
  if (variant === 'ex') {
    if (abilityLimitReached(s, ctx.sourceCardId, a)) return 'Alter Ego EX was already used this round.';
    if (!hasAvailableManaForFixedCosts(s, ctx, a)) return 'Insufficient mana for Alter Ego EX.';
  } else {
    const closeError = closeSourceStateError(s, ctx.sourceCardId, ctx.controllerId);
    if (closeError) return closeError;
  }
  return undefined;
}

function applyAlterEgoTransform(s: GameState, ctx: EffectContext, a: AuthoringAbility, attributes?: string[]): void {
  const variant = classifyAlterEgoTransformVariant(a);
  const settlementError = alterEgoSourceSettlementError(s, ctx, a);
  if (!variant || settlementError) reject('resolution_failed', settlementError ?? 'Unsupported Alter Ego transform semantic shape.');
  let target = alterEgoTriggerTarget(s, ctx.sourceCardId, ctx.event)!;
  let targetDefinition = runtime(s).pack.cards[target.definitionId]!;
  const hasReversalEffect = targetDefinition.cardFace.hasReversalEffect === true;
  if (hasReversalEffect) {
    if (attributes !== undefined && attributes.length !== 0) reject('illegal_target', 'Reversal targets do not accept attribute selections.');
  } else if (!Array.isArray(attributes) || attributes.length > 3 || new Set(attributes).size !== attributes.length ||
    attributes.some((attribute) => !(ALTER_EGO_MUTABLE_ATTRIBUTES as readonly string[]).includes(attribute))) {
    reject('illegal_target', 'Alter Ego attributes must be a distinct subset of the mutable attribute domain.');
  }

  if (variant === 'ex') {
    executeFixedControllerManaCost(s, ctx, a);
    const usageKey = `${ctx.sourceCardId}:${a.id}:round:${s.round.roundNumber}`;
    runtime(s).abilityUsage[usageKey] = (runtime(s).abilityUsage[usageKey] ?? 0) + 1;
    // Resolution data-flow replaces the working state atomically; reacquire the authoritative physical target after payment.
    target = alterEgoTriggerTarget(s, ctx.sourceCardId, ctx.event)!;
    targetDefinition = runtime(s).pack.cards[target.definitionId]!;
  }
  const targetState = runtime(s).cardState[target.instanceId]!;
  if (hasReversalEffect) {
    targetState.reversed = true;
    delete targetState.attributeOverrides;
    if (targetDefinition.cardFace.revealsTrueNameOnReverse === true) reveal(s, ctx.controllerId);
  } else {
    targetState.attributeOverrides = [...attributes!];
    delete targetState.reversed;
  }
  runtime(s).events.push({
    type: hasReversalEffect ? 'card_reversed' : 'card_attributes_overridden',
    playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, cardInstanceId: target.instanceId,
  });
  if (variant === 'regular') executeResolutionEffects(s, ctx, [a.effects[1]!]);
}

function stageAlterEgoAttributeChoice(s: GameState, ctx: EffectContext, a: AuthoringAbility, target: CardInstance): void {
  const variant = classifyAlterEgoTransformVariant(a);
  if (!variant) reject('resolution_failed', 'Unsupported Alter Ego transform semantic shape.');
  const id = nextId(s, 'interaction');
  const targetNode: RuleNode = {
    id: 'alter_ego_attributes', type: 'choice',
    options: ALTER_EGO_MUTABLE_ATTRIBUTES.map((attribute) => ({ id: attribute })), count: { min: 0, max: 3 },
  };
  runtime(s).pendingDecision = {
    id, controllerId: ctx.controllerId, target: targetNode, candidates: [...ALTER_EGO_MUTABLE_ATTRIBUTES], min: 0, max: 3,
    context: structuredClone(ctx), remainingEffects: [],
    interaction: {
      kind: 'alter_ego_attribute_choice_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
      sourceCardInstanceId: ctx.sourceCardId, abilityId: ctx.abilityId, createdRevision: runtime(s).revision + 1,
      continuationRef: `${id}:continuation`, triggerEventId: ctx.event!.id, targetCardInstanceId: target.instanceId, variant,
      constraints: { kind: 'target', targetKind: 'attribute', min: 0, max: 3, distinct: true },
    },
  };
}

function resolveAlterEgoTransformResponse(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  const settlementError = alterEgoSourceSettlementError(s, ctx, a);
  if (settlementError) reject('resolution_failed', settlementError);
  const target = alterEgoTriggerTarget(s, ctx.sourceCardId, ctx.event)!;
  const targetDefinition = runtime(s).pack.cards[target.definitionId]!;
  if (targetDefinition.cardFace.hasReversalEffect === true) applyAlterEgoTransform(s, ctx, a);
  else stageAlterEgoAttributeChoice(s, ctx, a, target);
}

function isPresenceConcealmentAssassinationCandidate(a: AuthoringAbility): boolean {
  return (a.kind === 'optional_trigger' && str(a.activation.trigger) === 'after_battle_power_calculated') ||
    a.effects.some((effect) => str(effect.type) === 'defeat_highest_power_opponents');
}

export function isPresenceConcealmentAssassinationSemantic(a: AuthoringAbility): boolean {
  if (!isPresenceConcealmentAssassinationCandidate(a)) return false;
  const activationKeys = Object.keys(a.activation);
  const responseKeys = Object.keys(a.responseWindow);
  const limitKeys = Object.keys(a.limit);
  return a.kind === 'optional_trigger' &&
    str(a.activation.phase) === 'combat' &&
    str(a.activation.trigger) === 'after_battle_power_calculated' &&
    str(a.activation.requiresSourceState) === 'active' &&
    activationKeys.every((key) => ['phase', 'trigger', 'requiresSourceState'].includes(key)) &&
    a.conditions.length === 1 && str(a.conditions[0]!.type) === 'controller_strict_second_battle_power' &&
    Object.keys(a.conditions[0]!).every((key) => key === 'type') &&
    a.targets.length === 0 && a.cost.length === 0 && a.creates.length === 0 && a.ruleModifiers.length === 0 &&
    Object.keys(a.lifecycle).length === 0 && Object.keys(a.visibility).length === 0 &&
    a.effects.length === 1 && str(a.effects[0]!.type) === 'defeat_highest_power_opponents' &&
    Object.keys(a.effects[0]!).every((key) => key === 'type') &&
    str(a.responseWindow.opens) === 'post_power_response' &&
    str(a.responseWindow.order) === 'turn_order' &&
    str(a.responseWindow.passBehavior) === 'decline_this_window' &&
    responseKeys.every((key) => ['opens', 'order', 'passBehavior'].includes(key)) &&
    str(a.limit.type) === 'per_round' && Number(a.limit.uses) === 1 && str(a.limit.scope) === 'this_card' &&
    limitKeys.every((key) => ['type', 'uses', 'scope'].includes(key));
}

function isOptionalBattleResultVpTriggerCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'optional_trigger' &&
    str(a.activation.phase) === 'combat' &&
    str(a.activation.trigger) === 'after_battle_result_determined' &&
    a.conditions.some((condition) => str(condition.type) === 'controller_played_highest_cost_noble_phantasm_in_battle_this_round') &&
    a.effects.some((effect) => str(effect.type) === 'adjust_victory_points');
}

function hasExactOptionalBattleResultVpActivation(a: AuthoringAbility): boolean {
  const responseKeys = Object.keys(a.responseWindow);
  return !str(a.activation.opens) &&
    !str(a.activation.requiresSourceState) &&
    str(a.responseWindow.opens) === 'after_battle_result_determined' &&
    (!str(a.responseWindow.order) || str(a.responseWindow.order) === 'turn_order') &&
    (!str(a.responseWindow.passBehavior) || str(a.responseWindow.passBehavior) === 'decline_this_window') &&
    responseKeys.every((key) => ['opens', 'order', 'passBehavior'].includes(key));
}

export function isOptionalBattleResultExtraVpTriggerSemantic(a: AuthoringAbility): boolean {
  if (!isOptionalBattleResultVpTriggerCandidate(a) || !hasExactOptionalBattleResultVpActivation(a)) return false;
  if (a.conditions.length !== 2 || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || Object.keys(a.limit).length !== 0 || a.effects.length !== 1) return false;
  const hasHighest = a.conditions.some((condition) => str(condition.type) === 'controller_played_highest_cost_noble_phantasm_in_battle_this_round');
  const hasThreshold = a.conditions.some((condition) =>
    str(condition.type) === 'highest_cost_noble_phantasm_cost_at_least' && Number(condition.value) === 4);
  const effect = a.effects[0]!;
  return hasHighest && hasThreshold &&
    effect.type === 'adjust_victory_points' &&
    (effect.player === undefined || effect.player === 'controller') &&
    effect.amount === 1 && Number.isSafeInteger(effect.amount);
}

export function isOptionalBattleResultVpTriggerSemantic(a: AuthoringAbility): boolean {
  if (!isOptionalBattleResultVpTriggerCandidate(a) || !hasExactOptionalBattleResultVpActivation(a)) return false;
  if (a.conditions.length !== 1 || str(a.conditions[0]?.type) !== 'controller_played_highest_cost_noble_phantasm_in_battle_this_round') return false;
  if (a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || Object.keys(a.limit).length !== 0 || a.effects.length !== 1) return false;
  const effect = a.effects[0]!;
  return effect.type === 'adjust_victory_points' &&
    (effect.player === undefined || effect.player === 'controller') &&
    effect.amount === 1 && Number.isSafeInteger(effect.amount);
}

function isUniqueWinCreateCardTriggerCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'optional_trigger' &&
    a.activation.trigger === 'after_controller_wins_battle' &&
    a.conditions.some((condition) => str(condition.type) === 'source_card_in_zone') &&
    a.cost.some((cost) => str(cost.type) === 'move_source_card') &&
    a.creates.some((create) => str(create.type) === 'create_card');
}

export function isUniqueWinCreateCardTriggerSemantic(a: AuthoringAbility): boolean {
  if (!isUniqueWinCreateCardTriggerCandidate(a)) return false;
  if (str(a.activation.opens) !== 'post_battle_optional_trigger_window') return false;
  const response = node(a.responseWindow);
  const eligible = Array.isArray(response.eligiblePlayers) ? response.eligiblePlayers : [];
  if (str(response.opens) !== 'post_battle_optional_trigger_window' ||
    eligible.length !== 1 || eligible[0] !== 'controller' ||
    (response.order !== undefined && response.order !== 'turn_order') ||
    (response.passBehavior !== undefined && response.passBehavior !== 'decline_this_window') ||
    (response.passDefault !== undefined && response.passDefault !== 'decline_this_window')) return false;

  const limit = node(a.limit);
  if (limit.type !== 'unique' || limit.scope !== 'unique_keyword_group' ||
    !str(limit.groupId) || limit.window !== 'trigger_window' ||
    limit.conflictPolicy !== 'only_one_effect_may_activate_per_window') return false;

  if (nodes(a.conditions).length !== 1 || nodes(a.targets).length !== 0 || nodes(a.effects).length !== 0 ||
    nodes(a.cost).length !== 1 || nodes(a.creates).length !== 1 || nodes(a.ruleModifiers).length !== 0 || Object.keys(node(a.lifecycle)).length !== 0) return false;
  const conditionNode = a.conditions[0]!;
  if (conditionNode.type !== 'source_card_in_zone' || conditionNode.zone !== 'hand' || conditionNode.owner !== 'controller') return false;

  const cost = a.cost[0]!;
  const from = node(cost.from); const to = node(cost.to);
  if (cost.type !== 'move_source_card' || from.zone !== 'hand' || from.owner !== 'controller' ||
    to.zone !== 'removed_from_game' || to.owner !== 'controller') return false;

  const create = a.creates[0]!;
  const destination = node(create.to); const then = nodes(create.then);
  return create.type === 'create_card' && !!str(create.cardId) &&
    destination.zone === 'deck' && destination.owner === 'controller' &&
    then.length === 1 && then[0]?.type === 'shuffle_deck' && then[0]?.owner === 'controller';
}

/** Backward-compatible B20 test/export alias; routing is the generic structural family above. */
export const isUniqueLuckOnBattleWinSemantic = isUniqueWinCreateCardTriggerSemantic;

function isBattleEndMobilePlayersRewardCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'after_battle_ended' &&
    a.effects.length === 1 &&
    ['record_master_directive', 'branch'].includes(str(a.effects[0]?.type));
}

export function isBattleEndMobilePlayersRewardSemantic(a: AuthoringAbility): boolean {
  if (!isBattleEndMobilePlayersRewardCandidate(a)) return false;
  if (str(a.activation.phase) || str(a.activation.opens) || str(a.activation.requiresSourceState)) return false;
  if (a.conditions.length || a.targets.length || a.cost.length || a.creates.length || a.ruleModifiers.length) return false;
  if (Object.keys(a.lifecycle).length || str(a.responseWindow.opens) || Object.keys(a.limit).length) return false;
  const effect = a.effects[0]!;
  if (effect.type === 'branch') {
    const expected = { type: 'branch', branches: [
      { if: { type: 'controller_won_battle' }, then: [{ type: 'adjust_victory_points', amount: { op: 'var', var: 'controller.players_moved_in_this_round' } }] },
      { else: [{ type: 'adjust_mana', amount: { op: 'var', var: 'controller.players_moved_in_this_round' } }] },
    ] };
    return JSON.stringify(effect) === JSON.stringify(expected);
  }
  if (effect.type !== 'record_master_directive' || str(effect.directive) !== 'gatou_battle_end_mobile_players_reward') return false;
  return Object.keys(effect).every((key) => ['type', 'directive', 'id', 'printedClause'].includes(key));
}

function currentRoundMovementLogs(s: GameState): Array<{ playerId: string; to: string }> {
  let boundary = 0;
  for (let index = s.log.length - 1; index >= 0; index -= 1) {
    const entry = s.log[index]!;
    if (entry.type === 'phase_transition' && entry.message.endsWith('-> round_start')) {
      boundary = index + 1;
      break;
    }
  }
  const results: Array<{ playerId: string; to: string }> = [];
  for (const entry of s.log.slice(boundary)) {
    if (entry.type !== 'movement') continue;
    const payload = entry.payload ?? {};
    const payloadRound = typeof payload.roundNumber === 'number' ? payload.roundNumber : undefined;
    if (payloadRound !== undefined && payloadRound !== s.round.roundNumber) continue;
    const playerId = typeof payload.playerId === 'string' ? payload.playerId : '';
    const to = typeof payload.to === 'string' ? payload.to : '';
    if (playerId && to) results.push({ playerId, to });
  }
  return results;
}

function settleBattleEndMobilePlayersReward(s: GameState, ctx: EffectContext): void {
  const event = ctx.event;
  if (!event || event.type !== 'after_battle_ended' || !event.battlePhaseResolutionId || !Array.isArray(event.battleOutcomes)) {
    reject('resolution_failed', 'Battle-end mobile-player reward requires frozen terminal battle provenance');
  }
  if (!event.battleParticipantIds?.includes(ctx.controllerId)) {
    reject('resolution_failed', 'Battle-end mobile-player reward controller must be a frozen battle participant');
  }
  const controller = player(s, ctx.controllerId);
  const locationId = controller.locationId;
  if (!locationId) reject('resolution_failed', 'Battle-end mobile-player reward controller has no current location');

  const movedIntoLocation = new Set(currentRoundMovementLogs(s)
    .filter((movement) => movement.playerId !== ctx.controllerId && movement.to === locationId)
    .map((movement) => movement.playerId));
  const qualifyingPlayerIds = s.players
    .filter((candidate) => candidate.id !== ctx.controllerId && candidate.locationId === locationId && movedIntoLocation.has(candidate.id))
    .map((candidate) => candidate.id);
  const outcome = event.battleOutcomes.find((candidate) => candidate.battlefieldId === locationId);
  const won = outcome?.winnerPlayerIds.includes(ctx.controllerId) === true;
  const rewardBranch = won ? 'victory_points' as const : 'mana' as const;
  const requestedDelta = qualifyingPlayerIds.length;
  const before = won ? controller.vp : controller.mana;

  if (requestedDelta > 0) {
    const synthetic: RuleNode = won
      ? { id: 'battle-end-mobile-player-vp', type: 'adjust_victory_points', player: 'controller', amount: requestedDelta }
      : { id: 'battle-end-mobile-player-mana', type: 'adjust_mana', player: 'controller', amount: requestedDelta };
    const normalized = normalizeResolutionDataFlowNodes([synthetic], `cards.${ctx.sourceCardId}.abilities.${ctx.abilityId}.terminalReward`);
    const result = executeResolution({
      state: s,
      controllerId: ctx.controllerId,
      sourceCardId: ctx.sourceCardId,
      abilityId: ctx.abilityId,
      effects: normalized,
      selections: {},
      resolutionId: `${event.id}:${ctx.sourceCardId}:${ctx.abilityId}`,
      causationId: event.id,
    });
    Object.assign(s, result.nextState);
    runtime(s).events.push(...result.emittedEvents);
  }

  const afterController = player(s, ctx.controllerId);
  const after = won ? afterController.vp : afterController.mana;
  runtime(s).events.push({
    type: 'battle_end_mobile_players_reward_settled',
    playerId: ctx.controllerId,
    sourceCardId: ctx.sourceCardId,
    abilityId: ctx.abilityId,
    resource: rewardBranch,
    requestedDelta,
    delta: after - before,
    before,
    after,
    qualifyingPlayerIds,
    battlePhaseResolutionId: event.battlePhaseResolutionId,
    battlefieldId: locationId,
    rewardBranch,
  });
}

function isBattleLossStateTransformCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'after_controller_loses_battle' &&
    a.effects.length === 1 &&
    str(a.effects[0]?.type) === 'transform_to_return_silence_on_loss';
}

export function isBattleLossStateTransformSemantic(a: AuthoringAbility): boolean {
  if (!isBattleLossStateTransformCandidate(a)) return false;
  if (Object.keys(a.activation).some((key) => key !== 'trigger')) return false;
  if (a.conditions.length || a.targets.length || a.cost.length || a.creates.length || a.ruleModifiers.length) return false;
  if (Object.keys(a.lifecycle).length || str(a.responseWindow.opens) || Object.keys(a.limit).length) return false;
  const responseKeys = Object.keys(a.responseWindow);
  if (responseKeys.some((key) => !['order', 'passBehavior'].includes(key)) ||
    (a.responseWindow.order !== undefined && a.responseWindow.order !== 'turn_order') ||
    (a.responseWindow.passBehavior !== undefined && a.responseWindow.passBehavior !== 'decline_this_window')) return false;
  const effect = a.effects[0]!;
  return effect.type === 'transform_to_return_silence_on_loss' &&
    Object.keys(effect).every((key) => ['type', 'id', 'printedClause'].includes(key));
}

function transformedReturnSilenceSourceIds(s: GameState): string[] {
  const r = runtime(s);
  r.transformedReturnSilenceSourceCardIds ??= [];
  return r.transformedReturnSilenceSourceCardIds;
}

function battleLossStateTransformTriggerEligible(s: GameState, sourceId: string): boolean {
  return active(s, sourceId) && !(runtime(s).transformedReturnSilenceSourceCardIds ?? []).includes(sourceId);
}

function clearReturnSilenceTransformForSource(s: GameState, sourceId: string): void {
  const r = runtime(s);
  if (!r.transformedReturnSilenceSourceCardIds?.includes(sourceId)) return;
  const source = card(s, sourceId);
  r.transformedReturnSilenceSourceCardIds = r.transformedReturnSilenceSourceCardIds.filter((id) => id !== sourceId);
  const controllerId = source.controllerPlayerId;
  const hasOtherLiveSource = r.transformedReturnSilenceSourceCardIds.some((id) => {
    const candidate = s.cards.find((entry) => entry.instanceId === id);
    const state = r.cardState[id];
    return candidate?.controllerPlayerId === controllerId &&
      ['field', 'attack_area'].includes(candidate.zone) && state?.active === true && state.faceDown !== true;
  });
  if (!hasOtherLiveSource && s.ruleOverrides?.mustDeployToBattlefieldPlayerIds) {
    s.ruleOverrides.mustDeployToBattlefieldPlayerIds = s.ruleOverrides.mustDeployToBattlefieldPlayerIds.filter((id) => id !== controllerId);
  }
}

function settleBattleLossStateTransform(s: GameState, ctx: EffectContext): void {
  const event = ctx.event;
  if (!event || event.type !== 'after_controller_loses_battle' || event.playerId !== ctx.controllerId ||
    !event.battlePhaseResolutionId || !event.battleId || !event.resultId || !event.battlefieldId ||
    !event.battleParticipantIds?.includes(ctx.controllerId) || !event.battleResult?.loserIds.includes(ctx.controllerId)) {
    reject('resolution_failed', 'Battle-loss state transform requires authoritative losing-participant provenance');
  }
  if (!active(s, ctx.sourceCardId)) {
    reject('resolution_failed', 'Battle-loss state transform source must be face-up and active');
  }
  const transformed = transformedReturnSilenceSourceIds(s);
  if (transformed.includes(ctx.sourceCardId)) return;

  const r = runtime(s);
  r.ongoingEffects = r.ongoingEffects.filter((ongoing) => !(
    ongoing.sourceCardId === ctx.sourceCardId &&
    ongoing.controllerId === ctx.controllerId &&
    ongoing.ruleModifiers.some((modifier) => str(modifier.definition.id) === 'soul_drag_power_bonus')
  ));
  transformed.push(ctx.sourceCardId);
  s.ruleOverrides ??= {};
  s.ruleOverrides.mustDeployToBattlefieldPlayerIds = [...new Set([
    ...(s.ruleOverrides.mustDeployToBattlefieldPlayerIds ?? []),
    ctx.controllerId,
  ])];
  r.events.push({
    type: 'battle_loss_state_transformed',
    playerId: ctx.controllerId,
    sourceCardId: ctx.sourceCardId,
    abilityId: ctx.abilityId,
    triggerEventId: event.id,
    battlePhaseResolutionId: event.battlePhaseResolutionId,
    battleId: event.battleId,
    resultId: event.resultId,
    battlefieldId: event.battlefieldId,
    fromState: 'soul_drag',
    toState: 'return_silence',
  });
}

function isBattleEndSourceReturnCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' &&
    str(a.activation.trigger) === 'after_battle_ended' &&
    a.effects.length === 1 &&
    str(a.effects[0]?.type) === 'move_card' &&
    !a.targets.some(t => t.id === str(a.effects[0]?.target) && t.type === 'card_instance');
}

function battleEndSourceReturnTriggerEligible(s: GameState, sourceId: string): boolean {
  const source = card(s, sourceId);
  const sourceState = runtime(s).cardState[sourceId];
  return ['field', 'attack_area'].includes(source.zone) && !!sourceState?.active && !sourceState.faceDown;
}

export function isBattleEndSourceReturnSemantic(a: AuthoringAbility): boolean {
  if (!isBattleEndSourceReturnCandidate(a)) return false;
  if (str(a.activation.phase) !== 'combat' || str(a.activation.opens) || str(a.activation.requiresSourceState)) return false;
  if (a.conditions.length !== 0 || a.targets.length !== 0 || a.cost.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || str(a.responseWindow.opens) || Object.keys(a.limit).length !== 0) return false;
  const effect = a.effects[0]!;
  const destination = node(effect.to);
  return effect.type === 'move_card' &&
    str(effect.target) === 'this_card' &&
    str(destination.zone) === 'skill' &&
    (destination.owner === undefined || destination.owner === 'controller');
}

export function isAnyLocationExceptWorkshopMovementCandidate(a: AuthoringAbility): boolean {
  if (a.kind !== 'phase_action' || str(a.activation.phase) !== 'action' ||
    str(a.activation.opens) !== 'controller_action_window' || a.targets.length !== 1) return false;
  const target = a.targets[0]!;
  const constraints = nodes(target.constraints);
  // Origin-restricted movement is a separate contract (e.g. command spells).
  return target.type === 'location' && !constraints.some((constraint) => constraint.type === 'from_location_in') &&
    a.effects.some((effect) => effect.type === 'move_player') &&
    (constraints.some((constraint) => constraint.type === 'not_location_kind' && constraint.locationKind === 'workshop') ||
      (a.activation.requiresSourceState === 'active' && constraints.some(constraint => constraint.type === 'any_enabled_location')));
}

export function isAnyLocationExceptWorkshopMovementSemantic(a: AuthoringAbility): boolean {
  if (!isAnyLocationExceptWorkshopMovementCandidate(a)) return false;
  if (a.activation.requiresSourceState !== 'active' || a.cost.length !== 0 ||
    a.creates.length !== 0 || a.ruleModifiers.length !== 0 || Object.keys(a.lifecycle).length !== 0 ||
    str(a.responseWindow.opens) || Object.keys(a.visibility).length !== 0 ||
    a.effects.length !== 1) return false;
  const target = a.targets[0]!;
  const count = node(target.count);
  const constraints = nodes(target.constraints);
  const effect = a.effects[0]!;
  const anyEnabled = constraints.filter((constraint) => constraint.type === 'any_enabled_location');
  const notWorkshop = constraints.filter((constraint) => constraint.type === 'not_location_kind' && constraint.locationKind === 'workshop');
  const notRecon = constraints.filter((constraint) => constraint.type === 'not_location_kind' && constraint.locationKind === 'recon');
  const battlefieldOnly = constraints.filter((constraint) => constraint.type === 'location_kind' && constraint.locationKind === 'battlefield');
  const isWorkshopExcludedShape =
    constraints.length === 2 && anyEnabled.length === 1 && notWorkshop.length === 1 &&
    a.conditions.length === 0 && Object.keys(a.limit).length === 0;
  const hasBattlefieldCondition = a.conditions.length === 0 || (
    a.conditions.length === 1 && (
      a.conditions[0]?.type === 'controller_at_battlefield' ||
      (a.conditions[0]?.type === 'controller_at_location_kind' && str(a.conditions[0]?.locationKind) === 'battlefield')
    )
  );
  const hasValidLimit = Object.keys(a.limit).length === 0 || (
    a.limit.type === 'per_round' && Number.isInteger(a.limit.uses) && Number(a.limit.uses) >= 1 && a.limit.scope === 'this_card'
  );
  const isAllLocationModeShape = constraints.length === 1 && anyEnabled.length === 1 &&
    isStoredModeGate(a.conditions) && hasValidLimit;
  const isBattlefieldOnlyShape =
    anyEnabled.length === 1 && hasBattlefieldCondition && hasValidLimit && (
      (constraints.length === 2 && battlefieldOnly.length === 1) ||
      (constraints.length === 3 && notWorkshop.length === 1 && notRecon.length === 1)
    );
  return Number(count.min) === 1 && Number(count.max) === 1 &&
    (isWorkshopExcludedShape || isBattlefieldOnlyShape || isAllLocationModeShape) &&
    nodes(target.conditions).length === 0 &&
    effect.type === 'move_player' && str(effect.to) === str(target.id) &&
    (effect.player === undefined || effect.player === 'controller');
}

export function isResourceNumericDirectActionSemantic(a: AuthoringAbility): boolean {
  return a.kind === 'phase_action' &&
    str(a.activation.phase) === 'action' &&
    str(a.activation.opens) === 'controller_action_window' &&
    a.targets.length === 0 &&
    a.cost.length === 0 &&
    a.creates.length === 0 &&
    a.effects.length > 0 &&
    a.effects.every((effect) =>
      directResourcePrimitiveTypes.has(str(effect.type)) ||
      isFixedControllerCommandSealAdjustmentComponent(effect));
}

export function isPlayActionDirectAction(a: AuthoringAbility): boolean {
  return isPlayActionRouteCandidate(a);
}

export function isPlaySourceCardWithCostResponse(a: AuthoringAbility): boolean {
  return isPlaySourceCardWithCostResponseRouteCandidate(a);
}

function isPlayActionRouteCandidate(a: AuthoringAbility): boolean {
  if (!isPlayActionStructuralCandidate(a)) return false;
  const [play, draw] = a.effects;
  return str(play?.face) === 'face_down' &&
    Number(draw?.count) === 1 &&
    hasSingleControllerHandAttackTarget(a.targets, str(play?.target));
}

function isPlayActionStructuralCandidate(a: AuthoringAbility): boolean {
  if (a.kind !== 'phase_action' || str(a.activation.phase) !== 'action' || str(a.activation.opens) !== 'controller_action_window') return false;
  if (a.targets.length !== 1 || a.cost.length || a.creates.length || a.effects.length !== 2) return false;
  const [play, draw] = a.effects;
  return str(play?.type) === 'play_selected_cards' &&
    typeof play?.target === 'string' &&
    str(draw?.type) === 'draw_cards';
}

function isPlaySourceCardWithCostResponseRouteCandidate(a: AuthoringAbility): boolean {
  return isPlaySourceCardWithCostResponseStructuralCandidate(a) && str(a.effects[0]?.face) === 'face_up';
}

function isPlaySourceCardWithCostResponseStructuralCandidate(a: AuthoringAbility): boolean {
  if (a.kind !== 'response' || str(a.activation.trigger) !== 'controller_combat_action_window') return false;
  if (str(a.responseWindow.opens) !== 'controller_combat_action_window') return false;
  if (a.targets.length || a.creates.length || a.effects.length !== 1) return false;
  return hasFixedManaCost(a.cost, 2) && str(a.effects[0]?.type) === 'play_source_card';
}


function isFixedControllerAdvanceDrawActionCandidate(a: AuthoringAbility): boolean {
  return a.kind === 'phase_action' &&
    str(a.activation.phase) === 'advance' &&
    str(a.activation.opens) === 'controller_action_window' &&
    a.cost.length === 1 && str(a.cost[0]?.type) === 'pay_mana' &&
    a.effects.length === 1 && str(a.effects[0]?.type) === 'draw_cards';
}

export function isFixedControllerAdvanceDrawActionSemantic(a: AuthoringAbility): boolean {
  if (!isFixedControllerAdvanceDrawActionCandidate(a)) return false;
  if (str(a.activation.requiresSourceState) || str(a.activation.trigger)) return false;
  if (a.conditions.length !== 0 || a.targets.length !== 0 || a.creates.length !== 0 || a.ruleModifiers.length !== 0) return false;
  if (Object.keys(a.lifecycle).length !== 0 || str(a.responseWindow.opens) || Object.keys(a.limit).length !== 0) return false;
  return isFixedControllerManaCostComponent(a) && Number(a.cost[0]?.amount) === 1 &&
    isFixedControllerDrawCardsComponent(a.effects[0]!) && Number(a.effects[0]?.count) === 2;
}

export function isActivateCardByIdTrigger(a: AuthoringAbility): boolean {
  if (a.kind !== 'forced_trigger' || str(a.activation.trigger) !== 'after_controller_first_loses_battle') return false;
  if (a.conditions.length || a.targets.length || a.cost.length || a.creates.length || a.effects.length !== 1) return false;
  const [effect] = a.effects;
  return str(effect?.type) === 'activate_card_by_id' && typeof effect?.definitionId === 'string' && effect.definitionId.length > 0;
}

export function isCloseSourceCardOnPlayedTrigger(a: AuthoringAbility): boolean {
  if (a.kind !== 'residual' || str(a.activation.trigger) !== 'on_card_played' || str(a.activation.opens) !== 'immediate') return false;
  if (a.conditions.length !== 2 || a.targets.length || a.cost.length || a.creates.length || a.effects.length !== 1) return false;
  if (str(a.effects[0]?.type) !== 'close_source_card') return false;
  const sourceZone = a.conditions.some((condition) => str(condition.type) === 'source_card_in_zone' && str(condition.zone) === 'field');
  const noblePlay = a.conditions.some((condition) => str(condition.type) === 'event_played_card_has_attribute' && str(condition.attribute) === '宝具');
  return sourceZone && noblePlay;
}

function closeSourceStateError(s: GameState, sourceCardId: string, controllerId: string): string | undefined {
  const source = s.cards.find((candidate) => candidate.instanceId === sourceCardId);
  if (!source) return 'Close source card is missing.';
  if (source.controllerPlayerId !== controllerId) return 'Close source card is not controlled by the ability controller.';
  if (!['field', 'attack_area'].includes(source.zone)) return 'Close source card must be active on the board.';
  if (!runtime(s).pack.cards[source.definitionId]) return 'Close source card has no compiled definition.';
  const state = runtime(s).cardState[source.instanceId];
  if (!state?.active) return 'Close source card is not active.';
  if (state.faceDown) return 'Close source card must be face up.';
  return undefined;
}

function assertCloseSourceState(s: GameState, sourceCardId: string, controllerId: string): void {
  const error = closeSourceStateError(s, sourceCardId, controllerId);
  if (error) reject('resolution_failed', error);
}

export function isAddToAttackDirectAction(a: AuthoringAbility): boolean {
  return isAddToAttackSemantic(a);
}

function isAddToAttackRouteCandidate(a: AuthoringAbility): boolean {
  return isAddToAttackStructuralCandidate(a) &&
    hasNotControllerAtBattlefieldCondition(a);
}

function isAddToAttackStructuralCandidate(a: AuthoringAbility): boolean {
  if (a.kind !== 'phase_action' || str(a.activation.phase) !== 'advance' || str(a.activation.opens) !== 'controller_action_window') return false;
  if (a.targets.length !== 1 || a.cost.length !== 1 || a.creates.length || a.effects.length !== 1) return false;
  const [effect] = a.effects;
  return str(effect?.type) === 'attach_card_to_player_attack' &&
    typeof effect?.cardId === 'string' &&
    typeof effect?.target === 'string' &&
    hasFixedManaCost(a.cost, 2) &&
    hasSingleNonControllerPlayerTarget(a.targets, str(effect.target));
}

function isAddToAttackSemantic(a: AuthoringAbility): boolean {
  if (!isAddToAttackRouteCandidate(a)) return false;
  const [effect] = a.effects;
  return effect?.returnAtRoundEnd === true &&
    str(effect?.controllerCannotWinStatus) === 'maiya_cannot_win_battle_this_round';
}

function hasSingleControllerHandAttackTarget(targets: RuleNode[], targetId: string): boolean {
  const target = targets.find((candidate) => str(candidate.id) === targetId);
  if (!target || str(target.type) !== 'card_instance') return false;
  const scope = node(target.scope);
  const count = node(target.count);
  return str(scope.zone) === 'hand' &&
    str(scope.owner) === 'controller' &&
    Number(count.min ?? 1) === 1 &&
    Number(count.max ?? 1) === 1 &&
    nodes(target.constraints).some((constraint) => str(constraint.type) === 'is_attack');
}

function hasPlayableSourceCardInHand(s: GameState, ctx: EffectContext): boolean {
  const source = s.cards.find((candidate) => candidate.instanceId === ctx.sourceCardId);
  return !!source && source.controllerPlayerId === ctx.controllerId && source.zone === 'hand';
}

function hasAvailableManaForFixedCosts(s: GameState, ctx: EffectContext, a: AuthoringAbility): boolean {
  const abilityCost = a.cost
    .filter((cost) => str(cost.type) === 'pay_mana')
    .reduce((sum, cost) => sum + Number(cost.amount ?? 0), 0);
  const sourcePlay = a.effects.find((effect) => str(effect.type) === 'play_source_card');
  let printedPlayCost = 0;
  if (sourcePlay && str(sourcePlay.face) !== 'face_down') {
    try { printedPlayCost = cardManaCost(s, ctx.sourceCardId); } catch { return false; }
  }
  const total = abilityCost + printedPlayCost;
  return Number.isSafeInteger(total) && player(s, ctx.controllerId).mana >= total;
}

function hasMandatoryTargetAvailability(s: GameState, ctx: EffectContext, a: AuthoringAbility): boolean {
  for (const target of a.targets) {
    const count = node(target.count);
    const min = Number(count.min ?? 1);
    const selections = {...ctx.selections}; delete selections[str(target.id)];
    if (min > 0 && candidates(s, {...ctx,selections}, target).length < min) return false;
  }
  return true;
}

function containsEffectLevelOptionalCost(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsEffectLevelOptionalCost);
  if (!value || typeof value !== 'object') return false;
  const current = value as Record<string, unknown>;
  if (Object.prototype.hasOwnProperty.call(current, 'optionalCost')) return true;
  return Object.values(current).some(containsEffectLevelOptionalCost);
}

export function isFixedControllerManaCostComponent(a: AuthoringAbility): boolean {
  if (a.cost.length !== 1 || str(a.cost[0]?.type) !== 'pay_mana') return false;
  const cost = a.cost[0]!;
  if (cost.player !== undefined && cost.player !== 'controller') return false;
  if (containsEffectLevelOptionalCost([...a.effects, ...a.creates])) return false;
  const amount = cost.amount;
  return typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0;
}

function usesAcceptedFixedControllerManaCostComponent(a: AuthoringAbility): boolean {
  if (!isFixedControllerManaCostComponent(a)) return false;
  return isPlaySourceCardWithCostResponseRouteCandidate(a) ||
    isAddToAttackRouteCandidate(a) ||
    isFixedControllerAdvanceDrawActionSemantic(a) ||
    classifyAlterEgoTransformVariant(a) === 'ex';
}

function hasFixedManaCost(costs: RuleNode[], amount: number): boolean {
  if (costs.length !== 1 || str(costs[0]?.type) !== 'pay_mana') return false;
  const amountNode = node(costs[0]?.amount);
  return Number(costs[0]?.amount) === amount ||
    ((str(amountNode.expr) === 'literal' || str(amountNode.op) === 'literal' || str(amountNode.op) === 'const') && Number(amountNode.value) === amount);
}

function hasSingleNonControllerPlayerTarget(targets: RuleNode[], targetId: string): boolean {
  const target = targets.find((candidate) => str(candidate.id) === targetId);
  if (!target || str(target.type) !== 'player') return false;
  const count = node(target.count);
  return Number(count.min ?? 1) === 1 &&
    Number(count.max ?? 1) === 1 &&
    nodes(target.constraints).some((constraint) => str(constraint.type) === 'not_controller');
}

function hasNotControllerAtBattlefieldCondition(a: AuthoringAbility): boolean {
  return a.conditions.some((condition) => str(condition.type) === 'not' && str(node(condition.condition).type) === 'controller_at_battlefield');
}

function assertAddToAttackSupportAvailable(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  const [effect] = a.effects;
  const support = s.cards.find((candidate) =>
    candidate.ownerPlayerId === ctx.controllerId &&
    candidate.definitionId === str(effect?.cardId) &&
    candidate.zone === 'skill');
  if (!support) reject('resolution_failed', `Missing skill-zone support card '${str(effect?.cardId)}'.`);
}

function pushResourceDirectives(s: GameState, ctx: EffectContext, results: KnownEffectResult[]): void {
  for (const result of results) {
    if (result.effectType !== 'adjust_command_seals') continue;
    const directive = result.payload.directive ?? 'adjust_command_seals';
    if (directive === 'spend_command_spell' && result.payload.after < result.payload.before &&
        isCommandSpellCard(s, ctx.sourceCardId)) notifyReactionCounterCommandSealUse(s, result.payload.playerId);
    pushModeDirective(s, {
      controllerId: result.payload.playerId,
      directive,
      sourceCardId: ctx.sourceCardId,
      abilityId: ctx.abilityId,
      amount: result.payload.actualAmount,
      commandSpells: result.payload.after,
      consumed: true,
    });
    if (result.payload.before > 0 && result.payload.after === 0) {
      processEvent(s, { id: nextId(s, 'empty-seals'), type: 'after_controller_loses_all_command_seals', playerId: result.payload.playerId });
    }
  }
}

function executeResolutionEffects(s: GameState, ctx: EffectContext, effects: RuleNode[]): void {
  const draw = effects[effects.length - 1];
  // The current typed draw routes end in a fixed, unbound draw. Run the
  // transactional prefix first, then suspend only that final draw if needed.
  if (draw?.type === 'draw_cards' && draw.bind === undefined && Number.isSafeInteger(draw.count) && Number(draw.count) > 0 &&
      acceptedRecycleProvider(s, ctx.controllerId) &&
      s.cards.filter(instance => instance.ownerPlayerId === ctx.controllerId && instance.zone === 'deck').length < Number(draw.count) &&
      s.cards.some(instance => instance.ownerPlayerId === ctx.controllerId && instance.zone === 'discard')) {
    if (effects.length > 1) executeResolutionEffects(s, ctx, effects.slice(0, -1));
    drawCardsWithAutomaticRecycle(s, ctx, Number(draw.count), []);
    return;
  }
  try {
    const ability = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
    const targetZones = resolutionTargetZones(ability.targets);
    const normalized = normalizeResolutionDataFlowNodes(effects, `cards.${ctx.sourceCardId}.abilities.${ctx.abilityId}.effects`, targetZones);
    const result = executeResolution({
      state: s,
      controllerId: ctx.controllerId,
      sourceCardId: ctx.sourceCardId,
      abilityId: ctx.abilityId,
      effects: normalized,
      selections: ctx.selections,
      hooks: {
        canAffectPlayer: (state,targetId,controllerId) => !isProtectedFromOpponentEffects(state,targetId,controllerId),
        movePlayer: ({ state, playerId, targetId, toLocationId }) => {
          const movementAbility = abilityDefinition(state, ctx.sourceCardId, ctx.abilityId);
          const movementTarget = movementAbility.targets.find((target) => str(target.id) === targetId);
          if (!movementTarget || movementTarget.type !== 'location') reject('resolution_failed', 'Movement target definition is missing.');
          const liveCandidates = candidates(state, { ...ctx, controllerId: playerId }, movementTarget);
          if (!liveCandidates.includes(toLocationId)) reject('resolution_failed', 'Movement destination is no longer legal.');
          const movingPlayer = player(state, playerId);
          const fromLocationId = movingPlayer.locationId;
          if (!fromLocationId || fromLocationId === toLocationId) reject('resolution_failed', 'Movement requires a different current location.');
          const preEntry = preEntryEngagedPlayerIds(state, fromLocationId, toLocationId);
          movingPlayer.locationId = toLocationId as LocationId;
          recordMovementForAbilityRuntime(state, playerId, fromLocationId, toLocationId);
          const enterEventId = nextId(state, 'enter-location');
          processEvent(state, { id: enterEventId, type: 'after_controller_enters_location', playerId, locationId: toLocationId, locationChanged: true, preEntryEngagedPlayerIds: preEntry });
          return { fromLocationId, toLocationId, movedCount: 1, emittedEventIds: [enterEventId] };
        },
        playSelectedCards: ({ state, playerId, cardInstanceIds, faceDown }) => {
          const effect = effects.find(entry => entry.type === 'play_selected_cards');
          playBatch(state, playerId, cardInstanceIds.map((cardInstanceId) => ({ type: 'play_card', cardInstanceId, faceDown })),
            'effect', false, false, ['hand', 'skill'], false, id => fierceMarchDiscount(state, ctx, effect, id));
          return { playedCount: cardInstanceIds.length };
        },
        playSourceCard: ({ state, playerId, sourceCardId, faceDown }) => {
          const source = card(state, sourceCardId);
          if (source.controllerPlayerId !== playerId || source.zone !== 'hand') reject('resolution_failed', 'Source card must still be in the controller hand.');
          playBatch(state, playerId, [{ type: 'play_card', cardInstanceId: sourceCardId, ...(faceDown ? { faceDown: true } : {}) }], 'effect');
          return {
            playedCount: 1,
            destinationZone: card(state, sourceCardId).zone,
          };
        },
      },
      resolutionId: nextId(s, 'resolution'),
      causationId: `${ctx.sourceCardId}:${ctx.abilityId}:${runtime(s).revision}`,
    });
    Object.assign(s, result.nextState);
    runtime(s).events.push(...result.emittedEvents);
    for (const envelope of result.results) {
      runtime(s).events.push({
        type: 'effect_resolved',
        playerId: ctx.controllerId,
        sourceCardId: ctx.sourceCardId,
        abilityId: ctx.abilityId,
        resultId: `${result.context.resolutionId}.${envelope.effectId}`,
      });
    }
    pushResourceDirectives(s, ctx, result.results);
  } catch (error) {
    if (error instanceof DataFlowValidationError || error instanceof ResolutionRuntimeError) {
      reject('resolution_failed', error.message);
    }
    throw error;
  }
}

function executeResultBindingProductionBridge(s: GameState, ctx: EffectContext, a: AuthoringAbility, effects: RuleNode[]): void {
  let executionStartIndex = 0;
  for (let index = 0; index < effects.length; index += 1) {
    const effect = effects[index]!;
    const targetRef = effect.type === 'pay_mana' ? str(effect.selection) : str(effect.target);
    if (!targetRef || Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) continue;
    const target = a.targets.find((candidate) => str(candidate.id) === targetRef);
    if (!target) reject('resolution_failed', `Missing production bridge target '${targetRef}'.`);
    if (index > executionStartIndex) executeResolutionEffects(s, ctx, effects.slice(executionStartIndex, index));
    const count = node(target.count);
    const min = Number(count.min ?? 1);
    const max = Number(count.max ?? 1);
    const choices = candidates(s, ctx, target);
    if (choices.length < min) reject('no_legal_target', 'No legal target remains');
    if (choices.length === 0 && min === 0) {
      ctx.selections[targetRef] = [];
      executionStartIndex = index + 1;
      continue;
    }
    runtime(s).pendingDecision = {
      id: nextId(s, 'decision'),
      controllerId: ctx.controllerId,
      target,
      candidates: choices,
      min,
      max,
      context: structuredClone(ctx),
      remainingEffects: effects.slice(index),
    };
    return;
  }
  executeResolutionEffects(s, ctx, effects.slice(executionStartIndex));
  installOngoing(s, ctx, a);
  cleanupOngoing(s);
}

function executeFixedControllerManaCost(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  executeResolutionEffects(s, ctx, a.cost);
}

function sameSuzukaIds(a: string[], b: string[]): boolean { return a.length === b.length && a.every((id, index) => id === b[index]); }

function structuredCounterValue(s: GameState, playerId: string, key: string): number {
  const value = runtime(s).structuredPlayerFlagsByPlayer?.[playerId]?.[key];
  if (value === undefined) return 0;
  if (!Number.isSafeInteger(value) || Number(value) < 0) reject('invalid_state', 'Structured counter is invalid');
  return Number(value);
}
function setStructuredCounter(s: GameState, playerId: string, key: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) reject('invalid_state', 'Structured counter is invalid');
  const counters = (runtime(s).structuredPlayerFlagsByPlayer ??= {});
  (counters[playerId] ??= {})[key] = value;
}
function acceptedRecycleProvider(s: GameState, controllerId: string): { sourceCardId: string; ability: AuthoringAbility; counterKey: string } | undefined {
  const found: Array<{ sourceCardId: string; ability: AuthoringAbility; counterKey: string }> = [];
  for (const physical of s.cards) {
    if (physical.controllerPlayerId !== controllerId || physical.zone !== 'skill') continue;
    const d = runtime(s).pack.cards[physical.definitionId];
    if (!d) continue;
    for (const ability of d.abilities) {
      if (!isAcceptedAutomaticRecycleKeepGainCounterAbility(ability)) continue;
      found.push({ sourceCardId: physical.instanceId, ability, counterKey: str(ability.effects[0]?.counterKey) });
    }
  }
  if (found.length > 1) reject('resolution_failed', 'Conflicting automatic recycle providers');
  return found[0];
}
export function drawOpeningCardsWithRecycleChoice(s: GameState, playerId: string, count: number): boolean | undefined {
  const provider = acceptedRecycleProvider(s, playerId);
  if (!provider) return undefined;
  const draw = context(s, provider.sourceCardId, provider.ability.id);
  const suspended = drawCardsWithAutomaticRecycle(s, draw, count, []);
  if (suspended) runtime(s).revision++;
  return suspended;
}

function controllerDiscardBasicAttackIds(s: GameState, controllerId: string): string[] {
  return s.cards.filter((physical) => physical.ownerPlayerId === controllerId && physical.controllerPlayerId === controllerId &&
    physical.zone === 'discard' && runtime(s).pack.cards[physical.definitionId]?.cardType === 'basic_attack' &&
    !playFailure(s, controllerId, physical.instanceId, false, true, true, true, false, false, false, ['discard']))
    .map(physical => physical.instanceId);
}
function stageAutomaticRecycleKeepDecision(s: GameState, ctx: EffectContext, remainingDraws: number, remainingEffects: RuleNode[], drawingPlayerId = ctx.controllerId): boolean {
  const provider = acceptedRecycleProvider(s, drawingPlayerId);
  const candidates = s.cards.filter((physical) => physical.ownerPlayerId === drawingPlayerId && physical.zone === 'discard').map((physical) => physical.instanceId);
  if (!provider || candidates.length === 0) return false;
  const max = Math.min(3, Math.max(0, candidates.length - 1));
  const id = nextId(s, 'automatic-recycle-keep');
  runtime(s).pendingDecision = {
    id, controllerId: drawingPlayerId,
    target: { id: 'recycle_keep', type: 'card_instance', scope: { zone: 'discard', owner: 'controller' }, count: { min: 0, max } },
    candidates, min: 0, max, context: structuredClone(ctx), remainingEffects: structuredClone(remainingEffects),
    interaction: {
      kind: 'automatic_recycle_keep_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
      sourceCardInstanceId: provider.sourceCardId, abilityId: provider.ability.id, createdRevision: runtime(s).revision + 1,
      continuationRef: `${id}:continuation`, controllerId: drawingPlayerId, counterKey: provider.counterKey,
      candidateIds: [...candidates], keepMax: 3, gain: 1, remainingDraws,
      constraints: { kind: 'target', targetKind: 'card', min: 0, max, distinct: true },
    },
  };
  return true;
}
function drawCardsWithAutomaticRecycle(
  s: GameState, ctx: EffectContext, count: number, remainingEffects: RuleNode[],
  onDraw?: (cardInstanceId: string) => void,
  drawingPlayerId = ctx.controllerId,
): boolean {
  if (!Number.isSafeInteger(count) || count < 0) reject('invalid_count','Invalid draw count');
  if (timedResourceSuppressed(s,'normal_card_draw',drawingPlayerId)) return false;
  for (let remaining = count; remaining > 0; remaining--) {
    if (!s.cards.some((physical) => physical.ownerPlayerId === drawingPlayerId && physical.zone === 'deck')) {
      const discard = s.cards.filter((physical) => physical.ownerPlayerId === drawingPlayerId && physical.zone === 'discard');
      if (discard.length === 0) return false;
      if (stageAutomaticRecycleKeepDecision(s, ctx, remaining, remainingEffects, drawingPlayerId)) return true;
      for (const physical of discard) moveCard(s, physical.instanceId, 'deck');
      shuffle(s, drawingPlayerId);
    }
    const top = s.cards.find((physical) => physical.ownerPlayerId === drawingPlayerId && physical.zone === 'deck');
    if (!top) return false;
    moveCard(s, top.instanceId, 'hand');
    onDraw?.(top.instanceId);
  }
  return false;
}
function stageDiscardBasicReplayCounterDecision(s: GameState, ctx: EffectContext, ability: AuthoringAbility): void {
  const effect = ability.effects[0]!;
  const key = str(effect.counterKey);
  const available = Math.min(2, structuredCounterValue(s, ctx.controllerId, key));
  const options = Array.from({ length: available + 1 }, (_, index) => `counter:${index}`);
  const id = nextId(s, 'counter-spend-choice');
  runtime(s).pendingDecision = {
    id, controllerId: ctx.controllerId,
    target: { id: 'counter_spend', type: 'choice', options: options.map((option) => ({ id: option })), count: { min: 1, max: 1 } },
    candidates: options, min: 1, max: 1, context: structuredClone(ctx), remainingEffects: [],
    interaction: {
      kind: 'counter_spend_choice_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
      sourceCardInstanceId: ctx.sourceCardId, abilityId: ctx.abilityId, createdRevision: runtime(s).revision + 1,
      continuationRef: `${id}:continuation`, controllerId: ctx.controllerId, counterKey: key, maxSpend: 2, baseCount: 3,
      options: [...options], constraints: { kind: 'target', targetKind: 'choice', min: 1, max: 1, distinct: true },
    },
  };
}
function recordPhysicalCardPlayCount(s: GameState, instanceId: string, faceDown: boolean): void {
  if (!definition(s, instanceId)?.abilities.some(ability =>
    isAcceptedPhysicalCardReplayGrowthAbility(ability) || (!faceDown && isSourcePlayVpLossAbility(ability)))) return;
  const counts = (runtime(s).cardPlayCountByInstance ??= {});
  const next = (counts[instanceId] ?? 0) + 1;
  if (!Number.isSafeInteger(next) || next < 1) reject('invalid_state', 'Physical replay-growth play count is invalid');
  counts[instanceId] = next;
}

function executePhysicalReplayGrowth(s: GameState, ctx: EffectContext, ability: AuthoringAbility): void {
  const event = ctx.event;
  const source = card(s, ctx.sourceCardId);
  const sourceState = runtime(s).cardState[ctx.sourceCardId];
  if (!event || event.type !== 'on_card_played' || event.sourceCardId !== ctx.sourceCardId || event.playerId !== ctx.controllerId ||
      source.controllerPlayerId !== ctx.controllerId || source.zone !== 'attack_area' || sourceState?.active !== true || sourceState.faceDown === true) {
    reject('invalid_event', 'Physical replay-growth requires the exact live played source');
  }
  const playCount = runtime(s).cardPlayCountByInstance?.[ctx.sourceCardId] ?? 0;
  if (!Number.isSafeInteger(playCount) || playCount < 1) reject('invalid_state', 'Physical replay-growth play count is invalid');
  const currentCost = cardManaCost(s, ctx.sourceCardId);
  if (!Number.isSafeInteger(currentCost) || currentCost < 0) reject('invalid_state', 'Physical replay-growth current cost is invalid');
  const top = s.cards.filter((physical) => physical.ownerPlayerId === ctx.controllerId && physical.zone === 'deck').slice(0, 3);
  let matched = false;
  for (const physical of top) {
    const d = runtime(s).pack.cards[physical.definitionId];
    const printed = Number(d?.cardFace.basePower);
    const cardMatched = Number.isFinite(printed) && printed === 4;
    if (cardMatched) matched = true;
    moveCard(s, physical.instanceId, 'discard');
    physical.visibility = { scope: 'public' };
    runtime(s).events.push({ type: 'card_revealed_and_discarded', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId,
      abilityId: ctx.abilityId, cardInstanceId: physical.instanceId,
      details: {
        cardName: d?.name ?? physical.definitionId,
        definitionId: physical.definitionId,
        ...(Number.isFinite(printed) ? { printedPower: String(printed) } : {}),
        matched: String(cardMatched),
      } });
  }
  if (matched) sourceState.roundPowerBonus = { round: s.round.roundNumber, amount: currentCost, sourceAbilityId: ability.id };
  const sourceDef = runtime(s).pack.cards[source.definitionId];
  runtime(s).events.push({
    type: 'ability_resolution_feedback',
    playerId: ctx.controllerId,
    sourceCardId: ctx.sourceCardId,
    abilityId: ctx.abilityId,
    details: {
      cardName: sourceDef?.name ?? source.definitionId,
      costDelta: '1',
      newCost: String(currentCost),
      powerDelta: String(matched ? currentCost : 0),
      matched: String(matched),
      discardedCount: String(top.length),
    },
  });
}

function stageNextCloseOrPayChoice(s: GameState, ctx: EffectContext): void {
  const r = runtime(s);
  const tx = r.pendingCloseOrPayChoices;
  if (!tx) return;
  while (tx.queue.length > 0) {
    const head = tx.queue[0]!;
    const c = s.cards.find(candidate => candidate.instanceId === head.cardInstanceId);
    if (!c || c.controllerPlayerId !== head.ownerPlayerId || c.zone !== 'attack_area' ||
        !active(s, c.instanceId) || r.cardState[c.instanceId]?.faceDown || isCardCloseForbidden(s, c.instanceId, tx.controllerId)) {
      tx.queue.shift();
      continue;
    }
    const owner = player(s, head.ownerPlayerId);
    const options = owner.mana >= tx.preventManaCost ? ['close_and_refund', 'pay_to_prevent'] : ['close_and_refund'];
    const id = nextId(s, 'close-or-pay');
    r.pendingDecision = {
      id,
      controllerId: head.ownerPlayerId,
      target: { id: 'close_or_pay_option', type: 'choice', count: { min: 1, max: 1 }, options: options.map(opt => ({ id: opt })) },
      candidates: options,
      min: 1,
      max: 1,
      context: structuredClone(ctx),
      remainingEffects: [],
      interaction: {
        kind: 'close_or_pay_choice_v1',
        template: 'target',
        visibility: 'owner_only',
        cancelPolicy: 'forbidden',
        sourceCardInstanceId: tx.sourceCardId,
        abilityId: tx.abilityId,
        createdRevision: r.revision + 1,
        continuationRef: `${id}:continuation`,
        controllerId: tx.controllerId,
        ownerPlayerId: head.ownerPlayerId,
        cardInstanceId: head.cardInstanceId,
        preventManaCost: tx.preventManaCost,
        refundManaBonus: tx.refundManaBonus,
        constraints: { kind: 'target', targetKind: 'choice', min: 1, max: 1, distinct: true },
      },
    };
    return;
  }
  delete r.pendingCloseOrPayChoices;
}

function stageNextColorTokenChoice(s: GameState, ctx: EffectContext): void {
  const r = runtime(s);
  const tx = r.pendingColorTokenAssignments;
  if (!tx) return;
  if (tx.remainingAssignments <= 0 || tx.availableAttributes.length === 0) {
    delete r.pendingColorTokenAssignments;
    return;
  }
  if (tx.pendingCardId) {
    const id = nextId(s, 'color-token-attr');
    r.pendingDecision = {
      id,
      controllerId: tx.controllerId,
      target: { id: 'color_token_attribute', type: 'choice', count: { min: 1, max: 1 }, options: tx.availableAttributes.map(opt => ({ id: opt })) },
      candidates: [...tx.availableAttributes],
      min: 1,
      max: 1,
      context: structuredClone(ctx),
      remainingEffects: [],
      interaction: {
        kind: 'color_token_choice_v1',
        template: 'target',
        visibility: 'owner_only',
        cancelPolicy: 'forbidden',
        sourceCardInstanceId: tx.sourceCardId,
        abilityId: tx.abilityId,
        createdRevision: r.revision + 1,
        continuationRef: `${id}:continuation`,
        controllerId: tx.controllerId,
        step: 'choose_attribute',
        pendingCardId: tx.pendingCardId,
        constraints: { kind: 'target', targetKind: 'choice', min: 1, max: 1, distinct: true },
      },
    };
    return;
  }
  const eligibleCards = s.cards
    .filter(c => c.zone === 'attack_area' && active(s, c.instanceId) && !r.cardState[c.instanceId]?.faceDown && !tx.assignedCardIds.includes(c.instanceId))
    .map(c => c.instanceId);
  if (eligibleCards.length === 0) {
    delete r.pendingColorTokenAssignments;
    return;
  }
  const options = [...eligibleCards, 'done'];
  const id = nextId(s, 'color-token-card');
  r.pendingDecision = {
    id,
    controllerId: tx.controllerId,
    target: { id: 'color_token_card', type: 'choice', count: { min: 1, max: 1 }, options: options.map(opt => ({ id: opt })) },
    candidates: options,
    min: 1,
    max: 1,
    context: structuredClone(ctx),
    remainingEffects: [],
    interaction: {
      kind: 'color_token_choice_v1',
      template: 'target',
      visibility: 'owner_only',
      cancelPolicy: 'forbidden',
      sourceCardInstanceId: tx.sourceCardId,
      abilityId: tx.abilityId,
      createdRevision: r.revision + 1,
      continuationRef: `${id}:continuation`,
      controllerId: tx.controllerId,
      step: 'choose_card',
      constraints: { kind: 'target', targetKind: 'choice', min: 1, max: 1, distinct: true },
    },
  };
}

function sameLocationCloseableSkillCandidates(s: GameState, ctx: EffectContext, target: RuleNode, maxHelperManaPerPlayer: number): string[] {
  const r = runtime(s);
  const controller = player(s, ctx.controllerId);
  const volunteerPool = s.players
    .filter(pl => pl.status === 'active' && pl.id !== controller.id && pl.mana >= 1)
    .reduce((sum, pl) => sum + Math.min(pl.mana, maxHelperManaPerPlayer), 0);
  return candidates(s, ctx, target).filter(id => {
    const c = s.cards.find(entry => entry.instanceId === id);
    if (!c || c.zone !== 'attack_area' || !active(s, id) || r.cardState[id]?.faceDown || isCardCloseForbidden(s, id, controller.id)) return false;
    const def = definition(s, id);
    if (!['servant_skill', 'master_skill'].includes(def?.cardType ?? '')) return false;
    if (player(s, c.controllerPlayerId).locationId !== controller.locationId) return false;
    if (c.controllerPlayerId !== controller.id && isProtectedFromOpponentEffects(s, c.controllerPlayerId, controller.id)) return false;
    return controller.mana + volunteerPool >= cardManaCost(s, id);
  });
}

function stageNextVolunteerManaChoice(s: GameState, ctx: EffectContext): void {
  const r = runtime(s);
  const tx = r.pendingVolunteerMana;
  if (!tx) return;
  while (tx.queue.length > 0 && tx.pledgedHelpers.length * tx.maxHelperManaPerPlayer < tx.totalCost) {
    const helperId = tx.queue[0]!;
    const isControllerOptIn = helperId === tx.controllerId;
    const helper = s.players.find(pl => pl.id === helperId && pl.status === 'active');
    if (!helper || (!isControllerOptIn && helper.mana < 1) || (isControllerOptIn && helper.mana < tx.totalCost)) {
      tx.queue.shift();
      continue;
    }
    const options = isControllerOptIn ? ['pay_alone', 'ask_volunteers'] : ['decline', 'pay_1'];
    const id = nextId(s, 'volunteer-mana');
    r.pendingDecision = {
      id,
      controllerId: helperId,
      target: { id: 'volunteer_mana_option', type: 'choice', count: { min: 1, max: 1 }, options: options.map(opt => ({ id: opt })) },
      candidates: options,
      min: 1,
      max: 1,
      context: structuredClone(ctx),
      remainingEffects: [],
      interaction: {
        kind: 'volunteer_mana_choice_v1',
        template: 'target',
        visibility: 'owner_only',
        cancelPolicy: 'forbidden',
        sourceCardInstanceId: tx.sourceCardId,
        abilityId: tx.abilityId,
        createdRevision: r.revision + 1,
        continuationRef: `${id}:continuation`,
        controllerId: tx.controllerId,
        helperPlayerId: helperId,
        targetCardId: tx.targetCardId,
        maxHelperManaPerPlayer: tx.maxHelperManaPerPlayer,
        helperRewardVp: tx.helperRewardVp,
        constraints: { kind: 'target', targetKind: 'choice', min: 1, max: 1, distinct: true },
      },
    };
    return;
  }
  const controller = player(s, tx.controllerId);
  const targetCard = s.cards.find(entry => entry.instanceId === tx.targetCardId);
  const validPledges = tx.pledgedHelpers.filter(hid => {
    const helper = s.players.find(pl => pl.id === hid && pl.status === 'active');
    return !!helper && helper.mana >= 1;
  });
  const helperContrib = Math.min(tx.totalCost, validPledges.length);
  const controllerShare = tx.totalCost - helperContrib;
  if (targetCard && targetCard.zone === 'attack_area' && active(s, targetCard.instanceId) &&
      !r.cardState[targetCard.instanceId]?.faceDown && !isCardCloseForbidden(s, targetCard.instanceId, tx.controllerId) &&
      controller.mana >= controllerShare) {
    if (controllerShare > 0) spendMana(s, controller.id, controllerShare);
    for (const helperId of validPledges.slice(0, helperContrib)) {
      spendMana(s, helperId, 1);
      if (tx.helperRewardVp > 0 && !isLocationResourceGainForbidden(s, helperId, 'vp')) {
        player(s, helperId).vp += tx.helperRewardVp;
      }
    }
    closeOwnAttack(s, targetCard.controllerPlayerId, targetCard.instanceId);
    r.events.push({
      type: 'skill_closed_with_volunteer_mana',
      playerId: controller.id,
      sourceCardId: tx.sourceCardId,
      abilityId: tx.abilityId,
      cardInstanceId: targetCard.instanceId,
      movedCount: helperContrib,
    });
  }
  delete r.pendingVolunteerMana;
}

function activeSeatOrderFrom(s: GameState, startSeat: number, excludePlayerId?: string): string[] {
  const activePlayers = s.players
    .filter(pl => pl.status === 'active' && pl.id !== excludePlayerId)
    .sort((a, b) => a.seat - b.seat);
  const head = activePlayers.filter(pl => pl.seat >= startSeat);
  const tail = activePlayers.filter(pl => pl.seat < startSeat);
  return [...head, ...tail].map(pl => pl.id);
}

function awardShopAuctionItem(s: GameState, winnerId: string): void {
  const r = runtime(s);
  const tx = r.pendingShopAuction;
  if (!tx || !tx.selectedCardId) return;
  const defId = tx.selectedCardId;
  if (!r.pack.cards[defId]) reject('invalid_definition', `Unknown shop card definition: ${defId}`);
  const id = nextId(s, 'shop');
  s.cards.push({
    instanceId: id,
    definitionId: defId,
    ownerPlayerId: winnerId,
    controllerPlayerId: winnerId,
    zone: tx.awardZone,
    visibility: tx.awardZone === 'skill' ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: winnerId },
    generatedBy: tx.sourceCardId,
  });
  r.cardState[id] = { active: false, faceDown: false, playedRound: 0 };
  delete r.pendingShopAuction;
  if (tx.awardZone === 'skill') emitSkillZoneEntry(s, id);
  r.events.push({
    type: 'shop_auction_resolved',
    playerId: winnerId,
    sourceCardId: tx.sourceCardId,
    abilityId: tx.abilityId,
    cardInstanceId: id,
  });
}

function stageNextShopAuctionStep(s: GameState, ctx: EffectContext): void {
  const r = runtime(s);
  const tx = r.pendingShopAuction;
  if (!tx) return;
  if (tx.stage === 'controller_pick') {
    const id = nextId(s, 'shop-pick');
    r.pendingDecision = {
      id,
      controllerId: tx.controllerId,
      target: { id: 'shop_auction_pick', type: 'choice', count: { min: 1, max: 1 }, options: tx.offeredCardIds.map(opt => ({ id: opt })) },
      candidates: [...tx.offeredCardIds],
      min: 1,
      max: 1,
      context: structuredClone(ctx),
      remainingEffects: [],
      interaction: {
        kind: 'shop_auction_pick_v1',
        template: 'target',
        visibility: 'owner_only',
        cancelPolicy: 'forbidden',
        sourceCardInstanceId: tx.sourceCardId,
        abilityId: tx.abilityId,
        createdRevision: r.revision + 1,
        continuationRef: `${id}:continuation`,
        controllerId: tx.controllerId,
        decisionPlayerId: tx.controllerId,
        constraints: { kind: 'target', targetKind: 'choice', min: 1, max: 1, distinct: true },
      },
    };
    return;
  }
  if (tx.stage === 'instant_win') {
    while (tx.queue.length > 0 && tx.instantWinCardId) {
      const pid = tx.queue[0]!;
      const holder = s.players.find(pl => pl.id === pid && pl.status === 'active');
      const hasCard = !!holder && s.cards.some(c =>
        c.ownerPlayerId === pid &&
        c.definitionId === tx.instantWinCardId &&
        ['skill', 'hand', 'attack_area'].includes(c.zone));
      if (!hasCard) {
        tx.queue.shift();
        continue;
      }
      const id = nextId(s, 'shop-iw');
      r.pendingDecision = {
        id,
        controllerId: pid,
        target: { id: 'shop_auction_instant_win', type: 'choice', count: { min: 1, max: 1 }, options: [{ id: 'use_mona_lisa' }, { id: 'pass' }] },
        candidates: ['use_mona_lisa', 'pass'],
        min: 1,
        max: 1,
        context: structuredClone(ctx),
        remainingEffects: [],
        interaction: {
          kind: 'shop_auction_instant_win_v1',
          template: 'target',
          visibility: 'owner_only',
          cancelPolicy: 'forbidden',
          sourceCardInstanceId: tx.sourceCardId,
          abilityId: tx.abilityId,
          createdRevision: r.revision + 1,
          continuationRef: `${id}:continuation`,
          controllerId: tx.controllerId,
          decisionPlayerId: pid,
          constraints: { kind: 'target', targetKind: 'choice', min: 1, max: 1, distinct: true },
        },
      };
      return;
    }
    const ctrlSeat = player(s, tx.controllerId).seat;
    tx.stage = 'bidder_turn';
    tx.queue = activeSeatOrderFrom(s, ctrlSeat + 1, tx.controllerId);
  }
  if (tx.stage === 'bidder_turn') {
    while (tx.queue.length > 0) {
      const pid = tx.queue[0]!;
      const bidder = s.players.find(pl => pl.id === pid && pl.status === 'active');
      if (!bidder || bidder.vp < tx.buyoutVpCost) {
        tx.queue.shift();
        continue;
      }
      const id = nextId(s, 'shop-bid');
      r.pendingDecision = {
        id,
        controllerId: pid,
        target: { id: 'shop_auction_bid', type: 'choice', count: { min: 1, max: 1 }, options: [{ id: 'buy' }, { id: 'pass' }] },
        candidates: ['buy', 'pass'],
        min: 1,
        max: 1,
        context: structuredClone(ctx),
        remainingEffects: [],
        interaction: {
          kind: 'shop_auction_bid_v1',
          template: 'target',
          visibility: 'owner_only',
          cancelPolicy: 'forbidden',
          sourceCardInstanceId: tx.sourceCardId,
          abilityId: tx.abilityId,
          createdRevision: r.revision + 1,
          continuationRef: `${id}:continuation`,
          controllerId: tx.controllerId,
          decisionPlayerId: pid,
          constraints: { kind: 'target', targetKind: 'choice', min: 1, max: 1, distinct: true },
        },
      };
      return;
    }
    awardShopAuctionItem(s, tx.controllerId);
  }
}

function resolveDrawTargetPlayerIds(s: GameState, ctx: EffectContext, a: AuthoringAbility, effect: RuleNode, ref: string): string[] {
  if (Object.prototype.hasOwnProperty.call(ctx.selections, ref)) {
    return referencedPlayerIds(s, ctx, effect);
  }
  const target = a.targets.find(t => t.id === ref);
  if (target?.type === 'player' && target.selection === 'all') {
    const count = node(target.count);
    const max = count.max !== undefined ? Number(count.max) : Number.POSITIVE_INFINITY;
    const choices = candidates(s, ctx, target);
    if (choices.length > max) reject('invalid_count', 'All-player targets exceed the declared bound');
    return choices;
  }
  return [];
}

export function isCanonicalCurseGuardParentContinuation(s:GameState):boolean {
  const saved=s.abilityRuntime?.pendingCurseGuardParent;
  if (saved===undefined) return true;
  if (!saved || !saved.context || saved.round!==s.round.roundNumber || !Number.isSafeInteger(saved.playIndex)) return false;
  const ctx=saved.context;
  if (ctx.event!==undefined || ctx.curseGuardPlay!==undefined || ctx.branchTrace!==undefined ||
      ctx.skillUse!==undefined || ctx.skillUseProtection!==undefined || !ctx.variables || !ctx.selections) return false;
  const source=s.cards.find(c=>c.instanceId===ctx.sourceCardId && c.controllerPlayerId===ctx.controllerId);
  const a=source && definition(s,source.instanceId)?.abilities.find(a=>a.id===ctx.abilityId);
  const played=a?.effects[saved.playIndex];
  if (!a || a.kind!=='phase_action' || a.execution.mode!=='automatic' || !played || played.type!=='play_selected_cards' ||
      !hasCommittedGuardedSkill(s,ctx) || !contextVariablesBelongToAbility(a,ctx)) return false;
  const ids=ctx.selections[str(played.target)];
  return Array.isArray(ids) && ids.length>0 && ids.length<=2 && new Set(ids).size===ids.length &&
    ids.every(id=>typeof id==='string' && s.cards.some(c=>c.instanceId===id) &&
      runtime(s).cardState[id]?.playedRound===s.round.roundNumber);
}

function resumeCurseGuardParent(s:GameState):void {
  const r=runtime(s), saved=r.pendingCurseGuardParent;
  if (!saved || r.pendingDecision || r.responseWindows.length || r.hostRequests.length ||
      r.pendingCurseGuardResume || r.pendingCurseGuardPlayQueue) return;
  if (!isCanonicalCurseGuardParentContinuation(s)) reject('resolution_failed','Invalid parent of guarded skill play');
  delete r.pendingCurseGuardParent;
  const {context:ctx,playIndex}=saved;
  const a=abilityDefinition(s,ctx.sourceCardId,ctx.abilityId);
  executeEffects(s,ctx,[...a.effects.slice(playIndex+1),...a.creates]);
  if (!runtime(s).pendingDecision && isClosedTemporarySource(s,ctx.sourceCardId)) {
    dissolveTemporaryAttacks(s,{expireAtRoundEnd:false});
  }
}

function executeEffects(s: GameState, ctx: EffectContext, effects: RuleNode[]): void {
  const a = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
  if (a.id === CARMILLA_VAMPIRISM) {
    if (!isCarmillaVampirism(a) || !exactRestoreValue(effects, a.effects))
      reject('resolution_failed', 'Unsupported Carmilla Vampirism transfer shape');
    const pending = findPendingTarget(s, ctx, a, effects);
    if (pending) { runtime(s).pendingDecision = pending; return; }
    const selected = ctx.selections[CARMILLA_WINNER];
    const target = selected?.[0];
    if (selected?.length !== 1 || !target || !carmillaVampirismCandidates(s, ctx).includes(target))
      reject('illegal_target', 'Attested winner can no longer transfer mana');
    const event = ctx.event;
    if (!event?.resultId || !event.battleId || !event.battlefieldId || !event.battlePhaseResolutionId)
      reject('resolution_failed', 'Missing attested Carmilla transfer receipt identity');
    const donor = player(s, target);
    const donorBefore = donor.mana;
    const amount = vampirismTransferAmount(s, ctx, donorBefore);
    if (amount <= 0) reject('illegal_target', 'No mana can be transferred');
    const gained = grantMana(s, ctx.controllerId, amount, {source:'generic'});
    if (gained.actualAmount !== amount || gained.overflowAmount !== 0)
      reject('resolution_failed', 'Transfer quote changed');
    donor.mana -= amount; // theft is not a voluntary mana spend
    runtime(s).abilityUsage[vampirismReceiptKey(s, ctx.sourceCardId, ctx.controllerId)] = 1;
    runtime(s).events.push({
      type:'carmilla_vampirism_mana_transferred', playerId:target, controllerId:ctx.controllerId,
      sourceCardId:ctx.sourceCardId, abilityId:a.id, resource:'mana', delta:amount,
      before:donorBefore, after:donor.mana,
      resultId:event.resultId, battleId:event.battleId, battlefieldId:event.battlefieldId,
      battlePhaseResolutionId:event.battlePhaseResolutionId, triggerEventId:event.id,
      visibility:ctx.controllerId,
    });
    return;
  }
  if (containsCommanderLifecyclePrivilegedNode(a) && !isAcceptedCommanderLifecyclePrivilegedAbility(a)) {
    reject('resolution_failed', 'Unsupported definition-set relocation/recall/retrigger semantic shape');
  }
  if (containsCommanderLifecyclePrivilegedNode(a) && runtime(s).preventEffects) {
    runtime(s).events.push({ type: 'effect_prevented', playerId: ctx.controllerId });
    return;
  }
  if (isAcceptedDefinitionSetRelocationAbility(a)) {
    if (!canRelocateDefinitionSet(s, ctx, a)) reject('resolution_failed', 'Definition-set relocation preflight failed');
    const pending = findPendingTarget(s, ctx, a, effects);
    if (pending) { runtime(s).pendingDecision = pending; return; }
    const ids = definitionIdsFromNode(a.effects[0]?.definitionIds);
    const selected = ctx.selections.definition_destinations ?? [];
    if (selected.length !== ids.length || new Set(selected).size !== selected.length) reject('invalid_target', 'Definition destinations require one distinct selection per definition');
    const destinations = new Map<string, 'hand' | 'attack_area'>();
    for (const entry of selected) {
      const split = entry.lastIndexOf('::'); if (split <= 0) reject('invalid_target', 'Invalid definition destination');
      const definitionId = entry.slice(0, split); const destination = entry.slice(split + 2);
      if (!ids.includes(definitionId) || !['hand','attack_area'].includes(destination) || destinations.has(definitionId)) reject('invalid_target', 'Invalid or duplicate definition destination');
      destinations.set(definitionId, destination as 'hand' | 'attack_area');
    }
    if (destinations.size !== ids.length) reject('invalid_target', 'Every definition requires exactly one destination');
    const physicalByDefinition = new Map(ids.map((definitionId) => [definitionId, s.cards.find((physical) =>
      physical.definitionId === definitionId && physical.ownerPlayerId === ctx.controllerId && physical.controllerPlayerId === ctx.controllerId)!]));
    for (const definitionId of ids) {
      const physical = physicalByDefinition.get(definitionId)!; const destination = destinations.get(definitionId)!;
      moveCard(s, physical.instanceId, destination);
      const state = runtime(s).cardState[physical.instanceId] ??= { active: false, faceDown: false, playedRound: s.round.roundNumber };
      state.faceDown = false;
      if (destination === 'attack_area') {
        physical.visibility = { scope: 'public' }; state.active = true; state.playedRound = s.round.roundNumber; state.paidManaOnPlay = 0;
        recordFirstActivationRound(s, physical.instanceId);
      } else { state.active = false; delete state.paidManaOnPlay; }
      runtime(s).events.push({ type: 'definition_set_card_relocated_without_play', playerId: ctx.controllerId,
        sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, cardInstanceId: physical.instanceId, toZone: destination, movedCount: 1 });
    }
    return;
  }
  if (isAcceptedRecallActiveDefinitionJoinSourceAbility(a)) {
    const pending = findPendingTarget(s, ctx, a, effects);
    if (pending) { runtime(s).pendingDecision = pending; return; }
    const targetId = ctx.selections.active_definition_card?.[0];
    const eligible = recallDefinitionSetCandidateIds(s, ctx.controllerId, a);
    if (!targetId || !eligible.includes(targetId)) reject('invalid_target', 'Recall requires one current live definition-set card');
    const source = card(s, ctx.sourceCardId); const sourceState = runtime(s).cardState[source.instanceId] ??= { active: false, faceDown: false, playedRound: s.round.roundNumber };
    const cost = cardManaCost(s, source.instanceId); const controller = player(s, ctx.controllerId);
    if (phase(s) !== 'combat' || !commanderSkillSourceAvailable(s, source.instanceId, ctx.controllerId) ||
        !Number.isSafeInteger(cost) || cost < 0 || controller.mana < cost) reject('resolution_failed', 'Recall/source-join preflight failed');
    spendMana(s, ctx.controllerId, cost);
    card(s, targetId); moveCard(s, targetId, 'hand');
    const targetState = runtime(s).cardState[targetId] ??= { active: false, faceDown: false, playedRound: s.round.roundNumber };
    targetState.active = false; targetState.faceDown = false; delete targetState.paidManaOnPlay;
    moveCard(s, source.instanceId, 'attack_area'); source.visibility = { scope: 'public' };
    sourceState.active = true; sourceState.faceDown = false; sourceState.playedRound = s.round.roundNumber; sourceState.paidManaOnPlay = 0;
    recordFirstActivationRound(s, source.instanceId);
    runtime(s).events.push({ type: 'active_definition_recalled_source_joined_without_play', playerId: ctx.controllerId,
      sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, cardInstanceId: targetId, toZone: 'hand', movedCount: 1, resource: 'mana', requestedDelta: -cost, delta: -cost });
    return;
  }
  if (isAcceptedRetriggerActiveDefinitionSetAbility(a)) {
    if (!active(s, ctx.sourceCardId)) reject('resolution_failed', 'Retrigger source must be active');
    const ids = definitionIdsFromNode(a.effects[0]?.definitionIds);
    const targets = liveOwnedDefinitionSetCards(s, ctx.controllerId, ids);
    if (!targets.length) reject('resolution_failed', 'No live definition-set card remains for play-effect retrigger');
    for (const target of targets) {
      const d = runtime(s).pack.cards[target.definitionId]; if (!d) reject('resolution_failed', 'Retrigger target definition is unavailable');
      const event: AbilityEvent = { id: nextId(s, 'retrigger-play'), type: 'on_card_played', playerId: ctx.controllerId,
        sourceCardId: target.instanceId, playedCards: [{ instanceId: target.instanceId, controllerId: ctx.controllerId, cardType: d.cardType, faceDown: false }] };
      for (const trigger of d.abilities) {
        if (trigger.kind !== 'forced_trigger' || trigger.activation.trigger !== 'on_card_played' ||
            !canActivate(s, target.instanceId, trigger, event) || !triggerEventScopeMatches(trigger, event)) continue;
        executeAbility(s, context(s, target.instanceId, trigger.id, event));
        if (a.id === 'false-gungnir-retrigger-commanders' && card(s, ctx.sourceCardId).definitionId === 'servant.valkyrie.skill.sc-valkyrie-3' &&
            target.definitionId === THRUD && trigger.id === THRUD + '.on-play-power' &&
            d.abilities.some(isThrudTerminalAbility)) runtime(s).abilityUsage[thrudRetriggerKey(s, target)] = 1;
      }
    }
    runtime(s).events.push({ type: 'active_definition_set_play_effects_retriggered', playerId: ctx.controllerId,
      sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, movedCount: targets.length });
    return;
  }
  if (containsReactionCounterPrivilegedNode(a)) {
    if (runtime(s).preventEffects) {
      runtime(s).events.push({type: 'effect_prevented', playerId: ctx.controllerId});
      return;
    }
    executeReactionCounterCapability(s, ctx, a);
    return;
  }
  if (isAcceptedSpendCounterIgnoreBattleLossAbility(a)) {
    const key = str(a.effects[0]?.counterKey);
    const current = structuredCounterValue(s, ctx.controllerId, key);
    if (current < 1) reject('insufficient_resource', 'Counter is required');
    setStructuredCounter(s, ctx.controllerId, key, current - 1);
    (runtime(s).effectDefeatImmunityRoundByPlayer ??= {})[ctx.controllerId] = s.round.roundNumber;
    runtime(s).events.push({
      type:'paid_effect_defeat_immunity', playerId:ctx.controllerId, sourceCardId:ctx.sourceCardId, abilityId:ctx.abilityId,
      delta:-1, before:current, after:current-1, details:{round:String(s.round.roundNumber),counterKey:key},
    });
    return;
  }
  if (isAcceptedDiscardBasicReplayCounterAbility(a)) { stageDiscardBasicReplayCounterDecision(s, ctx, a); return; }
  if (isAcceptedPhysicalCardReplayGrowthAbility(a)) { executePhysicalReplayGrowth(s, ctx, a); return; }
  applyResolutionSnapshots(s, ctx, a);
  if (isActualLossPowerCandidate(a)) {
    if (!lowerActualLossPower(a)) reject('unsupported','Unsupported actual-loss power sequence');
    const pending = findPendingTarget(s,ctx,a,effects);
    if (pending) {runtime(s).pendingDecision=pending;return;}
    if (!applyResolutionSnapshots(s,ctx,a)) reject('illegal_target','Actual-loss target snapshot unavailable');
    const lowered = lowerActualLossPower(a,numeric(s,ctx,a.effects[0]!.amount));
    if (!lowered) reject('unsupported','Invalid actual-loss request amount');
    executeResolutionEffects(s,ctx,lowered);
    cleanupOngoing(s);
    return;
  }
  if (a.id === 'sc-tomoe-2.inferno-fire') {
    if (!isInfernoStatusPlan(a) || !isBattlefield(s,player(s,ctx.controllerId).locationId)) reject('illegal_action','Inferno requires its canonical typed battlefield status plan');
    installStatus(s,{id:'inferno_fire',controllerId:ctx.controllerId,duration:'next_round',sourceCardId:ctx.sourceCardId,sourceAbilityId:ctx.abilityId,locationId:player(s,ctx.controllerId).locationId!});
    return;
  }
  const squarePlan = normalizeSquareAccelPlan(a);
  if (a.id === 'square-accel.combat') {
    if (!squarePlan || !hasMandatoryTargetAvailability(s,ctx,a)) reject('no_legal_target','Square Accel requires an active attack and a face-down Origin Bullet');
    for (const target of a.targets) {
      const selected = ctx.selections[str(target.id)];
      const selections={...ctx.selections}; delete selections[str(target.id)];
      if (selected && (selected.length !== 1 || !candidates(s,{...ctx,selections},target).includes(selected[0]!))) reject('illegal_target','Square Accel selection is no longer legal');
    }
    const pending = findPendingTarget(s,ctx,a,effects);
    if (pending) { runtime(s).pendingDecision=pending; return; }
    const closeId=ctx.selections[squarePlan.closeTarget]?.[0],bulletId=ctx.selections[squarePlan.activateTarget]?.[0];
    if (!closeId || !bulletId || closeId===bulletId) reject('illegal_target','Square Accel requires two distinct attacks');
    closeOwnAttack(s,ctx.controllerId,closeId);
    const bullet=card(s,bulletId);const state=runtime(s).cardState[bulletId]!;
    state.active=true;state.faceDown=false;bullet.visibility={scope:'public'};
    runtime(s).events.push({type:'square_accel_resolved',playerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,cardInstanceId:bulletId});
    return;
  }
  const sealPlan = normalizeSealPlan(a, definition(s, ctx.sourceCardId)?.cardType);
  if (sealPlan) {
    if (sealPlan.kind === 'movement') {
      const pending = findPendingTarget(s, ctx, a, effects);
      if (pending) { runtime(s).pendingDecision = pending; return; }
      executeResolutionEffects(s, ctx, sealPlan.effects);
      if (sealPlan.directive) pushModeDirective(s, { controllerId: ctx.controllerId, directive: sealPlan.directive, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, consumed: true });
    } else {
      executeResolutionEffects(s, ctx, sealPlan.effects);
      installCreatedPowerModifier(s, ctx, sealPlan.modifier);
      pushModeDirective(s, { controllerId: ctx.controllerId, directive: sealPlan.directive, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId, settled: false });
    }
    return;
  }

  if (isResultBindingProductionBridgeSemantic(a)) {
    executeResultBindingProductionBridge(s, ctx, a, effects);
    return;
  }
  if (isResultBindingProductionBridgeRouteCandidate(a)) reject('resolution_failed', 'Unsupported result-binding production bridge semantic shape.');
  if (isRulerSealBindingCandidate(a)) {
    if (!isRulerSealBindingSemantic(a)) reject('resolution_failed', 'Unsupported Ruler seal binding semantic shape');
    const pending = findPendingTarget(s, ctx, a, effects);
    if (pending) { runtime(s).pendingDecision = pending; return; }
    grantRulerSealBindings(s, ctx); return;
  }
  if (isRulerSealUseCandidate(a)) {
    if (!isRulerSealUseSemantic(a)) reject('resolution_failed', 'Unsupported Ruler seal use semantic shape');
    const pending = findPendingTarget(s, ctx, a, effects);
    if (pending) { runtime(s).pendingDecision = pending; return; }
    settleRulerSealUse(s, ctx, a); return;
  }
  if (isAcceptedRoundActiveAttackPaidCostCombatPowerAbility(a as unknown as Record<string, unknown>, 'compiled')) {
    if (a.kind === 'phase_action') {
      runtime(s).events.push({ type: 'round_active_attack_paid_cost_power_armed', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId });
    }
    return;
  }
  if (isOuterGodLifeAbilityCandidate(a)) {
    if (!isOuterGodLifeAbilitySemantic(a)) reject('resolution_failed', 'Unsupported Outer-God-Life relational semantic shape');
    try { applyOuterGodLifeUse(s, ctx, a); } catch (error) { reject('resolution_failed', error instanceof Error ? error.message : 'Outer-God-Life resolution failed'); }
    return;
  }
  if (isAcceptedOpponentCloseToOneAbility(a, 'compiled')) {
    stageOpponentCloseToOne(s, ctx, a);
    return;
  }
  if (isOpponentCloseToOneCandidate(a)) reject('resolution_failed', 'Unsupported opponent close-to-one interaction semantic shape');
  if (isBattleEndMobilePlayersRewardSemantic(a)) {
    settleBattleEndMobilePlayersReward(s, ctx);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isAcceptedBattleLossVpWinnerRewardAbility(a, 'compiled')) {
    settleBattleLossVpWinnerReward(s, ctx, a);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isAcceptedControllerDefeatedVpRewardAbility(a, 'compiled')) {
    settleControllerDefeatedVpReward(s, ctx, a);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }

  if (a.id === MORDRED_LOSS_REFUND || effects.some(effect => effect.type === MORDRED_REFUND_EFFECT)) {
    const source = card(s, ctx.sourceCardId);
    if (!isMordredLossRefund(a, source.definitionId) || effects.length !== 1 || effects[0]?.type !== MORDRED_REFUND_EFFECT)
      reject('resolution_failed', 'Unsupported exact Mordred battle-loss refund');
    const loss = trustedBattleOutcome(s, ctx.event, ctx.controllerId, 'lose');
    if (!loss) return;
    const refund = grantMordredBurstLossRefund(s, ctx.controllerId, source.instanceId, loss.resultId);
    if (refund) runtime(s).events.push({
      type:'mordred_burst_loss_refunded', playerId:ctx.controllerId, sourceCardId:source.instanceId,
      abilityId:a.id, resource:'mana', requestedDelta:refund.requestedAmount, delta:refund.actualAmount,
      before:refund.before, after:refund.after, unpreventable:true,
    });
    return;
  }
  if (a.id===BOUDICA_OATH_LOSS) {
    const source=card(s,ctx.sourceCardId), result=trustedBattleOutcome(s,ctx.event,ctx.controllerId,'lose');
    if (!isBoudicaOathLoss(a,source.definitionId) || effects.length!==1 ||
        effects[0]?.type!=='adjust_victory_points' || effects[0]?.amount!==-1 || Object.keys(effects[0]).length!==2)
      reject('resolution_failed','Unsupported Boudica Oath Sword battle-loss clause');
    if (result?.battlePhaseResolutionId==='battle-phase:'+s.round.roundNumber &&
        source.controllerPlayerId===ctx.controllerId && active(s,source.instanceId) && !runtime(s).preventEffects)
      executeResolutionEffects(s,ctx,effects);
    return;
  }
  if (isBattleLossUnpreventableVpTriggerSemantic(a)) {
    const r = runtime(s);
    const round = s.round.roundNumber;
    const usageKey = `${ctx.sourceCardId}:${a.id}`;
    if (r.cardState[ctx.sourceCardId]?.playedRound !== round || r.usedAbilities[usageKey] === round) return;
    const beforeEvents = r.events.length;
    executeResolutionEffects(s, ctx, effects);
    const settled = runtime(s);
    settled.usedAbilities[usageKey] = round;
    for (const event of settled.events.slice(beforeEvents)) {
      if (event.sourceCardId === ctx.sourceCardId && event.abilityId === ctx.abilityId &&
        (event.type === 'victory_points_adjusted' || event.type === 'effect_resolved')) event.unpreventable = true;
    }
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isPostScoringAttackComparisonPenalty(a)) {
    if (condition(s, ctx, a.conditions[0]!)) executeResolutionEffects(s, ctx, effects);
    return;
  }
  if (isBattleOpponentCountReward(a)) {
    const result = trustedBattleOutcome(s, ctx.event, ctx.controllerId, 'win');
    if (!result) return;
    // The win event omits players whose loss effects were suppressed; the terminal outcome retains them.
    const terminal = runtime(s).pendingBattleTerminalEvent;
    const settledBattle = terminal?.battlePhaseResolutionId === result.battlePhaseResolutionId &&
      terminal.resultIds?.includes(result.resultId)
      ? terminal.battleOutcomes?.find(battle => battle.battlefieldId === result.battlefieldId)
      : undefined;
    const opponents = new Set(settledBattle?.participantPlayerIds ?? result.battleParticipantIds);
    opponents.delete(ctx.controllerId);
    if (opponents.size > 0) executeResolutionEffects(s, ctx, [{ ...effects[0], amount: opponents.size }]);
    return;
  }
  if ((a.kind === 'optional_trigger' && a.activation.trigger === 'after_controller_wins_battle' && a.effects.length === 1 && isFixedControllerManaSetComponent(a.effects[0]!) && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length) || isResourceNumericDirectActionSemantic(a) || isResourceNumericTriggerSemantic(a) || isGameStartFixedControllerManaSetSemantic(a) || isDeploymentResourceRewardSemantic(a) || isBattleLossResourceTriggerSemantic(a) || isBattleLossServantRevealSemantic(a) || isSharedVictoryVpTriggerSemantic(a) || isOptionalBattleResultVpTriggerSemantic(a) || isOptionalBattleResultExtraVpTriggerSemantic(a) || isBattleEndSourceReturnSemantic(a) || isSourcePlayBasicAttackDrawTriggerSemantic(a)) {
    executeResolutionEffects(s, ctx, effects);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isMagicResistancePowerModifierSemantic(a, definition(s, ctx.sourceCardId)?.id)) {
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isGameStartRuleOverrideSemantic(a)) {
    for (const effect of effects) resolveEffect(s, ctx, effect);
    return;
  }
  if (isAnyLocationExceptWorkshopMovementSemantic(a)) {
    const pending = findPendingTarget(s, ctx, a, effects);
    if (pending) { runtime(s).pendingDecision = pending; return; }
    executeResolutionEffects(s, ctx, effects);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isPresenceConcealmentAssassinationCandidate(a)) {
    if (!isPresenceConcealmentAssassinationSemantic(a)) reject('resolution_failed', 'Unsupported Presence Concealment semantic shape');
  }
  if (isAnyLocationExceptWorkshopMovementCandidate(a)) reject('resolution_failed', 'Unsupported any-location-except-workshop movement semantic shape');
  if (isMagicResistancePowerModifierCandidate(a)) reject('resolution_failed', 'Unsupported magic-resistance power modifier semantic shape');
  if (isResourceNumericTriggerCandidate(a)) reject('resolution_failed', 'Unsupported trigger resource semantic shape');
  if (isGameStartFixedControllerManaSetCandidate(a)) reject('resolution_failed', 'Unsupported game-start fixed set-mana semantic shape');
  if (isSourcePlayBasicAttackDrawTriggerCandidate(a)) reject('resolution_failed', 'Unsupported source-play basic-attack draw trigger semantic shape');
  if (a.activation.trigger === 'after_player_deployed_to_battlefield' && supportsBattlefieldPlacement(definition(s,ctx.sourceCardId))) {
    const anchor=runtime(s).cardState[ctx.sourceCardId]?.boardLocationId;
    if (!anchor || !isBattlefield(s,anchor) || !ctx.event || ctx.event.locationId !== anchor || !active(s,ctx.sourceCardId)) reject('illegal_target','Field deployment trigger is no longer applicable');
    executeResolutionEffects(s,ctx,effects); return;
  }
  if (isDeploymentResourceRewardCandidate(a)) reject('resolution_failed', 'Unsupported deployment resource reward semantic shape');
  if (isBattleLossResourceTriggerCandidate(a)) reject('resolution_failed', 'Unsupported battle-loss resource semantic shape');
  if (isBattleLossUnpreventableVpTriggerCandidate(a)) reject('resolution_failed', 'Unsupported unpreventable battle-loss VP semantic shape');
  if (isBattleLossServantRevealCandidate(a)) reject('resolution_failed', 'Unsupported battle-loss servant reveal semantic shape');
  if (isSharedVictoryVpTriggerCandidate(a)) reject('resolution_failed', 'Unsupported shared-victory VP semantic shape');
  if (isOptionalBattleResultVpTriggerCandidate(a)) reject('resolution_failed', 'Unsupported optional battle-result VP semantic shape');
  if (isBattleEndSourceReturnCandidate(a)) reject('resolution_failed', 'Unsupported battle-end source-return semantic shape');
  if (isBattleEndMobilePlayersRewardCandidate(a)) reject('resolution_failed', 'Unsupported battle-end mobile-player reward semantic shape');
  if (isSameBattlefieldPrivateHandReturnInteractionCandidate(a)) {
    if (!isSameBattlefieldPrivateHandReturnInteractionSemantic(a)) reject('resolution_failed', 'Unsupported same-battlefield private hand-return interaction semantic shape');
    const playerTargetId = str(a.targets[0]?.id);
    if (!Object.prototype.hasOwnProperty.call(ctx.selections, playerTargetId)) {
      const pending = findPendingTarget(s, ctx, a, effects);
      if (!pending) reject('resolution_failed', 'Private hand inspection requires a player selection');
      runtime(s).pendingDecision = pending;
      return;
    }
    runtime(s).pendingDecision = createSameBattlefieldPrivateHandReturnInteraction(s, ctx, a);
    return;
  }
  if (!isOkitaSincerityFlag(a,definition(s,ctx.sourceCardId)?.id ?? '') && !neroFireRoute(s,ctx,a) && isPrivateOptionalHandPlayInteractionCandidate(a) && !isAcceptedSelectedHandPowerAbility(a)) {
    if (!isPrivateOptionalHandPlayInteractionSemantic(a)) reject('resolution_failed', 'Unsupported private optional hand-play interaction semantic shape');
    const interactionTargetId = str(a.targets[0]?.id);
    if (!Object.prototype.hasOwnProperty.call(ctx.selections, interactionTargetId)) {
      runtime(s).pendingDecision = createPrivateOptionalHandPlayInteraction(s, ctx, a, effects);
      return;
    }
  }
  if (isFixedControllerAdvanceDrawActionCandidate(a)) {
    if (!isFixedControllerAdvanceDrawActionSemantic(a)) reject('resolution_failed', 'Unsupported fixed controller advance-draw semantic shape');
    executeResolutionEffects(s, ctx, [...a.cost, ...effects]);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isCardZoneCoreDirectActionRouteCandidate(a)) {
    if (!isCardZoneCoreDirectActionSemantic(a)) reject('resolution_failed', 'Unsupported Card Zone result-binding semantic shape');
    const pending = findPendingTarget(s, ctx, a, effects);
    if (pending) { runtime(s).pendingDecision = pending; return; }
    executeResolutionEffects(s, ctx, effects);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isPlayActionRouteCandidate(a) || isOkitaSincerityFlag(a,definition(s,ctx.sourceCardId)?.id ?? '')) {
    const pending = findPendingTarget(s, ctx, a, effects);
    if (pending) { runtime(s).pendingDecision = pending; return; }
    executeResolutionEffects(s, ctx, effects);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isPlaySourceCardWithCostResponseRouteCandidate(a)) {
    const resolutionEffects = usesAcceptedFixedControllerManaCostComponent(a) ? [...a.cost, ...effects] : effects;
    executeResolutionEffects(s, ctx, resolutionEffects);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isActivateCardByIdTrigger(a)) {
    executeResolutionEffects(s, ctx, effects);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isCloseSourceCardOnPlayedTrigger(a)) {
    assertCloseSourceState(s, ctx.sourceCardId, ctx.controllerId);
    executeResolutionEffects(s, ctx, effects);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isAddToAttackRouteCandidate(a)) {
    const pending = findPendingTarget(s, ctx, a, effects);
    if (pending) { runtime(s).pendingDecision = pending; return; }
    executeResolutionEffects(s, ctx, effects);
    installOngoing(s, ctx, a);
    cleanupOngoing(s);
    return;
  }
  if (isSetupCreateToSkillSemantic(a)) {
    const priorIds = new Set(s.cards.map(card => card.instanceId));
    executeResolutionEffects(s, ctx, effects);
    for (const created of s.cards.filter(card => !priorIds.has(card.instanceId) && card.zone === 'skill')) {
      emitSkillZoneEntry(s, created.instanceId);
    }
    return;
  }
  if ((a.activation.trigger !== 'on_card_enters_skill_zone' && isSetupCreateToSkillCandidate(a))) reject('resolution_failed', 'Unsupported setup create-to-skill semantic shape.');
  if (isPlayActionStructuralCandidate(a)) reject('resolution_failed', 'Unsupported play action semantic shape.');
  if (isPlaySourceCardWithCostResponseStructuralCandidate(a)) reject('resolution_failed', 'Unsupported source-card response play semantic shape.');
  if (isAddToAttackStructuralCandidate(a)) reject('resolution_failed', 'Unsupported add-to-attack semantic shape.');
  if (a.id === ISKANDAR_REPLACE && effects.length === 1 && effects[0]?.type === 'replace_location_event_from_deck') {
    // Use private slot identifiers, not the generic event target tokens that embed card identities.
    resolveEffect(s,ctx,effects[0]);
    return;
  }
  const pending = findPendingTarget(s, ctx, a, effects);
  if (pending) { runtime(s).pendingDecision = pending; return; }
  if (effects[0]?.type === 'exchange_cards_to_hands' && !applyResolutionSnapshots(s,ctx,a))
    reject('illegal_target','Both exchange cards must still be eligible');
  for (let i = 0; i < effects.length; i++) {
    const nextPending = findPendingTarget(s, ctx, a, effects.slice(i));
    if (nextPending) { runtime(s).pendingDecision = nextPending; return; }
    const effect = effects[i]!;
    if (effect.type === 'branch') {
      const branches = nodes(effect.branches);
      const selectedIndex = branches.findIndex(branch => branch.else !== undefined || condition(s, ctx, node(branch.if)));
      const branch = branches[selectedIndex];
      (ctx.branchTrace ??= []).push({ branchSignature: JSON.stringify(effect), selectedIndex });
      executeEffects(s, ctx, [...(branch ? nodes(branch.then ?? branch.else) : []), ...effects.slice(i + 1)]);
      return;
    }
    if (effect.type === 'draw_cards') {
      const count = numeric(s, ctx, effect.count);
      if (!Number.isSafeInteger(count) || count < 0) reject('invalid_count', 'Invalid draw count');
      if (effect.targetRef) {
        const ref = str(effect.targetRef);
        const targetIds = resolveDrawTargetPlayerIds(s, ctx, a, effect, ref);
        for (let idx = 0; idx < targetIds.length; idx++) {
          const targetId = targetIds[idx]!;
          if (player(s, targetId).status !== 'active' || isProtectedFromThisSkillUse(ctx,targetId)) continue;
          const remainingTargets = targetIds.slice(idx + 1);
          const nextCtx: EffectContext = {
            ...ctx,
            selections: { ...ctx.selections, [ref]: remainingTargets },
          };
          const nextRemaining = remainingTargets.length ? [effect, ...effects.slice(i + 1)] : effects.slice(i + 1);
          if (drawCardsWithAutomaticRecycle(s, nextCtx, count, nextRemaining, undefined, targetId)) return;
        }
      } else {
        if (drawCardsWithAutomaticRecycle(s, ctx, count, effects.slice(i + 1))) return;
      }
      continue;
    }
    const targetRef = str(effect.target) || str(effect.targetRef);
    const target = a.targets.find(entry => entry.id === targetRef);
    if (target?.type === 'player' && target.selection === 'all') {
      const choices = candidates(s, ctx, target);
      const count = node(target.count);
      if (choices.length < Number(count.min ?? 1)) reject('no_legal_target', 'No legal target remains');
      if (choices.length > Number(count.max ?? 1)) reject('invalid_count', 'All-player targets exceed the declared bound');
      ctx.selections[targetRef] = choices;
    }
    // This is only the existing selected-card primitive in a committed, top-level
    // phase action; branches or specialized adapters need their own tested boundary.
    const committedPlayIndex=a.effects.length+a.creates.length-(effects.length-i);
    if (effect.type==='play_selected_cards' && committedPlayIndex>=0 && committedPlayIndex<a.effects.length &&
        exactRestoreValue(effect,a.effects[committedPlayIndex]) && a.kind==='phase_action' && !ctx.event && !ctx.branchTrace && hasCommittedGuardedSkill(s,ctx) &&
        !runtime(s).pendingCurseGuardParent &&
        exactRestoreValue(effects.slice(i+1),[...a.effects.slice(committedPlayIndex+1),...a.creates])) {
      playSelectedAbilityCards(s,ctx,effect,true);
      const r=runtime(s);
      if (r.pendingDecision?.skillUseGuard || r.pendingCurseGuardResume || r.pendingCurseGuardPlayQueue) {
        r.pendingCurseGuardParent={round:s.round.roundNumber,context:structuredClone(ctx),playIndex:committedPlayIndex};
        return;
      }
    } else resolveEffect(s, ctx, effect);
  }
  installOngoing(s, ctx, a);
  cleanupOngoing(s);
}
/** Server-only execution after discovery/trigger validation. Never accept an effect or context from the client. */
function preflightFaceUpSelectedCount(a: AuthoringAbility, ctx: EffectContext, targetRef: string): number {
  if (Object.prototype.hasOwnProperty.call(ctx.selections, targetRef)) return (ctx.selections[targetRef] ?? []).length;
  const target = a.targets.find(candidate => candidate.id === targetRef);
  if (!target) return 0;
  const min = Number(node(target.count).min ?? 1);
  return Number.isSafeInteger(min) && min > 0 ? min : 0;
}

function countPreflightFaceUpEffectPlays(s: GameState, ctx: EffectContext, a: AuthoringAbility, effects: RuleNode[]): number {
  let additionalFaceUpCards = 0;
  for (const effect of effects) {
    if (effect.type === 'play_source_card' && effect.face !== 'face_down') {
      additionalFaceUpCards += 1;
      continue;
    }
    if (effect.type === 'play_card_group' && isApprovedAdvanceGroupEffect(effect)) {
      additionalFaceUpCards += 2;
      continue;
    }
    if (effect.type === 'play_selected_cards' && effect.face !== 'face_down') {
      additionalFaceUpCards += preflightFaceUpSelectedCount(a, ctx, str(effect.target));
      continue;
    }
    if (effect.type === 'branch') {
      // Non-play branches may depend on transaction results that do not yet exist.
      if (!hasPotentialFaceUpEffectPlay([effect])) continue;
      const branch = nodes(effect.branches).find(b => b.else !== undefined || condition(s, ctx, node(b.if)));
      if (branch) additionalFaceUpCards += countPreflightFaceUpEffectPlays(s, ctx, a, nodes(branch.then ?? branch.else));
    }
  }
  return additionalFaceUpCards;
}

function guaranteedPreflightFaceUpEffectPlays(s: GameState, ctx: EffectContext, a: AuthoringAbility, effects: RuleNode[]): number {
  const unresolvedChoice = a.targets.find(target => target.type === 'choice' &&
    !Object.prototype.hasOwnProperty.call(ctx.selections, str(target.id)));
  if (!unresolvedChoice) return countPreflightFaceUpEffectPlays(s, ctx, a, effects);

  const choiceCount = node(unresolvedChoice.count);
  const min = Number(choiceCount.min ?? 1); const max = Number(choiceCount.max ?? 1);
  if (min !== 1 || max !== 1) return 0;
  const options = candidates(s, ctx, unresolvedChoice);
  if (!options.length) return 0;

  let guaranteed = Number.POSITIVE_INFINITY;
  for (const option of options) {
    const choiceContext = structuredClone(ctx);
    choiceContext.selections[str(unresolvedChoice.id)] = [option];
    guaranteed = Math.min(guaranteed, guaranteedPreflightFaceUpEffectPlays(s, choiceContext, a, effects));
  }
  return Number.isFinite(guaranteed) ? guaranteed : 0;
}

function faceUpEffectPlayLimitReached(s: GameState, ctx: EffectContext, a: AuthoringAbility): boolean {
  const additionalFaceUpCards = guaranteedPreflightFaceUpEffectPlays(s, ctx, a, [...a.effects, ...a.creates]);
  return additionalFaceUpCards > 0 && faceUpCardPlayLimitReached(s, ctx.controllerId, additionalFaceUpCards);
}

function preflightFaceUpEffectPlays(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  if (faceUpEffectPlayLimitReached(s, ctx, a)) {
    reject('face_up_card_play_limit_reached', 'Face-up card play limit reached for this round');
  }
}

function hasPotentialFaceUpEffectPlay(effects: RuleNode[]): boolean {
  for (const effect of effects) {
    if ((['play_source_card', 'play_selected_cards', 'play_card_group', 'play_revealed_card'].includes(str(effect.type))) && effect.face !== 'face_down') return true;
    if (effect.type !== 'branch') continue;
    for (const branch of nodes(effect.branches)) {
      if (hasPotentialFaceUpEffectPlay([...nodes(branch.then), ...nodes(branch.else)])) return true;
    }
  }
  return false;
}

function preflightFaceUpEffectPlaysAfterPreEffectMutations(
  s: GameState,
  ctx: EffectContext,
  a: AuthoringAbility,
  manaCost: number,
  fixedControllerManaCost: boolean,
  names: string[],
  limitType: string,
): void {
  if (!hasPotentialFaceUpEffectPlay([...a.effects, ...a.creates])) return;
  const preview = structuredClone(s);
  const previewPlayer = player(preview, ctx.controllerId);
  previewPlayer.mana -= manaCost;
  if (fixedControllerManaCost && isAddToAttackRouteCandidate(a)) executeFixedControllerManaCost(preview, ctx, a);
  if (names.length) runtime(preview).calculations.push({ controllerId: previewPlayer.id, lines: names.map(name => ({ label: name, value: ctx.variables[name]! })) });
  for (const cost of a.cost.filter(c => c.type === 'move_source_card')) moveCard(preview, ctx.sourceCardId, str(node(cost.to).zone));
  if (a.visibility.revealTiming === 'on_use_declared') reveal(preview, previewPlayer.id, { suppressTriggers: true });
  if (!isRulerSealUseSemantic(a) && !isCommandSpellCard(preview, ctx.sourceCardId) && classifyAbilityInteraction(a).kind === 'phase_activation') {
    runtime(preview).usedAbilities[`${ctx.sourceCardId}:${a.id}`] = preview.round.roundNumber;
    const phaseActionKey = `phase_action:${preview.round.roundNumber}:${ctx.sourceCardId}:${a.id}`;
    runtime(preview).abilityUsage[phaseActionKey] = (runtime(preview).abilityUsage[phaseActionKey] ?? 0) + 1;
  }
  if (limitType === 'per_game' || limitType === 'per_round') {
    const usageKey = abilityUsageKey(preview, ctx.sourceCardId, a, limitType);
    runtime(preview).abilityUsage[usageKey] = (runtime(preview).abilityUsage[usageKey] ?? 0) + 1;
  }
  installOngoing(preview, ctx, a);
  preflightFaceUpEffectPlays(preview, ctx, a);
}
export function executeAbility(s: GameState, ctx: EffectContext, livePhaseCommand = false): void {
  const a = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
  if (!hasPotentialFaceUpEffectPlay([...a.effects, ...a.creates])) {
    executeAbilityMutable(s, ctx, livePhaseCommand);
    return;
  }
  const transactional = structuredClone(s);
  copyBattlefieldAttackOfferServerAuthority(s, transactional);
  copyBattleCloseDrawPlayServerAuthority(s, transactional);
  const duringRoundEndDispatch = roundEndDispatchInProgress.has(s);
  if (duringRoundEndDispatch) roundEndDispatchInProgress.add(transactional);
  try {
    executeAbilityMutable(transactional, ctx, livePhaseCommand);
    Object.assign(s, transactional);
    copyBattlefieldAttackOfferServerAuthority(transactional, s);
    copyBattleCloseDrawPlayServerAuthority(transactional, s);
  } finally {
    if (duringRoundEndDispatch) roundEndDispatchInProgress.delete(transactional);
  }
}

function canUseNitocrisMagic(s:GameState,sourceId:string,a:AuthoringAbility,actor:string):boolean {
 const physical=card(s,sourceId),controller=player(s,actor);
 return physical.definitionId===NITO_MAGIC_CARD && physical.zone==='attack_area' &&
   physical.controllerPlayerId===actor && physical.ownerPlayerId===actor && controller.status==='active' &&
   active(s,sourceId) && controller.seat===s.round.prioritySeat && phase(s)==='action' &&
   !runtime(s).preventEffects && exactNitocrisMagic(a);
}
function legalNitocrisSkyImmunity(s:GameState,sourceId:string,a:AuthoringAbility,controllerId:string):boolean {
  const physical=card(s,sourceId),controller=player(s,controllerId);
  return physical.definitionId===NITOCRIS_SKY_CARD && physical.controllerPlayerId===controllerId &&
    physical.zone==='attack_area' && active(s,sourceId) && controller.status==='active' &&
    controller.seat===s.round.prioritySeat && phase(s)==='combat' && !runtime(s).preventEffects &&
    isExactNitocrisSkyAbility(a);
}
function morganAvalonPaymentOptions(s:GameState,d:PendingDecision) {
  const ctx=d.context;
  if(d.target.id!==MORGAN_AVALON_PAYMENT || ctx.abilityId!==MORGAN_AVALON_ABILITY ||
      d.controllerId!==ctx.controllerId || d.interaction || ctx.event || ctx.eventSource || ctx.bindings ||
      ctx.snapshotApplied || ctx.sourceCloseApplied || ctx.branchTrace || Object.keys(ctx.variables).length ||
      Object.keys(ctx.selections).length || d.remainingEffects.length || d.min!==1 || d.max!==1 ||
      !/^morgan-avalon-payment-\d+$/.test(d.id)) return;
  const a=availableCardAbilities(s,ctx.sourceCardId).find(a=>a.id===MORGAN_AVALON_ABILITY);
  const quote=a&&morganAvalonSealQuote(s,ctx.controllerId,ctx.sourceCardId,a);
  if(!quote?.ruler.length || !exactRestoreValue(d.target,morganAvalonPaymentTarget(s,quote))) return;
  const choices=[...(quote.ordinary>0?[MORGAN_ORDINARY_SEAL]:[]),...quote.ruler.map(b=>b.id)];
  return exactRestoreValue(d.candidates,choices)?quote:undefined;
}

function settleMorganAvalonPayment(s:GameState,ctx:EffectContext,payment:number|RulerSealBinding):void {
  if(typeof payment==='number') (player(s,ctx.controllerId) as {commandSpells?:number}).commandSpells=payment-1;
  else { payment.spent=true; payment.spentRound=s.round.roundNumber; }
  recordMorganAvalonPayment(s,ctx.controllerId,ctx.sourceCardId,payment);
  recordCardExposure(s,ctx.sourceCardId,'public',[],true);
  for(const c of s.cards.filter(c=>c.controllerPlayerId===ctx.controllerId)) applyMorganAvalonAttackAttributes(s,c.instanceId);
  if(payment===1) processEvent(s,{id:nextId(s,'morgan-avalon-last-seal'),type:'after_controller_loses_all_command_seals',playerId:ctx.controllerId});
}

function chooseMorganAvalonPayment(s:GameState,d:PendingDecision,selected:string[]):void {
  const quote=morganAvalonPaymentOptions(s,d);
  if(!quote||!Array.isArray(selected)||selected.length!==1||!d.candidates.includes(selected[0]!))
    reject('illegal_target','Select exactly one available seal for Morgan');
  const payment=selected[0]===MORGAN_ORDINARY_SEAL?quote.ordinary:quote.ruler.find(b=>b.id===selected[0]);
  if(payment===undefined || payment===0) reject('illegal_target','The selected seal is unavailable');
  delete runtime(s).pendingDecision;
  settleMorganAvalonPayment(s,d.context,payment);
}




function nitocrisRestorationPending(s: GameState, d: PendingDecision) {
  const ctx = d.context;
  if (ctx.abilityId !== NITO_RESTORE_ABILITY || d.controllerId !== ctx.controllerId ||
      ctx.event || ctx.eventSource || d.interaction || ctx.bindings || ctx.snapshotApplied ||
      ctx.sourceCloseApplied || ctx.branchTrace || Object.keys(ctx.variables).length ||
      Object.keys(ctx.selections).length || d.remainingEffects.length || d.min !== 0 ||
      !/^nitocris-buried-events-\d+$/.test(d.id)) return;
  const a = availableCardAbilities(s, ctx.sourceCardId).find(a => a.id === NITO_RESTORE_ABILITY);
  const quote = a && nitocrisRestorationRows(s, ctx.sourceCardId, ctx.controllerId, a);
  return quote && d.max === quote.candidates.length && exactRestoreValue(d.target, quote.target) &&
    exactRestoreValue(d.candidates, quote.candidates.map(row => row.physicalId)) ? quote : undefined;
}

function finishNitocrisRestoration(s: GameState, d: PendingDecision, selected: string[]): void {
  const quote = nitocrisRestorationPending(s, d);
  if (!quote || !Array.isArray(selected) || new Set(selected).size !== selected.length ||
      selected.length > d.max || selected.some(id => !d.candidates.includes(id)))
    reject('illegal_target', 'Select only distinct currently buried events');
  const chosen = new Set(selected);
  const rows = quote.candidates.filter(row => chosen.has(row.physicalId));
  const ctx = d.context;
  const r = runtime(s);
  delete r.pendingDecision;
  r.usedAbilities[ctx.sourceCardId + ':' + NITO_RESTORE_ABILITY] = s.round.roundNumber;
  nitocrisMode(s).nitocrisBuriedEvents = nitocrisMode(s).nitocrisBuriedEvents!.filter(row => !chosen.has(row.physicalId));
  const amount = rows.reduce((sum, row) => sum + row.printedVp, 0);
  for (const row of rows) {
    s.eventPlacements.push({ ...structuredClone(row.placement), locationId: quote.battlefield });
    r.events.push({ type: 'nitocris_buried_event_restored', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId,
      abilityId: ctx.abilityId, battlefieldId: quote.battlefield,
      details: { eventCardId: row.placement.eventCardId, physicalId: row.physicalId, printedVp: String(row.printedVp) } });
  }
  if (amount) installCreatedPowerModifier(s, ctx, { type: 'create_modifier', modifier: {
     type: 'power_bonus', operation: 'add', aggregate: 'total', amount,
     scope: { subject: 'controller' }, duration: 'this_round',
  } });
}

function executeAbilityMutable(s: GameState, ctx: EffectContext, livePhaseCommand: boolean): void {
  const a = abilityDefinition(s, ctx.sourceCardId, ctx.abilityId);
  if (a.id===MORDRED_HELM_PLAY || a.effects.some(effect=>effect.type===MORDRED_HELM_EFFECT)) {
    if (!isMordredHelmPlay(a,card(s,ctx.sourceCardId).definitionId)) reject('unsupported','Invalid Mordred helm ability');
    stageMordredHelmDecision(s,ctx);
    return;
  }
  if (a.id===MORGAN_AVALON_ABILITY) {
    const quote=ctx.event?undefined:morganAvalonSealQuote(s,ctx.controllerId,ctx.sourceCardId,a);
    if(!quote||Object.keys(ctx.variables).length||Object.keys(ctx.selections).length)
      reject('illegal_action','Morgan requires one eligible seal during her own Advance phase');
    if(!quote.ruler.length) { settleMorganAvalonPayment(s,ctx,quote.ordinary); return; }
    const r=runtime(s);
    if(r.pendingDecision) reject('pending_resolution','Resolve the current choice first');
    r.pendingDecision={id:nextId(s,MORGAN_AVALON_PAYMENT),controllerId:ctx.controllerId,
      target:morganAvalonPaymentTarget(s,quote),candidates:[...(quote.ordinary>0?[MORGAN_ORDINARY_SEAL]:[]),...quote.ruler.map(b=>b.id)],
      min:1,max:1,context:structuredClone(ctx),remainingEffects:[]};
    return;
  }
  if (a.id === NITO_MAGIC_ABILITY && !canUseNitocrisMagic(s,ctx.sourceCardId,a,ctx.controllerId)) reject('illegal_action','Nitocris cannot use Egyptian Magic now');
  if (a.id === NITOCRIS_SKY_ABILITY && !legalNitocrisSkyImmunity(s,ctx.sourceCardId,a,ctx.controllerId))
    reject('illegal_action','Nitocris cannot use this Combat ability now');
  if (sasakiSilenceDenies(s, ctx.controllerId, ctx.sourceCardId, a))
    reject('ability_forbidden_by_sasaki', 'A same-battlefield opponent has sealed action and battle abilities with Sasaki');
  if (a.id === SASAKI_SILENCE_ABILITY && (!isSasakiSilenceAbility(a) || !sasakiSilenceSource(s, ctx.sourceCardId, ctx.controllerId)))
    reject('invalid_source', 'Declaring Sasaki silence requires the active face-up Second Blade');
  if (a.id===NITO_RESTORE_ABILITY) {
    const quote=!ctx.event && nitocrisRestorationRows(s,ctx.sourceCardId,ctx.controllerId,a);
    const r=runtime(s);
    if (!quote || r.pendingDecision || Object.keys(ctx.variables).length || Object.keys(ctx.selections).length)
      reject('illegal_action','No eligible buried events in this Action window');
    r.pendingDecision={id:nextId(s,NITO_RESTORE_TARGET),controllerId:ctx.controllerId,target:quote.target,
      candidates:quote.candidates.map(row=>row.physicalId),min:0,max:quote.candidates.length,
      context:structuredClone(ctx),remainingEffects:[]};
    return;
  }
  if (isCommanderResidueId(a.id)) {
    const source = card(s, ctx.sourceCardId);
    if (!canUseCommanderResidue(s, source, a, ctx.controllerId) || player(s, ctx.controllerId).seat !== s.round.prioritySeat)
      reject('illegal_action', 'Commander has no legal unique residual action');
    installOngoing(s, ctx, a);
    runtime(s).abilityUsage[commanderResidueUsedKey(s, ctx.controllerId)] = 1;
    runtime(s).events.push({type:'commander_temporary_residual',playerId:ctx.controllerId,sourceCardId:source.instanceId,abilityId:a.id});
    return;
  }
  if (a.id === ORTLINDE_ACTION && (!isOrtlindeManaAbility(a) || runtime(s).preventEffects ||
      s.round.activePhase !== 'action' || !isOrtlindeManaSource(s, card(s, ctx.sourceCardId), ctx.controllerId) ||
      player(s, ctx.controllerId).seat !== s.round.prioritySeat)) reject('illegal_action', 'Ortlinde has no legal action window');
  if (containsDeckRecycleReplayGrowthPrivilegedNode(a) && !isAcceptedDeckRecycleReplayGrowthAbility(a)) {
    reject('resolution_failed', 'Unsupported deck recycle/replay/growth semantic shape');
  }
  if (containsManaTransactionPrivilegedNode(a) && !isAcceptedManaTransactionAbility(a)) reject('unsupported', 'Invalid mana transaction ability');
  if (a.execution.mode !== 'automatic') reject(a.execution.mode, 'Ability requires an adapter or host ruling');
  if ((a.activation.trigger !== 'on_card_enters_skill_zone' && isSetupCreateToSkillCandidate(a)) && !isSetupCreateToSkillSemantic(a)) {
    reject('resolution_failed', 'Unsupported setup create-to-skill semantic shape.');
  }
  if (isResultBindingProductionBridgeRouteCandidate(a) && !isResultBindingProductionBridgeSemantic(a)) {
    reject('resolution_failed', 'Unsupported result-binding production bridge semantic shape.');
  }
  if (isRulerSealBindingCandidate(a) && !isRulerSealBindingSemantic(a)) reject('resolution_failed', 'Unsupported Ruler seal binding semantic shape');
  if (isRulerSealUseCandidate(a) && !isRulerSealUseSemantic(a)) reject('resolution_failed', 'Unsupported Ruler seal use semantic shape');
  if (isOuterGodLifeAbilityCandidate(a) && !isOuterGodLifeAbilitySemantic(a)) reject('resolution_failed', 'Unsupported Outer-God-Life relational semantic shape');
  if (hasControllerMasterSkillDefinitionReturnCandidate(a)) reject('resolution_failed', 'Definition-return component requires an independently accepted parent route');
  if (isFixedControllerAdvanceDrawActionCandidate(a) && !isFixedControllerAdvanceDrawActionSemantic(a)) {
    reject('resolution_failed', 'Unsupported fixed controller advance-draw semantic shape');
  }
  if (isAnyLocationExceptWorkshopMovementCandidate(a) && !isAnyLocationExceptWorkshopMovementSemantic(a)) {
    reject('resolution_failed', 'Unsupported any-location-except-workshop movement semantic shape');
  }
  if (isMagicResistancePowerModifierCandidate(a) && !isMagicResistancePowerModifierSemantic(a, definition(s, ctx.sourceCardId)?.id)) {
    reject('resolution_failed', 'Unsupported magic-resistance power modifier semantic shape');
  }
  if (isPresenceConcealmentAssassinationCandidate(a) && !isPresenceConcealmentAssassinationSemantic(a)) {
    reject('resolution_failed', 'Unsupported Presence Concealment semantic shape');
  }
  if (isPreBattleDefeatCandidate(a) && !isAcceptedPreBattleDefeatAbility(a, 'compiled')) {
    reject('resolution_failed', 'Unsupported pre-battle defeat semantic shape');
  }
  if (isBattleLossVpWinnerRewardCandidate(a) && !isAcceptedBattleLossVpWinnerRewardAbility(a, 'compiled')) {
    reject('resolution_failed', 'Unsupported battle-loss VP winner-reward semantic shape');
  }
  if (isControllerDefeatedVpRewardCandidate(a) && !isAcceptedControllerDefeatedVpRewardAbility(a, 'compiled')) {
    reject('resolution_failed', 'Unsupported controller-defeated VP reward semantic shape');
  }
  if (isCombatOpponentPowerVpRewardCandidate(a) && !isAcceptedCombatOpponentPowerVpRewardAbility(a, 'compiled')) {
    reject('resolution_failed', 'Unsupported frozen combat-opponent power VP reward semantic shape');
  }
  if (isOpponentCloseToOneCandidate(a) && !isAcceptedOpponentCloseToOneAbility(a, 'compiled')) {
    reject('resolution_failed', 'Unsupported opponent close-to-one interaction semantic shape');
  }
  if (selectsAttackToClose(a) && !canActivate(s, ctx.sourceCardId, a)) {
    reject('illegal_action', 'Closing one attack requires an active source and a sole opponent with an eligible attack');
  }
  if (isAcceptedCombatOpponentPowerVpRewardAbility(a, 'compiled')) {
    stageCombatOpponentPowerVpReward(s, ctx, a);
    return;
  }
  if (isAcceptedPreBattleDefeatAbility(a, 'compiled')) {
    const controller = player(s, ctx.controllerId);
    if (controller.status !== 'active' || !isBattlefield(s, controller.locationId)) {
      reject('invalid_state', 'Pre-battle defeat requires an active controller at a battlefield');
    }
  }
  if (isGameStartRuleOverrideCandidate(a) && !isGameStartRuleOverrideSemantic(a)) {
    reject('resolution_failed', 'Unsupported persistent RuleOverride semantic shape');
  }
  if (isGameStartFixedControllerManaSetCandidate(a) && !isGameStartFixedControllerManaSetSemantic(a)) {
    reject('resolution_failed', 'Unsupported game-start fixed set-mana semantic shape');
  }
  if (isGameStartPlayerStatusAssignmentCandidate(a)) {
    if (!assignGameStartPlayerStatuses(s, ctx.controllerId, a)) {
      reject('resolution_failed', 'Unsupported game-start player-status assignment semantic shape or target topology');
    }
    return;
  }
  if (isGameStartSkillProvisioningCandidate(a)) {
    provisionGameStartSkillCards(s, ctx, a);
    return;
  }
  if (isAlterEgoTransformCandidate(a)) {
    if (!isAlterEgoTransformSemantic(a)) reject('resolution_failed', 'Unsupported Alter Ego transform semantic shape');
    resolveAlterEgoTransformResponse(s, ctx, a);
    return;
  }
  if (isBattleLossStateTransformCandidate(a)) {
    if (!isBattleLossStateTransformSemantic(a)) reject('resolution_failed', 'Unsupported battle-loss state-transform semantic shape');
    settleBattleLossStateTransform(s, ctx);
    return;
  }
  if (isUniqueWinCreateCardTriggerCandidate(a)) {
    if (!isUniqueWinCreateCardTriggerSemantic(a)) reject('resolution_failed', 'Unsupported unique win create-card semantic shape');
    const source = card(s, ctx.sourceCardId);
    if (source.zone !== 'hand' || source.ownerPlayerId !== ctx.controllerId || source.controllerPlayerId !== ctx.controllerId) {
      reject('invalid_cost', 'Unique win create-card source must remain in the controller hand');
    }
    const fromZone = source.zone;
    moveCard(s, ctx.sourceCardId, 'removed_from_game');
    runtime(s).events.push({
      type: 'source_card_removed_from_game', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId,
      abilityId: ctx.abilityId, cardInstanceId: ctx.sourceCardId, fromZone, toZone: 'removed_from_game', movedCount: 1,
    });
    const create = a.creates[0]!;
    const createdCardId = nextId(s, 'created');
    s.cards.push({
      instanceId: createdCardId, definitionId: str(create.cardId), ownerPlayerId: ctx.controllerId, controllerPlayerId: ctx.controllerId,
      zone: 'deck', visibility: { scope: 'owner_only', ownerPlayerId: ctx.controllerId }, generatedBy: ctx.sourceCardId,
    });
    runtime(s).events.push({
      type: 'card_created', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
      cardInstanceId: createdCardId, toZone: 'deck', movedCount: 1,
    });
    shuffle(s, ctx.controllerId);
    runtime(s).events.push({
      type: 'deck_shuffled', playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId, abilityId: ctx.abilityId,
    });
    return;
  }
  if (isCardZoneCoreDirectActionRouteCandidate(a) || isFixedControllerAdvanceDrawActionSemantic(a) || isAnyLocationExceptWorkshopMovementSemantic(a) || isPlayActionRouteCandidate(a) || isPlaySourceCardWithCostResponseStructuralCandidate(a) || isAddToAttackRouteCandidate(a) || isActivateCardByIdTrigger(a) || isCloseSourceCardOnPlayedTrigger(a) || isResultBindingProductionBridgeRouteCandidate(a)) {
    try {
      const targetZones = resolutionTargetZones(a.targets);
      normalizeResolutionDataFlowNodes([...a.effects, ...a.creates], `cards.${ctx.sourceCardId}.abilities.${ctx.abilityId}.effects`, targetZones);
    } catch (error) {
      if (error instanceof DataFlowValidationError) reject('resolution_failed', error.message);
      throw error;
    }
  }
  if (isAddToAttackRouteCandidate(a)) assertAddToAttackSupportAvailable(s, ctx, a);
  preflightFaceUpEffectPlays(s, ctx, a);
  const p = player(s, ctx.controllerId); let manaCost = 0;
  const fixedControllerManaCost = usesAcceptedFixedControllerManaCostComponent(a);

  // Check usage limits
  const limitType = str(a.limit?.type);
  if ((limitType === 'per_game' || limitType === 'per_round') && abilityLimitReached(s, ctx.sourceCardId, a)) {
    reject('ability_limit_reached', 'Ability has been used the maximum number of times this game');
  }

  const names = a.cost.filter(c => c.type === 'pay_mana').map(c => str(node(c.amount).var)).filter(Boolean);
  if (Object.keys(ctx.variables).some(name => !names.includes(name))) reject('invalid_variable', 'Unexpected variable');
  for (const cost of a.cost) {
    if (cost.type === 'pay_mana' && fixedControllerManaCost) {
      continue;
    }
    if (cost.type === 'pay_mana') {
      const value = abilityManaCost(s, ctx, cost);
      if (!Number.isSafeInteger(value) || value < 0 || value > p.mana) reject('invalid_cost', 'Variable cost must be an integer within available mana');
      for (const c of nodes(node(cost.amount).constraints)) {
        if (c.type === 'integer' && (value < Number(c.min ?? 0) || (c.max !== undefined && value > Number(c.max)))) reject('invalid_cost', 'Variable outside allowed range');
        if (c.type === 'lte' && !condition(s, ctx, c)) reject('invalid_cost', 'Variable exceeds available mana');
      }
      manaCost += value;
    } else if (cost.type === 'transfer_vp_to_owner') {
      if (!exactVpTransferPlan(s, ctx, cost)) reject('invalid_cost', 'Cannot pay exact VP transfer cost');
    } else if (cost.type === 'move_source_card') {
      if (card(s, ctx.sourceCardId).zone !== node(cost.from).zone) reject('invalid_cost', 'Source is not in required zone');
    } else reject('unsupported', 'Unsupported ability cost');
  }
  if (manaCost > p.mana) reject('insufficient_mana', 'Insufficient mana');
  if (fixedControllerManaCost && isFixedControllerAdvanceDrawActionSemantic(a) &&
    !hasAvailableManaForFixedCosts(s, ctx, a)) reject('insufficient_mana', 'Insufficient mana');
  preflightFaceUpEffectPlaysAfterPreEffectMutations(s, ctx, a, manaCost, fixedControllerManaCost, names, limitType);
  for (const cost of a.cost.filter(c => c.type === 'transfer_vp_to_owner')) {
    const plan = exactVpTransferPlan(s, ctx, cost);
    if (!plan) reject('invalid_cost', 'Exact VP cost changed before commit');
    p.vp -= plan.amount;
    player(s, plan.recipientId).vp += plan.amount;
  }
  spendMana(s, p.id, manaCost);
  if (fixedControllerManaCost && isAddToAttackRouteCandidate(a)) executeFixedControllerManaCost(s, ctx, a);
  if (names.length) runtime(s).calculations.push({ controllerId: p.id, lines: names.map(name => ({ label: name, value: ctx.variables[name]! })) });
  for (const cost of a.cost.filter(c => c.type === 'move_source_card')) moveCard(s, ctx.sourceCardId, str(node(cost.to).zone));
  if (a.visibility.revealTiming === 'on_use_declared') reveal(s, p.id);
  if (!isRulerSealUseSemantic(a) && !isCommandSpellCard(s, ctx.sourceCardId) && classifyAbilityInteraction(a).kind === 'phase_activation') {
    runtime(s).usedAbilities[phaseAbilityUseKey(s, ctx.sourceCardId, a.id)] = s.round.roundNumber;
    const phaseActionKey = `phase_action:${s.round.roundNumber}:${ctx.sourceCardId}:${a.id}`;
    runtime(s).abilityUsage[phaseActionKey] = (runtime(s).abilityUsage[phaseActionKey] ?? 0) + 1;
  }

  // Update usage count
  if (limitType === 'per_game' || limitType === 'per_round') {
    const usageKey = abilityUsageKey(s, ctx.sourceCardId, a, limitType);
    runtime(s).abilityUsage[usageKey] = (runtime(s).abilityUsage[usageKey] ?? 0) + 1;
  }

  if (livePhaseCommand && isGuardableDirectSkill(s,ctx,a) && startCurseGuardForCommittedUse(s,ctx)) return;
  finishCommittedAbility(s,ctx,a);
}

function finishCommittedAbility(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  installOngoing(s, ctx, a);
  executeEffects(s, ctx, [...a.effects, ...a.creates]);
  if (!runtime(s).pendingDecision && isClosedTemporarySource(s, ctx.sourceCardId)) {
    dissolveTemporaryAttacks(s, { expireAtRoundEnd: false });
  }
}

function stageDelayedActivation(s: GameState, trigger: TriggeredAbility, ability: AuthoringAbility, event: AbilityEvent): void {
  if (event.playerId !== trigger.controllerId || event.lossOrdinal !== 1 || !event.battlefieldId) {
    reject('invalid_event', 'First-loss activation requires authoritative battle identity and first-loss ordinal');
  }
  const effect = ability.effects[0]!;
  const pending = runtime(s).pendingDelayedActivations ??= [];
  if (pending.some((entry) =>
    entry.sourceCardId === trigger.cardInstanceId &&
    entry.abilityId === trigger.abilityId &&
    entry.round === s.round.roundNumber)) return;
  pending.push({
    controllerId: trigger.controllerId,
    sourceCardId: trigger.cardInstanceId,
    abilityId: trigger.abilityId,
    definitionId: str(effect.definitionId),
    triggerEventId: event.id,
    round: s.round.roundNumber,
  });
}

function consumeDelayedActivations(s: GameState, event: AbilityEvent): void {
  const r = runtime(s);
  const pending = r.pendingDelayedActivations ?? [];
  const due = pending.filter((entry) => entry.round === s.round.roundNumber);
  if (due.length === 0) return;
  r.pendingDelayedActivations = pending.filter((entry) => entry.round !== s.round.roundNumber);
  for (const entry of due) {
    const source = card(s, entry.sourceCardId);
    if (source.controllerPlayerId !== entry.controllerId) reject('resolution_failed', 'Delayed activation source controller changed before round end');
    const ability = abilityDefinition(s, entry.sourceCardId, entry.abilityId);
    if (!isActivateCardByIdTrigger(ability) || str(ability.effects[0]?.definitionId) !== entry.definitionId) {
      reject('resolution_failed', 'Delayed activation semantic contract changed before round end');
    }
    executeAbility(s, context(s, entry.sourceCardId, entry.abilityId, event));
  }
}

const ISKANDAR_SOURCE = 'servant.iskandar.skill.sc-iskandar-2';
const ISKANDAR_REPLACE = 'sc-iskandar-2.event-replacement';
const ISKANDAR_DISCARD_EVENT = 'iskandar-discard-event';
const ISKANDAR_PLACE_EVENT = 'iskandar-place-event';

function iskandarEventName(s: GameState, id: string): string {
  return runtime(s).pack.eventRules?.[id]?.name ?? id;
}
function canReplaceIskandarEvent(s: GameState, sourceId: string): boolean {
  const source = card(s,sourceId);
  const p = player(s,source.controllerPlayerId);
  return source.definitionId===ISKANDAR_SOURCE && p.status==='active' &&
    isBattlefield(s,p.locationId) && active(s,sourceId) && !runtime(s).cardState[sourceId]?.faceDown &&
    (s.eventDeck?.length??0)>=2 && iskandarPlacementOptions(s,p.locationId!).length>0;
}
function iskandarPlacementOptions(s: GameState, locationId: LocationId) {
  return s.eventPlacements.flatMap((placement,index)=>placement.locationId===locationId &&
    Boolean(runtime(s).pack.eventCatalog?.[placement.eventCardId]) ? [{
      id:'iskandar-event-slot:'+index,
      label:placement.visibility.scope==='public' ? iskandarEventName(s,placement.eventCardId) : '未公开事件 '+(index+1),
      index,
    }] : []);
}
function openIskandarDecision(s: GameState, ctx: EffectContext, targetId: string, options: {id:string;label:string}[]): void {
  const shell={id:targetId,type:'choice',options:options.map(({id,label})=>({id,label})),count:{min:1,max:1}};
  runtime(s).pendingDecision={id:nextId(s,targetId),controllerId:ctx.controllerId,context:structuredClone(ctx),
    target:shell,min:1,max:1,candidates:options.map(option=>option.id),remainingEffects:[]};
}
function validIskandarDecision(s: GameState, d: PendingDecision): boolean {
  if (d.context.abilityId!==ISKANDAR_REPLACE || d.context.controllerId!==d.controllerId ||
      s.round.activePhase!=='action' || d.min!==1 || d.max!==1 || d.remainingEffects.length ||
      d.target.type!=='choice' || Object.keys(d.context.variables).length) return false;
  const source=s.cards.find(c=>c.instanceId===d.context.sourceCardId);
  const loc=s.players.find(p=>p.id===d.controllerId&&p.status==='active')?.locationId;
  if (!loc || !isBattlefield(s,loc) || !source || source.definitionId!==ISKANDAR_SOURCE ||
      source.controllerPlayerId!==d.controllerId || !active(s,source.instanceId) || runtime(s).cardState[source.instanceId]?.faceDown) return false;
  if (d.target.id===ISKANDAR_DISCARD_EVENT) {
    if (Object.keys(d.context.selections).length || (s.eventDeck?.length??0)<2) return false;
    const options=iskandarPlacementOptions(s,loc).map(({id,label})=>({id,label}));
    return JSON.stringify(d.candidates)===JSON.stringify(options.map(o=>o.id)) &&
      JSON.stringify(d.target.options)===JSON.stringify(options);
  }
  const drawn=d.context.selections.iskandarDrawn, site=d.context.selections.iskandarLocation;
  return d.target.id===ISKANDAR_PLACE_EVENT && Object.keys(d.context.selections).length===2 &&
    site?.length===1 && site[0]===loc && drawn?.length===2 && drawn.every(id=>runtime(s).pack.eventCatalog?.[id]) &&
    JSON.stringify(d.candidates)===JSON.stringify(['iskandar-drawn:0','iskandar-drawn:1']) &&
    JSON.stringify(d.target.options)===JSON.stringify(drawn.map((id,index)=>({id:'iskandar-drawn:'+index,label:iskandarEventName(s,id)})));
}

const VLAD_SOURCE = 'servant.vlad.skill.sc-vlad-1';
const VLAD_DEFEND = 'sc-vlad-1.defend';
interface VladDeployment {
  sourceId: string;
  playerId: string;
  locationId: LocationId;
  round: number;
  due: number;
  confirmed: boolean;
}
function vladDeployments(s: GameState): VladDeployment[] {
  return ((s as GameState & { modeState?: { vladDeployments?: VladDeployment[] } }).modeState?.vladDeployments) ?? [];
}
export function validVladDeploymentsForRestore(s: GameState): boolean {
  const frozen = (s as GameState & { modeState?: { vladDeployments?: unknown } }).modeState?.vladDeployments;
  if (frozen === undefined) return true;
  if (!Array.isArray(frozen) || frozen.length > s.players.length) return false;
  const seen = new Set<string>();
  for (const row of frozen) {
    if (!row || typeof row !== 'object' || Object.keys(row).sort().join(',') !== 'confirmed,due,locationId,playerId,round,sourceId' ||
        typeof row.playerId !== 'string' || typeof row.sourceId !== 'string' || typeof row.confirmed !== 'boolean' ||
        !Number.isSafeInteger(row.round) || row.round < 1 || row.due !== row.round + 1 ||
        row.round > s.round.roundNumber || row.due < s.round.roundNumber || seen.has(row.sourceId) ||
        !s.players.some(p => p.id === row.playerId) || !s.map.locations.some(l => l.id === row.locationId && l.tags.includes('battlefield')) ||
        !s.cards.some(c => c.instanceId === row.sourceId && c.definitionId === VLAD_SOURCE && c.ownerPlayerId === row.playerId)) return false;
    seen.add(row.sourceId);
  }
  return true;
}
export function takeDueVladDeployment(s: GameState): { playerId: string; locationId: LocationId; sourceId: string } | undefined {
  const rows = vladDeployments(s);
  const round = s.round.roundNumber;
  while (true) {
    const index = rows.findIndex(row => row.due <= round);
    if (index === -1) return;
    const row = rows.splice(index, 1)[0]!;
    if (row.due === round && row.confirmed && s.players.some(p => p.id === row.playerId && p.status === 'active')) return row;
  }
}
function confirmVladDeployments(s: GameState, event: AbilityEvent): void {
  if (event.type !== 'after_battle_result_determined' || event.id !== event.resultId || !event.resultId ||
      event.battlePhaseResolutionId !== 'battle-phase:' + s.round.roundNumber || event.locationId !== event.battlefieldId) return;
  const result = runtime(s).trustedBattleResultSnapshots?.[event.resultId];
  if (!result || result.battlefieldId !== event.battlefieldId || !s.battleResults.some(battle =>
    battle.battlefieldId === result.battlefieldId && battle.winnerPlayerIds.length === result.winners.length &&
    battle.winnerPlayerIds.every(id => result.winners.includes(id)))) return;
  for (const row of vladDeployments(s)) {
    if (row.round === s.round.roundNumber && row.locationId === result.battlefieldId && result.winners.includes(row.playerId)) row.confirmed = true;
  }
}

function rememberTrustedBattleResultSnapshot(r: AbilityRuntime, event: AbilityEvent): void {
  if (event.type !== 'after_battle_result_determined' || event.id !== event.resultId ||
      typeof event.battlePhaseResolutionId !== 'string' || typeof event.battleId !== 'string' ||
      typeof event.resultId !== 'string' || typeof event.battlefieldId !== 'string' ||
      !Array.isArray(event.battleParticipantIds) || !Array.isArray(event.battleResult?.winners) ||
      !Array.isArray(event.battleResult?.loserIds)) return;
  const snapshots = r.trustedBattleResultSnapshots ??= {};
  if (snapshots[event.resultId]) return;
  snapshots[event.resultId] = {
    battlePhaseResolutionId: event.battlePhaseResolutionId,
    battleId: event.battleId,
    resultId: event.resultId,
    battlefieldId: event.battlefieldId,
    battleParticipantIds: [...event.battleParticipantIds],
    ...(event.battleParticipantPowers && typeof event.battleParticipantPowers === 'object' && !Array.isArray(event.battleParticipantPowers)
      ? { battleParticipantPowers: { ...event.battleParticipantPowers } } : {}),
    winners: [...event.battleResult.winners],
    loserIds: [...event.battleResult.loserIds],
  };
}

function isEdisonMassProduction(source: CardInstance, ability: AuthoringAbility): boolean {
  return source.definitionId === 'servant.edison.skill.sc-edison-2' &&
    ability.id === 'sc-edison-2.mass-production' && ability.kind === 'residual' &&
    ability.activation.trigger === 'after_player_deployed_to_location' &&
    ability.activation.eventLocationId === 'magic_workshop' &&
    (ability.effects.length === 1 && ability.effects[0]?.type === 'edison_mass_production' ||
      ability.effects.length === 3 && ability.effects[0]?.type === 'adjust_mana' && ability.effects[0]?.targetRef === 'entrant' &&
      ability.effects[0]?.amount === 1 && ability.effects[1]?.type === 'adjust_victory_points' &&
      ability.effects[1]?.amount === 2 && ability.effects[2]?.type === 'adjust_mana' && ability.effects[2]?.amount === -3 &&
      ability.targets.some(t => t.id === 'entrant' && t.selector === 'deployment_event_player'));
}

function closeEdisonBelowTwoMana(s: GameState): void {
  const def = runtime(s).pack.cards['servant.edison.skill.sc-edison-2'];
  if (!def) return;
  for (const source of s.cards) {
    const production = def.abilities.find(ability => isEdisonMassProduction(source, ability));
    if (!production || !['attack_area','field'].includes(source.zone) ||
        !active(s, source.instanceId) || runtime(s).cardState[source.instanceId]?.faceDown ||
        player(s, source.controllerPlayerId).mana >= 2) continue;
    const controllerId = source.controllerPlayerId;
    closeOwnAttack(s, controllerId, source.instanceId);
    runtime(s).events.push({type:'edison_mass_production_closed',playerId:controllerId,
      sourceCardId:source.instanceId,abilityId:production.id});
  }
}

function processEvent(s: GameState, event: AbilityEvent): void {
  if (event.type === 'on_use_declared' && event.sourceCardId && event.playerId && tracksMedusaOriginalEyes(s)) {
    const source = s.cards.find(c => c.instanceId === event.sourceCardId);
    if ((source?.definitionId === MEDUSA_EYES_CARD || source?.definitionId === MEDUSA_BELLEROPHON_CARD &&
         definition(s,source.instanceId)?.abilities.some(a=>isMedusaBellerophon(a,source.definitionId))) && source.zone === 'attack_area' &&
        source.ownerPlayerId === event.playerId && source.controllerPlayerId === event.playerId &&
        player(s, event.playerId).servantCardId === 'servant.medusa' &&
        event.playedCards?.some(c => c.instanceId === source.instanceId && !c.faceDown && c.controllerId === event.playerId) &&
        runtime(s).attackPlayFacts?.some(f => f.instanceId === source.instanceId && f.playerId === event.playerId &&
          f.definitionId === source.definitionId && !f.faceDown && f.round === s.round.roundNumber))
      reveal(s, event.playerId);
  }
  closeEdisonBelowTwoMana(s);
  if (event.type !== 'round_end' || roundEndDispatchInProgress.has(s)) {
    processEventWithinDispatch(s, event);
  } else {
    roundEndDispatchInProgress.add(s);
    try { processEventWithinDispatch(s, event); }
    finally { roundEndDispatchInProgress.delete(s); }
  }
  closeEdisonBelowTwoMana(s);
  dissolveMolayClosedOuterLife(s);
}

function openNextBattlePaidCostRefund(s: GameState): void {
  const r = runtime(s);
  if (r.pendingDecision || r.responseWindows.length || r.hostRequests.length) return;
  while (r.pendingBattlePaidCostRefunds?.length && !r.pendingDecision) {
    const ctx = r.pendingBattlePaidCostRefunds.shift()!;
    const source = s.cards.find(candidate => candidate.instanceId === ctx.sourceCardId);
    if (!source || source.controllerPlayerId !== ctx.controllerId) continue;
    const ability = definition(s, source.instanceId)?.abilities.find(candidate => candidate.id === ctx.abilityId);
    if (ability && isAcceptedBattlePaidCostRefundAbility(ability) && canActivate(s, source.instanceId, ability, ctx.event)) {
      executeAbility(s, ctx);
    }
  }
  if (!r.pendingBattlePaidCostRefunds?.length) delete r.pendingBattlePaidCostRefunds;
}

function settleRevealedBasicTerminalRemovals(s: GameState): void {
  const r = runtime(s);
  const terminalId = `battle-phase:${s.round.roundNumber}:after_battle_ended`;
  if (r.battleTerminalRefundEventId !== terminalId || !r.processedEvents.includes(terminalId) || r.pendingDecision || r.responseWindows.length || r.hostRequests.length || r.pendingBattlePaidCostRefunds?.length) return;
  for (const physical of s.cards) {
    const state = r.cardState[physical.instanceId];
    if (state?.removeAfterBattleRound !== s.round.roundNumber) continue;
    moveCard(s, physical.instanceId, 'removed_from_game');
    delete state.removeAfterBattleRound;
    r.events.push({type: 'card_removed_after_battle', playerId: physical.ownerPlayerId, sourceCardId: physical.instanceId});
  }
}



function trustedBattleOutcome(s: GameState, event: AbilityEvent | undefined, playerId: string, outcome: 'win' | 'lose') {
  const trigger = outcome === 'win' ? 'after_controller_wins_battle' : 'after_controller_loses_battle';
  if (event?.type !== trigger || event.playerId !== playerId || !event.resultId) return undefined;
  const result = s.abilityRuntime?.trustedBattleResultSnapshots?.[event.resultId];
  if (!result || event.id !== `${result.resultId}:${outcome}:${playerId}` || event.battleId !== result.battleId ||
      event.battlePhaseResolutionId !== result.battlePhaseResolutionId || event.battlefieldId !== result.battlefieldId ||
      !result.battleParticipantIds.includes(playerId)) return undefined;
  const won = result.winners.includes(playerId);
  return (outcome === 'win' ? won : !won && result.loserIds.includes(playerId)) ? result : undefined;
}

export function readSaberExcaliburVictory(s: GameState) {
  const store=(s as GameState & {modeState?:Record<string,unknown>}).modeState;
  const v=node(store?.saberExcaliburVictory);
  const d=node(store?.saberExcaliburDeclaration);
  if (s.round.roundNumber!==11 || v.round!==11 || d.round!==11 || typeof v.resultId!=='string' ||
      typeof v.playerId!=='string' || typeof v.sourceCardId!=='string' || typeof v.battlefieldId!=='string' ||
      v.playerId!==d.playerId || v.sourceCardId!==d.sourceCardId || v.battlefieldId!==d.battlefieldId) return undefined;
  const source=s.cards.find(c=>c.instanceId===v.sourceCardId);
  const owner=s.players.find(p=>p.id===v.playerId);
  const r=s.abilityRuntime, outcome=r?.trustedBattleResultSnapshots?.[v.resultId];
  if (owner?.servantCardId!=='servant.saber' || source?.ownerPlayerId!==owner.id || source.definitionId!==SABER_EXCALIBUR ||
      !r?.pack.cards[SABER_EXCALIBUR]?.abilities.some(a=>isSaberExcaliburVictoryRoute(a,SABER_EXCALIBUR,SABER_DECLARE_WIN)) ||
      outcome?.battlePhaseResolutionId!=='battle-phase:11' || outcome.battlefieldId!==v.battlefieldId ||
      !outcome.winners.includes(owner.id) || !outcome.battleParticipantIds.includes(owner.id)) return undefined;
  return {playerId:owner.id,sourceCardId:source.instanceId,battlefieldId:outcome.battlefieldId,resultId:v.resultId};
}

function settleMorganIdealNativeWin(s: GameState, event: AbilityEvent): void {
  if (event.type !== 'after_controller_wins_battle' || !event.playerId || !event.resultId ||
    event.battlePhaseResolutionId !== 'battle-phase:' + s.round.roundNumber ||
    !trustedBattleOutcome(s, event, event.playerId, 'win')) return;
  const source = morganIdealNativeSource(s, event.playerId);
  if (!source) return;
  const cards = morganCurrentActivatedNoblePhantasms(s, event.playerId, id => residualAttackInstance(s, id), event.battlefieldId);
  if (!cards.length) return;
  recordCardExposure(s, source.instanceId, 'public', [], true);
  for (const { id, basis, origin } of cards) {
    const physical = card(s, id);
    if (moveCard(s, id, 'removed_from_game') !== 1) continue;
    writeMorganIdealRemoval(s, {
      type: MORGAN_IDEAL_RECEIPT, playerId: event.playerId, sourceCardId: source.instanceId,
      abilityId: MORGAN_IDEAL_MARKER, cardInstanceId: id, resultId: event.resultId, triggerEventId: event.id,
      ...(event.battleId ? { battleId: event.battleId } : {}), ...(event.battlefieldId ? { battlefieldId: event.battlefieldId } : {}),
      battlePhaseResolutionId: event.battlePhaseResolutionId, details: { round: String(s.round.roundNumber), definitionId: physical.definitionId, basis, ...(origin ? { origin } : {}) },
    });
  }
}

export function recordBattlefieldEncounters(s: GameState, locationId: string | undefined): void {
  if (!isBattlefield(s, locationId)) return;
  const occupants = s.players.filter(candidate => candidate.status === 'active' && candidate.locationId === locationId);
  if (occupants.length < 2) return;
  const r = runtime(s);
  if (r.battlefieldEncountersThisRound?.round !== s.round.roundNumber) {
    r.battlefieldEncountersThisRound = { round: s.round.roundNumber, byPlayer: {} };
  }
  for (const occupant of occupants) {
    const prior = r.battlefieldEncountersThisRound.byPlayer[occupant.id] ?? [];
    r.battlefieldEncountersThisRound.byPlayer[occupant.id] =
      [...new Set([...prior, ...occupants.filter(peer => peer.id !== occupant.id).map(peer => peer.id)])];
  }
}

function settleBoudicaOathRound(s:GameState,event:AbilityEvent):void {
  const r=runtime(s), terminal=r.pendingBattleTerminalEvent, phaseId='battle-phase:'+s.round.roundNumber;
  if (!terminal || event.type!=='after_battle_ended' || event.id!==terminal.id ||
      terminal.id!==phaseId+':after_battle_ended' || terminal.battlePhaseResolutionId!==phaseId ||
      r.battleTerminalRefundEventId!==terminal.id) return;
  for (const o of liveOngoing(s)) {
    if (o.abilityId!==BOUDICA_OATH_ADVANCE || o.startRound!==s.round.roundNumber) continue;
    const info=o.ruleModifiers.find(m=>m.definition.rule===BOUDICA_OATH_ARM)?.definition;
    const source=s.cards.find(c=>c.instanceId===o.sourceCardId), d=source && definition(s,source.instanceId);
    const ability=d?.abilities.find(a=>isBoudicaOathAdvance(a,d.id));
    const p=s.players.find(x=>x.id===o.controllerId);
    if (!info || !p || !source || source.ownerPlayerId!==p.id || !ability ||
        !Number.isSafeInteger(info.laterPlayers) || Number(info.laterPlayers)<0 || Number(info.laterPlayers)>=s.players.length) continue;
    const won=terminal.battleOutcomes?.some(result=>result.participantPlayerIds?.includes(p.id) && result.winnerPlayerIds.includes(p.id));
    const amount=won?Number(info.laterPlayers):-2;
    if (amount && !runtime(s).preventEffects) {
      executeResolutionEffects(s, context(s, source.instanceId, ability.id, event), [{ type: 'adjust_victory_points', amount }]);
    }
  }
}

function processEventWithinDispatch(s: GameState, event: AbilityEvent): void {
  const r = runtime(s); if (r.processedEvents.includes(event.id)) return;
  if (!event.id) reject('invalid_event', 'Events require stable ids');
  r.processedEvents.push(event.id);
  if (event.type === 'after_controller_enters_location' || event.type === 'after_player_deployed_to_location') {
    recordBattlefieldEncounters(s, event.locationId);
  }
  settleReactionCounterEvent(s, event);
  settleMolayRound(s,event);
  if (event.type === 'after_battle_ended' && r.pendingBattleTerminalEvent?.id === event.id &&
      r.pendingBattleTerminalEvent.battlePhaseResolutionId === `battle-phase:${s.round.roundNumber}`) {
    r.battleTerminalRefundEventId = event.id;
  }
  if (event.type==='after_battle_ended' && event.id===`battle-phase:${s.round.roundNumber}:after_battle_ended` &&
      r.pendingBattleTerminalEvent?.id===event.id && r.pendingBattleTerminalEvent.battlePhaseResolutionId===`battle-phase:${s.round.roundNumber}`) {

  }
  rememberTrustedBattleResultSnapshot(r, event);
  confirmVladDeployments(s, event);
  settleBattlefieldAttackOffers(s, event);
  if (event.type === 'after_battle_result_determined' && event.battleResult) {
    const entries = ((s as unknown as { modeState?: { masterDirectives?: Array<Record<string, unknown>> } }).modeState?.masterDirectives ?? []);
    for (const entry of entries) {
      if (entry.directive !== 'normalized_command_spell_victory' || entry.round !== s.round.roundNumber || entry.settled || !event.battleResult.winners.includes(String(entry.controllerId))) continue;
      entry.settled = true;
      const recipient = player(s, String(entry.controllerId)); recipient.vp += 2;
      r.events.push({type:'command_spell_victory_reward',playerId:recipient.id,sourceCardId:String(entry.sourceCardId),delta:2});
    }
  }

  if (event.type === 'after_battle_ended' &&
      event.battlePhaseResolutionId === `battle-phase:${s.round.roundNumber}` &&
      event.id === `${event.battlePhaseResolutionId}:after_battle_ended`) {
    const returnedOwners = new Set<string>();
    for (const instance of s.cards) {
      const physical = runtime(s).cardState[instance.instanceId];
      const marker = physical?.returnToDeckAfterBattle;
      if (!physical || marker?.round !== s.round.roundNumber) continue;
      delete physical.returnToDeckAfterBattle;
      if (instance.ownerPlayerId === marker.controllerId && instance.controllerPlayerId === marker.controllerId &&
          ['discard', 'attack_area'].includes(instance.zone)) {
        moveCard(s, instance.instanceId, 'deck');
        returnedOwners.add(marker.controllerId);
      }
    }
    for (const ownerId of returnedOwners) shuffle(s, ownerId);
  }
  if (event.type === 'after_battle_ended' &&
      event.battlePhaseResolutionId === `battle-phase:${s.round.roundNumber}` &&
      event.id === `${event.battlePhaseResolutionId}:after_battle_ended`) {
    for (const source of s.cards) {
      const physical = runtime(s).cardState[source.instanceId];
      const marker = physical?.manaOverflowCloseAfterBattle;
      if (!physical || marker?.round !== s.round.roundNumber) continue;
      delete physical.manaOverflowCloseAfterBattle;
      if (!acceptedManaTransactionAbilityAtSource(s,source.instanceId,marker.sourceAbilityId,isAcceptedSelfManaOverflowPowerCloseAbility) ||
          !active(s,source.instanceId) || isCardCloseForbidden(s,source.instanceId)) continue;
      closeOwnAttack(s,source.controllerPlayerId,source.instanceId);
      runtime(s).events.push({type:'mana_overflow_source_closed_after_battle',playerId:source.controllerPlayerId,
        sourceCardId:source.instanceId,abilityId:marker.sourceAbilityId});
    }
  }
  settleStarfallDebt(s, event);

  settlePendingRulerSealRewards(s, event);
  try { settlePendingSourceCardReturns(s, event); } catch (error) { reject('resolution_failed', error instanceof Error ? error.message : 'Source-card return failed'); }
  if (event.type === 'after_battle_result_determined') recordCurrentRoundCombatWinsFromBattleResult(s, event);
  if (event.type === 'round_end') consumeDelayedActivations(s, event);
  const triggerEvent = event.type === 'after_battle_ended' && r.pendingBattleTerminalEvent?.id === event.id
    ? r.pendingBattleTerminalEvent : event;
  const triggered = collectTriggeredAbilities(s, triggerEvent);

  // The Ciel VP award is independent from removing an NP. Its exact trusted
  // effect may finish before Morgan without opening a player ordering decision.
  // Other simultaneous effects still need a shared native ordering continuation.
  const settleMorganAfterCompatibleTriggers = triggerEvent.type === 'after_controller_wins_battle' &&
    !!triggerEvent.playerId && !!morganIdealNativeSource(s, triggerEvent.playerId) &&
    !collectTriggeredEventRuleAbilities(s, event).length && triggered.every(t => {
      if (t.controllerId !== triggerEvent.playerId || card(s, t.cardInstanceId).definitionId !== 'master.ciel.skill.s2' ||
        t.abilityId !== 'exorcism-uncontested-win') return false;
      const a = abilityDefinition(s, t.cardInstanceId, t.abilityId);
      const [effect] = a.effects;
      return a.kind === 'forced_trigger' && !a.cost.length && !a.targets.length && !a.creates.length &&
        !a.ruleModifiers.length && a.effects.length === 1 && effect?.type === 'adjust_victory_points' &&
        effect.player === 'controller' && Object.keys(effect).every(key => ['type', 'player', 'amount'].includes(key)) &&
        JSON.stringify(effect.amount) === '{"var":"controller.deployment_bonus"}';
    });
  for (const t of triggered) {
    if (!s.cards.some(c => c.instanceId === t.cardInstanceId)) continue;
    const a = abilityDefinition(s, t.cardInstanceId, t.abilityId);
    if (isAcceptedBattlePaidCostRefundAbility(a)) {
      const terminal = r.pendingBattleTerminalEvent;
      if (terminal?.id === event.id && r.battleTerminalRefundEventId === terminal.id) {
        (r.pendingBattlePaidCostRefunds ??= []).push(context(s, t.cardInstanceId, t.abilityId, structuredClone(terminal)));
      }
      continue;
    }
    if (a.kind === 'phase_action') continue; // phase windows expose a choice, never auto-spend a phase ability
    if (event.type === 'after_controller_first_loses_battle' && isActivateCardByIdTrigger(a)) {
      stageDelayedActivation(s, t, a, event);
      continue;
    }
    const interaction = classifyAbilityInteraction(a);
    if (interaction.kind === 'response_window') {
      const groupId = str(a.limit.groupId);
      const key = `${event.id}:${t.controllerId}:${groupId || a.id}`;
      let w = runtime(s).responseWindows.find(w => w.id === key);
      if (!w) {
        w = { id: key, kind: groupId ? 'choose_unique_trigger' : 'response', controllerId: t.controllerId,
          opens: interaction.window || str(a.responseWindow.opens), choices: [], event, order: 'turn_order', passBehavior: 'decline_this_window',
          ...(groupId ? { group: { groupId, policy: 'only_one_effect_may_activate_per_window' as const } } : {}) };
        runtime(s).responseWindows.push(w);
      }
      w.choices.push(t);
    } else {
      if (!s.cards.some(c => c.instanceId === t.cardInstanceId) || abilityLimitReached(s, t.cardInstanceId, a)) continue;
      executeAbility(s, context(s, t.cardInstanceId, t.abilityId, event));
    }
  }
  queueStarfall(s, event);
  for (const triggeredEventRule of collectTriggeredEventRuleAbilities(s, event)) {
    executeEventRuleAbility(s, triggeredEventRule.ruleInstanceId, triggeredEventRule.abilityId, event);
  }
  if (settleMorganAfterCompatibleTriggers && !r.pendingDecision && !r.responseWindows.length && !r.hostRequests.length) {
    settleMorganIdealNativeWin(s, triggerEvent);
  }
  if (event.type === 'after_battle_result_determined' && event.battleResult) {
    const battleResult = createBattleResult(event.battleResult);
    const winners = battleResult.winners;
    const losers = battleResult.loserIds.filter(id => !winners.includes(id));

    // FB2-47: actual defeat is a distinct server fact and must settle before battle-loss triggers.
    // The trusted root event already excludes loss-effect-suppressed participants from loserIds.
    const rawBr = event.battleResult as { participantIds?: string[]; participants?: Array<{ playerId: string }> };
    const allParticipantIds = [
      ...(Array.isArray(rawBr.participantIds) ? rawBr.participantIds : []),
      ...(Array.isArray(rawBr.participants) ? rawBr.participants.map(entry => entry.playerId) : []),
    ];
    const battleNonWinners = new Set([
      ...losers,
      ...allParticipantIds.filter(id => !winners.includes(id)),
    ]);
    for (const id of battleNonWinners) {
      for (const c of s.cards) {
        if (c.controllerPlayerId === id && c.zone === 'attack_area' && active(s, c.instanceId) &&
            r.cardState[c.instanceId]?.residualUntilBattleLoss === true) {
          closeOwnAttack(s, id, c.instanceId);
        }
      }
    }
    for (const id of losers) {
      processEvent(s, { ...event, id: `${event.id}:defeat:${id}`, type: CONTROLLER_DEFEATED_TRIGGER, playerId: id });
      processEvent(s, { ...event, id: `${event.id}:any-defeat:${id}`, type: 'on_any_player_defeated_or_eliminated', playerId: id });
    }
    for (const id of winners) processEvent(s, { ...event, id: `${event.id}:win:${id}`, type: 'after_controller_wins_battle', playerId: id });
    for (const id of winners) processEvent(s, { ...event, id: `${event.id}:victory:${id}`, type: 'after_controller_gains_victory', playerId: id });
    for (const id of losers) processEvent(s, { ...event, id: `${event.id}:lose:${id}`, type: 'after_controller_loses_battle', playerId: id });
  }
  checkFormulaTriggers(s);
  if (event.type === 'after_battle_ended' && r.pendingBattleTerminalEvent?.id === event.id) {
    openNextBattlePaidCostRefund(s);
    settleRevealedBasicTerminalRemovals(s);
    settleBoudicaOathRound(s,event);
  }
}
/** Trusted backend event hook. Events are not part of AbilityCommand. */
/** Mana overflow is authored elsewhere but records the same exact direct defeat fact.
 * Observe it only at authoritative transaction boundaries, never during quotations.
 */
export function offerCarmillaBloodbathFromManaOverflow(s: GameState, firstNewOrdinalIndex: number): void {
  const r = s.abilityRuntime;
  if (!r || !r.effectDefeats || r.effectDefeats.length <= firstNewOrdinalIndex) return;
  for (let i = firstNewOrdinalIndex; i < r.effectDefeats.length; i++) {
    const fact = r.effectDefeats[i]!;
    const producer = r.pack.cards[fact.sourceDefinitionId]?.abilities.find(a => a.id === fact.abilityId);
    if (!producer || !isAcceptedOpponentManaOverflowDefeatAbility(producer)) continue;
    for (const target of fact.targetPlayerIds) {
      if (r.responseWindows.some(w => w.controllerId === target && isCarmillaBloodbathWindow(w))) continue;
      const offer = buildCarmillaBloodbathWindow(s, target, i+1);
      if (offer) r.responseWindows.push(offer);
    }
  }
}

function pruneCarmillaBloodbathWindows(s: GameState): void {
  const r = runtime(s);
  if (r.responseWindows.some(isCarmillaBloodbathWindow)) {
    // Another authoritative effect may move the actor or consume their VP
    // before the queued optional response ever becomes current.
    r.responseWindows = r.responseWindows.filter(w => !isCarmillaBloodbathWindow(w) || validCarmillaBloodbathWindow(s, w));
  }
}

export function processAbilityEvent(s: GameState, event: AbilityEvent): void {
  const battleRuntime = s.abilityRuntime;
  if (event.type === 'after_battle_ended' && battleRuntime?.pendingBattleTerminalEvent?.id === event.id &&
      (battleRuntime.pendingPostBattleEvents?.length ?? 0) > 0) return;
  const outcome = event.type === 'after_controller_wins_battle' ? 'win'
    : event.type === 'after_controller_loses_battle' ? 'lose' : undefined;
  if (outcome && event.resultId && event.playerId && event.id === `${event.resultId}:${outcome}:${event.playerId}` &&
      !trustedBattleOutcome(s, event, event.playerId, outcome)) return;
  if (runtime(s).processedEvents.includes(event.id)) return;
  const copy = structuredClone(s);
  copyBattlefieldAttackOfferServerAuthority(s, copy);
  copyBattleCloseDrawPlayServerAuthority(s, copy);
  processEvent(copy, event);
  dissolveTemporaryAttacks(copy, { expireAtRoundEnd: false });
  offerCarmillaBloodbathFromManaOverflow(copy, s.abilityRuntime?.effectDefeats?.length ?? 0);
  pruneCarmillaBloodbathWindows(copy);
  runtime(copy).revision++;
  Object.assign(s, copy);
  copyBattlefieldAttackOfferServerAuthority(copy, s);
  copyBattleCloseDrawPlayServerAuthority(copy, s);
}
/** Trusted backend producer helper. Allocates event identity inside the same cloned transaction. */
export function processAbilitySystemEvent(s: GameState, label: string, event: Omit<AbilityEvent, 'id'>): void {
  const copy = structuredClone(s);
  copyBattlefieldAttackOfferServerAuthority(s, copy);
  copyBattleCloseDrawPlayServerAuthority(s, copy);
  processEvent(copy, { ...event, id: nextId(copy, label) });
  dissolveTemporaryAttacks(copy, { expireAtRoundEnd: false });
  offerCarmillaBloodbathFromManaOverflow(copy, s.abilityRuntime?.effectDefeats?.length ?? 0);
  pruneCarmillaBloodbathWindows(copy);
  runtime(copy).revision++;
  Object.assign(s, copy);
  copyBattlefieldAttackOfferServerAuthority(copy, s);
  copyBattleCloseDrawPlayServerAuthority(copy, s);
}
/** Session hook: settle each controller's action-end promises before priority advances. */
export function completePlayerActionTurn(s: GameState, playerId: string): { ok: boolean; message?: string } {
  if (phase(s) !== 'action' || s.round.prioritySeat !== player(s, playerId).seat) return { ok: false, message: 'Not the current action turn' };
  if (runtime(s).playerActionEnds?.[playerId] === s.round.roundNumber) return { ok: true };
  const copy = structuredClone(s), r = runtime(copy);
  copyBattlefieldAttackOfferServerAuthority(s, copy);
  copyBattleCloseDrawPlayServerAuthority(s, copy);
  try {
    if (!validPhaseTemplateState(copy)) reject('invalid_state', 'Invalid action-end authority');
    const due = (r.pendingPlayerActionEnds ?? []).filter(entry => entry.controllerId === playerId && entry.round === copy.round.roundNumber);
    r.pendingPlayerActionEnds = (r.pendingPlayerActionEnds ?? []).filter(entry => !due.includes(entry));
    (r.playerActionEnds ??= {})[playerId] = copy.round.roundNumber;
    for (const entry of due) {
      const ctx = entry.context;
      const replacement = r.phaseAbilityReplacements?.find(candidate => candidate.id === ctx.abilityId && candidate.targetCardId === ctx.sourceCardId);
      if (!phaseSourceActive(copy, ctx.sourceCardId, playerId) || (replacement && !replacementLive(copy, replacement))) continue;
      const template = actionEndTemplate(copy, ctx);
      if (!template) reject('invalid_state', 'Action-end template is missing');
      executeEffects(copy, structuredClone(ctx), nodes(template.then));
      if (r.pendingDecision || r.hostRequests.length) reject('unsupported', 'Action-end templates cannot open target windows');
    }
    processEvent(copy, { id: `action-end:${copy.round.roundNumber}:${playerId}`, type: 'after_controller_action_turn_ended', playerId });
    r.revision++;
    Object.assign(s, copy);
    copyBattlefieldAttackOfferServerAuthority(copy, s);
    copyBattleCloseDrawPlayServerAuthority(copy, s);
    return { ok: true };
  } catch (error) {
    if (error instanceof RuleRejection) return { ok: false, message: error.message };
    throw error;
  }
}
export function advanceAbilityPhase(s: GameState, next: PhaseName, round = s.round.roundNumber): void {
  const r = runtime(s);
  if (r.pendingDecision || r.responseWindows.length || r.hostRequests.length || battleDrawnPhaseWindow(s)) reject('pending_resolution', 'Resolve the current decision before advancing');
  if (!Number.isInteger(round) || round < s.round.roundNumber) reject('invalid_round', 'Round cannot move backwards');
  const copy = structuredClone(s);
  copyBattlefieldAttackOfferServerAuthority(s, copy);
  copyBattleCloseDrawPlayServerAuthority(s, copy);
  if (next === 'round_end' || round > s.round.roundNumber) restoreCarmillaOwnership(copy,s.round.roundNumber);
  if (round > s.round.roundNumber) {
    for (const key of Object.keys(runtime(copy).usedAbilities)) {
      if (key.startsWith(MEDUSA_HISTORY_PREFIX) || key.startsWith(MEDUSA_ARM_PREFIX)) delete runtime(copy).usedAbilities[key];
    }
    expireTimedGlobalResourceSuppression(copy,round);
    expireTemporaryServantConcealment(copy);
    expireBattleCloseDrawPlayAuthorityBeforeRound(copy, round);
    retireBattlefieldAttackOfferAuthorityBeforeRound(copy, round);
    if (runtime(copy).battlefieldAttackOfferSettlements) {
      runtime(copy).battlefieldAttackOfferSettlements = runtime(copy).battlefieldAttackOfferSettlements!.filter(entry => entry.round >= round);
    }
    delete runtime(copy).battlefieldEncountersThisRound;
    runtime(copy).movementDistanceThisRound = {};
    runtime(copy).battlefieldsPassedOrStayedThisRound = {};
    runtime(copy).playersMovedThisRound = [];
    runtime(copy).pendingRulerSealRewards = runtime(copy).pendingRulerSealRewards.filter((reward) => reward.round >= round);
    runtime(copy).roundTotalPowerAdjustments = { round, byPlayer: {} };
    runtime(copy).pendingSourceCardReturns = runtime(copy).pendingSourceCardReturns.filter((entry) => entry.round >= round);
    runtime(copy).pendingPreBattleDefeats = [];
    runtime(copy).attackPlayFacts = [];
    for (const source of Object.values(runtime(copy).cardState)) delete source.sourceLocationBasicBasePowerMultiplier;
    for (const source of Object.values(runtime(copy).cardState)) delete source.jointPlayPower;
    delete runtime(copy).reactionArms;
    delete runtime(copy).manaSpentThisRound;
    delete runtime(copy).restrictedActionTurnPlayByPlayer;
    delete runtime(copy).pendingCloseOrPayChoices;
    delete runtime(copy).pendingColorTokenAssignments;
    delete runtime(copy).pendingVolunteerMana;
    delete runtime(copy).pendingShopAuction;
    delete runtime(copy).postActivationBasicPowerBuffs;
    for (const cs of Object.values(runtime(copy).cardState)) {
      if (cs.attributeOverrideExpiresAtRound !== undefined && cs.attributeOverrideExpiresAtRound < round) {
        delete cs.attributeOverrides;
        delete cs.attributeOverrideExpiresAtRound;
      }
    }
    delete runtime(copy).battleTerminalRefundEventId;
    for (const physical of Object.values(runtime(copy).cardState)) {
      delete physical.manaOverflowCloseAfterBattle;
      delete physical.facedownActivatedInCombatRound;
      delete physical.facedownActionUsesInCombat;
    }
    delete runtime(copy).effectDefeatImmunityRoundByPlayer;
    runtime(copy).phaseAbilityReplacements = (runtime(copy).phaseAbilityReplacements ?? []).filter(entry => entry.round >= round);
    runtime(copy).pendingPlayerActionEnds = (runtime(copy).pendingPlayerActionEnds ?? []).filter(entry => entry.round >= round);
    runtime(copy).manaGainedThisRound = { round, byPlayer: {} };
    runtime(copy).playCounters = { round, cardsPlayedByPlayer: {}, faceUpCardsPlayedByPlayer: {}, attacksDeclaredByPlayer: {} };
  }
  copy.round.activePhase = next; copy.round.roundNumber = round;
  if (round > s.round.roundNumber) delete runtime(copy).effectDefeats;
  if (next === 'round_end') roundEndDispatchInProgress.add(copy);
  try {
    cleanupOngoing(copy);
    cleanupStatuses(copy);
    if (next === 'round_start' || round > s.round.roundNumber) {
      processEvent(copy, {id: `round-start:${round}`, type: 'round_start'});
    }
    const type = next === 'battle' ? 'controller_combat_action_window' : next === 'action' ? 'controller_action_window' : next === 'round_end' ? 'round_end' : 'phase_changed';
    if (next === 'battle' && s.round.activePhase !== 'battle') {
      settleMedusaOriginalEyesAtBattleStart(copy);
      shutenBattleStart.add(copy);
      const queued=node(modeState(copy).okitaHaoriDraw);
      delete modeState(copy).okitaHaoriDraw;
      for (const [p,entry] of Object.entries(queued)) {
        const row=node(entry), source=copy.cards.find(c=>c.instanceId===row.sourceId && c.definitionId===OKITA_HAORI && c.controllerPlayerId===p);
        if (row.round!==round || !source || player(copy,p).status!=='active' ||
            !definition(copy,source.instanceId)?.abilities.some(a=>isOkitaHaoriSchedule(a,OKITA_HAORI))) continue;
        const ctx=context(copy,source.instanceId,OKITA_HAORI_ABILITY);
        drawCardsWithAutomaticRecycle(copy,ctx,1,[]);
      }
    }
    if (next==='round_end' || round>s.round.roundNumber) delete modeState(copy).okitaHaoriDraw;
    try {
      processEvent(copy, { id: nextId(copy, 'phase'), type });
    } finally {
      shutenBattleStart.delete(copy);
    }
    if (next === 'cleanup') settleShutenDeliriumCleanup(copy);
  } finally {
    if (next === 'round_end') roundEndDispatchInProgress.delete(copy);
  }
  dissolveTemporaryAttacks(copy);
  if (next === 'round_end') cleanupOngoing(copy);
  runtime(copy).revision++;
  Object.assign(s, copy);
  copyBattlefieldAttackOfferServerAuthority(copy, s);
  copyBattleCloseDrawPlayServerAuthority(copy, s);
}

function recordCardExposure(
  s: GameState,
  cardInstanceId: string,
  scope: 'public' | 'private_viewers',
  viewerIds: PlayerId[],
  ownerNotified: boolean,
): void {
  const targetCard = s.cards.find(entry => entry.instanceId === cardInstanceId);
  if (!targetCard) return;
  const ledger = (runtime(s).cardExposureLedger ??= []);
  const existing = ledger.find(entry => entry.instanceId === cardInstanceId);
  if (!existing) {
    ledger.push({
      instanceId: targetCard.instanceId,
      definitionId: targetCard.definitionId,
      ownerPlayerId: targetCard.ownerPlayerId,
      scope,
      viewerIds: scope === 'public' ? [] : [...new Set(viewerIds)],
      ownerNotified: scope === 'public' ? true : ownerNotified,
      firstExposedRound: s.round.roundNumber,
    });
    return;
  }
  if (scope === 'public') {
    existing.scope = 'public';
    existing.viewerIds = [];
    existing.ownerNotified = true;
  } else if (existing.scope === 'private_viewers') {
    existing.viewerIds = [...new Set([...existing.viewerIds, ...viewerIds])];
    existing.ownerNotified = existing.ownerNotified || ownerNotified;
  }
}

function projectCardPlayLifecycle(
  s: GameState,
  viewerId: string,
  cardInstanceId: string,
): { playLifecycle: CardPlayLifecycleState; exhaustedReasonZh?: string } {
  const faceUpFailure = playFailure(s, viewerId, cardInstanceId, false);
  const faceDownFailure = playFailure(s, viewerId, cardInstanceId, true);
  if (faceUpFailure === undefined || faceDownFailure === undefined) {
    return { playLifecycle: 'playable' };
  }
  if (faceUpFailure === 'card_limit_reached' && (faceDownFailure === 'card_limit_reached' || faceDownFailure === 'illegal_face_down')) {
    return { playLifecycle: 'exhausted_for_match', exhaustedReasonZh: '本局游戏打出次数已耗尽' };
  }
  if (['face_up_card_play_limit_reached', 'attack_play_limit_reached', 'sole_play_this_round_active'].includes(faceUpFailure)) {
    return { playLifecycle: 'exhausted_for_round' };
  }
  return { playLifecycle: 'temporarily_unavailable' };
}

function projectCardAbilityStates(
  s: GameState,
  viewerId: string,
  c: GameState['cards'][number],
): ProjectedAbilityState[] {
  const def = definition(s, c.instanceId);
  if (!def) return [];
  const r = runtime(s);
  const physicalState = r.cardState[c.instanceId];
  const controllerId = c.controllerPlayerId ?? c.ownerPlayerId;
  const out: ProjectedAbilityState[] = [];
  for (const a of def.abilities) {
    const category: ProjectedAbilityState['category'] =
      a.kind === 'passive' && !a.activation.phase ? 'passive_continuous'
      : a.kind === 'residual' && !!a.activation.phase ? 'residual_phase_action'
      : a.kind === 'phase_action' || (a.kind === 'passive' && !!a.activation.phase) ? 'phase_action'
      : 'triggered';
    if (category === 'passive_continuous') {
      let passiveStatus: 'active' | 'inactive' | 'suppressed' = 'inactive';
      if (r.preventEffects) {
        passiveStatus = 'suppressed';
      } else {
        const requiresActive = a.activation.requiresSourceState === 'active';
        const zoneEligible = requiresActive
          ? active(s, c.instanceId)
          : (['skill', 'hand', 'field', 'attack_area'].includes(c.zone) && !physicalState?.faceDown &&
             (!['field', 'attack_area'].includes(c.zone) || active(s, c.instanceId)));
        if (zoneEligible) {
          const allMet = a.conditions.every(cond => {
            try { return condition(s, context(s, c.instanceId, a.id), cond); } catch { return false; }
          });
          if (allMet) passiveStatus = 'active';
        }
      }
      out.push({ cardInstanceId: c.instanceId, abilityId: a.id, category, passiveStatus });
    } else if (category === 'phase_action' || category === 'residual_phase_action') {
      const limitType = str(a.limit?.type);
      let usageState: AbilityUsageLifecycleState = 'temporarily_unavailable';
      if (limitType === 'per_game' && abilityLimitReached(s, c.instanceId, a)) {
        usageState = 'exhausted_for_match';
      } else if (r.usedAbilities[`${c.instanceId}:${a.id}`] === s.round.roundNumber ||
        (limitType === 'per_round' && abilityLimitReached(s, c.instanceId, a))) {
        usageState = 'used_this_round';
      } else if (controllerId === viewerId && canActivate(s, c.instanceId, a)) {
        usageState = 'available';
      }
      out.push({ cardInstanceId: c.instanceId, abilityId: a.id, category, usageState });
    }
  }
  return out;
}

function projectExposedIntelForViewer(
  s: GameState,
  viewerId: string,
): Record<PlayerId, ProjectedExposedCardEntry[]> | undefined {
  const ledger = runtime(s).cardExposureLedger ?? [];
  if (!ledger.length) return undefined;
  const isSpectator = viewerId.startsWith('spectator:') || !s.players.some(p => p.id === viewerId);
  const grouped: Record<PlayerId, ProjectedExposedCardEntry[]> = {};
  for (const entry of ledger) {
    const visible = entry.scope === 'public'
      ? true
      : (!isSpectator && (viewerId === entry.ownerPlayerId ? entry.ownerNotified === true : entry.viewerIds.includes(viewerId)));
    if (!visible) continue;
    (grouped[entry.ownerPlayerId] ??= []).push({
      instanceId: entry.instanceId,
      definitionId: entry.definitionId,
      ownerPlayerId: entry.ownerPlayerId,
      scope: entry.scope,
      firstExposedRound: entry.firstExposedRound,
    });
  }
  return Object.keys(grouped).length ? grouped : undefined;
}

function inferTokenIconKey(id: string, tone: ProjectedToken['tone']): NonNullable<ProjectedToken['iconKey']> {
  const lower = id.toLowerCase();
  if (lower.includes('reaction')) return 'reaction';
  if (lower.includes('ruler')) return 'ruler';
  if (lower.includes('tameshigiri') || lower.includes('power')) return 'power';
  if (lower.includes('mana')) return 'mana';
  if (lower.includes('seal')) return 'seal';
  if (lower.includes('shield') || lower.includes('immune') || lower.includes('protect')) return 'shield';
  if (lower.includes('flame') || lower.includes('burn') || lower.includes('fire')) return 'flame';
  if (lower.includes('curse') || lower.includes('wither') || lower.includes('poison') || tone === 'debuff') return 'curse';
  if (lower.includes('star') || tone === 'buff') return 'star';
  return 'default';
}

function inferPendingDecisionTargetPurpose(
  s: GameState,
  d: NonNullable<AbilityRuntime['pendingDecision']>,
): 'card_token_attachment' | 'general_target' {
  if (!d.target || typeof d.target !== 'object' || d.target.type !== 'card') return 'general_target';
  const targetId = d.target.id;
  const remainingEffects = Array.isArray(d.remainingEffects) ? d.remainingEffects : [];
  const ctx = d.context && typeof d.context === 'object' ? d.context : undefined;
  const sourceAbility = remainingEffects.length === 0 && ctx?.sourceCardId && ctx?.abilityId
    ? definition(s, ctx.sourceCardId)?.abilities.find(a => a.id === ctx.abilityId)
    : undefined;
  const effectsToCheck = remainingEffects.length > 0 ? remainingEffects : (sourceAbility?.effects ?? []);
  const CARD_TOKEN_EFFECT_TYPES = new Set([
    'add_card_token',
    'place_token_on_card',
    'attach_card_token',
    'set_card_token',
    'modify_card_token',
    'mark_card',
  ]);
  for (const eff of effectsToCheck) {
    if (!eff || typeof eff !== 'object') continue;
    const effType = str(eff.type);
    const referencesTarget = eff.target === targetId || eff.card === targetId || eff.target === undefined;
    if (!referencesTarget) continue;
    if (CARD_TOKEN_EFFECT_TYPES.has(effType)) return 'card_token_attachment';
    if ((eff.token !== undefined || eff.tokenId !== undefined) && effType.includes('token')) {
      return 'card_token_attachment';
    }
  }
  return 'general_target';
}

function projectPlayerTokens(s: GameState, playerId: PlayerId): ProjectedToken[] | undefined {
  const r = runtime(s);
  const tokens: ProjectedToken[] = [];
  const reaction = reactionCounterValue(s, playerId, 'xiangyu.reaction');
  if (reaction > 0) {
    tokens.push({
      id: 'xiangyu.reaction',
      labelZh: '反应',
      stacks: reaction,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'permanent',
      iconKey: 'reaction',
    });
  }
  const tameshigiriPower = structuredCounterValue(s, playerId, 'muramasa_tameshigiri_power');
  if (tameshigiriPower > 0) {
    tokens.push({
      id: 'muramasa.tameshigiri_power',
      labelZh: '试斩蓄力',
      stacks: tameshigiriPower,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'permanent',
      iconKey: 'power',
    });
  }
  const unspentSeals = (r.rulerSealBindings ?? []).filter(b => b.boundPlayerId === playerId && !b.spent).length;
  if (unspentSeals > 0) {
    tokens.push({
      id: 'ruler.seal',
      labelZh: '裁决者令咒',
      stacks: unspentSeals,
      tone: 'neutral',
      visibility: 'public',
      cleanup: 'permanent',
      iconKey: 'ruler',
    });
  }
  // Project active round-scoped total power adjustments (e.g. Boudica advance +5, Outer-God-Life +6, Command Spell +2)
  let roundPowerBonus =
    r.roundTotalPowerAdjustments?.round === s.round.roundNumber
      ? (r.roundTotalPowerAdjustments.byPlayer[playerId] ?? 0)
      : 0;
  for (const o of liveOngoing(s)) {
    for (const mod of o.ruleModifiers ?? []) {
      const def = mod.definition as { rule?: string; operation?: string; value?: unknown; scope?: { subject?: string } } | undefined;
      if (
        mod.controllerId === playerId &&
        def?.rule === 'battle.totalPower' &&
        def?.operation === 'add' &&
        typeof def?.value === 'number' &&
        Number.isFinite(def.value) &&
        (!def.scope || def.scope.subject === 'controller')
      ) {
        roundPowerBonus += def.value;
      }
    }
  }
  if (roundPowerBonus !== 0) {
    const sign = roundPowerBonus > 0 ? `+${roundPowerBonus}` : `${roundPowerBonus}`;
    tokens.push({
      id: 'round.total_power_bonus',
      labelZh: roundPowerBonus > 0 ? '合计威力+' : '合计威力-',
      stacks: Math.abs(roundPowerBonus),
      tone: roundPowerBonus > 0 ? 'buff' : 'debuff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: s.round.roundNumber,
      summaryZh: `本回合合计威力 ${sign}`,
      iconKey: 'power',
    });
  }
  const seen = new Set<string>(tokens.map(t => t.id));
  for (const st of statusesOf(s)) {
    if ((st.targetPlayerId ?? st.sourceControllerId) !== playerId || seen.has(st.id) ||
        (st.targetPlayerId !== undefined && !hasPlayerStatus(s, playerId, st.id))) continue;
    seen.add(st.id);
    tokens.push({
      id: st.id,
      labelZh: st.id === 'poisoned' ? '中毒' : st.id,
      stacks: st.stacks,
      tone: 'neutral',
      visibility: 'public',
      cleanup: st.expiresAtRound !== undefined ? 'expire_at_round_end' : 'while_source_active',
      ...(st.expiresAtRound !== undefined ? { expiresAtRound: st.expiresAtRound } : {}),
      iconKey: inferTokenIconKey(st.id, 'neutral'),
    });
  }
  for (const key of r.playerStatusKeysByPlayer?.[playerId] ?? []) {
    if (seen.has(key)) continue;
    seen.add(key);
    tokens.push({
      id: key,
      labelZh: key,
      stacks: 1,
      tone: 'neutral',
      visibility: 'public',
      cleanup: 'permanent',
      iconKey: inferTokenIconKey(key, 'neutral'),
    });
  }
  return tokens.length ? tokens : undefined;
}

function projectCardResidualMeta(
  s: GameState,
  c: GameState['cards'][number],
): ProjectedResidualMeta | undefined {
  if (!['field', 'attack_area'].includes(c.zone)) return undefined;
  const r = runtime(s);
  const physicalState = r.cardState[c.instanceId];
  const def = definition(s, c.instanceId);
  const residualAbility = def?.abilities.find(a =>
    a.kind === 'residual' && !['discard_at_round_end', 'close_at_round_end'].includes(str(a.lifecycle?.cleanup)));
  const hasBoardAnchor = typeof physicalState?.boardLocationId === 'string' && physicalState.boardLocationId.length > 0;
  const temporaryCommanderResidue = hasCommanderResidue(s, c);
  if (!hasBoardAnchor && !residualAbility && !temporaryCommanderResidue) return undefined;
  const controllerId = c.controllerPlayerId ?? c.ownerPlayerId;
  const bindingTarget: ResidualBindingTarget = hasBoardAnchor
    ? { kind: 'location', locationId: physicalState!.boardLocationId! }
    : { kind: 'player', playerId: controllerId };
  const rawCleanup = temporaryCommanderResidue ? 'discard_at_round_end' : str(residualAbility?.lifecycle?.cleanup);
  const cleanupPolicy: ProjectedResidualMeta['cleanupPolicy'] =
    rawCleanup === 'expire_after_duration' || rawCleanup === 'close_at_round_end' || rawCleanup === 'discard_at_round_end' || rawCleanup === 'manual'
      ? rawCleanup
      : 'remain_active';
  const currentLocationId = physicalState?.boardLocationId ?? player(s, controllerId).locationId;
  const hasActivePhaseAbility = !!def?.abilities.some(a => a.kind === 'phase_action' || (a.kind === 'residual' && !!a.activation.phase));
  return {
    isResidual: true,
    ownerPlayerId: c.ownerPlayerId,
    controllerPlayerId: controllerId,
    bindingTarget,
    currentLocationId: currentLocationId ?? null,
    cleanupPolicy,
    hasActivePhaseAbility,
  };
}

export function projectAbilityState(s: GameState, viewerId: string): AbilityPlayerView {
  const r = runtime(s); const ongoing = liveOngoing(s); const exists = s.players.some(p => p.id === viewerId);
  const staged = Object.entries(peekStagedAttacks(s))
    .filter(([playerId]) => playerId === viewerId)
    .map(([playerId, cards]) => ({
      playerId,
      cards: cards.map((entry) => ({
        ...entry,
        slotKind: (isRequiredAdditionalPlayCard(s, entry.cardInstanceId) || isExemptFromAttackPlayLimit(s, entry.cardInstanceId)
          ? 'additional' : 'ordinary') as 'ordinary' | 'additional',
      })),
    }));
  const exposedIntel = projectExposedIntelForViewer(s, viewerId);
  const projectedAbilityStates: ProjectedAbilityState[] = [];
  const derivedReferenceCards: DerivedReferenceCardView[] = [];
  for (const p of s.players) {
    if (p.id !== viewerId && !r.revealedServants.includes(p.id)) continue;
    const character = r.pack.characters?.[p.servantCardId];
    if (!character) continue;
    const presentDefs = new Set(s.cards.filter(c => c.ownerPlayerId === p.id).map(c => c.definitionId));
    const candidateCardIds = [...character.cardIds];
    const hasRulerBinding = candidateCardIds.some(cardId => r.pack.cards[cardId]?.abilities.some(isRulerSealBindingSemantic));
    const hasRulerUseInDefs = [...candidateCardIds, ...presentDefs].some(cardId => r.pack.cards[cardId]?.abilities.some(isRulerSealUseSemantic));
    if (hasRulerBinding && !hasRulerUseInDefs) {
      const sealDef = findRulerSealUseCardDef(r.pack, p.servantCardId);
      if (sealDef && !candidateCardIds.includes(sealDef.id)) candidateCardIds.push(sealDef.id);
    }
    for (const cardId of candidateCardIds) {
      if (presentDefs.has(cardId)) continue;
      const def = r.pack.cards[cardId];
      if (!def) continue;
      derivedReferenceCards.push({
        ownerPlayerId: p.id,
        definitionId: cardId,
        name: def.name,
        cardType: def.cardType,
        printedText: def.abilities.map(ability => ability.printedClause).filter(Boolean).join('\n'),
        cardFace: structuredClone(def.cardFace),
      });
    }
  }
  const view: AbilityPlayerView = { revision: r.revision, phase: s.round.activePhase, round: s.round.roundNumber,
    ...(exposedIntel ? { exposedIntelByPlayer: exposedIntel } : {}),
    ...(derivedReferenceCards.length ? { derivedReferenceCards } : {}),
    legalActions: exists ? getLegalActions(s, viewerId) : [],
    terrainSlots: Object.fromEntries(getEnabledLocations(s.map,s.locationConfig).filter(l=>l.terrainBonuses?.length).map(l=>[l.id,{bonuses:[...l.terrainBonuses!],occupants:occupiedTerrainSlots(s,l.id)}])),
    ...(exists && regularTurn(s, viewerId) ? { actionTurn: regularTurn(s, viewerId)! } : {}),
    players: s.players.map(p => {
      const character = r.pack.characters?.[p.servantCardId];
      const knownCardIds = character ? [...character.cardIds] : [];
      if (character && knownCardIds.some(cardId => r.pack.cards[cardId]?.abilities.some(isRulerSealBindingSemantic)) &&
        !knownCardIds.some(cardId => r.pack.cards[cardId]?.abilities.some(isRulerSealUseSemantic))) {
        const sealDef = findRulerSealUseCardDef(r.pack, p.servantCardId);
        if (sealDef && !knownCardIds.includes(sealDef.id)) knownCardIds.push(sealDef.id);
      }
      const servantPackage = character ? {
        id: character.id,
        name: character.name,
        class: morganAvalonActive(s,p.id) ? 'Berserker' : character.class ?? 'Servant',
        publicInformation: structuredClone(character.publicInformation),
        skillCards: character.cardIds.filter(cardId => r.pack.cards[cardId]?.cardType === 'servant_skill').map(cardId => ({
          id: cardId, name: r.pack.cards[cardId]!.name,
          printedText: r.pack.cards[cardId]!.abilities.map(ability => ability.printedClause).filter(Boolean).join('\n'),
          cardFace: r.pack.cards[cardId]!.cardFace,
        })),
        knownCardDefinitions: knownCardIds.map(cardId => ({
          id: cardId, name: r.pack.cards[cardId]!.name,
          printedText: r.pack.cards[cardId]!.abilities.map(ability => ability.printedClause).filter(Boolean).join('\n'),
          cardFace: r.pack.cards[cardId]!.cardFace,
        })),
      } : r.pack.servantPackage;
      const playerTokens = projectPlayerTokens(s, p.id);
      return { id: p.id, seat: p.seat, mana: p.mana, vp: p.vp, commandSpells: Number((p as unknown as { commandSpells?: number }).commandSpells ?? 3), masterCardId: p.masterCardId,
        ...(hasEffectDefeat(s, p.id) ? { effectDefeated: true } : {}),
        ...(p.locationId ? { locationId: p.locationId } : {}), handCount: s.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'hand').length,
        deckCount: s.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'deck').length,
        ...(playerTokens ? { tokens: playerTokens } : {}),
        ...(r.revealedServants.includes(p.id) && servantPackage && p.servantCardId === servantPackage.id
          ? { servantPackage: {...structuredClone(servantPackage),
            ...(molayIsForeigner(s,p.id) ? {class:'Foreigner'} : {}),
            ...(molayFridayActive(s,p.id) ? {publicInformation:{...servantPackage.publicInformation,gender:'female'}} : {})} } : {}) };
    }), cards: [],
    ...(staged.length ? { stagedAttacks: staged } : {}),
    ...(exists ? { playSummary: {
      cardsPlayedThisRound: r.playCounters?.round === s.round.roundNumber ? r.playCounters.cardsPlayedByPlayer[viewerId] ?? 0 : 0,
      attacksDeclaredThisRound: attacksDeclaredThisRound(s, viewerId),
      attackAreaOccupancy: s.cards.filter(c => c.controllerPlayerId === viewerId && c.zone === 'attack_area').length,
      attackAllowance: attackPlayAllowance(s, viewerId),
    }, playDiagnostics: s.cards
      .filter(c => c.controllerPlayerId === viewerId && ['hand', 'skill'].includes(c.zone))
      .flatMap(c => [false, true].map(faceDown => {
        const classification = cardPlayClassification(s, c.instanceId);
        let reasonCode = playFailure(s, viewerId, c.instanceId, faceDown);
        if (reasonCode === 'play_requirement') {
          const def = definition(s, c.instanceId);
          const reqs = def ? def.playRequirements.concat(nodes(def.cardFace.requirements)).filter(req => str(req.type)) : [];
          const failed = reqs.find(req => !condition(s, context(s, c.instanceId, ''), req));
          if (failed?.type === 'skill_zone_mana_at_least') reasonCode = 'skill_zone_mana_at_least';
        }
        return { cardInstanceId: c.instanceId, faceDown, ...classification, ...(reasonCode ? { reasonCode } : {}) };
      })) } : {}) };
  const d = hasPendingDecisionReadShape(r.pendingDecision) ? r.pendingDecision : undefined;
  const revealContext = d && !d.interaction ? d.context : undefined;
  const revealAbility = revealContext && definition(s, revealContext.sourceCardId)?.abilities.find(ability => ability.id === revealContext.abilityId);
  const revealSource = revealContext && s.cards.find(candidate => candidate.instanceId === revealContext.sourceCardId);
  const currentRevealIds = new Set(d && revealAbility && revealSource?.controllerPlayerId === d.controllerId &&
    (revealAbility.activation.requiresSourceState !== 'active' || active(s, revealSource.instanceId)) &&
    validHandRevealBindings(s, d.context, revealAbility, true)
    ? pendingRevealedHands(s, d).filter(entry => !isProtectedFromOpponentEffects(s, entry.ownerPlayerId, d.controllerId))
      .map(entry => entry.cardId) : []);
  const recentHandReveal = lastHandReveal(s);
  if (recentHandReveal) view.lastHandReveal = recentHandReveal;
  const privatelyInspectedCardIds = new Set(
    d?.interaction?.kind === 'same_battlefield_private_hand_return_v1' && d.controllerId === viewerId ? d.candidates : [],
  );
  for (const c of s.cards) {
    if (c.zone === 'deck' || isClosedTemporarySource(s, c.instanceId)) continue;
    const privateZone = ['hand', 'skill', 'looked_cards'].includes(c.zone);
    const handRevealed = c.zone === 'hand' && ongoing.some(effect =>
      effect.controllerId === c.ownerPlayerId && effect.publicZones.includes('hand'));
    // The historical intel UI needs the face for this already published
    // physical skill. Private or unshown skill cards remain absent.
    const publishedWitherSource = c.zone === 'skill' && c.definitionId === 'servant.hassanser.skill.sc-hassanser-2' &&
      (r.cardExposureLedger ?? []).some(entry => entry.scope === 'public' && entry.instanceId === c.instanceId &&
        entry.definitionId === c.definitionId && entry.ownerPlayerId === c.ownerPlayerId);
    const isPublic = handRevealed || publishedWitherSource || currentRevealIds.has(c.instanceId) || !privateZone &&
      (c.visibility.scope === 'public' || ongoing.some(o => o.controllerId === c.ownerPlayerId && o.publicZones.includes(c.zone)));
    const own = c.ownerPlayerId === viewerId;
    const privatelyInspected = privatelyInspectedCardIds.has(c.instanceId) && c.zone === 'hand';
    if (!own && !privatelyInspected && !isPublic && !['field', 'attack_area'].includes(c.zone)) continue;
    const physicalState = runtime(s).cardState[c.instanceId];
    const faceDown = !handRevealed && physicalState?.faceDown;
    const hidden = !own && !privatelyInspected && (!isPublic || faceDown);
    // Opaque battlefield slot ids do not reveal definition ids embedded in legacy instance ids.
    let currentManaCost: number | null = null;
    if (!hidden) {
      try {
        if (!isGilBabylonSource(s,c.instanceId) || physicalState?.values?.[BABYLON_CHOICE] !== undefined)
          currentManaCost = cardManaCost(s, c.instanceId);
        else if (own) {
          const choice = peekStagedAttacks(s)[viewerId]?.find(play=>play.cardInstanceId===c.instanceId);
          if (choice && babylonOption(choice)) currentManaCost = quotePlay(s,choice);
        }
      } catch { /* Unavailable cost is explicit, never free. */ }
    }
    const temporary = physicalState?.temporaryAttack;
    const printedFace = !hidden && temporary ? definition(s, c.instanceId) : undefined;
    const temporaryText = printedFace?.abilities.map(ability => ability.printedClause).filter(Boolean).join('\n');
    let temporaryPower: number | undefined;
    if (printedFace) {
      try { temporaryPower = printedCardPower(s, c.instanceId).value; } catch { /* Omit unavailable printed power. */ }
    }
    const cardAbilityStates = !hidden ? projectCardAbilityStates(s, viewerId, c) : [];
    if (cardAbilityStates.length) projectedAbilityStates.push(...cardAbilityStates);
    const usageStates = cardAbilityStates
      .filter((entry): entry is ProjectedAbilityState & { usageState: AbilityUsageLifecycleState } => entry.usageState !== undefined)
      .map((entry) => ({ abilityId: entry.abilityId, state: entry.usageState }));
    const playLife = !hidden && ['hand', 'skill'].includes(c.zone) && (c.controllerPlayerId ?? c.ownerPlayerId) === viewerId
      ? projectCardPlayLifecycle(s, viewerId, c.instanceId)
      : undefined;
    const exposureEntry = own ? (r.cardExposureLedger ?? []).find(entry => entry.instanceId === c.instanceId) : undefined;
    const ownerKnownExposure = own
      ? (exposureEntry?.scope === 'public' || physicalState?.revealedByFaceUpPlay
          ? 'public_revealed'
          : exposureEntry?.scope === 'private_viewers' && exposureEntry.ownerNotified
            ? 'rule_authorized_peek_notice'
            : 'none')
      : undefined;
    let currentPower: number | undefined;
    if (!hidden && ['field', 'attack_area', 'hand', 'skill'].includes(c.zone)) {
      try { currentPower = calculateCardPower(s, c.instanceId).value; } catch { /* Omit unavailable power. */ }
    }
    const cardTokens = !hidden && physicalState?.tokens?.length
      ? physicalState.tokens
        .filter(t => t.visibility === 'public' || own || c.controllerPlayerId === viewerId)
        .map(t => ({ ...t, iconKey: t.iconKey ?? inferTokenIconKey(t.id, t.tone) }))
      : undefined;
    const residualMeta = !hidden ? projectCardResidualMeta(s, c) : undefined;
    view.cards.push({ instanceId: hidden ? `hidden-field-${s.cards.indexOf(c)}` : c.instanceId,
      ...(!hidden && (own || privatelyInspected || isPublic) ? { definitionId: c.definitionId } : {}), ownerPlayerId: c.ownerPlayerId,
      controllerPlayerId: c.controllerPlayerId, zone: c.zone,
      ...(!hidden ? { currentManaCost, publiclyVisible: isPublic } : {}),
      ...(!hidden && currentPower !== undefined ? { currentPower } : {}),
      ...(cardTokens?.length ? { tokens: cardTokens } : {}),
      ...(residualMeta ? { residual: residualMeta } : {}),
      ...(!hidden && c.zone === 'removed_from_game' && physicalState?.removedForCounterKey
        ? { removedForCounterKey: physicalState.removedForCounterKey } : {}),
      ...(!hidden && isRequiredAdditionalPlayCard(s, c.instanceId) ? { requiredAdditionalPlay: true } : {}),
      ...(playLife ? { playLifecycle: playLife.playLifecycle, ...(playLife.exhaustedReasonZh ? { exhaustedReasonZh: playLife.exhaustedReasonZh } : {}) } : {}),
      ...(usageStates.length ? { abilityUsageStates: usageStates } : {}),
      ...(ownerKnownExposure !== undefined ? { ownerKnownExposure } : {}),
      ...(printedFace && temporary ? { temporaryAttack: {
        name: printedFace.name,
        ...(currentManaCost !== null ? { cost: currentManaCost } : {}),
        ...(temporaryPower !== undefined ? { basePower: temporaryPower } : {}),
        attributes: getEffectiveCardAttributes(s, c.instanceId),
        basic: temporary.basic,
        ...(temporaryText ? { printedText: temporaryText } : {}),
      } } : {}),
      ...(!hidden && ['field','attack_area'].includes(c.zone) && physicalState?.boardLocationId ? {boardLocationId:physicalState.boardLocationId} : {}),
      ...(faceDown ? { faceDown: true } : {}),
      ...(!hidden && physicalState?.reversed ? { reversed: true } : {}),
      ...(!hidden && (() => {
        const eff = getEffectiveCardAttributes(s, c.instanceId);
        const rawPrinted = definition(s, c.instanceId)?.cardFace.attributes;
        const printed = Array.isArray(rawPrinted) ? rawPrinted.filter((a): a is string => typeof a === 'string') : [];
        return physicalState?.attributeOverrides !== undefined || eff.length !== printed.length || eff.some((a, i) => a !== printed[i]);
      })() ? { attributeOverrides: getEffectiveCardAttributes(s,c.instanceId) } : {}) });
  }
  if (projectedAbilityStates.length) view.abilityStates = projectedAbilityStates;
  if (d) {
    if (d.controllerId === viewerId) {
      const projectedCandidates = d.context.abilityId===SKADI_HURRICANE ? skadiHurricaneDecisionOptions(s,d) : d.context.abilityId===CARMILLA_TORTURE ? carmillaDarkSlots(s,d.context) : d.target.id === MOLAY_CLOSE_TARGET ? molayCloseOptions(s,d.context) : d.target.id === RYOUMA_EXTRA_PLAY ? ryoumaExtraPlayOptions(s,d.context) : d.target.id === RYOUMA_DRAGON_DISCARD ? ryoumaDiscardOptions(s, viewerId) : isNurseryGriefDecision(d) ? nurseryGriefPendingOptions(s, d) : (d.interaction || d.skillUseGuard) ? d.candidates : candidates(s, d.context, d.target).filter(id => d.candidates.includes(id));
      const playBudget = pendingPlayBudget(s, d, projectedCandidates);
      const sourceCardInstanceId = d.interaction?.sourceCardInstanceId ?? d.context.sourceCardId;
      // An opaque battlefield slot is not a visible source identity.
      const sourceVisible = !d.context.curseGuardPlay?.dark && view.cards.some((card) =>
        card.instanceId === sourceCardInstanceId && card.definitionId !== undefined);
      const targetPurpose = inferPendingDecisionTargetPurpose(s, d);
      view.pendingDecision = { id: d.id, candidates: [...projectedCandidates], min: d.min, max: d.max,
        targetPurpose,
        ...(playBudget ? { playBudget } : {}),
        ...(sourceVisible ? { sourceCardInstanceId, abilityId: d.interaction?.abilityId ?? d.context.abilityId } : {}),
        ...(d.interaction ? {
          template: d.interaction.template,
          createdRevision: d.interaction.createdRevision, visibility: d.interaction.visibility, cancelPolicy: d.interaction.cancelPolicy,
        } : {}) };
    } else view.waitingLabel = '等待响应结算';
  } else if (r.responseWindows[0]) {
    const w = r.responseWindows[0];
    if (w.controllerId === viewerId) view.responseWindow = { id: w.id, kind: w.kind, opens: w.opens };
    else view.waitingLabel = '等待响应结算';
  } else if (r.hostRequests.length) view.waitingLabel = '等待主持人裁决';
  else if (battleDrawnPhaseWindow(s)) {
    const window = battleDrawnPhaseWindow(s)!;
    if (window.playerId === viewerId) view.responseWindow = { id: window.id, kind: 'drawn_card_phase', opens: 'battle_drawn_card_phase' };
    else view.waitingLabel = '等待响应结算';
  }
  return view;
}
function dispatch(s: GameState, playerId: string, command: AbilityCommand): void {
  const r = runtime(s); const legal = getLegalActions(s, playerId);
  if (!command || typeof command !== 'object') reject('illegal_action', 'Invalid command');
  if ('faceDown' in command && typeof command.faceDown !== 'boolean') reject('illegal_action', 'Invalid card face');
  switch (command.type) {
    case 'normal_move':
    case 'skip_normal_move':
    case 'complete_empty_regular_play': {
      if (!legal.some(action => action.type === command.type &&
        (action.type !== 'normal_move' || command.type === 'normal_move' && action.locationId === command.locationId))) {
        reject('illegal_action_turn', 'The action-turn step is not available');
      }
      const turn = regularTurn(s, playerId)!;
      if (command.type === 'normal_move') {
        const moved = normalMovementResult(s, playerId, command.locationId);
        if (!moved?.moved) reject('illegal_movement', 'The movement destination is not legal');
        const from = player(s, playerId).locationId;
        const preEntry = preEntryEngagedPlayerIds(s, from, command.locationId);
        Object.assign(s, moved.nextState);
        writeActionTurn(s, playerId, { ...turn, movement: 'moved' });
        recordMovementForAbilityRuntime(s, playerId, from, command.locationId, true);
        processEvent(s, { id: nextId(s, 'enter-location'), type: 'after_controller_enters_location', playerId, locationId: command.locationId, locationChanged: from !== command.locationId, preEntryEngagedPlayerIds: preEntry });
      } else if (command.type === 'skip_normal_move') {
        writeActionTurn(s, playerId, { ...turn, movement: 'skipped' });
      } else {
        writeActionTurn(s, playerId, { ...turn, regularPlay: 'complete' });
      }
      break;
    }
    case 'play_card': {
      const owned = s.cards.find(c => c.instanceId === command.cardInstanceId && c.controllerPlayerId === playerId);
      if (!owned) reject('illegal_action', 'Card is not available');
      const failure = playFailure(s, playerId, command.cardInstanceId, command.faceDown === true);
      if (failure) reject(failure, 'Card cannot be played in the current state');
      if (!legal.some(a => a.type === 'play_card' && a.cardInstanceId === command.cardInstanceId && !!a.faceDown === !!command.faceDown)) reject('illegal_action', 'Card play is not available');
      if (isNurseryGriefSource(s, command.cardInstanceId)) {
        stageNurseryGriefChoice(s, playerId, command.cardInstanceId, false);
        break;
      }
      const grantedCombatPlay = !command.faceDown && phase(s) === 'combat' && hasAddedCombatPlayPhase(s, playerId, command.cardInstanceId);
      playBatch(s, playerId, [command], grantedCombatPlay ? 'effect' : 'regular');
      break;
    }
    case 'stage_attack_card': {
      const owned = s.cards.find(c => c.instanceId === command.cardInstanceId && c.controllerPlayerId === playerId);
      if (!owned) reject('illegal_action', 'Card is not available');
      if (phase(s) === 'combat' && hasAddedCombatPlayPhase(s, playerId, command.cardInstanceId)) reject('illegal_action', 'Combat-granted card play must use play_card');
      const currentStaged = stagedAttacks(s)[playerId] ?? [];
      const allowRequiredAdditional = isRequiredAdditionalPlayCard(s, command.cardInstanceId) && currentStaged.some((entry) =>
        entersAttackArea(s, entry.cardInstanceId) && !isExemptFromAttackPlayLimit(s, entry.cardInstanceId));
      if (!sasakiAppendBatchAllowed(s, playerId, [...currentStaged, { type:'play_card', cardInstanceId:command.cardInstanceId, faceDown:command.faceDown === true }])) {
        reject('append_only', 'Triple Blade requires two distinct face-up Agility attacks in the same batch');
      }
      const failure = playFailure(s, playerId, command.cardInstanceId, command.faceDown === true, false, false, false, allowRequiredAdditional);
      if (failure) reject(failure, 'Card cannot be staged in the current state');
      if (!entersAttackArea(s, command.cardInstanceId)) reject('not_attack_card', 'Only attack cards can be staged');
      if (!legal.some(a => a.type === command.type && a.cardInstanceId === command.cardInstanceId && !!a.faceDown === !!command.faceDown)) reject('illegal_action', 'Card staging is not available');
      if (isGilBabylonSource(s,command.cardInstanceId)) {
        openBabylonDecision(s,playerId,command.cardInstanceId);
        break;
      }
      const staged = stagedAttacks(s);
      staged[playerId] = [...(staged[playerId] ?? []), { type: 'play_card', cardInstanceId: command.cardInstanceId, ...(command.faceDown ? { faceDown: true } : {}) }];
      break;
    }
    case 'confirm_staged_attack': {
      const staged = stagedAttacks(s);
      const choices = staged[playerId] ?? [];
      if (!choices.length || !legal.some(a => a.type === 'confirm_staged_attack')) reject('illegal_action', 'No staged attack can be confirmed');
      const jabberwock = choices.find(choice => isNurseryGriefSource(s, choice.cardInstanceId));
      if (jabberwock) {
        stageNurseryGriefChoice(s, playerId, jabberwock.cardInstanceId, true);
        break;
      }
      playBatch(s, playerId, choices);
      // Triggered effects may replace the transactional modeState while the batch resolves.
      delete stagedAttacks(s)[playerId];
      break;
    }
    case 'cancel_staged_attack': {
      const staged = stagedAttacks(s);
      if (!staged[playerId]?.length || !legal.some(a => a.type === 'cancel_staged_attack')) reject('illegal_action', 'No staged attack can be cancelled');
      delete staged[playerId];
      break;
    }
    case 'activate_ability': {
      const requestedSource = s.cards.find((candidate) =>
        candidate.instanceId === command.cardInstanceId && candidate.controllerPlayerId === playerId);
      const requestedAbility = requestedSource
        ? runtime(s).pack.cards[requestedSource.definitionId]?.abilities.find((ability) => ability.id === command.abilityId)
        : undefined;
      if (requestedAbility) {
        const denied=activationContractFailure(s,command.cardInstanceId,requestedAbility);
        if (denied) reject(denied.code,denied.message);
      }
      if (requestedAbility && isCardZoneCoreDirectActionRouteCandidate(requestedAbility) &&
        !isCardZoneCoreDirectActionSemantic(requestedAbility)) {
        reject('resolution_failed', 'Unsupported Card Zone result-binding semantic shape.');
      }
      if (requestedAbility && isResultBindingProductionBridgeRouteCandidate(requestedAbility) &&
        !isResultBindingProductionBridgeSemantic(requestedAbility)) {
        reject('resolution_failed', 'Unsupported result-binding production bridge semantic shape.');
      }
      if (!legal.some(a => a.type === command.type && a.cardInstanceId === command.cardInstanceId && a.abilityId === command.abilityId)) reject('illegal_action', 'Ability is not available');
      const ctx = context(s, command.cardInstanceId, command.abilityId); ctx.variables = command.variables ?? {};
      if(ctx.abilityId===SKADI_HURRICANE){
        if(Object.keys(ctx.variables).length || !canBeginSkadiHurricane(s,ctx)) reject('illegal_action','Skadi Hurricane is unavailable');
        r.pendingDecision={id:nextId(s,'skadi-hurricane-pair'),controllerId:playerId,target:SKADI_HURRICANE_PAIR,
          candidates:skadiHurricanePairOptions(s,ctx),min:2,max:2,context:ctx,remainingEffects:[]};
      } else if (ctx.abilityId===SKADI_STAGED_THORN){
        const opponent=skadiDeathThornTarget(s,ctx);
        if(!opponent || Object.keys(ctx.variables).length)reject('illegal_action','Skadi Death Thorn is unavailable');
        r.usedAbilities[ctx.sourceCardId+':'+ctx.abilityId]=s.round.roundNumber;
        r.abilityUsage[skadiThornSettled(s.round.roundNumber,ctx.controllerId)]=1;
        resolveEffect(s,{...ctx,selections:{lone_opponent:[opponent]}},SKADI_THORN_EFFECT);
      } else if (ctx.abilityId===CARMILLA_TORTURE) {
        const slots=carmillaDarkSlots(s,ctx);
        if (!slots.length || Object.keys(ctx.variables).length) reject('illegal_action','Carmilla Torture is unavailable');
        r.pendingDecision={id:nextId(s,'carmilla-torture'),controllerId:playerId,target:CARMILLA_TORTURE_TARGET,
          candidates:slots,min:0,max:1,context:ctx,remainingEffects:[]};
      } else executeAbility(s, ctx, true);
      break;
    }
    case 'choose_target': {
      const d = r.pendingDecision;
      if (!d || d.controllerId !== playerId || d.id !== command.decisionId) reject('illegal_decision', 'Decision is not available');
      if (!hasPendingDecisionReadShape(d)) reject('resolution_failed', 'Corrupt pending decision metadata');
      const selected = command.selectedIds;
      if (d.skillUseGuard || d.target.id === CURSE_GUARD_TARGET) { settleCurseGuardChoice(s,d,playerId,selected); break; }
      if (d.context.abilityId===MORDRED_HELM_PLAY || [MORDRED_HELM_TARGET,MORDRED_HELM_VALUE].includes(str(d.target.id))) {
        if (!validMordredHelmDecision(s,d) || !Array.isArray(selected) || selected.length>1 ||
            selected.some(id=>!d.candidates.includes(id))) reject('illegal_target','Choose one current helm option or cancel');
        delete r.pendingDecision;
        if (!selected.length) break;
        if (d.target.id===MORDRED_HELM_VALUE) {
          settleMordredHelmPlay(s,d.context,d.context.selections[MORDRED_HELM_TARGET]![0]!,Number(selected[0]!.split(':')[1]));
        }else{
          const targetId=selected[0]!;
          if(card(s,targetId).definitionId===MORDRED_NP && mordredHelmPrintedActions(s,targetId).some(a=>a.id===MORDRED_BURST_ACTION))
            stageMordredHelmDecision(s,{...d.context,selections:{[MORDRED_HELM_TARGET]:[targetId]}},targetId);
          else settleMordredHelmPlay(s,d.context,targetId);
        }
        break;
      }
      if (d.target.id === BABYLON_CHOICE || d.context.abilityId === BABYLON_CHOICE) {
        if (!validBabylonDecision(s,d) || !Array.isArray(selected) || selected.length !== 1 || !d.candidates.includes(selected[0]!)) {
          reject('illegal_target','Select one current Babylon option');
        }
        delete r.pendingDecision;
        if (selected[0] !== BABYLON_CANCEL) {
          const staged = stagedAttacks(s);
          const play: BabylonPlay = {type:'play_card',cardInstanceId:d.context.sourceCardId,gilBabylonChoice:selected[0]!};
          staged[playerId] = [...(staged[playerId] ?? []), play];
        }
        break;
      }
      if (d.target.id===ISKANDAR_DISCARD_EVENT || d.target.id===ISKANDAR_PLACE_EVENT) {
        if (!validIskandarDecision(s,d) || !Array.isArray(selected) || selected.length!==1 || !d.candidates.includes(selected[0]!))
          reject('illegal_target','Select exactly one current event option');
        const loc=player(s,playerId).locationId!;
        const selectedId=selected[0]!;
        delete r.pendingDecision;
        if (d.target.id===ISKANDAR_DISCARD_EVENT) {
          const pick=iskandarPlacementOptions(s,loc).find(o=>o.id===selectedId)!;
          const existing=listEventRuleCandidates(s,r.pack,['event_battlefield']).find(c=>c.token.split(':')[2]===String(pick.index));
          if (!existing) reject('invalid_target','The chosen event is no longer at this battlefield');
          moveEventRuleCandidate(s,r.pack,existing.token,'event_discard');
          const drawn=s.eventDeck!.splice(0,2);
          if (!drawn.every(id=>r.pack.eventCatalog?.[id])) reject('invalid_state','Unrecognized event definition');
          r.eventRuleZoneRevision++;
          openIskandarDecision(s,{...d.context,selections:{iskandarDrawn:drawn,iskandarLocation:[loc]}},ISKANDAR_PLACE_EVENT,
            drawn.map((id,index)=>({id:'iskandar-drawn:'+index,label:iskandarEventName(s,id)})));
        } else {
          const drawn=d.context.selections.iskandarDrawn!, index=selectedId==='iskandar-drawn:0'?0:1;
          const kept=drawn[index]!, other=drawn[1-index]!;
          const deck=s.eventDeck??=[];
          deck.unshift(kept);
          const candidate=listEventRuleCandidates(s,r.pack,['event_deck']).find(o=>o.token.split(':')[2]==='0');
          if (!candidate) reject('invalid_state','There is no selected event to place');
          moveEventRuleCandidate(s,r.pack,candidate.token,'event_battlefield',{locationId:loc,visibility:'public'});
          deck.push(other);
          s.eventDeck=pickRandom(s,deck,deck.length);
          r.eventRuleZoneRevision++;
        }
        break;
      }
      if (d.target.id===MOLAY_CLOSE_TARGET) {
        if (!validMolayClose(s,d) || !Array.isArray(selected) || selected.length!==1 || !d.candidates.includes(selected[0]!))
          reject('illegal_target','Pilgrimage requires exactly one eligible attack to close');
        delete r.pendingDecision;
        const id=selected[0]!, physical=card(s,id);
        if (physical.definitionId===MOLAY_OUTER_LIFE && physical.generatedBy) dissolveMolayOuterLife(s,id);
        else closeOwnAttack(s,playerId,id);
        break;
      }
      if (d.target.id === RYOUMA_EXTRA_PLAY) {
        if (!validRyoumaExtraPlay(s,d) || !Array.isArray(selected) || selected.length > 1 ||
            selected.some(id => !d.candidates.includes(id))) reject('illegal_target','Ryouma additional attack is unavailable');
        delete r.pendingDecision;
        if (selected[0]) playBatch(s,playerId,[{type:'play_card',cardInstanceId:selected[0]}],'effect');
        break;
      }
      if (d.target.id === RYOUMA_DRAGON_DISCARD) {
        if (!validRyoumaDiscard(s,d) || !Array.isArray(selected) || selected.length > d.max ||
            new Set(selected).size !== selected.length || selected.some(id => !d.candidates.includes(id))) {
          reject('illegal_target','Invalid Dragon Wrath hand discards');
        }
        const power = 2 * selected.filter(id => getEffectiveCardAttributes(s,id).includes('力量')).length;
        delete r.pendingDecision;
        for (const id of selected) moveCard(s,id,'discard');
        if (power) {
          const source = r.cardState[d.context.sourceCardId]!;
          const existing = source.roundPowerBonus;
          source.roundPowerBonus = {round:s.round.roundNumber,amount:power+(existing?.round===s.round.roundNumber?existing.amount:0),
            sourceAbilityId:RYOUMA_DRAGON_WRATH};
        }
        break;
      }
      if (isNurseryGriefDecision(d)) {
        if (!validNurseryGriefDecision(s,d) || !Array.isArray(selected) || selected.length > 1 ||
            selected.some(id => !d.candidates.includes(id))) reject('illegal_target','Invalid Jabberwock selection');
        delete r.pendingDecision;
        if (!selected.length) break;
        const ctx = d.context;
        if (d.target.id === NURSERY_GRIEF_SELECT_CARD) {
          stageNurseryGriefChoice(s, playerId, ctx.sourceCardId, ctx.variables.staged === 1, selected[0]);
        } else {
          playBatch(s, playerId, nurseryGriefChoices(s,d), 'regular', false, false, ['hand','skill'], false, 0,
            {sourceId:ctx.sourceCardId, cardId:ctx.selections.grief![0]!, recipientId:selected[0]!});
          if (ctx.variables.staged === 1) delete stagedAttacks(s)[playerId];
        }
        break;
      }
      if (d.target.id===NITO_RESTORE_TARGET) { finishNitocrisRestoration(s,d,selected); break; }
      if (d.target.id===MORGAN_AVALON_PAYMENT) { chooseMorganAvalonPayment(s,d,selected); break; }
      if(d.context.abilityId===SKADI_HURRICANE){ chooseSkadiHurricane(s,d,selected); break; }
      if (d.target.id===HIJIKATA_LAW_ORDER) { chooseHijikataLawOrder(s,d,selected); break; }
      if (d.context.abilityId===CARMILLA_TORTURE) { chooseCarmillaTorture(s,d,selected); break; }
      if (d.context.abilityId === ALBION_STARFALL_ABILITY) {
        if (!validStarfallDecision(s, d) || !Array.isArray(selected) || selected.length > 1 ||
          selected.some(id => !d.candidates.includes(id))) reject('illegal_target', 'Albion Starfall destination is not available');
        delete r.pendingDecision;
        if (selected[0]) finishStarfall(s, d.context, selected[0]);
        break;
      }
      if (d.interaction) {
        const meta = d.interaction;
        if (meta.kind === 'battle_luck_discard_choice_v1') {
          const tx = r.pendingBattleCloseDrawPlayTransaction;
          const liveLuckIds = tx ? battleCloseDrawPlayLuckCardIds(s, tx.controllerId) : [];
          const count = node(d.target.count);
          if (!tx || !battleCloseDrawPlayTransactionLiveValid(s, tx) || tx.discardedLuckCardId !== undefined || tx.closeIndex !== 0 || tx.playIndex !== 0 || tx.rewards.length !== 0 ||
              d.controllerId !== tx.controllerId || playerId !== tx.controllerId || d.context.controllerId !== tx.controllerId ||
              d.context.sourceCardId !== tx.sourceCardId || d.context.abilityId !== tx.abilityId ||
              meta.controllerId !== tx.controllerId || meta.sourceCardInstanceId !== tx.sourceCardId || meta.abilityId !== tx.abilityId ||
              meta.template !== 'target' || meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' || meta.createdRevision !== r.revision ||
              meta.continuationRef !== `${d.id}:continuation` || meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'card' ||
              meta.constraints.min !== 1 || meta.constraints.max !== 1 || meta.constraints.distinct !== true || d.target.id !== 'luck_to_discard' ||
              d.target.type !== 'card_instance' || count.min !== 1 || count.max !== 1 || d.min !== 1 || d.max !== 1 || d.remainingEffects.length !== 0 ||
              !exactPlayerArray(meta.luckCardIds, liveLuckIds) || !exactPlayerArray(d.candidates, liveLuckIds) ||
              !Array.isArray(selected) || selected.length !== 1 || !liveLuckIds.includes(selected[0]!)) {
            reject('resolution_failed', 'Corrupt or stale battle Luck discard interaction state');
          }
          delete r.pendingDecision;
          tx.discardedLuckCardId = selected[0]!;
          moveCard(s, selected[0]!, 'discard');
          stageNextBattleCloseDrawPlayCloseChoice(s);
          break;
        }
        if (meta.kind === 'battle_opponent_close_reward_choice_v1') {
          const tx = r.pendingBattleCloseDrawPlayTransaction;
          const opponentId = tx?.opponentIds[tx.closeIndex];
          const liveCandidates = opponentId ? battleCloseDrawPlayCloseCandidateIds(s, opponentId, tx!.controllerId) : [];
          const count = node(d.target.count);
          if (!tx || !battleCloseDrawPlayTransactionLiveValid(s, tx) || !tx.discardedLuckCardId || tx.closeIndex >= tx.opponentIds.length ||
              tx.playIndex !== 0 || opponentId !== meta.opponentId || d.controllerId !== tx.controllerId || playerId !== tx.controllerId ||
              d.context.controllerId !== tx.controllerId || d.context.sourceCardId !== tx.sourceCardId || d.context.abilityId !== tx.abilityId ||
              meta.controllerId !== tx.controllerId || meta.sourceCardInstanceId !== tx.sourceCardId || meta.abilityId !== tx.abilityId ||
              meta.template !== 'target' || meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' || meta.createdRevision !== r.revision ||
              meta.continuationRef !== `${d.id}:continuation` || meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'card' ||
              meta.constraints.min !== 0 || meta.constraints.max !== 1 || meta.constraints.distinct !== true || d.target.id !== 'opponent_attack_to_close' ||
              d.target.type !== 'card_instance' || count.min !== 0 || count.max !== 1 || d.min !== 0 || d.max !== 1 || d.remainingEffects.length !== 0 ||
              !exactPlayerArray(meta.candidateIds, liveCandidates) || !exactPlayerArray(d.candidates, liveCandidates) ||
              !Array.isArray(selected) || selected.length > 1 || new Set(selected).size !== selected.length || selected.some((id) => !liveCandidates.includes(id))) {
            reject('resolution_failed', 'Corrupt or stale battle opponent close/reward interaction state');
          }
          delete r.pendingDecision;
          tx.closeIndex++;
          if (selected.length === 1) {
            const selectedCardId = selected[0]!;
            const refundMana = printedCardManaCost(s, card(s, selectedCardId));
            if (!Number.isSafeInteger(refundMana) || refundMana < 0) reject('resolution_failed', 'Closed attack printed mana cost is invalid');
            closeBattleCloseDrawPlayCard(s, opponentId!, selectedCardId, tx.controllerId);
            grantMana(s, opponentId!, refundMana, { source: 'generic' });
            const reward = { playerId: opponentId!, closedCardId: selectedCardId, refundMana };
            tx.rewards.push(reward);
            r.events.push({ type: 'battle_opponent_attack_closed_with_refund_draw', playerId: opponentId!, controllerId: tx.controllerId,
              sourceCardId: tx.sourceCardId, abilityId: tx.abilityId, cardInstanceId: selectedCardId });
            const provider = acceptedRecycleProvider(s, opponentId!);
            const draw = provider ? context(s, provider.sourceCardId, provider.ability.id)
              : { ...battleCloseDrawPlayContext(tx), controllerId: opponentId! };
            if (drawCardsWithAutomaticRecycle(s, draw, 1, [], id => recordBattleCloseDrawPlayCard(s, tx, reward, id))) {
              tx.pendingDrawDecisionId = runtime(s).pendingDecision!.id;
              break;
            }
          }
          stageNextBattleCloseDrawPlayCloseChoice(s);
          break;
        }
        if (meta.kind === 'battle_drawn_card_optional_play_v1') {
          const tx = r.pendingBattleCloseDrawPlayTransaction;
          const currentPlayerId = tx?.opponentIds[tx.playIndex];
          const reward = tx?.rewards.find((entry) => entry.playerId === currentPlayerId);
          const drawn = reward?.drawnCardId ? s.cards.find((candidate) => candidate.instanceId === reward.drawnCardId) : undefined;
          const count = node(d.target.count);
          if (!tx || !battleCloseDrawPlayTransactionLiveValid(s, tx) || tx.closeIndex !== tx.opponentIds.length || tx.playIndex >= tx.opponentIds.length ||
              currentPlayerId !== meta.playerId || reward?.drawnCardId !== meta.drawnCardId || !drawn || drawn.ownerPlayerId !== currentPlayerId ||
              drawn.controllerPlayerId !== currentPlayerId || drawn.zone !== 'hand' || d.controllerId !== currentPlayerId || playerId !== currentPlayerId ||
              d.context.controllerId !== tx.controllerId || d.context.sourceCardId !== tx.sourceCardId || d.context.abilityId !== tx.abilityId ||
              meta.sourceCardInstanceId !== tx.sourceCardId || meta.abilityId !== tx.abilityId || meta.template !== 'target' || meta.visibility !== 'owner_only' ||
              meta.cancelPolicy !== 'forbidden' || meta.createdRevision !== r.revision || meta.continuationRef !== `${d.id}:continuation` ||
              meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'card' || meta.constraints.min !== 0 || meta.constraints.max !== 1 ||
              meta.constraints.distinct !== true || d.target.id !== 'drawn_card_optional_play' || d.target.type !== 'card_instance' || count.min !== 0 || count.max !== 1 ||
              d.min !== 0 || d.max !== 1 || d.remainingEffects.length !== 0 || d.candidates.length !== 1 || d.candidates[0] !== drawn.instanceId ||
              !Array.isArray(selected) || selected.length > 1 || new Set(selected).size !== selected.length || selected.some((id) => id !== drawn.instanceId) ||
              (selected.length === 1 && !!playFailure(s, currentPlayerId!, drawn.instanceId, false, true, true, true))) {
            reject('resolution_failed', 'Corrupt or stale drawn-card immediate-play interaction state');
          }
          delete r.pendingDecision;
          if (selected.length === 1) {
            playBatch(s, currentPlayerId!, [{ type: 'play_card', cardInstanceId: drawn.instanceId }], 'effect');
            const playedState = runtime(s).cardState[drawn.instanceId];
            if (!playedState || playedState.playedRound !== s.round.roundNumber || playedState.faceDown !== false) reject('resolution_failed', 'Immediate drawn card did not enter authoritative played state');
            const immediatePlayRecord = { transactionId: tx.transactionId, controllerId: tx.controllerId, playerId: currentPlayerId!, cardInstanceId: drawn.instanceId,
              sourceCardId: tx.sourceCardId, abilityId: tx.abilityId, round: s.round.roundNumber };
            rememberBattleCloseDrawImmediatePlayAuthority(s, immediatePlayRecord);
            if (active(s, drawn.instanceId)) playedState.actionAbilityAllowedInCombatRound = s.round.roundNumber;
            (runtime(s).battleCloseDrawImmediatePlayHistory ??= []).push(immediatePlayRecord);
            runtime(s).events.push({ type: 'battle_drawn_card_immediate_played', playerId: currentPlayerId!, sourceCardId: tx.sourceCardId,
              abilityId: tx.abilityId, cardInstanceId: drawn.instanceId });
          }
          const currentTx = runtime(s).pendingBattleCloseDrawPlayTransaction;
          if (!currentTx || currentTx.transactionId !== tx.transactionId) reject('resolution_failed', 'Drawn-card transaction changed');
          currentTx.playIndex++;
          if (selected.length && active(s, drawn.instanceId) &&
              availableCardAbilities(s, drawn.instanceId).some(isDrawnCardPhaseAbility)) {
            currentTx.phaseWindowId = nextId(s, 'battle-drawn-phase');
          }
          stageNextBattleCloseDrawPlayPlayChoice(s);
          break;
        }
        if (meta.kind === 'battlefield_attack_offer_choice_v1') {
          let tx = r.pendingBattlefieldAttackOfferTransaction;
          if (!tx || !isBattlefieldAttackOfferPendingDecisionLiveValid(s, d) ||
              !isBattlefieldAttackOfferServerAuthorityConsistent(s) || !Array.isArray(selected) ||
              selected.length > 1 || selected.some(id => !d.candidates.includes(id))) {
            reject('illegal_target', 'This battlefield attack offer or card is unavailable');
          }
          delete r.pendingDecision;
          if (selected.length === 1) {
            const transactionId = tx.transactionId;
            const stratagem = tx.abilityId === KOTAROU_STRATAGEM_OFFER;
            const selectedCardId = selected[0]!;
            playBatch(s, playerId, [{ type: 'play_card', cardInstanceId: selectedCardId, ...(stratagem ? { faceDown: true } : {}) }], 'effect');
            tx = runtime(s).pendingBattlefieldAttackOfferTransaction;
            if (!tx || tx.transactionId !== transactionId) reject('resolution_failed', 'Battlefield attack offer changed during play');
            if (stratagem) {
              const physical = card(s, selectedCardId);
              const state = runtime(s).cardState[selectedCardId];
              if (physical.zone !== 'attack_area' || physical.controllerPlayerId !== playerId || !state?.faceDown ||
                  state.playedRound !== tx.round) reject('resolution_failed', 'Stratagem play did not produce a live concealed attack');
              runtime(s).usedAbilities[kotarouStratagemKey(s, tx.sourceCardId, selectedCardId)] = tx.round;
            }
            rememberBattlefieldAttackOfferParticipationAuthority(s, tx, playerId, selectedCardId);
            tx.playedPlayerIds.push(playerId);
          }
          tx.nextIndex++;
          rememberBattlefieldAttackOfferProgressAuthority(s, tx);
          stageNextBattlefieldAttackOfferDecision(s);
          break;
        }
        if (meta.kind === 'automatic_recycle_keep_v1') {
          const source = s.cards.find((candidate) => candidate.instanceId === meta.sourceCardInstanceId);
          const ability = source ? abilityDefinition(s, meta.sourceCardInstanceId, meta.abilityId) : undefined;
          const currentCandidates = s.cards.filter((physical) => physical.ownerPlayerId === meta.controllerId && physical.zone === 'discard').map((physical) => physical.instanceId);
          const effect = ability?.effects[0];
          const expectedMax = Math.min(3, Math.max(0, currentCandidates.length - 1));
          const ctxSourceOk = !d.context.sourceCardId || s.cards.some((candidate) => candidate.instanceId === d.context.sourceCardId && candidate.controllerPlayerId === d.context.controllerId);
          if (!source || source.controllerPlayerId !== meta.controllerId || source.zone !== 'skill' || !ability ||
              !isAcceptedAutomaticRecycleKeepGainCounterAbility(ability) || str(effect?.counterKey) !== meta.counterKey ||
              d.controllerId !== meta.controllerId || playerId !== meta.controllerId || !ctxSourceOk ||
              meta.createdRevision !== r.revision || meta.continuationRef !== `${d.id}:continuation` || meta.keepMax !== 3 || meta.gain !== 1 ||
              meta.remainingDraws < 1 || !Number.isSafeInteger(meta.remainingDraws) || meta.constraints.kind !== 'target' ||
              meta.constraints.targetKind !== 'card' || meta.constraints.min !== 0 || meta.constraints.max !== expectedMax ||
              d.min !== 0 || d.max !== expectedMax || !sameSuzukaIds(meta.candidateIds, currentCandidates) ||
              !sameSuzukaIds(d.candidates, currentCandidates) || !Array.isArray(selected) || selected.length > expectedMax ||
              new Set(selected).size !== selected.length || selected.some((id) => !currentCandidates.includes(id))) {
            reject('resolution_failed', 'Corrupt or stale automatic-recycle keep interaction state');
          }
          const battleTx = r.pendingBattleCloseDrawPlayTransaction;
          const battleReward = battleTx?.pendingDrawDecisionId === d.id
            ? battleCloseDrawPlayPendingRecycleReward(s, battleTx, d) : undefined;
          if (battleTx?.pendingDrawDecisionId && (!battleReward || !battleCloseDrawPlayTransactionLiveValid(s, battleTx))) {
            reject('resolution_failed', 'Invalid battle reward recycle continuation');
          }
          const kept = new Set(selected);
          for (const instanceId of currentCandidates) if (!kept.has(instanceId)) moveCard(s, instanceId, 'deck');
          if (currentCandidates.length > kept.size) shuffle(s, meta.controllerId);
          setStructuredCounter(s, meta.controllerId, meta.counterKey, structuredCounterValue(s, meta.controllerId, meta.counterKey) + 1);
          delete r.pendingDecision;
          if (battleTx && battleReward) {
            delete battleTx.pendingDrawDecisionId;
            if (drawCardsWithAutomaticRecycle(s, d.context, 1, [], id => recordBattleCloseDrawPlayCard(s, battleTx, battleReward, id))) {
              reject('resolution_failed', 'Battle reward recycle did not prepare the deck');
            }
            stageNextBattleCloseDrawPlayCloseChoice(s);
          } else {
            const restrictedEntry = r.restrictedActionTurnPlayByPlayer?.[meta.controllerId];
            const restrictedDrawCallback = restrictedEntry &&
              restrictedEntry.round === s.round.roundNumber &&
              restrictedEntry.sourceCardId === d.context.sourceCardId &&
              restrictedEntry.abilityId === d.context.abilityId
              ? (drawnId: string) => {
                if (!restrictedEntry.allowedCardIds.includes(drawnId)) restrictedEntry.allowedCardIds.push(drawnId);
              }
              : undefined;
            if (!drawCardsWithAutomaticRecycle(s, d.context, meta.remainingDraws, d.remainingEffects, restrictedDrawCallback, meta.controllerId)) {
              const isOpeningDraw = d.context.sourceCardId === meta.sourceCardInstanceId && d.context.abilityId === meta.abilityId;
              if (d.remainingEffects.length) {
                executeEffects(s, d.context, d.remainingEffects);
              } else if (!isOpeningDraw && d.context.sourceCardId && d.context.abilityId) {
                installOngoing(s, d.context, abilityDefinition(s, d.context.sourceCardId, d.context.abilityId));
                cleanupOngoing(s);
              }
            }
          }
          break;
        }
        if (meta.kind === 'counter_spend_choice_v1') {
          const source = s.cards.find((candidate) => candidate.instanceId === meta.sourceCardInstanceId);
          const ability = source ? abilityDefinition(s, meta.sourceCardInstanceId, meta.abilityId) : undefined;
          const effect = ability?.effects[0];
          const currentCounter = structuredCounterValue(s, meta.controllerId, meta.counterKey);
          const expectedOptions = Array.from({ length: Math.min(2, currentCounter) + 1 }, (_, index) => `counter:${index}`);
          if (!source || source.controllerPlayerId !== meta.controllerId || !active(s, source.instanceId) || !ability || !isAcceptedDiscardBasicReplayCounterAbility(ability) ||
              str(effect?.counterKey) !== meta.counterKey || d.controllerId !== meta.controllerId || playerId !== meta.controllerId ||
              d.context.controllerId !== meta.controllerId || d.context.sourceCardId !== meta.sourceCardInstanceId || d.context.abilityId !== meta.abilityId ||
              meta.createdRevision !== r.revision || meta.continuationRef !== `${d.id}:continuation` || meta.maxSpend !== 2 || meta.baseCount !== 3 ||
              meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'choice' || meta.constraints.min !== 1 || meta.constraints.max !== 1 ||
              !sameSuzukaIds(meta.options, expectedOptions) || !sameSuzukaIds(d.candidates, expectedOptions) ||
              !Array.isArray(selected) || selected.length !== 1 || !expectedOptions.includes(selected[0]!)) {
            reject('resolution_failed', 'Corrupt or stale counter-spend interaction state');
          }
          const counterSpent = Number(selected[0]!.slice('counter:'.length));
          const candidateIds = controllerDiscardBasicAttackIds(s, meta.controllerId);
          const max = Math.min(3 + counterSpent, candidateIds.length);
          const id = nextId(s, 'discard-basic-replay-choice');
          r.pendingDecision = {
            id, controllerId: meta.controllerId,
            target: { id: 'discard_basic_replay', type: 'card_instance', scope: { zone: 'discard', owner: 'controller' }, count: { min: 0, max } },
            candidates: [...candidateIds], min: 0, max, context: structuredClone(d.context), remainingEffects: [],
            interaction: {
              kind: 'discard_basic_replay_choice_v1', template: 'target', visibility: 'owner_only', cancelPolicy: 'forbidden',
              sourceCardInstanceId: meta.sourceCardInstanceId, abilityId: meta.abilityId, createdRevision: r.revision + 1,
              continuationRef: `${id}:continuation`, controllerId: meta.controllerId, counterKey: meta.counterKey,
              counterSpent, baseCount: 3, candidateIds: [...candidateIds],
              constraints: { kind: 'target', targetKind: 'card', min: 0, max, distinct: true },
            },
          };
          break;
        }
        if (meta.kind === 'discard_basic_replay_choice_v1') {
          const source = s.cards.find((candidate) => candidate.instanceId === meta.sourceCardInstanceId);
          const ability = source ? abilityDefinition(s, meta.sourceCardInstanceId, meta.abilityId) : undefined;
          const effect = ability?.effects[0];
          const currentCounter = structuredCounterValue(s, meta.controllerId, meta.counterKey);
          const currentCandidates = controllerDiscardBasicAttackIds(s, meta.controllerId);
          const expectedMax = Math.min(3 + meta.counterSpent, currentCandidates.length);
          if (!source || source.controllerPlayerId !== meta.controllerId || !active(s, source.instanceId) || !ability || !isAcceptedDiscardBasicReplayCounterAbility(ability) ||
              str(effect?.counterKey) !== meta.counterKey || meta.counterSpent < 0 || meta.counterSpent > 2 || currentCounter < meta.counterSpent ||
              d.controllerId !== meta.controllerId || playerId !== meta.controllerId || d.context.controllerId !== meta.controllerId ||
              d.context.sourceCardId !== meta.sourceCardInstanceId || d.context.abilityId !== meta.abilityId || meta.createdRevision !== r.revision ||
              meta.continuationRef !== `${d.id}:continuation` || meta.baseCount !== 3 || meta.constraints.kind !== 'target' ||
              meta.constraints.targetKind !== 'card' || meta.constraints.min !== 0 || meta.constraints.max !== expectedMax || d.min !== 0 || d.max !== expectedMax ||
              !sameSuzukaIds(meta.candidateIds, currentCandidates) || !sameSuzukaIds(d.candidates, currentCandidates) ||
              !Array.isArray(selected) || selected.length > expectedMax || new Set(selected).size !== selected.length ||
              selected.some((id) => !currentCandidates.includes(id))) {
            reject('resolution_failed', 'Corrupt or stale discard-basic replay interaction state');
          }
          delete r.pendingDecision;
          setStructuredCounter(s, meta.controllerId, meta.counterKey, currentCounter - meta.counterSpent);
          if (selected.length > 0) {
            playBatch(s, meta.controllerId, selected.map((instanceId) => ({ type: 'play_card', cardInstanceId: instanceId })), 'effect', false, false, ['discard']);
            for (const instanceId of selected) {
              const state = runtime(s).cardState[instanceId];
              if (!state || state.active !== true || state.faceDown === true) reject('resolution_failed', 'Discard replay did not enter active state');
              state.returnToDeckAfterBattle = { round: s.round.roundNumber, controllerId: meta.controllerId,
                sourceCardId: meta.sourceCardInstanceId, abilityId: meta.abilityId };
            }
          }
          break;
        }
        if (meta.kind === 'opponent_close_non_residual_to_one_v1') {
          if (!hasExactOpponentCloseToOneDecisionRootKeys(d) || !hasExactOpponentCloseToOneInteractionRootKeys(meta)) {
            reject('resolution_failed', 'Corrupt or stale opponent close-to-one interaction state');
          }
          const decisionContext: unknown = d.context;
          const decisionTarget: unknown = d.target;
          if (!isExactOpponentCloseToOneContext(decisionContext) || !isExactOpponentCloseToOneTarget(decisionTarget)) {
            reject('resolution_failed', 'Corrupt or stale opponent close-to-one interaction state');
          }
          const a = abilityDefinition(s, decisionContext.sourceCardId, decisionContext.abilityId);
          const pendingQueueValue: unknown = r.pendingOpponentCloseToOne;
          if (!isExactOpponentCloseToOneQueue(s, pendingQueueValue)) {
            reject('resolution_failed', 'Corrupt or stale opponent close-to-one queue state');
          }
          const pendingQueue = pendingQueueValue;
          const pending = pendingQueue[0]!;
          if (!opponentCloseToOneQueueMatchesServerAuthority(s, pendingQueue)) {
            reject('resolution_failed', 'Corrupt or stale opponent close-to-one server authority');
          }
          const source = s.cards.find((candidate) => candidate.instanceId === decisionContext.sourceCardId);
          const sourceState: unknown = source ? r.cardState[source.instanceId] : undefined;
          const initiatingController = s.players.find((candidate) => candidate.id === meta.initiatingControllerId);
          const decisionPlayer = s.players.find((candidate) => candidate.id === meta.decisionPlayerId);
          const closeOne = selectsAttackToClose(a);
          const exactSyntheticTarget = decisionTarget.id ===
            (closeOne ? 'frozen_non_residual_attack_to_close' : 'frozen_non_residual_attack_to_keep');
          const pendingQualifyingCardIds: unknown = pending?.qualifyingCardIds;
          const metaQualifyingCardIds: unknown = meta.qualifyingCardIds;
          const metaConstraints: unknown = meta.constraints;
          const metaRemainingDecisionPlayerIds: unknown = meta.remainingDecisionPlayerIds;
          const decisionCandidates: unknown = d.candidates;
          if (!isAcceptedOpponentCloseToOneAbility(a, 'compiled') || !pending || !source || !initiatingController || !decisionPlayer ||
              initiatingController.status !== 'active' || decisionPlayer.status !== 'active' ||
              initiatingController.locationId !== meta.battlefieldId || decisionPlayer.locationId !== meta.battlefieldId ||
              !isBattlefield(s, meta.battlefieldId) || source.ownerPlayerId !== meta.initiatingControllerId ||
              source.controllerPlayerId !== meta.initiatingControllerId || !isValidOpponentCloseToOneSourceCardState(sourceState) || sourceState.faceDown ||
              (closeOne && sourceState.active !== true) || d.controllerId !== meta.decisionPlayerId || decisionContext.controllerId !== meta.initiatingControllerId ||
              pending.initiatingControllerId !== meta.initiatingControllerId || pending.decisionPlayerId !== meta.decisionPlayerId ||
              pending.sourceCardId !== meta.sourceCardInstanceId || pending.abilityId !== meta.abilityId ||
              pending.battlefieldId !== meta.battlefieldId || !exactFrozenCardIdList(pendingQualifyingCardIds, metaQualifyingCardIds) ||
              !exactPlayerOwnerMap(pending.qualifyingCardOwners, meta.qualifyingCardOwners, metaQualifyingCardIds) ||
              !isExactNonEmptyPlayerIdList(metaRemainingDecisionPlayerIds) ||
              !exactPlayerArray(pending.remainingDecisionPlayerIds, metaRemainingDecisionPlayerIds) ||
              !exactPlayerArray(metaRemainingDecisionPlayerIds, pendingQueue.map((entry) => entry.decisionPlayerId)) ||
              meta.template !== 'target' || meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' ||
              meta.continuationRef !== `${d.id}:continuation` || meta.createdRevision !== r.revision ||
              meta.sourceCardInstanceId !== decisionContext.sourceCardId || meta.abilityId !== decisionContext.abilityId ||
              !isExactOpponentCloseToOneConstraints(metaConstraints) || !exactSyntheticTarget || !Array.isArray(d.remainingEffects) || d.remainingEffects.length !== 0 ||
              d.min !== 1 || d.max !== 1 || !exactFrozenCardIdList(decisionCandidates, metaQualifyingCardIds) ||
              !Array.isArray(selected) || selected.length !== 1 || !d.candidates.includes(selected[0]!) ||
              !exactFrozenCardIdList(qualifyingOpponentCloseToOneCardIds(s, meta.decisionPlayerId, closeOne, meta.initiatingControllerId), metaQualifyingCardIds) ||
              !livePlayerOwnersMatchFrozen(s, meta.qualifyingCardOwners, metaQualifyingCardIds)) {
            reject('resolution_failed', 'Corrupt or stale opponent close-to-one interaction state');
          }
          const selectedCardId = selected[0]!;
          const closeIds = closeOne ? [selectedCardId] : meta.qualifyingCardIds.filter((instanceId) => instanceId !== selectedCardId);
          if (closeIds.some((instanceId) => isCardCloseForbidden(s, instanceId, meta.initiatingControllerId))) {
            reject('resolution_failed', 'Opponent close-to-one contains a card protected from closing');
          }
          for (const instanceId of closeIds) closeOpponentCardForCloseToOne(s, meta.decisionPlayerId, instanceId);
          delete r.pendingDecision;
          pendingQueue.shift();
          advanceOpponentCloseToOneServerAuthority(s);
          if (pendingQueue.length === 0) clearOpponentCloseToOneServerAuthority(s);
          for (const instanceId of closeIds) {
            const closed = card(s, instanceId);
            r.events.push({ type: closeOne ? 'opponent_card_closed' : 'opponent_card_closed_to_one', playerId: meta.decisionPlayerId, controllerId: meta.initiatingControllerId,
              sourceCardId: meta.sourceCardInstanceId, abilityId: meta.abilityId, cardInstanceId: instanceId, toZone: closed.zone });
          }
          stageNextOpponentCloseToOneDecision(s);
          break;
        }
        const a = abilityDefinition(s, d.context.sourceCardId, d.context.abilityId);
        if (meta.kind === 'combat_opponent_power_vp_reward_v1') {
          const pendingQueue = r.pendingCombatOpponentPowerVpRewards;
          const pending = pendingQueue?.[0];
          const source = s.cards.find((candidate) => candidate.instanceId === d.context.sourceCardId);
          const frozenRoot = r.trustedBattleResultSnapshots?.[meta.resultId];
          const exactSyntheticTarget = d.target.id === 'resolved_battle_opponent' && d.target.type === 'player' &&
            Number(node(d.target.count).min) === 1 && Number(node(d.target.count).max) === 1;
          const rootPowers = frozenRoot?.battleParticipantPowers;
          if (!isAcceptedCombatOpponentPowerVpRewardAbility(a, 'compiled') || !pending ||
            !source || source.controllerPlayerId !== d.controllerId || !active(s, source.instanceId) ||
            d.context.controllerId !== d.controllerId || pending.controllerId !== d.controllerId ||
            meta.template !== 'target' || meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' ||
            meta.continuationRef !== `${d.id}:continuation` || meta.createdRevision !== r.revision ||
            meta.sourceCardInstanceId !== d.context.sourceCardId || meta.abilityId !== d.context.abilityId ||
            pending.sourceCardId !== meta.sourceCardInstanceId || pending.abilityId !== meta.abilityId ||
            pending.triggerEventId !== meta.triggerEventId || pending.battlePhaseResolutionId !== meta.battlePhaseResolutionId ||
            pending.battleId !== meta.battleId || pending.resultId !== meta.resultId || pending.battlefieldId !== meta.battlefieldId ||
            !exactPlayerArray(pending.participantIds, meta.participantIds) || !exactPlayerArray(pending.opponentIds, meta.opponentIds) ||
            !exactPlayerPowerMap(pending.participantPowers, meta.participantPowers, meta.participantIds) ||
            !frozenRoot || frozenRoot.battlePhaseResolutionId !== meta.battlePhaseResolutionId || frozenRoot.battleId !== meta.battleId ||
            frozenRoot.resultId !== meta.resultId || frozenRoot.battlefieldId !== meta.battlefieldId ||
            !exactPlayerArray(frozenRoot.battleParticipantIds, meta.participantIds) || !rootPowers ||
            !exactPlayerPowerMap(rootPowers, meta.participantPowers, meta.participantIds) ||
            meta.divisor !== COMBAT_OPPONENT_POWER_VP_REWARD_DIVISOR ||
            meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'player' || meta.constraints.min !== 1 ||
            meta.constraints.max !== 1 || meta.constraints.distinct !== true || !exactSyntheticTarget ||
            d.min !== 1 || d.max !== 1 || !exactPlayerArray(d.candidates, meta.opponentIds) ||
            new Set(d.candidates).size !== d.candidates.length || meta.opponentIds.includes(d.controllerId) ||
            meta.opponentIds.length !== meta.participantIds.length - 1 ||
            !meta.participantIds.includes(d.controllerId) || meta.participantIds.some((id) =>
              id === d.controllerId ? meta.opponentIds.includes(id) : !meta.opponentIds.includes(id)) ||
            !Array.isArray(selected) || selected.length !== 1 || !meta.opponentIds.includes(selected[0]!) ||
            !Number.isSafeInteger(meta.participantPowers[selected[0]!] ?? NaN) || Number(meta.participantPowers[selected[0]!]) < 0) {
            reject('resolution_failed', 'Corrupt or stale combat-opponent power reward interaction state');
          }
          const selectedPlayerId = selected[0]!;
          const rewardVp = Math.floor(meta.participantPowers[selectedPlayerId]! / COMBAT_OPPONENT_POWER_VP_REWARD_DIVISOR);
          const recipient = player(s, d.controllerId);
          const before = recipient.vp;
          delete r.pendingDecision;
          pendingQueue.shift();
          recipient.vp += rewardVp;
          r.events.push({
            type: 'victory_points_adjusted', playerId: d.controllerId, sourceCardId: meta.sourceCardInstanceId, abilityId: meta.abilityId,
            delta: rewardVp, before, after: recipient.vp, triggerEventId: meta.triggerEventId,
          });
          stageNextCombatOpponentPowerVpRewardDecision(s);
          break;
        }
        if (meta.kind === 'ruler_seal_move_v1') {
          const a = abilityDefinition(s, d.context.sourceCardId, d.context.abilityId); const binding = r.rulerSealBindings.find((entry) => entry.id === meta.sealId);
          const currentEnabled = getEnabledLocations(s.map, s.locationConfig).map((location) => location.id);
          if (!isRulerSealUseSemantic(a) || d.controllerId !== meta.issuerPlayerId || d.context.controllerId !== meta.issuerPlayerId ||
            meta.template !== 'target' || meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' || meta.continuationRef !== `${d.id}:continuation` ||
            meta.createdRevision !== r.revision || meta.sourceCardInstanceId !== d.context.sourceCardId || meta.abilityId !== d.context.abilityId ||
            !binding || !binding.spent || binding.issuerPlayerId !== meta.issuerPlayerId || binding.boundPlayerId !== meta.boundPlayerId ||
            meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'location' || meta.constraints.min !== 1 || meta.constraints.max !== 1 || !meta.constraints.distinct ||
            meta.destinations.length !== 2 || new Set(meta.destinations).size !== 2 || d.min !== 1 || d.max !== 1 ||
            !Array.isArray(selected) || selected.length !== 1 || !meta.destinations.includes(selected[0]!) || !currentEnabled.includes(selected[0]! as LocationId)) {
            reject('resolution_failed', 'Corrupt or stale Ruler seal move interaction state');
          }
          if (movementLockedByPersistentRule(s, meta.boundPlayerId) || rulerSealMovementLocked(s, meta.boundPlayerId)) reject('movement_locked', 'Bound player cannot move this round');
          const targetPlayer = player(s, meta.boundPlayerId); const from = targetPlayer.locationId; const to = selected[0]! as LocationId;
          if (!from || from === to) reject('illegal_target', 'Ruler seal movement requires a different current location');
          const movementLockedLocations = lockedBattlefieldIdsForMovement(s, meta.boundPlayerId);
          if (movementLockedLocations.has(from) || movementLockedLocations.has(to) ||
              isMovementEdgeForbidden(s, meta.boundPlayerId, from, to)) reject('movement_locked', 'Card movement restriction blocks the Ruler seal move');
          const occupyingPlayerIds = s.players.filter((candidate) => candidate.id !== meta.boundPlayerId && candidate.status === 'active' && candidate.locationId === to).map((candidate) => candidate.id);
          if (!canOccupyLocation({ map: s.map, config: s.locationConfig, locationId: to, movingPlayerId: meta.boundPlayerId, occupyingPlayerIds,
            ...(s.ruleOverrides ? { ruleOverrides: s.ruleOverrides } : {}) })) reject('illegal_target', 'Ruler seal movement destination is not occupiable');
          const preEntry = preEntryEngagedPlayerIds(s, from, to);
          delete r.pendingDecision; targetPlayer.locationId = to; recordMovementForAbilityRuntime(s, meta.boundPlayerId, from, to);
          processEvent(s, { id: nextId(s, 'ruler-seal-enter-location'), type: 'after_controller_enters_location', playerId: meta.boundPlayerId, locationId: to, locationChanged: from !== to, preEntryEngagedPlayerIds: preEntry });
          break;
        }
        if (meta.kind === 'close_or_pay_choice_v1') {
          const tx = r.pendingCloseOrPayChoices;
          const head = tx?.queue[0];
          if (!tx || !head || head.cardInstanceId !== meta.cardInstanceId || head.ownerPlayerId !== meta.ownerPlayerId ||
              playerId !== meta.ownerPlayerId || d.controllerId !== meta.ownerPlayerId ||
              meta.createdRevision !== r.revision || meta.continuationRef !== `${d.id}:continuation` ||
              !Array.isArray(selected) || selected.length !== 1 || !d.candidates.includes(selected[0]!)) {
            reject('resolution_failed', 'Corrupt or stale close-or-pay interaction state');
          }
          const targetCard = s.cards.find(entry => entry.instanceId === meta.cardInstanceId);
          if (!targetCard || targetCard.zone !== 'attack_area' || targetCard.controllerPlayerId !== meta.ownerPlayerId ||
              !active(s, targetCard.instanceId) || r.cardState[targetCard.instanceId]?.faceDown ||
              isCardCloseForbidden(s, targetCard.instanceId, tx.controllerId)) {
            reject('invalid_target', 'Target attack is no longer active in attack_area');
          }
          const choice = selected[0]!;
          tx.queue.shift();
          delete r.pendingDecision;
          if (choice === 'pay_to_prevent') {
            if (player(s, meta.ownerPlayerId).mana < meta.preventManaCost) {
              reject('insufficient_mana', 'Insufficient mana to prevent attack close');
            }
            spendMana(s, meta.ownerPlayerId, meta.preventManaCost);
          } else if (choice === 'close_and_refund') {
            const refund = cardManaCost(s, meta.cardInstanceId) + meta.refundManaBonus;
            grantMana(s, meta.ownerPlayerId, refund, { source: 'generic' });
            closeOwnAttack(s, meta.ownerPlayerId, meta.cardInstanceId);
          } else {
            reject('invalid_target', 'Unsupported close-or-pay option');
          }
          stageNextCloseOrPayChoice(s, d.context);
          break;
        }
        if (meta.kind === 'color_token_choice_v1') {
          const tx = r.pendingColorTokenAssignments;
          if (!tx || playerId !== meta.controllerId || d.controllerId !== meta.controllerId ||
              meta.createdRevision !== r.revision || meta.continuationRef !== `${d.id}:continuation` ||
              !Array.isArray(selected) || selected.length !== 1 || !d.candidates.includes(selected[0]!)) {
            reject('resolution_failed', 'Corrupt or stale color-token interaction state');
          }
          const choice = selected[0]!;
          delete r.pendingDecision;
          if (meta.step === 'choose_card') {
            if (choice === 'done') {
              delete r.pendingColorTokenAssignments;
              break;
            }
            tx.pendingCardId = choice;
            stageNextColorTokenChoice(s, d.context);
            break;
          }
          if (meta.step === 'choose_attribute' && tx.pendingCardId && tx.availableAttributes.includes(choice)) {
            const targetId = tx.pendingCardId;
            r.cardState[targetId] = {
              ...(r.cardState[targetId] ?? { active: true, faceDown: false, playedRound: s.round.roundNumber }),
              attributeOverrides: [choice],
              attributeOverrideExpiresAtRound: s.round.roundNumber,
            };
            tx.availableAttributes = tx.availableAttributes.filter(a => a !== choice);
            tx.assignedCardIds.push(targetId);
            tx.remainingAssignments -= 1;
            delete tx.pendingCardId;
            r.events.push({
              type: 'card_attributes_overridden',
              playerId: meta.controllerId,
              sourceCardId: tx.sourceCardId,
              abilityId: tx.abilityId,
              cardInstanceId: targetId,
            });
            stageNextColorTokenChoice(s, d.context);
            break;
          }
          reject('invalid_target', 'Invalid color-token choice');
        }
        if (meta.kind === 'volunteer_mana_choice_v1') {
          const tx = r.pendingVolunteerMana;
          const head = tx?.queue[0];
          if (!tx || head !== meta.helperPlayerId || playerId !== meta.helperPlayerId || d.controllerId !== meta.helperPlayerId ||
              meta.createdRevision !== r.revision || meta.continuationRef !== `${d.id}:continuation` ||
              !Array.isArray(selected) || selected.length !== 1 || !d.candidates.includes(selected[0]!)) {
            reject('resolution_failed', 'Corrupt or stale volunteer-mana interaction state');
          }
          const targetCard = s.cards.find(entry => entry.instanceId === tx.targetCardId);
          if (!targetCard || targetCard.zone !== 'attack_area' || !active(s, targetCard.instanceId) ||
              r.cardState[targetCard.instanceId]?.faceDown || isCardCloseForbidden(s, targetCard.instanceId, tx.controllerId)) {
            reject('invalid_target', 'Target skill is no longer active in attack_area');
          }
          const choice = selected[0]!;
          tx.queue.shift();
          delete r.pendingDecision;
          if (meta.helperPlayerId === tx.controllerId) {
            if (choice === 'pay_alone') {
              tx.queue = [];
            } else if (choice !== 'ask_volunteers') {
              reject('invalid_target', 'Unsupported volunteer-mana controller option');
            }
          } else if (choice === 'pay_1') {
            if (player(s, meta.helperPlayerId).mana < 1) reject('insufficient_mana', 'Helper has insufficient mana');
            tx.pledgedHelpers.push(meta.helperPlayerId);
          } else if (choice !== 'decline') {
            reject('invalid_target', 'Unsupported volunteer-mana option');
          }
          stageNextVolunteerManaChoice(s, d.context);
          break;
        }
        if (meta.kind === 'shop_auction_pick_v1' || meta.kind === 'shop_auction_instant_win_v1' || meta.kind === 'shop_auction_bid_v1') {
          const tx = r.pendingShopAuction;
          if (!tx || playerId !== meta.decisionPlayerId || d.controllerId !== meta.decisionPlayerId ||
              meta.createdRevision !== r.revision || meta.continuationRef !== `${d.id}:continuation` ||
              !Array.isArray(selected) || selected.length !== 1 || !d.candidates.includes(selected[0]!)) {
            reject('resolution_failed', 'Corrupt or stale shop-auction interaction state');
          }
          const choice = selected[0]!;
          delete r.pendingDecision;
          if (meta.kind === 'shop_auction_pick_v1') {
            if (tx.stage !== 'controller_pick' || !tx.offeredCardIds.includes(choice)) {
              reject('invalid_target', 'Invalid shop item selection');
            }
            tx.selectedCardId = choice;
            const shopDeck = r.shopDecks?.[tx.controllerId];
            if (shopDeck) {
              for (const other of tx.offeredCardIds) {
                if (other !== choice) shopDeck.discard.push(other);
              }
            }
            r.events.push({
              type: 'shop_auction_item_selected',
              playerId: tx.controllerId,
              sourceCardId: tx.sourceCardId,
              abilityId: tx.abilityId,
              details: { selectedCardId: choice },
            });
            if (tx.instantWinCardId) {
              tx.stage = 'instant_win';
              tx.queue = activeSeatOrderFrom(s, s.round.prioritySeat);
            } else {
              tx.stage = 'bidder_turn';
              tx.queue = activeSeatOrderFrom(s, player(s, tx.controllerId).seat + 1, tx.controllerId);
            }
            stageNextShopAuctionStep(s, d.context);
          } else if (meta.kind === 'shop_auction_instant_win_v1') {
            if (tx.stage !== 'instant_win' || tx.queue[0] !== meta.decisionPlayerId) {
              reject('resolution_failed', 'Out-of-order instant-win shop auction submission');
            }
            tx.queue.shift();
            if (choice === 'use_mona_lisa') {
              const mona = s.cards.find(c =>
                c.ownerPlayerId === meta.decisionPlayerId &&
                c.definitionId === tx.instantWinCardId &&
                ['skill', 'hand', 'attack_area'].includes(c.zone));
              if (!mona) reject('invalid_target', 'Instant-win card is no longer available');
              moveCard(s, mona.instanceId, 'removed_from_game');
              awardShopAuctionItem(s, meta.decisionPlayerId);
            } else if (choice === 'pass') {
              stageNextShopAuctionStep(s, d.context);
            } else {
              reject('invalid_target', 'Unsupported instant-win option');
            }
          } else {
            if (tx.stage !== 'bidder_turn' || tx.queue[0] !== meta.decisionPlayerId) {
              reject('resolution_failed', 'Out-of-order bidder shop auction submission');
            }
            tx.queue.shift();
            if (choice === 'buy') {
              const bidder = player(s, meta.decisionPlayerId);
              if (bidder.vp < tx.buyoutVpCost) reject('insufficient_vp', 'Bidder has insufficient VP');
              bidder.vp -= tx.buyoutVpCost;
              if (!isLocationResourceGainForbidden(s, tx.controllerId, 'vp')) {
                player(s, tx.controllerId).vp += tx.buyoutVpCost;
              }
              awardShopAuctionItem(s, meta.decisionPlayerId);
            } else if (choice === 'pass') {
              stageNextShopAuctionStep(s, d.context);
            } else {
              reject('invalid_target', 'Unsupported bidder option');
            }
          }
          break;
        }
        if (meta.kind === 'upkeep_pay_or_close_v1') {
          if (playerId !== meta.controllerId || d.controllerId !== meta.controllerId ||
              meta.template !== 'target' || meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' ||
              meta.sourceCardInstanceId !== d.context.sourceCardId || meta.abilityId !== d.context.abilityId ||
              meta.createdRevision !== r.revision || meta.continuationRef !== `${d.id}:continuation` ||
              !Array.isArray(selected) || selected.length !== 1 || !d.candidates.includes(selected[0]!)) {
            reject('resolution_failed', 'Corrupt or stale upkeep choice interaction state');
          }
          const choice = selected[0]!;
          delete r.pendingDecision;
          if (choice === 'pay') {
            const ctrl = player(s, meta.controllerId);
            if (ctrl.mana < meta.manaCost) reject('insufficient_mana', 'Insufficient mana to pay upkeep');
            spendMana(s, ctrl.id, meta.manaCost);
          } else if (choice === 'close') {
            if (active(s, meta.sourceCardInstanceId)) {
              closeOwnAttack(s, meta.controllerId, meta.sourceCardInstanceId);
            }
          } else {
            reject('invalid_target', 'Unsupported upkeep choice');
          }
          break;
        }
        if (meta.kind === 'ruler_seal_free_play_v1') {
          const a = abilityDefinition(s, d.context.sourceCardId, d.context.abilityId); const binding = r.rulerSealBindings.find((entry) => entry.id === meta.sealId);
          const currentAllowed = rulerFreePlayCandidates(s, meta.boundPlayerId);
          if (!isRulerSealUseSemantic(a) || d.controllerId !== meta.boundPlayerId || d.context.controllerId !== meta.issuerPlayerId ||
            meta.template !== 'target' || meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' || meta.continuationRef !== `${d.id}:continuation` ||
            meta.createdRevision !== r.revision || meta.sourceCardInstanceId !== d.context.sourceCardId || meta.abilityId !== d.context.abilityId ||
            !binding || !binding.spent || binding.issuerPlayerId !== meta.issuerPlayerId || binding.boundPlayerId !== meta.boundPlayerId || meta.rewardVp !== 2 ||
            meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'card' || meta.constraints.min !== 0 || meta.constraints.max !== 1 || !meta.constraints.distinct ||
            d.min !== 0 || d.max !== 1 || !Array.isArray(selected) || selected.length > 1 || new Set(selected).size !== selected.length ||
            selected.some((id) => !d.candidates.includes(id) || !currentAllowed.includes(id))) {
            reject('resolution_failed', 'Corrupt or stale Ruler seal free-play interaction state');
          }
          delete r.pendingDecision;
          if (selected.length === 1) playBatch(s, meta.boundPlayerId, [{ type: 'play_card', cardInstanceId: selected[0]! }], 'effect', true);
          break;
        }
        if (meta.kind === 'alter_ego_attribute_choice_v1') {
          const variant = classifyAlterEgoTransformVariant(a);
          const target = alterEgoTriggerTarget(s, d.context.sourceCardId, d.context.event);
          const currentAllowed = candidates(s, d.context, d.target);
          if (meta.template !== 'target' || meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' ||
            meta.continuationRef !== `${d.id}:continuation` || meta.createdRevision !== runtime(s).revision ||
            meta.sourceCardInstanceId !== d.context.sourceCardId || meta.abilityId !== d.context.abilityId ||
            meta.triggerEventId !== d.context.event?.id || meta.targetCardInstanceId !== target?.instanceId || meta.variant !== variant ||
            meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'attribute' || meta.constraints.min !== 0 ||
            meta.constraints.max !== 3 || meta.constraints.distinct !== true || d.min !== 0 || d.max !== 3 ||
            d.candidates.length !== ALTER_EGO_MUTABLE_ATTRIBUTES.length ||
            ALTER_EGO_MUTABLE_ATTRIBUTES.some((attribute) => !d.candidates.includes(attribute)) ||
            !Array.isArray(selected) || selected.length < d.min || selected.length > d.max ||
            new Set(selected).size !== selected.length || selected.some((id) => !d.candidates.includes(id) || !currentAllowed.includes(id))) {
            reject('resolution_failed', 'Corrupt or stale Alter Ego attribute interaction state');
          }
          const harmonyCouldNewlyTrigger = !!target &&
            runtime(s).pack.cards[target.definitionId]?.cardType === 'basic_attack' &&
            player(s, playerId).servantCardId === 'servant.hijikata' && !hijikataDistinctBasicAttacks(s, playerId);
          d.context.selections[str(d.target.id)] = [...selected];
          delete r.pendingDecision;
          applyAlterEgoTransform(s, d.context, a, selected);
          // The accepted choice just created this state; this is not a second play or a replay of its triggers.
          // Do not bypass unresolved competing responses, target choices, or host requests.
          const settled = runtime(s);
          if (harmonyCouldNewlyTrigger && !settled.pendingDecision && !settled.responseWindows.length && !settled.hostRequests.length) {
            settleHijikataHarmony(s, playerId);
          }
          break;
        }
        if (meta.kind === 'same_battlefield_private_hand_return_v1') {
          const source = s.cards.find((candidate) => candidate.instanceId === d.context.sourceCardId);
          const exactSyntheticTarget = d.target.id === 'inspected_hand_card' && d.target.type === 'card_instance' &&
            node(d.target.scope).zone === 'hand' && node(d.target.scope).owner === 'any' && node(d.target.scope).controller === 'any' &&
            Number(node(d.target.count).min) === 0 && Number(node(d.target.count).max) === 1 && d.target.visibility === 'private_to_controller';
          if (!isSameBattlefieldPrivateHandReturnInteractionSemantic(a) || d.context.controllerId !== d.controllerId ||
            !source || source.controllerPlayerId !== d.controllerId || !active(s, source.instanceId) || !exactSyntheticTarget ||
            meta.template !== 'target' || meta.visibility !== 'owner_only' || meta.cancelPolicy !== 'forbidden' ||
            meta.continuationRef !== `${d.id}:continuation` || meta.createdRevision !== runtime(s).revision ||
            meta.sourceCardInstanceId !== d.context.sourceCardId || meta.abilityId !== d.context.abilityId ||
            meta.playerTargetId !== str(a.targets[0]?.id) || d.context.selections[meta.playerTargetId]?.length !== 1 ||
            d.context.selections[meta.playerTargetId]?.[0] !== meta.selectedPlayerId ||
            meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'card' || meta.constraints.min !== 0 ||
            meta.constraints.max !== 1 || meta.constraints.distinct !== true || d.min !== 0 || d.max !== 1 ||
            new Set(d.candidates).size !== d.candidates.length || d.candidates.some((id) => {
              const candidate = s.cards.find((card) => card.instanceId === id);
              return !candidate || candidate.ownerPlayerId !== meta.selectedPlayerId || candidate.zone !== 'hand';
            })) {
            reject('resolution_failed', 'Corrupt private hand-return interaction state');
          }
          const selectedPlayer = s.players.find((candidate) => candidate.id === meta.selectedPlayerId && candidate.status === 'active');
          const controllerLocationId = player(s, d.context.controllerId).locationId;
          if (!selectedPlayer || !isBattlefield(s, controllerLocationId) || selectedPlayer.locationId !== controllerLocationId) {
            reject('illegal_target', 'Selected player is no longer at the controller battlefield');
          }
          const currentAllowed = s.cards.filter((candidate) =>
            candidate.ownerPlayerId === meta.selectedPlayerId && candidate.zone === 'hand').map((candidate) => candidate.instanceId);
          if (!Array.isArray(selected) || selected.length < d.min || selected.length > d.max ||
            new Set(selected).size !== selected.length || selected.some((id) => !d.candidates.includes(id) || !currentAllowed.includes(id))) {
            reject('illegal_target', 'Selected private hand card is not legal');
          }
          delete r.pendingDecision;
          if (selected.length === 1) {
            const selectedCard = card(s, selected[0]!);
            if (selectedCard.ownerPlayerId !== meta.selectedPlayerId || selectedCard.zone !== 'hand') {
              reject('illegal_target', 'Selected private hand card no longer belongs to the selected player hand');
            }
            moveCard(s, selectedCard.instanceId, 'deck');
            shuffle(s, meta.selectedPlayerId);
            r.events.push({ type: 'deck_shuffled', playerId: meta.selectedPlayerId, sourceCardId: d.context.sourceCardId, abilityId: d.context.abilityId });
          }
          break;
        }
        if (meta.kind !== 'private_optional_hand_play_v1' || meta.template !== 'target' || meta.visibility !== 'owner_only' ||
          meta.cancelPolicy !== 'forbidden' || meta.continuationRef !== `${d.id}:continuation` ||
          meta.createdRevision !== runtime(s).revision || meta.sourceCardInstanceId !== d.context.sourceCardId ||
          meta.abilityId !== d.context.abilityId || meta.constraints.kind !== 'target' || meta.constraints.targetKind !== 'card' ||
          meta.constraints.min !== d.min || meta.constraints.max !== d.max || meta.constraints.distinct !== true ||
          !isPrivateOptionalHandPlayInteractionSemantic(a)) {
          reject('resolution_failed', 'Corrupt private optional hand-play interaction state');
        }
        const currentAllowed = candidates(s, d.context, d.target);
        if (!Array.isArray(selected) || selected.length < d.min || selected.length > d.max || new Set(selected).size !== selected.length ||
          selected.some(id => !d.candidates.includes(id) || !currentAllowed.includes(id))) {
          reject('illegal_target', 'Selected targets are not legal');
        }
      } else {
        const pendingSource = card(s, d.context.sourceCardId);
        if (d.context.abilityId === 'square-accel.combat' && (!convergenceSourceAvailable(s,pendingSource.instanceId,abilityDefinition(s,pendingSource.instanceId,d.context.abilityId)) || pendingSource.controllerPlayerId !== d.context.controllerId ||
            player(s,d.context.controllerId).status !== 'active' || phase(s) !== 'combat' || !normalizeSquareAccelPlan(abilityDefinition(s,pendingSource.instanceId,d.context.abilityId)))) {
          reject('illegal_action','Square Accel source or phase changed before selection');
        }

        if (definition(s, pendingSource.instanceId)?.cardType === 'command_spell' && ['command-spell.free-move','command-spell.power-victory'].includes(d.context.abilityId)) {
          const pendingAbility = abilityDefinition(s, pendingSource.instanceId, d.context.abilityId);
          if (pendingSource.controllerPlayerId !== d.context.controllerId || player(s,d.context.controllerId).status !== 'active' ||
              !normalizeSealPlan(pendingAbility, 'command_spell') || !canActivate(s,pendingSource.instanceId,pendingAbility)) {
            reject('illegal_action','Seal source, resources or movement state changed before selection');
          }
        }
        const allowed = candidates(s, d.context, d.target);
        if (!Array.isArray(selected) || selected.length < d.min || selected.length > d.max || new Set(selected).size !== selected.length || selected.some(id => !allowed.includes(id))) reject('illegal_target', 'Selected targets are not legal');
      }
      if (d.remainingEffects[0]?.type === 'exchange_cards_to_hands' && selected.length === 0) {
        delete r.pendingDecision;
        break;
      }
      d.context.selections[str(d.target.id)] = selected; delete r.pendingDecision;
      executeEffects(s, d.context, d.remainingEffects); break;
    }
    case 'resolve_response': {
      const w = r.responseWindows[0];
      if (!w || w.controllerId !== playerId || w.id !== command.windowId || !legal.some(a => a.type === command.type && a.cardInstanceId === command.cardInstanceId && a.abilityId === command.abilityId)) reject('illegal_response', 'Response is not available');
      if (command.abilityId === CARMILLA_BLOODBATH) {
        const battlefieldId=w.event.battlefieldId;
        if (!battlefieldId || !validCarmillaBloodbathWindow(s,w)) reject('illegal_response', 'Bloodbath is no longer available');
        const p=player(s,playerId), before=p.vp;
        p.vp-=CARMILLA_BLOODBATH_COST;
        recordCardExposure(s,command.cardInstanceId,'public',[],true);
        moveCard(s,command.cardInstanceId,'removed_from_game');
        const current=runtime(s);
        (current.effectDefeatImmunityRoundByPlayer ??= {})[playerId]=s.round.roundNumber;
        current.events.push({type:'carmilla_bloodbath_paid',playerId,sourceCardId:command.cardInstanceId,
          abilityId:CARMILLA_BLOODBATH,triggerEventId:w.event.id,battlefieldId,
          resource:'victory_points',delta:-CARMILLA_BLOODBATH_COST,before,after:p.vp,
          ...(w.event.resultId ? {resultId:w.event.resultId} : {}),
          details:{round:String(s.round.roundNumber),ordinal:String(w.event.lossOrdinal),
            ...(w.event.resultId ? {producerId:w.event.sourceCardId} : {})}});
      } else if (command.abilityId === ALBION_STARFALL_ABILITY) {
        const ctx = context(s, command.cardInstanceId, command.abilityId, w.event);
        const options = starfallDestinations(s, ctx);
        r.pendingDecision = { id: w.id + ':location', controllerId: playerId, target: ALBION_STARFALL_TARGET,
          candidates: options, min: 0, max: 1, context: structuredClone(ctx), remainingEffects: [] };
      } else executeAbility(s, context(s, command.cardInstanceId, command.abilityId, w.event));
      runtime(s).responseWindows.shift();
      break;
    }
    case 'pass': case 'decline_this_window': {
      const w = r.responseWindows[0];
      const phaseWindow = !w && !r.pendingDecision && !r.hostRequests.length ? battleDrawnPhaseWindow(s) : undefined;
      if (phaseWindow && phaseWindow.id === command.windowId && phaseWindow.playerId === playerId) {
        delete r.pendingBattleCloseDrawPlayTransaction!.phaseWindowId;
        const physical = r.cardState[phaseWindow.cardInstanceId];
        if (physical) delete physical.actionAbilityAllowedInCombatRound;
        break;
      }
      if (!w || w.controllerId !== playerId || w.id !== command.windowId) reject('illegal_response', 'Window is not available');
      r.responseWindows.shift(); break;
    }
    default: reject('illegal_action', 'Unsupported client command');
  }
  cleanupOngoing(s); checkFormulaTriggers(s); resumeBattlefieldAttackOfferAfterNestedWork(s); resumeBattleCloseDrawPlayAfterNestedWork(s);
}
/** All eligibility/costs are checked against the pre-payment state; all cards activate before triggers. */
function recordConsecutivePlay(s: GameState, sourceId: string, faceDown: boolean): void {
  const r = runtime(s);
  const previous = r.consecutivePlayRounds[sourceId];
  if (faceDown) {
    delete r.consecutivePlayRounds[sourceId];
    return;
  }
  const playedRound = r.cardState[sourceId]?.playedRound;
  if (previous !== undefined && playedRound === s.round.roundNumber) return;
  r.consecutivePlayRounds[sourceId] = previous !== undefined && playedRound === s.round.roundNumber - 1
    ? previous + 1 : 1;
}

function availablePlaySeals(s: GameState, playerId: string): number {
  const amount = Number((player(s, playerId) as { commandSpells?: number }).commandSpells ?? 3);
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : 0;
}

function batchSealCost(s: GameState, choices: readonly PlayCardAction[]): number {
  return choices.reduce((sum, choice) => sum + (choice.faceDown ? 0 : cardPlayCommandSealCost(definition(s, choice.cardInstanceId))?.amount ?? 0), 0);
}

function jointAttackAdjustments(s: GameState, choices: readonly PlayCardAction[]): Map<string, { mana: number; sources: string[] }> {
  const attacks = choices.filter(choice => !choice.faceDown && entersAttackArea(s, choice.cardInstanceId));
  const adjustments = new Map<string, { mana: number; sources: string[] }>();
  for (const source of attacks) {
    const sourceDefinition = definition(s, source.cardInstanceId);
    const modifier = jointOtherAttackModifier(sourceDefinition);
    if (!sourceDefinition || !modifier || !hasRequiredAdditionalPlayMarker(sourceDefinition)) continue;
    for (const target of attacks) {
      if (target.cardInstanceId === source.cardInstanceId) continue;
      const previous = adjustments.get(target.cardInstanceId);
      adjustments.set(target.cardInstanceId, {
        mana: (previous?.mana ?? 0) + modifier.manaCostIncrease,
        sources: [...(previous?.sources ?? []), source.cardInstanceId],
      });
    }
  }
  return adjustments;
}

function playSelectedAbilityCards(s:GameState, ctx:EffectContext, effect:RuleNode, allowGuardedEffectPlay=false):void {
  const ids=ctx.selections[str(effect.target)] ?? [];
  const a=abilityDefinition(s,ctx.sourceCardId,ctx.abilityId);
  if (neroFireRoute(s,ctx,a)) {
    const powers=ids.map(id=>neroAttackBasePower(s,ctx.controllerId,id));
    if (powers.some(value=>value===undefined) || new Set(powers).size!==powers.length) {
      reject('illegal_target','选择的攻击牌必须具有两两不同的基本威力');
    }
    if (!ids.length) return;
  }
  const choices: PlayCardAction[]=ids.map(cardInstanceId=>({
    type:'play_card',cardInstanceId,...(effect.face==='face_down'?{faceDown:true}:{}),
  }));
  playBatch(s,ctx.controllerId,choices,'effect',false,false,['hand','skill'],false,
    id=>fierceMarchDiscount(s,ctx,effect,id),undefined,allowGuardedEffectPlay);
}

function playBatch(s: GameState, playerId: string, choices: BabylonPlay[], quota: 'regular' | 'effect' = 'regular', waiveManaCost = false,
  advanceGroupException = false, sourceZones: readonly string[] = ['hand', 'skill'], ignoreRestrictedDrawLock = false,
  manaDiscount: number | ((instanceId: string) => number) = 0,
  griefPayment?: {sourceId:string;cardId:string;recipientId:string}, allowGuardedEffectPlay = false): void {
  if (hasEffectDefeat(s, playerId)) reject('defeated_cannot_play', 'A defeated player cannot play cards');
  if (new Set(choices.map(c => c.cardInstanceId)).size !== choices.length) reject('illegal_action', 'Duplicate card in play batch');
  if (!cardsCanPlayInAuthoredBatch(s, choices.map(choice => choice.cardInstanceId))) {
    reject('illegal_action', 'This card must be played alone');
  }
  const sasakiSource = choices.find(c => definition(s, c.cardInstanceId)?.id === SASAKI_TRIPLE_BLADE);
  if (sasakiSource && (quota !== 'regular' || !sasakiAppendBatchAllowed(s, playerId, choices))) {
    reject('append_only', 'Triple Blade requires two distinct face-up Agility attacks in the same regular batch');
  }
  const harmonyCanNewlyTrigger = player(s, playerId).servantCardId === 'servant.hijikata' &&
    !hijikataDistinctBasicAttacks(s, playerId);
  const faceUpChoiceCount = choices.filter((choice) => choice.faceDown !== true).length;
  if (faceUpChoiceCount > 0 && faceUpCardPlayLimitReached(s, playerId, faceUpChoiceCount)) {
    reject('face_up_card_play_limit_reached', 'Face-up card play limit reached for this round');
  }
  const requiredAdditionalIds = new Set(choices
    .filter(c => isRequiredAdditionalPlayCard(s, c.cardInstanceId))
    .map(c => c.cardInstanceId));
  const regularAttacks = choices.filter(c =>
    entersAttackArea(s, c.cardInstanceId) && !isExemptFromAttackPlayLimit(s, c.cardInstanceId));
  const regularAttackChoices = regularAttacks.length;
  const turn = regularTurn(s, playerId);
  if (turn && quota === 'regular' && regularAttackChoices > 0) {
    if (turn.movement === 'pending' || turn.regularPlay !== 'pending' || !regularAttackPlan(s, playerId, choices, true)) {
      reject('illegal_regular_batch', 'Complete movement first and submit the entire legal regular attack batch');
    }
  }
  if (quota === 'regular' && requiredAdditionalIds.size > 0 && regularAttackChoices === 0) {
    reject('append_only', 'Required additional-play cards need a regular attack in the same batch');
  }
  if (quota === 'regular' && attacksDeclaredThisRound(s, playerId) + regularAttackChoices > attackPlayAllowance(s, playerId)) {
    reject('attack_play_limit_reached', 'Attack play limit reached for this round');
  }
  const jointAdjustments = jointAttackAdjustments(s, choices);
  const sealCost = batchSealCost(s, choices);
  const sealsBefore = availablePlaySeals(s, playerId);
  if (sealCost > sealsBefore) reject('insufficient_command_seals', 'Cannot pay aggregate Command Seal card-play cost');
  let cost = 0;
  const paidManaByCard = new Map<string, number>();
  const quotedManaByCard = new Map<string, number>();
  for (const c of choices) {
    const allowRequiredAdditional = quota === 'regular' && requiredAdditionalIds.has(c.cardInstanceId) && regularAttackChoices > 0;
    const babylon = isGilBabylonSource(s,c.cardInstanceId);
    if (babylon && (quota !== 'regular' || c.faceDown || !babylonOption(c) ||
        !(peekStagedAttacks(s)[playerId] ?? []).includes(c)) || !babylon && c.gilBabylonChoice !== undefined) {
      reject('play_requirement','Babylon requires a current private staged attribute choice');
    }
    const discount = typeof manaDiscount === 'function' ? manaDiscount(c.cardInstanceId) : manaDiscount;
    const failure = quota === 'effect' && c.faceDown === true
      ? faceDownEffectPlayFailure(s, playerId, c.cardInstanceId)
      : playFailure(s, playerId, c.cardInstanceId, c.faceDown === true, true, quota === 'effect', quota === 'effect', allowRequiredAdditional, waiveManaCost || discount > 0, advanceGroupException, sourceZones, ignoreRestrictedDrawLock);
    if (failure) reject(failure, 'Card cannot be played in this batch');
    const quotedMana = quotePlay(s,c) + (c.faceDown ? 0 : jointAdjustments.get(c.cardInstanceId)?.mana ?? 0);
    quotedManaByCard.set(c.cardInstanceId, quotedMana);
    const paidMana = waiveManaCost ? 0 : Math.max(0, quotedMana - discount);
    if (!Number.isSafeInteger(paidMana) || paidMana < 0) reject('invalid_cost', 'Card paid mana provenance must be a nonnegative safe integer');
    paidManaByCard.set(c.cardInstanceId, paidMana);
    cost += paidMana;
  }
  if (cost > player(s, playerId).mana) reject('insufficient_mana', 'Cannot pay aggregate batch cost');
  const griefSources = choices.filter(choice => isNurseryGriefSource(s, choice.cardInstanceId));
  let griefDefinitionId: string | undefined;
  if (griefSources.length || griefPayment) {
    if (!griefPayment || griefSources.length !== 1 || griefSources[0]!.faceDown ||
        griefSources[0]!.cardInstanceId !== griefPayment.sourceId ||
        !nurseryGriefBasicOptions(s, playerId, choices).includes(griefPayment.cardId) ||
        !nurseryGriefRecipientOptions(s, playerId).includes(griefPayment.recipientId)) {
      reject('play_requirement','Jabberwock requires its chosen basic attack and same-location opponent');
    }
    const physical = card(s, griefPayment.cardId);
    griefDefinitionId = physical.definitionId;
    recordCardExposure(s, physical.instanceId, 'public', [], true);
    runtime(s).events.push({type:'nursery_grief_revealed',playerId,sourceCardId:griefPayment.sourceId,
      revealedCards:[{instanceId:physical.instanceId,definitionId:physical.definitionId}]});
    physical.ownerPlayerId = griefPayment.recipientId;
    physical.controllerPlayerId = griefPayment.recipientId;
    moveCard(s,physical.instanceId,'deck');
    shuffle(s,griefPayment.recipientId);
  }
  const closures = requiredPlayClosures(s, playerId, choices);
  if (!closures) reject('play_requirement', 'Required active controlled card is unavailable');
  for (const instanceId of closures) closeOwnAttack(s, playerId, instanceId);
  if (turn && quota === 'regular' && regularAttackChoices > 0) {
    const hand = s.cards.filter(c => c.controllerPlayerId === playerId && c.zone === 'hand');
    if (allHandFaceUpForbiddenByEffect(s, playerId)) {
      runtime(s).events.push({ type: 'hand_revealed_for_regular_play', playerId,
        revealedCards: hand.map(c => ({ instanceId: c.instanceId, definitionId: c.definitionId })) });
    }
  }
  const playedCards = choices.map(c => ({ instanceId: c.cardInstanceId, controllerId: playerId,
    cardType: definition(s, c.cardInstanceId)!.cardType, faceDown: !!c.faceDown }));
  spendMana(s, playerId, cost);
  const sealsAfter = sealsBefore - sealCost;
  if (sealCost > 0) {
    (player(s, playerId) as { commandSpells?: number }).commandSpells = sealsAfter;
    runtime(s).events.push({ type: 'command_seals_adjusted', playerId, resource: 'command_seals', delta: -sealCost, before: sealsBefore, after: sealsAfter });
  }
  if (turn && quota === 'regular' && regularAttackChoices > 0) writeActionTurn(s, playerId, { ...turn, regularPlay: 'complete' });

  for (const c of choices) {
    moveCard(s, c.cardInstanceId, cardPlayClassification(s, c.cardInstanceId).destinationZone);
    const playedDefinition = definition(s, c.cardInstanceId)!;
    const albionPowerBeforePlay = playedDefinition.id === ALBION_CALAMITY ? runtime(s).cardState[c.cardInstanceId]?.permanentPowerBonus : undefined;
    const limit = perGamePlayLimit(playedDefinition);
    if (limit) runtime(s).abilityUsage[`play:${c.cardInstanceId}:${limit.key}`] = (runtime(s).abilityUsage[`play:${c.cardInstanceId}:${limit.key}`] ?? 0) + 1;
    if (cardPlayClassification(s, c.cardInstanceId).playKind === 'attack') (runtime(s).attackPlayFacts ??= []).push({ instanceId: c.cardInstanceId, definitionId: card(s, c.cardInstanceId).definitionId, playerId, round: s.round.roundNumber, faceDown: !!c.faceDown });
    recordConsecutivePlay(s, c.cardInstanceId, c.faceDown === true);
    runtime(s).cardState[c.cardInstanceId] = { active: !c.faceDown, faceDown: !!c.faceDown, playedRound: s.round.roundNumber, playedAtSequence: ++runtime(s).sequence, paidManaOnPlay: paidManaByCard.get(c.cardInstanceId)!, ...(!c.faceDown || runtime(s).cardState[c.cardInstanceId]?.revealedByFaceUpPlay ? {revealedByFaceUpPlay: true as const} : {}), ...(runtime(s).cardState[c.cardInstanceId]?.removeAfterBattleRound === s.round.roundNumber ? {removeAfterBattleRound: s.round.roundNumber} : {}) };
    // First Sun's exact one-Seal/per-game play is removed by normal round cleanup.
    if (playedDefinition.id === 'servant.tezcat.skill.sc-tezcat-3' &&
        limit?.key === 'sc-tezcat-3.seal-play-cost' && limit.uses === 1 &&
        cardPlayCommandSealCost(playedDefinition)?.abilityId === limit.key &&
        playedDefinition.abilities.some(a => a.id === 'sc-tezcat-3.defeat-engaged' && isAcceptedDefeatAllEngagedOpponentsAbility(a))) {
      runtime(s).cardState[c.cardInstanceId]!.removeAtRoundEnd = true;
    }
    if (isNativeAlbionCalamity(s, c.cardInstanceId, playerId)) {
      const calamity = runtime(s).cardState[c.cardInstanceId]!;
      if (albionPowerBeforePlay !== undefined) calamity.permanentPowerBonus = albionPowerBeforePlay;
      calamity.removeAtRoundEnd = true;
    }
    const jointAdjustment = jointAdjustments.get(c.cardInstanceId);
    if (jointAdjustment) runtime(s).cardState[c.cardInstanceId]!.jointPlayPower = {
      round: s.round.roundNumber, controllerId: playerId, sources: jointAdjustment.sources,
    };
    recordFirstActivationRound(s, c.cardInstanceId);
    recordPhysicalCardPlayCount(s, c.cardInstanceId, !!c.faceDown);
    if (griefPayment?.sourceId === c.cardInstanceId && griefDefinitionId) {
      for (const key of Object.keys(runtime(s).abilityUsage)) {
        if (key.startsWith(JSON.stringify(['nursery-grief',c.cardInstanceId]).slice(0,-1)+',')) delete runtime(s).abilityUsage[key];
      }
      runtime(s).abilityUsage[nurseryGriefMarker(s,c.cardInstanceId,griefDefinitionId)] = 1;
    }
    const babylon = babylonOption(c);
    if (babylon) {
      const physical = runtime(s).cardState[c.cardInstanceId]!;
      physical.values = { ...physical.values, [BABYLON_CHOICE]: babylon.attributes.length };
      physical.attributeOverrides = ['宝具',...babylon.attributes];
      physical.attributeOverrideExpiresAtRound = s.round.roundNumber;
    }
    if (playedDefinition.id===ENKIDU_ARMAMENT_CARD &&
        playedDefinition.abilities.some(a=>isEnkiduArmamentStack(a,playedDefinition.id)) &&
        enkiduStackContents(s,card(s,c.cardInstanceId)).length) {
      // Completing a real new play resets physical state, not the attached cards or their order.
      const attrs=definition(s,c.cardInstanceId)?.cardFace.attributes;
      if(Array.isArray(attrs))runtime(s).cardState[c.cardInstanceId]!.attributeOverrides=[...attrs];
    }
    applyMorganAvalonAttackAttributes(s,c.cardInstanceId);
    recordMorganResidualPhysicalPlay(s, playerId, c.cardInstanceId, residualAttackInstance(s, c.cardInstanceId));
    if (c.faceDown) card(s, c.cardInstanceId).visibility = { scope: 'owner_only', ownerPlayerId: playerId };
    else {
      recordCardExposure(s, c.cardInstanceId, 'public', [], true);
      if (tracksMedusaOriginalEyes(s)) recordMedusaSpecialEntry(s, c.cardInstanceId, playerId);
    }

    // Track noble phantasm costs for cards with 宝具 attribute
    const d = definition(s, c.cardInstanceId);
    if (d && !c.faceDown) {
      const attributes = morganAvalonQualifyingAttack(s,c.cardInstanceId) ? getEffectiveCardAttributes(s,c.cardInstanceId)
        : Array.isArray(d.cardFace.attributes) ? d.cardFace.attributes : [];
      if (attributes.includes('宝具')) {
        const cardCost = quotedManaByCard.get(c.cardInstanceId)!;
        if (!runtime(s).noblePhantasmCostsThisRound[playerId]) {
          runtime(s).noblePhantasmCostsThisRound[playerId] = [];
        }
        runtime(s).noblePhantasmCostsThisRound[playerId]!.push({
          cardId: c.cardInstanceId,
          cost: cardCost
        });
      }
    }
  }
  const counters = runtime(s).playCounters ??= {
    round: s.round.roundNumber,
    cardsPlayedByPlayer: {},
    attacksDeclaredByPlayer: {},
  };
  if (counters.round !== s.round.roundNumber) {
    counters.round = s.round.roundNumber;
    counters.cardsPlayedByPlayer = {};
    counters.faceUpCardsPlayedByPlayer = {};
    counters.attacksDeclaredByPlayer = {};
  }
  counters.cardsPlayedByPlayer[playerId] = (counters.cardsPlayedByPlayer[playerId] ?? 0) + choices.length;
  if (quota === 'regular') {
    const faceUpAttacks = choices.filter(c => !c.faceDown && cardPlayClassification(s, c.cardInstanceId).playKind === 'attack');
    if (faceUpAttacks.length >= 2) {
      const attrCounts = new Map<string, number>();
      for (const c of faceUpAttacks) {
        for (const attr of new Set(getEffectiveCardAttributes(s, c.cardInstanceId))) {
          attrCounts.set(attr, (attrCounts.get(attr) ?? 0) + 1);
        }
      }
      const maxShared = Math.max(0, ...attrCounts.values());
      for (const buff of runtime(s).postActivationBasicPowerBuffs ?? []) {
        if (buff.round === s.round.roundNumber && buff.controllerId === playerId && !buff.sameAttributeTriggered &&
            maxShared >= buff.minSameAttributeAttacks) {
          buff.sameAttributeTriggered = true;
          runtime(s).ongoingEffects.push({
            id: nextId(s, 'same-attr-total-power'),
            sourceCardId: buff.sourceCardId,
            abilityId: buff.abilityId,
            controllerId: playerId,
            starts: 'immediate',
            duration: 'this_round',
            startRound: s.round.roundNumber,
            expiresAtRound: s.round.roundNumber + 1,
            cleanup: '',
            sourceMustRemainActive: false,
            ruleModifiers: [{
              sourceCardId: buff.sourceCardId,
              controllerId: playerId,
              definition: {
                id: 'battle_total_power',
                operation: 'add',
                rule: 'battle.totalPower',
                scope: { subject: 'controller' },
                value: buff.sameAttributeTotalPowerBonus,
              },
            }],
            publicZones: [],
          });
        }
      }
    }
  }
  counters.faceUpCardsPlayedByPlayer ??= {};
  counters.faceUpCardsPlayedByPlayer[playerId] = (counters.faceUpCardsPlayedByPlayer[playerId] ?? 0) + faceUpChoiceCount;
  if (quota === 'regular') {
    counters.attacksDeclaredByPlayer[playerId] = (counters.attacksDeclaredByPlayer[playerId] ?? 0) + regularAttackChoices;
  }
  if (quota==='regular' && turn?.regularPlay==='pending' && regularAttacks.length===2) {
    for (const own of regularAttacks) {
      if (own.faceDown || !definition(s,own.cardInstanceId)?.abilities.some(a=>isEnkiduEnuma(a,definition(s,own.cardInstanceId)!.id))) continue;
      const partner=regularAttacks.find(other=>other.cardInstanceId!==own.cardInstanceId)!;
      if (!hasEnumaCompanionPower(s,partner.cardInstanceId)) continue;
      const key=enumaBatchFlag(s,own.cardInstanceId,partner.cardInstanceId);
      if(key)runtime(s).usedAbilities[key]=s.round.roundNumber;
    }
  }
  if (sasakiSource) settleSasakiTripleBlade(s, playerId, sasakiSource.cardInstanceId);
  const hasDarkAttack = choices.some(choice => choice.faceDown === true && cardPlayClassification(s, choice.cardInstanceId).playKind === 'attack');
  const canSettleHarmony = harmonyCanNewlyTrigger && !(sealCost > 0 && sealsAfter === 0);
  const hasLawOrder = hasDarkAttack && canSettleHarmony && openHijikataLawOrder(s, playerId, playedCards);
  if (!hasLawOrder && canSettleHarmony) {
    const batch = hasDarkAttack && !hijikataSincerityLaw(s, playerId) ? playedCards.filter(c => !c.faceDown) : playedCards;
    settleHijikataHarmony(s, playerId, batch);
  }
  if (!hasLawOrder && hasDarkAttack) settleHijikataSincerity(s, playerId);
  if (sealCost > 0 && sealsAfter === 0) {
    processEvent(s, { id: nextId(s, 'empty-seals-card-play'), type: 'after_controller_loses_all_command_seals', playerId });
  }
  const faceUp=choices.filter(c=>!c.faceDown);
  const guardRows=choices.filter(c=>!c.faceDown || guardSkillCardType(definition(s,c.cardInstanceId)?.cardType));
  const hasGuardOpportunity=(quota==='regular' || allowGuardedEffectPlay) && guardRows.length>0 && guardRows.length<=2 &&
    !!runtime(s).pack.cards[BRADAMANTE_RING_CARD] &&
    s.cards.some(c=>{
      const guard=c.controllerPlayerId!==playerId && s.players.some(p=>p.id===c.controllerPlayerId && p.status==='active') &&
        curseGuardAbility(s,c.instanceId);
      return guard && !abilityLimitReached(s,c.instanceId,guard);
    }) &&
    guardRows.some(c=>c.faceDown || directGuardablePlayAbilityIds(s,c.cardInstanceId).length);
  if (hasGuardOpportunity) {
    const r=runtime(s);
    if (r.pendingCurseGuardPlayQueue) reject('resolution_failed','Another guarded play batch is pending');
    r.pendingCurseGuardPlayQueue=guardRows.map(c=>[
      {id:nextId(s,'declare'),type:'on_use_declared',playerId,sourceCardId:c.cardInstanceId,playedCards},
      {id:nextId(s,'play'),type:'on_card_played',playerId,sourceCardId:c.cardInstanceId,playedCards},
    ]);
    drainCurseGuardPlayQueue(s);
  } else for (const c of faceUp) {
    processEvent(s, { id: nextId(s, 'declare'), type: 'on_use_declared', playerId, sourceCardId: c.cardInstanceId, playedCards });
    processEvent(s, { id: nextId(s, 'play'), type: 'on_card_played', playerId, sourceCardId: c.cardInstanceId, playedCards });
  }
}
/** Trusted server hook after the enclosing action validates its normal/effect play quota. Not an AbilityCommand. */
export function playAbilityCardBatch(s: GameState, playerId: string, choices: Omit<PlayCardAction, 'type'>[]): void {
  const r = runtime(s);
  if (r.pendingDecision || r.responseWindows.length || r.hostRequests.length) reject('pending_resolution', 'Resolve current decision first');
  const copy = structuredClone(s);
  copyBattlefieldAttackOfferServerAuthority(s, copy);
  copyBattleCloseDrawPlayServerAuthority(s, copy);
  playBatch(copy, playerId, choices.map(c => ({ ...c, type: 'play_card' })));
  runtime(copy).revision++; Object.assign(s, copy);
  copyBattlefieldAttackOfferServerAuthority(copy, s);
  copyBattleCloseDrawPlayServerAuthority(copy, s);
}
/** Transactional mutation of server state; only a safe DTO is returned, even on rejection. */
export function dispatchAbilityCommand(s: GameState, playerId: string, command: AbilityCommand): DispatchResult {
  const before = runtime(s).events.length; const beforeCalculations = runtime(s).calculations.length; const copy = structuredClone(s);
  copyOpponentCloseToOneServerAuthority(s, copy);
  copyBattlefieldAttackOfferServerAuthority(s, copy);
  copyBattleCloseDrawPlayServerAuthority(s, copy);
  const resumesRoundEnd = copy.round.activePhase === 'round_end';
  try {
    if (resumesRoundEnd) roundEndDispatchInProgress.add(copy);
    try { dispatch(copy, playerId, command); }
    finally { if (resumesRoundEnd) roundEndDispatchInProgress.delete(copy); }
    resumeCurseGuardAfterNestedWork(copy);
    drainCurseGuardPlayQueue(copy);
    resumeCurseGuardParent(copy);
    openNextBattlePaidCostRefund(copy);
    settleRevealedBasicTerminalRemovals(copy);
    dissolveTemporaryAttacks(copy);
    dissolveMolayClosedOuterLife(copy);
    closeEdisonBelowTwoMana(copy);
    if (resumesRoundEnd) cleanupOngoing(copy);
    offerCarmillaBloodbathFromManaOverflow(copy, runtime(s).effectDefeats?.length ?? 0);
    pruneCarmillaBloodbathWindows(copy);
    runtime(copy).revision++;
    Object.assign(s, copy);
    copyOpponentCloseToOneServerAuthority(copy, s);
    copyBattlefieldAttackOfferServerAuthority(copy, s);
    copyBattleCloseDrawPlayServerAuthority(copy, s);
    return { ok: true, view: projectAbilityState(s, playerId),
      events: runtime(s).events.slice(before).filter(e => !e.visibility || e.visibility === playerId).map(({ visibility: _, ...e }) => e),
      calculations: runtime(s).calculations.slice(beforeCalculations).filter(c => c.controllerId === playerId).flatMap(c => c.lines) };
  } catch (error) {
    if (!(error instanceof RuleRejection)) throw error;
    const sourceId = command && 'cardInstanceId' in command ? command.cardInstanceId : undefined;
    const source = s.cards.find(c => c.instanceId === sourceId && c.controllerPlayerId === playerId);
    const blocked = source ? definition(s, source.instanceId)?.abilities.find(a => a.execution.mode === 'host_adjudicated') : undefined;
    // Project from a clone: projection helpers may lazily initialise derived mode state,
    // which must never leak into the caller's authoritative state.

    return { ok: false, view: projectAbilityState(structuredClone(s), playerId), events: [], calculations: [], rejection: { code: error.code, message: error.message,
      ...(error.code === 'host_adjudicated' && blocked ? { allowedOperations: blocked.execution.allowedOperations } : {}) } };
  }
}
/** The transport should expose only dispatch/view; phase and event hooks are trusted server operations. */
export function createAbilitySession(initialState: GameState) {
  const authority = structuredClone(initialState);
  return {
    dispatch: (authenticatedPlayerId: string, command: AbilityCommand) => dispatchAbilityCommand(authority, authenticatedPlayerId, command),
    view: (authenticatedPlayerId: string) => projectAbilityState(authority, authenticatedPlayerId),
    processEvent: (event: AbilityEvent) => processAbilityEvent(authority, event),
    advancePhase: (next: PhaseName, round?: number) => advanceAbilityPhase(authority, next, round),
  };
}

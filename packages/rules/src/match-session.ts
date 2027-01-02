import {kadocRussiaBattleLosses,publicKadocReceipt,KADOC_EXPAND_TARGET,KADOC_QUICK_TARGET} from './ability/kadoc-native';
import {ARCUEID_DRAWN} from './ability/arcueid-abilities';
import { initializeRaniSituationPool, offerRaniSituation, resolvedRaniSituation, RANI_SITUATION_TARGET, validRaniSituationDecision, RANI_PREDICTION_TARGET, beginRaniPredictions, settleRaniEliminationBatch, raniSituationPool, raniAstrologySource, RANI_EVENT_TARGET, offerRaniEvent, resolvedRaniEvent, validRaniEventDecision, raniEventOfferMatchesSlot, validRaniHistoryForRestore, validRaniSessionHistory } from './ability/rani-native';
import {isReinesNamedPhysical} from './ability/reines-abilities';
import { SEI_S1, SEI_INHERIT_ABILITY_TARGET, SEI_FULL_MOON_TARGET, validSeiBasicHistory, validSeiPillowHistory, validSeiFullMoonHistory, validSeiStoredValues, validSeiSpringChoices } from './ability/sei-shonagon-abilities';
import { BABYLON_PAYMENT, SIEG_PAYMENT } from './ability/pre-stage-payment-contract';
import {settleOrdinaryMealRecycle} from "./ability/shirou-meal";
import {ASC_FINISH,COLD_RECEIPT,COLD_PUBLIC,isColdStorageLifecycle} from './ability/shishigou-cold-storage';
import {validJuliusAgingForRestore} from './ability/julius-aging';
import {JULIUS_DELAY} from './ability/julius-stealth-contract';
import {KIREI_INTEL_RECEIPT,validKireiIntel} from './ability/kirei-role';
import {validArtoiraRevisedOpening} from './ability/artoira-revised';
import {validMuramasaPairHistory} from './ability/artoira-muramasa-pair';
import { recordTwelveLaborsAttackRetention, recordTwelveLaborsAttackExit } from './ability/attack-entry-facts';
import { recordTwelveLaborsZoneLifecycle } from './ability/twelve-labors';
import { ROMULUS_DISARM, ROMULUS_ROME, validRomulusStatusRow, validRomulusLedger } from './ability/romulus-state';
import { effectiveBattleEventPoolVp, eventManaRewardComponentAmount, fairyRoundTableVpComponentAmount } from './ability/event-reward-component-bonus';
import { hasCommittedXReceiptEvidence, validCommittedPrintedXHistory, hasFrankFormalReceiptEvidence, validFrankFormalPlayHistory } from './ability/attack-entry-facts';
import {HAORI_DRAW_STARTED} from './ability/scheduled-battle-entry-draw';
import {ROCHE_ASCENSION_COMMITTED,validRocheSacrificeState,readRocheSacrifice} from './ability/roche-ascension';
import {ROCHE_ASCENSION,ROCHE_BETRAYAL,ROCHE_DISPUTE_ABILITY} from './ability/roche-ascension-contract';
import {validatedParticipantDefeatAssignmentHistory} from './ability/effect-defeat';
import {hasJinakoSkippedDeployment} from './ability/jinako-basic-conversion';
import {juliusSkipsAdvance,establishJuliusStealth,juliusPendingActionDeployment,completeJuliusDeployment,juliusActionStartOwed,validJuliusStealthForRestore,juliusWorkshopAllowed,juliusPendingDeployment,canJuliusDelay,validJuliusDeploymentLogForRestore,completeJuliusUnavailability} from './ability/julius-stealth';
import { isTokiomiBurnRemovalDecision } from './ability/tokiomi-burn';
import { restartBoundaries } from './ability/round-restart-provenance';
import { hasNativeRoundAttemptMarker, nativeRoundAttempt, nativeRoundAttemptEventId, setNativeRoundAttemptMarker } from './ability/round-attempt-event';
import { projectTokiomiBurnOptions, observeEffectiveDefeatGrowth, moriartyPenHasPrintedPower, settleMoriartyPhysicalDeparture } from './ability/interpreter';
import { PUBLIC_TOOL_TARGET, publicToolDecisionStage } from './ability/tokiomi-public-tools';
import { armOpeningDeckMembership, finalizeOpeningDeckMembership, isOpeningDeckMembershipShape, validateOpeningDeckMembership,nativeStarterDeckMemberId } from './ability/opening-deck-members';
import {observeCielRoundVpCredits} from './ability/ciel-doctrine';
import { requireJinakoNativeOpeningComposition } from './ability/jinako-opening-power';
import { SHIKI_MASTER, SHIKI_FLASH_STOCK, SHIKI_OPENING, shikiStockInstanceId } from './ability/shiki-nanaya-native';
import { validatePlayerHabitProfile } from './ai/telemetry-types';
import {DISPUTE_OPEN,DISPUTE_DONE,DISPUTE_PARENT_MOVE,isDisputePrivateChoice,validParticipantDisputeState} from './ability/participant-dispute';
import {planMasterDeckBonusDraw,bonusDrawFact,DRAW_BONUS_FACT,DRAW_CALLBACK_FACT,provenMasterDeckDrawBonus,ordinaryDrawStepFact} from './ability/master-deck-draw-bonus';
import {preflightMasterDeckOpeningBonus,beginShiftedParticipantDraw} from './ability/interpreter';
import {
  COLOR_TOKEN_SITUATION_TARGET, decodeColorTokenEventTarget, decodeColorTokenExtraSituationTarget,
  isColorTokenReplaceableAttribute, mapCombatModifierRulesByColorToken,
  mapReplaceableAttributes, refreshDerivedCardPlayForbids,
} from './ability/color-token';
import { settleReturnSilenceAtOwnerSeat } from './ability/interpreter';
import { committedGoredolfResolve } from './ability/goredolf-round-commitment';
import { projectOwnerAscensionPreview, type OwnerAscensionPreview } from './ability/master-ascension-unlock-capability';
import {initializeKadocRussiaPool} from './ability/kadoc-native';
import {KADOC_OPEN} from './ability/kadoc-contract';
import { borrowedInTransit, isBorrowedEvent, setBorrowedInTransit, splicePhysicalEventDeck, writePhysicalEventDeck, type PhysicalDeckEvent } from './ability/borrowed-event-identity';
import { applyShinjiGrailVpGain } from './ability/shinji-grail-core';
import { publicEventSource } from './projection/public-event-source';
import {projectTohnoPublicEvent} from './ability/shiki-tohno-native';
import {TOHNO_COMMUNION} from './ability/shiki-tohno-contract';
import { FAIRY_ROUND_TABLE, fairyRoundTableBattleRecipients } from './ability/event-fairy-round-table';
import { PERMAFROST_EMPIRE, permafrostTargets } from './ability/event-permafrost-empire';
import { CREATION_DESTRUCTION, settleCreationDestructionActionEnd } from './ability/event-creation-destruction';
import { ETERNAL_ICE_FLAME } from './ability/event-eternal-ice-flame';
import { PROPER_HUMAN_HISTORY, removeProperHumanHistoryBorrowedEvents } from './ability/event-proper-human-history';
import { createLostbeltEventPile, drawLostbeltEvent, isLostbeltEventId, lostbeltOpeningEventSlots, LOSTBELT_EVENT_IDS, recordLostbeltDeparture, releaseIndiaRockForNitocrisBurial, validLostbeltEventPile } from './core/alien-lostbelt-event-pile';
import { STARTING_ALIEN_APOSTLES, validStartingAlienProgress, startingAlienExpansionDecision, withStartingAlienElimination } from './ability/starting-alien-god';
import { ALIEN_GOD_MASTER, alienClimaxAtRound, settleOlgaRoundEightReplacement, settleOliveEliminationSubstitution } from './ability/olga-olive-branch';
import { projectPublicBattleSubtotals } from './projection/battle-power-subtotals';
import { currentDeploymentBonus } from './core/terrain-advantage';
import { committedTerrainEffect, committedEffectDefeat, committedResourceEffect, committedRoundPowerEffect } from './projection/committed-resource-effect';
import { automaticAbilityReceipts, automaticEventReceipts, automaticReceipt, automaticResource, projectAutomaticFacts, projectHistoricalPublicAutomaticFacts, sionTrainingExperienceReceipts,
  type AutomaticReceipt, type AutomaticStage } from './projection/automatic-settlement';
import { projectOwnerDeckComposition, type OwnerDeckComposition } from './projection/owner-deck-composition';
import { currentEffectiveServantId } from './ability/arash-stella';
import { committedPublicP05SelfClose, committedPublicVolunteerSkillClose } from './projection/committed-card-close';
import { isPrivateTableFieldChoice, ownerTableJournal, publicTableJournal } from './projection/table-journal';
import { committedTableObservation, type CommittedTableObservation } from './projection/committed-table-observations';
import { committedPublicBoardChange, PUBLIC_BOARD_CHANGE } from './projection/committed-public-board-change';
import { EVENT_POOL_LOSS_PLAY_RECEIPT } from './ability/event-pool-loss-obligation';
import { joinAttackArea } from './ability/attack-entry-facts';
import { initializeEventRulePlacements, neutralEventAttackBaseRules } from './ability/event-rule';
import { projectPublicEventResponse } from './projection/public-event-response';
import { activeExactEvents, ANGEL_HEART, ANGEL_GRANT, isActiveExactEvent, SLEEP_EVENT_AWARD, VAST_OCEAN } from './ability/event-reward-routing';
import { coreEventRetainedAt } from './ability/event-core-retention';
import { isActiveCardSource } from './core/card-source-state';
import { buildTacticalProfile } from './ai/tactical-profile';
import { createAiPublicMemory, HeuristicPolicy, type AiOwnCardFact, type AiPolicy, type AiSeatConfig } from './ai/index';
import { selectAiDraftPair, type DraftCandidate } from './ai/draft';
import { automationTargetCandidates, automationTargetMinimum } from './ai/staged-play-continuation';
import { hasCommanderResidue } from './ability/commander-combat-residue';
import { shouldKeepTimedAttackAtCleanup } from './ability/timed-attack-retention';
import { isAcceptedDefinitionDeclarationDeckAbility } from './ability/definition-declaration-deck-capability';
import {classifyIndiaRoundCleanup,commitIndiaRoundCleanup,currentIndiaCycle,currentEraValue,indiaEventCatalogue,indiaEventDefinition,optedIndiaRestoreIds} from './ability/peperoncino-era-cycle';
import {emperorResidueActive, isBeastPoolCard, returnBeastToDiscard, validBeastCustodyForRestore} from './ability/chaos-beast-deck';
import { isAmakusaEventPowerInitializer } from './ability/event-removal-power';
import { isAcceptedOriginStillnessPrintedCostAbility } from './ability/origin-stillness-printed-cost-capability';
import { workshopActive } from './ability/taiga-stamps';
import { situationById, climaxSituations, nonClimaxSituations, type MatchSituationDefinition } from './core/match-situations';
import { bazettSwordPrivileges, validLogicalDayCycleState } from './ability/logical-day-cycle';
import { AMAKUSA_MANA_ABILITY, AMAKUSA_MANA_CANCEL, AMAKUSA_MANA_SELF, AMAKUSA_MANA_TARGET, commitAmakusaMana, quoteAmakusaMana } from './ability/amakusa-mana-payment';
import { AMAKUSA_ENTRY_TARGET, AMAKUSA_ENTRY_PAY, AMAKUSA_ENTRY_DECLINE, amakusaDeploymentEntryDecision, debitAmakusaVoluntaryEntry, quoteAmakusaVoluntaryEntry } from './ability/amakusa-voluntary-entry';
import { sionMashStartingReplacement } from './ability/sion-mash-replacement';
import { isFaceDownRemovedCard } from './schema/card';
import {currentMoonLocality,expireLocalizedMoonEvent,moonEventPairSelection} from './ability/moon-event-locality';
import { moonHolyGrailBattlefieldActive, moonHolyGrailEnabled } from './ability/moon-holy-grail';
import { activeMoonMerge, groupLocation } from './ability/moon-merge';
import { alicePhantom } from './ability/alice-play-and-loss';
import { civilizationRuin, civilizationRuins, discardCivilizationRuinCard, drawCivilizationRuinCard, isCivilizationRuinBattlefield, markCivilizationRuinBattlefield } from './ability/altera-tear';
import { drainPostScoringWinObligations, announceEventPlacementReveal, hasActiveRuleModifier, offerUnresolvedJinAtSettlement,livePublicShiftedRefill } from './ability/interpreter';
import { ordinaryHandSize,skipShiftedOrdinaryRefill,pendingShiftedRefills,beginShiftedRefill,pauseShiftedRefill,finishShiftedRefill,activeShiftedRefillPending,validShiftedRefillState,hasShiftedRefillInProgress,shiftedRefillAwaitingEntry } from './ability/deferred-refill';
import { EVENT_PLACEMENT_REVEALED } from './ability/event-challenge';
import { powerEchoHuntBattlefields, settlePowerEchoHunts } from './ability/interpreter';
import { ECHO_HUNT_CHOICE, ECHO_COLLECTION_CHOICE, powerEchoState } from './ability/power-echoes';
import {
  MORIARTY_AMPLIFY_CARD_TARGET,
  MORIARTY_AMPLIFY_SKILL_TARGET,
  MORIARTY_DETACH_TARGET,
  MORIARTY_PEN_TARGET,
  validMoriartyModeStateForRestore,
} from './ability/moriarty-abilities';
import { CROWN_DEF, CROWN_CLOSE, isCrownBattleAbility, GOLEM_DEFS, GOLEM_CLOSE, isGolemCloseAbility } from './ability/loader';
import {rememberAmorEliminationSource, returnBattleLoserSkillsOnElimination, validAngraVergState, validBattleLoserSetAsideSkills} from './ability/interpreter';
import { MORGAN_AVALON_PAYMENT, validateMorganAvalonHistory } from './ability/morgan-avalon-advance';
import { deferMorganJoinedNoblePhantasm, morganJoinedTezcatAttackIds, readMorganIdealOutcome, validateMorganIdealRemovalHistory, pendingMorganWinObligations, settledMorganWinBattlefields } from './ability/morgan-ideal-removals';
import { NITO_MAGIC_ABILITY, NITO_MAGIC_CHOICE, makeNitocrisBurialOffer, nitocrisBurialPending, nitocrisMode, NITO_RESTORE_TARGET } from './ability/nitocris-egyptian-magic';
import { CARMILLA_BLOODBATH, CARMILLA_BLOODBATH_WINDOW, isCarmillaBloodbathWindow, isHistoricalCarmillaNurseryPayment, validCarmillaBloodbathReceipt, validCarmillaBloodbathWindow } from './ability/carmilla-native-bloodbath';
import { validReactionArmState, isAcceptedMovedSourceDoubleAbility } from './ability/reaction-counter-capability';
import { isAcceptedSourceLocationBasicPowerAbility, SOURCE_LOCATION_BASE_POWER_ATTRIBUTES, type SourceLocationBasePowerAttribute } from './ability/source-location-castle';
import { isAcceptedBattlePaidCostRefundAbility } from './ability/revealed-card-mechanics';
import { isAcceptedSelfManaOverflowPowerCloseAbility } from './ability/mana-transaction-capability';
import { isAcceptedSpendCounterIgnoreBattleLossAbility, isAcceptedPhysicalCardReplayGrowthAbility, isAcceptedDiscardBasicReplayCounterAbility, sourceReplayCostStep } from './ability/deck-recycle-replay-growth-capability';
import { matchesCarmillaPresenceAttackPayment } from './ability/carmilla-native-bloodbath';
import { committedPresencePowerRows, settleSharedFieldDeclaredPresence } from './core/combat-resolver';
import { projectHistoricalScoringPayload } from './core/scoring-resolver';
import { dueRoundPlayBonuses } from './ability/round-play-bonus';
import { isRoundEndHandLimitDecision, roundEndHandLimit } from './ability/round-end-hand-limit';
import { commitRoundEndHandDiscard } from './ability/interpreter';
import { dissolveTemporaryAttacks, validTemporaryAttackState, validRoundHandVisibilityState } from './ability/temporary-attacks';
import { validAkashaBaseState } from './ability/akasha-vessel-base';
import { immuneToEffectDefeat, validEffectDefeatState,closeParticipantEffectDefeatEpoch,PARTICIPANT_DEFEAT_AUTHORIZED,PARTICIPANT_DEFEAT_ASSIGNED,PARTICIPANT_DEFEAT_EPOCH_CLOSED } from './ability/effect-defeat';
import { expireTemporaryServantConcealment, isSourcePlayVpLossAbility } from './ability/owner-self-mechanics';
import { CHALDEAS_REVEAL, CHALDEAS_SWAP, chaldeasSource, continueActionReveals, currentMatchDeckBottom, isChaldeasClimaxRound, isPastClimaxScheduleReference, matchReveal, openChaldeasReveal, ordinarySituationDeck } from './ability/chaldeas-reveal';
import { movementLocks } from './ability/movement-locks';
import {assignDeploymentTerrain,normalizeTerrainState,releaseTerrain} from './ability/terrain-state';
import {kariyaStepTax} from './ability/kariya-abilities';
import { resolveStandardRoundEnd, type StandardMatchOutcome } from './core/elimination-resolver';
import { fantasyTreeWinnerEvidence } from './ability/alien-climax-evidence';
import { PRE_DRAW_EXPANSION } from './ability/lostbelt-predraw-expansion';
import { blankEarthIsCurrent, whiteoutWindowSource, WHITEOUT_RESPONSE } from './ability/alien-blank-earth';
import {
  advanceAbilityPhase, calculateCardPower, settleAdvanceEndLocationDiscards,
  readSaberExcaliburVictory,
  readLionKingRhongomyniadVictory,
  takeDueVladDeployment, offerLostbeltPredrawExpansion,
  validVladDeploymentsForRestore,
  applyMorganAvalonAttackAttributes,
  offerCarmillaBloodbathFromManaOverflow,
  battleDrawnPhaseWindow, dispatchAbilityCommand,
  drawOpeningCardsWithRecycleChoice,
  initializeAbilityRuntime,
  initializeActionTurns,
  clearPriorNeroRoundOrder,
  orderedRoundPlayers,
  removeConsumedDefinitionSetRelocationSources,
  actionTurnProgress,
  completePlayerActionTurn,
  getLegalActions,
  castleReplayChoiceLabel, isMordredHelmOffer, isOwnedMordredHelmOffer, isCanonicalGenericPendingDecisionForRestore, validSionAetherForRestore, resumeMandatoryMatchOpening,
  offerKaynethVolumenDraw, isKaynethVolumenDrawWindow, validKaynethVolumenWindow, kaynethCurrentOpeningCursor,
  sionMoonRestartPlan, advanceSionMoonRestart, validSionMoonRestartForRestore, validSionClassExTrainingForRestore,
  isCanonicalBattleStartQueueForRestore, isCanonicalOpponentCloseToOneQueueForRestore,
  isCanonicalPostScoringCursorForRestore,
  isCanonicalCurseGuardResume,
  isCanonicalCurseGuardPlayQueue, isCanonicalAfterPlayBatchQueue,
  isCanonicalCurseGuardParentContinuation,
  isDeferredAbilityRuntimeProvenanceValidForRestore,
  degradeStaleRestoredResponseWindows,
  drainAliceOutcomeChoices, openAlicePrimaryBattleChoice,
  processAbilityEvent,
  projectAbilityState,
  projectAiRulerSealFacts,
  recordMasterAscensionUsage,
  resolveMandatoryCombatManaGrants,
  settleAvicebronGolemClose,
  SAITOU_FLAG_CLOSE_ATTRIBUTE,
} from './ability/interpreter';
import {
  createOpponentCloseToOnePersistenceScope,
  copyOpponentCloseToOneServerAuthority,
  exportDoCloseToOneFacts, validateDoCloseToOneFacts, installDoCloseToOneFacts,
  isOpponentCloseToOnePersistenceScope,
  revokeOpponentCloseToOnePersistenceTrust,
  hasOpponentCloseToOneOmittedTrustedReplayAuthority,
  hasOpponentCloseToOneTrustedReplayAuthority,
  rememberOpponentCloseToOneTrustedReplayLineage,
  resolveOpponentCloseToOnePersistenceSecret,
  persistOpponentCloseToOneReplayManifest,
  persistOpponentCloseToOneServerAuthority,
  pruneOpponentCloseToOneTrustedReplayTransactions,
  rememberOpponentCloseToOneTrustedReplayCheckpoint,
  restoreOpponentCloseToOneServerAuthority,
  synchronizeOpponentCloseToOneCurrentTrust,
  synchronizeOpponentCloseToOneTrustedReplayCheckpoints,
  verifyOpponentCloseToOneReplayManifest,
  verifyOpponentCloseToOneTrustedReplayCheckpoints,
  verifyOpponentCloseToOneTrustedReplayLineage,
  type OpponentCloseToOneReplayManifestEntry,
  type OpponentCloseToOneReplayManifestSeal,
  type OpponentCloseToOneServerAuthoritySeal,
} from './ability/opponent-close-to-one-authority';
import { hmacSha256Hex, sha256Hex } from './ability/portable-sha256';
import { captureDoProcessedUpdate, cloneDoExecutionState, commitDoExecutionLedger, doHasProcessedEvent, doProcessedMutationCount, hasDoStageHistory, installDoProcessedArchive, ownedDoArchiveRows, processedKeyCount, recoverDoProcessedArchive, stageAppendOnly, useDoProcessedCandidate, type DoProcessedUpdate } from './do-incremental-capture';
import {
  isBattleCloseDrawPlayServerAuthorityConsistent,
  copyBattleCloseDrawPlayServerAuthority,
  exportDoBattleCloseDrawPlayFacts, validateDoBattleCloseDrawPlayFacts, installDoBattleCloseDrawPlayFacts,
  persistBattleCloseDrawPlayServerAuthority,
  restoreBattleCloseDrawPlayServerAuthority,
  type BattleCloseDrawPlayServerAuthoritySeal,
} from './ability/battle-close-draw-play-authority';
import {
  isBattlefieldAttackOfferServerAuthorityConsistent, persistBattlefieldAttackOfferServerAuthority,
  copyBattlefieldAttackOfferServerAuthority,
  exportDoBattlefieldAttackOfferFacts, validateDoBattlefieldAttackOfferFacts, installDoBattlefieldAttackOfferFacts,
  restoreBattlefieldAttackOfferServerAuthority, type BattlefieldAttackOfferServerAuthoritySeal,
} from './ability/battlefield-attack-offer-authority';
import { ATALANTA_SERVANT, ATALANTA_BOAR, declaredStoredCardValueIds, MELT_ABSORB, MELT_ABSORB_CARD, ROBIN_BOW_CARD, ROBIN_BOW_POISON } from './ability/loader';
import { firstActivationStoredValueId, hasFirstActivationRoundInitializer } from './ability/first-activation-value';
import { clearTransientCardTransformState, getEffectiveCardAttributes, isStoredCardValueId } from './ability/card-instance-state';
import { assertExecutableCardPack, type ExecutableCardPack } from './ability/executable-card-pack';
import { isAcceptedLowerVpLoneBattlefieldDeploymentAbility } from './ability/deployment-destinations';
import { flushBattleTerminalEvent, stageBattleTerminalEvent } from './ability/battle-terminal';
import { hasJudgmentComparison, validJudgmentRestoreReceipts } from './ability/leonardo-judgment';
import { deploymentSlots, stomachAllowsBattlefieldDeployment } from './ability/deployment-hooks';
import { fujinoPhysicalInjury } from './ability/fujino-injury-draw';
import type {
  AbilityCategory,
  AbilityCommand,
  AbilityEvent,
  AbilityPlayerView,
  DispatchResult,
  ExecutableCardDefinition,
  ExecutableCharacterDefinition,
  InternalResolutionNode,
  LegalAction,
  ResolutionEffectOutcome,
  ResolutionNodeStatus,
  SafeEvent,
} from './ability/types';
import {
  createTezcatS2BattlePlanner, isTezcatS2SessionSource, hasTezcatS2OptIn, TEZCAT_S2_ABILITY_ID,
  type TezcatS2PrivateCheckpoint, type TezcatS2ResolutionPlanRow, type TezcatS2TrustedBattle,
} from './ability/tezcat-secret-battle-plan';
import { CARMILLA_DEPLOYMENT_ABILITY, CARMILLA_DEPLOYMENT_DECLINE, CARMILLA_DEPLOYMENT_OPTION,
  CARMILLA_DEPLOYMENT_SOURCE, hasCarmillaVampirismReceipt, isCarmillaDeploymentSource, redactCarmillaVampirismReceipts,
} from './ability/carmilla-deployment-choice';
import type { GameState, PhaseName, ScoringReasonBreakdown } from './schema/game';
import { recordFouSkillReturn } from './ability/permanent-skill-tuning-capability';
import { commitFouRescueChoice, fouRescuedPlayerId, fouSharedWinners, isFouRescueDecision,
  settleFouRescue, stageFouRescue } from './ability/fou-elimination-rescue';
import { settleShirouAvalon } from './ability/shirou-elimination-rescue';
import type { CompiledPlaytestContentLibrary } from '@fd/content';
import { deriveBattleParticipantsFromState, resolveBattlefield, projectCurrentPlayerPowerBreakdowns } from './core/combat-resolver';
import {
  MANDRICARDO_DURANDAL_ROUND_FLAG,
  MANDRICARDO_REMOVED_POWER_FLAG,
  MANDRICARDO_SETTLED_LOG_TYPE,
  MANDRICARDO_WOOD_SWORD_CARD,
} from './ability/ivan-mandricardo';
import { applyBattleScoring, settleReconRewardsAtPowerSettlement } from './core/scoring-resolver';
import { commitVictoryPoints, HASSAN_ROUND_VP } from './core/victory-point-transaction';
import { commitObservedAbilityVictoryPoints, settleDefinitionResourceAuditEvents } from './ability/definition-resource-binding-capability';
import { settleKuzukiOutsiderBattleEnd } from './ability/kuzuki-outsider-workshop';
import { cardTextSuppressionSource as kuzukiSourceSuppression } from './ability/interpreter';
import { bindAkihaBattleVpRemainder } from './ability/akiha-red-vermilion';
import { neutralIntimidationEntryFee } from './ability/event-movement-effects';
import {
  ASHWATTHAMA_EXTRA_SITUATION_TARGET,
  buildAshwatthamaExtraSituationDecision,
  hasAshwatthamaBurnAllSituations,
  hasAshwatthamaExtraSituationDue,
  consumeUnavailableAshwatthamaSituations,
} from './ability/ashwatthama-abilities';
import { canOccupyLocationInState, getEnabledLocations } from './core/map-engine';
import { hasActiveEmiyaUbw } from './ability/emiya-ubw';
import { timedResourceSuppressed, canViewFaceDownEvents, canViewOpponentDiscard, debitManaPayment, grantMana, notifyManaAdjusted, notifyManaSpent, quoteOwnManaPayment, rulerSealMovementLocked, spendMana } from './core/rule-overrides';
import { createSeededGameState } from './tools/seeded-state';
import { projectBoardLocations } from './projection/board-locations';

import contentLibrary from '../../../data/generated/fd-playtest-v1.content-library.json';

type RuntimeRawCard = ExecutableCardDefinition;

const interactivePhases: PhaseName[] = ['preparation', 'advance', 'action', 'battle'];
const workshopDeploymentManaSlots = [2, 1, 1, 1] as const;
const workshopReceiptKey = (playerId: string) => 'workshop-deployment-slot:' + playerId;

/** Reward indexes record actual occupancy; a personal skip never consumes the +2 slot. */
function workshopSlotForDeployment(state: GameState, playerId: string): number {
  const occupants = state.players.filter(p => p.id !== playerId && p.status === 'active' && p.locationId === 'magic_workshop');
  if (!state.players.some(p => fujinoPhysicalInjury(state,p.id,'stomach'))) return occupants.length;
  const seen = new Set<number>();
  let unrecorded = 0;
  for (const p of occupants) {
    const saved = state.abilityRuntime?.abilityUsage[workshopReceiptKey(p.id)];
    const slot = typeof saved === 'number' ? saved - state.round.roundNumber * 8 : -1;
    if (Number.isInteger(slot) && slot >= 0 && slot < workshopDeploymentManaSlots.length && !seen.has(slot)) seen.add(slot);
    else unrecorded++;
  }
  // Pre-existing saves use the old contiguous reward order.
  for (let i = 0; i < workshopDeploymentManaSlots.length && unrecorded > 0; i++) {
    if (!seen.has(i)) { seen.add(i); unrecorded--; }
  }
  const injured = fujinoPhysicalInjury(state,playerId,'stomach');
  return workshopDeploymentManaSlots.findIndex((value,index) => !seen.has(index) && (!injured || value !== 2));
}

type LocationId = GameState['players'][number]['locationId'] & string;



interface RuntimeEventCard {
  id: string;
  name: string;
  printedText?: string;
  printedReward?: number;
  effects?: Array<Record<string, unknown>>;
}

export type MatchSessionRestorePackKind = 'production_executable' | 'trusted_authoring_fixture';
/** Server-owned provenance; never take this value from a client field or saved snapshot. */
export type MatchSnapshotInputSource = 'in_process' | 'parsed_http_json';

export interface MatchSessionConfig {
  seed?: number;
  eventPoolId?: string;
  /** Server-selected seven playable masters; omitted uses the release pool. */
  startingMasterIds?: readonly string[];
  /** Server-selected seven playable servants; omitted uses the release pool. */
  startingServantIds?: readonly string[];
  /** When true, bind startingMasterIds[i] and startingServantIds[i] directly to the original participant p(i+1). */
  preserveRosterOrder?: boolean;
  /** Production room genesis only. Assign game seats independently of participant identity, roster and deck RNG. */
  randomizeInitialSeats?: boolean;
  /** Optional starting bonus mana per participant ID (e.g. from 3X Saint Quartz purchases). */
  startingBonusManaByPlayerId?: Record<string, number>;
  /** Optional starting elimination-only pseudo VP per participant ID (from 3X Saint Quartz purchases). */
  startingPseudoVpByPlayerId?: Record<string, number>;
  humanPlayerId?: string;
  humanPlayerIds?: string[];
  maxActionsPerPlayer?: number;
  aiPolicy?: AiPolicy;
  aiSeatConfigs?: Record<string,AiSeatConfig>;
  /** Set by the offline adapter. Never infer from stepping mode or snapshot contents. */
  localHabits?: boolean;
  autoSkipAiHostDirectives?: boolean;
  manualAiSteps?: boolean;
  /** Server/local-host persistence secret; never serialized inside MatchSessionSnapshot. */
  persistenceSecret?: string;
  /** Server-authoritative room/match scope; never serialized inside MatchSessionSnapshot. */
  persistenceScope?: string;
  /** Server-owned restore context. Production defaults to canonical executable-pack validation; tests may bind an authoring fixture explicitly. Never serialized. */
  restorePackKind?: MatchSessionRestorePackKind;
  /** Offline local rooms may keep lightweight replay metadata only; default keeps full replay snapshots. */
  offlineReplaySnapshots?: 'none';
}

/** Server-only DO hot DTO. The rule state stays complete, but archive logs and
 * replay snapshots live exclusively in authenticated append records. */
export interface SafeUndoCheckpointRecord {
  playerId: string;
  round: number;
  phase: PhaseName;
  mode: 'cancel_decision' | 'undo_step';
  labelZh: string;
  decisionId?: string;
  visualEventCount: number;
  actionLogIds: string[];
  state: GameState;
  expectedRevisionAfterAction: number;
}

export interface DoIncrementalHotBoundary {
  format: 'fd-do-native-hot-v2';
  config: Pick<MatchSessionConfig, 'seed' | 'eventPoolId' | 'humanPlayerId' | 'humanPlayerIds'
    | 'maxActionsPerPlayer' | 'aiSeatConfigs' | 'autoSkipAiHostDirectives' | 'manualAiSteps'>;
  state: GameState;
  scope: string;
  checkpointId: string;
  logCount: number;
  replayCount: number;
  battleCount: number;
  runtimeEventCount: number;
  nativeLogCount: number;
  processedEventCount: number;
  consumedDirectiveCount: number;
  visualEvents: ProjectedVisualEvent[];
  visualEventSeq: number;
  cardMovementEventCursor: number;
  seenFingerprints: [string, number][];
  stopReason?: MatchPauseReason;
  rejection?: DispatchResult['rejection'];
  closeFacts?: ReturnType<typeof exportDoCloseToOneFacts>;
  offerFacts?: ReturnType<typeof exportDoBattlefieldAttackOfferFacts>;
  drawFacts?: ReturnType<typeof exportDoBattleCloseDrawPlayFacts>;
  safeUndoCheckpoint?: SafeUndoCheckpointRecord;
  mac: string;
}
export interface DoIncrementalHistory {
  logs: MatchSessionLogEntry[];
  replay: MatchClientState['replay'];
  battles: GameState['battleResults'];
  runtimeEvents: NonNullable<GameState['abilityRuntime']>['events'];
  nativeLogs: GameState['log'];
  processedUpdates: DoProcessedUpdate[];
}
export interface DoIncrementalFrame {
  checkpoint: MatchClientState['replay'][number];
  hot: DoIncrementalHotBoundary;
}
type DoSessionArchiveProof = {
  context: {
    roomId: string; generation: string; packId: string; revision: number;
    parent: { sequence: number; tip: string }; head: { sequence: number; tip: string };
    ledger: Record<keyof DoIncrementalHistory, { count: number; root: string }>;
  };
  mac: string;
};

function verifyDoSessionArchiveProof(hot: DoIncrementalHotBoundary, pack: unknown,
  archive: DoIncrementalHistory, secret: string, proof: DoSessionArchiveProof): boolean {
  const context = proof?.context;
  if (!secret || !context || context.revision !== hot.state?.abilityRuntime?.revision ||
      proof.mac !== hmacSha256Hex(secret, JSON.stringify(['fd-do/native-archive/v1', context, hot.mac])) ||
      context.packId !== sha256Hex(JSON.stringify(pack))) return false;
  // This executes only on cold reconstruction, independently of the store reader.
  for (const stream of ['logs', 'replay', 'battles', 'runtimeEvents', 'nativeLogs', 'processedUpdates'] as const) {
    if (context.ledger[stream]?.count !== archive[stream].length) return false;
    let root = '0'.repeat(64), count = 0;
    for (const record of archive[stream]) root = sha256Hex(JSON.stringify(['fd-do/ordered-stream/v1', stream, ++count, root, record]));
    if (root !== context.ledger[stream].root) return false;
  }
  return true;
}

export type MatchPauseReason =
  | 'human_input'
  | 'host_directive'
  | 'backend_rejection'
  | 'round_end'
  | 'match_complete'
  | 'state_loop'
  | 'no_legal_action';

export interface AiStepResult {
  acted: boolean;
  playerId?: string;
  actionType?: string;
  summary?: string;
  pauseReason?: MatchPauseReason;
  dialogue?: string;
}

function normalizeAiSeatConfigs(value: unknown, localHabits = false): Record<string,AiSeatConfig> {
  const out: Record<string,AiSeatConfig> = {};
  if (value === undefined) return out;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid AI seat settings');
  for (const [id,raw] of Object.entries(value)) {
    if (!/^p[1-7]$/.test(id) || !raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid AI seat setting');
    const {difficulty,archetype}=raw as AiSeatConfig;
    if (!['novice','standard','advanced'].includes(difficulty) ||
        (archetype !== undefined && !['aggressive','builder','control','balanced'].includes(archetype))) throw new Error('Invalid AI seat setting');
    const {habitProfile} = raw as AiSeatConfig;
    if (habitProfile !== undefined) {
      const checked = validatePlayerHabitProfile(habitProfile);
      if (!localHabits || !checked.ok) throw new Error('Invalid inline AI habitProfile');
      out[id]={difficulty,...(archetype ? {archetype} : {}),habitProfile:checked.value};
    } else {
      out[id]={difficulty,...(archetype ? {archetype} : {})};
    }
  }
  return out;
}

export interface MatchSessionLogEntry {
  id: string;
  round: number;
  phase: PhaseName;
  type: string;
  playerId?: string;
  message: string;
  payload?: Record<string, unknown>;
}

export interface MatchDirectiveView {
  id: string;
  controllerId?: string;
  kind: 'display' | 'player_confirmation' | 'host_adjudicated' | 'persistent_rule' | 'resource_deck';
  status: 'pending' | 'consumed';
  label: string;
  payload?: Record<string, unknown>;
}

export interface MatchInteractionWindow {
  id: string;
  kind: 'payment' | 'target' | 'response' | 'mode' | 'variable';
  title: string;
  controllerId: string;
  sourceCardInstanceId?: string;
  abilityId?: string;
  sourceLabel?: string;
  min?: number;
  max?: number;
  currentMana?: number;
  variableCosts?: Array<{ name: string; min: number; max: number }>;
  /** locationId is optional presentation metadata; id remains the exact submission token. */
  candidates?: Array<{ id: string; label: string; kind: 'card' | 'player' | 'location' | 'option'; zone?: string; locationId?: string; groupKey?: string; groupLabel?: string }>;
  legalActions: LegalAction[];
  targetPurpose?: 'card_token_attachment' | 'general_target';
  template?: 'target';
  createdRevision?: number;
  visibility?: 'owner_only';
  cancelPolicy?: 'forbidden';
  chainId?: string;
  nodeId?: string;
  parentNodeId?: string;
}

export interface MatchZoneProjection {
  id: string;
  label: string;
  cardIds: string[];
  count: number;
  status: 'enabled' | 'empty' | 'disabled' | 'host_adjudicated';
  /** Only projected to a player whose current ability can see this deck bottom. */
  bottomCard?: { id: string; name: string; rulesText?: string };
}

export interface RevealedDiscardCardVisualEntry {
  cardInstanceId: string;
  definitionId: string;
  cardName: string;
  basePower?: number;
  matched?: boolean;
}

/** Public route metadata only. Never carries a card ID, deck order, or card face. */
export interface ProjectedAttackCardRoute {
  deckPlayerId: string;
  destinationPlayerId: string;
  destination: 'attack_area' | 'discard';
  count: number;
}

export interface ProjectedVisualEvent {
  eventId: string;
  seq: number;
  kind:
    | 'card_played'
    | 'ability_activated'
    | 'resource_delta'
    | 'true_name_revealed'
    | 'true_name_hidden'
    | 'waver_investigation_topdeck'
    | 'random_hand_discard'
    | 'cards_exchanged'
    | 'ruler_seal_spent'
    | 'reaction_counter_changed'
    | 'command_spell_used'
    | 'events_unsealed'
    | 'moon_cell_changed'
    | 'residue_anchored'
    | 'effect_defeat_timing'
    | 'immunity_shield'
    | 'vp_source_label'
    | 'temporary_remove_started'
    | 'temporary_remove_returned'
    | 'hand_all_dark_fallback'
    | 'skill_effect_feedback'
    | 'master_ascension_used'
    | 'card_zone_transition'
    | 'cards_drawn'
    | 'chain_node_updated';
  fromZone?: 'deck' | 'special_deck' | 'discard' | 'hand' | 'skill' | 'attack_area' | 'field' | 'outside_game' | 'removed_from_game';
  toZone?: 'hand' | 'special_hand' | 'deck' | 'special_deck' | 'discard' | 'skill' | 'attack_area' | 'field' | 'removed_from_game';
  transitionKind?: 'draw' | 'generate' | 'transfer' | 'return_to_deck' | 'remove_from_game' | 'residual_retain';
  count?: number;
  chainId?: string;
  nodeId?: string;
  parentNodeId?: string;
  resolutionStatus?: ResolutionNodeStatus;
  effectOutcome?: ResolutionEffectOutcome;
  abilityCategory?: AbilityCategory;
  /** Positive only for public resolution sources with a known printed ability. */
  publicAbilityNumber?: number;
  targetCardInstanceIds?: string[];
  affectedLocationIds?: LocationId[];
  negatedByNodeId?: string;
  responseCardInstanceId?: string;
  actorPlayerId?: string;
  targetPlayerIds?: string[];
  locationId?: LocationId;
  resource?: 'MANA' | 'VP' | 'POWER';
  delta?: number;
  sealIndex?: 0 | 1 | 2;
  defeatTiming?: 'immediate_in_phase' | 'post_battle_settlement';
  immunityKind?: 'luck_ignore_defeat' | 'immune_to_other_player_abilities';
  vpSourceLabelZh?: string;
  cardInstanceId?: string;
  definitionId?: string;
  cardName?: string;
  abilityId?: string;
  revealedDiscardCards?: RevealedDiscardCardVisualEntry[];
  costDelta?: number;
  newCost?: number;
  powerDelta?: number;
  matched?: boolean;
  summaryZh?: string;
  attackCardRoutes?: ProjectedAttackCardRoute[];
  returnZone?: 'skill' | 'discard';
  visibility?: 'public' | 'owner_only';
}

export interface SituationEffectView {
  id: string;
  sourceId: string;
  label: string;
  detail: string;
  kind: 'power' | 'restriction' | 'resource' | 'event';
  status: 'active' | 'resolved' | 'pending';
}

export interface CurrentSituationView {
  id: string;
  name: string;
  rulesText: string;
  manaRecovery: number;
  effects: SituationEffectView[];
  colorTokenAttribute?: string;
}

export interface IliyaHeavensCupOutcome {
  kind: 'co_winners';
  reason: 'iliya_heavens_cup' | 'fou_shared_victory';
  round: number;
  winnerPlayerIds: string[];
}

export interface PublicRoundRouteFacts {
  activePlayerIds: string[];
  locations: Partial<Record<LocationId, {
    eventVp: number;
    competitionVp?: number;
    reconVp?: number;
    eventVpIncomplete?: true;
    /** Simple per-card modifiers from already-public events, without identifying unrevealed placements. */
    publicCardPower?: Array<{ targetTag: string; value: number; condition: 'has_attribute' | 'lacks_attribute' }>;
  }>>;
}

/** Live physical placements, not effect destinations or the reveal log. */
export type CurrentEventPlacementView =
  | { key: string; locationId: LocationId; visibility: 'hidden' }
  | { key: string; locationId: LocationId; visibility: 'public'; definitionId: string;
      name: string; rulesText?: string; poolVp?: number; colorTokenAttribute?: string };

export interface PeekedHiddenEventView {
  key: string;
  locationId: LocationId;
  definitionId: string;
  name: string;
  rulesText?: string;
  poolVp?: number;
}

export interface MatchClientState {
  ownAscensionPreview?: OwnerAscensionPreview;
  /** Anonymous counts for the viewing player's own deck, never for other seats. */
  ownDeckComposition?: OwnerDeckComposition;
  /** Current servant identity of this authenticated viewer only; never a public true-name reveal. */
  ownServantOverview?: { playerId: string; servantId: string; name: string };
  currentEventPlacements?: CurrentEventPlacementView[];
  /** Face-down event details projected ONLY to viewers with view_face_down_events (e.g. Waver). */
  peekedHiddenEvents?: PeekedHiddenEventView[];
  matchId: string;
  contentPack: { id: string; version: number; definitionHash: string };
  humanPlayerId: string;
  round: number;
  phase: PhaseName;
  priorityPlayerId: string;
  view: AbilityPlayerView;
  interactionWindows: MatchInteractionWindow[];
  directives: MatchDirectiveView[];
  zones: MatchZoneProjection[];
  currentSituation?: CurrentSituationView;
  publicRouteFacts?: PublicRoundRouteFacts;
  pendingReveal?: { kind: 'situation' | 'event'; id: string; name: string; rulesText?: string; locationId?: LocationId };
  logs: MatchSessionLogEntry[];
  latestVisualEventSeq?: number;
  recentVisualEvents?: ProjectedVisualEvent[];
  replay: Array<{ id: string; round: number; phase: PhaseName; revision: number; label: string }>;
  battleBreakdowns: GameState['battleResults'];
  outcome?: StandardMatchOutcome | NonNullable<ReturnType<typeof readMorganIdealOutcome>> | IliyaHeavensCupOutcome | {
    kind: 'winner'; round: number; winnerPlayerId: string; tiedTopPlayerIds: string[]; reason: 'saber_excalibur' | 'alien_fantasy_tree' | 'lionking_rhongomyniad';
  };
  finalRanking: Array<{ playerId: string; seat: number; vp: number; rank: number }>;
  stopReason?: MatchPauseReason;
  rejection?: DispatchResult['rejection'];
}

export interface DeferredRuntimeStateSeal {
  version: 2;
  checkpointId: string | null;
  authorityDigest: string;
  mac: string;
}

export interface MatchReplayStateSnapshot {
  checkpointId: string;
  state: GameState;
  /** Host-authenticated binding for generic continuations / delayed executable authority. */
  deferredRuntimeStateSeal?: DeferredRuntimeStateSeal;
  /** Authenticated FB2-49 frozen continuation; sealing secret is outside this snapshot. */
  opponentCloseToOneServerAuthority?: OpponentCloseToOneServerAuthoritySeal;
  battlefieldAttackOfferServerAuthority?: BattlefieldAttackOfferServerAuthoritySeal;
  battleCloseDrawPlayServerAuthority?: BattleCloseDrawPlayServerAuthoritySeal;
  logs: MatchSessionLogEntry[];
  latestVisualEventSeq?: number;
  recentVisualEvents?: ProjectedVisualEvent[];
  battleHistory: GameState['battleResults'];
  consumedDirectiveCount: number;
  stopReason?: MatchPauseReason;
  rejection?: DispatchResult['rejection'];
}

export interface MatchSessionSnapshot {
  version: 1;
  seed: number;
  humanPlayerId: string;
  humanPlayerIds: string[];
  maxActionsPerPlayer: number;
  state: GameState;
  /** Host-authenticated binding for generic continuations / delayed executable authority. */
  deferredRuntimeStateSeal?: DeferredRuntimeStateSeal;
  /** Authenticated FB2-49 frozen continuation; sealing secret is outside this snapshot. */
  opponentCloseToOneServerAuthority?: OpponentCloseToOneServerAuthoritySeal;
  battlefieldAttackOfferServerAuthority?: BattlefieldAttackOfferServerAuthoritySeal;
  battleCloseDrawPlayServerAuthority?: BattleCloseDrawPlayServerAuthoritySeal;
  /** Authenticated replay membership for durable host/room persistence; host scope and secret remain external. */
  opponentCloseToOneReplayManifest?: OpponentCloseToOneReplayManifestSeal;
  logs: MatchSessionLogEntry[];
  latestVisualEventSeq?: number;
  recentVisualEvents?: ProjectedVisualEvent[];
  replay: MatchClientState['replay'];
  replaySnapshots: MatchReplayStateSnapshot[];
  /** Explicit offline local save mode; bound into the current deferred authority seal. */
  offlineReplaySnapshots?: 'none';
  battleHistory: GameState['battleResults'];
  stopReason?: MatchPauseReason;
  rejection?: DispatchResult['rejection'];
  safeUndoCheckpoint?: SafeUndoCheckpointRecord;
}

type RuntimeContentLibrary = {
  pack: { id: string; name: string; version: number };
  rules: ExecutableCardPack;
};

const uncheckedContent = contentLibrary as unknown as CompiledPlaytestContentLibrary & { rules: unknown };
assertExecutableCardPack(uncheckedContent.rules, uncheckedContent);
const ascensionPrintedText = new Map(uncheckedContent.cards.filter(c => c.id.endsWith('.skill.ascension')).map(c => [c.id, c.printedText]));
const runtimeContent: RuntimeContentLibrary = { pack: uncheckedContent.pack, rules: uncheckedContent.rules };
const trustedDeferredRestoreContextByMac = new Map<string, { persistenceSecret: string; persistenceScope: string }>();

function persistedBattleCloseDrawPlayField(state: GameState, secret: string, scope: string, checkpointId?: string) {
  const seal = persistBattleCloseDrawPlayServerAuthority(state, secret, scope, checkpointId);
  return seal ? { battleCloseDrawPlayServerAuthority: seal } : {};
}

function restoreBattleCloseDrawPlayField(state: GameState, seal: BattleCloseDrawPlayServerAuthoritySeal | undefined,
  secret: string, scope: string, checkpointId?: string): boolean {
  return restoreBattleCloseDrawPlayServerAuthority(state, seal, secret, scope, checkpointId) &&
    isBattleCloseDrawPlayServerAuthorityConsistent(state);
}

function persistedBattlefieldAttackOfferField(state: GameState, secret: string, scope: string, checkpointId?: string) {
  const seal = persistBattlefieldAttackOfferServerAuthority(state, secret, scope, checkpointId);
  return seal ? { battlefieldAttackOfferServerAuthority: seal } : {};
}

function restoreBattlefieldAttackOfferField(state: GameState, seal: BattlefieldAttackOfferServerAuthoritySeal | undefined,
  secret: string, scope: string, checkpointId?: string): boolean {
  return restoreBattlefieldAttackOfferServerAuthority(state, seal, secret, scope, checkpointId) &&
    isBattlefieldAttackOfferServerAuthorityConsistent(state);
}

function persistedOpponentCloseToOneAuthorityField(
  state: GameState,
  persistenceSecret: string,
  persistenceScope: string,
  replayCheckpointId?: string,
): { opponentCloseToOneServerAuthority?: OpponentCloseToOneServerAuthoritySeal } {
  const seal = persistOpponentCloseToOneServerAuthority(state, persistenceSecret, persistenceScope, replayCheckpointId);
  return seal ? { opponentCloseToOneServerAuthority: seal } : {};
}

function deferredRuntimeStateSealPayload(
  persistenceScope: string,
  checkpointId: string | null,
  authorityDigest: string,
): string {
  return `fd-deferred-runtime-state-v2\n${persistenceScope}\n${checkpointId ?? ''}\n${authorityDigest}`;
}

function persistDeferredRuntimeStateSeal(
  authorityPayload: unknown,
  persistenceSecret: string,
  persistenceScope: string,
  checkpointId?: string,
  serializedPayload?: string,
): { deferredRuntimeStateSeal: DeferredRuntimeStateSeal } {
  const normalizedCheckpointId = checkpointId ?? null;
  const authorityDigest = sha256Hex(serializedPayload ?? JSON.stringify(authorityPayload));
  const mac = hmacSha256Hex(
    persistenceSecret,
    deferredRuntimeStateSealPayload(persistenceScope, normalizedCheckpointId, authorityDigest),
  );
  trustedDeferredRestoreContextByMac.set(mac, { persistenceSecret, persistenceScope });
  return {
    deferredRuntimeStateSeal: {
      version: 2,
      checkpointId: normalizedCheckpointId,
      authorityDigest,
      mac,
    },
  };
}

function verifyDeferredRuntimeStateSeal(
  authorityPayload: unknown,
  seal: DeferredRuntimeStateSeal | undefined,
  persistenceSecret: string,
  persistenceScope: string,
  checkpointId?: string,
  precomputedAuthorityDigest?: string,
): boolean {
  const expectedCheckpointId = checkpointId ?? null;
  if (!seal || seal.version !== 2 || seal.checkpointId !== expectedCheckpointId ||
      typeof seal.authorityDigest !== 'string' || typeof seal.mac !== 'string') return false;
  const authorityDigest = precomputedAuthorityDigest ?? sha256Hex(JSON.stringify(authorityPayload));
  return seal.authorityDigest === authorityDigest &&
    seal.mac === hmacSha256Hex(
      persistenceSecret,
      deferredRuntimeStateSealPayload(persistenceScope, expectedCheckpointId, authorityDigest),
    );
}

function isRestoreSafeUndoCheckpointMeta(value: unknown): value is SafeUndoCheckpointRecord {
  if (!isRestoreRecord(value)) return false;
  return (
    typeof value.playerId === 'string' &&
    isRestoreSafeInteger(value.round, 1) &&
    typeof value.phase === 'string' &&
    ['preparation', 'advance', 'action', 'battle'].includes(value.phase) &&
    (value.mode === 'cancel_decision' || value.mode === 'undo_step') &&
    typeof value.labelZh === 'string' &&
    (value.decisionId === undefined || typeof value.decisionId === 'string') &&
    isRestoreSafeInteger(value.visualEventCount, 0) &&
    isRestoreStringArray(value.actionLogIds) &&
    isRestoreSafeInteger(value.expectedRevisionAfterAction, 0) &&
    isRestoreRecord(value.state)
  );
}

function collectCancelledLogIds(logs: readonly MatchSessionLogEntry[]): Set<string> {
  const ids = new Set<string>();
  for (const entry of logs) {
    if (entry.type === 'decision_cancelled' || entry.type === 'action_undone') {
      const list = entry.payload?.cancelledLogIds;
      if (Array.isArray(list)) {
        for (const id of list) {
          if (typeof id === 'string') ids.add(id);
        }
      }
    }
  }
  return ids;
}

function currentDeferredAuthorityPayload(input: Pick<MatchSessionSnapshot,
  'version' | 'seed' | 'humanPlayerId' | 'humanPlayerIds' | 'maxActionsPerPlayer' |
  'state' | 'logs' | 'battleHistory' | 'stopReason' | 'rejection' | 'offlineReplaySnapshots' | 'safeUndoCheckpoint'>): unknown {
  return {
    version: input.version,
    seed: input.seed,
    humanPlayerId: input.humanPlayerId,
    humanPlayerIds: input.humanPlayerIds,
    maxActionsPerPlayer: input.maxActionsPerPlayer,
    state: input.state,
    logs: input.logs,
    battleHistory: input.battleHistory,
    stopReason: input.stopReason ?? null,
    rejection: input.rejection ?? null,
    ...(input.offlineReplaySnapshots === 'none' ? { offlineReplaySnapshots: 'none' as const } : {}),
    ...(input.safeUndoCheckpoint ? { safeUndoCheckpoint: input.safeUndoCheckpoint } : {}),
  };
}

function replayDeferredAuthorityPayload(input: Pick<MatchReplayStateSnapshot,
  'checkpointId' | 'state' | 'logs' | 'battleHistory' | 'consumedDirectiveCount' | 'stopReason' | 'rejection'>): unknown {
  return {
    checkpointId: input.checkpointId,
    state: input.state,
    logs: input.logs,
    battleHistory: input.battleHistory,
    consumedDirectiveCount: input.consumedDirectiveCount,
    stopReason: input.stopReason ?? null,
    rejection: input.rejection ?? null,
  };
}

function replayCheckpointDigest(snapshot: MatchReplayStateSnapshot, serializedSnapshot?: string): string {
  return sha256Hex(serializedSnapshot ?? JSON.stringify(snapshot));
}

function replayManifestEntries(snapshots: readonly MatchReplayStateSnapshot[]): OpponentCloseToOneReplayManifestEntry[] {
  return snapshots.map((snapshot) => ({
    checkpointId: snapshot.checkpointId,
    checkpointDigest: replayCheckpointDigest(snapshot),
  }));
}

function hasOpponentCloseToOneReplayAuthority(
  currentSeal: OpponentCloseToOneServerAuthoritySeal | undefined,
  snapshots: readonly MatchReplayStateSnapshot[],
): boolean {
  return currentSeal !== undefined || snapshots.some((snapshot) => snapshot.opponentCloseToOneServerAuthority !== undefined);
}

const validReplayPhases = new Set<string>([
  'round_start', 'preparation', 'advance', 'action', 'battle', 'cleanup', 'round_end',
]);
const validVisibilityScopes = new Set<string>([
  'public', 'owner_only', 'battlefield_only', 'hidden_until_trigger', 'revealed_after_declaration',
]);
const validPauseReasons = new Set<string>([
  'human_input', 'host_directive', 'backend_rejection', 'round_end', 'match_complete', 'state_loop', 'no_legal_action',
]);

function isRestoreRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isRestoreStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function isRestoreVisibilityState(value: unknown): boolean {
  if (!isRestoreRecord(value) || typeof value.scope !== 'string' || !validVisibilityScopes.has(value.scope)) return false;
  if (value.ownerPlayerId !== undefined && typeof value.ownerPlayerId !== 'string') return false;
  if (value.revealedToPlayerIds !== undefined && !isRestoreStringArray(value.revealedToPlayerIds)) return false;
  return value.revealReason === undefined || typeof value.revealReason === 'string';
}

function isRestorePlayerState(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.id === 'string' && value.id.length > 0 &&
    Number.isSafeInteger(value.seat) && (value.seat as number) > 0 &&
    (value.status === 'active' || value.status === 'eliminated') &&
    typeof value.masterCardId === 'string' && typeof value.servantCardId === 'string' &&
    (value.locationId === undefined || typeof value.locationId === 'string') &&
    typeof value.vp === 'number' && Number.isFinite(value.vp) &&
    (value.pseudoVp === undefined || (Number.isSafeInteger(value.pseudoVp) && (value.pseudoVp as number) >= 0)) &&
    typeof value.mana === 'number' && Number.isFinite(value.mana) &&
    (value.eliminationOrder === undefined || Number.isSafeInteger(value.eliminationOrder));
}

function isRestoreCardInstance(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.instanceId === 'string' && value.instanceId.length > 0 &&
    typeof value.definitionId === 'string' && typeof value.ownerPlayerId === 'string' &&
    typeof value.controllerPlayerId === 'string' && typeof value.zone === 'string' &&
    isRestoreVisibilityState(value.visibility) &&
    (value.generatedBy === undefined || typeof value.generatedBy === 'string');
}

function isRestoreMapDefinition(value: unknown): boolean {
  if (!isRestoreRecord(value) || typeof value.id !== 'string' || !Number.isSafeInteger(value.playerCount) ||
      (value.playerCount as number) < 1 || !Array.isArray(value.locations)) return false;
  return value.locations.every((location) => isRestoreRecord(location) && typeof location.id === 'string' &&
    typeof location.displayName === 'string' && typeof location.enabledByDefault === 'boolean' &&
    typeof location.optional === 'boolean' && typeof location.occupancyMode === 'string' &&
    typeof location.eventPolicy === 'string' && isRestoreStringArray(location.movementLinks) &&
    isRestoreStringArray(location.rewardHooks) && isRestoreStringArray(location.visibilityHooks) &&
    isRestoreStringArray(location.tags));
}

function isRestoreLocationConfig(value: unknown): boolean {
  return isRestoreRecord(value) && isRestoreStringArray(value.enabledLocationIds);
}

function isRestoreFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRestoreSafeInteger(value: unknown, minimum = 0): value is number {
  return Number.isSafeInteger(value) && (value as number) >= minimum;
}

function isRestoreFiniteNumberMap(value: unknown): value is Record<string, number> {
  return isRestoreRecord(value) && Object.values(value).every(isRestoreFiniteNumber);
}

function isRestoreNonNegativeIntegerMap(value: unknown): value is Record<string, number> {
  return isRestoreRecord(value) && Object.values(value).every((entry) => isRestoreSafeInteger(entry));
}

function isRestoreStringArrayMap(value: unknown): value is Record<string, string[]> {
  return isRestoreRecord(value) && Object.values(value).every(isRestoreStringArray);
}

function isRestoreNestedNonNegativeIntegerMap(value: unknown): boolean {
  return isRestoreRecord(value) && Object.values(value).every(isRestoreNonNegativeIntegerMap);
}

function isRestoreRoundByPlayerNumberState(value: unknown): boolean {
  return isRestoreRecord(value) && isRestoreSafeInteger(value.round, 1) && isRestoreFiniteNumberMap(value.byPlayer);
}

function isRestoreAbilityEvent(value: unknown): boolean {
  if (!isRestoreRecord(value) || typeof value.id !== 'string' || typeof value.type !== 'string') return false;
  const optionalStrings = ['playerId', 'sourceCardId', 'battlePhaseResolutionId', 'battleId', 'resultId', 'battlefieldId', 'revealedId', 'locationId'];
  if (optionalStrings.some((key) => value[key] !== undefined && typeof value[key] !== 'string')) return false;
  if (value.revealedKind !== undefined && value.revealedKind !== 'situation' && value.revealedKind !== 'event') return false;
  if (value.lossOrdinal !== undefined && !isRestoreSafeInteger(value.lossOrdinal)) return false;
  for (const key of ['battleIds', 'resultIds', 'scoringReceiptIds', 'battleParticipantIds'] as const) {
    if (value[key] !== undefined && !isRestoreStringArray(value[key])) return false;
  }
  if (value.locationChanged !== undefined &&
      (!['after_controller_enters_location','after_player_deployed_to_location'].includes(value.type) ||
       typeof value.locationChanged !== 'boolean')) return false;
  if (value.preEntryEngagedPlayerIds !== undefined && (value.type !== 'after_controller_enters_location' ||
      !isRestoreStringArray(value.preEntryEngagedPlayerIds) || new Set(value.preEntryEngagedPlayerIds).size !== value.preEntryEngagedPlayerIds.length)) return false;
  if (value.battleParticipantPowers !== undefined && !isRestoreFiniteNumberMap(value.battleParticipantPowers)) return false;
  if (value.battleResult !== undefined) {
    if (!isRestoreRecord(value.battleResult) || !isRestoreStringArray(value.battleResult.winners) || !isRestoreStringArray(value.battleResult.loserIds)) return false;
  }
  if (value.battleOutcomes !== undefined && (!Array.isArray(value.battleOutcomes) || !value.battleOutcomes.every((entry) =>
      isRestoreRecord(entry) && typeof entry.battlefieldId === 'string' && isRestoreStringArray(entry.winnerPlayerIds) &&
      (entry.participantPlayerIds === undefined || isRestoreStringArray(entry.participantPlayerIds)) &&
      (entry.strongerMatchingAttackWinnerIds === undefined || (isRestoreStringArray(entry.strongerMatchingAttackWinnerIds) &&
        entry.strongerMatchingAttackWinnerIds.every(id => (entry.winnerPlayerIds as string[]).includes(id))))))) return false;
  const guard=value.curseGuardPlayProtection;
  if (guard!==undefined && (!isRestoreRecord(guard) || typeof guard.useId!=='string' || !/^skill-use-\d+$/.test(guard.useId) ||
      !isRestoreSafeInteger(guard.round,1) || !isRestoreStringArray(guard.abilityIds) || !isRestoreStringArray(guard.recipientIds) ||
      (value.type!=='on_use_declared' && value.type!=='on_card_played') || typeof value.sourceCardId!=='string' ||
      typeof value.playerId!=='string')) return false;
  if (value.playedCards !== undefined && (!Array.isArray(value.playedCards) || !value.playedCards.every((entry) =>
      isRestoreRecord(entry) && typeof entry.instanceId === 'string' && typeof entry.controllerId === 'string' &&
      typeof entry.cardType === 'string' && typeof entry.faceDown === 'boolean'))) return false;
  return true;
}

function isRestoreOngoingEffect(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.id === 'string' && typeof value.sourceCardId === 'string' &&
    typeof value.abilityId === 'string' && typeof value.controllerId === 'string' && (value.starts === 'immediate' || value.starts === 'next_round') &&
    typeof value.duration === 'string' && isRestoreSafeInteger(value.startRound, 1) &&
    (value.expiresAtRound === undefined || isRestoreSafeInteger(value.expiresAtRound, 1)) &&
    typeof value.cleanup === 'string' && Array.isArray(value.ruleModifiers) && value.ruleModifiers.every((entry) =>
      isRestoreRecord(entry) && typeof entry.sourceCardId === 'string' && typeof entry.controllerId === 'string' && isRestoreRecord(entry.definition)) &&
    isRestoreStringArray(value.publicZones) &&
    (value.sourceMustRemainActive === undefined || typeof value.sourceMustRemainActive === 'boolean') &&
    (value.policyKey === undefined || typeof value.policyKey === 'string') &&
    (value.sourceDefinitionIdAtInstall === undefined || typeof value.sourceDefinitionIdAtInstall === 'string') &&
    (value.sourceValidityPolicyId === undefined || typeof value.sourceValidityPolicyId === 'string') &&
    (value.installedRevision === undefined || isRestoreSafeInteger(value.installedRevision)) &&
    (value.skillUseProtection === undefined || isRestorableOngoingSkillUseProtection(value));
}

function isRestorableOngoingSkillUseProtection(effect:Record<string,unknown>):boolean {
  const p=effect.skillUseProtection;
  if (!isRestoreRecord(p) || !isRestoreRecord(p.use) || !isRestoreStringArray(p.recipientIds) ||
      p.recipientIds.length<1 || new Set(p.recipientIds).size!==p.recipientIds.length || p.recipientIds.includes(String(effect.controllerId))) return false;
  const use=p.use;
  return typeof use.id==='string' && /^skill-use-\d+$/.test(use.id) && use.round===effect.startRound &&
    use.sourceCardId===effect.sourceCardId && use.abilityId===effect.abilityId && use.controllerId===effect.controllerId &&
    Array.isArray(effect.ruleModifiers) && effect.ruleModifiers.length===1 &&
    isRestoreRecord(effect.ruleModifiers[0]) && isRestoreRecord(effect.ruleModifiers[0].definition) &&
    effect.ruleModifiers[0].definition.rule==='battle.totalPower';
}

function isRestoreLifecycleTransition(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.transitionId === 'string' && typeof value.lifecycleId === 'string' &&
    (value.kind === 'install' || value.kind === 'source_invalidated') && typeof value.causationId === 'string' &&
    isRestoreSafeInteger(value.createdRevision) && isRestoreSafeInteger(value.roundId, 1);
}

function isRestoreResponseWindow(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.id === 'string' && (value.kind === 'choose_unique_trigger' || value.kind === 'response') &&
    typeof value.opens === 'string' && typeof value.controllerId === 'string' && Array.isArray(value.choices) && value.choices.every((choice) =>
      isRestoreRecord(choice) && typeof choice.cardInstanceId === 'string' && typeof choice.abilityId === 'string' && typeof choice.controllerId === 'string') &&
    (value.group === undefined || (isRestoreRecord(value.group) && typeof value.group.groupId === 'string' &&
      value.group.policy === 'only_one_effect_may_activate_per_window')) && isRestoreAbilityEvent(value.event) &&
    value.passBehavior === 'decline_this_window' && value.order === 'turn_order';
}

function isRestoreSafeEvent(value: unknown): boolean {
  if (!isRestoreRecord(value) || typeof value.type !== 'string') return false;
  for (const key of ['playerId','sourceCardId','abilityId','visibility','sourceAbilityId','controllerId','battlePhaseResolutionId','battleId','battlefieldId','resultId','triggerEventId','fromState','toState','cardInstanceId','fromZone','toZone'] as const) {
    if (value[key] !== undefined && typeof value[key] !== 'string') return false;
  }
  if (value.unpreventable !== undefined && typeof value.unpreventable !== 'boolean') return false;
  if (value.resource !== undefined && !['mana','command_seals','victory_points'].includes(String(value.resource))) return false;
  if (value.rewardBranch !== undefined && value.rewardBranch !== 'mana' && value.rewardBranch !== 'victory_points') return false;
  for (const key of ['delta','before','after','requestedDelta'] as const) if (value[key] !== undefined && !isRestoreFiniteNumber(value[key])) return false;
  if (value.roundPower!==undefined &&
      (!isRestoreRecord(value.roundPower) || !isRestoreSafeInteger(value.roundPower.before) || !isRestoreSafeInteger(value.roundPower.after))) return false;
  for (const key of ['revision','movedCount'] as const) if (value[key] !== undefined && !isRestoreSafeInteger(value[key])) return false;
  if (value.qualifyingPlayerIds !== undefined && !isRestoreStringArray(value.qualifyingPlayerIds)) return false;
  if (value.revealedCards !== undefined && (!Array.isArray(value.revealedCards) || !value.revealedCards.every(entry =>
    isRestoreRecord(entry) && typeof entry.instanceId === 'string' && typeof entry.definitionId === 'string'))) return false;
  return true;
}

function isRestoreCalculation(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.controllerId === 'string' && Array.isArray(value.lines) &&
    value.lines.every((line) => isRestoreRecord(line) && typeof line.label === 'string' && isRestoreFiniteNumber(line.value));
}

function isRestoreRulerSealBinding(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.id === 'string' && typeof value.issuerPlayerId === 'string' &&
    typeof value.boundPlayerId === 'string' && typeof value.sourceCardId === 'string' && typeof value.abilityId === 'string' &&
    isRestoreSafeInteger(value.grantedRound, 1) && typeof value.spent === 'boolean' &&
    (value.spentRound === undefined || isRestoreSafeInteger(value.spentRound, 1));
}

function isRestoreRulerSealReward(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.sealId === 'string' && typeof value.issuerPlayerId === 'string' &&
    typeof value.boundPlayerId === 'string' && typeof value.sourceCardId === 'string' && typeof value.abilityId === 'string' &&
    isRestoreSafeInteger(value.round, 1) && isRestoreFiniteNumber(value.rewardVp);
}

function isRestoreSourceCardReturn(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.sourceCardId === 'string' && typeof value.abilityId === 'string' &&
    typeof value.recipientPlayerId === 'string' && isRestoreSafeInteger(value.round, 1);
}

function isRestorePendingDelayedActivation(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.controllerId === 'string' && typeof value.sourceCardId === 'string' &&
    typeof value.abilityId === 'string' && typeof value.definitionId === 'string' && typeof value.triggerEventId === 'string' &&
    isRestoreSafeInteger(value.round, 1);
}

function isRestorePendingPresenceConcealmentDefeat(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.controllerId === 'string' && typeof value.sourceCardId === 'string' &&
    typeof value.abilityId === 'string' && typeof value.triggerEventId === 'string' && typeof value.resultId === 'string' &&
    typeof value.battlefieldId === 'string' && isRestoreStringArray(value.participantIds) &&
    isRestoreFiniteNumberMap(value.participantPowers) && isRestoreStringArray(value.targetPlayerIds);
}

function isRestorePendingPreBattleDefeat(value: unknown): boolean {
  return isRestoreRecord(value) && isRestoreSafeInteger(value.round, 1) && typeof value.battlefieldId === 'string' &&
    typeof value.controllerId === 'string' && typeof value.sourceCardId === 'string' && typeof value.abilityId === 'string' &&
    isRestoreStringArray(value.targetPlayerIds);
}

function isRestorePendingCombatOpponentPowerVpReward(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.controllerId === 'string' && typeof value.sourceCardId === 'string' &&
    typeof value.abilityId === 'string' && typeof value.triggerEventId === 'string' && typeof value.battlePhaseResolutionId === 'string' &&
    typeof value.battleId === 'string' && typeof value.resultId === 'string' && typeof value.battlefieldId === 'string' &&
    isRestoreStringArray(value.participantIds) && isRestoreFiniteNumberMap(value.participantPowers) && isRestoreStringArray(value.opponentIds);
}

function isRestorePendingOpponentCloseToOne(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.initiatingControllerId === 'string' && typeof value.decisionPlayerId === 'string' &&
    typeof value.sourceCardId === 'string' && typeof value.abilityId === 'string' && typeof value.battlefieldId === 'string' &&
    isRestoreStringArray(value.qualifyingCardIds) && new Set(value.qualifyingCardIds).size === value.qualifyingCardIds.length &&
    isRestoreRecord(value.qualifyingCardOwners) && Object.values(value.qualifyingCardOwners).every((owner) => typeof owner === 'string') &&
    Object.keys(value.qualifyingCardOwners).length === value.qualifyingCardIds.length &&
    value.qualifyingCardIds.every((id) => Object.prototype.hasOwnProperty.call(value.qualifyingCardOwners, id)) &&
    isRestoreStringArray(value.remainingDecisionPlayerIds);
}

function isRestoreInteractionConstraints(value: unknown, targetKinds: readonly string[]): boolean {
  return isRestoreRecord(value) && value.kind === 'target' && typeof value.targetKind === 'string' && targetKinds.includes(value.targetKind) &&
    isRestoreFiniteNumber(value.min) && isRestoreFiniteNumber(value.max) && value.distinct === true;
}

function hasExactRestoreKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return isRestoreRecord(value) && Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}

function isRestorePendingInteraction(value: unknown): boolean {
  if (!isRestoreRecord(value) || value.template !== 'target' || value.visibility !== 'owner_only' || value.cancelPolicy !== 'forbidden' ||
      typeof value.kind !== 'string' || typeof value.sourceCardInstanceId !== 'string' || typeof value.abilityId !== 'string' ||
      !isRestoreSafeInteger(value.createdRevision) || typeof value.continuationRef !== 'string') return false;
  switch (value.kind) {
    case 'participant_dispute_v1':
      return hasExactRestoreKeys(value,['kind','template','visibility','cancelPolicy','sourceCardInstanceId','abilityId','createdRevision','continuationRef','controllerId','episodeId','cohort','constraints',...(value.drawChain===undefined?[]:['drawChain'])])&&(value.drawChain===undefined||isRestoreRecord(value.drawChain)&&hasExactRestoreKeys(value.drawChain,['chain','baseRequested',...(value.drawChain.drawingPlayerId===undefined?[]:['drawingPlayerId']),...(value.drawChain.operation===undefined?[]:['operation']),...(value.drawChain.parentTransactionId===undefined?[]:['parentTransactionId'])])&&(value.drawChain.parentTransactionId===undefined||typeof value.drawChain.parentTransactionId==='string'&&(value.drawChain.operation==='battle_close_draw'||value.drawChain.operation==='arcueid_fantasy_draw'))&&(value.drawChain.operation===undefined||value.drawChain.operation==='hidden_attack_join'||value.drawChain.operation==='repeat_matching_basic'||value.drawChain.operation==='restricted_pool'||value.drawChain.operation==='battle_close_draw'||value.drawChain.operation==='arcueid_fantasy_draw')&&(value.drawChain.drawingPlayerId===undefined||typeof value.drawChain.drawingPlayerId==='string'&&value.drawChain.drawingPlayerId===value.controllerId)&&typeof value.drawChain.chain==='string'&&isRestoreSafeInteger(value.drawChain.baseRequested,1))&&typeof value.controllerId==='string'&&typeof value.episodeId==='string'&&isRestoreStringArray(value.cohort)&&value.cohort.length===3&&new Set(value.cohort).size===3&&isRestoreInteractionConstraints(value.constraints,['choice']);
    case 'bound_opponent_round_rule_v1':
      return hasExactRestoreKeys(value, [
        'kind','template','visibility','cancelPolicy','sourceCardInstanceId','abilityId','createdRevision','continuationRef',
        'controllerId','round','opponentIds','options','constraints',
      ]) && typeof value.controllerId === 'string' && isRestoreSafeInteger(value.round, 1) &&
        isRestoreStringArray(value.opponentIds) && value.opponentIds.length >= 1 && new Set(value.opponentIds).size === value.opponentIds.length &&
        isRestoreStringArray(value.options) && value.options.length === value.opponentIds.length * 5 && new Set(value.options).size === value.options.length &&
        value.opponentIds.every((playerId) => [1,2,3,4,5].every((penalty) => (value.options as string[]).includes(`${playerId}::penalty:${penalty}`))) &&
        isRestoreInteractionConstraints(value.constraints, ['choice']) && (value.constraints as Record<string, unknown>).min === 1 &&
        (value.constraints as Record<string, unknown>).max === 1;
    case 'battle_luck_discard_choice_v1':
      return hasExactRestoreKeys(value, [
        'kind','template','visibility','cancelPolicy','sourceCardInstanceId','abilityId','createdRevision','continuationRef',
        'controllerId','luckCardIds','constraints',
      ]) && typeof value.controllerId === 'string' && isRestoreStringArray(value.luckCardIds) && value.luckCardIds.length >= 2 &&
        new Set(value.luckCardIds).size === value.luckCardIds.length && isRestoreInteractionConstraints(value.constraints, ['card']) &&
        (value.constraints as Record<string, unknown>).min === 1 && (value.constraints as Record<string, unknown>).max === 1;
    case 'battle_opponent_close_reward_choice_v1':
      return hasExactRestoreKeys(value, [
        'kind','template','visibility','cancelPolicy','sourceCardInstanceId','abilityId','createdRevision','continuationRef',
        'controllerId','opponentId','candidateIds','constraints',
      ]) && typeof value.controllerId === 'string' && typeof value.opponentId === 'string' && value.opponentId !== value.controllerId &&
        isRestoreStringArray(value.candidateIds) && value.candidateIds.length >= 1 && new Set(value.candidateIds).size === value.candidateIds.length &&
        isRestoreInteractionConstraints(value.constraints, ['card']) && (value.constraints as Record<string, unknown>).min === 0 &&
        (value.constraints as Record<string, unknown>).max === 1;
    case 'battle_drawn_card_optional_play_v1':
      return hasExactRestoreKeys(value, [
        'kind','template','visibility','cancelPolicy','sourceCardInstanceId','abilityId','createdRevision','continuationRef',
        'playerId','drawnCardId','constraints',
      ]) && typeof value.playerId === 'string' && typeof value.drawnCardId === 'string' &&
        isRestoreInteractionConstraints(value.constraints, ['card']) && (value.constraints as Record<string, unknown>).min === 0 &&
        (value.constraints as Record<string, unknown>).max === 1;
    case 'battlefield_attack_offer_choice_v1':
      return typeof value.initiatingControllerId === 'string' && typeof value.decisionPlayerId === 'string' &&
        typeof value.battlefieldId === 'string' && isRestoreSafeInteger(value.round, 1) &&
        isRestoreStringArray(value.candidateIds) && isRestoreInteractionConstraints(value.constraints, ['card']);
    case 'wither_pain_stake_v1':
      return typeof value.initiatingControllerId === 'string' && typeof value.targetPlayerId === 'string' &&
        isRestoreStringArray(value.remainingTargetPlayerIds) && typeof value.statusKey === 'string' && value.manaCost === 2 &&
        value.discardPolicy === 'all_hand' && isRestoreInteractionConstraints(value.constraints, ['choice']);
    case 'automatic_recycle_keep_v1':
      return typeof value.controllerId === 'string' && typeof value.counterKey === 'string' &&
        isRestoreStringArray(value.candidateIds) && value.keepMax === 3 && value.gain === 1 &&
        isRestoreSafeInteger(value.remainingDraws, 1) && (value.drawChain===undefined||isRestoreRecord(value.drawChain)&&hasExactRestoreKeys(value.drawChain,['chain','baseRequested',...(value.drawChain.drawingPlayerId===undefined?[]:['drawingPlayerId']),...(value.drawChain.operation===undefined?[]:['operation']),...(value.drawChain.parentTransactionId===undefined?[]:['parentTransactionId'])])&&(value.drawChain.parentTransactionId===undefined||typeof value.drawChain.parentTransactionId==='string'&&(value.drawChain.operation==='battle_close_draw'||value.drawChain.operation==='arcueid_fantasy_draw'))&&(value.drawChain.operation===undefined||value.drawChain.operation==='hidden_attack_join'||value.drawChain.operation==='repeat_matching_basic'||value.drawChain.operation==='restricted_pool'||value.drawChain.operation==='battle_close_draw'||value.drawChain.operation==='arcueid_fantasy_draw')&&(value.drawChain.drawingPlayerId===undefined||typeof value.drawChain.drawingPlayerId==='string'&&value.drawChain.drawingPlayerId===value.controllerId)&&typeof value.drawChain.chain==='string'&&isRestoreSafeInteger(value.drawChain.baseRequested,1)) && isRestoreInteractionConstraints(value.constraints, ['card']);
    case 'counter_spend_choice_v1':
      return typeof value.controllerId === 'string' && typeof value.counterKey === 'string' &&
        value.maxSpend === 2 && value.baseCount === 3 && isRestoreStringArray(value.options) &&
        isRestoreInteractionConstraints(value.constraints, ['choice']);
    case 'discard_basic_replay_choice_v1':
      return typeof value.controllerId === 'string' && typeof value.counterKey === 'string' &&
        isRestoreSafeInteger(value.counterSpent) && Number(value.counterSpent) <= 2 &&
        value.baseCount === 3 && isRestoreStringArray(value.candidateIds) && isRestoreInteractionConstraints(value.constraints, ['card']);
    case 'private_optional_hand_play_v1':
      return isRestoreInteractionConstraints(value.constraints, ['card']);
    case 'alter_ego_attribute_choice_v1':
      return typeof value.triggerEventId === 'string' && typeof value.targetCardInstanceId === 'string' &&
        (value.variant === 'regular' || value.variant === 'ex') && isRestoreInteractionConstraints(value.constraints, ['attribute']);
    case 'same_battlefield_private_hand_return_v1':
      return typeof value.playerTargetId === 'string' && typeof value.selectedPlayerId === 'string' &&
        isRestoreInteractionConstraints(value.constraints, ['card']);
    case 'ruler_seal_move_v1':
      return typeof value.sealId === 'string' && typeof value.issuerPlayerId === 'string' && typeof value.boundPlayerId === 'string' &&
        isRestoreStringArray(value.destinations) && isRestoreInteractionConstraints(value.constraints, ['location']);
    case 'ruler_seal_free_play_v1':
      return typeof value.sealId === 'string' && typeof value.issuerPlayerId === 'string' && typeof value.boundPlayerId === 'string' &&
        isRestoreFiniteNumber(value.rewardVp) && isRestoreInteractionConstraints(value.constraints, ['card']);
    case 'close_or_pay_choice_v1':
      return typeof value.controllerId === 'string' && typeof value.ownerPlayerId === 'string' && typeof value.cardInstanceId === 'string' &&
        isRestoreSafeInteger(value.preventManaCost) && value.preventManaCost >= 1 &&
        isRestoreSafeInteger(value.refundManaBonus) && value.refundManaBonus >= 0 &&
        isRestoreInteractionConstraints(value.constraints, ['choice']);
    case 'color_token_choice_v1':
      return typeof value.controllerId === 'string' &&
        (value.step === 'choose_card' || value.step === 'choose_attribute') &&
        (value.pendingCardId === undefined || typeof value.pendingCardId === 'string') &&
        isRestoreInteractionConstraints(value.constraints, ['choice']);
    case 'volunteer_mana_choice_v1':
      return typeof value.controllerId === 'string' && typeof value.helperPlayerId === 'string' &&
        typeof value.targetCardId === 'string' &&
        value.maxHelperManaPerPlayer === 1 &&
        isRestoreSafeInteger(value.helperRewardVp, 0) &&
        isRestoreInteractionConstraints(value.constraints, ['choice']);
    case 'shop_auction_pick_v1':
    case 'shop_auction_instant_win_v1':
    case 'shop_auction_bid_v1':
      return typeof value.controllerId === 'string' && typeof value.decisionPlayerId === 'string' &&
        isRestoreInteractionConstraints(value.constraints, ['choice']);
    case 'upkeep_pay_or_close_v1':
      return typeof value.controllerId === 'string' && isRestoreSafeInteger(value.manaCost, 1) &&
        isRestoreInteractionConstraints(value.constraints, ['choice']);
    case 'combat_opponent_power_vp_reward_v1':
      return typeof value.triggerEventId === 'string' && typeof value.battlePhaseResolutionId === 'string' && typeof value.battleId === 'string' &&
        typeof value.resultId === 'string' && typeof value.battlefieldId === 'string' && isRestoreStringArray(value.participantIds) &&
        isRestoreFiniteNumberMap(value.participantPowers) && isRestoreStringArray(value.opponentIds) && value.divisor === 5 &&
        isRestoreInteractionConstraints(value.constraints, ['player']);
    case 'opponent_close_non_residual_to_one_v1':
      return typeof value.initiatingControllerId === 'string' && typeof value.decisionPlayerId === 'string' &&
        typeof value.battlefieldId === 'string' && isRestoreStringArray(value.qualifyingCardIds) &&
        isRestoreRecord(value.qualifyingCardOwners) && Object.values(value.qualifyingCardOwners).every((owner) => typeof owner === 'string') &&
        isRestoreStringArray(value.remainingDecisionPlayerIds) && isRestoreInteractionConstraints(value.constraints, ['card']);
    default:
      return false;
  }
}

function isRestoreEffectContext(value: unknown): boolean {
  if (!isRestoreRecord(value) || typeof value.controllerId !== 'string' || typeof value.sourceCardId !== 'string' ||
      typeof value.abilityId !== 'string' || !isRestoreFiniteNumberMap(value.variables) || !isRestoreStringArrayMap(value.selections)) return false;
  if (value.sourceCloseApplied !== undefined && value.sourceCloseApplied !== true) return false;
  if (value.branchTrace !== undefined && (!Array.isArray(value.branchTrace) || value.branchTrace.length > 128 ||
      !value.branchTrace.every(entry => isRestoreRecord(entry) && Object.keys(entry).length === 2 &&
        typeof entry.branchSignature === 'string' && entry.branchSignature.length <= 1000000 &&
        Number.isSafeInteger(entry.selectedIndex) && Number(entry.selectedIndex) >= -1))) return false;
  if (value.bindings !== undefined && (!isRestoreRecord(value.bindings) || !Object.values(value.bindings).every(binding =>
    isRestoreRecord(binding) && (binding.revealedCards === undefined || binding.effectType === 'reveal_hands' &&
      Array.isArray(binding.revealedCards) && binding.revealedCards.every(entry => isRestoreRecord(entry) &&
        ['cardId', 'definitionId', 'ownerPlayerId', 'controllerPlayerId', 'name'].every(key => typeof entry[key] === 'string')))))) return false;
  if (value.event !== undefined && !isRestoreAbilityEvent(value.event)) return false;
  return value.eventSource === undefined || (isRestoreRecord(value.eventSource) && typeof value.eventSource.ruleInstanceId === 'string' &&
    typeof value.eventSource.definitionId === 'string' && typeof value.eventSource.locationId === 'string');
}

function isRestoreSourceLocationPower(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.controllerId === 'string' &&
    SOURCE_LOCATION_BASE_POWER_ATTRIBUTES.includes(value.attribute as SourceLocationBasePowerAttribute) &&
    value.multiplier === 2 && isRestoreSafeInteger(value.round, 1);
}

function isRestoreCardRuntimeState(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.active === 'boolean' && typeof value.faceDown === 'boolean' &&
    Number.isSafeInteger(value.playedRound) && (value.shishigouColdStorage===undefined||isColdStorageLifecycle(value.shishigouColdStorage)) && (value.paidManaOnPlay === undefined ||
      (typeof value.paidManaOnPlay === 'number' && Number.isFinite(value.paidManaOnPlay))) &&
    (value.values === undefined || isRestoreFiniteNumberMap(value.values) && Object.keys(value.values).every(isStoredCardValueId)) &&
    (value.actionAbilityAllowedInCombatRound === undefined || isRestoreSafeInteger(value.actionAbilityAllowedInCombatRound, 1)) &&
    (value.facedownActivatedInCombatRound === undefined || isRestoreSafeInteger(value.facedownActivatedInCombatRound, 1)) &&
    (value.facedownActionUsesInCombat === undefined || isRestoreSafeInteger(value.facedownActionUsesInCombat, 1)) &&
    (value.returnToDeckAfterBattle === undefined || isRestoreRecord(value.returnToDeckAfterBattle) &&
      isRestoreSafeInteger(value.returnToDeckAfterBattle.round, 1) && typeof value.returnToDeckAfterBattle.controllerId === 'string' &&
      typeof value.returnToDeckAfterBattle.sourceCardId === 'string' && typeof value.returnToDeckAfterBattle.abilityId === 'string') &&
    (value.manaOverflowCloseAfterBattle === undefined || isRestoreRecord(value.manaOverflowCloseAfterBattle) &&
      isRestoreSafeInteger(value.manaOverflowCloseAfterBattle.round,1) &&
      typeof value.manaOverflowCloseAfterBattle.sourceAbilityId === 'string') &&
    (value.roundPowerBonus === undefined || isRestoreRecord(value.roundPowerBonus) &&
      isRestoreSafeInteger(value.roundPowerBonus.round, 1) && isRestoreSafeInteger(value.roundPowerBonus.amount) &&
      typeof value.roundPowerBonus.sourceAbilityId === 'string') &&
    (value.permanentPowerBonus === undefined || isRestoreSafeInteger(value.permanentPowerBonus, 0)) &&
    (value.playedAtSequence === undefined || isRestoreSafeInteger(value.playedAtSequence, 0)) &&
    (value.residualUntilBattleLoss === undefined || value.residualUntilBattleLoss === true) &&
    (value.jointPlayPower === undefined || isRestoreRecord(value.jointPlayPower) &&
      isRestoreSafeInteger(value.jointPlayPower.round, 1) && typeof value.jointPlayPower.controllerId === 'string' &&
      isRestoreStringArray(value.jointPlayPower.sources) && value.jointPlayPower.sources.length > 0 &&
      new Set(value.jointPlayPower.sources).size === value.jointPlayPower.sources.length) &&
    (value.reversed === undefined || typeof value.reversed === 'boolean') &&
    (value.attributeOverrides === undefined || isRestoreStringArray(value.attributeOverrides)) &&
    (value.attributeOverrideExpiresAtRound === undefined || isRestoreSafeInteger(value.attributeOverrideExpiresAtRound, 1)) &&
    (value.avalonGrantedAttribute === undefined || (typeof value.avalonGrantedAttribute === 'string' && isColorTokenReplaceableAttribute(value.avalonGrantedAttribute))) &&
    (value.colorTokenAttribute === undefined || (typeof value.colorTokenAttribute === 'string' && isColorTokenReplaceableAttribute(value.colorTokenAttribute))) &&
    (value.colorTokenExpiresAtRound === undefined || isRestoreSafeInteger(value.colorTokenExpiresAtRound, 1)) &&
    (value.garethOverloadStrengthRound === undefined || isRestoreSafeInteger(value.garethOverloadStrengthRound, 1)) &&
    (value.sourceLocationBasicBasePowerMultiplier === undefined || isRestoreSourceLocationPower(value.sourceLocationBasicBasePowerMultiplier)) &&
    (value.reactionMovementBasePowerDoubled === undefined || value.reactionMovementBasePowerDoubled === true) &&
    (value.revealedByFaceUpPlay === undefined || value.revealedByFaceUpPlay === true) &&
    (value.removeAfterBattleRound === undefined || isRestoreSafeInteger(value.removeAfterBattleRound, 1)) &&
    (value.removeAtRoundEnd === undefined || value.removeAtRoundEnd === true) &&
    (value.temporaryRemovedUntilRoundEnd === undefined || (
      isRestoreRecord(value.temporaryRemovedUntilRoundEnd) &&
      isRestoreSafeInteger(value.temporaryRemovedUntilRoundEnd.round, 1) &&
      (value.temporaryRemovedUntilRoundEnd.returnZone === 'skill' || value.temporaryRemovedUntilRoundEnd.returnZone === 'discard')
    ));
}

function isRestoreAbilityDefinition(value: unknown): boolean {
  if (!isRestoreRecord(value) || typeof value.id !== 'string' || typeof value.kind !== 'string' ||
      typeof value.printedClause !== 'string' || !isRestoreRecord(value.activation) ||
      !Array.isArray(value.conditions) || !value.conditions.every(isRestoreRecord) ||
      !Array.isArray(value.targets) || !value.targets.every(isRestoreRecord) ||
      !Array.isArray(value.effects) || !value.effects.every(isRestoreRecord) ||
      !Array.isArray(value.cost) || !value.cost.every(isRestoreRecord) ||
      !Array.isArray(value.ruleModifiers) || !value.ruleModifiers.every(isRestoreRecord) ||
      !Array.isArray(value.creates) || !value.creates.every(isRestoreRecord) ||
      !isRestoreRecord(value.lifecycle) || !isRestoreRecord(value.responseWindow) ||
      !isRestoreRecord(value.limit) || !isRestoreRecord(value.visibility) || !isRestoreRecord(value.execution)) return false;
  return typeof value.execution.mode === 'string' && isRestoreStringArray(value.execution.allowedOperations);
}

function isRestoreAbilityCardDefinition(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' &&
    typeof value.cardType === 'string' && isRestoreRecord(value.cardFace) && isRestoreRecord(value.playTiming) &&
    Array.isArray(value.playRequirements) && value.playRequirements.every(isRestoreRecord) &&
    Array.isArray(value.abilities) && value.abilities.every(isRestoreAbilityDefinition);
}

function isRestoreCharacterDefinition(value: unknown, cards: Record<string, unknown>): boolean {
  if (!isRestoreRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' ||
      (value.kind !== 'master' && value.kind !== 'servant') || !isRestoreStringArray(value.cardIds) ||
      !isRestoreRecord(value.publicInformation) || (value.class !== undefined && typeof value.class !== 'string')) return false;
  return value.cardIds.every((cardId) => isRestoreAbilityCardDefinition(cards[cardId]));
}

function isRestoreServantPackage(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRestoreRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' ||
      typeof value.class !== 'string' || !isRestoreRecord(value.publicInformation) ||
      !Array.isArray(value.skillCards) || !Array.isArray(value.knownCardDefinitions)) return false;
  const validCard = (entry: unknown) => isRestoreRecord(entry) && typeof entry.id === 'string' &&
    typeof entry.name === 'string' && typeof entry.printedText === 'string' && isRestoreRecord(entry.cardFace);
  return value.skillCards.every(validCard) && value.knownCardDefinitions.every(validCard);
}

function deepEqualJsonValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    if (typeof (a as { toJSON?: unknown }).toJSON === 'function' || typeof (b as { toJSON?: unknown }).toJSON === 'function') return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqualJsonValue(a[i], b[i])) return false;
    }
    return true;
  }
  if (Array.isArray(b)) return false;
  const protoA = Object.getPrototypeOf(a);
  const protoB = Object.getPrototypeOf(b);
  if ((protoA !== Object.prototype && protoA !== null) || protoA !== protoB) return false;
  const recA = a as Record<string, unknown>;
  const recB = b as Record<string, unknown>;
  if (typeof recA.toJSON === 'function' || typeof recB.toJSON === 'function') return false;
  const keysA = Object.keys(recA);
  const keysB = Object.keys(recB);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const key = keysA[i]!;
    if (key !== keysB[i] || !deepEqualJsonValue(recA[key], recB[key])) return false;
  }
  return true;
}

function serializeStateWithPackJson(state: GameState, pack: unknown, packJson: string): string {
  const runtime = state.abilityRuntime!;
  const runtimeJson = '{' + Object.entries(runtime).flatMap(([key, child]) => {
    const encoded = child === pack ? packJson : JSON.stringify(child);
    return encoded === undefined ? [] : [JSON.stringify(key) + ':' + encoded];
  }).join(',') + '}';
  return '{' + Object.entries(state).flatMap(([key, child]) => {
    const encoded = child === runtime ? runtimeJson : JSON.stringify(child);
    return encoded === undefined ? [] : [JSON.stringify(key) + ':' + encoded];
  }).join(',') + '}';
}

function serializeObjectWithFragments(value: object, fragments: ReadonlyMap<unknown, string>): string {
  return '{' + Object.entries(value).flatMap(([key, child]) => {
    const encoded = fragments.get(child) ?? JSON.stringify(child);
    return encoded === undefined ? [] : [JSON.stringify(key) + ':' + encoded];
  }).join(',') + '}';
}

interface RestorePackMemo { verifiedPack?: unknown }

// Pair the authored identity with the exact serialized rules from each published pack.
// This admits the pack shape only; current state, replay, and room checks still authenticate the snapshot.
const historicalProductionRulesJsonHashes: ReadonlyMap<string, string> = new Map([
  // dd8db6a6: before selectable event pools.
  ['b5bc7f600b2903060ab037f9e9fb551c74a8b356b7e5884823b7f7889cf81478',
    '579e4cb6b0a2958282e85dbd9c7943bf2585e29ea15957cb07fa3e381141d770'],
  // a50c6d43 through cf5bfac3: identical 30-master production executable pack.
  ['0a9ba8c8d5a4eca8cf8456c4fcbe01016110bf9aa2e4c5690f82cfe935990d5c',
    '0f3599e0399390ec7b0bb1c4fc7fbbdf516b10a4e046d7c7672b6426c5da768a'],
]);

/** Only called for exact historical production pack verification. */
function exactParsedPackJson(value: unknown): string | undefined {
  if (!isRestoreRecord(value)) return undefined;
  let exact = true;
  try {
    const json = JSON.stringify(value, (_key, child: unknown) => {
      // JSON.stringify merges -0 with 0 and non-finite values with null; do not reuse those cases.
      if (typeof child === 'number' && (!Number.isFinite(child) || Object.is(child, -0))) exact = false;
      return child;
    });
    return exact ? json : undefined;
  } catch {
    return undefined;
  }
}

function isRestoreAbilityPack(value: unknown, packKind: MatchSessionRestorePackKind, packMemo?: RestorePackMemo): boolean {
  if (packKind === 'production_executable') {
    // Production MatchSession snapshots always carry the canonical executable pack.
    // Restore input cannot downgrade this boundary by deleting discriminator or integrity fields.
    try {
      if (packMemo?.verifiedPack !== undefined && deepEqualJsonValue(value, packMemo.verifiedPack)) return true;
      const historicalJsonHash = isRestoreRecord(value) && typeof value.definitionHash === 'string'
        ? historicalProductionRulesJsonHashes.get(value.definitionHash) : undefined;
      if (historicalJsonHash === undefined) {
        assertExecutableCardPack(value, uncheckedContent);
      } else {
        const historicalJson = exactParsedPackJson(value);
        if (historicalJson === undefined || sha256Hex(historicalJson) !== historicalJsonHash) return false;
      }
      // Cache only the last fully verified pack, never a claimed identity or a failed verification.
      if (packMemo) packMemo.verifiedPack = value;
      return true;
    } catch {
      return false;
    }
  }
  // The only non-production route is an explicit server-owned test context. It is
  // intentionally not inferred from snapshot bytes and is never serialized.
  if (!isRestoreRecord(value) || !isRestoreRecord(value.cards)) return false;
  const cards = value.cards;
  if (!Object.values(cards).every(isRestoreAbilityCardDefinition)) return false;
  if (value.characters !== undefined && (!isRestoreRecord(value.characters) ||
      !Object.values(value.characters).every((entry) => isRestoreCharacterDefinition(entry, cards)))) return false;
  return isRestoreServantPackage(value.servantPackage);
}

function isRestoreRoundPlayCounters(value: unknown): boolean {
  if (!isRestoreRecord(value) || !Number.isSafeInteger(value.round) || !isRestoreRecord(value.cardsPlayedByPlayer) ||
      !isRestoreRecord(value.attacksDeclaredByPlayer) ||
      (value.faceUpCardsPlayedByPlayer !== undefined && !isRestoreRecord(value.faceUpCardsPlayedByPlayer))) return false;
  const isCountMap = (candidate: Record<string, unknown>) => Object.values(candidate)
    .every((count) => Number.isSafeInteger(count) && (count as number) >= 0);
  return isCountMap(value.cardsPlayedByPlayer) && isCountMap(value.attacksDeclaredByPlayer) &&
    (value.faceUpCardsPlayedByPlayer === undefined || isCountMap(value.faceUpCardsPlayedByPlayer));
}

function isRestoreBattlefieldAttackOfferSettlement(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.transactionId === 'string' && typeof value.controllerId === 'string' &&
    typeof value.sourceCardId === 'string' && typeof value.abilityId === 'string' && typeof value.battlefieldId === 'string' &&
    isRestoreSafeInteger(value.round, 1) && isRestoreStringArray(value.playedPlayerIds);
}

function isRestoreBattleCloseDrawPlayReward(value: unknown): boolean {
  if (!isRestoreRecord(value)) return false;
  const required = ['playerId','closedCardId','refundMana'];
  if (!(hasExactRestoreKeys(value, required) || hasExactRestoreKeys(value, [...required,'drawnCardId']))) return false;
  return typeof value.playerId === 'string' && typeof value.closedCardId === 'string' && isRestoreSafeInteger(value.refundMana, 0) &&
    (value.drawnCardId === undefined || typeof value.drawnCardId === 'string');
}
function isRestoreBattleCloseDrawPlayTransaction(value: unknown): boolean {
  if (!isRestoreRecord(value)) return false;
  const required = ['transactionId','controllerId','sourceCardId','abilityId','round','battlefieldId','opponentIds','closeIndex','playIndex','rewards'];
  if (!hasExactRestoreKeys(value, [
    ...required,
    ...(Object.prototype.hasOwnProperty.call(value, 'discardedLuckCardId') ? ['discardedLuckCardId'] : []),
    ...(Object.prototype.hasOwnProperty.call(value, 'pendingDrawDecisionId') ? ['pendingDrawDecisionId'] : []),
    ...(Object.prototype.hasOwnProperty.call(value, 'phaseWindowId') ? ['phaseWindowId'] : []),
  ])) return false;
  return typeof value.transactionId === 'string' && /^battle-close-draw-play-\d+$/.test(value.transactionId) &&
    typeof value.controllerId === 'string' && typeof value.sourceCardId === 'string' && typeof value.abilityId === 'string' &&
    typeof value.battlefieldId === 'string' && isRestoreSafeInteger(value.round, 1) && isRestoreStringArray(value.opponentIds) &&
    value.opponentIds.length >= 1 && new Set(value.opponentIds).size === value.opponentIds.length &&
    isRestoreSafeInteger(value.closeIndex, 0) && (value.closeIndex as number) <= value.opponentIds.length &&
    isRestoreSafeInteger(value.playIndex, 0) && (value.playIndex as number) <= value.opponentIds.length &&
    Array.isArray(value.rewards) && value.rewards.every(isRestoreBattleCloseDrawPlayReward) &&
    (value.discardedLuckCardId === undefined || typeof value.discardedLuckCardId === 'string') &&
    (value.pendingDrawDecisionId === undefined || typeof value.pendingDrawDecisionId === 'string') &&
    (value.phaseWindowId === undefined || typeof value.phaseWindowId === 'string' && /^battle-drawn-phase-\d+$/.test(value.phaseWindowId));
}
function isRestoreBattleCloseDrawImmediatePlayRecord(value: unknown): boolean {
  return hasExactRestoreKeys(value, ['transactionId','controllerId','playerId','cardInstanceId','sourceCardId','abilityId','round']) &&
    typeof value.transactionId === 'string' && /^battle-close-draw-play-\d+$/.test(value.transactionId) &&
    typeof value.controllerId === 'string' && typeof value.playerId === 'string' && typeof value.cardInstanceId === 'string' && typeof value.sourceCardId === 'string' &&
    typeof value.abilityId === 'string' && isRestoreSafeInteger(value.round, 1);
}
function isRestoreRoundSkillProfileRuntimeState(value: unknown): boolean {
  if (!isRestoreRecord(value)) return false;
  const required = ['controllerId','stateKey','profileKey','mode','suppression','enhancedCardInstanceId','providerSourceCardId','providerAbilityId','round','createdRevision'];
  const optional = ['targetPlayerId','controllerVpAtSelection','targetVpAtSelection','actionPenaltyPending','ascensionLossPending','determinationRewarded'];
  const keys = Object.keys(value);
  if (required.some((key) => !keys.includes(key)) || keys.some((key) => !required.includes(key) && !optional.includes(key))) return false;
  if (typeof value.controllerId !== 'string' || typeof value.stateKey !== 'string' || typeof value.profileKey !== 'string' ||
      !['advance','action','ascension'].includes(String(value.mode)) ||
      !['movement_lock','gentle_penalties','round_mana_cap'].includes(String(value.suppression)) ||
      typeof value.enhancedCardInstanceId !== 'string' || typeof value.providerSourceCardId !== 'string' ||
      typeof value.providerAbilityId !== 'string' || !isRestoreSafeInteger(value.round, 1) || !isRestoreSafeInteger(value.createdRevision)) return false;
  const targetFields = [value.targetPlayerId, value.controllerVpAtSelection, value.targetVpAtSelection];
  if (targetFields.some((entry) => entry !== undefined) &&
      (typeof value.targetPlayerId !== 'string' || !isRestoreSafeInteger(value.controllerVpAtSelection, 0) || !isRestoreSafeInteger(value.targetVpAtSelection, 0))) return false;
  for (const key of ['actionPenaltyPending','ascensionLossPending','determinationRewarded'] as const) {
    if (value[key] !== undefined && typeof value[key] !== 'boolean') return false;
  }
  return true;
}
function isRestoreRoundSkillProfileSkillPowerActivationState(value: unknown): boolean {
  return hasExactRestoreKeys(value, ['controllerId','stateKey','sourceCardId','abilityId','round','createdRevision','ordinal']) &&
    typeof value.controllerId === 'string' && typeof value.stateKey === 'string' && typeof value.sourceCardId === 'string' &&
    typeof value.abilityId === 'string' && isRestoreSafeInteger(value.round, 1) && isRestoreSafeInteger(value.createdRevision) &&
    isRestoreSafeInteger(value.ordinal, 1);
}
function isRestoreRoundSkillProfileTerrainActivationState(value: unknown): boolean {
  return hasExactRestoreKeys(value, ['controllerId','stateKey','sourceCardId','abilityId','round','createdRevision','ordinal','locationId']) &&
    typeof value.controllerId === 'string' && typeof value.stateKey === 'string' && typeof value.sourceCardId === 'string' &&
    typeof value.abilityId === 'string' && isRestoreSafeInteger(value.round, 1) && isRestoreSafeInteger(value.createdRevision) &&
    isRestoreSafeInteger(value.ordinal, 1) && typeof value.locationId === 'string';
}
function isRestoreAbilityRuntimeBoundary(value: unknown, packKind: MatchSessionRestorePackKind, packMemo?: RestorePackMemo): boolean {
  if (isRestoreRecord(value) && !isOpeningDeckMembershipShape(value.openingDeckMembership)) return false;
  if (!isRestoreRecord(value)) return false;
  if (value.pendingBattleCloseDrawPlayTransaction !== undefined && !isRestoreBattleCloseDrawPlayTransaction(value.pendingBattleCloseDrawPlayTransaction)) return false;
  if (value.battleCloseDrawImmediatePlayHistory !== undefined && (!Array.isArray(value.battleCloseDrawImmediatePlayHistory) ||
      !value.battleCloseDrawImmediatePlayHistory.every(isRestoreBattleCloseDrawImmediatePlayRecord))) return false;
  const offer = value.pendingBattlefieldAttackOfferTransaction;
  if (offer !== undefined && (!isRestoreRecord(offer) || !isRestoreBattlefieldAttackOfferSettlement(offer) ||
      !isRestoreStringArray(offer.orderPlayerIds) || !isRestoreSafeInteger(offer.nextIndex))) return false;
  if (value.battlefieldAttackOfferSettlements !== undefined && (!Array.isArray(value.battlefieldAttackOfferSettlements) ||
      !value.battlefieldAttackOfferSettlements.every(isRestoreBattlefieldAttackOfferSettlement))) return false;
  if (value.reactionArms !== undefined && (!Array.isArray(value.reactionArms) ||
      !value.reactionArms.every(arm => isRestoreRecord(arm) && typeof arm.controllerId === 'string' &&
        typeof arm.counterKey === 'string' && typeof arm.sourceCardId === 'string' && typeof arm.abilityId === 'string' &&
        isRestoreSafeInteger(arm.round, 1) && isRestoreNonNegativeIntegerMap(arm.pending) && isRestoreStringArray(arm.moved)))) return false;
  if (value.structuredPlayerFlagsByPlayer !== undefined &&
      (!isRestoreRecord(value.structuredPlayerFlagsByPlayer) || !Object.values(value.structuredPlayerFlagsByPlayer).every(isRestoreNonNegativeIntegerMap))) return false;
  if (value.effectDefeatImmunityRoundByPlayer !== undefined && !isRestoreNonNegativeIntegerMap(value.effectDefeatImmunityRoundByPlayer)) return false;
  if (value.pendingSkillInfections !== undefined && (!Array.isArray(value.pendingSkillInfections) ||
      !value.pendingSkillInfections.every(entry => isRestoreRecord(entry) &&
        typeof entry.sourceCardId === 'string' && typeof entry.controllerId === 'string' &&
        typeof entry.targetPlayerId === 'string' && entry.controllerId !== entry.targetPlayerId &&
        isRestoreSafeInteger(entry.dueRound, 2) && typeof entry.reversedAtDeclaration === 'boolean' &&
        typeof entry.processed === 'boolean' && (entry.affectedCardId === undefined ||
          (entry.processed && typeof entry.affectedCardId === 'string'))))) return false;
  if (value.cardPlayCountByInstance !== undefined && !isRestoreNonNegativeIntegerMap(value.cardPlayCountByInstance)) return false;

  if (value === undefined) return true;
  if (!isRestoreRecord(value) || !isRestoreAbilityPack(value.pack, packKind, packMemo) || !isRestoreRecord(value.cardState) ||
      !Object.values(value.cardState).every(isRestoreCardRuntimeState) ||
      !isRestoreSafeInteger(value.revision) || !isRestoreSafeInteger(value.sequence) ||
      typeof value.randomState !== 'number' || !Number.isFinite(value.randomState) ||
      !Array.isArray(value.ongoingEffects) || !value.ongoingEffects.every(isRestoreOngoingEffect) ||
      !Array.isArray(value.responseWindows) || !value.responseWindows.every(isRestoreResponseWindow) ||
      !isRestoreSafeInteger(value.eventRuleZoneRevision) ||
      !Array.isArray(value.rulerSealBindings) || !value.rulerSealBindings.every(isRestoreRulerSealBinding) ||
      !isRestoreNestedNonNegativeIntegerMap(value.rulerSealBindingHistory) ||
      !Array.isArray(value.pendingRulerSealRewards) || !value.pendingRulerSealRewards.every(isRestoreRulerSealReward) ||
      !isRestoreRoundByPlayerNumberState(value.roundTotalPowerAdjustments) ||
      (value.outerGodLifeTrackingStartRound !== undefined && !isRestoreSafeInteger(value.outerGodLifeTrackingStartRound, 1)) ||
      !Array.isArray(value.pendingSourceCardReturns) || !value.pendingSourceCardReturns.every(isRestoreSourceCardReturn) ||
      !isRestoreNonNegativeIntegerMap(value.usedAbilities) || !isRestoreStringArray(value.processedEvents) ||
      !isRestoreStringArray(value.revealedServants) || !Array.isArray(value.events) || !value.events.every(isRestoreSafeEvent) ||
      !Array.isArray(value.calculations) || !value.calculations.every(isRestoreCalculation) ||
      typeof value.preventEffects !== 'boolean' || !isRestoreNonNegativeIntegerMap(value.manaCaps) ||
      !Object.values(value.manaCaps as Record<string,number>).every(cap=>cap>0) ||
      !isRestoreStringArray(value.manaGainBlocked) || !Array.isArray(value.hostRequests) || !value.hostRequests.every((entry) =>
        isRestoreRecord(entry) && typeof entry.controllerId === 'string' && typeof entry.sourceCardId === 'string' &&
        typeof entry.abilityId === 'string' && isRestoreStringArray(entry.allowedOperations) && entry.allowedOperations.every((op) =>
          ['adjust-mana','adjust-victory-points','move-card','create-status','skip-ability'].includes(op))) ||
      (value.roomMode !== 'standard' && value.roomMode !== 'development') ||
      !isRestoreNonNegativeIntegerMap(value.abilityUsage) || !isRestoreRecord(value.noblePhantasmCostsThisRound) ||
      !Object.values(value.noblePhantasmCostsThisRound).every((entries) => Array.isArray(entries) && entries.every((entry) =>
        isRestoreRecord(entry) && typeof entry.cardId === 'string' && isRestoreFiniteNumber(entry.cost))) ||
      !isRestoreNonNegativeIntegerMap(value.consecutivePlayRounds) || !isRestoreNonNegativeIntegerMap(value.movementDistanceThisRound) ||
      !isRestoreNonNegativeIntegerMap(value.battlefieldsPassedOrStayedThisRound) || !isRestoreRoundByPlayerNumberState(value.manaGainedThisRound) ||
      (value.playRulesVersion !== 'legacy-v0' && value.playRulesVersion !== 'explicit-v1') ||
      !isRestoreRoundPlayCounters(value.playCounters)) return false;

  if (value.persistentLocationTerrainByPlayer !== undefined && (!isRestoreRecord(value.persistentLocationTerrainByPlayer) ||
      !Object.values(value.persistentLocationTerrainByPlayer).every(locationMap=>isRestoreRecord(locationMap)&&Object.values(locationMap).every(entry=>
        hasExactRestoreKeys(entry,['playerId','locationId','sourceCardId','abilityId','value','triggerEventIds'])&&
        typeof entry.playerId==='string'&&typeof entry.locationId==='string'&&typeof entry.sourceCardId==='string'&&typeof entry.abilityId==='string'&&
        isRestoreSafeInteger(entry.value,1)&&Number(entry.value)<=5&&isRestoreStringArray(entry.triggerEventIds)&&
        entry.triggerEventIds.length===entry.value&&new Set(entry.triggerEventIds).size===entry.triggerEventIds.length))))return false;
  if (value.playerStatusKeysByPlayer !== undefined && !isRestoreStringArrayMap(value.playerStatusKeysByPlayer)) return false;
  if (value.phaseAbilityReplacements !== undefined && (!Array.isArray(value.phaseAbilityReplacements) || !value.phaseAbilityReplacements.every(entry =>
    isRestoreRecord(entry) && typeof entry.id === 'string' && typeof entry.sourceCardId === 'string' && typeof entry.sourceAbilityId === 'string' &&
    typeof entry.templateId === 'string' && typeof entry.targetCardId === 'string' && typeof entry.controllerId === 'string' && isRestoreSafeInteger(entry.round)))) return false;
  if (value.pendingPlayerActionEnds !== undefined && (!Array.isArray(value.pendingPlayerActionEnds) || !value.pendingPlayerActionEnds.every(entry =>
    isRestoreRecord(entry) && typeof entry.id === 'string' && typeof entry.controllerId === 'string' && isRestoreSafeInteger(entry.round) &&
    isRestoreEffectContext(entry.context)))) return false;
  if (value.roundPlayBonuses !== undefined && (!Array.isArray(value.roundPlayBonuses) ||
      !value.roundPlayBonuses.every(entry => isRestoreRecord(entry) &&
        Object.keys(entry).length === 4 && typeof entry.beneficiaryId === 'string' &&
        isRestoreSafeInteger(entry.dueRound) && Number(entry.dueRound) > 1 &&
        typeof entry.playEventId === 'string' && entry.playEventId.length > 0 && typeof entry.drawn === 'boolean') ||
      new Set(value.roundPlayBonuses.map(entry => entry.playEventId)).size !== value.roundPlayBonuses.length)) return false;
  if (value.playerActionEnds !== undefined && !isRestoreNonNegativeIntegerMap(value.playerActionEnds)) return false;
  if (value.combatWinRoundByPlayer !== undefined && !isRestoreNonNegativeIntegerMap(value.combatWinRoundByPlayer)) return false;
  if (value.lifecycleTransitions !== undefined && (!Array.isArray(value.lifecycleTransitions) || !value.lifecycleTransitions.every(isRestoreLifecycleTransition))) return false;
  if (value.pendingDelayedActivations !== undefined && (!Array.isArray(value.pendingDelayedActivations) || !value.pendingDelayedActivations.every(isRestorePendingDelayedActivation))) return false;
  if (value.pendingPresenceConcealmentDefeats !== undefined && (!Array.isArray(value.pendingPresenceConcealmentDefeats) || !value.pendingPresenceConcealmentDefeats.every(isRestorePendingPresenceConcealmentDefeat))) return false;
  if (value.pendingPreBattleDefeats !== undefined && (!Array.isArray(value.pendingPreBattleDefeats) || !value.pendingPreBattleDefeats.every(isRestorePendingPreBattleDefeat))) return false;
  if (value.battleBasicCardFacts !== undefined && (!isRestoreRecord(value.battleBasicCardFacts) ||
      !Object.entries(value.battleBasicCardFacts).every(([key,fact]) => isRestoreRecord(fact) &&
        fact.battlefieldId === key && isRestoreSafeInteger(fact.round,1) && isRestoreRecord(fact.byPlayer) &&
        Object.values(fact.byPlayer).every(ids => Array.isArray(ids) && ids.every(id => typeof id === 'string' && id.length > 0))))) return false;
  if (value.pendingPostBattleEvents !== undefined && (!Array.isArray(value.pendingPostBattleEvents) || !value.pendingPostBattleEvents.every(isRestoreAbilityEvent))) return false;
  if (value.pendingCombatOpponentPowerVpRewards !== undefined && (!Array.isArray(value.pendingCombatOpponentPowerVpRewards) || !value.pendingCombatOpponentPowerVpRewards.every(isRestorePendingCombatOpponentPowerVpReward))) return false;
  if (value.pendingOpponentCloseToOne !== undefined && (!Array.isArray(value.pendingOpponentCloseToOne) || !value.pendingOpponentCloseToOne.every(isRestorePendingOpponentCloseToOne))) return false;
  if (value.pendingAngraVergSettlements !== undefined && (!Array.isArray(value.pendingAngraVergSettlements) ||
      !value.pendingAngraVergSettlements.every(isRestoreEffectContext))) return false;
  if (value.pendingBattlePaidCostRefunds !== undefined && (!Array.isArray(value.pendingBattlePaidCostRefunds) ||
      !value.pendingBattlePaidCostRefunds.every(isRestoreEffectContext))) return false;
  if (value.pendingBattleTerminalEvent !== undefined && !isRestoreAbilityEvent(value.pendingBattleTerminalEvent)) return false;
  if (value.transformedReturnSilenceSourceCardIds !== undefined && !isRestoreStringArray(value.transformedReturnSilenceSourceCardIds)) return false;
  if (value.trustedBattleResultSnapshots !== undefined && (!isRestoreRecord(value.trustedBattleResultSnapshots) ||
      !Object.values(value.trustedBattleResultSnapshots).every((entry) => isRestoreRecord(entry) &&
        typeof entry.battlePhaseResolutionId === 'string' && typeof entry.battleId === 'string' && typeof entry.resultId === 'string' &&
        typeof entry.battlefieldId === 'string' && isRestoreStringArray(entry.battleParticipantIds) &&
        (entry.battleParticipantPowers === undefined || isRestoreFiniteNumberMap(entry.battleParticipantPowers)) &&
        isRestoreStringArray(entry.winners) && isRestoreStringArray(entry.loserIds)))) return false;

  if (value.roundSkillProfiles !== undefined && (!Array.isArray(value.roundSkillProfiles) ||
      !value.roundSkillProfiles.every(isRestoreRoundSkillProfileRuntimeState))) return false;
  if (value.roundSkillProfileSkillPowerActivations !== undefined && (!Array.isArray(value.roundSkillProfileSkillPowerActivations) ||
      !value.roundSkillProfileSkillPowerActivations.every(isRestoreRoundSkillProfileSkillPowerActivationState))) return false;
  if (value.roundSkillProfileTerrainActivations !== undefined && (!Array.isArray(value.roundSkillProfileTerrainActivations) ||
      !value.roundSkillProfileTerrainActivations.every(isRestoreRoundSkillProfileTerrainActivationState))) return false;
  if (value.pendingDecision !== undefined) {
    const decision = value.pendingDecision;
    if (!isRestoreRecord(decision) || typeof decision.id !== 'string' || typeof decision.controllerId !== 'string' ||
        !isRestoreRecord(decision.target) || !isRestoreStringArray(decision.candidates) ||
        !isRestoreFiniteNumber(decision.min) || !isRestoreFiniteNumber(decision.max) || !isRestoreEffectContext(decision.context) ||
        !Array.isArray(decision.remainingEffects) || !decision.remainingEffects.every(isRestoreRecord) ||
        (decision.interaction !== undefined && !isRestorePendingInteraction(decision.interaction))) return false;
  }
  return true;
}

function isRestoreEventPlacement(value: unknown, locationIds: Set<string>, playerIds: Set<string>, eventIds: Set<string>, allowMissingLocation = false): boolean {
  if (!isRestoreRecord(value) || typeof value.eventCardId !== 'string' || !eventIds.has(value.eventCardId) || !isRestoreVisibilityState(value.visibility) ||
      (value.locationId === undefined ? !allowMissingLocation : typeof value.locationId !== 'string' || !locationIds.has(value.locationId)) ||
      (value.publicRevealId !== undefined && (typeof value.publicRevealId !== 'string' || !/^public-event-reveal:[1-9][0-9]*-[1-9][0-9]*$/.test(value.publicRevealId))) ||
      (value.challengedByPlayerIds !== undefined && (!value.publicRevealId || !isRestoreStringArray(value.challengedByPlayerIds) ||
        value.challengedByPlayerIds.length===0 || new Set(value.challengedByPlayerIds).size!==value.challengedByPlayerIds.length ||
        value.challengedByPlayerIds.some(id=>!playerIds.has(id)))) ||
      (value.ruleInstanceId !== undefined && typeof value.ruleInstanceId !== 'string') ||
      (value.ruleControllerPlayerId !== undefined && (typeof value.ruleControllerPlayerId !== 'string' || !playerIds.has(value.ruleControllerPlayerId))) ||
      (value.victoryPoints !== undefined && (typeof value.victoryPoints !== 'number' || !Number.isFinite(value.victoryPoints))) ||
      (value.battleModifiers !== undefined && (!Array.isArray(value.battleModifiers) || !value.battleModifiers.every(isRestoreRecord))) ||
      (value.colorTokenAttribute !== undefined && (typeof value.colorTokenAttribute !== 'string' || !isColorTokenReplaceableAttribute(value.colorTokenAttribute)))) return false;
  return true;
}

type ReadOnlyBattleReasons = ReadonlyMap<string, readonly ScoringReasonBreakdown[]>;

function publicScoredBattle(battle: GameState['battleResults'][number]): GameState['battleResults'][number] {
  const { battleEventPrintedVp: _privateEventValues, battleEventEffectiveVp: _privateEffectiveEventPool, ...publicBattle } = battle;
  return publicBattle;
}

function validBattleEventPrintedVp(value: unknown): boolean {
  return Array.isArray(value) && value.every(v => Number.isSafeInteger(v) && v >= 0);
}

function isRestoreBattleResult(value: unknown, locationIds?: Set<string>, playerIds?: Set<string>): boolean {
  if (!isRestoreRecord(value) || typeof value.battlefieldId !== 'string' ||
      (locationIds && !locationIds.has(value.battlefieldId)) || !isRestoreStringArray(value.winnerPlayerIds) ||
      typeof value.tied !== 'boolean' || (value.winnerPlayerId !== null && typeof value.winnerPlayerId !== 'string') ||
      typeof value.margin !== 'number' || !Number.isFinite(value.margin) || typeof value.vpReward !== 'number' || !Number.isFinite(value.vpReward) ||
      (value.strongerMatchingAttackWinnerIds !== undefined && (!isRestoreStringArray(value.strongerMatchingAttackWinnerIds) ||
        new Set(value.strongerMatchingAttackWinnerIds).size !== value.strongerMatchingAttackWinnerIds.length ||
        !value.strongerMatchingAttackWinnerIds.every(id => (value.winnerPlayerIds as string[]).includes(id)))) ||
      !Array.isArray(value.participantBreakdowns) || !value.participantBreakdowns.every((entry) => isRestoreRecord(entry) &&
        typeof entry.playerId === 'string' && (!playerIds || playerIds.has(entry.playerId)) &&
        typeof entry.basePower === 'number' && Number.isFinite(entry.basePower) &&
        typeof entry.totalModifier === 'number' && Number.isFinite(entry.totalModifier) &&
        typeof entry.effectivePower === 'number' && Number.isFinite(entry.effectivePower) && Array.isArray(entry.modifiers))) return false;
  if (value.battleEventPrintedVp !== undefined && !validBattleEventPrintedVp(value.battleEventPrintedVp)) return false;
  if(value.battleEventEffectiveVp!==undefined&&(!Number.isSafeInteger(value.battleEventEffectiveVp)||Number(value.battleEventEffectiveVp)<0))return false;
  const referencedPlayers = [
    ...value.winnerPlayerIds,
    ...(value.excludedPlayerIds === undefined ? [] : isRestoreStringArray(value.excludedPlayerIds) ? value.excludedPlayerIds : [null]),
    ...(value.presenceConcealmentDefeatedPlayerIds === undefined ? [] : isRestoreStringArray(value.presenceConcealmentDefeatedPlayerIds) ? value.presenceConcealmentDefeatedPlayerIds : [null]),
    ...(value.lossEffectSuppressedPlayerIds === undefined ? [] : isRestoreStringArray(value.lossEffectSuppressedPlayerIds) ? value.lossEffectSuppressedPlayerIds : [null]),
    ...(value.winnerPlayerId === null ? [] : [value.winnerPlayerId]),
  ];
  return referencedPlayers.every((id) => typeof id === 'string' && (!playerIds || playerIds.has(id)));
}

function isRestoreGameLogEntry(value: unknown): boolean {
  return isRestoreRecord(value) && typeof value.type === 'string' && typeof value.message === 'string' &&
    (value.payload === undefined || isRestoreRecord(value.payload));
}

function restoreRecordKeysBelongTo(value: unknown, allowed: Set<string>): boolean {
  return isRestoreRecord(value) && Object.keys(value).every((key) => allowed.has(key));
}

function isRestoreEffectStackItem(value: unknown, playerIds: Set<string>): boolean {
  if (!isRestoreRecord(value) || typeof value.sourceCardId !== 'string' || typeof value.controllerPlayerId !== 'string' ||
      !playerIds.has(value.controllerPlayerId) || !isRestoreRecord(value.effect)) return false;
  const effect = value.effect;
  const timings = new Set(['round_start','preparation','advance','action','battle','after_battle','cleanup','round_end']);
  if (typeof effect.id !== 'string' || typeof effect.timing !== 'string' || !timings.has(effect.timing) || typeof effect.handler !== 'string') return false;
  if (effect.conditions !== undefined && (!Array.isArray(effect.conditions) || !effect.conditions.every((entry) =>
      entry === 'same_battlefield' || entry === 'requires_public_attack' || entry === 'requires_declared_battle'))) return false;
  return effect.payload === undefined || isRestoreRecord(effect.payload);
}

function isRestoreContentRuntime(value: unknown, locationIds: Set<string>, eventIds: Set<string>): boolean {
  if (!isRestoreRecord(value) || !Array.isArray(value.situations) || !Array.isArray(value.eventDraws)) return false;
  if (!value.situations.every((entry) => isRestoreRecord(entry) && isRestoreSafeInteger(entry.round, 1) &&
      typeof entry.cardId === 'string' &&
      (entry.minimumRemainingPlayers === undefined || isRestoreSafeInteger(entry.minimumRemainingPlayers)) &&
      (entry.sharedManaReward === undefined || isRestoreFiniteNumber(entry.sharedManaReward)) &&
      (entry.battleModifiers === undefined || (Array.isArray(entry.battleModifiers) && entry.battleModifiers.every(isRestoreRecord))) &&
      (entry.notes === undefined || isRestoreStringArray(entry.notes)))) return false;
  return value.eventDraws.every((entry) => isRestoreRecord(entry) && isRestoreSafeInteger(entry.round, 1) &&
    typeof entry.locationId === 'string' && locationIds.has(entry.locationId) && typeof entry.eventCardId === 'string' &&
    eventIds.has(entry.eventCardId) && (entry.victoryPoints === undefined || isRestoreFiniteNumber(entry.victoryPoints)) &&
    (entry.battleModifiers === undefined || (Array.isArray(entry.battleModifiers) && entry.battleModifiers.every(isRestoreRecord))) &&
    (entry.notes === undefined || isRestoreStringArray(entry.notes)));
}

function isRestoreScoringBreakdown(value: unknown, playerIds: Set<string>): boolean {
  // Accept old signed scoring records; the current scorer never reads their retired military reason.
  const validReasons = new Set(['battle_vp','location_vp','recon_vp','competition_vp','elimination','military_result']);
  return Array.isArray(value) && value.every((entry) => isRestoreRecord(entry) && typeof entry.playerId === 'string' &&
    playerIds.has(entry.playerId) && isRestoreFiniteNumber(entry.vpDelta) &&
    typeof entry.eliminated === 'boolean' && (entry.eliminationOrder === undefined || isRestoreSafeInteger(entry.eliminationOrder)) &&
    Array.isArray(entry.reasons) && entry.reasons.every((reason) => isRestoreRecord(reason) && typeof reason.source === 'string' &&
      validReasons.has(reason.source) && typeof reason.label === 'string' && isRestoreFiniteNumber(reason.value)));
}

function isRestoreRuleOverrides(value: unknown, playerIds: Set<string>, locationIds: Set<string>): boolean {
  if (!isRestoreRecord(value)) return false;
  if (value.occupancyLimitByLocation !== undefined) {
    if (!isRestoreRecord(value.occupancyLimitByLocation) || !Object.entries(value.occupancyLimitByLocation).every(([id, limit]) =>
      locationIds.has(id) && (limit === null || isRestoreSafeInteger(limit)))) return false;
  }
  const playerLists = [
    'ignoreMovementLinkPlayerIds','reverseArrowMovementPlayerIds','ignoreOccupancyLimitPlayerIds','engagedPlayerIds',
    'ignoreEngagementForMovementPlayerIds','mustDeployToBattlefieldPlayerIds','movementLockedOwnActionCombatPlayerIds',
    'viewOpponentDiscardPlayerIds','viewFaceDownEventsPlayerIds',
  ] as const;
  for (const key of playerLists) {
    if (value[key] !== undefined && (!isRestoreStringArray(value[key]) || !(value[key] as string[]).every((id) => playerIds.has(id)))) return false;
  }
  const numberMaps = [
    'logicalDayByPlayer','firstLogicalDayTotalPowerAdjustmentByPlayer','nonClimaxSituationManaGainCapByPlayer',
    'lowerVpBattleTotalPowerAdjustmentByPlayer','rulerSealMovementLockRoundByPlayer',
  ] as const;
  for (const key of numberMaps) {
    if (value[key] !== undefined && (!isRestoreFiniteNumberMap(value[key]) || !restoreRecordKeysBelongTo(value[key], playerIds))) return false;
  }
  if (value.roundTotalManaGainCapByPlayer !== undefined && (!isRestoreRecord(value.roundTotalManaGainCapByPlayer) ||
      !restoreRecordKeysBelongTo(value.roundTotalManaGainCapByPlayer, playerIds) ||
      !Object.values(value.roundTotalManaGainCapByPlayer).every((entry) => isRestoreRecord(entry) &&
        isRestoreFiniteNumber(entry.regular) && isRestoreFiniteNumber(entry.climax)))) return false;
  if (value.masterSkillPowerLockIfSituationForbidsByPlayer !== undefined && (!isRestoreRecord(value.masterSkillPowerLockIfSituationForbidsByPlayer) ||
      !restoreRecordKeysBelongTo(value.masterSkillPowerLockIfSituationForbidsByPlayer, playerIds) ||
      !Object.values(value.masterSkillPowerLockIfSituationForbidsByPlayer).every((entry) => isRestoreRecord(entry) &&
        typeof entry.attribute === 'string' && isRestoreFiniteNumber(entry.value)))) return false;
  if (value.commandSpellPhaseOverrideByPlayer !== undefined && (!isRestoreRecord(value.commandSpellPhaseOverrideByPlayer) ||
      !restoreRecordKeysBelongTo(value.commandSpellPhaseOverrideByPlayer, playerIds) ||
      !Object.values(value.commandSpellPhaseOverrideByPlayer).every((phase) => typeof phase === 'string' && validReplayPhases.has(phase)))) return false;
  if (value.extraAttackPlayAllowanceByManaByPlayer !== undefined && (!isRestoreRecord(value.extraAttackPlayAllowanceByManaByPlayer) ||
      !restoreRecordKeysBelongTo(value.extraAttackPlayAllowanceByManaByPlayer, playerIds) ||
      !Object.values(value.extraAttackPlayAllowanceByManaByPlayer).every((entry) => isRestoreRecord(entry) &&
        isRestoreFiniteNumber(entry.threshold) && isRestoreFiniteNumber(entry.amount)))) return false;
  if (value.ignoreSituationPlayForbidAttributesByPlayer !== undefined && (!isRestoreStringArrayMap(value.ignoreSituationPlayForbidAttributesByPlayer) ||
      !restoreRecordKeysBelongTo(value.ignoreSituationPlayForbidAttributesByPlayer, playerIds))) return false;
  return true;
}

function restoreSourceDefinition(
  pack: Record<string, unknown>,
  cardsByInstance: Map<string, Record<string, unknown>>,
  eventPlacements: Array<Record<string, unknown>>,
  sourceCardId: string,
): Record<string, unknown> | undefined {
  const physical = cardsByInstance.get(sourceCardId);
  if (physical && isRestoreRecord(pack.cards)) {
    const definition = pack.cards[physical.definitionId as string];
    if (isRestoreRecord(definition)) return definition;
  }
  const placement = eventPlacements.find((entry) => entry.ruleInstanceId === sourceCardId);
  if (placement && isRestoreRecord(pack.eventRules)) {
    const definition = pack.eventRules[placement.eventCardId as string];
    if (isRestoreRecord(definition)) return definition;
  }
  return undefined;
}

function restoreSourceHasAbility(
  pack: Record<string, unknown>,
  cardsByInstance: Map<string, Record<string, unknown>>,
  eventPlacements: Array<Record<string, unknown>>,
  sourceCardId: string,
  abilityId: string,
): boolean {
  const definition = restoreSourceDefinition(pack, cardsByInstance, eventPlacements, sourceCardId);
  return !!definition && Array.isArray(definition.abilities) && definition.abilities.some((ability) =>
    isRestoreRecord(ability) && ability.id === abilityId);
}

function restoreSourceControllerMatches(
  cardsByInstance: Map<string, Record<string, unknown>>,
  eventPlacements: Array<Record<string, unknown>>,
  sourceCardId: string,
  controllerId: string,
): boolean {
  const physical = cardsByInstance.get(sourceCardId);
  if (physical) return physical.controllerPlayerId === controllerId;
  const placement = eventPlacements.find((entry) => entry.ruleInstanceId === sourceCardId);
  return !!placement && (placement.ruleControllerPlayerId === undefined || placement.ruleControllerPlayerId === controllerId);
}

function restoreIdsBelongTo(ids: unknown, allowed: Set<string>): boolean {
  return isRestoreStringArray(ids) && new Set(ids).size === ids.length && ids.every((id) => allowed.has(id));
}

function isRestoreAbilityEventReferences(
  event: Record<string, unknown>,
  playerIds: Set<string>,
  locationIds: Set<string>,
): boolean {
  if (event.playerId !== undefined && !playerIds.has(event.playerId as string)) return false;
  if (event.battlefieldId !== undefined && !locationIds.has(event.battlefieldId as string)) return false;
  if (event.locationId !== undefined && !locationIds.has(event.locationId as string)) return false;
  if (event.battleParticipantIds !== undefined && !restoreIdsBelongTo(event.battleParticipantIds, playerIds)) return false;
  if (event.preEntryEngagedPlayerIds !== undefined && !restoreIdsBelongTo(event.preEntryEngagedPlayerIds, playerIds)) return false;
  if (event.battleParticipantPowers !== undefined && (!isRestoreFiniteNumberMap(event.battleParticipantPowers) ||
      !restoreRecordKeysBelongTo(event.battleParticipantPowers, playerIds))) return false;
  if (event.battleEventPrintedVp !== undefined && !validBattleEventPrintedVp(event.battleEventPrintedVp)) return false;
  if(event.battleEventEffectiveVp!==undefined&&(!Number.isSafeInteger(event.battleEventEffectiveVp)||Number(event.battleEventEffectiveVp)<0))return false;
  if (event.battleComparedPowers !== undefined && (!isRestoreFiniteNumberMap(event.battleComparedPowers) ||
      !restoreRecordKeysBelongTo(event.battleComparedPowers, playerIds))) return false;
  if (Array.isArray(event.battleOutcomes) && !event.battleOutcomes.every((outcome) =>
      isRestoreRecord(outcome) && locationIds.has(outcome.battlefieldId as string) &&
      (outcome.participantPlayerIds === undefined || restoreIdsBelongTo(outcome.participantPlayerIds, playerIds)) &&
      restoreIdsBelongTo(outcome.winnerPlayerIds, playerIds))) return false;
  if (Array.isArray(event.playedCards) && !event.playedCards.every((played) =>
      isRestoreRecord(played) && playerIds.has(played.controllerId as string))) return false;
  return true;
}

function isRestoreAbilityRuntimeReferences(
  value: Record<string, unknown>,
  roundNumber: unknown,
  playerIds: Set<string>,
  locationIds: Set<string>,
  cardsByInstance: Map<string, Record<string, unknown>>,
  pack: Record<string, unknown>,
  eventPlacements: Array<Record<string, unknown>>,
): boolean {
  for (const [instanceId, rawState] of Object.entries(value.cardState as Record<string, Record<string, unknown>>)) {
    if (rawState.values === undefined) continue;
    const source = cardsByInstance.get(instanceId);
    const definition = source && (pack.cards as Record<string, Record<string, unknown>>)[source.definitionId as string];
    if (!source || !definition) return false;
    const declarations = declaredStoredCardValueIds(definition);
    const keys = Object.keys(rawState.values as object);
    if (!keys.every(id => declarations.has(id))) return false;
    // Only this permanent, physical-source counter can survive an inactive zone.
    // The later whole-state check additionally verifies the original training link and value.
    const sionTerritoryOnly = source.definitionId === 'master.sion.skill.s9' &&
      keys.length === 1 && keys[0] === 'sionTerritoryWins';
    if (!sionTerritoryOnly &&
        (rawState.active !== true || rawState.faceDown === true || !['field','attack_area'].includes(source.zone as string))) return false;
  }
  if (value.battlefieldEncountersThisRound !== undefined) {
    const encounter = value.battlefieldEncountersThisRound;
    if (!isRestoreRecord(encounter) || !hasExactRestoreKeys(encounter, ['round', 'byPlayer']) ||
        encounter.round !== roundNumber || !isRestoreRecord(encounter.byPlayer) ||
        !isRestoreStringArrayMap(encounter.byPlayer)) return false;
    const recorded = encounter.byPlayer as Record<string, string[]>;
    if (!Object.entries(recorded).every(([id, peers]) => playerIds.has(id) &&
        peers.length > 0 && new Set(peers).size === peers.length &&
        peers.every(peer => peer !== id && playerIds.has(peer) && recorded[peer]?.includes(id)))) return false;
  }
  const deployment = value.deploymentHistoryThisRound;
  if (deployment !== undefined && (!isRestoreRecord(deployment) || !hasExactRestoreKeys(deployment, ['round','byPlayer']) ||
      !isRestoreSafeInteger(deployment.round, 1) || (deployment.round as number) > (roundNumber as number) ||
      !isRestoreRecord(deployment.byPlayer) || !isRestoreStringArrayMap(deployment.byPlayer) ||
      !Object.entries(deployment.byPlayer).every(([id, locations]) => playerIds.has(id) &&
        (locations as string[]).length > 0 && new Set(locations as string[]).size === (locations as string[]).length &&
        (locations as string[]).every(location => locationIds.has(location))))) return false;
  const playerKeyedMaps = [
    'structuredPlayerFlagsByPlayer','effectDefeatImmunityRoundByPlayer',
    'playerStatusKeysByPlayer','combatWinRoundByPlayer','manaCaps','noblePhantasmCostsThisRound','movementDistanceThisRound',
    'battlefieldsPassedOrStayedThisRound',
  ] as const;
  for (const key of playerKeyedMaps) if (value[key] !== undefined && !restoreRecordKeysBelongTo(value[key], playerIds)) return false;
  for (const key of ['revealedServants','manaGainBlocked'] as const) {
    if (!(value[key] as string[]).every((id) => playerIds.has(id))) return false;
  }
  for (const key of ['roundTotalPowerAdjustments','manaGainedThisRound','playCounters'] as const) {
    const container = value[key] as Record<string, unknown>;
    for (const child of key === 'playCounters' ? ['cardsPlayedByPlayer','attacksDeclaredByPlayer','faceUpCardsPlayedByPlayer'] : ['byPlayer']) {
      if (container[child] !== undefined && !restoreRecordKeysBelongTo(container[child], playerIds)) return false;
    }
  }
  const bindingHistory = value.rulerSealBindingHistory as Record<string, unknown>;
  if (!restoreRecordKeysBelongTo(bindingHistory, playerIds) || !Object.values(bindingHistory).every((entry) => restoreRecordKeysBelongTo(entry, playerIds))) return false;
  const restoreRulerBindingSource=(entry:Record<string,unknown>)=>{
    if(entry.abilityId!==ANGEL_GRANT)
      return restoreSourceHasAbility(pack,cardsByInstance,eventPlacements,entry.sourceCardId as string,entry.abilityId as string);
    const src=cardsByInstance.get(entry.sourceCardId as string);
    const eventRules=pack.eventRules as Record<string,unknown>|undefined;
    // Deep interpreter validation checks the native use definition and signed battle grant witness.
    return !!src && src.controllerPlayerId===entry.issuerPlayerId && !!eventRules?.[ANGEL_HEART];
  };
  if (!(value.rulerSealBindings as Array<Record<string, unknown>>).every((entry) =>
      playerIds.has(entry.issuerPlayerId as string) && playerIds.has(entry.boundPlayerId as string) &&
      restoreRulerBindingSource(entry))) return false;
  if (!(value.pendingRulerSealRewards as Array<Record<string, unknown>>).every((entry) =>
      playerIds.has(entry.issuerPlayerId as string) && playerIds.has(entry.boundPlayerId as string) &&
      (restoreSourceHasAbility(pack, cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.abilityId as string) ||
       // A direct use carries the grant's original physical source, not a copied control card.
       // The semantic restore pass also verifies the actual use template and the grant lineage.
       (value.rulerSealBindings as Array<Record<string,unknown>>).some(b=>b.id===entry.sealId && b.spent===true &&
         b.spentRound===entry.round && b.sourceCardId===entry.sourceCardId && b.issuerPlayerId===entry.issuerPlayerId &&
         b.boundPlayerId===entry.boundPlayerId && restoreRulerBindingSource(b))))) return false;
  if (!(value.pendingSourceCardReturns as Array<Record<string, unknown>>).every((entry) =>
      playerIds.has(entry.recipientPlayerId as string) &&
      restoreSourceHasAbility(pack, cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.abilityId as string))) return false;
  if (!(value.calculations as Array<Record<string, unknown>>).every((entry) => playerIds.has(entry.controllerId as string))) return false;
  if (!(value.hostRequests as Array<Record<string, unknown>>).every((entry) => playerIds.has(entry.controllerId as string))) return false;
  if (!(value.ongoingEffects as Array<Record<string, unknown>>).every((entry) => playerIds.has(entry.controllerId as string) &&
    (entry.skillUseProtection===undefined || (isRestoreRecord(entry.skillUseProtection) &&
      isRestoreStringArray(entry.skillUseProtection.recipientIds) && restoreIdsBelongTo(entry.skillUseProtection.recipientIds,playerIds))))) return false;
  if (!(value.responseWindows as Array<Record<string, unknown>>).every((entry) => playerIds.has(entry.controllerId as string))) return false;

  if (value.pendingDelayedActivations !== undefined && !(value.pendingDelayedActivations as Array<Record<string, unknown>>).every((entry) =>
      playerIds.has(entry.controllerId as string) &&
      restoreSourceControllerMatches(cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.controllerId as string) &&
      restoreSourceHasAbility(pack, cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.abilityId as string) &&
      isRestoreRecord(pack.cards) && Object.prototype.hasOwnProperty.call(pack.cards, entry.definitionId as string))) return false;
  if (value.pendingPresenceConcealmentDefeats !== undefined && !(value.pendingPresenceConcealmentDefeats as Array<Record<string, unknown>>).every((entry) => {
    if (!playerIds.has(entry.controllerId as string) || !locationIds.has(entry.battlefieldId as string) ||
        !restoreSourceHasAbility(pack, cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.abilityId as string) ||
        !restoreIdsBelongTo(entry.participantIds, playerIds) || !restoreIdsBelongTo(entry.targetPlayerIds, playerIds)) return false;
    const participants = entry.participantIds as string[];
    if ((entry.targetPlayerIds as string[]).some((id) => !participants.includes(id))) return false;
    return isRestoreFiniteNumberMap(entry.participantPowers) &&
      restoreRecordKeysBelongTo(entry.participantPowers, new Set(participants)) && Object.keys(entry.participantPowers).length === participants.length;
  })) return false;
  if (value.pendingPreBattleDefeats !== undefined && !(value.pendingPreBattleDefeats as Array<Record<string, unknown>>).every((entry) =>
      playerIds.has(entry.controllerId as string) && locationIds.has(entry.battlefieldId as string) &&
      restoreSourceControllerMatches(cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.controllerId as string) &&
      restoreSourceHasAbility(pack, cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.abilityId as string) &&
      restoreIdsBelongTo(entry.targetPlayerIds, playerIds))) return false;
  if (value.pendingPostBattleEvents !== undefined && !(value.pendingPostBattleEvents as Array<Record<string, unknown>>).every((entry) =>
      isRestoreAbilityEventReferences(entry, playerIds, locationIds))) return false;
  if (value.pendingCombatOpponentPowerVpRewards !== undefined && !(value.pendingCombatOpponentPowerVpRewards as Array<Record<string, unknown>>).every((entry) => {
    if (!playerIds.has(entry.controllerId as string) || !locationIds.has(entry.battlefieldId as string) ||
        !restoreSourceHasAbility(pack, cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.abilityId as string) ||
        !restoreIdsBelongTo(entry.participantIds, playerIds) || !restoreIdsBelongTo(entry.opponentIds, playerIds)) return false;
    const participants = entry.participantIds as string[];
    const opponents = entry.opponentIds as string[];
    if (!participants.includes(entry.controllerId as string) || opponents.includes(entry.controllerId as string) ||
        opponents.some((id) => !participants.includes(id))) return false;
    return isRestoreFiniteNumberMap(entry.participantPowers) &&
      restoreRecordKeysBelongTo(entry.participantPowers, new Set(participants)) && Object.keys(entry.participantPowers).length === participants.length;
  })) return false;
  if (value.pendingOpponentCloseToOne !== undefined && !(value.pendingOpponentCloseToOne as Array<Record<string, unknown>>).every((entry) =>
      playerIds.has(entry.initiatingControllerId as string) && playerIds.has(entry.decisionPlayerId as string) &&
      locationIds.has(entry.battlefieldId as string) &&
      restoreSourceControllerMatches(cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.initiatingControllerId as string) &&
      restoreSourceHasAbility(pack, cardsByInstance, eventPlacements, entry.sourceCardId as string, entry.abilityId as string) &&
      restoreIdsBelongTo(entry.remainingDecisionPlayerIds, playerIds) &&
      (entry.qualifyingCardIds as string[]).every((id) => cardsByInstance.has(id)) &&
      Object.values(entry.qualifyingCardOwners as Record<string, unknown>).every((owner) => playerIds.has(owner as string)))) return false;
  if (value.pendingBattleTerminalEvent !== undefined && (!isRestoreRecord(value.pendingBattleTerminalEvent) ||
      !isRestoreAbilityEventReferences(value.pendingBattleTerminalEvent, playerIds, locationIds))) return false;
  if (value.transformedReturnSilenceSourceCardIds !== undefined &&
      !(value.transformedReturnSilenceSourceCardIds as string[]).every((id) => cardsByInstance.has(id))) return false;
  if (value.trustedBattleResultSnapshots !== undefined && !Object.values(value.trustedBattleResultSnapshots as Record<string, unknown>).every((entry) =>
      isRestoreRecord(entry) && locationIds.has(entry.battlefieldId as string) &&
      restoreIdsBelongTo(entry.battleParticipantIds, playerIds) && restoreIdsBelongTo(entry.winners, playerIds) &&
      restoreIdsBelongTo(entry.loserIds, playerIds) &&
      (entry.battleEventPrintedVp === undefined || validBattleEventPrintedVp(entry.battleEventPrintedVp)) &&
      (entry.battleEventEffectiveVp===undefined||(Number.isSafeInteger(entry.battleEventEffectiveVp)&&Number(entry.battleEventEffectiveVp)>=0)) &&
      (entry.battleComparedPowers === undefined || (isRestoreFiniteNumberMap(entry.battleComparedPowers) &&
        restoreRecordKeysBelongTo(entry.battleComparedPowers, playerIds))) &&
      (entry.battleParticipantPowers === undefined || (isRestoreFiniteNumberMap(entry.battleParticipantPowers) &&
        restoreRecordKeysBelongTo(entry.battleParticipantPowers, new Set(entry.battleParticipantIds as string[])))))) return false;
  return value.pendingDecision === undefined || playerIds.has((value.pendingDecision as Record<string, unknown>).controllerId as string);
}

type RoundOpeningEventSlot = { locationId: LocationId; visibility: 'public' | 'hidden'; extraSituationId?: string; dedicatedLostbelt?: boolean };
function roundEventSchedule(situation: MatchSituationDefinition): RoundOpeningEventSlot[] {
  const miyama = { locationId: 'miyama_town', visibility: 'public' } as const;
  const hiddenShinto = { locationId: 'shinto', visibility: 'hidden' } as const;
  return lostbeltOpeningEventSlots(situation.id) ?? [miyama, hiddenShinto, ...(situation.extraEvents ?? []).map(slot=>({...slot,extraSituationId:situation.id}))];
}

function fullRoundEventSchedule(targetState: GameState): RoundOpeningEventSlot[] {
  const currentSit = targetState.currentSituationCardId ? situationById.get(targetState.currentSituationCardId) : undefined;
  const dedicatedActive=!!(currentSit&&lostbeltOpeningEventSlots(currentSit.id))||
    (targetState.extraActiveSituationCardIds??[]).some(id=>!!lostbeltOpeningEventSlots(id));
  const schedule:RoundOpeningEventSlot[] = [
    ...(currentSit ? roundEventSchedule(currentSit) : []),
    ...(targetState.extraActiveSituationCardIds ?? []).flatMap<RoundOpeningEventSlot>(id => {
      const extraSit = situationById.get(id);
      // The primary dedicated schedule already owns the shared baseline slot.
      // A second activated alien climax contributes only its own additional slots.
      const dedicated=lostbeltOpeningEventSlots(id);
      if(dedicated)return dedicated.slice(1);
      return extraSit?.extraEvents?.map(ev => ({ ...ev, extraSituationId: id })) ?? [];
    }),
    ...(moonHolyGrailEnabled(targetState) &&
      !((modeStateOf(targetState).closedLocations as string[] | undefined) ?? []).includes('moon_holy_grail')
      ? [{ locationId: 'moon_holy_grail' as LocationId, visibility: 'public' as const }] : []),
  // The printed replacement is location-wide, including independently added
  // Miyama slots from another activated Situation; Shinto remains ordinary.
  ];
  return schedule.map(slot=>dedicatedActive&&slot.locationId==='miyama_town'?{...slot,dedicatedLostbelt:true}:slot);
}

import { validateManaLossPowerObligationsForRestore } from './ability/mana-loss-round-power';

function isRestoreGameState(value: unknown, packKind: MatchSessionRestorePackKind = 'production_executable', packMemo?: RestorePackMemo, deferCurrentHelm = false): value is GameState {
  if (!isRestoreRecord(value) || typeof value.id !== 'string' || !Array.isArray(value.players) || value.players.length < 1 ||
      !value.players.every(isRestorePlayerState) || !isRestoreRecord(value.round) || !isRestoreMapDefinition(value.map) ||
      !isRestoreLocationConfig(value.locationConfig) || !Array.isArray(value.cards) || !value.cards.every(isRestoreCardInstance) ||
      !Array.isArray(value.eventPlacements) || !Array.isArray(value.battleResults) ||
      !Array.isArray(value.effectStack) || !Array.isArray(value.log) || !value.log.every(isRestoreGameLogEntry) ||
      !isRestoreRecord(value.abilityRuntime) || !isRestoreAbilityRuntimeBoundary(value.abilityRuntime, packKind, packMemo)) return false;
  const round = value.round;
  if (!isRestoreSafeInteger(round.roundNumber, 1) || typeof round.activePhase !== 'string' || !validReplayPhases.has(round.activePhase) ||
      !isRestoreSafeInteger(round.prioritySeat, 1) ||
      (round.startingSeat !== undefined && !isRestoreSafeInteger(round.startingSeat, 1))) return false;

  const players = value.players as Array<Record<string, unknown>>;
  const playerIds = new Set(players.map((player) => player.id as string));
  if (value.roundVpCredits!==undefined && (!Array.isArray(value.roundVpCredits) ||
      !value.roundVpCredits.every(row=>isRestoreRecord(row) && Object.keys(row).length===2 &&
        typeof row.playerId==='string' && playerIds.has(row.playerId) && isRestoreSafeInteger(row.amount)))) return false;
  const statusSourceExists = (row: Record<string, unknown>): boolean => {
    const cards = value.cards as Array<Record<string, unknown>>;
    if (cards.some(card => card.instanceId === row.sourceCardId)) return true;
    // Poison is a timed status on the recipient, not an aura tied to the temporary copy.
    // An absent card is accepted only for the next-round tail of a proven Robin Bow infection.
    const runtime = value.abilityRuntime as Record<string, unknown>;
    const events = runtime.events;
    return typeof row.sourceCardId === 'string' && /^melt-infected-copy-\d+$/.test(row.sourceCardId) &&
      row.sourceAbilityId === ROBIN_BOW_POISON && row.targetPlayerId !== row.sourceControllerId &&
      Number(round.roundNumber) === Number(row.appliedRound) + 1 &&
      Number(row.expiresAtRound) === Number(row.appliedRound) + 2 &&
      players.some(p => p.id === row.sourceControllerId && p.servantCardId === 'servant.meltryllis') &&
      Array.isArray(events) && events.some(event => isRestoreRecord(event) && event.type === 'melt_infected_copy_created' &&
        event.cardInstanceId === row.sourceCardId && event.playerId === row.sourceControllerId &&
        event.abilityId === MELT_ABSORB && isRestoreRecord(event.details) &&
        event.details.round === String(row.appliedRound) && event.details.originalDefinitionId === ROBIN_BOW_CARD &&
        cards.some(c => c.instanceId === event.sourceCardId && c.definitionId === MELT_ABSORB_CARD &&
          c.ownerPlayerId === row.sourceControllerId) &&
        cards.some(c => c.instanceId === (event.details as Record<string, unknown>).originalId &&
          c.definitionId === ROBIN_BOW_CARD && c.ownerPlayerId !== row.sourceControllerId));
  };
  // Validate targeted named status rows without changing older location-status snapshots.
  if (value.activeStatuses !== undefined && (!Array.isArray(value.activeStatuses) ||
      value.activeStatuses.some(row => isRestoreRecord(row) &&
        (row.id === ROMULUS_DISARM || row.id === ROMULUS_ROME ?
          !validRomulusStatusRow(value as unknown as GameState,row) : row.targetPlayerId !== undefined &&
        (row.id !== 'poisoned' || !playerIds.has(String(row.targetPlayerId)) ||
         !playerIds.has(String(row.sourceControllerId)) || typeof row.targetPlayerId !== 'string' ||
         typeof row.sourceControllerId !== 'string' || typeof row.sourceCardId !== 'string' ||
         !statusSourceExists(row) ||
         typeof row.sourceAbilityId !== 'string' || row.stacks !== 1 ||
         !isRestoreSafeInteger(row.appliedRound, 1) || Number(row.appliedRound) > Number(round.roundNumber) ||
         row.startsAtRound !== row.appliedRound || !isRestoreSafeInteger(row.expiresAtRound, 1) ||
         ![1,2].includes(Number(row.expiresAtRound) - Number(row.appliedRound))))))) return false;
  const seats = new Set(players.map((player) => player.seat as number));
  const map = value.map as Record<string, unknown>;
  if (playerIds.size !== players.length || seats.size !== players.length || map.playerCount !== players.length ||
      !players.every((player) => (player.seat as number) <= (map.playerCount as number)) ||
      !players.some((player) => player.seat === round.prioritySeat) ||
      (round.startingSeat !== undefined && !players.some(player => player.seat === round.startingSeat))) return false;

  const abilityRuntime = value.abilityRuntime as Record<string, unknown>;
  const storedCaps = abilityRuntime.manaCaps as Record<string,number>;
  if (players.some(player=>storedCaps[player.id as string] !== undefined && Number(player.mana)>storedCaps[player.id as string]!)) return false;
  const pack = abilityRuntime.pack as Record<string, unknown>;
  if (packKind === 'production_executable') {
    const characters = pack.characters as Record<string, unknown>;
    for (const player of players) {
      const master = characters[player.masterCardId as string];
      const servant = characters[player.servantCardId as string];
      if (!isRestoreRecord(master) || master.kind !== 'master' || !isRestoreRecord(servant) || servant.kind !== 'servant') return false;
    }
  }

  const locationConfig = value.locationConfig as Record<string, unknown>;
  const locations = (map.locations as Array<Record<string, unknown>>);
  const locationIds = new Set(locations.map((location) => location.id as string));
  if (locationIds.size !== locations.length) return false;
  for (const location of locations) {
    if (!(location.movementLinks as string[]).every((id) => locationIds.has(id))) return false;
  }
  const enabledLocationIds = locationConfig.enabledLocationIds as string[];
  if (new Set(enabledLocationIds).size !== enabledLocationIds.length || !enabledLocationIds.every((id) => locationIds.has(id))) return false;
  const enabledLocations = new Set(enabledLocationIds);
  if (!players.every((player) => player.locationId === undefined ||
      (typeof player.locationId === 'string' && locationIds.has(player.locationId) &&
        (enabledLocations.size === 0 || enabledLocations.has(player.locationId))))) return false;

  const cards = value.cards as Array<Record<string, unknown>>;
  const instanceIds = new Set(cards.map((card) => card.instanceId as string));
  const definitions = pack.cards as Record<string, unknown>;
  if (instanceIds.size !== cards.length || !cards.every((card) => playerIds.has(card.ownerPlayerId as string) &&
      playerIds.has(card.controllerPlayerId as string) && (packKind === 'trusted_authoring_fixture' ||
        Object.prototype.hasOwnProperty.call(definitions, card.definitionId as string)))) return false;

  const printedXState=value as unknown as GameState;
  if(hasCommittedXReceiptEvidence(printedXState)||hasFrankFormalReceiptEvidence(printedXState)){
    const boundaries=restartBoundaries(printedXState);
    if(!boundaries)return false;
    const restarts=boundaries.get(printedXState.round.roundNumber);
    const lastRestart=restarts?.[restarts.length-1]??-1;
    if(!validCommittedPrintedXHistory(printedXState,lastRestart)||!validFrankFormalPlayHistory(printedXState,lastRestart))return false;
  }
  if (!validBeastCustodyForRestore(value as unknown as GameState)) return false;
  if (!validAngraVergState(value as unknown as GameState) || !validBattleLoserSetAsideSkills(value as unknown as GameState)) return false;
  if (!validKireiIntel(value as unknown as GameState) || !validAkashaBaseState(value as unknown as GameState) || !validEffectDefeatState(value as unknown as GameState) || !validParticipantDisputeState(value as unknown as GameState) || !validRocheSacrificeState(value as unknown as GameState) || (value as unknown as GameState).cards.some(c=>c.definitionId===ROCHE_ASCENSION&&validatedParticipantDefeatAssignmentHistory(value as unknown as GameState,c.ownerPlayerId,ROCHE_BETRAYAL,ROCHE_DISPUTE_ABILITY)!==false) || !validTemporaryAttackState(value as unknown as GameState) ||
      !validLogicalDayCycleState(value as unknown as GameState)) return false;
  if (!validateMorganIdealRemovalHistory(value as unknown as GameState)) return false;
  if (!validateMorganAvalonHistory(value as unknown as GameState)) return false;
  if (!validVladDeploymentsForRestore(value as unknown as GameState)) return false;
  const bloodbathRestoreState=value as unknown as GameState;
  const bloodbathWindows=bloodbathRestoreState.abilityRuntime?.responseWindows.filter(isCarmillaBloodbathWindow) ?? [];
  if (new Set(bloodbathWindows.map(window=>window.id)).size!==bloodbathWindows.length ||
      new Set(bloodbathWindows.map(window=>window.controllerId)).size!==bloodbathWindows.length ||
      !bloodbathWindows.every(window=>validCarmillaBloodbathWindow(bloodbathRestoreState,window))) return false;
  const presenceFacts=bloodbathRestoreState.abilityRuntime?.pendingPresenceConcealmentDefeats ?? [];
  for (const fact of presenceFacts.filter(f=>f.bloodbathPowerChange!==undefined)) {
    const powers=committedPresencePowerRows(bloodbathRestoreState,fact.battlefieldId as LocationId);
    if (!powers || !matchesCarmillaPresenceAttackPayment(bloodbathRestoreState,
      presenceFacts.filter(f=>f.resultId===fact.resultId&&f.battlefieldId===fact.battlefieldId),powers)) return false;
  }
  if (!validRoundHandVisibilityState(value as unknown as GameState) || !validReactionArmState(value as unknown as GameState)) return false;
  const restrictedPlays = (value as unknown as GameState).abilityRuntime?.restrictedActionTurnPlayByPlayer;
  if (restrictedPlays !== undefined) {
    if (!isRestoreRecord(restrictedPlays)) return false;
    for (const [pid, entry] of Object.entries(restrictedPlays)) {
      if (!playerIds.has(pid) || !isRestoreRecord(entry) ||
          !Object.keys(entry).every(k => ['round', 'sourceCardId', 'abilityId', 'allowedCardIds'].includes(k)) ||
          entry.round !== (value as unknown as GameState).round.roundNumber ||
          typeof entry.sourceCardId !== 'string' || typeof entry.abilityId !== 'string' ||
          !Array.isArray(entry.allowedCardIds) ||
          new Set(entry.allowedCardIds).size !== entry.allowedCardIds.length ||
          !entry.allowedCardIds.every(cid => typeof cid === 'string' && instanceIds.has(cid))) return false;
      const src = (value as unknown as GameState).cards.find(c => c.instanceId === entry.sourceCardId);
      const ab = src && src.controllerPlayerId === pid
        ? (value as unknown as GameState).abilityRuntime?.pack.cards[src.definitionId]?.abilities.find(a => a.id === entry.abilityId)
        : undefined;
      if (!ab || !ab.effects.some(e => e.type === 'draw_restricted_play_pool')) return false;
    }
  }
  const cardRuntime = (value as unknown as GameState).abilityRuntime!;
  const physicalCards = new Map((value as unknown as GameState).cards.map(card => [card.instanceId, card]));
  const abilitiesFor = (instanceId: string) => cardRuntime.pack.cards[physicalCards.get(instanceId)?.definitionId ?? '']?.abilities ?? [];
  const pendingCloseOrPay = cardRuntime.pendingCloseOrPayChoices;
  if (pendingCloseOrPay !== undefined) {
    if (!isRestoreRecord(pendingCloseOrPay) ||
        typeof pendingCloseOrPay.sourceCardId !== 'string' || !instanceIds.has(pendingCloseOrPay.sourceCardId) ||
        typeof pendingCloseOrPay.abilityId !== 'string' ||
        typeof pendingCloseOrPay.controllerId !== 'string' || !playerIds.has(pendingCloseOrPay.controllerId) ||
        !isRestoreSafeInteger(pendingCloseOrPay.preventManaCost) || pendingCloseOrPay.preventManaCost < 1 ||
        !isRestoreSafeInteger(pendingCloseOrPay.refundManaBonus) || pendingCloseOrPay.refundManaBonus < 0 ||
        !Array.isArray(pendingCloseOrPay.queue) ||
        !pendingCloseOrPay.queue.every(entry => isRestoreRecord(entry) &&
          typeof entry.cardInstanceId === 'string' && instanceIds.has(entry.cardInstanceId) &&
          typeof entry.ownerPlayerId === 'string' && playerIds.has(entry.ownerPlayerId))) {
      return false;
    }
  }
  const pendingColorTokens = cardRuntime.pendingColorTokenAssignments;
  if (pendingColorTokens !== undefined) {
    const activeExtraSituationIds = new Set(Array.isArray(value.extraActiveSituationCardIds) ? (value.extraActiveSituationCardIds as string[]) : []);
    const isValidColorTokenTargetId = (id: string): boolean => {
      if (instanceIds.has(id) || id === COLOR_TOKEN_SITUATION_TARGET || decodeColorTokenEventTarget(id) !== undefined) return true;
      const extraSitId = decodeColorTokenExtraSituationTarget(id);
      return extraSitId !== undefined && activeExtraSituationIds.has(extraSitId);
    };
    if (!isRestoreRecord(pendingColorTokens) ||
        typeof pendingColorTokens.sourceCardId !== 'string' || !instanceIds.has(pendingColorTokens.sourceCardId) ||
        typeof pendingColorTokens.abilityId !== 'string' ||
        typeof pendingColorTokens.controllerId !== 'string' || !playerIds.has(pendingColorTokens.controllerId) ||
        !isRestoreSafeInteger(pendingColorTokens.remainingAssignments, 0) ||
        !isRestoreStringArray(pendingColorTokens.availableAttributes) ||
        !isRestoreStringArray(pendingColorTokens.assignedCardIds) ||
        !pendingColorTokens.assignedCardIds.every(isValidColorTokenTargetId) ||
        (pendingColorTokens.pendingCardId !== undefined && (typeof pendingColorTokens.pendingCardId !== 'string' || !isValidColorTokenTargetId(pendingColorTokens.pendingCardId)))) {
      return false;
    }
  }
  const pendingVolunteerMana = cardRuntime.pendingVolunteerMana;
  if (pendingVolunteerMana !== undefined) {
    if (!isRestoreRecord(pendingVolunteerMana) ||
        typeof pendingVolunteerMana.sourceCardId !== 'string' || !instanceIds.has(pendingVolunteerMana.sourceCardId) ||
        typeof pendingVolunteerMana.abilityId !== 'string' ||
        typeof pendingVolunteerMana.controllerId !== 'string' || !playerIds.has(pendingVolunteerMana.controllerId) ||
        typeof pendingVolunteerMana.targetCardId !== 'string' || !instanceIds.has(pendingVolunteerMana.targetCardId) ||
        !isRestoreSafeInteger(pendingVolunteerMana.totalCost, 0) ||
        pendingVolunteerMana.maxHelperManaPerPlayer !== 1 ||
        !isRestoreSafeInteger(pendingVolunteerMana.helperRewardVp, 0) ||
        !isRestoreStringArray(pendingVolunteerMana.queue) || !pendingVolunteerMana.queue.every(id => playerIds.has(id)) ||
        !isRestoreStringArray(pendingVolunteerMana.pledgedHelpers) || !pendingVolunteerMana.pledgedHelpers.every(id => playerIds.has(id))) {
      return false;
    }
  }
  const shopDecks = cardRuntime.shopDecks;
  if (shopDecks !== undefined) {
    if (!isRestoreRecord(shopDecks)) return false;
    for (const [ownerId, deckState] of Object.entries(shopDecks)) {
      if (!playerIds.has(ownerId) || !isRestoreRecord(deckState) ||
          !isRestoreStringArray(deckState.deck) || !isRestoreStringArray(deckState.discard)) {
        return false;
      }
    }
  }
  const pendingShopAuction = cardRuntime.pendingShopAuction;
  if (pendingShopAuction !== undefined) {
    if (!isRestoreRecord(pendingShopAuction) ||
        typeof pendingShopAuction.sourceCardId !== 'string' || !instanceIds.has(pendingShopAuction.sourceCardId) ||
        typeof pendingShopAuction.abilityId !== 'string' ||
        typeof pendingShopAuction.controllerId !== 'string' || !playerIds.has(pendingShopAuction.controllerId) ||
        !isRestoreStringArray(pendingShopAuction.offeredCardIds) ||
        (pendingShopAuction.selectedCardId !== undefined && typeof pendingShopAuction.selectedCardId !== 'string') ||
        !isRestoreSafeInteger(pendingShopAuction.buyoutVpCost, 1) ||
        (pendingShopAuction.awardZone !== 'skill' && pendingShopAuction.awardZone !== 'hand') ||
        (pendingShopAuction.instantWinCardId !== undefined && typeof pendingShopAuction.instantWinCardId !== 'string') ||
        !['controller_pick', 'instant_win', 'bidder_turn'].includes(String(pendingShopAuction.stage)) ||
        !isRestoreStringArray(pendingShopAuction.queue) || !pendingShopAuction.queue.every(id => playerIds.has(id))) {
      return false;
    }
  }
  const postActBuffs = cardRuntime.postActivationBasicPowerBuffs;
  if (postActBuffs !== undefined) {
    if (!Array.isArray(postActBuffs) || !postActBuffs.every(entry =>
        isRestoreRecord(entry) &&
        isRestoreSafeInteger(entry.round, 1) &&
        typeof entry.controllerId === 'string' && playerIds.has(entry.controllerId) &&
        typeof entry.sourceCardId === 'string' && instanceIds.has(entry.sourceCardId) &&
        typeof entry.abilityId === 'string' &&
        isRestoreSafeInteger(entry.activatedAtSequence, 0) &&
        isRestoreSafeInteger(entry.basicPowerBonus, 1) &&
        isRestoreSafeInteger(entry.sameAttributeTotalPowerBonus, 1) &&
        isRestoreSafeInteger(entry.minSameAttributeAttacks, 2) &&
        (entry.sameAttributeTriggered === undefined || typeof entry.sameAttributeTriggered === 'boolean'))) {
      return false;
    }
  }
  const firstActivationRounds = cardRuntime.firstActivationRoundByCard;
  if (firstActivationRounds !== undefined) {
    if (!isRestoreRecord(firstActivationRounds)) return false;
    const currentRound = (value as unknown as GameState).round.roundNumber;
    for (const [cid, roundVal] of Object.entries(firstActivationRounds)) {
      if (!instanceIds.has(cid) || !isRestoreSafeInteger(roundVal) || roundVal < 1 || roundVal > currentRound ||
          !hasFirstActivationRoundInitializer(cardRuntime.pack.cards[physicalCards.get(cid)?.definitionId ?? ''])) {
        return false;
      }
    }
  }
  for (const [id, count] of Object.entries(cardRuntime.cardPlayCountByInstance ?? {})) {
    const source=physicalCards.get(id);
    // Exact generated shape only here; the typed state's Pillow creation and use receipts are required below.
    const pillow=count===1&&source?.definitionId===SEI_S1&&typeof source.generatedBy==='string'&&id.includes('-'+SEI_S1+'-copy-');
    if (count < 1 || !pillow && !isReinesNamedPhysical(value as unknown as GameState,source) && !abilitiesFor(id).some(ability =>
      isAcceptedPhysicalCardReplayGrowthAbility(ability) || isSourcePlayVpLossAbility(ability) ||
      sourceReplayCostStep(ability) > 0 && Number.isSafeInteger(count * sourceReplayCostStep(ability)))) return false;
  }
  for (const [id, physical] of Object.entries(cardRuntime.cardState)) {
    const firstValueSource = physicalCards.get(id);
    if (physical.active && !physical.faceDown && firstValueSource &&
        firstActivationStoredValueId(cardRuntime.pack.cards[firstValueSource.definitionId]) !== undefined &&
        firstActivationRounds?.[id] === undefined) return false;
    if (physical.reactionMovementBasePowerDoubled && !abilitiesFor(id).some(isAcceptedMovedSourceDoubleAbility)) return false;
    const castle = physical.sourceLocationBasicBasePowerMultiplier;
    if (castle) {
      const source = physicalCards.get(id);
      const abilities = source && cardRuntime.pack.cards[source.definitionId]?.abilities;
      if (!source || castle.controllerId !== source.ownerPlayerId || castle.round !== (value as unknown as GameState).round.roundNumber ||
          !abilities?.some(ability => isAcceptedSourceLocationBasicPowerAbility(ability) &&
            cardRuntime.usedAbilities[`${source.instanceId}:${ability.id}`] === castle.round)) return false;
    }
    if (physical.roundPowerBonus && !abilitiesFor(id).some(ability =>
      ability.id === physical.roundPowerBonus?.sourceAbilityId && (
        isAcceptedPhysicalCardReplayGrowthAbility(ability) ||
        ability.effects.some(effect => effect.type === 'remove_selected_cards_and_accumulate_base_power') ||
        physicalCards.get(id)?.definitionId === 'master.sion.skill.s11' &&
        ability.id === 'sion.s11.berserk' && ability.effects.some(effect=>effect.type==='sion_berserk_remove') &&
        physical.roundPowerBonus!.round <= (value as unknown as GameState).round.roundNumber &&
        [4,8,12].includes(physical.roundPowerBonus!.amount)
      ))) return false;
    const overflow = physical.manaOverflowCloseAfterBattle;
    if (overflow && (overflow.round !== (value as unknown as GameState).round.roundNumber ||
        !abilitiesFor(id).some(ability => ability.id === overflow.sourceAbilityId && isAcceptedSelfManaOverflowPowerCloseAbility(ability)))) return false;
    const replay = physical.returnToDeckAfterBattle;
    if (replay && (physicalCards.get(id)?.ownerPlayerId !== replay.controllerId ||
        !abilitiesFor(replay.sourceCardId).some(ability => ability.id === replay.abilityId && isAcceptedDiscardBasicReplayCounterAbility(ability)))) return false;
  }
  const currentBloodbathReceipts=cardRuntime.events.filter(event=>event.type==='carmilla_bloodbath_paid' &&
    event.details?.round===String(bloodbathRestoreState.round.roundNumber));
  if (new Set(currentBloodbathReceipts.map(event=>event.playerId)).size!==currentBloodbathReceipts.length ||
      !currentBloodbathReceipts.every(event=>isHistoricalCarmillaNurseryPayment(bloodbathRestoreState,event) || (event.playerId &&
        cardRuntime.effectDefeatImmunityRoundByPlayer?.[event.playerId]===bloodbathRestoreState.round.roundNumber &&
        validCarmillaBloodbathReceipt(bloodbathRestoreState,event,event.playerId,bloodbathRestoreState.round.roundNumber)))) return false;
  const validDeploymentBatteryImmunity = (event: typeof cardRuntime.events[number], controllerId: string, round: number) => {
    if (event.type !== 'battle_loss_effects_ignored_this_round' || event.playerId !== controllerId || !event.sourceCardId ||
        !event.abilityId || event.details?.locationId !== 'magic_workshop' ||
        event.details?.round !== String(round) || event.resource !== 'mana' || event.delta !== -2 ||
        typeof event.before !== 'number' || typeof event.after !== 'number' || event.after < 0 || event.before - event.after !== 2 ||
        !event.triggerEventId || !cardRuntime.processedEvents.includes(event.triggerEventId) ||
        cardRuntime.deploymentHistoryThisRound?.round !== round ||
        !cardRuntime.deploymentHistoryThisRound.byPlayer[controllerId]?.includes('magic_workshop')) return false;
    const physical = physicalCards.get(event.sourceCardId);
    const controller = players.find(p => p.id === controllerId);
    return !!physical && !!controller && typeof physical.definitionId === 'string' && physical.ownerPlayerId === controllerId &&
      physical.controllerPlayerId === controllerId && physical.definitionId.startsWith(`${controller.masterCardId}.skill.`) &&
      abilitiesFor(event.sourceCardId).some(a => a.id === event.abilityId && a.kind === 'optional_trigger' &&
        a.effects[0]?.type === 'deployment_battery_choice' && isAcceptedDefinitionDeclarationDeckAbility(a));
  };
  for (const [controllerId, round] of Object.entries(cardRuntime.effectDefeatImmunityRoundByPlayer ?? {})) {
    if (round !== (value as unknown as GameState).round.roundNumber ||
        !cardRuntime.events.some(event => (validCarmillaBloodbathReceipt(bloodbathRestoreState,event,controllerId,round) &&
          !isHistoricalCarmillaNurseryPayment(bloodbathRestoreState,event)) ||
          validDeploymentBatteryImmunity(event,controllerId,round) ||
          event.type === 'paid_effect_defeat_immunity' &&
          event.playerId === controllerId && event.sourceCardId && event.delta === -1 && event.details?.round === String(round) &&
          abilitiesFor(event.sourceCardId).some(ability => ability.id === event.abilityId &&
            ability.effects[0]?.counterKey === event.details?.counterKey && isAcceptedSpendCounterIgnoreBattleLossAbility(ability)))) return false;
  }
  const eventCatalog = isRestoreRecord(pack.eventCatalog) ? pack.eventCatalog : {};
  const indiaIds=optedIndiaRestoreIds(value);
  if(indiaIds===undefined)return false;
  const eventIds = new Set([...eventCardById.keys()].filter(id=>!indiaEventDefinition(id)).concat(Object.keys(eventCatalog),Object.keys(civilizationRuins),indiaIds));
  if (!validStartingAlienProgress(value as unknown as GameState)) return false;
  const lostbeltPile = value.lostbeltEventPile;
  const lostbeltRules = isRestoreRecord(pack.eventRules) ? pack.eventRules : {};
  if (lostbeltPile !== undefined && (!validLostbeltEventPile(lostbeltPile) ||
      !LOSTBELT_EVENT_IDS.every(id => eventIds.has(id) && Object.prototype.hasOwnProperty.call(lostbeltRules, id)))) return false;
  if ((typeof value.currentSituationCardId === 'string' && lostbeltOpeningEventSlots(value.currentSituationCardId) ||
    Array.isArray(value.extraActiveSituationCardIds)&&value.extraActiveSituationCardIds.some(id=>typeof id==='string'&&lostbeltOpeningEventSlots(id))) && !lostbeltPile) return false;
  const eventArrays = ['eventDeck','eventOutsideGame'] as const;
  for (const key of eventArrays) {
    if (value[key] !== undefined && (!isRestoreStringArray(value[key]) || !(value[key] as string[]).every((id) => eventIds.has(id) && !isLostbeltEventId(id)))) return false;
  }
  for (const key of ['situationDeck','situationDiscardPile','burnedSituationCardIds'] as const) {
    if (value[key] !== undefined && !isRestoreStringArray(value[key])) return false;
  }
  if (value.extraActiveSituationCardIds !== undefined) {
    if (!isRestoreStringArray(value.extraActiveSituationCardIds)) return false;
    const extraIds = value.extraActiveSituationCardIds as string[];
    const discardSet = new Set(Array.isArray(value.situationDiscardPile) ? (value.situationDiscardPile as string[]) : []);
    const burnedSet = new Set(Array.isArray(value.burnedSituationCardIds) ? (value.burnedSituationCardIds as string[]) : []);
    const deckSet = new Set(Array.isArray(value.situationDeck) ? (value.situationDeck as string[]) : []);
    if (new Set(extraIds).size !== extraIds.length || extraIds.some(id =>
      !situationById.has(id) || id === value.currentSituationCardId || discardSet.has(id) || burnedSet.has(id) || deckSet.has(id)&&!isPastClimaxScheduleReference(value.situationDeck as string[],id,round.roundNumber as number))) {
      return false;
    }
  }
  if (value.currentSituationCardId !== undefined && typeof value.currentSituationCardId !== 'string') return false;
  if (value.currentSituationModifiers !== undefined && (!Array.isArray(value.currentSituationModifiers) || !value.currentSituationModifiers.every(isRestoreRecord))) return false;
  {
    const extraIds = Array.isArray(value.extraActiveSituationCardIds) ? (value.extraActiveSituationCardIds as string[]) : [];
    const expectedExtraMods = extraIds.flatMap(id => situationById.get(id)?.battleModifiers ?? []);
    if (expectedExtraMods.length > 0 || value.extraSituationModifiers !== undefined) {
      if (!Array.isArray(value.extraSituationModifiers) || !exactRestoreUnknown(expectedExtraMods, value.extraSituationModifiers)) {
        return false;
      }
    }
  }
  if (value.currentSituationColorToken !== undefined && (typeof value.currentSituationColorToken !== 'string' || !isColorTokenReplaceableAttribute(value.currentSituationColorToken))) return false;
  if (value.extraSituationColorTokens !== undefined) {
    if (!isRestoreRecord(value.extraSituationColorTokens)) return false;
    const extraSet = new Set(Array.isArray(value.extraActiveSituationCardIds) ? (value.extraActiveSituationCardIds as string[]) : []);
    for (const [k, v] of Object.entries(value.extraSituationColorTokens)) {
      if (!extraSet.has(k) || typeof v !== 'string' || !isColorTokenReplaceableAttribute(v)) return false;
    }
  }

  if (!value.eventPlacements.every((entry) => isRestoreEventPlacement(entry, locationIds, playerIds, eventIds))) return false;
  const activeLostbeltIds = (value.eventPlacements as Array<{eventCardId:string}>).map(p => p.eventCardId).filter(isLostbeltEventId);
  if (activeLostbeltIds.length && (!validLostbeltEventPile(lostbeltPile) ||
      new Set(activeLostbeltIds).size !== activeLostbeltIds.length || !activeLostbeltIds.every(id => lostbeltPile.drawn.includes(id)))) return false;
  const cardsByInstance = new Map(cards.map((card) => [card.instanceId as string, card] as const));
  const atalantaOrigin = (value.modeState as Record<string,unknown>|undefined)?.atalantaOpeningOrigin;
  const hasAtalantaBoar = cards.some(card=>card.definitionId===ATALANTA_BOAR && card.generatedBy===undefined);
  if (hasAtalantaBoar || atalantaOrigin!==undefined) {
    if (!isRestoreRecord(atalantaOrigin) || !hasExactRestoreKeys(atalantaOrigin,['playerId','cards']) ||
        typeof atalantaOrigin.playerId!=='string' || !playerIds.has(atalantaOrigin.playerId) || !isRestoreRecord(atalantaOrigin.cards)) return false;
    const originPlayerId=atalantaOrigin.playerId;
    const character=runtimeContent.rules.characters[ATALANTA_SERVANT];
    const deck=runtimeContent.rules.decks[ATALANTA_SERVANT];
    if (!character || !deck) return false;
    const expected: Record<string,string>={};
    const copies=new Map<string,number>();
    for (const id of character.cardIds) if (runtimeContent.rules.cards[id]?.initialZone) expected[`${originPlayerId}-${id}`]=id;
    for (const id of deck) {
      const copy=(copies.get(id)??0)+1;
      copies.set(id,copy);
      expected[nativeStarterDeckMemberId(originPlayerId,id,copy)]=id;
    }
    if (!exactRestoreUnknown(expected,atalantaOrigin.cards) ||
        !Object.keys(expected).every(id=>cardsByInstance.has(id)) ||
        cardsByInstance.get(`${originPlayerId}-${ATALANTA_BOAR}`)?.definitionId!==ATALANTA_BOAR) return false;
  }
  const meltOrigin = (value.modeState as Record<string,unknown>|undefined)?.meltOpeningOrigin;
  if (meltOrigin!==undefined) {
    if (!isRestoreRecord(meltOrigin) || !hasExactRestoreKeys(meltOrigin,['playerId','cards']) ||
        typeof meltOrigin.playerId!=='string' || !playerIds.has(meltOrigin.playerId) || !isRestoreRecord(meltOrigin.cards)) return false;
    const originPlayerId=meltOrigin.playerId;
    const character=runtimeContent.rules.characters['servant.meltryllis'];
    const deck=runtimeContent.rules.decks['servant.meltryllis'];
    if (!character || !deck) return false;
    const expected: Record<string,string>={};
    const copies=new Map<string,number>();
    for (const id of character.cardIds) if (runtimeContent.rules.cards[id]?.initialZone) expected[`${originPlayerId}-${id}`]=id;
    for (const id of deck) {
      const copy=(copies.get(id)??0)+1;
      copies.set(id,copy);
      expected[nativeStarterDeckMemberId(originPlayerId,id,copy)]=id;
    }
    if (!exactRestoreUnknown(expected,meltOrigin.cards) ||
        !Object.keys(expected).every(id=>cardsByInstance.has(id)) ) return false;
  }
  const restoredEventPlacements = value.eventPlacements as Array<Record<string, unknown>>;
  if (Array.isArray(abilityRuntime.roundPlayBonuses) && abilityRuntime.roundPlayBonuses.some(entry =>
      !playerIds.has(entry.beneficiaryId))) return false;
  if (!isRestoreAbilityRuntimeReferences(abilityRuntime, value.round.roundNumber, playerIds, locationIds, cardsByInstance, pack, restoredEventPlacements)) return false;
  if (value.eventDiscardPile !== undefined && (!Array.isArray(value.eventDiscardPile) ||
      !value.eventDiscardPile.every((entry) => isRestoreEventPlacement(entry, locationIds, playerIds, eventIds, true)))) return false;
  if (value.battleDeclarations !== undefined && (!Array.isArray(value.battleDeclarations) || !value.battleDeclarations.every((entry) =>
      isRestoreRecord(entry) && typeof entry.battlefieldId === 'string' && locationIds.has(entry.battlefieldId)))) return false;
  if (value.battleSkillEffects !== undefined && (!Array.isArray(value.battleSkillEffects) || !value.battleSkillEffects.every((entry) =>
      isRestoreRecord(entry) && typeof entry.sourceCardDefinitionId === 'string' && Object.prototype.hasOwnProperty.call(definitions, entry.sourceCardDefinitionId) &&
      typeof entry.ownerPlayerId === 'string' && playerIds.has(entry.ownerPlayerId) && typeof entry.skillId === 'string' &&
      (entry.combatModifiers === undefined || (Array.isArray(entry.combatModifiers) && entry.combatModifiers.every(isRestoreRecord)))))) return false;
  if (!value.battleResults.every((entry) => isRestoreBattleResult(entry, locationIds, playerIds))) return false;
  if (value.contentRuntime !== undefined && !isRestoreContentRuntime(value.contentRuntime, locationIds, eventIds)) return false;
  if (value.scoringBreakdown !== undefined && !isRestoreScoringBreakdown(value.scoringBreakdown, playerIds)) return false;
  if (value.ruleOverrides !== undefined && !isRestoreRuleOverrides(value.ruleOverrides, playerIds, locationIds)) return false;
  if (!value.effectStack.every((entry) => isRestoreEffectStackItem(entry, playerIds))) return false;
  const restoredState = value as unknown as GameState;
  const membershipOpening = (restoredState as GameState & {modeState?:Record<string,unknown>}).modeState?.roundOpening;
  const unfinishedMembershipOpening = !membershipOpening
    ? pendingMandatoryOpeningChoice(restoredState) !== undefined
    : isRestoreRecord(membershipOpening) && membershipOpening.drawCursor === 0 && membershipOpening.nextEvent === 0 &&
      !!(restoredState.abilityRuntime?.pendingDecision || restoredState.abilityRuntime?.responseWindows.length ||
        restoredState.abilityRuntime?.hostRequests.length);
  if (!validateOpeningDeckMembership(restoredState,unfinishedMembershipOpening) || !validArtoiraRevisedOpening(restoredState) || !validMuramasaPairHistory(restoredState)) return false;
  if (!validSionMoonRestartForRestore(restoredState) || !validSionClassExTrainingForRestore(restoredState)) return false;
  try {
    normalizeTerrainState({
      map: restoredState.map,
      players: restoredState.players,
      modeState: value.modeState && typeof value.modeState === 'object' ? { ...(value.modeState as Record<string, unknown>) } : undefined,
    } as unknown as GameState);
  } catch { return false; }
  const actionTurns = (value.modeState as Record<string, unknown> | undefined)?.actionTurns;
  if (actionTurns !== undefined) {
    if (!isRestoreRecord(actionTurns) || actionTurns.version !== 1 || !isRestoreSafeInteger(actionTurns.round, 1) ||
        (actionTurns.round as number) > (round.roundNumber as number) || !isRestoreRecord(actionTurns.byPlayer) ||
        !Object.keys(actionTurns).every(key => ['version', 'round', 'byPlayer'].includes(key)) ||
        !Object.entries(actionTurns.byPlayer).every(([id, progress]) => playerIds.has(id) && isRestoreRecord(progress) &&
          ['pending', 'moved', 'skipped'].includes(progress.movement as string) && ['pending', 'complete'].includes(progress.regularPlay as string) &&
          !(progress.movement === 'pending' && progress.regularPlay === 'complete') &&
          Object.keys(progress).length === 2 && Object.keys(progress).every(key => ['movement', 'regularPlay'].includes(key)))) return false;
  }
  const reveal = matchReveal(restoredState);
  const mode = value.modeState as Record<string, unknown> | undefined;
  const preparationUpkeepRound = mode?.preparationUpkeepRound;
  if (preparationUpkeepRound !== undefined &&
      (preparationUpkeepRound !== restoredState.round.roundNumber || restoredState.round.activePhase !== 'round_start')) return false;
  const opening = mode?.roundOpening;
  if (opening !== undefined) {
    const openingSchedule = fullRoundEventSchedule(restoredState);
    if (!isRestoreRecord(opening) || !isRestoreSafeInteger(opening.nextEvent) ||
        opening.nextEvent > Math.max(8, openingSchedule.length) || restoredState.round.activePhase !== 'round_start') return false;
    if (opening.drawCursor === undefined) {
      const expansion=restoredState.abilityRuntime?.pendingDecision;
      const preDraw=expansion?.target.id===PRE_DRAW_EXPANSION && opening.nextEvent===0 &&
        isCanonicalGenericPendingDecisionForRestore(restoredState,expansion);
      const ashwatthamaExtra = expansion?.target.id === ASHWATTHAMA_EXTRA_SITUATION_TARGET && opening.nextEvent === 0 &&
        isCanonicalGenericPendingDecisionForRestore(restoredState, expansion);
      const raniSituation=expansion?.target.id===RANI_SITUATION_TARGET&&opening.nextEvent===0&&validRaniSituationDecision(restoredState,expansion);
      const raniSlot=openingSchedule[opening.nextEvent];
      const raniEvent=expansion?.target.id===RANI_EVENT_TARGET&&!!raniSlot&&!raniSlot.dedicatedLostbelt&&validRaniEventDecision(restoredState,expansion)&&
        raniEventOfferMatchesSlot(restoredState,opening.nextEvent,raniSlot.locationId,raniSlot.visibility);
      if (!reveal && !preDraw && !ashwatthamaExtra && !raniSituation && !raniEvent) {
        // Placement may already be public while its own reaction (e.g. Challenge)
        // is waiting or has just settled. No Chaldeas replacement is needed here.
        const priorSlot = openingSchedule[opening.nextEvent - 1];
        if (priorSlot?.visibility !== 'public' || !restoredState.eventPlacements.some(placement =>
          placement.locationId === priorSlot.locationId && placement.visibility.scope === 'public' &&
          placement.publicRevealId?.startsWith('public-event-reveal:' + round.roundNumber + '-') &&
          (restoredState.abilityRuntime?.processedEvents.includes(placement.publicRevealId) ||
            restoredState.abilityRuntime?.responseWindows.some(window => window.opens===WHITEOUT_RESPONSE &&
              whiteoutWindowSource(restoredState,window)?.placement===placement)))) return false;
      }
    } else {
      const cursor=Number(opening.drawCursor);
      if(!isRestoreSafeInteger(opening.drawCursor,1)||
        cursor>restoredState.players.filter(p=>p.status==='active').length*2||opening.nextEvent!==0||reveal)return false;
      const drawWindow=restoredState.abilityRuntime?.responseWindows.some(w=>isKaynethVolumenDrawWindow(w)&&
        validKaynethVolumenWindow(restoredState,w,false,cursor));
      if(!drawWindow&&restoredState.abilityRuntime?.pendingDecision?.interaction?.kind!=='automatic_recycle_keep_v1')return false;
    }
  }
  if (reveal !== undefined) {
    if (!isRestoreRecord(reveal) || reveal.round !== restoredState.round.roundNumber ||
        typeof reveal.eventId !== 'string' || !playerIds.has(reveal.controllerId) || !instanceIds.has(reveal.sourceId) ||
        reveal.chosenId !== reveal.originalId || typeof reveal.originalId !== 'string' || typeof reveal.bottomId !== 'string') return false;
    if (reveal.kind === 'situation') {
      if (!opening || !situationById.has(reveal.originalId) || !situationById.has(reveal.bottomId)) return false;
    } else if (reveal.kind === 'event') {
      if (!locationIds.has(reveal.locationId) || !eventIds.has(reveal.originalId) || !!civilizationRuin(reveal.originalId) ||
          !eventIds.has(reveal.bottomId) || !!civilizationRuin(reveal.bottomId)) return false;
      if (reveal.placementIndex === undefined) {
        if (!opening) return false;
      } else if (!isRestoreSafeInteger(reveal.placementIndex) || opening || restoredState.round.activePhase !== 'action' ||
          restoredState.eventPlacements[reveal.placementIndex]?.eventCardId !== reveal.originalId ||
          restoredState.eventPlacements[reveal.placementIndex]?.locationId !== reveal.locationId ||
          restoredState.eventPlacements[reveal.placementIndex]?.visibility.scope !== 'hidden_until_trigger') return false;
    } else return false;
    const window = restoredState.abilityRuntime?.responseWindows.find(candidate => candidate.event.id === reveal.eventId);
    if (!window || window.controllerId !== reveal.controllerId || window.event.type !== CHALDEAS_REVEAL ||
        window.event.revealedId !== reveal.originalId || window.event.revealedKind !== reveal.kind ||
        !window.choices.some(choice => choice.cardInstanceId === reveal.sourceId && choice.abilityId === CHALDEAS_SWAP)) return false;
  }
  const volumenWindows=restoredState.abilityRuntime?.responseWindows.filter(isKaynethVolumenDrawWindow)??[];
  if(new Set(volumenWindows.map(w=>w.id)).size!==volumenWindows.length||
      volumenWindows.some(w=>!validKaynethVolumenWindow(restoredState,w,false,kaynethCurrentOpeningCursor(restoredState))))return false;
  if (!validShiftedRefillState(restoredState)||!validJuliusStealthForRestore(restoredState)||!validJuliusAgingForRestore(restoredState)||!validSeiPillowHistory(restoredState)||!validSeiBasicHistory(restoredState)||!validSeiFullMoonHistory(restoredState)||!validSeiStoredValues(restoredState)||!validSeiSpringChoices(restoredState)||!validMoriartyModeStateForRestore(restoredState,moriartyPenHasPrintedPower)) return false;
  if(!validRaniHistoryForRestore(restoredState))return false;
  if (!validateManaLossPowerObligationsForRestore(restoredState)) return false;
  if (!isDeferredAbilityRuntimeProvenanceValidForRestore(restoredState) || !isCanonicalBattleStartQueueForRestore(restoredState) || !isCanonicalPostScoringCursorForRestore(restoredState) || !validSionAetherForRestore(restoredState)) return false;
  if (!isCanonicalAfterPlayBatchQueue(restoredState) || !isCanonicalCurseGuardResume(restoredState) || !isCanonicalCurseGuardPlayQueue(restoredState) ||
      !isCanonicalCurseGuardParentContinuation(restoredState)) return false;
  if (restoredState.abilityRuntime?.pendingDecision &&
      !(deferCurrentHelm && isMordredHelmOffer(restoredState.abilityRuntime.pendingDecision)) &&
      !isCanonicalGenericPendingDecisionForRestore(restoredState, restoredState.abilityRuntime.pendingDecision)) return false;
  return true;
}

function isRestoreLogEntry(value: unknown): value is MatchSessionLogEntry {
  if (!isRestoreRecord(value) || typeof value.id !== 'string' || !Number.isSafeInteger(value.round) ||
      (value.round as number) < 1 || typeof value.phase !== 'string' || !validReplayPhases.has(value.phase) ||
      typeof value.type !== 'string' || typeof value.message !== 'string') return false;
  if (value.playerId !== undefined && typeof value.playerId !== 'string') return false;
  return value.payload === undefined || isRestoreRecord(value.payload);
}

function isRestoreRejection(value: unknown): value is NonNullable<DispatchResult['rejection']> {
  return isRestoreRecord(value) && typeof value.code === 'string' && typeof value.message === 'string' &&
    (value.allowedOperations === undefined || Array.isArray(value.allowedOperations));
}

function exactRestoreUnknown(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((entry, index) => exactRestoreUnknown(entry, right[index]));
  }
  if (left && right && typeof left === 'object' && typeof right === 'object') {
    const leftRecord = left as Record<string, unknown>;
    const rightRecord = right as Record<string, unknown>;
    const leftKeys = Object.keys(leftRecord).sort();
    const rightKeys = Object.keys(rightRecord).sort();
    return leftKeys.length === rightKeys.length && leftKeys.every((key, index) =>
      key === rightKeys[index] && exactRestoreUnknown(leftRecord[key], rightRecord[key]));
  }
  return Object.is(left, right);
}

function restoreBattleLoserIds(battle: GameState['battleResults'][number]): string[] {
  const suppressed = new Set(battle.lossEffectSuppressedPlayerIds ?? []);
  if ((battle.participantBreakdowns?.length ?? 0) > 0) {
    return battle.participantBreakdowns
      .map((participant) => participant.playerId)
      .filter((playerId) => !battle.winnerPlayerIds.includes(playerId) && !suppressed.has(playerId));
  }
  return [];
}

function stableRestoreUnique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function isRestoreDelayedActivationProvenance(
  state: GameState,
  battleHistory: GameState['battleResults'],
  logs: MatchSessionLogEntry[],
): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime) return true;
  const delayed = runtime.pendingDelayedActivations ?? [];
  const seen = new Set<string>();
  for (const entry of delayed) {
    const key = `${entry.sourceCardId}:${entry.abilityId}:${entry.round}`;
    if (seen.has(key) || entry.round !== state.round.roundNumber || !runtime.processedEvents.includes(entry.triggerEventId)) return false;
    seen.add(key);

    const dispatchedIndex = logs.findIndex((log) =>
      log.type === 'battle_first_loss_event_dispatched' && log.round === entry.round && log.message === entry.triggerEventId);
    if (dispatchedIndex < 0) return false;
    const dispatched = logs[dispatchedIndex]!;
    if (!isRestoreRecord(dispatched.payload)) return false;
    const phaseId = dispatched.payload.battlePhaseResolutionId;
    const battleId = dispatched.payload.battleId;
    const resultId = dispatched.payload.resultId;
    const battlefieldId = dispatched.payload.battlefieldId;
    const playerId = dispatched.payload.playerId;
    if (phaseId !== `battle-phase:${entry.round}` || typeof battleId !== 'string' || typeof resultId !== 'string' ||
        typeof battlefieldId !== 'string' || playerId !== entry.controllerId ||
        resultId !== `${battleId}:result` || entry.triggerEventId !== `${resultId}:first-loss:${entry.controllerId}`) return false;

    const battlePrefix = `${phaseId}:battle:${battlefieldId}:`;
    if (!battleId.startsWith(battlePrefix)) return false;
    const ordinalText = battleId.slice(battlePrefix.length);
    if (!/^[1-9]\d*$/.test(ordinalText)) return false;
    const ordinal = Number(ordinalText);
    if (!Number.isSafeInteger(ordinal) || ordinal > battleHistory.length) return false;
    const battle = battleHistory[ordinal - 1];
    if (!battle || battle.battlefieldId !== battlefieldId || !restoreBattleLoserIds(battle).includes(entry.controllerId)) return false;
    if (battleHistory.slice(0, ordinal - 1).some((priorBattle) => restoreBattleLoserIds(priorBattle).includes(entry.controllerId))) return false;

    const barrierIndex = logs.findIndex((log) =>
      log.type === 'battle_post_scoring_barrier_open' && log.round === entry.round && log.message === phaseId &&
      isRestoreRecord(log.payload) && log.payload.battlePhaseResolutionId === phaseId &&
      Array.isArray(log.payload.resultIds) && log.payload.resultIds.includes(resultId) &&
      Array.isArray(log.payload.scoredBattlefieldIds) && log.payload.scoredBattlefieldIds.includes(battlefieldId));
    if (barrierIndex < 0 || barrierIndex >= dispatchedIndex) return false;
  }
  return true;
}

/** A scored log witnesses committed results; provisional resolver logs may remain
 * after Nursery restarts the same round before scoring. Only use the provisional
 * tail for still-unscored state.battleResults, never as historical ordinal evidence.
 * recordBoardAwards projects only its existing allowlisted public facts. */
function validEventPoolBattleReceiptHistory(state:GameState,history:GameState['battleResults']):boolean{
  const scored=state.log.filter(entry=>entry.type==='battle_scored'&&Array.isArray(entry.payload?.winnerPlayerIds));
  const resolved=state.log.filter(entry=>entry.type==='battle_resolved'&&Array.isArray(entry.payload?.winnerPlayerIds));
  const proofs=state.abilityRuntime?.trustedBattleResultSnapshots??{};
  const match=(battle:GameState['battleResults'][number],log:GameState['log'][number]|undefined,ordinal:number,committed:boolean):boolean=>{
    const value=log?.payload?.battleEventEffectiveVp;
    const round=log?.payload?.eventPoolRound;
    if(battle.battleEventEffectiveVp===undefined&&value===undefined&&round===undefined)return true;
    if(!log||!Number.isSafeInteger(value)||Number(value)<0||!Number.isSafeInteger(round)||Number(round)<1||
       Number(round)>state.round.roundNumber||value!==battle.battleEventEffectiveVp||
       (committed?log.message!=='scored:'+battle.battlefieldId:
        !['battlefield:'+battle.battlefieldId,'return_silence:'+battle.battlefieldId].includes(log.message)))return false;
    const resultId='battle-phase:'+round+':battle:'+battle.battlefieldId+':'+ordinal+':result';
    const proof=proofs[resultId];
    if(proof&&proof.battleEventEffectiveVp!==value)return false;
    if(state.abilityRuntime?.processedEvents.includes(resultId)&&!proof)return false;
    return true;
  };
  if(history.some((battle,i)=>!match(battle,scored[i],i+1,true)))return false;
  const pending=state.battleResults;
  if(pending.length){
    const start=resolved.length-pending.length;
    if(pending.some((battle,i)=>!match(battle,resolved[start+i],history.length+i+1,false)))return false;
  }
  return true;
}

function isRestoreDeferredBattleProvenance(
  state: GameState,
  battleHistory: GameState['battleResults'],
  logs: MatchSessionLogEntry[],
): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime) return true;
  if (!validJuliusDeploymentLogForRestore(state,logs)||!isRestoreDelayedActivationProvenance(state, battleHistory, logs)||!validJudgmentRestoreReceipts(state)||!isCanonicalPostScoringCursorForRestore(state)||
      !validEventPoolBattleReceiptHistory(state,battleHistory)) return false;
  // An Outer God Life terminal receipt is an actual Session terminal result,
  // not merely a correctly spelled processed event. During a true paused
  // serial terminal, the canonical pending terminal checks below are the
  // authority; a completed terminal requires its existing Session log.
  for (const receipt of runtime.events.filter(e=>e.type==='outer_god_life_return_settled')) {
    const phaseId=receipt.battlePhaseResolutionId, terminalId=receipt.triggerEventId;
    const pending=runtime.pendingBattleTerminalEvent;
    if (receipt.roundNumber===state.round.roundNumber && pending && pending.id===terminalId &&
        pending.battlePhaseResolutionId===phaseId && runtime.pendingPostScoringCursor?.rootId===terminalId) continue;
    const matching=logs.filter(log=>log.type==='battle_terminal_event_dispatched' &&
      log.round===receipt.roundNumber && log.message===terminalId && log.payload?.battlePhaseResolutionId===phaseId);
    if (matching.length!==1) return false;
    const payload=matching[0]!.payload!;
    const ids=payload.battleIds, results=payload.resultIds, scores=payload.scoringReceiptIds;
    if (!phaseId || !isRestoreStringArray(ids) || !isRestoreStringArray(results) || !isRestoreStringArray(scores) ||
        ids.length!==results.length || ids.length!==scores.length) return false;
    let previous=0;
    for (let i=0;i<ids.length;i++) {
      const prefix=phaseId+':battle:', id=ids[i]!;
      if (!id.startsWith(prefix)) return false;
      const last=id.lastIndexOf(':'), field=id.slice(prefix.length,last), ordinal=Number(id.slice(last+1));
      if (!Number.isSafeInteger(ordinal)||ordinal<1||(previous!==0&&ordinal!==previous+1) ||
          battleHistory[ordinal-1]?.battlefieldId!==field || results[i]!==id+':result'||scores[i]!==phaseId+':score:'+field) return false;
      previous=ordinal;
    }
  }
  // Roman identity is permanent, but each grant must correspond to the exact historical
  // result that the original S2 controller won and the recipient actually lost.
  if(!validRomulusLedger(state))return false;
  const romulusRows = (state as unknown as {activeStatuses?:unknown[]}).activeStatuses??[];
  const romanTargets = new Set<string>();
  for(const value of romulusRows) {
    if(!isRestoreRecord(value)||value.id!==ROMULUS_ROME)continue;
    if(!validRomulusStatusRow(state,value)||romanTargets.has(String(value.targetPlayerId))) return false;
    romanTargets.add(String(value.targetPlayerId));
    const event=String(value.sourceEventId),suffix=':result:win:'+String(value.sourceControllerId);
    const prefix='battle-phase:'+String(value.appliedRound)+':battle:';
    if(!event.startsWith(prefix)||!event.endsWith(suffix)) return false;
    const body=event.slice(prefix.length,-suffix.length), split=body.lastIndexOf(':');
    const field=body.slice(0,split),ordinalText=body.slice(split+1);
    if(split<=0||!/^[1-9]\d*$/.test(ordinalText))return false;
    const ordinal=Number(ordinalText),battle=Number.isSafeInteger(ordinal)?battleHistory[ordinal-1]:undefined;
    const resultId=event.slice(0,-(':win:'+String(value.sourceControllerId)).length);
    const completed=logs.some(log=>log.type==='battle_result_event_dispatched'&&log.round===value.appliedRound&&
      log.message===resultId&&log.payload?.resultId===resultId);
    // The canonical serial root is not logged as dispatched until its last
    // child settles. A grant already executed by its win child stays valid in
    // that exact pending root, whose cursor and queue are validated here too.
    const pendingGrant=value.appliedRound===state.round.roundNumber&&
      runtime.pendingPostScoringCursor?.rootId===resultId&&
      runtime.pendingPostBattleEvents?.[0]?.type==='after_battle_result_determined'&&
      runtime.pendingPostBattleEvents[0].id===resultId&&runtime.processedEvents.includes(event);
    if(!battle||battle.battlefieldId!==field||!battle.winnerPlayerIds.includes(String(value.sourceControllerId))||
        !restoreBattleLoserIds(battle).includes(String(value.targetPlayerId))||(!completed&&!pendingGrant))return false;
  }

  // Restore provenance is read-only: adding an empty modeState would change the signed lineage.
  const storedMode = (state as GameState & { modeState?: Record<string,unknown> }).modeState;
  if (storedMode?.saberExcaliburVictory !== undefined) {
    const victory = readSaberExcaliburVictory(state);
    if (!victory) return false;
    const prefix = `battle-phase:11:battle:${victory.battlefieldId}:`;
    if (!victory.resultId.startsWith(prefix) || !victory.resultId.endsWith(':result')) return false;
    const ordinalText = victory.resultId.slice(prefix.length, -':result'.length);
    if (!/^[1-9]\d*$/.test(ordinalText)) return false;
    const ordinal = Number(ordinalText);
    const actual = Number.isSafeInteger(ordinal) ? battleHistory[ordinal - 1] : undefined;
    if (!actual || actual.battlefieldId !== victory.battlefieldId || !actual.winnerPlayerIds.includes(victory.playerId) ||
        !logs.some(log => log.type === 'battle_result_event_dispatched' && log.round === 11 &&
          log.message === victory.resultId && log.payload?.resultId === victory.resultId)) return false;
  }
  if (storedMode?.lionkingRhongomyniadVictory !== undefined) {
    const victory = readLionKingRhongomyniadVictory(state);
    if (!victory || victory.round < 1 || victory.round > state.round.roundNumber) return false;
    const recordedVp = runtime.structuredPlayerFlagsByPlayer?.[victory.playerId]?.lionking_removed_event_vp;
    if (recordedVp !== victory.totalRemovedVp || victory.totalRemovedVp <= 12) return false;
    const m = new RegExp(`^battle-phase:${victory.round}:battle:([a-z0-9_]+):([1-9]\\d*):result$`).exec(victory.resultId);
    if (!m) return false;
    const battlefieldId = m[1]!;
    const ordinal = Number(m[2]!);
    const actual = Number.isSafeInteger(ordinal) ? battleHistory[ordinal - 1] : undefined;
    if (!actual || actual.battlefieldId !== battlefieldId || !actual.winnerPlayerIds.includes(victory.playerId)) return false;
    if (!logs.some(log => log.type === 'battle_result_event_dispatched' && log.round === victory.round &&
        log.message === victory.resultId && log.payload?.resultId === victory.resultId)) return false;
  }
  if (runtime.structuredPlayerFlagsByPlayer) {
    for (const [playerId, bag] of Object.entries(runtime.structuredPlayerFlagsByPlayer)) {
      const recordedPower = bag?.[MANDRICARDO_REMOVED_POWER_FLAG];
      if (recordedPower === undefined) continue;
      if (!Number.isSafeInteger(recordedPower) || recordedPower < 0) return false;
      const ownsWoodSword = state.cards.some(c =>
        c.ownerPlayerId === playerId && c.definitionId === MANDRICARDO_WOOD_SWORD_CARD,
      );
      if (!ownsWoodSword) return false;
      const hasMatchingReceipt = logs.some(log =>
        log.type === MANDRICARDO_SETTLED_LOG_TYPE &&
        log.payload?.playerId === playerId &&
        log.payload?.settledPower === recordedPower,
      );
      if (!hasMatchingReceipt) return false;
    }
  }
  if (runtime.battleTerminalRefundEventId !== undefined) {
    const terminalId = `battle-phase:${state.round.roundNumber}:after_battle_ended`;
    if (runtime.battleTerminalRefundEventId !== terminalId || !runtime.processedEvents.includes(terminalId) ||
        !logs.some(entry => entry.type === 'battle_terminal_event_dispatched' && entry.message === terminalId)) return false;
  }
  const refundContexts = [...(runtime.pendingBattlePaidCostRefunds ?? [])];
  const decision = runtime.pendingDecision;
  if (decision?.remainingEffects.some(effect => effect.type === 'gain_mana_equal_selected_card_paid_cost' || effect.type === 'recycle_active_basic_for_printed_cost_mana')) {
    refundContexts.push(decision.context);
  }
  const refundSources = new Set<string>();
  for (const context of refundContexts) {
    const event = context.event;
    const source = state.cards.find(card => card.instanceId === context.sourceCardId);
    const ability = source && runtime.pack.cards[source.definitionId]?.abilities.find(entry => entry.id === context.abilityId);
    if (!runtime.battleTerminalRefundEventId || event?.id !== runtime.battleTerminalRefundEventId ||
        event.type !== 'after_battle_ended' || event.battlePhaseResolutionId !== `battle-phase:${state.round.roundNumber}` ||
        !source || source.controllerPlayerId !== context.controllerId || source.ownerPlayerId !== context.controllerId ||
        !ability || (!isAcceptedBattlePaidCostRefundAbility(ability) && !isAcceptedOriginStillnessPrintedCostAbility(ability)) ||
        (isAcceptedOriginStillnessPrintedCostAbility(ability) ?
          source.zone !== 'skill' || (decision?.context === context && source.visibility.scope !== 'public') :
          runtime.cardState[source.instanceId]?.revealedByFaceUpPlay !== true) || refundSources.has(source.instanceId)) return false;
    refundSources.add(source.instanceId);
    if (!event.battleOutcomes || event.battleOutcomes.some((outcome, index) => {
      const prefix = `${event.battlePhaseResolutionId}:battle:${outcome.battlefieldId}:`;
      const battleId = event.battleIds?.[index];
      if (!battleId?.startsWith(prefix)) return true;
      const ordinal = Number(battleId.slice(prefix.length));
      if (!Number.isSafeInteger(ordinal) || ordinal < 1) return true;
      const actual = battleHistory[ordinal - 1];
      if (!actual || actual.battlefieldId !== outcome.battlefieldId) return true;
      const participants = actual.participantBreakdowns?.map(entry => entry.playerId) ??
        [...new Set([...actual.winnerPlayerIds, ...restoreBattleLoserIds(actual)])];
      return !outcome.participantPlayerIds || new Set(outcome.participantPlayerIds).size !== participants.length ||
        !participants.every(id => outcome.participantPlayerIds!.includes(id));
    })) return false;
  }
  const pending = runtime.pendingPostBattleEvents ?? [];
  const terminal = runtime.pendingBattleTerminalEvent;
  if (!terminal) return pending.length === 0;
  if (terminal.type !== 'after_battle_ended' || typeof terminal.battlePhaseResolutionId !== 'string' ||
      !Array.isArray(terminal.battleIds) || !Array.isArray(terminal.resultIds) || !Array.isArray(terminal.scoringReceiptIds) ||
      !Array.isArray(terminal.battleParticipantIds) || !Array.isArray(terminal.battleOutcomes) ||
      (runtime.processedEvents.includes(terminal.id) && runtime.pendingPostScoringCursor?.rootId!==terminal.id)) return false;

  const phaseId = `battle-phase:${state.round.roundNumber}`;
  if (terminal.battlePhaseResolutionId !== phaseId || terminal.id !== `${phaseId}:after_battle_ended` ||
      terminal.battleIds.length !== terminal.resultIds.length || terminal.battleIds.length !== terminal.scoringReceiptIds.length ||
      terminal.battleIds.length !== terminal.battleOutcomes.length) return false;

  const canonicalQueue: AbilityEvent[] = [];
  const terminalParticipantIds: string[] = [];
  let firstOrdinal: number | undefined;
  let priorOrdinal = 0;
  const battlefieldIds: string[] = [];
  for (let index = 0; index < terminal.battleIds.length; index += 1) {
    const battleId = terminal.battleIds[index]!;
    const resultId = terminal.resultIds[index]!;
    const receiptId = terminal.scoringReceiptIds[index]!;
    const outcome = terminal.battleOutcomes[index]!;
    const battlefieldId = outcome.battlefieldId;
    if (typeof battlefieldId !== 'string') return false;
    const prefix = `${phaseId}:battle:${battlefieldId}:`;
    if (!battleId.startsWith(prefix)) return false;
    const ordinalText = battleId.slice(prefix.length);
    if (!/^[1-9]\d*$/.test(ordinalText)) return false;
    const ordinal = Number(ordinalText);
    if (!Number.isSafeInteger(ordinal) || ordinal > battleHistory.length || (priorOrdinal !== 0 && ordinal !== priorOrdinal + 1)) return false;
    firstOrdinal ??= ordinal;
    priorOrdinal = ordinal;
    const battle = battleHistory[ordinal - 1];
    if (!battle || battle.battlefieldId !== battlefieldId || resultId !== `${battleId}:result` ||
        receiptId !== `${phaseId}:score:${battlefieldId}`) return false;
    battlefieldIds.push(battlefieldId);

    const loserIds = restoreBattleLoserIds(battle);
    const participants = stableRestoreUnique([...battle.winnerPlayerIds, ...loserIds]);
    const participantBreakdownIds = battle.participantBreakdowns?.map((participant) => participant.playerId) ?? [];
    const terminalParticipants = participantBreakdownIds.length ? participantBreakdownIds : participants;
    terminalParticipantIds.push(...terminalParticipants);
    const expectedOutcome = {
      battlefieldId,
      participantPlayerIds: stableRestoreUnique(terminalParticipants),
      winnerPlayerIds: stableRestoreUnique(battle.winnerPlayerIds),
      ...(battle.strongerMatchingAttackWinnerIds ? { strongerMatchingAttackWinnerIds: battle.strongerMatchingAttackWinnerIds } : {}),
    };
    if (!exactRestoreUnknown(outcome, expectedOutcome)) return false;

    const resultEvent: AbilityEvent = {
      id: resultId,
      type: 'after_battle_result_determined',
      battlePhaseResolutionId: phaseId,
      battleId,
      resultId,
      battleParticipantIds: participants,
      battleParticipantPowers: Object.fromEntries((battle.participantBreakdowns ?? [])
        .filter((participant) => participants.includes(participant.playerId))
        .map((participant) => [participant.playerId, participant.effectivePower])),
      ...fullBattleComparisonFacts(runtime,battle),
      ...(battle.battleEventPrintedVp ? { battleEventPrintedVp: [...battle.battleEventPrintedVp] } : {}),
      ...(battle.battleEventEffectiveVp!==undefined?{battleEventEffectiveVp:battle.battleEventEffectiveVp}:{}),
      battlefieldId,
      battleResult: { winners: [...battle.winnerPlayerIds], loserIds },
    };
    if(runtime.processedEvents.includes(resultId) &&
       runtime.trustedBattleResultSnapshots?.[resultId]?.battleEventEffectiveVp!==battle.battleEventEffectiveVp)return false;
    if(hasJudgmentComparison(runtime)&&runtime.processedEvents.includes(resultId)){
      const proof=runtime.trustedBattleResultSnapshots?.[resultId];
      if(!proof||proof.battleId!==battleId||proof.battlefieldId!==battlefieldId||proof.battlePhaseResolutionId!==phaseId||
        !exactRestoreUnknown(proof.battleComparedPowers,resultEvent.battleComparedPowers))return false;
    }
    canonicalQueue.push(resultEvent);
    for (const playerId of loserIds) {
      const priorLosses = battleHistory.slice(0, ordinal - 1)
        .filter((priorBattle) => restoreBattleLoserIds(priorBattle).includes(playerId)).length;
      if (priorLosses !== 0) continue;
      canonicalQueue.push({
        id: `${resultId}:first-loss:${playerId}`,
        type: 'after_controller_first_loses_battle',
        battlePhaseResolutionId: phaseId,
        battleId,
        resultId,
        battleParticipantIds: participants,
        playerId,
        battlefieldId,
        lossOrdinal: 1,
      });
    }
  }

  if (terminal.battleIds.length > 0) {
    if (priorOrdinal !== battleHistory.length || firstOrdinal === undefined) return false;
    const barrier = [...logs].reverse().find((entry) =>
      entry.type === 'battle_post_scoring_barrier_open' && entry.round === state.round.roundNumber && entry.message === phaseId);
    if (!barrier || !isRestoreRecord(barrier.payload) || barrier.payload.battlePhaseResolutionId !== phaseId ||
        !exactRestoreUnknown(barrier.payload.resultIds, terminal.resultIds) ||
        !exactRestoreUnknown(barrier.payload.scoredBattlefieldIds, battlefieldIds)) return false;
  }
  if (!exactRestoreUnknown(terminal.battleParticipantIds, stableRestoreUnique(terminalParticipantIds))) return false;
  const remainingCanonical = canonicalQueue.filter((event) => !runtime.processedEvents.includes(event.id)||runtime.pendingPostScoringCursor?.rootId===event.id);
  const withoutRedundantLocation = pending.map(event => {
    const { locationId, ...canonical } = event;
    return canonical;
  });
  if (pending.some(event => event.locationId !== undefined && event.locationId !== event.battlefieldId)) return false;
  return exactRestoreUnknown(withoutRedundantLocation, remainingCanonical);
}

function hasCrownComparison(runtime: GameState['abilityRuntime']): boolean {
  return runtime?.pack.cards[CROWN_DEF]?.abilities.some(a => a.id === CROWN_CLOSE && isCrownBattleAbility(CROWN_DEF,a)) ?? false;
}
function fullBattleComparisonFacts(runtime: NonNullable<GameState['abilityRuntime']>, battle: GameState['battleResults'][number]): Pick<AbilityEvent,'battleComparedPowers'> {
  return hasCrownComparison(runtime)||hasJudgmentComparison(runtime)
    ? { battleComparedPowers: Object.fromEntries((battle.participantBreakdowns ?? []).map(p => [p.playerId,p.effectivePower])) }
    : {};
}

function isRestoreReplayEntry(value: unknown): value is MatchClientState['replay'][number] {
  return isRestoreRecord(value) && typeof value.id === 'string' && /^checkpoint:\d+$/.test(value.id) &&
    Number.isSafeInteger(value.round) && (value.round as number) >= 1 &&
    typeof value.phase === 'string' && validReplayPhases.has(value.phase) &&
    Number.isSafeInteger(value.revision) && (value.revision as number) >= 0 &&
    typeof value.label === 'string';
}

function isRestoreReplaySnapshot(value: unknown, packKind: MatchSessionRestorePackKind, packMemo?: RestorePackMemo): value is MatchReplayStateSnapshot {
  if (!isRestoreRecord(value) || typeof value.checkpointId !== 'string' || !/^checkpoint:\d+$/.test(value.checkpointId) ||
      !isRestoreGameState(value.state, packKind, packMemo) || !Array.isArray(value.logs) || !value.logs.every(isRestoreLogEntry) ||
      !Array.isArray(value.battleHistory) || !value.battleHistory.every((entry) => isRestoreBattleResult(entry)) ||
      !Number.isSafeInteger(value.consumedDirectiveCount) || (value.consumedDirectiveCount as number) < 0) return false;
  if (value.stopReason !== undefined && (typeof value.stopReason !== 'string' || !validPauseReasons.has(value.stopReason))) return false;
  if (value.rejection !== undefined && !isRestoreRejection(value.rejection)) return false;
  if(!validRaniSessionHistory(value.state as GameState,value.logs as MatchSessionLogEntry[]))return false;
  if (!isRestoreDeferredBattleProvenance(
    value.state as GameState,
    value.battleHistory as GameState['battleResults'],
    value.logs as MatchSessionLogEntry[],
  )) return false;
  return true;
}

function hasCoherentReplayRestoreEnvelope(
  replay: unknown,
  replaySnapshots: unknown,
  packKind: MatchSessionRestorePackKind,
  packMemo?: RestorePackMemo,
): replay is MatchClientState['replay'] {
  if (!Array.isArray(replay) || !Array.isArray(replaySnapshots) || replay.length !== replaySnapshots.length) return false;
  if (!replay.every(isRestoreReplayEntry) || !replaySnapshots.every((entry) => isRestoreReplaySnapshot(entry, packKind, packMemo))) return false;
  for (let index = 0; index < replay.length; index++) {
    const replayEntry = replay[index]!;
    const replaySnapshot = replaySnapshots[index]! as MatchReplayStateSnapshot;
    const expectedId = `checkpoint:${index + 1}`;
    const expectedRevision = replaySnapshot.state.abilityRuntime?.revision ?? 0;
    if (replayEntry.id !== expectedId || replaySnapshot.checkpointId !== expectedId ||
        replayEntry.round !== replaySnapshot.state.round.roundNumber ||
        replayEntry.phase !== replaySnapshot.state.round.activePhase ||
        replayEntry.revision !== expectedRevision) return false;
  }
  return true;
}
export function listPlayableStartingMasterIds(): string[] {
  return masterCharacters.map((c) => c.id);
}

export function listPlayableStartingServantIds(): string[] {
  return playableServantPool.map((c) => c.id);
}

/** Only static public definitions for this seat's dealt candidates; never the actual shuffled deck. */
export function chooseAiStartingPair(masterIds:readonly string[],servantIds:readonly string[],config:AiSeatConfig) {
  const project=(ids:readonly string[],kind:'master'|'servant'):DraftCandidate[]=>ids.flatMap(id=>{
    const character=runtimeContent.rules.characters[id];
    if(!character||character.kind!==kind)return [];
    const cards=(keys:readonly string[])=>keys.flatMap(key=>{
      const card=runtimeContent.rules.cards[key];
      return card?[card]:[];
    });
    return [{character,skills:cards(character.cardIds),deck:cards(runtimeContent.rules.decks[id]??[])}];
  });
  return selectAiDraftPair(project(masterIds,'master'),project(servantIds,'servant'),config);
}

export function validateStartingMasterIds(ids: readonly string[]): void {
  if (!Array.isArray(ids) || ids.length !== 7 || new Set(ids).size !== 7) {
    throw new Error('Starting master pool must contain exactly seven distinct registered masters');
  }
  for (const id of ids) {
    if (typeof id !== 'string' || !isPlayableStartingMaster(runtimeContent.rules.characters[id])) {
      throw new Error('Starting master pool contains an unavailable master: ' + String(id));
    }
  }
}

function startingMasters(ids?: readonly string[]): ExecutableCharacterDefinition[] {
  if (ids !== undefined) {
    validateStartingMasterIds(ids);
    return ids.map(id => runtimeContent.rules.characters[id]!);
  }
  // The room draft and explicit rosters can select Alien God. Undrafted sessions
  // retain the original seeded pool so their existing seats and fixtures do not drift.
  const implicitMasters = masterCharacters.filter(character => character.id !== ALIEN_GOD_MASTER);
  if (implicitMasters.length < 7) throw new Error('Starting master pool requires at least seven registered masters');
  return implicitMasters;
}

function isPlayableStartingMaster(character: ExecutableCharacterDefinition | undefined): character is ExecutableCharacterDefinition {
  return character?.kind === 'master' && character.publicInformation?.initialRoster !== 'replacement_only' &&
    (character.id!=='master.sakura'||character.publicInformation?.initialRoster==='starting');
}

const masterCharacters = Object.values(runtimeContent.rules.characters).filter(isPlayableStartingMaster);

function isPlayableStartingServant(character: ExecutableCharacterDefinition): boolean {
  return character.kind === 'servant' && character.publicInformation?.initialRoster !== 'replacement_only' &&
    runtimeContent.rules.decks[character.id]?.length === 12;
}
const playableServantPool = Object.values(runtimeContent.rules.characters).filter(isPlayableStartingServant);

function startingServants(ids: readonly string[]): ExecutableCharacterDefinition[] {
  if (ids.length !== 7 || new Set(ids).size !== ids.length) {
    throw new Error('Starting servant pool must contain exactly seven distinct servants');
  }
  return ids.map(id => {
    const character = runtimeContent.rules.characters[id];
    if (!character || !isPlayableStartingServant(character)) {
      throw new Error('Starting servant pool contains an unavailable servant: ' + id);
    }
    return character;
  });
}

const attributeTags = {
  strength: '力量',
  agility: '敏捷',
  magecraft: '魔术',
  magic: '魔术',
  special: '特殊',
  noble_phantasm: '宝具',
} as const;



function refreshSituationPowerScope(state: GameState): void {
  const situation = situationById.get(state.currentSituationCardId ?? '');
  if (!situation?.battleModifiers?.length) {
    if ((state as GameState & { modeState?: Record<string, unknown> }).modeState) {
      const mode = modeStateOf(state);
      delete mode.situationPowerSourceId;
      delete mode.situationPowerLocations;
    }
    return;
  }
  const mode = modeStateOf(state);
  mode.situationPowerSourceId = situation.id;
  mode.situationPowerLocations = ['miyama_town', 'shinto'];
}

const eventCards = (contentLibrary as { cards?: RuntimeEventCard[] }).cards ?? [];
const eventCardById = new Map<string,RuntimeEventCard>([...eventCards.filter((card) => card.id.startsWith('event.')), ...indiaEventCatalogue()].map((card) => [card.id, card] as const));

function revealCardDetails(card: MatchSituationDefinition | RuntimeEventCard) {
  const rulesText = 'desc' in card ? card.desc
    : [card.printedReward !== undefined ? `战果 ${card.printedReward}。` : '', card.printedText].filter(Boolean).join(' ');
  return { id: card.id, name: card.name, rulesText };
}
// V1 room snapshots and signed session openings used omission for Waxing Moon Ritual.
export const LEGACY_IMPLICIT_EVENT_POOL_ID = 'event-set.waxing_moon_ritual';
export const DEFAULT_EVENT_POOL_ID = 'event-set.moon_holy_grail';
const formalEventPoolIds = [DEFAULT_EVENT_POOL_ID, 'event-set.witch_on_the_holy_night', 'event-set.midsummer'];
const registeredEventPools = [LEGACY_IMPLICIT_EVENT_POOL_ID, ...formalEventPoolIds]
  .flatMap(id => uncheckedContent.eventSets.filter(set => set.id === id));
export interface MatchEventPoolSummary { id: string; name: string; cardCount: number }
export function listMatchEventPools(): MatchEventPoolSummary[] {
  return registeredEventPools
    .filter(set => formalEventPoolIds.includes(set.id) && set.cardIds.length > 0)
    .map(set => ({id:set.id, name:set.name, cardCount:set.cardIds.length}));
}
export function validateMatchEventPoolId(value: unknown): string {
  if (typeof value !== 'string' || !registeredEventPools.some(set => set.id === value && set.cardIds.length > 0)) {
    throw new Error('Unknown event pool');
  }
  return value;
}

export function validateFormalMatchEventPoolId(value: unknown): string {
  const id = validateMatchEventPoolId(value);
  if (!formalEventPoolIds.includes(id)) throw new Error('Event pool is not available for new rooms');
  return id;
}

function nextRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

function shuffle<T>(items: T[], seed: number): T[] {
  const random = nextRandom(seed);
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex]!, result[index]!];
  }
  return result;
}

function modeStateOf(state: GameState): Record<string, unknown> {
  const carrier = state as unknown as { modeState?: Record<string, unknown> };
  carrier.modeState ??= {};
  return carrier.modeState;
}

function eventVictoryPoints(eventCardId: string): number | undefined {
  const reward = eventCardId === ETERNAL_ICE_FLAME.id ? ETERNAL_ICE_FLAME.printedReward : eventCardById.get(eventCardId)?.printedReward;
  return typeof reward === 'number' ? reward : undefined;
}

function eventBattleModifiers(eventCardId: string): Array<{ sourceId: string; targetTag: string; value: number; condition?: 'has_attribute' | 'lacks_attribute' }> {
  const effects = eventCardById.get(eventCardId)?.effects ?? [];
  const modifiers: Array<{ sourceId: string; targetTag: string; value: number; condition?: 'has_attribute' | 'lacks_attribute' }> = [];
  for (const effect of effects) {
    const type = String(effect.type ?? '');
    const sourceId = eventCardId;
    const targetTag = attributeTags[String(effect.attribute ?? '') as keyof typeof attributeTags];
    const amount = Number(effect.amount ?? 0);
    if (!targetTag || !amount) continue;
    if (type === 'attribute_power_bonus' && !effect.condition) modifiers.push({ sourceId, targetTag, value: amount, condition: 'has_attribute' });
    if (type === 'non_attribute_power_modifier') modifiers.push({ sourceId, targetTag, value: amount, condition: 'lacks_attribute' });
  }
  return modifiers;
}

function eventForbiddenAttributes(eventCardId: string): string[] {
  const effects = eventCardById.get(eventCardId)?.effects ?? [];
  return effects.flatMap((effect) => {
    if (String(effect.type ?? '') !== 'forbid_basic_attack_attribute_use') return [];
    const tag = attributeTags[String(effect.attribute ?? '') as keyof typeof attributeTags];
    return tag ? [tag] : [];
  });
}

function eventReturnsToDeck(eventCardId: string): boolean {
  return (eventCardById.get(eventCardId)?.effects ?? [])
    .some((effect) => String(effect.type ?? '') === 'return_to_event_deck_instead_of_discard_or_removal');
}

/**
 * D5 · 事件牌效果里**已接入运行时**的类型。这是唯一事实来源：
 * 账本自校验（`event-ledger-consistency.test.ts`）与"是否还要请主持人"共用它。
 */
export const AUTOMATIC_EVENT_EFFECTS = new Set([
  'attribute_power_bonus', 'non_attribute_power_modifier', 'forbid_basic_attack_attribute_use',
  'return_to_event_deck_instead_of_discard_or_removal', 'movement_lock',
]);

function eventHasHostAdjudicatedEffects(eventCardId: string): boolean {
  return (eventCardById.get(eventCardId)?.effects ?? [])
    .some((effect) => !AUTOMATIC_EVENT_EFFECTS.has(String(effect.type ?? '')));
}

function visibleScope(zone: string, ownerPlayerId: string) {
  return zone === 'field' || zone === 'attack_area' || zone === 'master'
    ? { scope: 'public' as const }
    : { scope: 'owner_only' as const, ownerPlayerId };
}

function actionFingerprint(state: GameState): string {
  return JSON.stringify({
    round: state.round.roundNumber,
    phase: state.round.activePhase,
    prioritySeat: state.round.prioritySeat,
    pendingDecision: state.abilityRuntime?.pendingDecision?.id,
    responseWindow: state.abilityRuntime?.responseWindows[0]?.id,
    hostRequests: state.abilityRuntime?.hostRequests.length ?? 0,
    cards: state.cards.map((card) => [card.instanceId, card.zone, card.visibility.scope]).sort(),
    players: state.players.map((player) => [player.id, player.mana, player.vp, player.locationId, Number((player as {commandSpells?:number}).commandSpells??3)]),
    stagedAttacks: modeStateOf(state).stagedAttacks,
    actionTurns: modeStateOf(state).actionTurns,
  });
}

function legalActionToCommand(action: LegalAction, view?: AbilityPlayerView, playerId?: string): AbilityCommand {
  if (action.type === 'choose_target') {
    const min = view && playerId ? automationTargetMinimum(view, action, playerId) : action.min;
    const candidates = view && playerId ? automationTargetCandidates(view, action, playerId) : action.candidates;
    return { type: 'choose_target', decisionId: action.decisionId, selectedIds: candidates.slice(0, min) };
  }
  if (action.type === 'activate_ability') {
    const variables = Object.fromEntries((action.variableCosts ?? []).map((cost) => [cost.name, cost.min]));
    return { ...action, ...(Object.keys(variables).length ? { variables } : {}) };
  }
  return action;
}

function chooseAiAction(actions: LegalAction[]): LegalAction | undefined {
  return actions.find((action) => action.type === 'deploy_player')
    ?? actions.find((action) => action.type === 'choose_target')
    ?? actions.find((action) => action.type === 'decline_this_window')
    ?? actions.find((action) => action.type === 'resolve_response')
    ?? actions.find((action) => action.type === 'skip_normal_move')
    ?? actions.find((action) => action.type === 'confirm_staged_attack')
    ?? actions.find((action) => action.type === 'complete_empty_regular_play')
    ?? actions.find((action) => action.type === 'stage_attack_card' && !action.faceDown)
    ?? actions.find((action) => action.type === 'stage_attack_card')
    ?? actions.find((action) => action.type === 'play_card' && !action.faceDown)
    ?? actions.find((action) => action.type === 'play_card')
    ?? actions.find((action) => action.type === 'activate_ability' && /mana|command-spell/i.test(action.abilityId));
}

function hasStagedAttacks(state: GameState, playerId: string): boolean {
  const staged = modeStateOf(state).stagedAttacks as Record<string, unknown[]> | undefined;
  return Array.isArray(staged?.[playerId]) && staged[playerId]!.length > 0;
}

function classifyDirective(entry: Record<string, unknown>, consumed: boolean): MatchDirectiveView {
  const directive = String(entry.directive ?? entry.type ?? 'directive');
  const resourceDeck = ['create_independent_deck', 'draw_from_independent_deck', 'adjust_command_seals', 'set_mana']
    .some((token) => directive.includes(token));
  const persistent = ['movement', 'deploy', 'replacement', 'extra_play', 'reverse_dash'].some((token) => directive.includes(token));
  return {
    id: String(entry.id ?? `${entry.controllerId ?? 'host'}:${directive}:${JSON.stringify(entry).length}`),
    ...(typeof entry.controllerId === 'string' ? { controllerId: entry.controllerId } : {}),
    kind: resourceDeck ? 'resource_deck' : persistent ? 'persistent_rule' : consumed ? 'display' : 'host_adjudicated',
    status: consumed ? 'consumed' : 'pending',
    label: directive,
    payload: entry,
  };
}

function zone(state: GameState, id: string, label: string, predicate: (card: GameState['cards'][number]) => boolean, status: MatchZoneProjection['status'] = 'enabled'): MatchZoneProjection {
  const cardIds = state.cards.filter(predicate).map((card) => card.instanceId);
  return { id, label, cardIds, count: cardIds.length, status: cardIds.length ? status : status === 'disabled' ? 'disabled' : 'empty' };
}

function formatAbilityDisplayLabelZh(
  cardDef: { name?: string; abilities?: Array<{ id: string; printedClause?: string }> } | undefined,
  abilityId: string,
  fallbackCardId: string,
): string {
  const cardName = cardDef?.name ?? fallbackCardId;
  const clause = cardDef?.abilities?.find((a) => a.id === abilityId)?.printedClause?.trim();
  if (!clause) return cardName;
  const normalized = clause.replace(/^【真名解放】\s*(?:<[^>]+>\s*)?/, '').trim();
  const titleMatch = normalized.match(/^([^\s\-—：:，。,()（）<>【】]{1,16})[-—](?:(?:被动\/)?(?:回合开始|准备|前哨|行动|战斗|清理)阶段|被动|打出时|战斗)/);
  if (titleMatch?.[1]) {
    const sub = titleMatch[1].trim();
    return sub === cardName ? cardName : `${cardName} · ${sub}`;
  }
  const stripped = normalized
    .replace(/^(?:<[^>]+>\s*)?(?:(?:被动\/)?(?:回合开始|准备|前哨|行动|战斗|清理)阶段(?:开始时|结束时)?|打出时|被动)[：:]\s*/, '')
    .split(/\r?\n/)[0]
    ?.trim();
  if (!stripped) return cardName;
  const shortDesc = stripped.length > 24 ? `${stripped.slice(0, 24)}…` : stripped;
  return `${cardName}：${shortDesc}`;
}

function formatFallbackChoiceOptionLabelZh(
  id: string,
  targetId?: string,
  state?: GameState,
  viewerId?: string,
): string {
  if (targetId === 'castle-repeat-choice') return state&&viewerId?castleReplayChoiceLabel(state,id,viewerId)??'能力选项已失效':'能力选项已失效';
  if (targetId === 'ruler_seal_option' || targetId === 'direct_ruler_seal_option') {
    if (id === 'move') {
      if (state && viewerId && hasActiveRuleModifier(state, viewerId, 'ruler_seal.first_option_add_attack_card', 'set')) {
        return '将一张游戏外的【复仇者】加入攻击';
      }
      return '移动至【深山町】或【新都】';
    }
    if (id === 'lock_movement') return '无法移动至本回合结束';
    if (id === 'free_play_reward') {
      if (state && viewerId && hasActiveRuleModifier(state, viewerId, 'ruler_seal.vp_reward', 'forbid')) {
        return '免费打出一张手牌（你无法通过裁决者令咒获得战果）';
      }
      return '免费打出一张手牌（若其获胜你获得2点战果）';
    }
  }
  if (targetId === 'bb-slot-reward') {
    if (id === 'power') return '\u83b7\u5f97 2 \u70b9\u5a01\u529b';
    if (id === 'move') return '\u6cbf\u7bad\u5934\u79fb\u52a8\u81f3\u591a 1 \u4e2a\u5730\u70b9';
    if (id === 'mana') return '\u83b7\u5f97 1 \u70b9\u9b54\u529b';
    if (id === 'stay') return '\u7559\u5728\u539f\u5730';
  }
  if (targetId === 'route') {
    if (id === 'normal') return '常规效果';
    if (id === 'moved') return '本回合已移动强化效果';
  }
  if (targetId === 'upkeep_pay_or_close') {
    if (id === 'pay') return '支付魔力维持此牌';
    if (id === 'close') return '关闭此牌';
  }
  if (targetId === 'close_or_pay_option') {
    if (id === 'close_and_refund') return '关闭此牌并返还魔力';
    if (id === 'pay_to_prevent') return '支付魔力防止关闭';
  }
  if (targetId === 'counter_spend') {
    const match = id.match(/^counter:(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      return n === 0 ? '不消耗计数' : `消耗 ${n} 点计数`;
    }
  }
  if (targetId === 'volunteer_mana_option') {
    if (id === 'pass' || id === 'decline' || id === '0') return '不支付魔力';
    if (/^\d+$/.test(id)) return `支付 ${id} 点魔力`;
  }
  if (targetId === 'shop_auction_instant_win') {
    if (id === 'use_mona_lisa') return '使用【蒙娜丽莎】直接拍得';
    if (id === 'pass') return '放弃使用';
  }
  if (targetId === 'shop_auction_bid') {
    if (id === 'buy') return '出价购买';
    if (id === 'pass') return '放弃竞拍';
  }
  if (targetId === 'skadi_rune_branch') {
    const skadiRuneLabels: Record<string, string> = {
      远行: '远行 · 移动至任意地点',
      飓风: '飓风 · 打出一张攻击',
      冰冻: '永冻（冰冻）· 同地点其他玩家失去 2 点魔力',
      秘仪: '秘仪 · 你的地利变为 3 倍',
      启明: '启明 · 获得 4 点战果',
      死棘: '死棘 · 战斗阶段使唯一交战对手败北',
    };
    if (skadiRuneLabels[id]) return skadiRuneLabels[id];
  }
  if (targetId === 'skadi_hurricane_attack_face') {
    if (id === '明置' || id === 'face_up') return '明置打出';
    if (id === '暗置' || id === 'face_down') return '暗置打出';
  }
  const commonLabels: Record<string, string> = {
    strength: '力量',
    agility: '迅捷',
    magecraft: '魔术',
    special: '特殊',
    noble_phantasm: '宝具',
    face_up: '表侧打出',
    face_down: '里侧盖放',
    pay: '支付魔力',
    pay_vp: '支付 1 点战果',
    close: '关闭此牌',
    pass: '跳过',
    decline: '放弃',
    cancel: '取消',
    keep: '保留',
    discard: '弃置',
  };
  return commonLabels[id] ?? id;
}

function labelCandidate(state: GameState, id: string, targetId?: string, viewerId?: string): { id: string; label: string; kind: 'card' | 'player' | 'location' | 'option'; zone?: string; locationId?:string; groupKey?: string; groupLabel?: string } {
  if (targetId === 'karna-vp-spend') {
    const spent = Number(id);
    if (Number.isSafeInteger(spent) && spent >= 1 && spent <= 5) {
      return { id, kind: 'option', label: `花费 ${spent} 点战果（+${spent} 魔力，此牌 +${spent * 3} 威力）` };
    }
  }
  if(targetId==='moon-event-pair' && viewerId){
    const pending=state.abilityRuntime?.pendingDecision;
    // Project names only for the actual chooser of this offered native pair.
    // Do not store a revealed face in a submission token or the pending target.
    if(pending?.controllerId===viewerId && pending.target.id===targetId && pending.candidates.includes(id)){
      const pair=moonEventPairSelection(state,viewerId,id);
      if(pair){
        const label=(placement:GameState['eventPlacements'][number],index:number)=>{
          const location=state.map.locations.find(l=>l.id===placement.locationId);
          const loc=({miyama_town:'\u6df1\u5c71\u753a',shinto:'\u65b0\u90fd',magic_workshop:'\u9b54\u672f\u5de5\u623f',recon:'\u4fa6\u5bdf',moon_holy_grail:'\u6708\u4e4b\u5723\u676f'} as Record<string,string>)[placement.locationId]??location?.displayName??placement.locationId;
          const ordinal=state.eventPlacements.slice(0,index+1).filter(e=>e.locationId===placement.locationId).length;
          const canView=placement.visibility.scope==='public'||canViewFaceDownEvents(state,viewerId);
          const name=canView?(state.abilityRuntime?.pack.eventCatalog?.[placement.eventCardId]?.name??eventCardById.get(placement.eventCardId)?.name??'\u4e8b\u4ef6\u724c'):'\u6697\u7f6e\u4e8b\u4ef6\u724c';
          return `${loc} \u00b7 ${ordinal}\u53f7\u4f4d ${name}`;
        };
        return {id,kind:'option',label:`${label(pair.local,pair.localIndex)} \u2194 ${label(pair.moon,pair.moonIndex)}`};
      }
    }
  }
  if(targetId===PUBLIC_TOOL_TARGET+'meter'){
    const [locationId,raw]=id.split(':'),index=Number(raw),location=state.map.locations.find(l=>l.id===locationId);
    if(location&&Number.isSafeInteger(index)&&index>=0&&location.terrainBonuses?.[index]!==undefined)
      return {id,label:location.displayName+' · 地利 '+location.terrainBonuses[index]+' · 格 '+(index+1),kind:'option',locationId:location.id};
  }
  const card = state.cards.find((candidate) => candidate.instanceId === id);
  if (card) {
    const isOwn = card.ownerPlayerId === viewerId;
    const isPublicBoard = !state.abilityRuntime?.cardState[id]?.faceDown &&
      (card.visibility?.scope === 'public' || card.zone === 'attack_area' || card.zone === 'skill');
    let groupKey: string | undefined;
    let groupLabel: string | undefined;
    if (isOwn || isPublicBoard) {
      const owner = state.players.find((candidate) => candidate.id === card.ownerPlayerId);
      if (owner) {
        const masterName = owner.masterCardId
          ? state.abilityRuntime?.pack.cards[owner.masterCardId]?.name
          : undefined;
        groupKey = `player:${owner.id}`;
        groupLabel = owner.id === viewerId
          ? `${owner.seat}号位 · 你`
          : masterName ? `${owner.seat}号位 · ${masterName}` : `${owner.seat}号位`;
      }
    }
    return {
      id,
      label: state.abilityRuntime?.pack.cards[card.definitionId]?.name ?? card.definitionId,
      kind: 'card',
      zone: card.zone,
      ...(groupKey && groupLabel ? { groupKey, groupLabel } : {}),
    };
  }
  const player = state.players.find((candidate) => candidate.id === id);
  if (player) {
    const masterName = player.masterCardId
      ? state.abilityRuntime?.pack.cards[player.masterCardId]?.name
      : undefined;
    return {
      id,
      label: masterName ? `${player.seat}号位 · ${masterName}` : `${player.seat}号位`,
      kind: 'player',
      groupKey: 'players',
      groupLabel: '御主席位',
    };
  }
  const location = state.map.locations.find((candidate) => candidate.id === id);
  if (location) return { id, label: location.displayName, kind: 'location', groupKey: 'locations', groupLabel: '地点' };
  if (id === COLOR_TOKEN_SITUATION_TARGET) {
    const sit = state.currentSituationCardId ? situationById.get(state.currentSituationCardId) : undefined;
    return { id, label: sit ? `当前局势：${sit.name}` : '当前局势', kind: 'option', groupKey: 'situation', groupLabel: '当前局势' };
  }
  const extraSitId = decodeColorTokenExtraSituationTarget(id);
  if (extraSitId) {
    const sit = situationById.get(extraSitId);
    return { id, label: sit ? `额外局势：${sit.name}` : '额外局势', kind: 'option', groupKey: 'situation', groupLabel: '当前局势' };
  }
  const eventTarget = decodeColorTokenEventTarget(id);
  if (eventTarget) {
    const placement = state.eventPlacements[eventTarget.index];
    if (placement && placement.eventCardId === eventTarget.eventCardId && placement.visibility.scope === 'public') {
      const zhLocations: Partial<Record<LocationId, string>> = {
        miyama_town: '深山町',
        shinto: '新都',
        magic_workshop: '魔术工房',
        recon: '侦察',
        moon_holy_grail: '月之圣杯',
      };
      const locName = zhLocations[placement.locationId]
        ?? state.map.locations.find((l) => l.id === placement.locationId)?.displayName
        ?? placement.locationId;
      const evName = state.abilityRuntime?.pack.eventCatalog?.[placement.eventCardId]?.name
        ?? eventCardById.get(placement.eventCardId)?.name
        ?? placement.eventCardId;
      return { id, label: `事件（${locName}）：${evName}`, kind: 'option', groupKey: 'events', groupLabel: '公开事件' };
    }
  }
  const sitById = situationById.get(id);
  if (sitById) return { id, label: sitById.name, kind: 'option' };
  return { id, label: formatFallbackChoiceOptionLabelZh(id, targetId, state, viewerId), kind: 'option' };
}

function terrainSlotCount(state: GameState, locationId: LocationId): number {
  return getEnabledLocations(state.map, state.locationConfig)
    .find((location) => location.id === locationId)?.terrainBonuses?.length ?? 0;
}


function projectInteractionWindows(state: GameState, viewerId: string, view: AbilityPlayerView): MatchInteractionWindow[] {
  const windows: MatchInteractionWindow[] = [];
  const variableAction = view.legalActions.find((action) => action.type === 'activate_ability' && action.variableCosts?.length);
  if (variableAction?.type === 'activate_ability') {
    windows.push({
      id: `payment:${variableAction.cardInstanceId}:${variableAction.abilityId}`,
      kind: 'payment',
      title: '支付窗口',
      controllerId: viewerId,
      sourceCardInstanceId: variableAction.cardInstanceId,
      min: Math.min(...variableAction.variableCosts!.map((cost) => cost.min)),
      max: Math.max(...variableAction.variableCosts!.map((cost) => cost.max)),
      currentMana: state.players.find((player) => player.id === viewerId)?.mana ?? 0,
      ...(variableAction.variableCosts ? { variableCosts: variableAction.variableCosts } : {}),
      legalActions: [variableAction],
    });
  }
  if (view.pendingDecision) {
    const lawOrder = state.abilityRuntime?.pendingDecision;
    const isHijikataOrder = lawOrder?.id === view.pendingDecision.id && lawOrder.controllerId === viewerId &&
      lawOrder.target.id === 'hijikata-law-order';
    const isCurseGuard = lawOrder?.id === view.pendingDecision.id && lawOrder.controllerId === viewerId &&
      lawOrder.target.id === 'curse_guard_skill_use' && !!lawOrder.skillUseGuard;
    const isMorganPayment = lawOrder?.id === view.pendingDecision.id && lawOrder.controllerId === viewerId && lawOrder.target.id === MORGAN_AVALON_PAYMENT;
    const isNitocrisRestore = lawOrder?.id === view.pendingDecision.id && lawOrder.controllerId === viewerId &&
      lawOrder.target.id === NITO_RESTORE_TARGET;
    const isIskandar = lawOrder?.id===view.pendingDecision.id && lawOrder?.controllerId===viewerId &&
      ['iskandar-discard-event','iskandar-place-event'].includes(String(lawOrder.target.id));
    const isGilBabylon = lawOrder?.id === view.pendingDecision.id && lawOrder.controllerId === viewerId &&
      lawOrder.target.id === BABYLON_PAYMENT.id && lawOrder.context.abilityId === BABYLON_PAYMENT.id;
    const ownSkillChoice=lawOrder?.id===view.pendingDecision.id && lawOrder?.controllerId===viewerId;
    const isEchoHunt=ownSkillChoice && lawOrder?.target.id===ECHO_HUNT_CHOICE;
    const isEchoCollection=ownSkillChoice && lawOrder?.target.id===ECHO_COLLECTION_CHOICE;
    const isCopyChoice=ownSkillChoice && lawOrder?.target.id==='copy-opponent-skill-discard';
    const isStanceChoice=ownSkillChoice && lawOrder?.target.id==='opponent-use-category';
    const isAmakusaEntryChoice=ownSkillChoice && lawOrder?.target.id===AMAKUSA_ENTRY_TARGET;
    const isAmakusaManaChoice = ownSkillChoice && lawOrder?.target.id===AMAKUSA_MANA_TARGET && !!lawOrder.sharedAttackPayment;
    const isBitenPayment = lawOrder?.id === view.pendingDecision.id && lawOrder.controllerId === viewerId &&
      lawOrder.sharedAttackPayment !== undefined;
    const isNurseryGriefCard = lawOrder?.id === view.pendingDecision.id && lawOrder.controllerId === viewerId &&
      lawOrder.target.id === 'nursery_grief_basic_attack';
    const isNurseryGriefRecipient = lawOrder?.id === view.pendingDecision.id && lawOrder.controllerId === viewerId &&
      lawOrder.target.id === 'nursery_grief_recipient';
    const isMolayClose = lawOrder?.id === view.pendingDecision.id && lawOrder.controllerId === viewerId &&
      lawOrder.target.id === 'molay_pilgrimage_close';
    const isSaitouFlagClose = ownSkillChoice && lawOrder?.target.id === SAITOU_FLAG_CLOSE_ATTRIBUTE;
    const skadiTargetTitles: Record<string, string> = {
      skadi_hurricane_rune_pair: '大神的睿智：选择 2 张本回合正面打出的基础攻击以组合【原初之卢恩】',
      skadi_rune_branch: '原初之卢恩：选择要发动的卢恩效果（花费 3 点魔力）',
      skadi_rune_destination: '原初之卢恩·远行：选择移动目标地点',
      skadi_hurricane_attack_to_play: '原初之卢恩·飓风：选择要打出的攻击牌',
      skadi_hurricane_attack_face: '原初之卢恩·飓风：选择打出方式',
    };
    const skadiTitle = ownSkillChoice
      ? skadiTargetTitles[String(lawOrder?.target.id ?? '')] ??
        (lawOrder?.context.abilityId === 'sc-skadi-1.advance-draw-shuffle-two' && lawOrder?.target.id === 'return_two_hand'
          ? '大神的睿智：选择 2 张手牌洗回牌库'
          : lawOrder?.context.abilityId === 'sc-skadi-3.castle-power' && lawOrder?.target.id === 'attribute'
            ? '通往死亡满溢的魔境之门：选择一种属性'
            : undefined)
      : undefined;
    const burnChoice=ownSkillChoice&&isTokiomiBurnRemovalDecision(lawOrder);
    let options = burnChoice?projectTokiomiBurnOptions(state,lawOrder!):ownSkillChoice && Array.isArray(lawOrder?.target.options) ? lawOrder.target.options : [];
    // A shared payment may suspend before a blind deck-top play is committed.
    // Keep the authenticated historical menu unchanged, but never expose the
    // physical deck face in the client's payment option labels.
    const paymentSubject=lawOrder?.target.cardInstanceId;
    if(ownSkillChoice && lawOrder?.target.id==='akiha-mana-payment' && lawOrder.sharedAttackPayment &&
       typeof paymentSubject==='string' && state.cards.some(c=>{
         const prefix='akiha-mana:play:'+c.instanceId+':';
         return c.zone==='deck' && paymentSubject.startsWith(prefix) && /^[0-9]+$/.test(paymentSubject.slice(prefix.length));
       })) {
      options=options.map(option=>{
        if(!option || typeof option.id!=='string')return option;
        const label=option.id==='akiha-cancel-payment'?'取消这次支付':
          option.id==='akiha-pay-own-mana'?'本次费用自己支付剩余 '+lawOrder.target.cost+' 点':
          '本次费用由 '+(state.players.find(p=>p.id===option.id)?.seat??'')+' 号支付 1 点';
        return {...option,label};
      });
    }
    const decisionTargetId = ownSkillChoice ? String(lawOrder?.target.id ?? '') : undefined;
    const raniTitle=decisionTargetId&&[RANI_SITUATION_TARGET,RANI_PREDICTION_TARGET,RANI_EVENT_TARGET].includes(decisionTargetId)&&typeof lawOrder?.target.label==='string'?lawOrder.target.label:undefined;
    windows.push({
      id: view.pendingDecision.id,
      kind: 'target',
      title: burnChoice?'燃烧：双暗置攻击后移除一枚标记':(lawOrder&&publicToolDecisionStage(lawOrder.id)?({sword:'水银剑：选择已打出的基础攻击',meter:'魔力计：选择当前战场空闲地利格','book-first':'魔导书：选择第一张弃置手牌','book-second':'魔导书：选择第二张弃置手牌','book-search':'魔导书：从自己的开局牌库中选一张加入手牌','book-owner-discard':'魔导书：时臣选择弃置一张手牌'} as const)[publicToolDecisionStage(lawOrder.id)!]:undefined) ?? skadiTitle ?? raniTitle ?? (decisionTargetId === MORIARTY_AMPLIFY_CARD_TARGET ? '邪智的魅力：选择一张基础手牌作为增幅牌' : decisionTargetId === MORIARTY_AMPLIFY_SKILL_TARGET ? '邪智的魅力：选择目标从者的一个技能进行增幅' : decisionTargetId === MORIARTY_DETACH_TARGET ? '谎味：选择一张增幅牌移除并加入你的攻击' : decisionTargetId === MORIARTY_PEN_TARGET ? '邪来之笔：选择一张未激活的增幅技能复制' : decisionTargetId === SEI_INHERIT_ABILITY_TARGET ? '尊酒重文：选择至多一种上回合基础攻击的阶段能力' : decisionTargetId === SEI_FULL_MOON_TARGET ? '月是满月：选择要从对手技能区打出的【暮云春树】' : decisionTargetId === 'ashwatthama-krishna-curse' ? '奎师那的诅咒：支付 1 点战果或关闭此牌' : decisionTargetId === ASHWATTHAMA_EXTRA_SITUATION_TARGET ? '空无边处天：选择一张弃牌堆局势生效' : decisionTargetId === 'ashwatthama-dust-situations' ? '尘归尘：选择至多 3 张非生效局势移出游戏' : isRoundEndHandLimitDecision(lawOrder) ? '回合结束：弃置超出手牌上限的牌' : isAmakusaEntryChoice ? '神仆：是否支付令咒进入天草所在战场？' : isMolayClose ? '如此漫长的巡礼之旅：选择关闭此牌或一张【领域外生命】' : isSaitouFlagClose ? '诚之旗：选择要关闭的基础攻击属性（力量或迅捷）' : isNurseryGriefCard ? '炸脖龙：选择一张手中的基础攻击作为【殇】' : isNurseryGriefRecipient ? '炸脖龙：选择一名同地点对手将【殇】洗入其牌库' : isEchoHunt ? '妖精吸血：选择分身' : isEchoCollection ? '妖精的精美收藏：选择对手' : isCopyChoice && typeof lawOrder?.target.label==='string' ? lawOrder.target.label : isStanceChoice ? '仁王立姿：选择本回合禁用项' : isAmakusaManaChoice ? '天草代付：选择支付方式' : isBitenPayment ? '毗天八相车悬之阵：选择如何支付攻击魔力' : isGilBabylon ? '巴比伦之门：选择属性与魔力消耗' : isIskandar ? (lawOrder?.target.id==='iskandar-discard-event'?'神威车轮：选择要弃置的事件':'神威车轮：选择要明置的事件') : isHijikataOrder ? '同时违反法度：选择先结算哪一条' : isMorganPayment ? '来自止境：选择支付一枚令咒' : isNitocrisRestore ? '选择要放回战场的事件牌' : isCurseGuard ?
        (lawOrder.skillUseGuard?.stage === 'offer' ? '诅咒守卫：是否发动' : '诅咒守卫：是否支付 2 点魔力') : '选择目标'),
      controllerId: viewerId,
      min: view.pendingDecision.min,
      max: view.pendingDecision.max,
      candidates: view.pendingDecision.candidates.map((id) => {
        if (decisionTargetId === SEI_INHERIT_ABILITY_TARGET && id.includes('::')) {
          const [defId, abId] = id.split('::');
          const cardDef = defId ? state.abilityRuntime?.pack.cards[defId] : undefined;
          const ability = cardDef?.abilities.find(entry => entry.id === abId && entry.kind === 'phase_action');
          if (cardDef && ability) {
            const clause = typeof ability.printedClause === 'string' && ability.printedClause.trim().length > 0
              ? ability.printedClause.trim()
              : ability.id;
            return { id, label: cardDef.name + '：' + clause, kind: 'option' as const };
          }
        }
        if (isNitocrisRestore) {
          const match = options.find(entry => entry && typeof entry === 'object' && entry.id === id &&
              typeof entry.eventCardId === 'string' && Number.isSafeInteger(entry.printedVp));
          if (match) {
            const cardId = match.eventCardId as string;
            return { id, label: (eventCardById.get(cardId)?.name ?? cardId) + ' · ' + match.printedVp + ' 战果', kind: 'option' as const };
          }
        }
        const option = options.find(entry => entry !== null && typeof entry === 'object' && entry.id === id && typeof entry.label === 'string' && entry.label.trim().length > 0);
        return option ? {
          id,
          label: option.label as string,
          kind: 'option' as const,
          ...(typeof option.groupKey === 'string' && typeof option.groupLabel === 'string'
            ? { groupKey: option.groupKey, groupLabel: option.groupLabel }
            : {}),
        } : labelCandidate(state, id, decisionTargetId, viewerId);
      }),
      legalActions: view.legalActions.filter((action) => action.type === 'choose_target'),
      ...(view.pendingDecision.targetPurpose ? { targetPurpose: view.pendingDecision.targetPurpose } : {}),
      ...(view.pendingDecision.sourceCardInstanceId !== undefined ? {
        sourceCardInstanceId: view.pendingDecision.sourceCardInstanceId,
        ...(view.pendingDecision.abilityId !== undefined ? { abilityId: view.pendingDecision.abilityId } : {}),
      } : {}),
      ...(view.pendingDecision.template ? {
        template: view.pendingDecision.template, createdRevision: view.pendingDecision.createdRevision,
        visibility: view.pendingDecision.visibility, cancelPolicy: view.pendingDecision.cancelPolicy,
      } : {}),
      ...(view.pendingDecision.chainId ? {
        chainId: view.pendingDecision.chainId,
        ...(view.pendingDecision.nodeId ? { nodeId: view.pendingDecision.nodeId } : {}),
        ...(view.pendingDecision.parentNodeId ? { parentNodeId: view.pendingDecision.parentNodeId } : {}),
      } : {}),
    });
  }
  if (view.responseWindow) {
    const runtimeWindow = state.abilityRuntime?.responseWindows.find((candidate) => candidate.id === view.responseWindow?.id);
    const eventResponse = projectPublicEventResponse(state, view, viewerId, runtimeWindow);
    const responseCandidates = eventResponse?.candidates ?? runtimeWindow?.choices.map((choice) => {
      const card = state.cards.find((candidate) => candidate.instanceId === choice.cardInstanceId);
      const cardDef = card?.definitionId ? state.abilityRuntime?.pack.cards[card.definitionId] : undefined;
      return {
        id: `${choice.cardInstanceId}:${choice.abilityId}`,
        label: formatAbilityDisplayLabelZh(cardDef, choice.abilityId, choice.cardInstanceId),
        kind: 'option' as const,
        ...(card?.zone ? { zone: card.zone } : {}),
      };
    });
    windows.push({
      id: view.responseWindow.id,
      kind: 'response',
      title: eventResponse?.title ?? (runtimeWindow?.event.type === CARMILLA_BLOODBATH_WINDOW ? '\u6d74\u8840\u91cd\u751f\uff08\u82b1\u8d39 3 \u6218\u679c\uff09'
        : runtimeWindow?.event.type === CHALDEAS_REVEAL ? '迦勒底亚斯：调换或保留揭示牌'
        : view.responseWindow.kind === 'choose_unique_trigger' ? '唯一触发选择'
          : view.responseWindow.kind === 'drawn_card_phase' ? '刚打出牌的能力' : '响应窗口'),
      controllerId: viewerId,
      ...(view.responseWindow.sourceCardInstanceId !== undefined ? { sourceCardInstanceId: view.responseWindow.sourceCardInstanceId } : {}),
      sourceLabel: view.responseWindow.opens,
      ...(view.responseWindow.chainId ? {
        chainId: view.responseWindow.chainId,
        ...(view.responseWindow.nodeId ? { nodeId: view.responseWindow.nodeId } : {}),
        ...(view.responseWindow.parentNodeId ? { parentNodeId: view.responseWindow.parentNodeId } : {}),
      } : {}),
      ...(responseCandidates?.length ? { candidates: responseCandidates } : {}),
      legalActions: view.legalActions.filter((action) => action.type === 'resolve_response' || action.type === 'decline_this_window' ||
        view.responseWindow?.kind === 'drawn_card_phase' && action.type === 'activate_ability'),
    });
  }
  return windows;
}

interface CarmillaDeploymentAuthority {
  round:number;
  handled:string[];
  pending?:{ id:string; issuerId:string; victimId:string; sourceInstanceId:string;
    manaPayment?:{ locationId:LocationId; lenderId:string; fundingSourceId:string } };
  locked?:{ victimId:string; locationId:LocationId };
}
function carmillaDeploymentAuthority(state:GameState):CarmillaDeploymentAuthority|undefined {
  const mode=(state as GameState & {modeState?:{carmillaDeploymentChoice?:CarmillaDeploymentAuthority}}).modeState?.carmillaDeploymentChoice;
  return state.round.activePhase==='advance' && mode?.round===state.round.roundNumber ? mode : undefined;
}

interface TezcatS2Collection {
  round: number;
  baseRevision: number;
  battle: TezcatS2TrustedBattle;
  sourceControllerId: string;
  checkpoint: TezcatS2PrivateCheckpoint;
  recoveryCheckpointId?: string;
}
interface TezcatS2CommittedRow {
  playerId: string;
  actualDebit: number;
  ids: readonly string[];
}
interface TezcatS2Committed {
  round: number;
  battlefieldId: LocationId;
  rows: TezcatS2CommittedRow[];
  sourceCardInstanceId?: string;
  recoveryCheckpointId?: string;
}
interface TezcatS2RuntimeMode {
  collection?: TezcatS2Collection;
  ready?: TezcatS2Collection;
  committed?: TezcatS2Committed;
  blocker?: string;
}
function tezcatS2Mode(state: GameState): TezcatS2RuntimeMode | undefined {
  return (state as GameState & { modeState?: { tezcatS2Private?: TezcatS2RuntimeMode } }).modeState?.tezcatS2Private;
}
function tezcatS2PutMode(state: GameState, value: TezcatS2RuntimeMode | undefined): void {
  if (value) modeStateOf(state).tezcatS2Private = value;
  else delete modeStateOf(state).tezcatS2Private;
}
function tezcatS2TrustedBasis(state: GameState, collection: TezcatS2Collection): GameState | undefined {
  const r = state.abilityRuntime;
  if (!r || r.revision < collection.baseRevision) return;
  // Tickets bind the immutable opening revision. Current phase, location, source,
  // participant identity and live resources still come from authoritative state.
  return { ...state, abilityRuntime: { ...r, revision: collection.baseRevision } };
}
function tezcatS2ResolutionBattle(state: GameState, battlefieldId: LocationId): TezcatS2TrustedBattle | undefined {
  const r = state.abilityRuntime;
  if (!r) return;
  // FD Final 12.4 calls a sole participant a battle winner, not engaged combat.
  // A non-battle location or a closed battlefield still cannot create an offer.
  const location = getEnabledLocations(state.map, state.locationConfig).find(l => l.id === battlefieldId);
  const mode=(state as GameState & {modeState?:{closedLocations?: LocationId[]}}).modeState;
  if(!location || !(location.tags.includes('battlefield') || location.rewardHooks.includes('battle_rewards')) ||
    mode?.closedLocations?.includes(battlefieldId))return;
  const participants = deriveBattleParticipantsFromState(state, battlefieldId);
  if (participants.length === 0) return;
  const ids = participants.map((p) => p.playerId);
  const source = state.cards.filter(c => c.zone === 'attack_area' && c.visibility.scope === 'public' &&
    ids.includes(c.controllerPlayerId) && r.cardState[c.instanceId]?.active === true &&
    r.cardState[c.instanceId]?.faceDown === false && hasTezcatS2OptIn(state,c.instanceId) &&
    isTezcatS2SessionSource(r.pack.cards[c.definitionId]));
  if (source.length > 1) throw new Error('Overlapping Tezcat S2 sources require an explicit ordering contract');
  if (source.length !== 1) return;
  return {
    resolutionId: `tezcat-s2:${state.round.roundNumber}:${battlefieldId}:${source[0]!.instanceId}`,
    abilityId: TEZCAT_S2_ABILITY_ID,
    battlefieldId,
    sourceCardInstanceId: source[0]!.instanceId,
    participantIds: ids,
  };
}
function tezcatS2ShuffleDeck(state: GameState, playerId: string): void {
  const runtime = state.abilityRuntime!;
  const indexes = state.cards.flatMap((c,i) => c.ownerPlayerId === playerId && c.zone === 'deck' ? [i] : []);
  const deck = indexes.map((i) => state.cards[i]!);
  for (let i = deck.length - 1; i > 0; i--) {
    let x = runtime.randomState;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    runtime.randomState = x >>> 0;
    const j = Math.floor((runtime.randomState / 0x100000000) * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  indexes.forEach((index, i) => { state.cards[index] = deck[i]!; });
}

type ReplayPack = NonNullable<GameState['abilityRuntime']>['pack'];

function freezeReplayJson<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeReplayJson(child);
    Object.freeze(value);
  }
  return value;
}

function withReplayPack(state: GameState, pack: ReplayPack | null): GameState {
  return {
    ...state,
    abilityRuntime: { ...state.abilityRuntime!, pack: pack as ReplayPack },
  };
}

function isKnownMandatoryOpeningChoice(state:GameState): boolean {
  const d=state.abilityRuntime?.pendingDecision;return d?.context.event?.type==='game_start' && ['magus-killer.setup','sion.s1.training','goredolf.opening',SHIKI_OPENING,KADOC_OPEN].includes(d.context.abilityId);
}
function pendingMandatoryOpeningChoice(state: GameState) {
  const decision = state.abilityRuntime?.pendingDecision;
  return state.round.roundNumber === 1 && state.round.activePhase === 'round_start' &&
    isKnownMandatoryOpeningChoice(state)
    ? decision : undefined;
}

// Non-exported capability. Only the DO fork or the authenticated cold
// reconstruction in this module can bypass new-game execution.
const DO_PREPARED_STATE = Symbol('fd-do/prepared-state');

type DoOptionalAiCounts = Map<string, number>;
const optionalAiCountKey = (round: number, phase: string, playerId: string) => JSON.stringify([round, phase, playerId]);
function trackDoOptionalAi(counts: DoOptionalAiCounts, entry: MatchSessionLogEntry): void {
  if (entry.type !== 'ai_decision' || entry.payload?.optional !== true || typeof entry.payload.playerId !== 'string') return;
  const key = optionalAiCountKey(entry.round, entry.phase, entry.payload.playerId);
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
function readDoOptionalAiArchive(logs: readonly MatchSessionLogEntry[]): DoOptionalAiCounts {
  const out = new Map<string, number>();
  for (const row of logs) trackDoOptionalAi(out, row);
  return out;
}

export class MatchSession {
  readonly seed: number;
  readonly eventPoolId: string;
  readonly humanPlayerId: string;
  readonly humanPlayerIds: string[];
  readonly maxActionsPerPlayer: number;
  private readonly persistenceSecret: string;
  private readonly persistenceScope: string;
  private readonly restorePackKind: MatchSessionRestorePackKind;
  private readonly aiPolicy: AiPolicy | undefined;
  private readonly aiSeatConfigs: Record<string,AiSeatConfig>;
  private autoSkipAiHostDirectives: boolean;
  readonly manualAiSteps: boolean;
  private aiStepping = false;
  state: GameState;
  pairings: Array<{ playerId: string; seat: number; master: ExecutableCharacterDefinition; servant: ExecutableCharacterDefinition }>;
  rawCards: Map<string, RuntimeRawCard>;
  logs: MatchSessionLogEntry[] = [];
  replay: MatchClientState['replay'] = [];
  replaySnapshots: MatchReplayStateSnapshot[] = [];
  battleHistory: GameState['battleResults'] = [];
  private doPreviouslyLost?: Set<string>;
  private doOptionalAi?: DoOptionalAiCounts;
  stopReason: MatchPauseReason | undefined;
  rejection: DispatchResult['rejection'] | undefined;
  private consumedDirectiveCount = 0;
  private seenFingerprints = new Map<string, number>();
  private replayCaptureEnabled = true;
  private readonly offlineReplaySnapshots: 'none' | undefined;
  private doIncremental = false;
  private doFrames: DoIncrementalFrame[] | undefined;
  private lastReplayPack?: { json: string; pack: ReplayPack };
  private visualEvents: ProjectedVisualEvent[] = [];
  private visualEventSeq = 0;
  private cardMovementEventCursor = 0;
  private safeUndoCheckpoint: SafeUndoCheckpointRecord | null = null;
  private cancelledLogIds = new Set<string>();
  private visualEventSeqByCheckpoint = new Map<string, number>();
  private currentVisualChainMeta: {
    chainId: string;
    nodeId: string;
    parentNodeId?: string;
    resolutionStatus?: ResolutionNodeStatus;
    negatedByNodeId?: string;
  } | undefined = undefined;

  constructor(
    config: MatchSessionConfig = {},
    initializeReplay = true,
    prepared?: { [DO_PREPARED_STATE]: GameState },
  ) {
    this.replayCaptureEnabled = initializeReplay;
    this.seed = config.seed ?? 20260904;
    // Direct Session callers include historical fixtures; formal rooms always pass their selection.
    this.eventPoolId = validateMatchEventPoolId(config.eventPoolId === undefined ? LEGACY_IMPLICIT_EVENT_POOL_ID : config.eventPoolId);
    this.humanPlayerId = config.humanPlayerId ?? 'p1';
    this.humanPlayerIds = [...new Set(config.humanPlayerIds ?? [this.humanPlayerId])];
    this.maxActionsPerPlayer = config.maxActionsPerPlayer ?? 2;
    this.persistenceSecret = config.persistenceSecret ?? resolveOpponentCloseToOnePersistenceSecret();
    this.persistenceScope = config.persistenceScope ?? createOpponentCloseToOnePersistenceScope();
    this.restorePackKind = config.restorePackKind ?? 'production_executable';
    this.offlineReplaySnapshots = config.offlineReplaySnapshots === 'none' ? 'none' : undefined;
    this.aiSeatConfigs=normalizeAiSeatConfigs(config.aiSeatConfigs, config.localHabits === true);
    if (Object.keys(this.aiSeatConfigs).some(id=>this.humanPlayerIds.includes(id))) throw new Error('AI rules cannot control a human seat');
    this.autoSkipAiHostDirectives=config.autoSkipAiHostDirectives===true;
    this.manualAiSteps=config.manualAiSteps===true;
    this.aiPolicy=config.aiPolicy ?? (config.aiSeatConfigs || this.autoSkipAiHostDirectives ? new HeuristicPolicy() : undefined);
    const preparedState = prepared?.[DO_PREPARED_STATE];
    if (preparedState) {
      this.state = preparedState;
      this.pairings = [];
      this.rawCards = new Map();
      this.installRestoredState(preparedState);
      this.replayCaptureEnabled = true;
      return;
    }
    const built = this.buildInitialState(
      config.startingServantIds,
      config.startingMasterIds,
      config.preserveRosterOrder === true,
      config.randomizeInitialSeats === true,
      config.startingBonusManaByPlayerId,
      config.startingPseudoVpByPlayerId,
    );
    this.state = built.state;
    this.pairings = built.pairings;
    this.rawCards = built.rawCards;
    if (this.state.abilityRuntime) {
      const initialDecks: Record<string, number> = {};
      for (const p of this.state.players) {
        initialDecks[p.id] = this.state.cards.filter(
          c => c.ownerPlayerId === p.id && (c.zone === 'deck' || c.zone === 'hand'),
        ).length;
      }
      this.state.abilityRuntime.initialDeckSizeByPlayer = initialDecks;
    }
    this.record('session_start', '7-player authoring match session started', {
      pairings: this.pairings.map((p) => ({ playerId: p.playerId, master: p.master.id, servant: p.servant.id })),
      ...(this.eventPoolId !== LEGACY_IMPLICIT_EVENT_POOL_ID ? {eventPoolId:this.eventPoolId} : {}),
      ...(this.aiPolicy ? {soloAiSeatConfigs:structuredClone(this.aiSeatConfigs),soloAiSkipHost:this.autoSkipAiHostDirectives,soloAiManual:this.manualAiSteps} : {}),
    });
    this.consumeAppliedDirectives();
    if (initializeReplay) this.checkpoint('game start');
    this.replayCaptureEnabled = true;
  }

  /**
   * Fork one authoritative native action. No legacy serialization, checkpoint
   * manifest scan, state registration, or mutation of the committed room here.
   * Ordinary engine state (including rule provenance events) remains detached;
   * the historical log/replay arrays are shared as read-only prefixes.
   */
  stageDoIncremental() {
    if (this.restorePackKind !== 'production_executable' || this.currentVisualChainMeta || tezcatS2Mode(this.state) ||
        (this.aiPolicy && !(this.aiPolicy instanceof HeuristicPolicy))) throw new Error('Unsupported durable Session configuration');
    const pack = this.state.abilityRuntime?.pack;
    if (!pack) throw new Error('Missing durable executable pack');
    const detached = cloneDoExecutionState(this.state, true)!;
    useDoProcessedCandidate(detached.abilityRuntime!);
    const candidate = new MatchSession({
      ...this.doConfig(),
      persistenceSecret: this.persistenceSecret,
      persistenceScope: createOpponentCloseToOnePersistenceScope(),
    }, false, { [DO_PREPARED_STATE]: detached });
    copyOpponentCloseToOneServerAuthority(this.state, detached);
    // A native transaction may advance/retire trust. Its staged copy owns a
    // new scope, never the committed scope, including on a rejected mutation.
    synchronizeOpponentCloseToOneCurrentTrust(detached, candidate.persistenceScope);
    copyBattlefieldAttackOfferServerAuthority(this.state, detached);
    copyBattleCloseDrawPlayServerAuthority(this.state, detached);
    const logs = stageAppendOnly(this.doIncremental ? this.logs : ownedDoArchiveRows(this.logs));
    const replay = stageAppendOnly(this.doIncremental ? this.replay : ownedDoArchiveRows(this.replay));
    candidate.logs = logs.view;
    candidate.replay = replay.view;
    const battles = stageAppendOnly(this.doIncremental ? this.battleHistory : ownedDoArchiveRows(this.battleHistory));
    candidate.battleHistory = battles.view;
    candidate.doPreviouslyLost = new Set(this.doPreviouslyLost ?? this.battleHistory.flatMap(battle => this.battleLoserIds(battle)));
    candidate.doOptionalAi = this.doOptionalAi
      ? new Map(this.doOptionalAi) : readDoOptionalAiArchive(this.logs);
    candidate.consumedDirectiveCount = this.consumedDirectiveCount;
    candidate.stopReason = this.stopReason;
    candidate.rejection = this.rejection ? structuredClone(this.rejection) : undefined;
    candidate.seenFingerprints = new Map(this.seenFingerprints);
    candidate.visualEvents = structuredClone(this.visualEvents);
    candidate.visualEventSeq = this.visualEventSeq;
    candidate.cardMovementEventCursor = this.cardMovementEventCursor;
    candidate.safeUndoCheckpoint = this.safeUndoCheckpoint;
    candidate.cancelledLogIds = new Set(this.cancelledLogIds);
    candidate.doIncremental = true;
    const frames: DoIncrementalFrame[] = [];
    candidate.doFrames = frames;
    let completed = false;
    return {
      candidate, pack, frames,
      snapshot: () => {
        if (completed) throw new Error('Durable candidate is resolved');
        const sourceEvents = this.state.abilityRuntime?.events.length ?? 0;
        const nativeLogCount = this.state.log.length;
        if (!hasDoStageHistory(candidate.state) || tezcatS2Mode(candidate.state) || candidate.battleHistory.length < this.battleHistory.length ||
            candidate.state.abilityRuntime!.events.length < sourceEvents || candidate.state.log.length < nativeLogCount) {
          throw new Error('Unsupported durable execution boundary');
        }
        return {
          hot: candidate.createDoHot('checkpoint:' + (candidate.replay.length + 1)),
          append: {
            logs: logs.suffix.slice(), replay: replay.suffix.slice(),
            battles: battles.suffix.slice(),
            nativeLogs: candidate.state.log.slice(nativeLogCount),
            runtimeEvents: candidate.state.abilityRuntime!.events.slice(sourceEvents),
            processedUpdates: captureDoProcessedUpdate(this.state.abilityRuntime!.processedEvents, candidate.state.abilityRuntime!.processedEvents),
          } satisfies DoIncrementalHistory,
        };
      },
      publish: () => {
        if (completed) throw new Error('Durable candidate is resolved');
        completed = true;
        candidate.logs = logs.publish();
        candidate.replay = replay.publish();
        candidate.battleHistory = battles.publish();
        candidate.doFrames = undefined;
        commitDoExecutionLedger(candidate.state);
        if (this.doIncremental) revokeOpponentCloseToOnePersistenceTrust(this.persistenceScope);
        return candidate;
      },
      discard: () => {
        if (completed) return;
        completed = true;
        revokeOpponentCloseToOnePersistenceTrust(candidate.persistenceScope);
      },
    };
  }

  private doConfig(): DoIncrementalHotBoundary['config'] {
    return {
      seed: this.seed, eventPoolId: this.eventPoolId, humanPlayerId: this.humanPlayerId,
      humanPlayerIds: this.humanPlayerIds.slice(), maxActionsPerPlayer: this.maxActionsPerPlayer,
      ...(this.aiPolicy ? { aiSeatConfigs: structuredClone(this.aiSeatConfigs) } : {}),
      autoSkipAiHostDirectives: this.autoSkipAiHostDirectives, manualAiSteps: this.manualAiSteps,
    };
  }

  private createDoHot(checkpointId: string, state = this.state): DoIncrementalHotBoundary {
    const closeFacts = exportDoCloseToOneFacts(state);
    const offerFacts = exportDoBattlefieldAttackOfferFacts(state);
    const drawFacts = exportDoBattleCloseDrawPlayFacts(state);
    // The interpreter still needs the complete native event provenance at run
    // time. Cold recovery reads the authenticated event stream once; hot
    // snapshots and frames include its cursor, not the historical array.
    const thinState = withReplayPack(state, null);
    thinState.log = [];
    thinState.abilityRuntime!.events = [];
    thinState.abilityRuntime!.processedEvents = [];
    const thinSafeUndo: SafeUndoCheckpointRecord | undefined =
      state === this.state && this.safeUndoCheckpoint && this.canUndoLastAction(this.safeUndoCheckpoint.playerId)
        ? (() => {
            const cp = this.safeUndoCheckpoint!;
            const cpThin = withReplayPack(cp.state, null);
            cpThin.log = [];
            if (cpThin.abilityRuntime) {
              cpThin.abilityRuntime.events = [];
              cpThin.abilityRuntime.processedEvents = [];
            }
            return {
              ...cp,
              actionLogIds: cp.actionLogIds.slice(),
              state: structuredClone(cpThin),
            };
          })()
        : undefined;
    const data: Omit<DoIncrementalHotBoundary, 'mac'> = {
      format: 'fd-do-native-hot-v2', config: this.doConfig(), state: structuredClone(thinState),
      scope: this.persistenceScope, checkpointId, logCount: this.logs.length, replayCount: this.replay.length,
      battleCount: this.battleHistory.length, runtimeEventCount: state.abilityRuntime!.events.length, nativeLogCount: state.log.length,
      processedEventCount: processedKeyCount(state.abilityRuntime!.processedEvents),
      consumedDirectiveCount: this.consumedDirectiveCount,
      visualEvents: structuredClone(this.visualEvents), visualEventSeq: this.visualEventSeq,
      cardMovementEventCursor: this.cardMovementEventCursor, seenFingerprints: [...this.seenFingerprints],
      ...(this.stopReason ? { stopReason: this.stopReason } : {}),
      ...(this.rejection ? { rejection: structuredClone(this.rejection) } : {}),
      ...(closeFacts ? { closeFacts } : {}), ...(offerFacts ? { offerFacts } : {}), ...(drawFacts ? { drawFacts } : {}),
      ...(thinSafeUndo ? { safeUndoCheckpoint: thinSafeUndo } : {}),
    };
    return { ...data, mac: hmacSha256Hex(this.persistenceSecret, JSON.stringify(['fd-do/native-hot/v2', data])) };
  }

  /**
   * Only consume AFTER authenticated DurableRoomStore head, ordered archive,
   * and dedicated DO execution seal validation. The second, local proof also
   * authenticates the exact reconstructed native archive before installation.
   * No client or legacy import may bootstrap this private generation.
   */
  static openDoBoundary(
    hot: DoIncrementalHotBoundary,
    pack: unknown,
    archive: DoIncrementalHistory,
    persistenceSecret: string,
    proof: DoSessionArchiveProof,
  ): MatchSession {
    const { mac, ...unsigned } = hot;
    if (hot.format !== 'fd-do-native-hot-v2' || !isOpponentCloseToOnePersistenceScope(hot.scope)
      || mac !== hmacSha256Hex(persistenceSecret, JSON.stringify(['fd-do/native-hot/v2', unsigned]))
      || !verifyDoSessionArchiveProof(hot, pack, archive, persistenceSecret, proof)
      || !hot.state?.abilityRuntime || hot.state.abilityRuntime.pack !== null
      || archive.logs.length !== hot.logCount || archive.replay.length !== hot.replayCount
      || archive.battles.length !== hot.battleCount || hot.state.abilityRuntime.events.length !== 0
      || archive.runtimeEvents.length !== hot.runtimeEventCount || hot.state.abilityRuntime.processedEvents.length !== 0
      || archive.nativeLogs.length !== hot.nativeLogCount || hot.state.log.length !== 0) {
      throw new Error('Invalid durable Session boundary');
    }
    const processedLedger = recoverDoProcessedArchive(archive.processedUpdates);
    const processedEvents = processedLedger.read().materializeForColdValidation();
    if (processedEvents.length !== hot.processedEventCount) throw new Error('Invalid durable processed event cursor');
    const state = structuredClone(hot.state);
    state.abilityRuntime!.pack = pack as ReplayPack;
    state.abilityRuntime!.events = archive.runtimeEvents;
    state.log = archive.nativeLogs;
    state.abilityRuntime!.processedEvents = processedEvents;
    if (!isRestoreGameState(state, 'production_executable') ||
      !isRestoreDeferredBattleProvenance(state, archive.battles, archive.logs)) throw new Error('Invalid durable execution state');
    // Verify all families before installing any on a fresh, private state.
    // Do not import old legacy seals, replay authority or an old scope.
    if (!isCanonicalOpponentCloseToOneQueueForRestore(state) || !validateDoCloseToOneFacts(state, hot.closeFacts)
      || !validateDoBattlefieldAttackOfferFacts(state, hot.offerFacts)
      || !validateDoBattleCloseDrawPlayFacts(state, hot.drawFacts)) throw new Error('Invalid durable pending authority');
    let restoredSafeUndo: SafeUndoCheckpointRecord | null = null;
    if (hot.safeUndoCheckpoint !== undefined) {
      if (
        !isRestoreSafeUndoCheckpointMeta(hot.safeUndoCheckpoint) ||
        !hot.safeUndoCheckpoint.state.abilityRuntime ||
        hot.safeUndoCheckpoint.state.abilityRuntime.pack !== null ||
        hot.safeUndoCheckpoint.state.log.length !== 0 ||
        hot.safeUndoCheckpoint.state.abilityRuntime.events.length !== 0 ||
        hot.safeUndoCheckpoint.state.abilityRuntime.processedEvents.length !== 0
      ) {
        throw new Error('Invalid durable safe undo checkpoint');
      }
      const cpState = structuredClone(hot.safeUndoCheckpoint.state);
      cpState.abilityRuntime!.pack = pack as ReplayPack;
      cpState.abilityRuntime!.events = archive.runtimeEvents;
      cpState.log = archive.nativeLogs;
      cpState.abilityRuntime!.processedEvents = processedEvents;
      if (!isRestoreGameState(cpState, 'production_executable')) {
        throw new Error('Invalid durable safe undo state');
      }
      restoredSafeUndo = {
        ...hot.safeUndoCheckpoint,
        actionLogIds: hot.safeUndoCheckpoint.actionLogIds.slice(),
        state: cpState,
      };
    }
    const session = new MatchSession({ ...hot.config, persistenceSecret }, false, { [DO_PREPARED_STATE]: state });
    installDoCloseToOneFacts(state, hot.closeFacts);
    installDoBattlefieldAttackOfferFacts(state, hot.offerFacts);
    installDoBattleCloseDrawPlayFacts(state, hot.drawFacts);
    session.logs = ownedDoArchiveRows(archive.logs);
    session.cancelledLogIds = collectCancelledLogIds(session.logs);
    session.safeUndoCheckpoint = restoredSafeUndo;
    session.replay = ownedDoArchiveRows(archive.replay);
    session.battleHistory = ownedDoArchiveRows(archive.battles);
    session.doPreviouslyLost = new Set(archive.battles.flatMap(battle => session.battleLoserIds(battle)));
    session.doOptionalAi = readDoOptionalAiArchive(archive.logs);
    session.consumedDirectiveCount = hot.consumedDirectiveCount;
    session.stopReason = hot.stopReason;
    session.rejection = hot.rejection;
    session.visualEvents = hot.visualEvents;
    session.visualEventSeq = hot.visualEventSeq;
    session.cardMovementEventCursor = hot.cardMovementEventCursor;
    session.seenFingerprints = new Map(hot.seenFingerprints);
    session.doIncremental = true;
    installDoProcessedArchive(session.state.abilityRuntime!, processedLedger);
    commitDoExecutionLedger(session.state);
    return session;
  }


  getPlayerView(playerId = this.humanPlayerId): AbilityPlayerView {
    return this.projectAbilityView(playerId);
  }

  /** Only the pending owner can respond, except during simultaneous Tezcat choices.
   * Confirm eligibility through the same filtered view used by the room. */
  hasProjectedInteraction(playerId: string): boolean {
    if (!tezcatS2Mode(this.state)?.collection && this.pendingInteractionOwnerId() !== playerId) return false;
    return this.getPlayerView(playerId).legalActions.some(action =>
      action.type === 'choose_target' || action.type === 'decline_this_window' || action.type === 'resolve_response');
  }

  getState(): GameState {
    return structuredClone(this.state);
  }

  getRestorePackKind(): MatchSessionRestorePackKind {
    return this.restorePackKind;
  }

  getClientProjection(playerId = this.humanPlayerId): MatchClientState {
    return this.projectToClientState(playerId);
  }

  reconcileReplayPersistenceTrust(): void {
    synchronizeOpponentCloseToOneTrustedReplayCheckpoints(
      this.persistenceScope,
      this.replaySnapshots.map((snapshot) => ({
        checkpointId: snapshot.checkpointId,
        checkpointDigest: replayCheckpointDigest(snapshot),
        seal: snapshot.opponentCloseToOneServerAuthority,
      })),
    );
  }

  private deckOrderSignature(state: GameState): string {
    return state.cards
      .filter((c) => c.zone === 'deck')
      .map((c) => `${c.ownerPlayerId}:${c.instanceId}`)
      .join(',');
  }

  private isInformationLeakEvent(
    ev: { type: string; playerId?: string; sourceCardId?: string; cardInstanceId?: string },
    playerId: string,
    command: AbilityCommand,
    sourceCardAlreadyPublic: boolean,
  ): boolean {
    const lower = ev.type.toLowerCase();
    // Only exempt exact 'source_card_revealed' for a card that was ALREADY public & face-up
    // before this command ran (never exempt general reveal events or face-down->public flips).
    const ownSourceId = 'cardInstanceId' in command ? command.cardInstanceId : undefined;
    if (
      ev.type === 'source_card_revealed' &&
      sourceCardAlreadyPublic &&
      ownSourceId &&
      ev.sourceCardId === ownSourceId &&
      (!ev.playerId || ev.playerId === playerId)
    ) {
      return false;
    }
    return (
      lower.includes('draw') ||
      lower.includes('shuffle') ||
      lower.includes('reveal') ||
      lower.includes('peek') ||
      lower.includes('inspect') ||
      lower.includes('random') ||
      lower.includes('look') ||
      lower === 'deck_rebuilt'
    );
  }

  private allCardsVisibilitySignature(state: GameState): string {
    const cardState = state.abilityRuntime?.cardState;
    return state.cards
      .map((c) => `${c.instanceId}:${c.zone}:${c.visibility.scope}:${cardState?.[c.instanceId]?.faceDown ? 1 : 0}`)
      .join('|');
  }

  private exposureLedgerSignature(state: GameState, ignoreAlreadyPublicSourceId?: string): string {
    return JSON.stringify(
      (state.abilityRuntime?.cardExposureLedger ?? []).filter(
        (e) => !ignoreAlreadyPublicSourceId || e.instanceId !== ignoreAlreadyPublicSourceId,
      ),
    );
  }

  private decisionRevealsPrivateCards(playerId: string): boolean {
    const d = this.state.abilityRuntime?.pendingDecision;
    if (!d) return false;
    const kind = d.interaction?.kind;
    if (
      kind === 'same_battlefield_private_hand_return_v1' ||
      kind === 'automatic_recycle_keep_v1' ||
      d.context.abilityId === 'waver.investigation'
    ) {
      return true;
    }
    for (const candId of d.candidates) {
      const card = this.state.cards.find((c) => c.instanceId === candId);
      if (!card) continue;
      if (card.zone === 'deck' || card.zone === 'looked_cards') {
        return true;
      }
      if (card.ownerPlayerId !== playerId && card.zone === 'hand') {
        return true;
      }
      if (
        card.ownerPlayerId !== playerId &&
        (card.zone === 'skill' || card.zone === 'attack_area' || card.zone === 'field') &&
        (card.visibility.scope !== 'public' || this.state.abilityRuntime?.cardState[card.instanceId]?.faceDown === true)
      ) {
        return true;
      }
    }
    return false;
  }

  private safeUndoLabelForCommand(command: AbilityCommand, mode: 'cancel_decision' | 'undo_step'): string {
    if (mode === 'cancel_decision') return '取消本次发动';
    switch (command.type) {
      case 'play_card':
      case 'confirm_staged_attack':
      case 'complete_empty_regular_play':
        return '撤回出牌';
      case 'normal_move':
      case 'skip_normal_move':
      case 'deploy_player':
        return '撤回移动';
      case 'activate_ability':
        return '撤回发动';
      default:
        return '撤回上一步';
    }
  }

  private captureSafeUndoBaseline(playerId: string, command: AbilityCommand) {
    if (
      this.aiStepping ||
      !this.isHumanPlayer(playerId) ||
      !command ||
      typeof command !== 'object' ||
      command.type === 'undo_last_action'
    ) {
      return undefined;
    }
    const phase = this.state.round.activePhase;
    if (!['preparation', 'advance', 'action', 'battle'].includes(phase)) return undefined;
    const runtime = this.state.abilityRuntime;
    if (!runtime || runtime.pendingDecision) return undefined;
    if (
      (runtime.pendingOpponentCloseToOne?.length ?? 0) > 0 ||
      runtime.pendingBattleCloseDrawPlayTransaction ||
      runtime.pendingBattlefieldAttackOfferTransaction
    ) {
      return undefined;
    }

    const isResolveResponse = command.type === 'resolve_response';
    if (isResolveResponse) {
      if (runtime.responseWindows[0]?.controllerId !== playerId) return undefined;
    } else {
      if (this.priorityPlayer()?.id !== playerId) return undefined;
      if (runtime.responseWindows.length > 0) return undefined;
      if (
        ![
          'activate_ability',
          'play_card',
          'confirm_staged_attack',
          'normal_move',
          'skip_normal_move',
          'complete_empty_regular_play',
          'deploy_player',
        ].includes(command.type)
      ) {
        return undefined;
      }
    }
    if (
      this.standardOutcome() ||
      this.battleSettlementInProgress() ||
      nitocrisBurialPending(this.state) ||
      carmillaDeploymentAuthority(this.state)?.pending ||
      tezcatS2Mode(this.state)?.collection ||
      sionMoonRestartPlan(this.state) ||
      matchReveal(this.state)
    ) {
      return undefined;
    }
    const ownSourceId = 'cardInstanceId' in command ? command.cardInstanceId : undefined;
    const ownSourceCard = ownSourceId ? this.state.cards.find((c) => c.instanceId === ownSourceId) : undefined;
    const sourceCardAlreadyPublic = Boolean(
      ownSourceCard &&
        ownSourceCard.ownerPlayerId === playerId &&
        ownSourceCard.visibility.scope === 'public' &&
        runtime.cardState[ownSourceCard.instanceId]?.faceDown !== true,
    );
    const snapshot =
      (this.doIncremental ? cloneDoExecutionState(this.state, true) : undefined) ??
      structuredClone(this.state);
    copyOpponentCloseToOneServerAuthority(this.state, snapshot);
    copyBattlefieldAttackOfferServerAuthority(this.state, snapshot);
    copyBattleCloseDrawPlayServerAuthority(this.state, snapshot);
    return {
      playerId,
      round: this.state.round.roundNumber,
      phase,
      fromResponseWindow: isResolveResponse,
      sourceCardAlreadyPublic,
      ignoreExposureId: sourceCardAlreadyPublic ? ownSourceId : undefined,
      eventCount: runtime.events.length,
      nativeLogCount: this.state.log.length,
      sessionLogCount: this.logs.length,
      processedMutationCount: this.doIncremental ? doProcessedMutationCount(runtime.processedEvents) : undefined,
      exposureSnapshot: this.exposureLedgerSignature(this.state, sourceCardAlreadyPublic ? ownSourceId : undefined),
      hiddenEventCount: this.state.eventPlacements.filter((e) => e.visibility.scope !== 'public').length,
      revealedServantCount: Object.keys(runtime.revealedServants ?? {}).length,
      battleResultsCount: this.state.battleResults.length,
      randomState: runtime.randomState,
      deckSignature: this.deckOrderSignature(this.state),
      allCardsVisibility: this.allCardsVisibilitySignature(this.state),
      visualEventCount: this.visualEvents.length,
      state: snapshot,
    };
  }

  private finalizeSafeUndoCheckpoint(
    playerId: string,
    command: AbilityCommand,
    baseline: ReturnType<MatchSession['captureSafeUndoBaseline']>,
    result: DispatchResult,
  ): void {
    if (!result.ok) return;
    if (!baseline) {
      this.safeUndoCheckpoint = null;
      return;
    }
    const runtime = this.state.abilityRuntime;
    const isCancelDecision = Boolean(
      runtime?.pendingDecision && runtime.pendingDecision.controllerId === playerId,
    );
    // For resolve_response (e.g., clicking "发动响应" on Baghdad Battery), only offer
    // cancel_decision when it opened a target/option window for this player.
    if (baseline.fromResponseWindow && !isCancelDecision) {
      this.safeUndoCheckpoint = null;
      return;
    }
    if (
      !runtime ||
      this.standardOutcome() ||
      this.battleSettlementInProgress() ||
      this.state.round.roundNumber !== baseline.round ||
      this.state.round.activePhase !== baseline.phase ||
      (!isCancelDecision && this.priorityPlayer()?.id !== playerId) ||
      (!isCancelDecision && runtime.responseWindows.length > 0) ||
      runtime.hostRequests.length > 0 ||
      (runtime.pendingPostBattleEvents?.length ?? 0) > 0 ||
      (runtime.pendingOpponentCloseToOne?.length ?? 0) > 0 ||
      runtime.pendingBattleCloseDrawPlayTransaction ||
      runtime.pendingBattlefieldAttackOfferTransaction ||
      this.state.battleResults.length !== baseline.battleResultsCount ||
      nitocrisBurialPending(this.state) ||
      carmillaDeploymentAuthority(this.state)?.pending ||
      tezcatS2Mode(this.state)?.collection ||
      sionMoonRestartPlan(this.state) ||
      matchReveal(this.state)
    ) {
      this.safeUndoCheckpoint = null;
      return;
    }
    if (runtime.pendingDecision && runtime.pendingDecision.controllerId !== playerId) {
      this.safeUndoCheckpoint = null;
      return;
    }
    const newEvents = runtime.events.slice(baseline.eventCount);
    // A committed public board change cannot be cancelled back into private state.
    const leakedByEvent = newEvents.some((ev) =>
      ev.type === PUBLIC_BOARD_CHANGE ||
      this.isInformationLeakEvent(ev, playerId, command, baseline.sourceCardAlreadyPublic),
    );
    const exposureChanged =
      this.exposureLedgerSignature(this.state, baseline.ignoreExposureId) !== baseline.exposureSnapshot;
    const hiddenEventsChanged =
      this.state.eventPlacements.filter((e) => e.visibility.scope !== 'public').length !== baseline.hiddenEventCount;
    const servantRevealed =
      Object.keys(runtime.revealedServants ?? {}).length !== baseline.revealedServantCount;
    const deckChanged = this.deckOrderSignature(this.state) !== baseline.deckSignature;
    const randomConsumed = runtime.randomState !== baseline.randomState;
    const visibilityChanged =
      this.allCardsVisibilitySignature(this.state) !== baseline.allCardsVisibility;
    if (
      leakedByEvent ||
      exposureChanged ||
      hiddenEventsChanged ||
      servantRevealed ||
      deckChanged ||
      randomConsumed ||
      visibilityChanged ||
      this.decisionRevealsPrivateCards(playerId)
    ) {
      this.safeUndoCheckpoint = null;
      return;
    }
    const mode: 'cancel_decision' | 'undo_step' = isCancelDecision ? 'cancel_decision' : 'undo_step';
    const newSessionLogs = this.logs.slice(baseline.sessionLogCount);
    const hasSettledTableLog = newSessionLogs.some((entry) => {
      if (
        entry.type === 'player_deployed' ||
        entry.type === 'deployment_bid_paid' ||
        entry.type === 'workshop_deployment_mana_awarded' ||
        entry.type === 'automatic_settlement'
      ) {
        return true;
      }
      if (entry.type === 'dispatch_ok' && entry.payload) {
        const p = entry.payload;
        const ownerFacts = (p.ownerTableJournal as { facts?: unknown } | undefined)?.facts;
        const affected = p.affectedTableJournal as Record<string, unknown> | undefined;
        return (
          (Array.isArray(p.tableJournal) && p.tableJournal.length > 0) ||
          (Array.isArray(ownerFacts) && ownerFacts.length > 0) ||
          (Array.isArray(p.automaticReceipts) && p.automaticReceipts.length > 0) ||
          (affected !== undefined &&
            typeof affected === 'object' &&
            Object.values(affected).some((list) => Array.isArray(list) && list.length > 0))
        );
      }
      return false;
    });
    if (
      mode === 'undo_step' &&
      (runtime.events.length !== baseline.eventCount ||
        this.state.log.length !== baseline.nativeLogCount ||
        hasSettledTableLog)
    ) {
      this.safeUndoCheckpoint = null;
      return;
    }
    if (
      this.doIncremental &&
      (runtime.events.length !== baseline.eventCount ||
        this.state.log.length !== baseline.nativeLogCount ||
        doProcessedMutationCount(runtime.processedEvents) !== baseline.processedMutationCount)
    ) {
      this.safeUndoCheckpoint = null;
      return;
    }
    this.safeUndoCheckpoint = {
      playerId,
      round: baseline.round,
      phase: baseline.phase,
      mode,
      labelZh: this.safeUndoLabelForCommand(command, mode),
      ...(runtime.pendingDecision ? { decisionId: runtime.pendingDecision.id } : {}),
      visualEventCount: baseline.visualEventCount,
      actionLogIds: newSessionLogs.map((entry) => entry.id),
      state: baseline.state,
      expectedRevisionAfterAction: runtime.revision,
    };
  }

  private canUndoLastAction(playerId: string): boolean {
    const cp = this.safeUndoCheckpoint;
    const runtime = this.state.abilityRuntime;
    if (!cp || !runtime) return false;
    if (
      cp.playerId !== playerId ||
      cp.round !== this.state.round.roundNumber ||
      cp.phase !== this.state.round.activePhase ||
      cp.expectedRevisionAfterAction !== runtime.revision ||
      this.standardOutcome() ||
      this.battleSettlementInProgress() ||
      runtime.hostRequests.length > 0
    ) {
      return false;
    }
    if (cp.mode === 'cancel_decision') {
      return Boolean(
        runtime.pendingDecision &&
        runtime.pendingDecision.id === cp.decisionId &&
        runtime.pendingDecision.controllerId === playerId,
      );
    }
    return (
      this.priorityPlayer()?.id === playerId &&
      runtime.responseWindows.length === 0 &&
      !runtime.pendingDecision
    );
  }

  private executeUndoLastAction(playerId: string): DispatchResult {
    if (!this.canUndoLastAction(playerId)) {
      return {
        ok: false,
        view: this.projectAbilityView(playerId),
        events: [],
        calculations: [],
        rejection: { code: 'undo_unavailable', message: '当前操作已无法撤回' },
      };
    }
    const cp = this.safeUndoCheckpoint!;
    const currentRevision = this.state.abilityRuntime?.revision ?? 0;
    const restored =
      (this.doIncremental ? cloneDoExecutionState(cp.state, true) : undefined) ??
      structuredClone(cp.state);
    if (restored.abilityRuntime) {
      if (this.doIncremental && this.state.abilityRuntime) {
        // Safe because DO mode only creates a checkpoint when events/log/processedEvents are unchanged
        restored.abilityRuntime.events = this.state.abilityRuntime.events;
        restored.log = this.state.log;
        restored.abilityRuntime.processedEvents = this.state.abilityRuntime.processedEvents;
      }
      copyOpponentCloseToOneServerAuthority(cp.state, restored);
      synchronizeOpponentCloseToOneCurrentTrust(restored, this.persistenceScope);
      copyBattlefieldAttackOfferServerAuthority(cp.state, restored);
      copyBattleCloseDrawPlayServerAuthority(cp.state, restored);
      restored.abilityRuntime.revision = currentRevision + 1;
      this.cardMovementEventCursor = Math.min(
        this.cardMovementEventCursor,
        restored.abilityRuntime.events.length,
      );
    }
    this.safeUndoCheckpoint = null;
    this.rejection = undefined;
    this.visualEvents = this.visualEvents.slice(0, cp.visualEventCount);
    this.state = restored;
    for (const id of cp.actionLogIds) {
      this.cancelledLogIds.add(id);
    }
    this.record(
      cp.mode === 'cancel_decision' ? 'decision_cancelled' : 'action_undone',
      `${playerId}:${cp.labelZh}`,
      {
        playerId,
        mode: cp.mode,
        labelZh: cp.labelZh,
        ...(cp.actionLogIds.length ? { cancelledLogIds: cp.actionLogIds } : {}),
      },
    );
    this.checkpoint(cp.mode === 'cancel_decision' ? 'decision cancelled' : 'action undone');
    return {
      ok: true,
      view: this.projectAbilityView(playerId),
      events: [],
      calculations: [],
    };
  }

  dispatchPlayerAction(playerId: string, command: AbilityCommand): DispatchResult {
    if(shiftedRefillAwaitingEntry(this.state))return {ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],rejection:{code:'pending_window',message:'Finish global action phase refill first'}};
    if (this.standardOutcome()) return { ok:false, view:this.projectAbilityView(playerId), events:[], calculations:[],
      rejection:{code:'match_complete',message:'The match has ended'} };
    if (command?.type === 'undo_last_action') {
      if (Object.keys(command).some((k) => k !== 'type')) {
        return {
          ok: false,
          view: this.projectAbilityView(playerId),
          events: [],
          calculations: [],
          rejection: { code: 'invalid_command', message: 'Invalid undo_last_action command payload' },
        };
      }
      return this.executeUndoLastAction(playerId);
    }
    const undoBaseline = this.captureSafeUndoBaseline(playerId, command);
    const result = this.dispatchPlayerActionCore(playerId, command);
    this.finalizeSafeUndoCheckpoint(playerId, command, undoBaseline, result);
    if (result.ok) {
      return { ...result, view: this.projectAbilityView(playerId) };
    }
    return result;
  }

  private dispatchPlayerActionCore(playerId: string, command: AbilityCommand): DispatchResult {
    if (isRoundEndHandLimitDecision(this.state.abilityRuntime?.pendingDecision)) return this.submitRoundEndHandDiscard(playerId,command);
    if (isFouRescueDecision(this.state.abilityRuntime?.pendingDecision)) return this.submitFouRescue(playerId,command);
    if (nitocrisBurialPending(this.state) || (command?.type==='choose_target' && command.decisionId?.startsWith(NITO_MAGIC_CHOICE))) return this.submitNitocrisBurial(playerId,command);
    if (carmillaDeploymentAuthority(this.state)?.pending ||
        command?.type==='choose_target' && typeof command.decisionId==='string' && command.decisionId.startsWith(CARMILLA_DEPLOYMENT_OPTION))
      return this.submitCarmillaDeployment(playerId,command);
    const deploymentLock=carmillaDeploymentAuthority(this.state)?.locked;
    if (deploymentLock?.victimId===playerId && command?.type!=='deploy_player')
      return this.rejectCarmillaDeployment(playerId,'deployment_pending');
    if (tezcatS2Mode(this.state)?.collection ||
        (command?.type === 'choose_target' && Array.isArray(command.selectedIds) &&
          command.selectedIds.some(id => typeof id === 'string' && id.startsWith('tezcat-x:'))))
      return this.submitTezcatS2Choice(playerId, command);
    if (tezcatS2Mode(this.state)?.blocker) return { ok:false, view:this.projectAbilityView(playerId), events:[], calculations:[],
      rejection:{code:'battle_settling',message:'Mandatory battle settlement cannot safely continue'} };
    if (!command || typeof command !== 'object' || typeof command.type !== 'string') return dispatchAbilityCommand(this.state, playerId, command);
    if (this.battleSettlementInProgress() && !['choose_target', 'resolve_response', 'decline_this_window', 'pass'].includes(command.type)) {
      return { ok: false, view: this.projectAbilityView(playerId), events: [], calculations: [],
        rejection: { code: 'battle_settling', message: 'All battle decisions are complete; resolve the pending battle settlement' } };
    }
    if (this.priorityPlayer()?.id === playerId && !this.ensureTezcatS2OwnerBattleTurn()) return {
      ok:false, view:this.projectAbilityView(playerId), events:[], calculations:[],
      rejection:{code:'pending_window',message:'Resolve the mandatory battle interaction first'},
    };
    const moonRestart=sionMoonRestartPlan(this.state);
    if (!moonRestart && command.type === 'activate_ability' && command.abilityId === 'sion.s15.restart' &&
        getLegalActions(this.state,playerId).some(a=>a.type==='activate_ability' && a.abilityId===command.abilityId && a.cardInstanceId===command.cardInstanceId) &&
        this.state.players.some(p=>p.status==='active' && p.locationId==='moon_holy_grail' && !this.nativeDeploymentActions(p.id,true).length))
      return {ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],
        rejection:{code:'no_legal_target',message:'A Moon Cancer redeployment has no legal destination'}};
    const entryPending=this.state.abilityRuntime?.pendingDecision;
    if (entryPending?.amakusaDeploymentEntry) {
      if (command.type!=='choose_target' || playerId!==entryPending.controllerId ||
          command.decisionId!==entryPending.id || !Array.isArray(command.selectedIds) || command.selectedIds.length!==1 ||
          ![AMAKUSA_ENTRY_PAY,AMAKUSA_ENTRY_DECLINE].includes(command.selectedIds[0]!)) {
        return {ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],
          rejection:{code:'illegal_decision',message:'Battlefield entry choice is not available'}};
      }
      const {locationId,terrainBid,round}=entryPending.amakusaDeploymentEntry;
      delete this.state.abilityRuntime!.pendingDecision;
      const entry=quoteAmakusaVoluntaryEntry(this.state,playerId,locationId,playerId);
      if(command.selectedIds[0]===AMAKUSA_ENTRY_PAY && round===this.state.round.roundNumber &&
          entry?.affordable && entry.sourceId===entryPending.context.sourceCardId) {
        const result=this.dispatchDeployPlayer(playerId,locationId as LocationId,terrainBid,true);
        if(result.ok)return result;
        this.state.abilityRuntime!.pendingDecision=entryPending;
        return {...result,view:this.projectAbilityView(playerId)};
      }
      this.rejection=undefined;
      this.state.abilityRuntime!.revision++;
      return {ok:true,view:this.projectAbilityView(playerId),events:[],calculations:[]};
    }
    if (moonRestart && !this.hasPendingInteraction(this.state)) {
      if (command.type === 'deploy_player') return this.dispatchDeployPlayer(playerId,command.locationId as LocationId,command.terrainBid);
      return {ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],
        rejection:{code:'pending_window',message:'Resolve Moon Cancer redeployment first'}};
    }
    if (command.type === 'deploy_player') return this.dispatchDeployPlayer(playerId, command.locationId as LocationId, command.terrainBid);
    if(juliusPendingDeployment(this.state,playerId)&&!(command.type==='activate_ability'&&command.abilityId===JULIUS_DELAY&&canJuliusDelay(this.state,playerId,command.cardInstanceId))&&!this.hasPendingInteraction(this.state)&&!this.pendingHostDirectives().length)return {ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],rejection:{code:'incomplete_advance_deployment',message:'Complete deferred deployment first'}};
    const openingDeckReplacement = pendingMandatoryOpeningChoice(this.state);
    const openingCursor=kaynethCurrentOpeningCursor(this.state);
    const openingVolumen=openingCursor!==undefined&&!!this.state.abilityRuntime?.responseWindows.some(w=>
      isKaynethVolumenDrawWindow(w)&&validKaynethVolumenWindow(this.state,w,false,openingCursor));
    const openingVolumenRecycle=openingCursor!==undefined&&
      this.state.abilityRuntime?.pendingDecision?.context.abilityId==='kayneth.ascension.reveal-volumen'&&
      this.state.abilityRuntime.pendingDecision.interaction?.kind==='automatic_recycle_keep_v1';
    const owningDecision = this.state.abilityRuntime?.pendingDecision;
    const shiftedContinuation=activeShiftedRefillPending(this.state,owningDecision);
    const shiftedBefore=shiftedContinuation?new Set(this.state.cards.filter(c=>c.ownerPlayerId===shiftedContinuation.ownerId&&c.zone==='hand').map(c=>c.instanceId)):undefined;
    const shiftedDrawCursor=shiftedContinuation&&(owningDecision?.interaction?.kind==='participant_dispute_v1'||owningDecision?.interaction?.kind==='automatic_recycle_keep_v1'&&owningDecision.interaction.drawChain)?this.state.abilityRuntime!.events.length:undefined;
    const openingCrypterExpansion = command.type==='choose_target' && owningDecision?.target.id===PRE_DRAW_EXPANSION;
    const openingRani=command.type==='choose_target'&&[RANI_SITUATION_TARGET,RANI_EVENT_TARGET].includes(String(owningDecision?.target.id??''));
    const primaryAliceChoice = command.type === 'choose_target' && owningDecision?.target.id === 'alice_primary_battlefield';
    const privateFieldSelection = command.type === 'choose_target' && (primaryAliceChoice || isPrivateTableFieldChoice(owningDecision)||isDisputePrivateChoice(this.state,owningDecision));
    const privateInteractionMutation = privateFieldSelection || command.type === 'choose_target' &&
      (openingDeckReplacement !== undefined || [RANI_SITUATION_TARGET,RANI_PREDICTION_TARGET,RANI_EVENT_TARGET,KADOC_EXPAND_TARGET,KADOC_QUICK_TARGET].includes(String(owningDecision?.target.id??'')) || owningDecision?.interaction?.visibility === 'owner_only' || owningDecision?.target.id === NITO_RESTORE_TARGET || owningDecision?.target.id === 'sakura-corrosion-inherit' ||
       owningDecision?.target.id === 'tohno_exchange' && owningDecision.context.abilityId===TOHNO_COMMUNION ||
       (owningDecision?.target.visibility === 'private_to_controller' &&
         owningDecision.remainingEffects.some(effect => effect.type === 'bind_private_round_player')) ||
       owningDecision?.sharedAttackPayment !== undefined || owningDecision?.target.id === BABYLON_PAYMENT.id && owningDecision.context.abilityId === BABYLON_PAYMENT.id ||
       owningDecision?.target.id === SIEG_PAYMENT.id && owningDecision.context.abilityId === SIEG_PAYMENT.id);
    const resolvingReveal = matchReveal(this.state);
    const respondingToEventChallenge=this.state.abilityRuntime?.responseWindows[0]?.event.type===EVENT_PLACEMENT_REVEALED ||
      this.state.abilityRuntime?.pendingDecision?.context.event?.type===EVENT_PLACEMENT_REVEALED;
    const tezcatBeforeCommand = this.state.round.activePhase === 'battle' ? tezcatS2Mode(this.state) : undefined;
    const interruptedBattlefieldId = tezcatBeforeCommand?.committed?.battlefieldId;
    const committedBattleBeforeCommand = interruptedBattlefieldId &&
      this.state.battleResults.find(battle => battle.battlefieldId === interruptedBattlefieldId);
    const golemCloseChoice = command.type==='choose_target' &&
      this.state.abilityRuntime?.pendingDecision?.context.abilityId===GOLEM_CLOSE;
    const isAscensionSource = (id: unknown) => typeof id === 'string' && id.startsWith('master-ascension:');
    const ascensionCommand = ('cardInstanceId' in command && isAscensionSource(command.cardInstanceId)) ||
      (command.type === 'choose_target' && isAscensionSource(owningDecision?.context.sourceCardId));
    const beforeEventCount = this.state.abilityRuntime?.events.length ?? 0;
    const chainPreSnapshot = {
      publicEventDefinition: command.type==='activate_ability' ? this.state.eventPlacements.find(e=>
        e.visibility.scope==='public' && e.ruleInstanceId===command.cardInstanceId)?.eventCardId : undefined,
      attacks: this.state.abilityRuntime?.attackPlayFacts?.length ?? 0,
      sequence: this.state.abilityRuntime?.sequence ?? 0,
      beforeDecisionId: this.state.abilityRuntime?.pendingDecision?.id,
      beforeDecisionSourceCardId: owningDecision?.context.sourceCardId,
      beforeDecisionAbilityId: owningDecision?.context.abilityId,
      beforeResponseWindow: this.state.abilityRuntime?.responseWindows[0],
      beforeResponseIds: new Set((this.state.abilityRuntime?.responseWindows ?? []).map(w => w.id)),
      beforePublicCardIds: new Set(
        this.state.cards
          .filter(c => c.visibility.scope === 'public' && this.state.abilityRuntime?.cardState[c.instanceId]?.faceDown !== true)
          .map(c => c.instanceId),
      ),
    };
    const hiddenChainSource = 'cardInstanceId' in command && typeof command.cardInstanceId === 'string' && !chainPreSnapshot.beforePublicCardIds.has(command.cardInstanceId);
    const shot = command.type==='activate_ability' && command.abilityId==='support-shot.suppress' &&
      chainPreSnapshot.beforePublicCardIds.has(command.cardInstanceId) && this.state.cards.some(c=>c.instanceId===command.cardInstanceId &&
        c.controllerPlayerId===playerId && c.definitionId==='master.maiya.deck.support-shot') ? command : undefined;
    const terrainBefore=shot ? currentDeploymentBonus(this.state,playerId) : undefined;
    const result = dispatchAbilityCommand(this.state, playerId, command);
    if (!result.ok) {
      if (!privateInteractionMutation) this.record('dispatch_rejected', `${playerId}:${command.type}`, {
        command: hiddenChainSource || ascensionCommand || command.type === 'choose_target' || command.type === 'stage_attack_card' || command.type === 'play_card'
          ? { type: command.type, privateSelection: 'redacted' } : command,
        rejection: (hiddenChainSource || ascensionCommand) && result.rejection
          ? { code: result.rejection.code, message: 'That private action is not available' }
          : result.rejection,
      });
      return { ...result, view: this.projectSessionView(result.view) };
    }
    this.rejection = result.rejection;
    const sharedCommand = hiddenChainSource || ascensionCommand || privateInteractionMutation || this.state.abilityRuntime?.pendingDecision?.sharedAttackPayment || command.type === 'stage_attack_card'
      ? { type: command.type, privateSelection: 'redacted' }
      : command as Record<string, unknown>;
    const committedEvents = result.ok ? (this.state.abilityRuntime?.events.slice(beforeEventCount) ?? []) : [];
    // An observation for this command's resolution journal only, not a second public event or a gameplay modifier.
    let resolutionEvents=committedEvents;
    if(shot && terrainBefore!==undefined && committedEvents.some(e=>e.type==='effect_resolved' && e.sourceCardId===shot.cardInstanceId && e.abilityId===shot.abilityId)){
      const after=currentDeploymentBonus(this.state,playerId);
      if(after!==terrainBefore)resolutionEvents=[...committedEvents,{type:'support_shot_terrain_committed',abilityId:shot.abilityId,
        sourceCardId:shot.cardInstanceId,playerId,controllerId:playerId,before:terrainBefore,after,delta:after-terrainBefore}];
    }
    const newEvents = result.events.length ? this.withoutPrivateVisualReceipts(committedEvents) : [];
    const publicAtDispatch = (id: string | undefined) => Boolean(id && (chainPreSnapshot.beforePublicCardIds.has(id) ||
      this.state.cards.some(card => card.instanceId === id && card.visibility.scope === 'public' && this.state.abilityRuntime?.cardState[id]?.faceDown !== true)));
    const sharedEvents = privateFieldSelection ? [] : newEvents.filter(ev=>!isAscensionSource(ev.sourceCardId) && !isAscensionSource(ev.cardInstanceId)).map(ev => {
      const hiddenEventIdentity = Boolean((ev.sourceCardId && !publicAtDispatch(ev.sourceCardId)) ||
        (ev.cardInstanceId && !publicAtDispatch(ev.cardInstanceId)));
      return hiddenChainSource || privateInteractionMutation || hiddenEventIdentity ? { ...ev, visibility: ev.visibility ?? playerId } : ev;
    });
    if (tezcatBeforeCommand && this.state.round.activePhase === 'preparation') {
      const nativeRestart = newEvents.some(ev => ev.type === 'round_restarted_from_preparation');
      if (tezcatBeforeCommand.committed) {
        if (!committedBattleBeforeCommand ||
            !this.finishPaidTezcatS2AfterNurseryRestart(tezcatBeforeCommand.committed, committedBattleBeforeCommand, newEvents))
          tezcatS2PutMode(this.state, {...tezcatBeforeCommand, blocker:'restart_after_published_tezcat_settlement'});
      } else if (tezcatBeforeCommand.ready) {
        if (nativeRestart) tezcatS2PutMode(this.state, undefined);
        else tezcatS2PutMode(this.state, {...tezcatBeforeCommand, blocker:'unverified_round_restart'});
      }
      if (nativeRestart) this.record('round_restarted', `round ${this.state.round.roundNumber} restarted from preparation`);
    }
    const committedLog: Record<string, unknown> = {
      command: sharedCommand,
      ...(sharedEvents.length ? { events: sharedEvents as unknown as Record<string, unknown>[] } : {}),
      rejection: result.rejection,
    };
    this.record('dispatch_ok', `${playerId}:${command.type}`, committedLog);
    let chainOutcome: ReturnType<MatchSession['updateResolutionChainAfterCommand']>;
    if (result.ok) {
      this.syncMoonHolyGrailActivationEvent();
      chainOutcome = this.updateResolutionChainAfterCommand(playerId, command, resolutionEvents, chainPreSnapshot);
      const journal = privateFieldSelection ? [] : publicTableJournal(this.state, playerId, command, resolutionEvents, chainPreSnapshot,
        chainOutcome?.terminalNodes ?? [], !!(ascensionCommand || privateInteractionMutation || hiddenChainSource));
      if (journal.length) committedLog.tableJournal = journal;
      this.publishCommittedPublicBoardChanges(this.state,committedEvents);
      const boardReceipts=automaticEventReceipts(this.state,this.state.round.activePhase==='battle'?'battle':'action',committedEvents);
      if (boardReceipts.length) committedLog.automaticReceipts=boardReceipts;
      const sionExperience=sionTrainingExperienceReceipts(this.state,this.state.round.activePhase==='battle'?'battle':'action',committedEvents);
      if (sionExperience.length) this.record('automatic_settlement','sion_training_experience',{automaticReceipts:sionExperience});
      const privateFieldContext=privateFieldSelection&&owningDecision?.controllerId===playerId ? owningDecision.context : undefined;
      const privateJournal = ownerTableJournal(this.state,playerId,committedEvents,privateFieldContext &&
        {source:privateFieldContext.sourceCardId,ability:privateFieldContext.abilityId});
      if (privateJournal.length) committedLog.ownerTableJournal={viewerId:playerId,facts:privateJournal};
      const affectedJournal = committedEvents.flatMap<{viewerId:string;fact:Record<string,unknown>}>(event => {
        if (!event.playerId || !event.controllerId || event.visibility!==event.playerId ||
            !['opponent_skill_turned_face_down','opponent_category_banned'].includes(event.type)) return [];
        const source=this.state.cards.find(c=>c.instanceId===event.sourceCardId && c.visibility.scope==='public' &&
          this.state.abilityRuntime?.cardState[c.instanceId]?.faceDown!==true);
        const sourceName=source && this.state.abilityRuntime?.pack.cards[source.definitionId]?.name;
        const common={kind:'resolution',actor:event.controllerId,players:[event.playerId],
          ...(sourceName ? {publicSourceName:sourceName}:{}),
        };
        if (event.type==='opponent_category_banned') {
          const {category, expiresAtRound}=event.details??{};
          if (!category || !['seal','np','copy'].includes(category) || !Number.isSafeInteger(Number(expiresAtRound))) return [];
          return [{viewerId:event.playerId,fact:{...common,privateAbility:'opponent_category_banned',
            bannedCategory:category,expiresAtRound:Number(expiresAtRound)}}];
        }
        const target=this.state.cards.find(c=>c.instanceId===event.cardInstanceId && c.ownerPlayerId===event.playerId);
        if (!target) return [];
        const targetName=this.state.abilityRuntime?.pack.cards[target.definitionId]?.name;
        return [{viewerId:event.playerId,fact:{...common,privateAbility:'skill_turned_face_down',cards:[target.instanceId],
          ...(targetName ? {affectedCardName:targetName}:{}),
        }}];
      });
      if (affectedJournal.length) committedLog.affectedTableJournal=affectedJournal;
      this.currentVisualChainMeta = chainOutcome?.visualMeta;
      try {
        if (!privateFieldSelection && newEvents.length) this.captureAbilityVisualEvents(playerId, newEvents);
        // Private dispatches can suppress raw events; use only the same sanitized journal fact.
        for (const fact of journal) if (fact.kind==='waver_investigation_topdeck') this.emitCommittedTableObservation(fact);
        if (!this.state.abilityRuntime?.pendingDecision?.sharedAttackPayment && (command.type === 'confirm_staged_attack' || command.type === 'play_card') &&
            !newEvents.some(ev => ev.type === 'card_played' || ev.type === 'on_card_played')) {
          const loc = this.state.players.find(p => p.id === playerId)?.locationId;
          this.emitVisualEvent({
            kind: 'card_played',
            actorPlayerId: playerId,
            ...(loc ? { locationId: loc } : {}),
            visibility: 'public',
          });
        }
      } finally {
        this.currentVisualChainMeta = undefined;
      }
      // Keep volunteer settlement private, but show its independently public close when the chain is private.
      for (const event of committedEvents) {
        const selfClose = committedPublicP05SelfClose(this.state,event,chainPreSnapshot.beforePublicCardIds);
        const close = selfClose ?? committedPublicVolunteerSkillClose(event, chainPreSnapshot.beforePublicCardIds);
        if (!close || !selfClose && chainOutcome?.terminalNodes.some(node =>
          !node.privateToActor && node.effectOutcome === 'applied' &&
          node.sourceCardInstanceId === close.sourceCardId && node.abilityId === close.abilityId &&
          node.targetCardInstanceIds?.includes(close.cardInstanceId))) continue;
        this.emitVisualEvent({
          kind: 'skill_effect_feedback', actorPlayerId: close.controllerId, targetPlayerIds: [close.playerId],
          cardInstanceId: close.sourceCardId, abilityId: close.abilityId, targetCardInstanceIds: [close.cardInstanceId],
          ...(close.battlefieldId ? {locationId: close.battlefieldId as LocationId} : {}),
          summaryZh: close.cardName ? '关闭「' + close.cardName + '」' : '关闭公开技能牌',
          effectOutcome: 'applied', visibility: 'public', _publicCardIds: [close.sourceCardId, close.cardInstanceId],
        } as Omit<ProjectedVisualEvent, 'eventId' | 'seq'>);
      }
      if (chainOutcome) {
        for (const terminal of chainOutcome.terminalNodes) {
          this.emitVisualEvent({
            kind: 'chain_node_updated',
            chainId: chainOutcome.chainId,
            nodeId: terminal.nodeId,
            ...(terminal.parentNodeId ? { parentNodeId: terminal.parentNodeId } : {}),
            resolutionStatus: terminal.status,
            ...(terminal.effectOutcome ? { effectOutcome: terminal.effectOutcome } : {}),
            ...(terminal.negatedByNodeId ? { negatedByNodeId: terminal.negatedByNodeId } : {}),
            ...(terminal.actorPlayerId ? { actorPlayerId: terminal.actorPlayerId } : {}),
            ...(terminal.sourceCardInstanceId ? { cardInstanceId: terminal.sourceCardInstanceId } : {}),
            ...(terminal.responseCardInstanceId ? { responseCardInstanceId: terminal.responseCardInstanceId } : {}),
            ...(terminal.abilityId ? { abilityId: terminal.abilityId } : {}),
            ...(terminal.abilityCategory ? { abilityCategory: terminal.abilityCategory } : {}),
            ...(terminal.targetCardInstanceIds?.length ? { targetCardInstanceIds: [...terminal.targetCardInstanceIds] } : {}),
            ...(terminal.affectedLocationIds?.length ? { affectedLocationIds: [...terminal.affectedLocationIds] } : {}),
            _nodeKind: terminal.kind,
            ...(chainOutcome.publicCardIds.size ? { _publicCardIds: [...chainOutcome.publicCardIds] } : {}),
            visibility: privateFieldSelection || terminal.privateToActor ? 'owner_only' : 'public',
          } as Omit<ProjectedVisualEvent, 'eventId' | 'seq'>);
        }
      }
    }
    this.consumeAppliedDirectives();
    if(result.ok&&shiftedContinuation&&command.type==='choose_target'){
      const fresh=shiftedDrawCursor!==undefined?this.state.abilityRuntime!.events.slice(shiftedDrawCursor).filter(e=>e.type===DRAW_BONUS_FACT&&e.playerId===shiftedContinuation.ownerId).map(e=>e.cardInstanceId!):this.state.cards.filter(c=>c.ownerPlayerId===shiftedContinuation.ownerId&&c.zone==='hand'&&!shiftedBefore!.has(c.instanceId)).map(c=>c.instanceId);
      if(fresh.length)this.recordOpeningDraw(this.state,shiftedContinuation.ownerId,fresh,3,shiftedContinuation);
      if(this.hasPendingInteraction(this.state))pauseShiftedRefill(this.state,shiftedContinuation);
      else {finishShiftedRefill(this.state,shiftedContinuation);this.finishActionReveal();}
    }
    const ashwatthamaExtraSit = command.type === 'choose_target' && owningDecision?.target.id === ASHWATTHAMA_EXTRA_SITUATION_TARGET;
    if (result.ok && ashwatthamaExtraSit) {
      const latestId = this.state.extraActiveSituationCardIds?.[this.state.extraActiveSituationCardIds.length - 1];
      const extraSit = latestId ? situationById.get(latestId) : undefined;
      if (extraSit) this.applyExtraSituation(this.state, extraSit);
    }
    if (result.ok && (resolvingReveal || openingRani || openingCrypterExpansion || openingDeckReplacement || openingVolumen || openingVolumenRecycle || respondingToEventChallenge || ashwatthamaExtraSit) && !this.hasPendingInteraction(this.state)) {
      if (this.state.round.activePhase === 'round_start') this.startRound(this.state.round.roundNumber, this.state, this.state.round.startingSeat);
      // An R9 event revealed during deployment pauses the already-committed seat.
      if (respondingToEventChallenge && this.state.round.activePhase === 'advance' &&
          blankEarthIsCurrent(this.state) && this.priorityPlayer()?.locationId) this.advanceToNextDecision();
      if (this.state.round.activePhase === 'action' && (resolvingReveal || modeStateOf(this.state).challengeOpeningResume === true)) {
        delete modeStateOf(this.state).challengeOpeningResume;
        this.finishActionReveal();
      }
    }
    if (sionMoonRestartPlan(this.state)) advanceSionMoonRestart(this.state);
    if (primaryAliceChoice && !this.hasPendingInteraction(this.state)) this.resolveBattlePhase();
    if (golemCloseChoice && !this.hasPendingInteraction(this.state) && !sionMoonRestartPlan(this.state)) this.advanceToNextDecision();
    const tezcatOptIn = result.ok && command.type==='activate_ability' && command.abilityId===TEZCAT_S2_ABILITY_ID;
    if (tezcatOptIn) this.ensureTezcatS2OwnerBattleTurn();
    if(result.ok){this.settleJuliusUnavailability();this.resumeJuliusActionStart();}
    if (result.ok && !this.completeIliyaHeavensCup()) {
      if (readMorganIdealOutcome(this.state) || readSaberExcaliburVictory(this.state) || readLionKingRhongomyniadVictory(this.state)) {
        this.stopReason = 'match_complete';
        this.ensureFinalScoring();
      } else this.checkpoint(`${playerId}:${command.type}`);
    }
    // This private success path is consumed only by dispatchPlayerAction. Its
    // intermediate native view is discarded: the outer command projects once
    // after finalizing safe undo against the committed Session state.
    return { ...result, events:this.withoutPrivateVisualReceipts(result.events) };
  }

  dispatchPlayerCommand(playerId: string, command: AbilityCommand): DispatchResult {
    return this.dispatchPlayerAction(playerId, command);
  }

  legalDeploymentActions(playerId: string): LegalAction[] {
    if (sionMoonRestartPlan(this.state)) return this.hasPendingInteraction(this.state) ? [] : this.nativeDeploymentActions(playerId);
    const mode=carmillaDeploymentAuthority(this.state);
    if (mode?.pending) return [];
    return this.nativeDeploymentActions(playerId).filter(a=>mode?.locked?.victimId!==playerId ||
      a.type==='deploy_player' && a.locationId===mode.locked.locationId);
  }

  private nativeDeploymentActions(playerId: string, moonRestartPreview = false): LegalAction[] {
    const player = this.state.players.find((candidate) => candidate.id === playerId && candidate.status === 'active');
    const moon=sionMoonRestartPlan(this.state);
    const restart=this.state.round.activePhase==='battle' && (moonRestartPreview || moon?.ordered[moon.cursor]===playerId) && player?.locationId==='moon_holy_grail';
    const julius=juliusPendingDeployment(this.state,playerId);
    if(julius&&(this.hasPendingInteraction(this.state)||this.pendingHostDirectives().length||matchReveal(this.state)||shiftedRefillAwaitingEntry(this.state)))return [];
    if (!player || (moon || moonRestartPreview ? !restart : (!julius&&this.state.round.activePhase !== 'advance') || this.priorityPlayer()?.id !== playerId || !!player.locationId || juliusSkipsAdvance(this.state,playerId) || hasJinakoSkippedDeployment(this.state,playerId)) ||
        rulerSealMovementLocked(this.state, playerId)) return [];
    const closedLocations = new Set((modeStateOf(this.state).closedLocations as LocationId[] | undefined) ?? []);
    const legalLocations = getEnabledLocations(this.state.map, this.state.locationConfig)
      .filter((location) => !closedLocations.has(location.id))
      .filter((location) => location.id !== 'recon' && (!restart || location.id !== 'moon_holy_grail'))
      .filter((location) => {
        const occupyingPlayerIds = this.state.players
          .filter((candidate) => candidate.id !== playerId && candidate.status === 'active' && candidate.locationId === location.id)
          .map((candidate) => candidate.id);
        if (location.id === 'magic_workshop' && fujinoPhysicalInjury(this.state,playerId,'stomach') &&
            workshopSlotForDeployment(this.state,playerId) < 0) return false;
        if (location.tags.includes('battlefield') && !stomachAllowsBattlefieldDeployment(this.state,playerId,location.id)) return false;
        return canOccupyLocationInState(this.state, {
          map: this.state.map,
          config: this.state.locationConfig,
          locationId: location.id,
          movingPlayerId: playerId,
          occupyingPlayerIds,
          ...(this.state.ruleOverrides ? { ruleOverrides: this.state.ruleOverrides } : {}),
        });
      });
    const replacementLocations = this.structuralDeploymentReplacementLocations(playerId, legalLocations.map((location) => location.id));
    const mustBattlefield = this.state.ruleOverrides?.mustDeployToBattlefieldPlayerIds?.includes(playerId);
    const resolve=committedGoredolfResolve(this.state,playerId);
    const filteredLocations = mustBattlefield || resolve ? legalLocations.filter(location=>location.tags.includes('battlefield') ||
      (!!resolve && !mustBattlefield && location.id==='magic_workshop' && workshopActive(this.state,location.id))) : legalLocations;
    const candidates = (replacementLocations.length
      ? filteredLocations.filter((location) => replacementLocations.includes(location.id))
      : filteredLocations).filter(location=>!julius||location.tags.includes('battlefield')||location.id==='magic_workshop'&&juliusWorkshopAllowed(this.state,playerId));
    return candidates.filter(location=>quoteAmakusaVoluntaryEntry(this.state,playerId,location.id,playerId)?.affordable!==false &&
      player.mana>=neutralIntimidationEntryFee(this.state,playerId,player.locationId,location.id)).flatMap((location) => {
      const entryManaCost=neutralIntimidationEntryFee(this.state,playerId,player.locationId,location.id);
      const entryCost=entryManaCost?{entryManaCost}:{};
      const slotCount = terrainSlotCount(this.state, location.id);
      if (!slotCount) return [{ type: 'deploy_player' as const, locationId: location.id, ...entryCost }];
      const slots = deploymentSlots(this.state, playerId, location.id, slotCount, 0);
      if (slots.maxBid === 0) return [{ type: 'deploy_player' as const, locationId: location.id, ...entryCost }];
      const maxBid = Math.min(slots.maxBid, player.vp);
      // Zero payment/no terrain remains legal battlefield entry; payment is a choice.
      return Array.from({length:maxBid+1},(_,bid)=>({type:'deploy_player' as const,locationId:location.id,terrainBid:bid,maxTerrainBid:maxBid,...entryCost}));
    });
  }

  private structuralDeploymentReplacementLocations(playerId: string, legalLocationIds: LocationId[]): LocationId[] {
    const player = this.state.players.find((candidate) => candidate.id === playerId);
    if (!player) return [];
    const hasReplacement = this.state.cards.some((card) =>
      card.controllerPlayerId === playerId &&
      ['skill', 'field'].includes(card.zone) &&
      (this.state.abilityRuntime?.pack.cards[card.definitionId]?.abilities ?? []).some((ability) =>
        (card.ownerPlayerId === playerId && isAcceptedLowerVpLoneBattlefieldDeploymentAbility(ability)) ||
        ability.effects.some((effect) =>
          effect.type === 'deployment_rule_override' &&
          effect.rule === 'must_deploy_to_lower_vp_lone_battlefield') ||
        ability.ruleModifiers.some((modifier) =>
          modifier.operation === 'require' && modifier.rule === 'deployment.requirement')));
    if (!hasReplacement) return [];
    const enabledBattlefields = getEnabledLocations(this.state.map, this.state.locationConfig)
      .filter((location) => location.tags.includes('battlefield'))
      .map((location) => location.id);
    return [...new Set(this.state.players
      .filter((candidate) =>
        candidate.id !== playerId &&
        candidate.status === 'active' &&
        candidate.locationId &&
        enabledBattlefields.includes(candidate.locationId) &&
        legalLocationIds.includes(candidate.locationId) &&
        candidate.vp < player.vp &&
        this.state.players.filter((other) =>
          other.status === 'active' &&
          other.locationId === candidate.locationId).length === 1)
      .map((candidate) => candidate.locationId as LocationId))];
  }

  private projectAbilityView(playerId: string, nativeView = projectAbilityState(this.state, playerId)): AbilityPlayerView {
    if(shiftedRefillAwaitingEntry(this.state))return {...nativeView,legalActions:[]};
    const moon=sionMoonRestartPlan(this.state);
    if (moon && !this.hasPendingInteraction(this.state)) return {...nativeView,legalActions:this.legalDeploymentActions(playerId)};
    const nitocris=nitocrisBurialPending(this.state);
    if(nitocris) {
      const view={...nativeView,legalActions:[] as LegalAction[]};
      delete view.pendingDecision;delete view.responseWindow;
      if(nitocris.controllerId===playerId){
        const candidates=nitocris.rows.map(r=>r.id);
        view.pendingDecision={id:nitocris.id,candidates,min:1,max:1,template:'target',
          sourceCardInstanceId:nitocris.sourceId,abilityId:NITO_MAGIC_ABILITY,createdRevision:nativeView.revision,
          visibility:'owner_only',cancelPolicy:'forbidden'};
        view.legalActions=[{type:'choose_target',decisionId:nitocris.id,candidates,min:1,max:1}];
      }
      return view;
    }
    const carmilla=carmillaDeploymentAuthority(this.state);
    if (carmilla?.pending || carmilla?.locked) {
      const view={...nativeView,legalActions:this.legalDeploymentActions(playerId)};
      delete view.pendingDecision;
      delete view.responseWindow;
      if(carmilla.pending?.issuerId===playerId) {
        const pending=carmilla.pending;
        const candidates=pending.manaPayment
          ? this.carmillaDeploymentPaymentCandidates(pending)
          : [CARMILLA_DEPLOYMENT_DECLINE,...this.carmillaDeploymentLocations(pending.victimId).map(location=>CARMILLA_DEPLOYMENT_OPTION+location)];
        view.pendingDecision={id:pending.id, candidates, min:1, max:1, template:'target',
          sourceCardInstanceId:pending.sourceInstanceId, abilityId:pending.manaPayment?AMAKUSA_MANA_ABILITY:CARMILLA_DEPLOYMENT_ABILITY,
          createdRevision:nativeView.revision, visibility:'owner_only', cancelPolicy:'forbidden'};
        view.legalActions=[{type:'choose_target', decisionId:pending.id, candidates, min:1, max:1}];
      }
      return view;
    }
    const tezcatMode = tezcatS2Mode(this.state);
    if (tezcatMode?.collection || tezcatMode?.blocker) {
      const view = { ...nativeView, legalActions: [] as LegalAction[] };
      delete view.pendingDecision;
      delete view.responseWindow;
      const own = this.tezcatS2PrivateView(playerId);
      if (!tezcatMode.blocker && own && own.chosenX === null && tezcatMode.collection) {
        const candidates = Array.from({length: own.maxX + 1}, (_, i) => `tezcat-x:${i}`);
        view.pendingDecision = {
          id: own.planId, candidates, min: 1, max: 1, template: 'target',
          sourceCardInstanceId: tezcatMode.collection.battle.sourceCardInstanceId,
          abilityId: TEZCAT_S2_ABILITY_ID, createdRevision: nativeView.revision,
          visibility: 'owner_only', cancelPolicy: 'forbidden',
        };
        view.legalActions = [{ type: 'choose_target', decisionId: own.planId, candidates, min: 1, max: 1 }];
      }
      return view;
    }
    const view = this.projectSessionView(nativeView);
    const deploymentActions = this.legalDeploymentActions(playerId);
    if(juliusPendingDeployment(this.state,playerId) && !this.hasPendingInteraction(this.state) && !this.pendingHostDirectives().length) return {...view,legalActions:[...deploymentActions,...view.legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId===JULIUS_DELAY&&canJuliusDelay(this.state,playerId,a.cardInstanceId))]};
    const undoActions: LegalAction[] =
      this.canUndoLastAction(playerId) && this.safeUndoCheckpoint
        ? [{ type: 'undo_last_action', mode: this.safeUndoCheckpoint.mode, labelZh: this.safeUndoCheckpoint.labelZh }]
        : [];
    return deploymentActions.length || undoActions.length
      ? { ...view, legalActions: [...deploymentActions, ...view.legalActions, ...undoActions] }
      : view;
  }

  private projectSessionView(view: AbilityPlayerView): AbilityPlayerView {
    if (this.standardOutcome()) return { ...view, legalActions: [] };
    if (this.battleSettlementInProgress()) view.legalActions = view.legalActions.filter(action =>
      ['choose_target', 'resolve_response', 'decline_this_window'].includes(action.type));
    if (this.state.round.activePhase === 'action' || this.state.round.activePhase === 'battle') {
      const targetPlayerIds = this.state.round.activePhase === 'battle'
        ? view.players.map(player => player.id)
        : view.players.filter(player => player.id === view.presenceConcealment?.playerId ||
          actionTurnProgress(this.state, player.id)?.regularPlay === 'complete').map(player => player.id);
      const breakdowns = projectCurrentPlayerPowerBreakdowns(this.state, targetPlayerIds);
      for (const projectedPlayer of view.players) {
        const breakdown = breakdowns[projectedPlayer.id];
        if (breakdown !== undefined) projectedPlayer.totalPower = breakdown.effectivePower;
      }
      if (Object.keys(breakdowns).length) view.battlePowerBreakdownsByPlayer = breakdowns;
    }
    return view;
  }

  private battleScoringBarrierReached(): boolean {
    const terminalId = `battle-phase:${this.state.round.roundNumber}:after_battle_ended`;
    return this.state.abilityRuntime?.pendingBattleTerminalEvent?.id === terminalId ||
      doHasProcessedEvent(this.state.abilityRuntime?.processedEvents, terminalId) ||
      this.logs.some(entry => entry.round === this.state.round.roundNumber && entry.type === 'battle_post_scoring_barrier_open');
  }

  private battleSettlementInProgress(): boolean {
    if (this.state.round.activePhase !== 'battle') return false;
    if (this.battleScoringBarrierReached()) return true;
    for (let i = this.logs.length - 1; i >= 0; i--) {
      const entry = this.logs[i]!;
      if (entry.round !== this.state.round.roundNumber) continue;
      if (entry.type === 'round_restarted') return false;
      if (entry.type === 'battle_decisions_completed') return true;
    }
    return false;
  }

  private carmillaDeploymentLocations(victimId:string):LocationId[] {
    return [...new Set(this.nativeDeploymentActions(victimId).flatMap(a=>a.type==='deploy_player'?[a.locationId as LocationId]:[]))];
  }

  private carmillaDeploymentIssuer(victimId:string) {
    const r=this.state.abilityRuntime;
    const issuerId=this.state.servantOwnership?.['servant.carmilla'];
    const issuer=this.state.players.find(p=>p.id===issuerId&&p.status==='active'&&p.servantCardId==='servant.carmilla');
    if(!r || r.preventEffects || !issuer || issuer.id===victimId ||
        (quoteOwnManaPayment(this.state,issuer.id,2)===undefined &&
          (quoteOwnManaPayment(this.state,issuer.id,1)===undefined || !quoteAmakusaMana(this.state,issuer.id))) ||
        !isCarmillaDeploymentSource(r.pack.cards[CARMILLA_DEPLOYMENT_SOURCE]) ||
        !hasCarmillaVampirismReceipt(this.state,issuer.id,victimId)) return;
    const sources=this.state.cards.filter(c=>{
      const physical=r.cardState[c.instanceId];
      if(c.definitionId!==CARMILLA_DEPLOYMENT_SOURCE || c.ownerPlayerId!==issuer.id || c.controllerPlayerId!==issuer.id ||
          c.generatedBy!==undefined || physical?.temporaryAttack!==undefined) return false;
      // §4.3: the printed pure passive also functions in hand/skill. A
      // battlefield instance has to be an active, face-up physical attack.
      return c.zone==='hand' || c.zone==='skill' ||
        c.zone==='attack_area' && physical?.active===true && physical.faceDown===false;
    });
    if(sources.length!==1) return;
    return {issuer,source:sources[0]!};
  }

  private carmillaDeploymentPaymentCandidates(pending:NonNullable<CarmillaDeploymentAuthority['pending']>):string[] {
    const payment=pending.manaPayment!;
    const issuer=this.carmillaDeploymentIssuer(pending.victimId);
    if(!issuer || issuer.source.instanceId!==pending.sourceInstanceId ||
        !this.carmillaDeploymentLocations(pending.victimId).includes(payment.locationId)) return [AMAKUSA_MANA_CANCEL];
    const ownQuote=quoteOwnManaPayment(this.state,pending.issuerId,2);
    const live=ownQuote===0 ? undefined : quoteAmakusaMana(this.state,pending.issuerId);
    return [
      ...(live?.leaderId===payment.lenderId && live.sourceId===payment.fundingSourceId && issuer.issuer.mana>=1 ? [payment.lenderId] : []),
      ...(ownQuote!==undefined ? [AMAKUSA_MANA_SELF] : []),
      AMAKUSA_MANA_CANCEL,
    ];
  }

  private openCarmillaDeploymentOffer(victimId:string):boolean {
    // The printed passive and its persisted authority are advance-only. Native
    // deferred deployments in action/battle must not open an invisible offer.
    if(this.state.round.activePhase!=='advance')return false;
    const current=carmillaDeploymentAuthority(this.state);
    if(current?.handled.includes(victimId) || !this.carmillaDeploymentLocations(victimId).length) return false;
    const source=this.carmillaDeploymentIssuer(victimId);
    if(!source || !this.isHumanPlayer(source.issuer.id)) return false; // Optional effect: default AI declines.
    modeStateOf(this.state).carmillaDeploymentChoice={
      round:this.state.round.roundNumber, handled:[...(current?.handled??[])],
      pending:{id:CARMILLA_DEPLOYMENT_OPTION+createOpponentCloseToOnePersistenceScope(),
        issuerId:source.issuer.id,victimId,sourceInstanceId:source.source.instanceId},
    } satisfies CarmillaDeploymentAuthority;
    this.state.abilityRuntime!.revision++;
    return true;
  }

  private rejectCarmillaDeployment(playerId:string,code:string):DispatchResult {
    return {ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],
      rejection:{code,message:'That deployment choice is not available'}};
  }

  private submitCarmillaDeployment(playerId:string,command:AbilityCommand):DispatchResult {
    const mode=carmillaDeploymentAuthority(this.state), pending=mode?.pending;
    if(!pending || this.priorityPlayer()?.id!==pending.victimId || pending.issuerId!==playerId ||
        command?.type!=='choose_target' || command.decisionId!==pending.id ||
        !Array.isArray(command.selectedIds) || command.selectedIds.length!==1)
      return this.rejectCarmillaDeployment(playerId,'illegal_target');
    const selection=command.selectedIds[0];
    const loanChoice=pending.manaPayment;
    if(loanChoice&&selection===AMAKUSA_MANA_CANCEL){
      delete pending.manaPayment;
      pending.id='carmilla-deployment:'+this.state.round.roundNumber+':'+(++this.state.abilityRuntime!.revision);
      return {ok:true,view:this.projectAbilityView(playerId),events:[],calculations:[]};
    }
    if(loanChoice&&selection!==AMAKUSA_MANA_SELF&&selection!==loanChoice.lenderId)
      return this.rejectCarmillaDeployment(playerId,'illegal_target');
    const choice=selection!==CARMILLA_DEPLOYMENT_DECLINE;
    const issuer=choice?this.carmillaDeploymentIssuer(pending.victimId):undefined;
    const location=choice?this.carmillaDeploymentLocations(pending.victimId)
      .find(id=>loanChoice?id===loanChoice.locationId:selection===CARMILLA_DEPLOYMENT_OPTION+id):undefined;
    if(choice&&(!location || !issuer || issuer.source.instanceId!==pending.sourceInstanceId))
      return this.rejectCarmillaDeployment(playerId,'illegal_deployment');
    if(issuer&&location) {
      const ownQuote=quoteOwnManaPayment(this.state,playerId,2);
      const live=ownQuote===0 ? undefined : quoteAmakusaMana(this.state,playerId);
      if(!loanChoice&&live){
        pending.manaPayment={locationId:location,lenderId:live.leaderId,fundingSourceId:live.sourceId};
        pending.id='carmilla-payment:'+this.state.round.roundNumber+':'+(++this.state.abilityRuntime!.revision);
        return {ok:true,view:this.projectAbilityView(playerId),events:[],calculations:[]};
      }
      if(loanChoice&&selection===loanChoice.lenderId){
        if(!live||live.leaderId!==loanChoice.lenderId||live.sourceId!==loanChoice.fundingSourceId||issuer.issuer.mana<1)
          return this.rejectCarmillaDeployment(playerId,'insufficient_mana');
        const paid=debitManaPayment(this.state,playerId,1);
        commitAmakusaMana(this.state,live);
        notifyManaSpent(this.state,playerId,paid);
        notifyManaSpent(this.state,live.leaderId,1);
      }else{
        if(ownQuote===undefined)return this.rejectCarmillaDeployment(playerId,'insufficient_mana');
        spendMana(this.state,playerId,2);
      }
      // §11.3: a hidden passive source is shown only when it actually affects the game.
      issuer.source.visibility={scope:'public',revealReason:'carmilla-deployment'};
      const r=this.state.abilityRuntime!;
      const exposures=(r.cardExposureLedger??=[]);
      const shown=exposures.find(e=>e.instanceId===issuer.source.instanceId);
      if(shown)Object.assign(shown,{scope:'public',viewerIds:[],ownerNotified:true});
      else exposures.push({instanceId:issuer.source.instanceId,definitionId:issuer.source.definitionId,
        ownerPlayerId:playerId,scope:'public',viewerIds:[],ownerNotified:true,firstExposedRound:this.state.round.roundNumber});
      this.record('deployment_location_chosen',`${pending.victimId}:selected ${location}`,
        {playerId:pending.victimId,controllerId:playerId,locationId:location});
    }
    modeStateOf(this.state).carmillaDeploymentChoice={
      round:this.state.round.roundNumber, handled:[...mode!.handled,pending.victimId],
      ...(location?{locked:{victimId:pending.victimId,locationId:location}}:{}),
    } satisfies CarmillaDeploymentAuthority;
    this.state.abilityRuntime!.revision++;
    return {ok:true,view:this.projectAbilityView(playerId),events:[],calculations:[]};
  }

  private dispatchDeployPlayer(playerId: string, locationId: LocationId, terrainBid?: number, confirmedEntry=false): DispatchResult {
    const view = () => this.projectAbilityView(playerId);
    const rejection = (code: string, message: string): DispatchResult => {
      this.rejection = { code, message };
      if (!sionMoonRestartPlan(this.state)) this.record('dispatch_rejected', `${playerId}:deploy_player`, { locationId, rejection: this.rejection });
      return {
        ok: false,
        view: view(),
        events: this.withoutPrivateVisualReceipts(redactCarmillaVampirismReceipts(this.state.abilityRuntime?.events ?? [],playerId)),
        calculations: this.state.abilityRuntime?.calculations.find((entry) => entry.controllerId === playerId)?.lines ?? [],
        rejection: this.rejection,
      };
    };
    const priority = this.priorityPlayer();
    const moon=sionMoonRestartPlan(this.state);
    const restart=this.state.round.activePhase==='battle' && moon?.ordered[moon.cursor]===playerId;
    if (!restart && (moon || !priority || priority.id !== playerId)) return rejection('not_priority_player', 'Only the current deployment player can deploy');
    const julius=juliusPendingDeployment(this.state,playerId);
    if (!restart && !julius && this.state.round.activePhase !== 'advance') return rejection('wrong_phase', 'Deployment is only available during the advance phase');
    if (this.state.abilityRuntime?.pendingDecision || this.state.abilityRuntime?.responseWindows.length || this.pendingHostDirectives().length) {
      return rejection('pending_window', 'Resolve the current interaction window or host directive before deployment');
    }
    if (!this.legalDeploymentActions(playerId).some((action) => action.type === 'deploy_player' && action.locationId === locationId)) {
      return rejection('illegal_deployment', 'Selected deployment location is not legal');
    }
    const player = this.state.players.find((candidate) => candidate.id === playerId)!;
    const slotCount = terrainSlotCount(this.state, locationId);
    const workshopSlot = locationId === 'magic_workshop' ? workshopSlotForDeployment(this.state,playerId) : undefined;
    let paidBid = 0;
    if (terrainBid !== undefined && (!Number.isSafeInteger(terrainBid) || terrainBid < 0)) return rejection('invalid_bid','Terrain bid must be a non-negative safe integer');
    const slots = deploymentSlots(this.state,playerId,locationId,slotCount,terrainBid ?? 0);
    if ((terrainBid ?? 0) > slots.maxBid) return rejection('invalid_bid','Terrain bid exceeds the rule maximum');
    if ((terrainBid ?? 0) > player.vp) return rejection('insufficient_vp','Not enough victory points for the terrain bid');
    paidBid = terrainBid ?? 0;
    // Only an authentic legal deployment attempt is "about to deploy". Do not
    // persist or disclose the target's abandoned location/bid in the offer.
    if(!restart && this.openCarmillaDeploymentOffer(playerId))
      return {ok:true,view:view(),events:[],calculations:[]};
    const carmilla=carmillaDeploymentAuthority(this.state);
    if(carmilla?.locked?.victimId===playerId)delete carmilla.locked;
    const entry=quoteAmakusaVoluntaryEntry(this.state,playerId,locationId,playerId);
    if(entry&&!entry.affordable)return rejection('insufficient_command_seals','Not enough command seals to enter this battlefield');
    const entryManaCost=neutralIntimidationEntryFee(this.state,playerId,player.locationId,locationId);
    if(player.mana<entryManaCost)return rejection('insufficient_mana','Not enough mana for the additional battlefield entry fee');
    if(entry && !confirmedEntry){
      this.rejection=undefined;
      this.state.abilityRuntime!.revision++;
      this.state.abilityRuntime!.pendingDecision=amakusaDeploymentEntryDecision(this.state,playerId,locationId,terrainBid)!;
      return {ok:true,view:view(),events:[],calculations:[]};
    }
    const eventStart=this.state.abilityRuntime?.events.length ?? 0;
    const from=player.locationId, manaBefore=player.mana;
    const seals=()=>Number((player as {commandSpells?:number}).commandSpells??3), sealsBefore=seals();
    const deploymentFacts: (AutomaticReceipt|undefined)[]=[];
    const lastSeal=entry?debitAmakusaVoluntaryEntry(this.state,entry):false;
    if(entryManaCost)spendMana(this.state,playerId,entryManaCost);
    deploymentFacts.push(automaticResource('deployment',{kind:'location',id:locationId},playerId,'mana',manaBefore,player.mana),
      entry ? automaticResource('deployment',{kind:'ability',id:entry.sourceId,abilityId:'amakusa.s3.voluntary-entry'},
        playerId,'command_seals',sealsBefore,seals()) : undefined);
    const deploymentChangedLocation = player.locationId !== locationId;
    releaseTerrain(this.state,playerId);
    player.locationId = locationId;
    if (paidBid > 0) {
      const bid = commitVictoryPoints(this.state, {playerId, after: Math.max(0, player.vp - paidBid),
        semantic: 'cost', controllerId: playerId, details: {reason: 'deployment_bid', locationId}});
      this.record('deployment_bid_paid', `${playerId}:paid ${-bid.delta} VP at ${locationId}`, { playerId, locationId, bid: -bid.delta,
        automaticReceipts:[automaticResource('deployment',{kind:'bid',id:locationId},playerId,'vp',bid.before,bid.after)].filter(Boolean) });
    }
    this.rejection = undefined;
    this.state.abilityRuntime!.revision++;
    if(julius)completeJuliusDeployment(this.state,playerId,locationId);
    if (deploymentChangedLocation) deploymentFacts.push(automaticReceipt('deployment',{kind:'location',id:locationId},playerId,
      {kind:'deployment',to:locationId,...(from?{from}:{})}));
    this.record('player_deployed', `${playerId}:deployed to ${locationId}`, { playerId, locationId,
      automaticReceipts:deploymentFacts.filter(Boolean) });
    if(lastSeal) processAbilityEvent(this.state,{id:'empty-seals-deploy:'+this.state.round.roundNumber+':'+playerId,type:'after_controller_loses_all_command_seals',playerId});
    this.applyDeploymentLocationReward(playerId, locationId, workshopSlot);
    const deployedLocation = getEnabledLocations(this.state.map, this.state.locationConfig).find((location) => location.id === locationId);
    const eventScope=restart?`moon-restart:${moon.sourceId}:${moon.round}:`:'';
    processAbilityEvent(this.state, { id: restart?`${eventScope}deploy-location:${this.state.round.roundNumber}:${playerId}`:nativeRoundAttemptEventId(this.state,'deploy-location',playerId), type: 'after_player_deployed_to_location', playerId, locationId, locationChanged: deploymentChangedLocation });
    if (deployedLocation?.tags.includes('battlefield')) {
      this.assignTerrainOnDeployment(playerId, locationId, slots.usableSlotIndexes);
      processAbilityEvent(this.state, { id: restart?`${eventScope}deploy:${this.state.round.roundNumber}:${playerId}`:nativeRoundAttemptEventId(this.state,'deploy',playerId), type: 'after_player_deployed_to_battlefield', playerId, locationId });
    }
    this.publishAutomaticEvents(this.state,'deployment',eventStart);
    this.consumeAppliedDirectives();
    if(julius)this.resumeJuliusActionStart();
    if (restart) {
      const current=sionMoonRestartPlan(this.state);
      if (current) current.cursor++;
      advanceSionMoonRestart(this.state);
    } else if (!julius && getLegalActions(this.state, playerId).length === 0) {
      this.advanceToNextDecision();
    }
    this.checkpoint(`${playerId}:deploy_player`);
    return {
      ok: true,
      view: view(),
      events: this.withoutPrivateVisualReceipts(redactCarmillaVampirismReceipts(this.state.abilityRuntime?.events ?? [],playerId)),
      calculations: this.state.abilityRuntime?.calculations.find((entry) => entry.controllerId === playerId)?.lines ?? [],
    };
  }

  private assignTerrainOnDeployment(playerId: string, locationId: LocationId, allowed: number[]): void {
    assignDeploymentTerrain(this.state,playerId,locationId,allowed);
  }

  passPriority(playerId: string): DispatchResult {
    if(shiftedRefillAwaitingEntry(this.state))return {ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],rejection:{code:'pending_window',message:'Finish global action phase refill first'}};
    if (this.standardOutcome()) return { ok:false, view:this.projectAbilityView(playerId), events:[], calculations:[],
      rejection:{code:'match_complete',message:'The match has ended'} };
    if (sionMoonRestartPlan(this.state)) return {ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],
      rejection:{code:'pending_window',message:'Resolve Moon Cancer redeployment first'}};
    if(nitocrisBurialPending(this.state))return this.rejectNitocrisBurial(playerId);
    const carmilla=carmillaDeploymentAuthority(this.state);
    if(carmilla?.pending || carmilla?.locked?.victimId===playerId)
      return this.rejectCarmillaDeployment(playerId,'deployment_pending');
    const priority = this.priorityPlayer();
    const rejection = (code: string, message: string): DispatchResult => {
      return {
        ok: false,
        view: projectAbilityState(this.state, playerId),
        events: [],
        calculations: [],
        rejection: { code, message },
      };
    };
    if (!priority || priority.id !== playerId) {
      return rejection('not_priority_player', 'Only the current priority player can end this decision');
    }
    if (!interactivePhases.includes(this.state.round.activePhase)) {
      return rejection('wrong_phase', 'Ending the player decision is only available during preparation, advance, action, or battle phases');
    }
    if (this.state.abilityRuntime?.pendingDecision || this.state.abilityRuntime?.responseWindows.length || this.pendingHostDirectives().length || battleDrawnPhaseWindow(this.state) || hasStagedAttacks(this.state, playerId)) {
      return rejection('pending_window', 'Resolve the current interaction window or host directive before ending the decision');
    }
    if (this.battleSettlementInProgress() || tezcatS2Mode(this.state)?.collection || tezcatS2Mode(this.state)?.blocker)
      return rejection('battle_settling', 'Battle decisions are complete; continue the pending settlement');
    if (!this.ensureTezcatS2OwnerBattleTurn()) return rejection('pending_window', 'Resolve the mandatory battle interaction first');
    if (this.state.round.activePhase === 'advance' && !priority.locationId && this.legalDeploymentActions(playerId).length > 0) {
      return rejection('incomplete_advance_deployment', 'Deploy your master before ending the advance decision');
    }
    if(juliusPendingDeployment(this.state,playerId)){
      if(this.settleJuliusUnavailability())return {ok:true,view:this.projectAbilityView(playerId),events:[],calculations:[]};
      return rejection('incomplete_advance_deployment','Complete deferred deployment first');
    }
    const turn = this.state.round.activePhase === 'action' ? actionTurnProgress(this.state, playerId) : undefined;
    if (turn && (turn.movement === 'pending' || turn.regularPlay !== 'complete')) {
      return rejection('incomplete_action_turn', 'Complete movement or skip, then the regular attack batch before ending this action turn');
    }
    if (this.state.round.activePhase === 'action') {
      const eventStart=this.state.abilityRuntime?.events.length ?? 0;
      const completed = completePlayerActionTurn(this.state, playerId);
      if (!completed.ok) return rejection('action_end_failed', completed.message ?? 'Cannot settle action end');
      this.publishAutomaticEvents(this.state,'action',eventStart);
    }
    if (this.state.round.activePhase === 'battle' && !resolveMandatoryCombatManaGrants(this.state,playerId)) {
      return rejection('mandatory_combat_action_failed','Cannot settle mandatory combat grant');
    }
    this.rejection = undefined;
    this.state.abilityRuntime!.revision++;
    this.record('player_passed', `${playerId}:ended decision`);
    this.advanceToNextDecision();
    this.checkpoint(`${playerId}:pass_priority`);
    return {
      ok: true,
      view: projectAbilityState(this.state, playerId),
      events: this.withoutPrivateVisualReceipts(redactCarmillaVampirismReceipts(this.state.abilityRuntime?.events ?? [],playerId)),
      calculations: this.state.abilityRuntime?.calculations.find((entry) => entry.controllerId === playerId)?.lines ?? [],
    };
  }

  runAiTurn(playerId: string): MatchPauseReason | undefined {
    const player = this.state.players.find((candidate) => candidate.id === playerId && candidate.status === 'active');
    if (!player) return undefined;
    let hadAnyAction = false;
    let optionalActions = 0;
    const actionPhase = this.state.round.activePhase === 'action';
    for (let attempt = 0; attempt < (actionPhase ? this.state.cards.length + this.maxActionsPerPlayer + 3 : this.maxActionsPerPlayer); attempt++) {
      const actions = (juliusPendingDeployment(this.state,playerId)?this.projectAbilityView(playerId).legalActions:[...this.legalDeploymentActions(playerId),...getLegalActions(this.state, playerId)]).filter((action) => ['deploy_player', 'play_card', 'activate_ability'].includes(action.type) ||
        actionPhase && ['skip_normal_move', 'stage_attack_card', 'confirm_staged_attack', 'complete_empty_regular_play'].includes(action.type))
        .filter(action => action.type!=='activate_ability'||action.abilityId!==TEZCAT_S2_ABILITY_ID)
        .filter(action => !actionPhase || optionalActions < this.maxActionsPerPlayer || ['skip_normal_move', 'stage_attack_card', 'confirm_staged_attack', 'complete_empty_regular_play'].includes(action.type));
      hadAnyAction ||= actions.length > 0;
      const action = chooseAiAction(actions);
      if (!action) break;
      if (!['skip_normal_move', 'stage_attack_card', 'confirm_staged_attack', 'complete_empty_regular_play'].includes(action.type)) optionalActions++;
      const willOfferCarmilla=action.type==='deploy_player' &&
        !carmillaDeploymentAuthority(this.state)?.handled.includes(playerId) &&
        this.carmillaDeploymentIssuer(playerId);
      this.record('ai_decision', `${playerId}:${action.type}`, willOfferCarmilla || (action.type === 'choose_target' && (isRoundEndHandLimitDecision(this.state.abilityRuntime?.pendingDecision) || isPrivateTableFieldChoice(this.state.abilityRuntime?.pendingDecision)||isDisputePrivateChoice(this.state,this.state.abilityRuntime?.pendingDecision))) ? {type:action.type} : action as unknown as Record<string, unknown>);
      const result = this.dispatchPlayerAction(playerId, legalActionToCommand(action));
      if (!result.ok) return this.pause('backend_rejection');
      if(shiftedRefillAwaitingEntry(this.state)){this.finishActionReveal();continue;}
      const windowPause = this.autoResolveNonInteractiveWindows();
      if (windowPause) return this.pause(windowPause);
    }
    if (!hadAnyAction) this.record('ai_passed', `${playerId}:no legal action`);
    return undefined;
  }

  private pendingInteractionOwnerId(): string | undefined {
    const runtime = this.state.abilityRuntime;
    return nitocrisBurialPending(this.state)?.controllerId ?? carmillaDeploymentAuthority(this.state)?.pending?.issuerId ?? runtime?.pendingDecision?.controllerId ?? runtime?.responseWindows[0]?.controllerId ?? battleDrawnPhaseWindow(this.state)?.playerId;
  }

  autoResolveNonInteractiveWindows(): MatchPauseReason | undefined {
    // A timer-driven step never drains a second player's window as a side effect.
    if (this.aiStepping || this.aiPolicy) return this.pendingInteractionOwnerId() ? 'human_input' : undefined;
    for (let index = 0; index < 100; index++) {
      if (this.pendingHostDirectives().length) return 'host_directive';
      // Pending authority already names its owner. Avoid rebuilding all seven legal-action
      // projections merely to discover that no decision is pending (or which player owns it).
      const ownerId = this.pendingInteractionOwnerId();
      const owner = this.state.players.find(player => player.id === ownerId);
      if (!owner) return undefined;
      if (this.isHumanPlayer(owner.id)) return 'human_input';
      const action = chooseAiAction(getLegalActions(this.state, owner.id));
      if (!action) return 'no_legal_action';
      this.record('ai_decision', `${owner.id}:${action.type}`, action.type === 'choose_target' && (isRoundEndHandLimitDecision(this.state.abilityRuntime?.pendingDecision) || isPrivateTableFieldChoice(this.state.abilityRuntime?.pendingDecision)||isDisputePrivateChoice(this.state,this.state.abilityRuntime?.pendingDecision)) ? {type:action.type} : action as unknown as Record<string, unknown>);
      const result = this.dispatchPlayerAction(owner.id, legalActionToCommand(action, action.type === 'choose_target' ? this.projectAbilityView(owner.id) : undefined, owner.id));
      if (!result.ok) return 'backend_rejection';
    }
    return 'state_loop';
  }

  getAiSeatConfig(playerId: string): AiSeatConfig {
    return {...(this.aiSeatConfigs[playerId] ?? {difficulty:'standard'})};
  }

  usesSoloAiPolicy(): boolean { return this.aiPolicy !== undefined; }

  getAutoSkipAiHostDirectives(): boolean { return this.autoSkipAiHostDirectives; }

  setAutoSkipAiHostDirectives(enabled:boolean):void {
    if (!this.manualAiSteps) throw new Error('Host automation switch is only available during local solo matches');
    if (enabled===this.autoSkipAiHostDirectives) return;
    this.autoSkipAiHostDirectives=enabled;
    this.record('solo_ai_host_skip_changed', 'Updated solo host automation preference', {enabled});
  }

  /** Match exact Territory Creation effects on visible sources; no opponent data crosses into policy. */
  private countAiWorkshopTerritorySources(view: AbilityPlayerView, playerId: string): number {
    const catalog = this.state.abilityRuntime?.pack.cards;
    return view.cards.filter(card => {
      if (!card.definitionId || (card.controllerPlayerId ?? card.ownerPlayerId) !== playerId ||
          card.faceDown || !isActiveCardSource(this.state,card.instanceId)) return false;
      const definition = catalog?.[card.definitionId];
      return definition?.name === '阵地建造' && definition.abilities.some(a =>
        a.kind === 'forced_trigger' &&
        (a.activation.trigger === 'after_player_deployed_to_location' ||
          (a.activation.trigger === 'after_player_deployed_to_battlefield' && a.activation.eventLocationId === 'magic_workshop')) &&
        a.effects.length === 2 &&
        a.effects.some(e => e.type === 'adjust_mana' && e.amount === 1) &&
        a.effects.some(e => e.type === 'adjust_victory_points' && e.amount === 2));
    }).length;
  }

  private projectAiOwnCardFacts(view: AbilityPlayerView, playerId: string): Record<string, AiOwnCardFact> {
    const cards: Record<string, AiOwnCardFact> = Object.create(null);
    const catalog = this.state.abilityRuntime?.pack.cards;
    for (const card of view.cards) {
      if (!card.definitionId || (card.controllerPlayerId ?? card.ownerPlayerId) !== playerId ||
          !['hand','skill'].includes(card.zone) || card.faceDown) continue;
      const definition = catalog?.[card.definitionId];
      if (!definition && !card.temporaryAttack) continue;
      // The projection already emits overrides whenever the effective face differs.
      // Use the authoritative printed face only as the ordinary-card fallback.
      const attrs = card.declaredAttribute ? [card.declaredAttribute] :
        card.attributeOverrides ?? card.temporaryAttack?.attributes ?? definition?.cardFace.attributes;
      const base = card.temporaryAttack?.basePower ?? definition?.cardFace.basePower;
      const name = card.effectiveName ?? card.temporaryAttack?.name ?? definition?.name;
      cards[card.instanceId] = {
        ...(name !== undefined ? { name } : {}),
        attributes: Array.isArray(attrs) ? attrs.filter((value): value is string => typeof value === 'string') : [],
        basic: card.temporaryAttack?.basic ?? definition?.cardType === 'basic_attack',
        ...(typeof base === 'number' && Number.isFinite(base) ? { printedBasePower: base } : {}),
      };
    }
    return cards;
  }

  /** Recover only public, current-round placement receipts, even after the UI's
   * rolling log scrolls. Live state vetoes stale receipts; it cannot supply one. */
  private projectAiPublicDrive(match: MatchClientState, playerId: string): string | undefined {
    if (activeMoonMerge(this.state) || currentMoonLocality(this.state) || match.phase !== 'action' || match.priorityPlayerId !== playerId ||
        match.currentSituation?.id !== 'situation.calm_before_storm' ||
        !match.view.cards.some(c => c.ownerPlayerId === playerId && c.definitionId === 'servant.okita.skill.sc-okita-2')) return;
    const drive = 'event.midsummer.happy_drive', racer = 'event.midsummer.seaside_corner_racer';
    const zone = match.zones.find(z => z.id === 'event_placements');
    if (zone?.count !== 2 || zone.cardIds.length !== 2 ||
        !zone.cardIds.includes(drive) || !zone.cardIds.includes(racer)) return;
    const receipts = new Map<string, { locationId: string; instance: string }>();
    for (let i = this.logs.length - 1, left = 320; i >= 0; i--) {
      const entry = this.logs[i]!;
      if (entry.round !== match.round) break;
      if (--left < 0 || entry.id !== 'log:' + (i + 1)) return;
      if (entry.type !== 'event_placed' && entry.type !== 'event_revealed') continue;
      const publicPlacement = this.projectLogEntry(entry,playerId).payload?.placement as
        { eventCardId?: string; ruleInstanceId?: string; locationId?: string; visibility?: { scope?: string } } | undefined;
      if (publicPlacement?.visibility?.scope !== 'public') continue;
      const { eventCardId:id, ruleInstanceId:instance, locationId } = publicPlacement;
      if ((id !== drive && id !== racer) || receipts.has(id) ||
          typeof instance !== 'string' || !instance || (locationId !== 'miyama_town' && locationId !== 'shinto')) return;
      receipts.set(id, { locationId, instance });
    }
    const here = receipts.get(drive), other = receipts.get(racer);
    if (!here || !other || here.locationId === other.locationId || here.instance === other.instance ||
        this.state.eventPlacements.length !== 2) return;
    for (const [id,receipt] of receipts) {
      const current = this.state.eventPlacements.filter(p => p.visibility.scope === 'public' &&
          p.ruleInstanceId === receipt.instance && p.locationId === receipt.locationId &&
          isActiveExactEvent(this.state,p,id));
      if (current.length !== 1 || activeExactEvents(this.state,current[0]!.locationId,id)[0] !== current[0]) return;
    }
    return here.locationId;
  }

  // An old round-start notice may be outside the current 80-entry viewer view.
  // Use only a re-projected *public* announcement and verify the same live entity.
  private projectAiPublicHowl(match: MatchClientState, playerId: string) {
    const {view}=match;
    const loc=view.players.find(p=>p.id===playerId)?.locationId;
    const key='event.witch_on_the_holy_night.howl_at_moon';
    if ((loc!=='miyama_town'&&loc!=='shinto') || !match.publicRouteFacts?.locations[loc] ||
        match.publicRouteFacts.locations[loc]?.eventVpIncomplete || view.phase!=='action' ||
        view.actionTurn?.regularPlay!=='pending' || view.actionTurn.movement==='pending' ||
        view.pendingDecision || view.responseWindow ||
        !view.cards.some(c=>c.ownerPlayerId===playerId && c.controllerPlayerId===playerId &&
          c.zone==='skill' && c.definitionId==='servant.gil.skill.sc-gil-np') ||
        !match.zones.some(z=>z.id==='event_placements'&&z.cardIds.includes(key))) return;
    let announced: string | undefined;
    for (let i=this.logs.length-1;i>=0;i--){
      const row=this.logs[i]!;
      if (row.round<view.round) break;
      if (i<this.logs.length-320 || row.round!==view.round || row.id!=='log:'+(i+1)) return;
      if (row.type!=='event_placed'&&row.type!=='event_revealed') continue;
      const p=this.projectLogEntry(row,playerId).payload?.placement as Partial<GameState['eventPlacements'][number]>|undefined;
      if (p?.eventCardId!==key || p.visibility?.scope!=='public') continue;
      if (announced || !p.ruleInstanceId || p.locationId!==loc ||
          (row.type==='event_placed'&&row.message!==loc+':'+key) ||
          (row.type==='event_revealed'&&row.payload?.locationId!==loc)) return;
      announced=p.ruleInstanceId;
    }
    if (!announced) return;
    const live=this.state.eventPlacements.filter(p=>p.visibility.scope==='public'&&p.eventCardId===key);
    const p=live[0];
    if (live.length!==1 || !p || p.ruleInstanceId!==announced || p.locationId!==loc ||
        p.ruleControllerPlayerId || !isActiveExactEvent(this.state,p,key)) return;
    const rules=neutralEventAttackBaseRules(this.state,loc);
    const rule=rules[0];
    if (rules.length!==1 || rule?.op!=='highest_printed_double' || rule.id!==key+'.native-base-layer.modifier') return;
    const doubled=view.cards.filter(c=>c.zone==='attack_area'&&c.publiclyVisible&&!c.faceDown&&!c.temporaryAttack&&
      view.players.some(q=>q.locationId===loc&&q.id===c.controllerPlayerId)&&isActiveCardSource(this.state,c.instanceId)&&
      calculateCardPower(this.state,c.instanceId,0,loc).lines.some(line=>line.label===rule.id))
      .map(c=>c.instanceId);
    if(doubled.length) return {locationId:loc,doubled};
  }

  private executeProjectedAiDecision(playerId:string, allowHuman=false): AiStepResult {
    const player=this.state.players.find(p=>p.id===playerId && p.status==='active');
    if(!player)return {acted:false,pauseReason:'no_legal_action'};
    if(!allowHuman && this.isHumanPlayer(playerId))return {acted:false,playerId,pauseReason:'human_input'};
    const policy=this.aiPolicy ?? new HeuristicPolicy();
    const matchView=structuredClone(this.projectToClientState(playerId));
    const view=matchView.view;
    const battleReply=view.phase==='battle' && view.responseWindow && view.legalActions.some(a=>
      a.type==='resolve_response' && (a.abilityId==='volumen.extra-play'||a.abilityId===CARMILLA_BLOODBATH));
    if(battleReply&&!matchView.publicRouteFacts)matchView.publicRouteFacts=this.projectPublicRoundRoutes();
    const settledResponseWindowId=battleReply && this.state.battleResults.some(result=>result.battlefieldId===player.locationId)
      ? view.responseWindow?.id : undefined;
    const optionalType=(type:string)=>type==='activate_ability'||type==='use_ruler_seal_binding'||type==='play_card';
    const mandatory=!!view.pendingDecision||!!view.responseWindow||view.actionTurn?.movement==='pending'||view.actionTurn?.regularPlay==='pending'||view.legalActions.some(a=>a.type==='deploy_player');
    if(this.pendingInteractionOwnerId()===playerId && view.legalActions.length===0){
      console.warn('[AI] pending interaction has no legal action',{playerId,phase:view.phase,round:view.round});
      return {acted:false,playerId,pauseReason:'no_legal_action'};
    }
    const round=this.state.round.roundNumber,phase=this.state.round.activePhase;
    const used=mandatory?0:this.doOptionalAi
      ? this.doOptionalAi.get(optionalAiCountKey(round,phase,playerId)) ?? 0
      : this.logs.filter(e=>e.round===round&&e.phase===phase&&e.type==='ai_decision'&&e.payload?.playerId===playerId&&e.payload?.optional===true).length;
    const optionalActionsRemaining=Math.max(0,this.maxActionsPerPlayer-used);
    if(!mandatory && optionalActionsRemaining===0)view.legalActions=view.legalActions.filter(a=>!optionalType(a.type));
    const rulerSeals=projectAiRulerSealFacts(this.state,playerId,view);
    // Only expose seat order; no opponent cards, pass logs or private ability windows.
    const deploying=(phase==='advance'||juliusPendingDeployment(this.state,playerId)) && view.legalActions.some(a=>a.type==='deploy_player');
    const order=(phase==='action' || deploying) && matchView.priorityPlayerId===playerId && !view.responseWindow
      ? orderedRoundPlayers(this.state) : [];
    const orderIndex=order.findIndex(p=>p.id===playerId);
    const laterActionPlayerIds=orderIndex<0 ? undefined : order.slice(orderIndex+1).map(p=>p.id);
    const publicDriveLocation = !deploying && laterActionPlayerIds?.length === 0 ? this.projectAiPublicDrive(matchView,playerId) : undefined;
    const publicHowl=!deploying && laterActionPlayerIds?.length===0?this.projectAiPublicHowl(matchView,playerId):undefined;
    type Decision = ReturnType<AiPolicy['decide']>;
    let decision: Decision | undefined;
    let failure = 'empty_action';
    const ownPack=this.state.abilityRuntime?.pack;
    const ownMaster=ownPack?.characters?.[player.masterCardId];
    const ownCharacter=ownPack?.characters?.[player.servantCardId];
    try { decision=policy.decide({playerId,seat:player.seat,seed:this.seed,view,matchView,
      ...(ownPack && ownMaster?.kind==='master' ? {ownMaster:buildTacticalProfile(ownMaster,ownPack.cards)} : {}),
      ...(ownPack && ownCharacter?.kind==='servant' ? {ownServant:buildTacticalProfile(ownCharacter,ownPack.cards)} : {}),
      humanOpponentIds:this.humanPlayerIds.filter(id=>id!==playerId),
      // The UI transport strips visibility. Build the aggregate before redaction;
      // the policy gets only per-seat counts of public plays, not raw events.
      memory:createAiPublicMemory({recentVisualEvents:this.visualEvents}),ownCardFacts:this.projectAiOwnCardFacts(view,playerId),
      config:this.getAiSeatConfig(playerId),optionalActionsRemaining,
      ...(publicDriveLocation ? {publicDriveLocation} : {}),
      ...(laterActionPlayerIds ? {laterActionPlayerIds} : {}),
      ...(publicHowl ? {publicHowl} : {}),
      ...(phase==='advance' && view.legalActions.some(a=>a.type==='deploy_player' && a.locationId==='magic_workshop')
        ? {workshopTerritorySources:this.countAiWorkshopTerritorySources(view,playerId)} : {}),
      ...(settledResponseWindowId ? { settledResponseWindowId } : {}),...(rulerSeals?{rulerSeals}:{})}); }
    catch { failure = 'policy_exception'; }
    const submit = (command: Decision['command']) => command.type === 'pass_turn'
      ? this.passPriority(playerId) : this.dispatchPlayerAction(playerId, command);
    const result = decision?.command?.type ? submit(decision.command) : undefined;
    if (!result?.ok || !decision) {
      // Reproject after rejection. Never trust policy-mutated offers or bypass window validation.
      const fresh = this.projectToClientState(playerId).view;
      console.warn('[AI] using fallback', {playerId, round, phase, reason:result?.rejection?.code ?? failure,
        action:decision?.command?.type, window:fresh.pendingDecision?'decision':fresh.responseWindow?'response':'priority'});
      const defaults: Decision['command'][] = [];
      if (!mandatory && !this.pendingInteractionOwnerId()) defaults.push({type:'pass_turn'});
      const preferred = ['decline_this_window','skip_normal_move','confirm_staged_attack','complete_empty_regular_play'];
      const rank = (type:string) => preferred.includes(type) ? preferred.indexOf(type) : preferred.length;
      for (const offer of [...fresh.legalActions].sort((a,b)=>rank(a.type)-rank(b.type))) {
        if (!mandatory && !optionalActionsRemaining && optionalType(offer.type)) continue;
        if (offer.type === 'choose_target') {
          // Cheapest group first for budgeted decisions. Try every single target,
          // keeping multi-select retries linear instead of enumerating a power set.
          const budget = fresh.pendingDecision?.playBudget;
          const ids = [...new Set(automationTargetCandidates(fresh, offer, playerId))];
          const cost = (id:string) => budget ? budget.costs[id] ?? Infinity : 0;
          if (budget) ids.sort((a,b)=>cost(a)-cost(b));
          const addSelection = (selectedIds:string[]) => defaults.push({
            type:'choose_target',decisionId:offer.decisionId,selectedIds,
          });
          const min = automationTargetMinimum(fresh, offer, playerId);
          if (min === 0) addSelection([]);
          const size = Math.max(1,min);
          for (let i=0; size<=offer.max && i+size<=ids.length; i++) {
            const selected = ids.slice(i,i+size);
            if (budget && selected.reduce((total,id)=>total+cost(id),0)>budget.mana) break;
            addSelection(selected);
          }
        } else if (offer.type === 'activate_ability' && offer.variableCosts?.length) {
          defaults.push({...offer,variables:Object.fromEntries(offer.variableCosts.map(c=>[c.name,c.min]))});
        } else defaults.push(offer);
      }
      const accepted = defaults.find(candidate=>submit(candidate).ok);
      if (!accepted) {
        console.warn('[AI] no accepted fallback',{playerId,round,phase,count:defaults.length});
        return {acted:false,playerId,pauseReason:'backend_rejection'};
      }
      decision = {command:accepted,reasonCode:'ai.fallback'};
    }
    const command=decision.command;
    // Record only an action kind, never private hand/targets or arbitrary policy diagnostics.
    this.record('ai_decision', playerId+':'+command.type,{playerId,type:command.type,optional:!mandatory&&optionalType(command.type)});
    return {acted:true,playerId,actionType:command.type,summary:decision.reasonCode,
      ...(decision.dialogue ? {dialogue:decision.dialogue} : {})};
  }

  stepAiOnce(continuePastRoundEnd=false): AiStepResult {
    if(this.aiStepping)return {acted:false,pauseReason:'state_loop'};
    this.aiStepping=true;
    try {
      if(this.standardOutcome()){this.stopReason='match_complete';return {acted:false,pauseReason:'match_complete'};}
      const directive=this.pendingHostDirectives()[0];
      if(directive){
        if(!this.autoSkipAiHostDirectives || (directive.controllerId && this.isHumanPlayer(directive.controllerId)))
          return {acted:false,pauseReason:'host_directive'};
        return this.consumeDirective(directive.id) ? {acted:true,actionType:'skip_host_directive'} : {acted:false,pauseReason:'host_directive'};
      }
      if(tezcatS2Mode(this.state)?.blocker)return {acted:false,pauseReason:'backend_rejection'};
      const collection=tezcatS2Mode(this.state)?.collection;
      if(collection){
        const owner=this.state.players.find(p=>p.status==='active' && this.projectAbilityView(p.id).legalActions.some(a=>a.type==='choose_target'));
        return owner ? this.executeProjectedAiDecision(owner.id) : {acted:false,pauseReason:'human_input'};
      }
      const pending=this.pendingInteractionOwnerId();
      if(pending)return this.executeProjectedAiDecision(pending);
      const moon=sionMoonRestartPlan(this.state);
      if(moon){
        const responder=moon.ordered[moon.cursor];
        if(responder)return this.executeProjectedAiDecision(responder);
        advanceSionMoonRestart(this.state);
        return {acted:true,actionType:'advance_moon_restart'};
      }
      const phase=this.state.round.activePhase;
      if(shiftedRefillAwaitingEntry(this.state)){this.finishActionReveal();return {acted:true,actionType:'advance_phase'};}
      if(phase==='round_end'){
        if(this.logs.some(e=>e.type==='standard_round_end_resolved'&&e.round===this.state.round.roundNumber)) {
          if(continuePastRoundEnd && this.startNextRound())return {acted:true,actionType:'start_round'};
          return {acted:false,pauseReason:'round_end'};
        }
        this.finalizeStandardRoundEnd();
        return {acted:true,actionType:'settle_round'};
      }
      if(phase==='round_start'){this.startRound(this.state.round.roundNumber,this.state,this.state.round.startingSeat??1);return {acted:true,actionType:'start_round'};}
      if(phase==='cleanup'){this.finishBattleRound();return {acted:true,actionType:'finish_battle'};}
      if(this.battleSettlementInProgress()){this.resolveBattlePhase();return {acted:true,actionType:'settle_battle'};}
      if(interactivePhases.includes(phase)){
        const priority=this.priorityPlayer();
        if(!priority){if(!this.advanceToNextActiveSeat())this.advanceToNextDecision();return {acted:true,actionType:'advance_phase'};}
        if(this.settleJuliusUnavailability())return {acted:true,actionType:'settle_deployment_unavailable'};
        if(!this.ensureTezcatS2OwnerBattleTurn())return {acted:true,actionType:'open_mandatory_window'};
        return this.executeProjectedAiDecision(priority.id);
      }
      this.advanceToNextDecision();
      return {acted:true,actionType:'advance_phase'};
    }finally {this.aiStepping=false;}
  }

  runUntilHumanInputOrRoundEnd(): MatchPauseReason {
    if(this.aiPolicy){
      for(let guard=0;guard<300;guard++){
        const step=this.stepAiOnce();
        if(!step.acted)return this.pause(step.pauseReason??'no_legal_action');
      }
      return this.pause('state_loop');
    }
    if (this.standardOutcome()) { this.stopReason = 'match_complete'; return 'match_complete'; }
    this.stopReason = undefined;
    for (let guard = 0; guard < 300; guard++) {
      if (this.standardOutcome()) return this.pause('match_complete');
      if (tezcatS2Mode(this.state)?.blocker) {
        this.stopReason = 'backend_rejection';
        return 'backend_rejection';
      }
      if (tezcatS2Mode(this.state)?.collection) { this.stopReason = 'human_input'; return 'human_input'; }
      const fingerprint = actionFingerprint(this.state);
      const seen = (this.seenFingerprints.get(fingerprint) ?? 0) + 1;
      this.seenFingerprints.set(fingerprint, seen);
      if (seen > 3) return this.pause('state_loop');

      if(shiftedRefillAwaitingEntry(this.state)){this.finishActionReveal();continue;}
      const windowPause = this.autoResolveNonInteractiveWindows();
      if (windowPause) return this.pause(windowPause);
      if (sionMoonRestartPlan(this.state)) {
        advanceSionMoonRestart(this.state);
        const moon=sionMoonRestartPlan(this.state);
        if (!moon) continue;
        const responder=moon.ordered[moon.cursor];
        if (!responder) return this.pause('no_legal_action');
        if (this.isHumanPlayer(responder)) return this.pause('human_input');
        const action=chooseAiAction(this.legalDeploymentActions(responder));
        if (!action) return this.pause('no_legal_action');
        if (!this.dispatchPlayerAction(responder,legalActionToCommand(action)).ok) return this.pause('backend_rejection');
        continue;
      }
      if (this.state.round.activePhase === 'round_end') {
        this.finalizeStandardRoundEnd();
        if (this.state.abilityRuntime?.pendingDecision?.target.id===RANI_PREDICTION_TARGET || isFouRescueDecision(this.state.abilityRuntime?.pendingDecision) || isRoundEndHandLimitDecision(this.state.abilityRuntime?.pendingDecision)) continue;
        return this.pause(this.standardOutcome() ? 'match_complete' : 'round_end');
      }
      if (this.state.round.activePhase === 'round_start') { this.startRound(this.state.round.roundNumber, this.state, this.state.round.startingSeat ?? 1); continue; }
      if (this.state.round.activePhase === 'cleanup') { this.finishBattleRound(); continue; }
      if (this.state.round.roundNumber > 11) return this.pause('match_complete');
      if (this.battleSettlementInProgress()) {
        this.resolveBattlePhase();
        continue;
      }

      if (interactivePhases.includes(this.state.round.activePhase)) {
        const priority = this.priorityPlayer();
        if (!priority) {
          if (this.advanceToNextActiveSeat()) continue;
          this.advanceToNextDecision();
          continue;
        }
        if(this.settleJuliusUnavailability())continue;
        if (!this.ensureTezcatS2OwnerBattleTurn()) continue;
        if (this.isHumanPlayer(priority.id)) return this.pause('human_input');
        const decisionPhase = this.state.round.activePhase;
        const aiPause = this.runAiTurn(priority.id);
        if (aiPause) return aiPause;
        // Deployment already advances the authoritative decision. Never skip the following seat.
        if (this.state.round.activePhase !== decisionPhase || this.priorityPlayer()?.id !== priority.id) continue;
        if (this.state.round.activePhase === 'action') {
          if (!this.passPriority(priority.id).ok) return this.pause('no_legal_action');
        } else this.advanceToNextDecision();
        continue;
      }

      if (this.state.round.activePhase === 'battle') {
        this.resolveBattlePhase();
        continue;
      }

      this.advanceToNextDecision();
    }
    return this.pause('state_loop');
  }

  runFullMatch(options: { maxRounds?: number } = {}): MatchPauseReason {
    const maxRounds = options.maxRounds ?? 11;
    for (let guard = 0; guard < 2000; guard++) {
      const reason = this.runUntilHumanInputOrRoundEnd();
      if (reason === 'human_input') {
        const moon=sionMoonRestartPlan(this.state);
        const decisionOwner = this.pendingInteractionOwnerId() ?? (moon && moon.ordered[moon.cursor]) ?? this.priorityPlayer()?.id;
        if (decisionOwner !== this.humanPlayerId) return reason;
        if(this.aiPolicy){
          const step=this.executeProjectedAiDecision(decisionOwner,true);
          if(!step.acted)return this.pause(step.pauseReason??'no_legal_action');
          continue;
        }
        const action = chooseAiAction(carmillaDeploymentAuthority(this.state)?.pending
          ? this.projectAbilityView(this.humanPlayerId).legalActions
          : [...this.legalDeploymentActions(this.humanPlayerId), ...getLegalActions(this.state, this.humanPlayerId)]);
        if (!action) {
          this.record('human_auto_passed', `${this.humanPlayerId}:no legal action`);
          if (!this.passPriority(this.humanPlayerId).ok) return this.pause('no_legal_action');
          continue;
        }
        const result = this.dispatchPlayerAction(this.humanPlayerId, legalActionToCommand(action, action.type === 'choose_target' ? this.projectAbilityView(this.humanPlayerId) : undefined, this.humanPlayerId));
        if (!result.ok) return this.pause('backend_rejection');
        continue;
      }
      if (reason === 'round_end') {
        if (this.state.round.roundNumber >= maxRounds) {
          if (this.state.round.roundNumber === 11) { this.ensureFinalScoring(); return this.pause('match_complete'); }
          return this.pause('round_end');
        }
        this.startNextRound();
        continue;
      }
      return reason;
    }
    return this.pause('state_loop');
  }

  runUntilHumanInputOrStop(): MatchPauseReason {
    for (let guard = 0; guard < 11; guard++) {
      const reason = this.runUntilHumanInputOrRoundEnd();
      if (reason !== 'round_end') return reason;
      if (!this.startNextRound()) return reason;
    }
    return this.pause('state_loop');
  }

  private startNextRound(): boolean {
    const round = this.state.round.roundNumber;
    if (round >= 11 || this.standardOutcome() || this.hasPendingInteraction(this.state) ||
      !this.logs.some(entry => entry.type === 'standard_round_end_resolved' && entry.round === round)) return false;
    const active = this.state.players.filter(player => player.status === 'active').sort((a, b) => a.seat - b.seat);
    const oldStarter = this.state.round.startingSeat ?? 1;
    const next = active.find(player => player.seat > oldStarter) ?? active[0];
    if (!next) return false;
    this.startRound(round + 1, this.state, next.seat);
    return true;
  }

  runRound(): MatchPauseReason {
    const targetRound = this.state.round.roundNumber;
    return this.runFullMatch({ maxRounds: targetRound });
  }

  advanceToNextDecision(): void {
    if (this.standardOutcome()) return;
    this.safeUndoCheckpoint = null;
    if(nitocrisBurialPending(this.state))return;
    if (carmillaDeploymentAuthority(this.state)?.pending || carmillaDeploymentAuthority(this.state)?.locked ||
        this.state.abilityRuntime?.pendingDecision || this.state.abilityRuntime?.responseWindows.length || this.pendingHostDirectives().length || battleDrawnPhaseWindow(this.state)) return;
    if(shiftedRefillAwaitingEntry(this.state)){this.finishActionReveal();return;}
    if (this.battleSettlementInProgress()) { this.resolveBattlePhase(); return; }
    if(this.priorityPlayer()&&juliusPendingDeployment(this.state,this.priorityPlayer()!.id)){this.settleJuliusUnavailability();return;}
    if (this.state.round.activePhase === 'battle') {
      if (!this.ensureTezcatS2OwnerBattleTurn()) return;
      const priority = this.priorityPlayer();
      if (priority && !resolveMandatoryCombatManaGrants(this.state,priority.id)) return;
      if (priority && !settleAvicebronGolemClose(this.state,priority.id)) return;
    }
    if (this.state.round.activePhase === 'action') {
      const priority = this.priorityPlayer();
      const turn = priority && actionTurnProgress(this.state, priority.id);
      if (turn && (turn.movement === 'pending' || turn.regularPlay !== 'complete')) return;
      const eventStart=this.state.abilityRuntime?.events.length ?? 0;
      if (priority && !completePlayerActionTurn(this.state, priority.id).ok) return;
      this.publishAutomaticEvents(this.state,'action',eventStart);
      if (this.state.abilityRuntime?.pendingDecision || this.state.abilityRuntime?.responseWindows.length) return;
    }
    if (interactivePhases.includes(this.state.round.activePhase)) {
      const p=this.priorityPlayer();
      if(p&&juliusPendingDeployment(this.state,p.id)){this.settleJuliusUnavailability();return;}
      if(p)establishJuliusStealth(this.state,p.id);
      if (this.advanceToNextActiveSeat()) return;
      if (this.state.round.activePhase === 'preparation') {
        this.resolveAutomatic(this.state,'preparation',()=>advanceAbilityPhase(this.state, 'advance', this.state.round.roundNumber, undefined, 'advance_entry'));
        this.record('phase_started', `round ${this.state.round.roundNumber} advance phase`);
        return;
      }
      if (this.state.round.activePhase === 'advance') {
        this.resolveAutomatic(this.state,'deployment',()=>settleAdvanceEndLocationDiscards(this.state));
        advanceAbilityPhase(this.state, 'action', this.state.round.roundNumber, undefined, 'action_reveal_entry');
        this.finishActionReveal();
        return;
      }
      if (this.state.round.activePhase === 'action') {
        const creation = settleCreationDestructionActionEnd(this.state, (id, field) => immuneToEffectDefeat(this.state,id,field));
        if(creation?.targetPlayerIds.length)observeEffectiveDefeatGrowth(this.state,creation.targetPlayerIds);
        if (creation?.targetPlayerIds.length) this.record('automatic_settlement','action', {automaticReceipts:creation.targetPlayerIds.map(id=>
          automaticReceipt('action',{kind:'event',id:CREATION_DESTRUCTION.id,name:CREATION_DESTRUCTION.name},id,
            {kind:'defeat',locationId:creation.battlefieldId}))});
        this.state.round.prioritySeat = this.roundSeatOrder()[0]!.seat;
        this.resolveAutomatic(this.state,'battle',()=>advanceAbilityPhase(this.state, 'battle', this.state.round.roundNumber));
        this.record('phase_started', `round ${this.state.round.roundNumber} battle phase`);
        return;
      }
      this.record('battle_decisions_completed', `round ${this.state.round.roundNumber} battle decisions completed`);
      this.resolveBattlePhase();
      return;
    }
    if (this.state.round.activePhase === 'round_end' || this.state.round.activePhase === 'battle') return;
    this.state.round.activePhase = 'action';
  }

  projectToClientState(playerId = this.humanPlayerId): MatchClientState {
    const nativeView = projectAbilityState(this.state, playerId);
    // Build windows from the native view before Session-specific action filtering.
    // Keep their DTO graph independent from the view returned to the client.
    const view = this.projectAbilityView(playerId, nativeView);
    // A completely blocked deployment still needs explanations. Never derive its owner
    // from a visible player, the human fallback, or the presence of any legal action.
    const restartPlan = sionMoonRestartPlan(this.state);
    const ownsDeployment = (restartPlan
      ? this.state.round.activePhase === 'battle' && restartPlan.ordered[restartPlan.cursor] === playerId
       : juliusPendingDeployment(this.state,playerId) || this.state.round.activePhase === 'advance' && !juliusSkipsAdvance(this.state,playerId) && this.priorityPlayer()?.id === playerId &&
        this.state.players.some(p => p.id === playerId && p.status === 'active' && !p.locationId)) &&
      !this.pendingInteractionOwnerId() && !this.pendingHostDirectives().length &&
      !this.standardOutcome() && !matchReveal(this.state) && !pendingMandatoryOpeningChoice(this.state) &&
      !rulerSealMovementLocked(this.state, playerId);
    view.boardLocations = projectBoardLocations(this.state, view, playerId, this.logs,
      workshopDeploymentManaSlots, workshopSlotForDeployment, ownsDeployment);
    const tezcat = tezcatS2Mode(this.state);
    const carmillaPending=carmillaDeploymentAuthority(this.state)?.pending;
    const nitocris=nitocrisBurialPending(this.state);
    const interactionWindows = nitocris ? (view.pendingDecision ? [{
      id:nitocris.id,kind:'target' as const,title:'\u57cb\u846c\u4e8b\u4ef6\u724c',
      controllerId:nitocris.controllerId,sourceCardInstanceId:nitocris.sourceId,abilityId:NITO_MAGIC_ABILITY,
      min:1,max:1,template:'target' as const,visibility:'owner_only' as const,cancelPolicy:'forbidden' as const,
      createdRevision:view.revision,legalActions:view.legalActions,candidates:nitocris.rows.map(r=>({
        id:r.id,label:eventCardById.get(r.cardId)?.name??r.cardId,kind:'option' as const,
      })),
    }] : []) : carmillaPending ? (view.pendingDecision ? [{
        id:view.pendingDecision.id, kind:'target' as const, title:carmillaPending.manaPayment ? '借用魔力：选择支付方式' : '拷问技术：花费 2 魔力选定部署地点',
        controllerId:carmillaPending.issuerId, sourceCardInstanceId:carmillaPending.sourceInstanceId,
        abilityId:carmillaPending.manaPayment ? AMAKUSA_MANA_ABILITY : CARMILLA_DEPLOYMENT_ABILITY, min:1, max:1, template:'target' as const,
        visibility:'owner_only' as const,cancelPolicy:'forbidden' as const,createdRevision:view.revision,legalActions:view.legalActions,
        candidates:view.pendingDecision.candidates.map(id=>carmillaPending.manaPayment
          ? {id,label:id===AMAKUSA_MANA_SELF ? '自己支付' : id===AMAKUSA_MANA_CANCEL ? '取消支付' : '借天草 1 点魔力',kind:'option' as const}
          : id===CARMILLA_DEPLOYMENT_DECLINE
          ? {id,label:'不发动',kind:'option' as const}
          : {...labelCandidate(this.state,id.slice(CARMILLA_DEPLOYMENT_OPTION.length)),id,
            locationId:id.slice(CARMILLA_DEPLOYMENT_OPTION.length)}),
      }] : []) : tezcat?.collection || tezcat?.blocker
      ? (view.pendingDecision ? [{
          id: view.pendingDecision.id, kind: 'target' as const, title: '斗争的魅力：秘密选择战果',
          controllerId: playerId,
          ...(view.pendingDecision.sourceCardInstanceId ? { sourceCardInstanceId: view.pendingDecision.sourceCardInstanceId } : {}),
          abilityId: TEZCAT_S2_ABILITY_ID, min: 1, max: 1, template: 'target' as const,
          visibility: 'owner_only' as const, cancelPolicy: 'forbidden' as const,
          createdRevision: view.revision, legalActions: view.legalActions,
          candidates: view.pendingDecision.candidates.map((id) => ({ id, label: id.slice('tezcat-x:'.length), kind: 'option' as const })),
        }] : [])
      : structuredClone(projectInteractionWindows(this.state, playerId, nativeView));
    const outcome = this.standardOutcome();
    const reveal = matchReveal(this.state);
    const revealedCard = reveal?.kind === 'situation' ? situationById.get(reveal.originalId) : reveal ? eventCardById.get(reveal.originalId) : undefined;
    const hiddenEventIds = canViewFaceDownEvents(this.state, playerId) ? [] : this.state.eventPlacements
      .filter(event => event.visibility.scope !== 'public').map(event => event.eventCardId);
    const recentReplay = this.replay.slice(-40);
    const latestLog = this.logs[this.logs.length - 1];
    const restoredCheckpointId = latestLog?.type === 'replay_restored' ? latestLog.message : undefined;
    const restoredCheckpoint = this.replay.find(entry => entry.id === restoredCheckpointId);
    if (restoredCheckpoint && !recentReplay.includes(restoredCheckpoint)) recentReplay.splice(0, 1, restoredCheckpoint);
    const recoveryId = tezcat?.ready?.recoveryCheckpointId ?? tezcat?.committed?.recoveryCheckpointId ?? tezcat?.collection?.recoveryCheckpointId;
    const recovery = tezcat?.blocker && recoveryId ? this.replay.find(entry => entry.id === recoveryId) : undefined;
    if (recovery && !recentReplay.includes(recovery)) recentReplay.splice(0, 1, recovery);
    const rejection = tezcat?.blocker
      ? { code: 'battle_rules_conflict', message: recovery
        ? `Battle settlement requires a rules decision. The host may restore combat checkpoint ${recovery.id}.`
        : 'Battle settlement requires a rules decision.' }
      : this.rejection;
    const identity = this.restorePackKind === 'production_executable' ? this.state.abilityRuntime?.pack.contentIdentity : undefined;
    const currentSituation = this.projectCurrentSituation();
    const ownAscensionPreview = projectOwnerAscensionPreview(this.state, playerId, ascensionPrintedText);
    const ownDeckComposition = projectOwnerDeckComposition(this.state, playerId);
    const ownServantId = currentEffectiveServantId(this.state, playerId);
    const ownServant = ownServantId ? this.state.abilityRuntime?.pack.characters?.[ownServantId] : undefined;
    const ownServantOverview = ownServant?.kind === 'servant' && ownServant.id === ownServantId
      ? { playerId, servantId: ownServant.id, name: ownServant.name } : undefined;
    return {
      matchId: this.state.id,
      contentPack: {
        id: identity?.packId ?? runtimeContent.pack.id,
        version: identity?.version ?? runtimeContent.pack.version,
        definitionHash: identity?.definitionHash ?? runtimeContent.rules.definitionHash,
      },
      humanPlayerId: this.humanPlayerId,
      round: this.state.round.roundNumber,
      phase: this.state.round.activePhase,
      priorityPlayerId: pendingMandatoryOpeningChoice(this.state)?.controllerId ?? reveal?.controllerId ?? this.priorityPlayer()?.id ?? this.humanPlayerId,
      view,
      interactionWindows: outcome?.kind === 'co_winners' ? [] : interactionWindows,
      directives: [
        ...this.directiveViews().map(directive => ({ ...directive,
          ...(directive.payload ? { payload: this.projectEventPayload(directive.payload, hiddenEventIds) as Record<string, unknown> } : {}),
        })),
        ...this.publicEventNotices(),
      ],
      zones: this.projectZones(playerId),
      ...(ownDeckComposition ? { ownDeckComposition } : {}),
      ...(ownServantOverview ? { ownServantOverview } : {}),
      ...(ownAscensionPreview ? { ownAscensionPreview } : {}),
      ...this.projectCurrentEventPlacementsAndPeeks(playerId),
      ...((view.phase === 'action' && !!view.legalActions.length) || view.legalActions.some(action => ['deploy_player','normal_move','skip_normal_move'].includes(action.type))
        ? { publicRouteFacts: this.projectPublicRoundRoutes() } : {}),
      ...(currentSituation ? { currentSituation } : {}),
      ...(reveal && revealedCard ? { pendingReveal: { kind: reveal.kind, ...revealCardDetails(revealedCard),
        ...(reveal.kind === 'event' ? { locationId: reveal.locationId } : {}) } } : {}),
      logs: this.recentTableLogs(playerId).filter(entry=>{
        const receipts=entry.payload?.automaticReceipts as AutomaticReceipt[]|undefined;
        // Don't expose even the existence of an owner-only XP row. Mixed automatic logs retain their other facts.
        return !(entry.type==='automatic_settlement' && Array.isArray(receipts) && receipts.length &&
          receipts.every(fact=>fact?.change?.kind==='sion_experience') &&
          !receipts.some(fact=>fact.audience==='owner' && fact.ownerId===playerId));
      }).map(entry => this.projectLogEntry(entry,playerId,hiddenEventIds)),
      latestVisualEventSeq: this.visualEventSeq,
      recentVisualEvents: this.visualEvents
        .filter(ev => ev.visibility !== 'owner_only' || ev.actorPlayerId === playerId)
        .slice(-40)
        .map(ev => this.projectVisualEventForViewer(ev, view.cards, playerId)),
      replay: recentReplay,
      battleBreakdowns: this.battleHistory.map(battle => {
        const { militaryAdjustments: _retired, ...current } =
          publicScoredBattle(battle) as typeof battle & { militaryAdjustments?: unknown };
        return projectPublicBattleSubtotals(current);
      }),
      finalRanking: outcome ? this.finalRanking() : [],
      ...(outcome ? { outcome } : {}),
      ...(this.stopReason ? { stopReason: this.stopReason } : {}),
      ...(rejection ? { rejection } : {}),
    };
  }

  private projectVisualEventForViewer(
    ev: ProjectedVisualEvent & {
      _publicCardIds?: string[];
      _redactActorForOthers?: boolean;
      _nodeKind?: 'action' | 'response' | 'decision';
    },
    viewCards: readonly AbilityPlayerView['cards'][number][],
    viewerId: string,
  ): ProjectedVisualEvent {
    const { visibility: _v, _publicCardIds, _redactActorForOthers, _nodeKind, ...rest } = ev;
    const isVisibleCard = (id?: string) => {
      if (!id) return false;
      if (_publicCardIds?.includes(id)) return true;
      if (rest.kind === 'card_zone_transition' && _publicCardIds !== undefined) {
        // An empty list is an explicit denial: later exposure must not unmask this old move.
        return rest.actorPlayerId === viewerId &&
          (_v === 'owner_only' || viewCards.some(c => c.instanceId === id && c.definitionId !== undefined));
      }
      if (rest.kind === 'chain_node_updated') return rest.actorPlayerId === viewerId &&
        viewCards.some(c => c.instanceId === id && c.definitionId !== undefined);
      if (viewCards.some(c => c.instanceId === id && c.definitionId !== undefined)) return true;
      const raw = this.state.cards.find(c => c.instanceId === id);
      if (
        raw?.visibility.scope === 'public' &&
        this.state.abilityRuntime?.cardState[id]?.faceDown !== true &&
        !['hand', 'skill', 'looked_cards', 'deck'].includes(raw.zone)
      ) {
        return true;
      }
      return Boolean(
        this.state.abilityRuntime?.cardExposureLedger?.some(
          e => e.instanceId === id && e.scope === 'public',
        ),
      );
    };
    const cardVisible = isVisibleCard(rest.cardInstanceId);
    const responseCardVisible = isVisibleCard(rest.responseCardInstanceId);
    const next: ProjectedVisualEvent = { ...rest };
    const isActor = next.actorPlayerId === viewerId;
    if (_redactActorForOthers && !isActor) {
      delete next.actorPlayerId;
    }
    if (next.cardInstanceId !== undefined && !cardVisible) {
      delete next.cardInstanceId;
      if (next.kind === 'chain_node_updated') {
        delete next.definitionId;
        delete next.cardName;
      }
    }
    if (next.responseCardInstanceId !== undefined && !responseCardVisible) {
      delete next.responseCardInstanceId;
    }
    if (next.kind === 'chain_node_updated' && !isActor) {
      // B3: On response nodes, abilityId & abilityCategory belong to responseCardInstanceId, NOT the triggering cardInstanceId.
      const abilityAuthorized = _nodeKind === 'response' ? responseCardVisible : cardVisible;
      if (!abilityAuthorized) {
        delete next.abilityId;
        delete next.abilityCategory;
      }
    }
    if (next.kind==='chain_node_updated' && _v==='public' && next.abilityId && _nodeKind!=='decision') {
      const source=_nodeKind==='response' ? next.responseCardInstanceId : next.cardInstanceId;
      const card=source && _publicCardIds?.includes(source) ? this.state.cards.find(c=>c.instanceId===source) : undefined;
      const index=card ? this.state.abilityRuntime?.pack.cards[card.definitionId]?.abilities.findIndex(a=>a.id===next.abilityId) : undefined;
      if (index!==undefined && index>=0) next.publicAbilityNumber=index+1;
    }
    if (next.targetCardInstanceIds?.length) {
      const visibleTargets = next.targetCardInstanceIds.filter(id => isVisibleCard(id));
      if (visibleTargets.length) next.targetCardInstanceIds = visibleTargets;
      else delete next.targetCardInstanceIds;
    }
    return next;
  }

  private updateResolutionChainAfterCommand(
    playerId: string,
    command: AbilityCommand,
    newEvents: readonly SafeEvent[],
    snapshot: {
      beforeDecisionId: string | undefined;
      beforeDecisionSourceCardId?: string | undefined;
      beforeDecisionAbilityId?: string | undefined;
      beforeResponseWindow: { id: string; event: AbilityEvent } | undefined;
      beforeResponseIds: Set<string>;
      beforePublicCardIds: Set<string>;
    },
  ): {
    chainId: string;
    visualMeta: {
      chainId: string;
      nodeId: string;
      parentNodeId?: string;
      resolutionStatus?: ResolutionNodeStatus;
      negatedByNodeId?: string;
    };
    terminalNodes: InternalResolutionNode[];
    publicCardIds: Set<string>;
  } | undefined {
    const r = this.state.abilityRuntime;
    if (!r) return undefined;
    const trackedTypes = new Set([
      'play_card',
      'confirm_staged_attack',
      'activate_ability',
      'use_ruler_seal_binding',
      'resolve_response',
      'decline_this_window',
      'choose_target',
    ]);
    if (!trackedTypes.has(command.type)) return undefined;

    if (!r.resolutionChain || r.resolutionChain.closed) {
      const seq = (r.resolutionChainSeq ?? 0) + 1;
      r.resolutionChainSeq = seq;
      r.resolutionChain = { chainId: `chain:${seq}`, nextNodeSeq: 0, nodes: [] };
    }
    const chain = r.resolutionChain;
    const mintNodeId = () => `${chain.chainId}:n${++chain.nextNodeSeq}`;
    const terminalNodes: InternalResolutionNode[] = [];
    let currentNode: InternalResolutionNode;

    if (command.type === 'resolve_response') {
      const existing = chain.nodes.find(n => n.windowId === command.windowId);
      if (existing) {
        currentNode = existing;
      } else {
        const triggerSrc = snapshot.beforeResponseWindow?.event.sourceCardId;
        currentNode = {
          nodeId: mintNodeId(),
          kind: 'response',
          status: 'waiting',
          actorPlayerId: playerId,
          ...(triggerSrc ? { sourceCardInstanceId: triggerSrc } : {}),
          windowId: command.windowId,
        };
        chain.nodes.push(currentNode);
      }
      currentNode.status = 'resolving';
      currentNode.actorPlayerId = playerId;
      currentNode.responseCardInstanceId = command.cardInstanceId;
      currentNode.abilityId = command.abilityId;
      currentNode.privateToActor = !snapshot.beforePublicCardIds.has(command.cardInstanceId);
    } else if (command.type === 'decline_this_window') {
      const existing = chain.nodes.find(n => n.windowId === command.windowId);
      if (existing) {
        currentNode = existing;
      } else {
        const triggerSrc = snapshot.beforeResponseWindow?.event.sourceCardId;
        currentNode = {
          nodeId: mintNodeId(),
          kind: 'response',
          status: 'waiting',
          actorPlayerId: playerId,
          ...(triggerSrc ? { sourceCardInstanceId: triggerSrc } : {}),
          windowId: command.windowId,
        };
        chain.nodes.push(currentNode);
      }
      currentNode.status = 'declined';
      currentNode.actorPlayerId = playerId;
      currentNode.privateToActor = true;
    } else if (command.type === 'choose_target') {
      const existing = chain.nodes.find(n => n.decisionId === command.decisionId);
      if (existing) {
        currentNode = existing;
      } else {
        currentNode = {
          nodeId: mintNodeId(),
          kind: 'decision',
          status: 'waiting',
          actorPlayerId: playerId,
          decisionId: command.decisionId,
          ...(snapshot.beforeDecisionSourceCardId ? { sourceCardInstanceId: snapshot.beforeDecisionSourceCardId } : {}),
          ...(snapshot.beforeDecisionAbilityId ? { abilityId: snapshot.beforeDecisionAbilityId } : {}),
          privateToActor: true,
        };
        chain.nodes.push(currentNode);
      }
      currentNode.status = 'resolving';
      currentNode.actorPlayerId = playerId;
    } else {
      const playedCardEvent = newEvents.find(ev => (ev.type === 'card_played' || ev.type === 'on_card_played') && ev.cardInstanceId);
      const srcCardId =
        ('cardInstanceId' in command && typeof command.cardInstanceId === 'string' ? command.cardInstanceId : undefined) ??
        playedCardEvent?.cardInstanceId;
      const abId = 'abilityId' in command && typeof command.abilityId === 'string' ? command.abilityId : undefined;
      currentNode = {
        nodeId: mintNodeId(),
        kind: 'action',
        status: 'resolving',
        actorPlayerId: playerId,
        ...(srcCardId ? { sourceCardInstanceId: srcCardId } : {}),
        ...(abId ? { abilityId: abId } : {}),
      };
      chain.nodes.push(currentNode);
    }

    // Item 2 (F1): Node-level effect outcome attribution — strictly distinguish
    // 'blocked' | 'partial' | 'no_change' | 'applied' without treating payment, play, or delta===0 as applied effect.
    const actingCardId = currentNode.responseCardInstanceId ?? currentNode.sourceCardInstanceId;
    const matchingEvents = newEvents.filter(ev => {
      if (!actingCardId && !currentNode.abilityId) return true;
      const ability = ev.abilityId ?? ev.sourceAbilityId;
      // An explicitly different physical source must never match via a reused ability ID.
      if (ev.sourceCardId && actingCardId && ev.sourceCardId !== actingCardId) return false;
      if (ability && currentNode.abilityId && ability !== currentNode.abilityId) return false;
      if (ev.sourceCardId && ev.sourceCardId === actingCardId) return true;
      return !actingCardId && Boolean(ability && ability === currentNode.abilityId);
    });
    const nodeEvents = matchingEvents.filter(ev=>ev.visibility === undefined || ev.visibility === 'public' || ev.visibility === playerId);
    const isCommittedClose = (ev: SafeEvent) => ((ev.type === 'opponent_card_closed' || ev.type === 'opponent_card_closed_to_one') && Boolean(ev.cardInstanceId)) ||
      !!committedPublicP05SelfClose(this.state,ev,snapshot.beforePublicCardIds);
    const hasImmunityBlock = nodeEvents.some(ev =>
      ev.type === 'ability_immunity_triggered' ||
      ev.type === 'defeat_ignored' ||
      ev.type === 'immune_to_defeat_triggered',
    );
    const isNonZeroRealEffectEvent = (ev: SafeEvent) => {
      if (
        ev.type === 'card_played' ||
        ev.type === 'on_card_played' ||
        ev.type === 'source_card_played' ||
        ev.type === 'ability_activated' ||
        ev.type === 'effect_resolved' ||
        ev.type === 'ability_immunity_triggered' ||
        ev.type === 'defeat_ignored' ||
        ev.type === 'immune_to_defeat_triggered'
      ) {
        return false;
      }
      if ((committedTerrainEffect(ev) || committedResourceEffect(ev) || committedRoundPowerEffect(ev) || committedEffectDefeat(this.state,ev) ||
          ev.type==='amor_surrender_power_zeroed' && ev.abilityId==='sc-amor-3.total-surrender' && ev.playerId && ev.battlefieldId) &&
          (!currentNode.abilityId || (ev.abilityId ?? ev.sourceAbilityId)===currentNode.abilityId)) return true;
      if (isCommittedClose(ev)) return true;
      if (ev.type === 'ability_player_moved') return Boolean(ev.details?.locationId && ev.details.locationId !== ev.details?.fromLocationId);
      if (ev.type === 'card_created') return Boolean(ev.cardInstanceId && (ev.movedCount ?? 1) > 0);
      if (ev.type === 'cards_created' || ev.type === 'cards_drawn') return (ev.movedCount ?? 0) > 0;
      if (ev.type === 'visual_deck_draw_committed' || ev.type === 'visual_side_deck_draw_committed' ||
          ev.type === 'visual_discard_return_committed') return Boolean(ev.cardInstanceId);
      if (ev.type === 'visual_card_transition_committed') {
        return Boolean(ev.cardInstanceId && ev.fromZone !== ev.toZone &&
          ['generate','return_to_deck','remove_from_game'].includes(ev.details?.transitionKind ?? ''));
      }
      if (ev.type === 'ability_resolution_feedback') {
        return [ev.details?.costDelta, ev.details?.powerDelta, ev.details?.discardedCount].some(value => {
          const number = Number(value);
          return Number.isFinite(number) && number !== 0;
        });
      }
      const observation=committedTableObservation(this.state,ev);
      if (
        ev.type === 'card_moved' ||
        ev.type === 'card_temporarily_removed_and_replaced' ||
        observation?.kind === 'true_name_revealed' || observation?.kind === 'true_name_hidden' ||
        ev.type === 'card_revealed_and_discarded' ||
        ev.type === 'borrowed_attack_added' ||
        ev.type === 'source_card_added_to_attack_area' ||
        ev.type === 'residual_attribute_basic_added_to_attack' ||
        ev.type === 'round_restarted_from_preparation' ||
        ev.type === 'deck_shuffled' ||
        ev.type === 'discard_pile_revealed' ||
        ev.type === 'card_transformed' ||
        ev.type === 'token_added' ||
        ev.type === 'ongoing_installed' ||
        ev.type === 'modifier_installed'
      ) {
        return true;
      }
      return false;
    };
    const publiclyPlayedNow = (command.type === 'confirm_staged_attack' || command.type === 'play_card') &&
      this.state.cards.some(c => c.instanceId === actingCardId && c.zone === 'attack_area' && c.visibility.scope === 'public' &&
        r.cardState[c.instanceId]?.faceDown !== true);
    if (actingCardId && !snapshot.beforePublicCardIds.has(actingCardId) && !publiclyPlayedNow) currentNode.privateToActor = true;
    const privateEffect = matchingEvents.some(ev =>
      (ev.visibility === undefined ? ev.type === 'card_created' || ev.type === 'cards_created' : ev.visibility !== 'public') &&
      (isNonZeroRealEffectEvent(ev) || ev.battlefieldId || ev.details?.locationId));
    if (privateEffect) currentNode.privateToActor = true;
    const effects = nodeEvents.filter(isNonZeroRealEffectEvent);
    const hasNonZeroEffect = effects.length > 0;
    // A private keeper/close selection is never published. Its committed board
    // result can be shared if the source and every closed card were already public.
    if (command.type === 'choose_target' && !privateEffect && !hasImmunityBlock && actingCardId &&
        snapshot.beforePublicCardIds.has(actingCardId) && hasNonZeroEffect &&
        effects.every(ev=>isCommittedClose(ev) && snapshot.beforePublicCardIds.has(ev.cardInstanceId!))) {
      currentNode.privateToActor = false;
    }
    const effectOutcome: ResolutionEffectOutcome = hasImmunityBlock
      ? (hasNonZeroEffect ? 'partial' : 'blocked')
      : (hasNonZeroEffect ? 'applied' : 'no_change');
    const wasNegated = effectOutcome === 'blocked';
    if (command.type !== 'decline_this_window') {
      currentNode.effectOutcome = effectOutcome;
    }

    // Item 3 (P1): Authoritative abilityCategory, committed targetCardInstanceIds (never candidates!), and affectedLocationIds.
    if (actingCardId) {
      const actingCard = this.state.cards.find(c => c.instanceId === actingCardId);
      const actingDef = actingCard ? r.pack.cards[actingCard.definitionId] : undefined;
      const actingAbility = currentNode.abilityId ? actingDef?.abilities.find(a => a.id === currentNode.abilityId) : undefined;
      if (actingCardId.startsWith('master-ascension:')) {
        currentNode.abilityCategory = 'master_ascension';
      } else if (actingDef?.cardType === 'command_spell' || actingCard?.definitionId.includes('command-spell')) {
        currentNode.abilityCategory = 'command_spell';
      } else if (actingCard && getEffectiveCardAttributes(this.state, actingCard.instanceId).includes('宝具')) {
        currentNode.abilityCategory = 'noble_phantasm';
      } else if (actingAbility?.kind === 'passive') {
        currentNode.abilityCategory = 'passive';
      } else if (actingDef) {
        currentNode.abilityCategory = 'skill';
      }
    }
    const targetCardSet = new Set<string>(currentNode.targetCardInstanceIds ?? []);
    const locationSet = new Set<LocationId>(currentNode.affectedLocationIds ?? []);
    const knownLocations = new Set<string>(['magic_workshop', 'miyama_town', 'shinto', 'recon', 'moon_holy_grail']);
    for (const ev of nodeEvents) {
      if (
        ev.cardInstanceId &&
        ev.cardInstanceId !== currentNode.sourceCardInstanceId &&
        ev.cardInstanceId !== currentNode.responseCardInstanceId &&
        (isCommittedClose(ev) || ev.type === 'visual_card_transition_committed' && isNonZeroRealEffectEvent(ev) || [
          'card_moved',
          'card_temporarily_removed_and_replaced',
          'card_revealed_and_discarded',
          'borrowed_attack_added',
          'source_card_added_to_attack_area',
          'residual_attribute_basic_added_to_attack',
          'card_transformed',
          'token_added',
          'card_closed',
        ].includes(ev.type))
      ) {
        targetCardSet.add(ev.cardInstanceId);
      }
      if (ev.details?.removedCardId && ev.details.removedCardId !== currentNode.sourceCardInstanceId) {
        targetCardSet.add(ev.details.removedCardId);
      }
      const loc = ev.battlefieldId ?? ev.details?.locationId;
      if (typeof loc === 'string' && knownLocations.has(loc)) locationSet.add(loc as LocationId);
      const from = ev.type === 'ability_player_moved' ? ev.details?.fromLocationId : undefined;
      if (typeof from === 'string' && knownLocations.has(from)) locationSet.add(from as LocationId);
    }
    if (targetCardSet.size) currentNode.targetCardInstanceIds = [...targetCardSet];
    if (locationSet.size) currentNode.affectedLocationIds = [...locationSet];

    let openedChildDecision: InternalResolutionNode | undefined;
    if (r.pendingDecision && r.pendingDecision.id !== snapshot.beforeDecisionId) {
      const decSrc = r.pendingDecision.interaction?.sourceCardInstanceId ?? r.pendingDecision.context.sourceCardId;
      const decAb = r.pendingDecision.interaction?.abilityId ?? r.pendingDecision.context.abilityId;
      openedChildDecision = {
        nodeId: mintNodeId(),
        parentNodeId: currentNode.nodeId,
        kind: 'decision',
        status: 'waiting',
        actorPlayerId: r.pendingDecision.controllerId,
        ...(decSrc ? { sourceCardInstanceId: decSrc } : {}),
        ...(decAb ? { abilityId: decAb } : {}),
        decisionId: r.pendingDecision.id,
        privateToActor: true,
      };
      chain.nodes.push(openedChildDecision);
    }

    for (const w of r.responseWindows) {
      if (snapshot.beforeResponseIds.has(w.id)) continue;
      const triggerSrc = w.event.sourceCardId;
      chain.nodes.push({
        nodeId: mintNodeId(),
        parentNodeId: currentNode.nodeId,
        kind: 'response',
        status: 'waiting',
        actorPlayerId: w.controllerId,
        ...(triggerSrc ? { sourceCardInstanceId: triggerSrc } : {}),
        windowId: w.id,
        privateToActor: true,
      });
    }

    if (command.type === 'decline_this_window') {
      currentNode.status = 'declined';
      terminalNodes.push(currentNode);
    } else if (openedChildDecision) {
      currentNode.status = 'resolving';
    } else if (wasNegated) {
      currentNode.status = 'negated';
      terminalNodes.push(currentNode);
    } else {
      currentNode.status = 'resolved';
      terminalNodes.push(currentNode);
    }

    // B2: Walk up all resolving ancestors when a nested decision completes (rolling child merge + consistent status/outcome).
    const mergeEffectOutcomes = (
      parentOutcome: ResolutionEffectOutcome | undefined,
      childOutcome: ResolutionEffectOutcome | undefined,
    ): ResolutionEffectOutcome | undefined => {
      if (!childOutcome || childOutcome === 'no_change') return parentOutcome ?? childOutcome;
      if (!parentOutcome || parentOutcome === 'no_change') return childOutcome;
      if (parentOutcome === childOutcome) return parentOutcome;
      return 'partial';
    };
    if (
      currentNode.kind === 'decision' &&
      (currentNode.status === 'resolved' || currentNode.status === 'negated') &&
      !openedChildDecision
    ) {
      let rollingChild: InternalResolutionNode = currentNode;
      let ancestorId = currentNode.parentNodeId;
      while (ancestorId) {
        const ancestor = chain.nodes.find(n => n.nodeId === ancestorId);
        if (!ancestor || ancestor.status !== 'resolving') break;
        const hasOpenChildDecision = chain.nodes.some(
          n => n.parentNodeId === ancestor.nodeId && n.kind === 'decision' && (n.status === 'waiting' || n.status === 'resolving'),
        );
        if (hasOpenChildDecision) break;
        if (rollingChild.privateToActor) ancestor.privateToActor = true;
        const samePrivacyOwner = !rollingChild.privateToActor || rollingChild.actorPlayerId === ancestor.actorPlayerId;
        const mergedOutcome = mergeEffectOutcomes(ancestor.effectOutcome, samePrivacyOwner ? rollingChild.effectOutcome : undefined);
        if (mergedOutcome) ancestor.effectOutcome = mergedOutcome;
        ancestor.status = ancestor.effectOutcome === 'blocked' ? 'negated' : 'resolved';
        if (samePrivacyOwner && rollingChild.targetCardInstanceIds?.length) {
          ancestor.targetCardInstanceIds = [...new Set([...(ancestor.targetCardInstanceIds ?? []), ...rollingChild.targetCardInstanceIds])];
        }
        if (samePrivacyOwner && rollingChild.affectedLocationIds?.length) {
          ancestor.affectedLocationIds = [...new Set([...(ancestor.affectedLocationIds ?? []), ...rollingChild.affectedLocationIds])];
        }
        terminalNodes.push(ancestor);
        rollingChild = ancestor;
        ancestorId = ancestor.parentNodeId;
      }
    }

    if (r.pendingDecision) {
      const activeDecNode = chain.nodes.find(n => n.decisionId === r.pendingDecision!.id);
      chain.resolvingNodeId = activeDecNode?.nodeId ?? currentNode.nodeId;
      chain.closed = false;
    } else if (r.responseWindows[0]) {
      const activeWinNode = chain.nodes.find(n => n.windowId === r.responseWindows[0]!.id);
      chain.resolvingNodeId = activeWinNode?.nodeId ?? currentNode.nodeId;
      chain.closed = false;
    } else {
      // Safety invariant (B2): when closing the chain, no node may remain in 'resolving'.
      for (const node of chain.nodes) {
        if (node.status === 'resolving') {
          node.status = 'resolved';
          terminalNodes.push(node);
        }
      }
      delete chain.resolvingNodeId;
      chain.closed = true;
    }

    const publicCardIds = new Set<string>(snapshot.beforePublicCardIds);
    for (const c of this.state.cards) {
      if (c.visibility.scope === 'public' && this.state.abilityRuntime?.cardState[c.instanceId]?.faceDown !== true) {
        publicCardIds.add(c.instanceId);
      }
    }

    return {
      chainId: chain.chainId,
      visualMeta: {
        chainId: chain.chainId,
        nodeId: currentNode.nodeId,
        ...(currentNode.parentNodeId ? { parentNodeId: currentNode.parentNodeId } : {}),
        resolutionStatus: currentNode.status,
        ...(currentNode.negatedByNodeId ? { negatedByNodeId: currentNode.negatedByNodeId } : {}),
      },
      terminalNodes,
      publicCardIds,
    };
  }

  private emitVisualEvent(event: Omit<ProjectedVisualEvent, 'eventId' | 'seq'>): void {
    const seq = ++this.visualEventSeq;
    const chainMeta = this.currentVisualChainMeta;
    this.visualEvents.push({
      ...(chainMeta ? {
        chainId: chainMeta.chainId,
        nodeId: chainMeta.nodeId,
        ...(chainMeta.parentNodeId ? { parentNodeId: chainMeta.parentNodeId } : {}),
        ...(chainMeta.resolutionStatus ? { resolutionStatus: chainMeta.resolutionStatus } : {}),
        ...(chainMeta.negatedByNodeId ? { negatedByNodeId: chainMeta.negatedByNodeId } : {}),
      } : {}),
      ...event,
      seq,
      eventId: `evt:${seq}:${event.kind}`,
    });
    if (this.visualEvents.length > 128) {
      this.visualEvents = this.visualEvents.slice(-128);
    }
  }

  private emitDeckDrawVisual(playerId: string, cardInstanceId: string): void {
    this.emitVisualEvent({ kind: 'cards_drawn', actorPlayerId: playerId, count: 1, visibility: 'public' });
    this.emitVisualEvent({ kind: 'card_zone_transition', actorPlayerId: playerId,
      fromZone: 'deck', toZone: 'hand', transitionKind: 'draw', cardInstanceId, visibility: 'owner_only' });
  }

  private withoutPrivateVisualReceipts(events: SafeEvent[]): SafeEvent[] {
    return events.filter(e => e.type !== KIREI_INTEL_RECEIPT && e.type !== COLD_RECEIPT && e.type !== ASC_FINISH && e.type !== PUBLIC_BOARD_CHANGE && e.type !== EVENT_POOL_LOSS_PLAY_RECEIPT && e.type !== ROCHE_ASCENSION_COMMITTED && e.type !== DISPUTE_OPEN && e.type !== DISPUTE_DONE && e.type !== DISPUTE_PARENT_MOVE && !(e.type==='ability_cost_paid'&&e.triggerEventId?.startsWith('participant-dispute-')) && e.type !== PARTICIPANT_DEFEAT_AUTHORIZED && e.type !== PARTICIPANT_DEFEAT_ASSIGNED && e.type !== PARTICIPANT_DEFEAT_EPOCH_CLOSED && e.type !== DRAW_BONUS_FACT && e.type !== DRAW_CALLBACK_FACT && e.type !== ARCUEID_DRAWN && e.type !== HAORI_DRAW_STARTED && e.type !== 'visual_deck_draw_committed' &&
      e.type !== 'visual_side_deck_draw_committed' && e.type !== 'visual_discard_return_committed' &&
      e.type !== 'visual_card_transition_committed' && e.type !== 'master_ascension_used' &&
      e.type !== 'opponent_skill_turned_face_down' && e.type !== 'opponent_category_banned' &&
      e.type !== 'whiteout_event_offered' && e.type !== 'carmilla_torture_combat_blocked' &&
      !(e.type === 'victory_points_committed' && e.visibility !== undefined && e.visibility !== 'public')).flatMap(e=>{const safe=publicKadocReceipt(e);return safe?[safe]:[];}).map(projectTohnoPublicEvent);
  }

  /** Publish only committed private receipts; never infer from view changes. */
  private affectedJournalForViewer(rows:unknown, viewerId:string): Record<string,unknown>[] {
    return Array.isArray(rows) ? rows.flatMap(row =>
      row && row.viewerId===viewerId && ['skill_turned_face_down','opponent_category_banned'].includes(row.fact?.privateAbility) ? [row.fact]:[]) : [];
  }

  private flushCardMovementVisuals(state: GameState): void {
    const events = state.abilityRuntime?.events ?? [];
    if (events.length < this.cardMovementEventCursor) {
      this.cardMovementEventCursor = events.length;
      return;
    }
    const validZones = new Set([
      'deck', 'special_deck', 'discard', 'hand', 'special_hand',
      'skill', 'attack_area', 'field', 'outside_game', 'removed_from_game', 'attached',
    ]);
    for (let index = this.cardMovementEventCursor; index < events.length; index++) {
      const ev = events[index]!;
      if (!ev.playerId) continue;
      if(ev.type===COLD_PUBLIC&&ev.movedCount===1){
        this.emitVisualEvent({kind:'card_zone_transition',actorPlayerId:ev.playerId,fromZone:'attack_area',toZone:'removed_from_game',transitionKind:'remove_from_game',visibility:'public'});
        continue;
      }
      if (ev.type === 'visual_card_transition_committed' && ev.cardInstanceId) {
        const fromZone = ev.fromZone && validZones.has(ev.fromZone) ? ev.fromZone as ProjectedVisualEvent['fromZone'] : undefined;
        const toZone = ev.toZone && validZones.has(ev.toZone) ? ev.toZone as ProjectedVisualEvent['toZone'] : undefined;
        const transitionKind = ev.details?.transitionKind as ProjectedVisualEvent['transitionKind'];
        // A move receipt can precede the final face-down flag or return to a hidden zone.
        // Freeze permission in this particular visual; never retroactively link a dark
        // move to lifetime public exposure. Prior exposure is only proof of identity
        // for an independently public, non-dark transition at this boundary.
        const instanceId=ev.cardInstanceId;
        const card=state.cards.find(c=>c.instanceId===instanceId);
        const dark=state.abilityRuntime?.cardState[instanceId]?.faceDown===true;
        const publicTransition=ev.visibility==='public'&&!dark;
        const identityKnown=card?.visibility.scope==='public'&&
          !['hand','skill','looked_cards','deck'].includes(card.zone) ||
          state.abilityRuntime?.cardExposureLedger?.some(e=>e.instanceId===instanceId&&e.scope==='public');
        this.emitVisualEvent({
          kind: 'card_zone_transition',
          actorPlayerId: ev.playerId,
          ...(fromZone ? { fromZone } : {}),
          ...(toZone ? { toZone } : {}),
          ...(transitionKind ? { transitionKind } : {}),
          cardInstanceId: ev.cardInstanceId,
          _publicCardIds: publicTransition&&identityKnown ? [instanceId] : [],
          visibility: publicTransition ? 'public' : 'owner_only',
        } as Omit<ProjectedVisualEvent, 'eventId' | 'seq'>);
        continue;
      }
      if (ev.visibility !== ev.playerId) continue;
      if (ev.type === 'master_ascension_used' && ev.sourceCardId) {
        this.emitVisualEvent({
          kind:'master_ascension_used',
          actorPlayerId:ev.playerId,
          cardInstanceId:ev.sourceCardId,
          ...(ev.abilityId ? {abilityId:ev.abilityId} : {}),
          visibility:'owner_only',
        });
        continue;
      }
      if (!ev.cardInstanceId) continue;
      if (ev.type === 'visual_deck_draw_committed') {
        this.emitDeckDrawVisual(ev.playerId, ev.cardInstanceId);
      } else if (ev.type === 'visual_side_deck_draw_committed' || ev.type === 'visual_discard_return_committed') {
        const side = ev.type === 'visual_side_deck_draw_committed';
        if (side) this.emitVisualEvent({ kind: 'cards_drawn', actorPlayerId: ev.playerId, count: 1, visibility: 'public' });
        this.emitVisualEvent({ kind: 'card_zone_transition', actorPlayerId: ev.playerId,
          fromZone: side ? 'special_deck' : 'discard', toZone: side && ev.toZone !== 'hand' ? 'special_hand' : 'hand',
          transitionKind: side ? 'draw' : 'transfer',
          cardInstanceId: ev.cardInstanceId, visibility: 'owner_only' });
      }
    }
    this.cardMovementEventCursor = events.length;
  }

  private emitCommittedTableObservation(observation:CommittedTableObservation):void {
    // Rock and Cold Storage removals have durable anonymous journal rows.
    // Cold Storage already emits its one committed card transition separately.
    if (observation.kind==='india_rock_event_removed'||observation.kind==='cold_storage_card_removed') return;
    const locationId=this.state.players.find(p=>p.id===observation.actor)?.locationId;
    this.emitVisualEvent({kind:observation.kind,actorPlayerId:observation.actor,
      targetPlayerIds:'players' in observation?observation.players:observation.kind==='random_hand_discard'?[observation.target]:[observation.actor],
      ...('count' in observation?{count:observation.count}:{}),
      ...(observation.kind==='reaction_counter_changed'?{delta:observation.deltas[0].amount}:{}),
      ...(locationId?{locationId}:{}),visibility:'public'});
  }

  // Only the named J05 counter is bridged on automatic action/battle end.
  // Other automatic settlements remain on their existing paths (J02).
  private resolveAutomatic<T>(state:GameState,stage:AutomaticStage,settle:()=>T):T {
    const eventStart=state.abilityRuntime?.events.length ?? 0;
    const result=settle();
    this.publishAutomaticEvents(state,stage,eventStart);
    return result;
  }

  private publishAutomaticEvents(state:GameState,stage:AutomaticStage,eventStart:number):void {
    const events=state.abilityRuntime?.events;
    if (!events || events.length<=eventStart) return;
    const tail=events.slice(eventStart);
    const facts=automaticAbilityReceipts(state,stage,tail);
    if (facts.length) this.record('automatic_settlement',stage,{automaticReceipts:facts},state);
    this.publishCommittedPublicBoardChanges(state,tail);
    if (state===this.state && (stage==='action' || stage==='battle')) this.publishCommittedReactionCounterEvents(tail);
  }

  private publishCommittedPublicBoardChanges(state:GameState,events:readonly SafeEvent[]):void {
    const facts=events.flatMap(event=>committedPublicBoardChange(state,event)??[]);
    if (facts.length) this.record('public_board_change','public board change',{tableJournal:facts},state);
  }

  private publishCommittedReactionCounterEvents(events:readonly SafeEvent[]):void {
    for (const event of events) {
      const observation=committedTableObservation(this.state,event);
      if (observation?.kind!=='reaction_counter_changed') continue;
      this.record(observation.kind,observation.actor,{tableJournal:[observation]});
      this.emitCommittedTableObservation(observation);
    }
  }

  private captureAbilityVisualEvents(actorPlayerId: string, events: readonly SafeEvent[]): void {
    const feedbackGroups = new Map<string, {
      actorPlayerId: string;
      locationId?: LocationId;
      sourceCardId?: string;
      abilityId?: string;
      cardName?: string;
      revealedDiscardCards: RevealedDiscardCardVisualEntry[];
      costDelta?: number;
      newCost?: number;
      powerDelta?: number;
      matched?: boolean;
      summaryZh?: string;
      routeSteps?: string[];
      hiddenJoins?: number;
      routes?: ProjectedAttackCardRoute[];
    }>();
    const ensureFeedbackGroup = (ev: SafeEvent, targetPlayer: string, locationId?: LocationId) => {
      const key = `${targetPlayer}:${ev.sourceCardId ?? ''}:${ev.abilityId ?? ''}`;
      let group = feedbackGroups.get(key);
      if (!group) {
        const srcCard = ev.sourceCardId ? this.state.cards.find(c => c.instanceId === ev.sourceCardId) : undefined;
        const srcDef = srcCard ? this.state.abilityRuntime?.pack.cards[srcCard.definitionId] : undefined;
        group = {
          actorPlayerId: targetPlayer,
          ...(locationId ? { locationId } : {}),
          ...(ev.sourceCardId ? { sourceCardId: ev.sourceCardId } : {}),
          ...(ev.abilityId ? { abilityId: ev.abilityId } : {}),
          ...(srcDef?.name ? { cardName: srcDef.name } : {}),
          revealedDiscardCards: [],
        };
        feedbackGroups.set(key, group);
      }
      return group;
    };

    for (const ev of events) {
      const observation=committedTableObservation(this.state,ev);
      if (observation) {
        if (observation.kind!=='waver_investigation_topdeck') this.emitCommittedTableObservation(observation);
        continue;
      }
      const ascensionSource = [ev.sourceCardId,ev.cardInstanceId].find(id=>id?.startsWith('master-ascension:'));
      if (ascensionSource && ['card_revealed_and_discarded','ability_resolution_feedback','ability_attack_route_feedback'].includes(ev.type)) {
        const source = this.state.cards.find(c=>c.instanceId===ascensionSource);
        if (source?.visibility.scope !== 'public' || this.state.abilityRuntime?.cardState[ascensionSource]?.faceDown) continue;
      }
      const targetPlayer = ev.playerId ?? actorPlayerId;
      const locationId = this.state.players.find(p => p.id === targetPlayer)?.locationId;
      const defeat = committedEffectDefeat(this.state, ev);
      if (ev.type === 'card_revealed_and_discarded' && ev.cardInstanceId) {
        const group = ensureFeedbackGroup(ev, targetPlayer, locationId);
        const card = this.state.cards.find(c => c.instanceId === ev.cardInstanceId);
        const def = card ? this.state.abilityRuntime?.pack.cards[card.definitionId] : undefined;
        const details = (ev.details ?? {}) as Record<string, string | undefined>;
        const parsedPrinted = details.printedPower !== undefined ? Number(details.printedPower) : undefined;
        const printed = typeof parsedPrinted === 'number' && Number.isFinite(parsedPrinted)
          ? parsedPrinted
          : (typeof def?.cardFace?.basePower === 'number' ? def.cardFace.basePower : undefined);
        const cardMatched = details.matched === 'true' ? true : (details.matched === 'false' ? false : undefined);
        group.revealedDiscardCards.push({
          cardInstanceId: ev.cardInstanceId,
          definitionId: details.definitionId ?? card?.definitionId ?? ev.cardInstanceId,
          cardName: details.cardName ?? def?.name ?? card?.definitionId ?? ev.cardInstanceId,
          ...(printed !== undefined ? { basePower: printed } : {}),
          ...(cardMatched !== undefined ? { matched: cardMatched } : {}),
        });
      } else if ((ev.type === 'ability_attack_route_feedback' && ev.fromZone === 'deck') ||
          (ev.type === 'borrowed_attack_added' && ev.fromZone === 'deck' && ev.toZone === 'attack_area')) {
        const source = ev.sourceCardId ? this.state.cards.find(c => c.instanceId === ev.sourceCardId) : undefined;
        // Do not turn a hidden ability source or hidden drawn card into a public reveal.
        if (!source || source.visibility.scope !== 'public' || this.state.abilityRuntime?.cardState[source.instanceId]?.faceDown === true) continue;
        const group = ensureFeedbackGroup(ev, targetPlayer, locationId);
        const outcome = ev.details?.outcome;
        const addRoute = (deckPlayerId: string, destination: ProjectedAttackCardRoute['destination']) => {
          if (!this.state.players.some(p => p.id === deckPlayerId)) return;
          const routes = group.routes ??= [];
          const last = routes[routes.length - 1];
          if (last?.deckPlayerId === deckPlayerId && last.destination === destination) last.count++;
          else routes.push({ deckPlayerId, destinationPlayerId: targetPlayer, destination, count: 1 });
        };
        const routedCard = ev.cardInstanceId ? this.state.cards.find(c => c.instanceId === ev.cardInstanceId) : undefined;
        const visibleName = routedCard?.zone === 'attack_area' && routedCard.visibility.scope === 'public' &&
          this.state.abilityRuntime?.cardState[routedCard.instanceId]?.faceDown === false
          ? this.state.abilityRuntime?.pack.cards[routedCard.definitionId]?.name : undefined;
        if (ev.type === 'borrowed_attack_added') {
          if (ev.details?.ownerId) addRoute(ev.details.ownerId, 'attack_area');
          (group.routeSteps ??= []).push(`从对手牌库借入${visibleName ? '【' + visibleName + '】' : '1 张牌'} → 明置加入攻击`);
        } else if (outcome === 'hidden_join' && ev.toZone === 'attack_area' && ev.movedCount === 1) {
          group.hiddenJoins = (group.hiddenJoins ?? 0) + 1;
          addRoute(targetPlayer, 'attack_area');
        } else if (outcome === 'no_match' && ev.toZone === 'discard') {
          addRoute(targetPlayer, 'discard');
          (group.routeSteps ??= []).push('抽到的牌不符合匹配条件 → 弃置，停止不断');
        } else if (outcome === 'matching_join' && ev.toZone === 'attack_area') {
          addRoute(targetPlayer, 'attack_area');
          const label = visibleName ? '【' + visibleName + '】' : '1 张基础攻击';
          const attr = visibleName && ev.details?.matchedAttribute ? `（同属性：${ev.details?.matchedAttribute}）` : '（属性匹配）';
          const cost = ev.details?.manaSpent === '1' ? '，魔力 −1' : '';
          const stop = ev.details?.stoppedAtZero === 'true' ? '，魔力归零，停止不断' : '';
          (group.routeSteps ??= []).push(`抽到${label}${attr} → 加入攻击${cost}${stop}`);
        }
      } else if (ev.type === 'ability_resolution_feedback') {
        const group = ensureFeedbackGroup(ev, targetPlayer, locationId);
        const details = (ev.details ?? {}) as Record<string, string | undefined>;
        if (details.cardName) group.cardName = details.cardName;
        const costDelta = details.costDelta !== undefined ? Number(details.costDelta) : undefined;
        const newCost = details.newCost !== undefined ? Number(details.newCost) : undefined;
        const powerDelta = details.powerDelta !== undefined ? Number(details.powerDelta) : undefined;
        if (costDelta !== undefined && Number.isFinite(costDelta)) group.costDelta = costDelta;
        if (newCost !== undefined && Number.isFinite(newCost)) group.newCost = newCost;
        if (powerDelta !== undefined && Number.isFinite(powerDelta)) group.powerDelta = powerDelta;
        if (details.matched === 'true') group.matched = true;
        else if (details.matched === 'false') group.matched = false;
        if (typeof details.summaryZh === 'string') group.summaryZh = details.summaryZh;
      } else if (ev.type === 'mana_adjusted' && typeof ev.delta === 'number' && ev.delta !== 0) {
        this.emitVisualEvent({
          kind: 'resource_delta',
          actorPlayerId: targetPlayer,
          targetPlayerIds: [targetPlayer],
          ...(locationId ? { locationId } : {}),
          resource: 'MANA',
          delta: ev.delta,
          visibility: 'public',
        });
      } else if ((ev.type === 'vp_adjusted' || (ev.type === 'ability_cost_paid' && ev.resource === 'victory_points')) && typeof ev.delta === 'number' && ev.delta !== 0) {
        this.emitVisualEvent({
          kind: 'resource_delta',
          actorPlayerId: targetPlayer,
          targetPlayerIds: [targetPlayer],
          ...(locationId ? { locationId } : {}),
          resource: 'VP',
          delta: ev.delta,
          visibility: 'public',
        });
        if (ev.delta > 0) {
          this.emitVisualEvent({
            kind: 'vp_source_label',
            actorPlayerId: targetPlayer,
            targetPlayerIds: [targetPlayer],
            ...(locationId ? { locationId } : {}),
            resource: 'VP',
            delta: ev.delta,
            vpSourceLabelZh: ev.details?.sourceLabel ?? ev.sourceCardId ?? '能力结算',
            visibility: 'public',
          });
        }
      } else if (ev.type==='command_seals_adjusted' && ev.details?.sealSemantic==='actual_ordinary_use' &&
          committedResourceEffect(ev)?.resource==='command_seals' && (ev.delta ?? 0)<0) {
        this.emitVisualEvent({
          kind: 'command_spell_used',
          actorPlayerId: targetPlayer,
          targetPlayerIds: [targetPlayer],
          ...(locationId ? { locationId } : {}),
          visibility: 'public',
        });
      } else if (defeat && ev.controllerId && (ev.visibility === undefined || ev.visibility === 'public')) {
        this.emitVisualEvent({
          kind: 'effect_defeat_timing',
          actorPlayerId: ev.controllerId,
          targetPlayerIds: [defeat.player],
          locationId: defeat.location as LocationId,
          defeatTiming: this.state.round.activePhase === 'battle' ? 'post_battle_settlement' : 'immediate_in_phase',
          visibility: 'public',
        });
      } else if (ev.type === 'defeat_ignored' || ev.type === 'immune_to_defeat_triggered' || ev.type === 'ability_immunity_triggered') {
        this.emitVisualEvent({
          kind: 'immunity_shield',
          actorPlayerId: targetPlayer,
          targetPlayerIds: [targetPlayer],
          ...(locationId ? { locationId } : {}),
          immunityKind: ev.type === 'ability_immunity_triggered' ? 'immune_to_other_player_abilities' : 'luck_ignore_defeat',
          visibility: 'public',
        });
      } else if (ev.type === 'card_played' || ev.type === 'on_card_played') {
        this.emitVisualEvent({
          kind: 'card_played',
          actorPlayerId: targetPlayer,
          ...(locationId ? { locationId } : {}),
          visibility: 'public',
        });
      } else if (ev.type === 'ability_activated') {
        this.emitVisualEvent({
          kind: 'ability_activated',
          actorPlayerId: targetPlayer,
          ...(locationId ? { locationId } : {}),
          visibility: 'public',
        });
      } else if (ev.type === 'hand_revealed_for_regular_play') {
        this.emitVisualEvent({
          kind: 'hand_all_dark_fallback',
          actorPlayerId: targetPlayer,
          targetPlayerIds: [targetPlayer],
          ...(locationId ? { locationId } : {}),
          summaryZh: '因事件牌限制该玩家无法全部明置打牌',
          visibility: 'public',
        });
      } else if (ev.type === 'card_temporarily_removed_and_replaced' && ev.details?.removedCardId) {
        const returnZone = ev.details.returnZone === 'skill' || ev.details.returnZone === 'discard'
          ? ev.details.returnZone : undefined;
        this.emitVisualEvent({
          kind: 'temporary_remove_started',
          actorPlayerId: targetPlayer,
          targetPlayerIds: [ev.details.removedOwnerPlayerId ?? targetPlayer],
          ...(locationId ? { locationId } : {}),
          cardInstanceId: ev.details.removedCardId,
          ...(ev.details.removedDefinitionId ? { definitionId: ev.details.removedDefinitionId } : {}),
          ...(ev.details.removedCardName ? { cardName: ev.details.removedCardName } : {}),
          ...(returnZone ? { returnZone } : {}),
          visibility: 'public',
        });
      }
    }

    for (const group of feedbackGroups.values()) {
      const summaryZh = [
        group.summaryZh,
        ...(group.routeSteps ?? []),
        group.hiddenJoins ? `从牌库抽 ${group.hiddenJoins} 张 → 暗置加入攻击` : undefined,
      ].filter(Boolean).join('；');
      this.emitVisualEvent({
        kind: 'skill_effect_feedback',
        actorPlayerId: group.actorPlayerId,
        targetPlayerIds: [group.actorPlayerId],
        ...(group.locationId ? { locationId: group.locationId } : {}),
        ...(group.sourceCardId ? { cardInstanceId: group.sourceCardId } : {}),
        ...(group.cardName ? { cardName: group.cardName } : {}),
        ...(group.abilityId ? { abilityId: group.abilityId } : {}),
        ...(group.revealedDiscardCards.length ? { revealedDiscardCards: group.revealedDiscardCards } : {}),
        ...(group.costDelta !== undefined ? { costDelta: group.costDelta } : {}),
        ...(group.newCost !== undefined ? { newCost: group.newCost } : {}),
        ...(group.powerDelta !== undefined ? { powerDelta: group.powerDelta } : {}),
        ...(group.matched !== undefined ? { matched: group.matched } : {}),
        ...(summaryZh ? { summaryZh } : {}),
        ...(group.routes?.length ? { attackCardRoutes: group.routes } : {}),
        visibility: 'public',
      });
    }
  }

  private resetVisualEventsFromLogs(): void {
    this.cardMovementEventCursor = this.state.abilityRuntime?.events.length ?? 0;
    this.visualEventSeq = this.logs.length;
    this.visualEvents = [];
  }

  private recentTableLogs(viewerId:string):MatchSessionLogEntry[] {
    const cancelledIds = this.cancelledLogIds;
    const notCancelled = (entry: MatchSessionLogEntry) => !cancelledIds.has(entry.id);
    const lastRaw=this.logs.slice(-80).filter(notCancelled);
    const reset=(entry:MatchSessionLogEntry)=>entry.type==='replay_restored'||entry.type==='round_restarted';
    if (lastRaw.some(reset)) return lastRaw;
    // A reconnect still gets its last 80 diagnostics, plus a bounded near-term history of
    // actual table receipts. Authorization is rechecked by projectLogEntry for every row.
    const backfill:MatchSessionLogEntry[]=[];
    const minRound=this.state.round.roundNumber-2;
    const tableKinds=new Set(['battle_resolved','battle_scored','recon_reward_scored','event_placed','event_revealed',
      'situation_applied','player_deployed','deployment_bid_paid','nitocris_event_buried','reaction_counter_changed','public_board_change',
      'automatic_settlement','cards_drawn','round_cards_discarded','standard_round_end_resolved']);
    const first=Math.max(0,this.logs.length-80-4096);
    for (let i=this.logs.length-80-1;i>=first&&backfill.length<120;i--) {
      const entry=this.logs[i]!;
      if (entry.round<minRound || reset(entry)) break;
      if (cancelledIds.has(entry.id)) continue;
      const ownerHistory=entry.payload?.ownerTableJournal as {viewerId?:unknown;facts?:unknown}|undefined;
      if (entry.type==='dispatch_ok') {
        const publicFacts=projectHistoricalPublicAutomaticFacts(entry.payload?.automaticReceipts,viewerId,entry.id);
        if (Array.isArray(entry.payload?.tableJournal)&&entry.payload.tableJournal.length>0 ||
            ownerHistory?.viewerId===viewerId&&Array.isArray(ownerHistory.facts)&&ownerHistory.facts.length>0 ||
            this.affectedJournalForViewer(entry.payload?.affectedTableJournal,viewerId).length>0 || publicFacts.length>0) {
          // Never bring back raw command arguments, private automatic facts or runtime events.
          // Keep the original carrier ID and already-sanitized public fact IDs.
          backfill.push({...entry,payload:{tableJournal:entry.payload && this.sharedTableJournal(entry.payload),ownerTableJournal:ownerHistory,
            affectedTableJournal:entry.payload?.affectedTableJournal,...(publicFacts.length?{automaticFacts:publicFacts}:{})}});
        }
        continue;
      }
      if (entry.type==='workshop_deployment_mana_awarded') {
        // Keep the legacy log for signed restore and occupancy; backfill only the public receipt.
        const facts=projectAutomaticFacts(entry.payload?.automaticReceipts,viewerId,entry.id)
          ?.filter(fact=>fact.audience==='public');
        if (facts?.length) {
          const {id,round,phase}=entry;
          backfill.push({id,round,phase,type:'automatic_settlement',message:'deployment',payload:{automaticFacts:facts}});
        }
        continue;
      }
      if (!tableKinds.has(entry.type)) continue;
      if ((entry.type==='event_placed'||entry.type==='event_revealed') &&
          (entry.payload?.placement as {visibility?:{scope?:unknown}}|undefined)?.visibility?.scope!=='public') continue;
      backfill.push(entry);
    }
    return backfill.reverse().concat(lastRaw);
  }

  private historicalEventBack(value: unknown): Record<string, unknown> {
    const locationId = isRestoreRecord(value) ? value.locationId : undefined;
    return { ...(typeof locationId === 'string' ? { locationId } : {}), hidden: true,
      visibility: { scope: 'hidden_until_trigger' } };
  }


  // Old accepted private choices could carry a public play with its physical ID.
  // Preserve the play itself without retaining the choice-to-card link on restore.
  private sharedTableJournal(payload: Record<string, unknown>): unknown {
    const command=payload.command as Record<string,unknown>|undefined;
    const facts=payload.tableJournal;
    if (command?.type!=='choose_target' || command.privateSelection!=='redacted' || !Array.isArray(facts)) return facts;
    return facts.map(fact=>{
      if (!fact || typeof fact!=='object' || fact.kind!=='play' || !('source' in fact)) return fact;
      const {source:_privatePlaySource,...publicPlay}=fact;
      return publicPlay;
    });
  }

  private projectLogEntry(
    entry: MatchSessionLogEntry,
    viewerId: string,
    precomputedHiddenEventIds?: string[],
  ): MatchSessionLogEntry {
    if (entry.type === 'event_drawn') {
      // Drawing from a hidden deck is not a public reveal; the placement has its own receipt.
      const remaining = entry.payload?.remaining;
      return { ...entry, message: 'event drawn', payload: typeof remaining === 'number' ? { remaining } : {} };
    }
    let historicalHiddenIds: string[] | undefined;
    if (entry.type === 'event_placed' || entry.type === 'event_revealed') {
      const placement = entry.payload?.placement;
      if (!isRestoreRecord(placement) || !isRestoreRecord(placement.visibility) || placement.visibility.scope !== 'public') {
        // A later reveal/swap and today's private peek permission cannot publish the old receipt.
        const back = this.historicalEventBack(placement);
        return { ...entry, message: typeof back.locationId === 'string' ? back.locationId + ':hidden-event' : 'hidden-event',
          payload: { placement: back } };
      }
      const sameDefinitionWasHidden = entry.payload?.historicalSameDefinitionHidden;
      if (typeof sameDefinitionWasHidden === 'boolean' && typeof placement.eventCardId === 'string') {
        historicalHiddenIds = sameDefinitionWasHidden ? [placement.eventCardId] : [];
      }
    } else if (entry.type === 'round_start' && Array.isArray(entry.payload?.events)) {
      historicalHiddenIds = entry.payload.events.flatMap((event: unknown) =>
        isRestoreRecord(event) && typeof event.eventCardId === 'string' &&
        (!isRestoreRecord(event.visibility) || event.visibility.scope !== 'public') ? [event.eventCardId] : []);
    }
    // Pre-capture public rows keep their conservative legacy projection.
    const hiddenEventIds = historicalHiddenIds ?? precomputedHiddenEventIds ??
      (canViewFaceDownEvents(this.state, viewerId) ? [] : this.state.eventPlacements
        .filter(event => event.visibility.scope !== 'public').map(event => event.eventCardId));
    let message = entry.message;
    for (const eventId of hiddenEventIds) message = message.split(eventId).join('hidden-event');
    if (!entry.payload) {
      return { ...entry, message };
    }
    const projected: MatchSessionLogEntry = { ...entry, message, payload: structuredClone(entry.payload) };
    let payload = projected.payload!;
    const automaticFacts=projectAutomaticFacts(payload.automaticReceipts,viewerId,entry.id);
    delete payload.automaticReceipts;
    delete payload.historicalSameDefinitionHidden;
    if (['attached_card_returned','attack_area_skill_closed','attack_area_card_discarded','attack_area_card_removed',
      'spent_skill_removed_at_round_end','temporary_remove_returned'].includes(entry.type)) {
      const mayView=payload.cleanupWasPublic===true || viewerId===(payload.cleanupOwnerId??payload.ownerPlayerId);
      if (!mayView) {
        projected.message=entry.type;
        payload={};
      } else {
        if (entry.type==='attached_card_returned' && viewerId!==payload.cleanupOwnerId) delete payload.attachment;
        delete payload.cleanupWasPublic;
        delete payload.cleanupOwnerId;
      }
    }
    if (entry.type==='player_deployed') delete payload.sourceCardId;
    if (entry.type==='nitocris_event_buried') projected.message='Egyptian Magic burial';
    if (entry.type==='round_cards_discarded') {
      payload.eventDiscardedCount=Array.isArray(payload.eventDiscarded)?payload.eventDiscarded.length:0;
      payload.eventReturnedCount=Array.isArray(payload.eventReturned)?payload.eventReturned.length:0;
      delete payload.eventDiscarded;
      delete payload.eventReturned;
    }
    if (entry.type==='dispatch_ok' && Array.isArray(payload.tableJournal)) payload.tableJournal=this.sharedTableJournal(payload);
    const ownerHistory=payload.ownerTableJournal as {viewerId?:unknown;facts?:unknown}|undefined;
    delete payload.ownerTableJournal;
    const affectedHistory=this.affectedJournalForViewer(payload.affectedTableJournal,viewerId);
    delete payload.affectedTableJournal;
    if(affectedHistory.length) payload.tableJournal=[...(Array.isArray(payload.tableJournal)?payload.tableJournal:[]),...affectedHistory];
    if (ownerHistory?.viewerId===viewerId && Array.isArray(ownerHistory.facts)) {
      payload.tableJournal=[...(Array.isArray(payload.tableJournal)?payload.tableJournal:[]),...ownerHistory.facts];
    }
    if (entry.type === 'battle_scored' || entry.type === 'elimination_batch_resolved') {
      payload = projectHistoricalScoringPayload(payload) as Record<string, unknown>;
    }
    if (entry.type === 'situation_pre_discard' && Array.isArray(payload.burned)) {
      payload = { count: payload.burned.length };
    }
    if (entry.type === 'cards_drawn' && payload.playerId !== viewerId) {
      payload = { playerId: payload.playerId, handLimit: payload.handLimit,
        drawCount: Array.isArray(payload.drawn) ? payload.drawn.length : 0 };
    }
    if (entry.type === 'directive_recorded' && entry.message === 'replace_one_deck_card_with_origin_bullet') {
      delete payload.replacedInstanceId;
    }
    if (entry.type === 'session_start') {
      // Older saves stored the shuffle seed in the startup log.
      delete payload.seed;
      if (Array.isArray(payload.pairings)) {
        payload.pairings = payload.pairings.map((pairing: Record<string, unknown>) =>
          pairing.playerId === viewerId || this.state.abilityRuntime?.revealedServants.includes(String(pairing.playerId))
            ? pairing : { playerId: pairing.playerId, master: pairing.master });
      }
    }
    if (Array.isArray(payload.events)) {
      if (entry.type === 'round_start') {
        payload.events = payload.events.map((event: unknown) =>
          isRestoreRecord(event) && isRestoreRecord(event.visibility) && event.visibility.scope === 'public'
            ? event : this.historicalEventBack(event));
      } else {
        payload.events = payload.events.filter((event: Record<string, unknown>) =>
          event.type!==KIREI_INTEL_RECEIPT && event.type!==COLD_RECEIPT && event.type!==ASC_FINISH && event.type!=='ruler_seal_transferred' && event.type!=='bound_opponent_round_rule_applied' &&
          (typeof event.visibility !== 'string' || event.visibility === viewerId ||
            event.visibility==='public'&&(event.type==='tohno_communion_sample'||event.type==='tohno_communion_finished')));
      }
    }
    if (entry.type === 'ai_decision' && payload.type === 'choose_target') {
      projected.payload = { type: 'choose_target', privateSelection: 'redacted' };
      return projected;
    }
    const command = payload.command as Record<string, unknown> | undefined;
    if (command?.type === 'choose_target' || command?.type === 'stage_attack_card' || command?.type === 'play_card' && command.faceDown === true) {
      payload.command = { type: command.type, privateSelection: 'redacted' };
    }
    if (automaticFacts) payload.automaticFacts=automaticFacts;
    projected.payload = hiddenEventIds.length > 0
      ? this.projectEventPayload(payload, hiddenEventIds) as Record<string, unknown>
      : payload;
    // Only the original receipt proves a public reveal, even if another copy is hidden.
    // Export the public title/location/value only. Never unmask a redacted id or any modifiers.
    if (entry.type==='event_revealed' || entry.type==='event_placed') {
      const placement=entry.payload.placement as {eventCardId?:unknown;locationId?:unknown;victoryPoints?:unknown;visibility?:{scope?:unknown}}|undefined;
      const definition=placement?.eventCardId;
      if (placement?.visibility?.scope==='public' && typeof definition==='string') {
        const name=this.state.abilityRuntime?.pack.eventCatalog?.[definition]?.name ?? eventCardById.get(definition)?.name;
        if (name && name!==definition && typeof placement.locationId==='string') {
          projected.payload.publicEventName=name;
          if (hiddenEventIds.includes(definition)) projected.payload.publicPlacement={
            locationId:placement.locationId, victoryPoints:placement.victoryPoints, visibility:{scope:'public'},
          };
        }
        const extra=projected.payload.extraSituationId;
        if (typeof extra==='string') projected.payload.publicExtraName=situationById.get(extra)?.name;
      }
    }
    return projected;
  }

  private projectEventPayload(value: unknown, hiddenIds: string[]): unknown {
    if (hiddenIds.length === 0) return value;
    if (typeof value === 'string') return hiddenIds.reduce((text, id) => text.split(id).join('hidden-event'), value);
    if (Array.isArray(value)) return value.map(entry => this.projectEventPayload(entry, hiddenIds));
    if (!value || typeof value !== 'object') return value;
    const record = value as Record<string, unknown>;
    if (typeof record.eventCardId === 'string' && hiddenIds.includes(record.eventCardId)) {
      return { ...(record.locationId ? { locationId: record.locationId } : {}), hidden: true,
        ...(record.visibility ? { visibility: { scope: 'hidden_until_trigger' } } : {}) };
    }
    return Object.fromEntries(Object.entries(record).map(([key, child]) => [key, this.projectEventPayload(child, hiddenIds)]));
  }

  /** Borrowed replay snapshots must only be read during immediate synchronous encoding. */
  serializeSession(copyReplaySnapshots = true): MatchSessionSnapshot {
    const lightweightReplay = this.offlineReplaySnapshots === 'none';
    const authorityField = persistedOpponentCloseToOneAuthorityField(this.state, this.persistenceSecret, this.persistenceScope);
    const currentSeal = authorityField.opponentCloseToOneServerAuthority;
    const replayEntries = lightweightReplay ? [] : replayManifestEntries(this.replaySnapshots);
    if (!lightweightReplay) {
      rememberOpponentCloseToOneTrustedReplayLineage(this.persistenceScope, this.state, replayEntries);
    }
    const replaySensitive = !lightweightReplay && hasOpponentCloseToOneReplayAuthority(currentSeal, this.replaySnapshots);
    const snapshot: MatchSessionSnapshot = {
      version: 1,
      seed: this.seed,
      humanPlayerId: this.humanPlayerId,
      humanPlayerIds: [...this.humanPlayerIds],
      maxActionsPerPlayer: this.maxActionsPerPlayer,
      state: structuredClone(this.state),
      ...authorityField,
      ...persistedBattlefieldAttackOfferField(this.state, this.persistenceSecret, this.persistenceScope),
      ...persistedBattleCloseDrawPlayField(this.state, this.persistenceSecret, this.persistenceScope),
      ...(replaySensitive ? {
        opponentCloseToOneReplayManifest: persistOpponentCloseToOneReplayManifest(
          this.state,
          replayEntries,
          this.persistenceSecret,
          this.persistenceScope,
        ),
      } : {}),
      logs: structuredClone(this.logs),
      replay: structuredClone(this.replay),
      replaySnapshots: lightweightReplay
        ? []
        : copyReplaySnapshots ? structuredClone(this.replaySnapshots) : this.replaySnapshots,
      ...(lightweightReplay ? { offlineReplaySnapshots: 'none' as const } : {}),
      battleHistory: structuredClone(this.battleHistory),
      ...(this.stopReason ? { stopReason: this.stopReason } : {}),
      ...(this.rejection ? { rejection: structuredClone(this.rejection) } : {}),
      ...(this.safeUndoCheckpoint && this.canUndoLastAction(this.safeUndoCheckpoint.playerId)
        ? { safeUndoCheckpoint: structuredClone(this.safeUndoCheckpoint) }
        : {}),
    };
    return {
      ...snapshot,
      ...persistDeferredRuntimeStateSeal(
        currentDeferredAuthorityPayload(snapshot),
        this.persistenceSecret,
        this.persistenceScope,
      ),
    };
  }

  consumeDirective(id: string): boolean {
    this.safeUndoCheckpoint = null;
    const outcome = this.standardOutcome();
    if (outcome?.reason === 'morgan_ideal' || outcome?.reason === 'saber_excalibur' ||
        outcome?.reason === 'alien_fantasy_tree' || outcome?.reason === 'lionking_rhongomyniad' || outcome?.kind === 'co_winners') return false;
    if (id.startsWith('host:')) {
      const index = Number(id.slice('host:'.length)) - 1;
      const hostRequests = this.state.abilityRuntime?.hostRequests;
      const directive = hostRequests?.[index];
      if (!hostRequests || !directive) return false;
      hostRequests.splice(index, 1);
      this.record('directive_consumed', id, directive as unknown as Record<string, unknown>);
      this.checkpoint(`consume ${id}`);
      return true;
    }
    const directives = this.modeState().masterDirectives as Array<Record<string, unknown>> | undefined;
    const directive = directives?.find((entry, index) => {
      const viewId = classifyDirective({ id: `directive:${index + 1}`, ...entry }, Boolean(entry.consumed)).id;
      const rawId = String(entry.id ?? `${entry.controllerId ?? 'host'}:${entry.directive ?? entry.type}:${JSON.stringify(entry).length}`);
      return viewId === id || rawId === id;
    });
    if (!directive) return false;
    directive.consumed = true;
    this.record('directive_consumed', id, directive);
    this.checkpoint(`consume ${id}`);
    return true;
  }

  installRestoredSafeUndoMetadata(logs: readonly MatchSessionLogEntry[], checkpoint?: SafeUndoCheckpointRecord): void {
    this.cancelledLogIds = collectCancelledLogIds(logs);
    this.safeUndoCheckpoint = checkpoint ? structuredClone(checkpoint) : null;
  }

  /** Install executable metadata only after the caller has validated the saved state. */
  installRestoredState(state: GameState): void {
    this.safeUndoCheckpoint = null;
    this.cancelledLogIds.clear();
    this.state = state;
    this.cardMovementEventCursor = state.abilityRuntime?.events.length ?? 0;
    this.visualEvents = [];
    refreshSituationPowerScope(state);
    if (this.restorePackKind !== 'production_executable') return;
    const pack = state.abilityRuntime!.pack as ExecutableCardPack;
    this.pairings = [...state.players].sort((left, right) => left.seat - right.seat).map(player => ({
      playerId: player.id,
      seat: player.seat,
      master: pack.characters[player.masterCardId]!,
      servant: pack.characters[player.servantCardId]!,
    }));
    this.rawCards = new Map(Object.values(pack.cards).map(card => [card.id, card]));
  }

  restoreToCheckpoint(checkpointId: string): boolean {
    const snapshot = this.replaySnapshots.find((candidate) => candidate.checkpointId === checkpointId);
    if (!snapshot) return false;
    // Legacy action checkpoints have no trustworthy movement / regular-play continuation.
    if (snapshot.state.round.activePhase === 'action' && !actionTurnProgress(snapshot.state, this.humanPlayerId)) return false;
    if (!verifyDeferredRuntimeStateSeal(
      replayDeferredAuthorityPayload(snapshot),
      snapshot.deferredRuntimeStateSeal,
      this.persistenceSecret,
      this.persistenceScope,
      checkpointId,
    )) return false;
    const candidateState = structuredClone(snapshot.state);
    const candidateLogs = structuredClone(snapshot.logs);
    const candidateBattleHistory = structuredClone(snapshot.battleHistory);
    const candidateRejection = snapshot.rejection ? structuredClone(snapshot.rejection) : undefined;
    const checkpointDigest = replayCheckpointDigest(snapshot);
    if (!isCanonicalOpponentCloseToOneQueueForRestore(candidateState)) return false;
    if (!restoreOpponentCloseToOneServerAuthority(
      candidateState,
      snapshot.opponentCloseToOneServerAuthority,
      this.persistenceSecret,
      this.persistenceScope,
      checkpointId,
      checkpointDigest,
    )) return false;
    if (!restoreBattlefieldAttackOfferField(candidateState, snapshot.battlefieldAttackOfferServerAuthority,
      this.persistenceSecret, this.persistenceScope, checkpointId)) return false;
    if (!restoreBattleCloseDrawPlayField(candidateState, snapshot.battleCloseDrawPlayServerAuthority,
      this.persistenceSecret, this.persistenceScope, checkpointId)) return false;
    this.installRestoredState(candidateState);
    if (!actionTurnProgress(this.state, this.humanPlayerId)) initializeActionTurns(this.state);
    this.logs = candidateLogs;
    this.cancelledLogIds = collectCancelledLogIds(this.logs);
    // B1: Restore exact checkpoint visualEventSeq independently of logs.length (preserve v1 wire snapshot bytes).
    const savedVisualSeq = this.visualEventSeqByCheckpoint.get(checkpointId);
    if (savedVisualSeq !== undefined) {
      this.cardMovementEventCursor = this.state.abilityRuntime?.events.length ?? 0;
      this.visualEventSeq = savedVisualSeq;
      this.visualEvents = [];
    } else {
      this.resetVisualEventsFromLogs();
    }
    this.battleHistory = candidateBattleHistory;
    this.consumedDirectiveCount = snapshot.consumedDirectiveCount;
    this.stopReason = snapshot.stopReason;
    this.rejection = candidateRejection;
    synchronizeOpponentCloseToOneCurrentTrust(this.state, this.persistenceScope);
    this.record('replay_restored', checkpointId);
    return true;
  }

  private buildInitialState(
    startingServantIds?: readonly string[],
    startingMasterIds?: readonly string[],
    preserveRosterOrder = false,
    randomizeInitialSeats = false,
    startingBonusManaByPlayerId?: Record<string, number>,
    startingPseudoVpByPlayerId?: Record<string, number>,
  ): { state: GameState; pairings: MatchSession['pairings']; rawCards: MatchSession['rawCards'] } {
    const resolvedMasters = startingMasters(startingMasterIds);
    const masters =
      preserveRosterOrder && startingMasterIds
        ? resolvedMasters.slice(0, 7)
        : shuffle(resolvedMasters, this.seed).slice(0, 7);
    const resolvedServants = startingServantIds ? startingServants(startingServantIds) : playableServantPool;
    const servants =
      preserveRosterOrder && startingServantIds
        ? resolvedServants.slice(0, 7)
        : shuffle(resolvedServants, this.seed ^ 0x9e3779b9);
    const pairings = masters.map((master, index) => ({ playerId: `p${index + 1}`, seat: index + 1, master, servant: servants[index]! }));
    const pack = runtimeContent.rules;
    const rawCards = new Map<string, RuntimeRawCard>(Object.values(pack.cards).map((card) => [card.id, card] as const));
    const state = createSeededGameState({ activeSeats: [1, 2, 3, 4, 5, 6, 7] });
    // 从者归属的权威载体（B-SERVANT-OWNERSHIP-CONTRACT §3）：开局由 pairings 推导，运行期只允许原语改写。
    state.servantOwnership = Object.fromEntries(pairings.map((pairing) => [pairing.servant.id, pairing.playerId]));
    state.cards = [];
    state.round = { roundNumber: 1, activePhase: 'preparation', prioritySeat: 1 };
    state.id = 'fd-semi-auto-7p';
    this.prepareSituationDeck(state);
    state.eventDeck = shuffle(registeredEventPools.find(set => set.id === this.eventPoolId)!.cardIds, this.seed ^ 0x45564e54);
    state.eventDiscardPile = [];
    for (const pairing of pairings) {
      const atalantaOpening: Record<string,string>|undefined = pairing.servant.id===ATALANTA_SERVANT ? {} : undefined;
      const meltOpening: Record<string,string>|undefined = pairing.servant.id==='servant.meltryllis' ? {} : undefined;
      const player = state.players.find((candidate) => candidate.id === pairing.playerId)!;
      player.masterCardId = pairing.master.id;
      if (pairing.master.id === ALIEN_GOD_MASTER) {
        if(!STARTING_ALIEN_APOSTLES.every(id=>pairing.master.cardIds.includes(id)))
          throw new Error('Incomplete starting Alien God apostle registration');
        state.startingAlienGod = {playerId:player.id,expandedBattleIds:[]};
        state.lostbeltEventPile = createLostbeltEventPile();
      }
      player.servantCardId = pairing.servant.id;
      player.mana = 4;
      (player as unknown as { commandSpells: number }).commandSpells = 3;
      for (const character of [pairing.master, pairing.servant]) {
        for (const cardId of character.cardIds) {
          const card = pack.cards[cardId];
          if (!card) throw new Error(`Compiled character ${character.id} references missing card ${cardId}`);
          // The apostles are outside-game printed cards; only their master's actual
          // game-start assignment places them, never a later Olive Branch transformation.
          const openingApostle=character===pairing.master && pairing.master.id===ALIEN_GOD_MASTER &&
            STARTING_ALIEN_APOSTLES.some(id=>id===cardId);
          if(openingApostle && (!('ownerId' in card)||card.ownerId!==ALIEN_GOD_MASTER||
             card.cardType!=='master_skill'||card.initialPlacement!=='outside_game'))
            throw new Error('Invalid starting Alien God apostle registration');
          const reinesStock = character===pairing.master && pairing.master.id==='master.reines' && ['master.reines.skill.trimmau-slash','master.reines.skill.trimmau-confession','master.reines.skill.trimmau-wings'].includes(card.id);
          const shikiStock=character===pairing.master && pairing.master.id===SHIKI_MASTER && SHIKI_FLASH_STOCK.some(id=>id===card.id);
          if(shikiStock){
            if(card.cardType!=='master_deck_card'||card.ownerId!==SHIKI_MASTER||card.initialZone!==undefined)throw new Error('Invalid Shiki stock definition');
            for(let copy=1;copy<=3;copy++)state.cards.push({instanceId:shikiStockInstanceId(pairing.playerId,card.id,copy),definitionId:card.id,
              ownerPlayerId:pairing.playerId,controllerPlayerId:pairing.playerId,zone:'outside_game',visibility:visibleScope('outside_game',pairing.playerId)});
            continue;
          }
          const kariyaStock = character===pairing.master && pairing.master.id==='master.kariya' && ['master.kariya.skill.s3','master.kariya.skill.s4'].includes(card.id);
          const arcueidStock = character===pairing.master && pairing.master.id==='master.arcueid' && ['master.arcueid.skill.s2','master.arcueid.skill.s3'].includes(card.id);
          const tohnoStock = character===pairing.master && pairing.master.id==='master.shiki-tohno' && ['master.shiki-tohno.skill.demon','master.shiki-tohno.skill.serpent'].includes(card.id);
          const zoneName = openingApostle ? 'skill' : reinesStock||kariyaStock||arcueidStock||tohnoStock ? 'outside_game' : card.initialZone;
          if (!zoneName) continue;
          const instanceId = `${pairing.playerId}-${card.id}`;
          const replacementId=sionMashStartingReplacement(pack,pairing.master.id,pairing.servant.id,card.id);
          if (atalantaOpening && character.id===ATALANTA_SERVANT) atalantaOpening[instanceId] = card.id;
          if (meltOpening && character.id==='servant.meltryllis') meltOpening[instanceId] = card.id;
          state.cards.push({
            instanceId,
            definitionId: replacementId ?? card.id,
            ownerPlayerId: pairing.playerId,
            controllerPlayerId: pairing.playerId,
            zone: zoneName,
            visibility: openingApostle ? { scope: 'public' } : visibleScope(zoneName, pairing.playerId),
          });
        }
      }
      const fallbackCommandSpellId = runtimeContent.rules.fallbackCommandSpells[pairing.master.id];
      // Zouken has no ordinary seals; the shared fallback definition stays available to the pack.
      if (fallbackCommandSpellId && !['master.zouken','master.chaos'].includes(pairing.master.id)) {
        state.cards.push({
          instanceId: `${pairing.playerId}-${fallbackCommandSpellId}`,
          definitionId: fallbackCommandSpellId,
          ownerPlayerId: pairing.playerId,
          controllerPlayerId: pairing.playerId,
          zone: 'skill',
          visibility: visibleScope('skill', pairing.playerId),
        });
      }
      const compiledDeck = runtimeContent.rules.decks[pairing.servant.id];
      if (!compiledDeck) throw new Error(`Compiled deck missing for ${pairing.servant.id}`);
      const starterDeck = shuffle(compiledDeck, this.seed ^ pairing.seat ^ 0x41545441);
      const copyCountByDefinition = new Map<string, number>();
      for (const definitionId of starterDeck) {
        const copy = (copyCountByDefinition.get(definitionId) ?? 0) + 1;
        copyCountByDefinition.set(definitionId, copy);
        const instanceId = nativeStarterDeckMemberId(pairing.playerId,definitionId,copy);
        if (atalantaOpening) atalantaOpening[instanceId] = definitionId;
        if (meltOpening) meltOpening[instanceId] = definitionId;
        state.cards.push({
          instanceId,
          definitionId: sionMashStartingReplacement(pack,pairing.master.id,pairing.servant.id,definitionId) ?? definitionId,
          ownerPlayerId: pairing.playerId,
          controllerPlayerId: pairing.playerId,
          zone: 'deck',
          visibility: visibleScope('deck', pairing.playerId),
        });
      }
      if (atalantaOpening) modeStateOf(state).atalantaOpeningOrigin = {playerId:pairing.playerId,cards:atalantaOpening};
      if (meltOpening) modeStateOf(state).meltOpeningOrigin = {playerId:pairing.playerId,cards:meltOpening};
    }
    // Keep original physical participant IDs, character choices and deck order.
    // Only game seats use this separate seed domain, before any opening effects
    // query round order. The signed state retains this permutation for the match.
    if (randomizeInitialSeats) {
      const gameSeats = shuffle(pairings.map(pairing => pairing.seat), this.seed ^ 0x53454154);
      for (const [index, pairing] of pairings.entries()) {
        const seat = gameSeats[index]!;
        pairing.seat = seat;
        state.players.find(player => player.id === pairing.playerId)!.seat = seat;
      }
      pairings.sort((a,b)=>a.seat-b.seat);
      state.players.sort((a,b)=>a.seat-b.seat);
    }
    state.roundVpCredits=[];
    initializeAbilityRuntime(state, pack, { seed: this.seed });
    initializeRaniSituationPool(state);
    initializeKadocRussiaPool(state);
    armOpeningDeckMembership(state);
    initializeActionTurns(state);
    processAbilityEvent(state, { id: 'match-session-game-start', type: 'game_start' });
    if (startingBonusManaByPlayerId || startingPseudoVpByPlayerId) {
      for (const player of state.players) {
        const bonusMana = startingBonusManaByPlayerId?.[player.id] ?? 0;
        if (Number.isSafeInteger(bonusMana) && bonusMana > 0) {
          grantMana(state, player.id, bonusMana, { source: 'generic' });
        }
        const pseudoVp = startingPseudoVpByPlayerId?.[player.id] ?? 0;
        if (Number.isSafeInteger(pseudoVp) && pseudoVp > 0) {
          player.pseudoVp = pseudoVp;
        }
      }
    }
    // Wait for the mandatory setup choice before creating any draw or reveal cursor.
    if (isKnownMandatoryOpeningChoice(state)) {
      state.round.activePhase = 'round_start';
    } else {
      this.startRound(1, state);
    }
    // A4 口径更正：开局就摆在技能区的常规御主/从者技能不算"进入"；只有升华技被解锁
    // （解锁效果把它放进技能区）才派发 on_card_enters_skill_zone。
    return { state, pairings, rawCards };
  }

  private prepareSituationDeck(targetState: GameState): void {
    const shuffled = shuffle(nonClimaxSituations.map((situation) => situation.id), this.seed ^ 0x51545541);
    targetState.burnedSituationCardIds = shuffled.slice(0, 2);
    targetState.situationDeck = shuffled.slice(2).concat(climaxSituations.map((situation) => situation.id));
    targetState.situationDiscardPile = [...targetState.burnedSituationCardIds];
    this.record('situation_pre_discard', 'burn two non-climax situations', { count: targetState.burnedSituationCardIds.length }, targetState);
  }

  private drawEventCard(targetState: GameState): PhysicalDeckEvent | undefined {
    targetState.eventDeck ??= [];
    targetState.eventDiscardPile ??= [];
    if (!targetState.eventDeck.length && targetState.eventDiscardPile.length) {
      writePhysicalEventDeck(targetState,shuffle(targetState.eventDiscardPile,
        this.seed ^ targetState.round.roundNumber ^ targetState.eventDiscardPile.length));
      targetState.eventDiscardPile = [];
      this.record('event_deck_recycled', 'event discard shuffled back into deck', { count: targetState.eventDeck.length }, targetState);
    }
    const draw = splicePhysicalEventDeck(targetState,0,1)[0];
    if (!draw) {
      this.record('event_deck_empty', 'no event card available to draw', {}, targetState);
      return undefined;
    }
    this.record('event_drawn', draw.eventCardId, { remaining: targetState.eventDeck.length }, targetState);
    return draw;
  }

  private placeEvent(targetState: GameState, locationId: LocationId, visibility: 'public' | 'hidden'): void {
    const draw = this.drawEventCard(targetState);
    if (!draw) return;
    this.recordEventPlacement(targetState, draw.eventCardId, locationId, visibility, undefined, undefined, draw.ruleInstanceId);
  }

  private recordEventPlacement(targetState: GameState, eventCardId: string, locationId: LocationId,
    visibility: 'public' | 'hidden', placementIndex?: number, extraSituationId?: string, borrowedId?:string,raniSelection?:{id:string;chaldeasRevealId?:string}): void {
    const isRuin = !!civilizationRuin(eventCardId);
    const placement = isRuin
      ? {
          locationId,
          eventCardId,
          visibility: visibility === 'public'
            ? { scope: 'public' as const, ...(placementIndex === undefined ? {} : { revealReason: 'action_start' }) }
            : { scope: 'hidden_until_trigger' as const },
          victoryPoints: 4,
        }
      : {
          locationId,
          eventCardId,
          visibility: visibility === 'public'
            ? { scope: 'public' as const, ...(placementIndex === undefined ? {} : { revealReason: 'action_start' }) }
            : { scope: 'hidden_until_trigger' as const },
          battleModifiers: eventBattleModifiers(eventCardId),
          ...(isBorrowedEvent(targetState,borrowedId)?{ruleInstanceId:borrowedId}:{}),
        };
    if (!isRuin) {
      const india=indiaEventDefinition(eventCardId),indiaCycle=currentIndiaCycle(targetState);
      const victoryPoints = eventVictoryPoints(eventCardId) ?? (india && indiaCycle ? currentEraValue(indiaCycle) : undefined);
      if (victoryPoints !== undefined) Object.assign(placement, { victoryPoints });
    }
    if (placementIndex === undefined) targetState.eventPlacements.push(placement);
    else targetState.eventPlacements[placementIndex] = placement;
    if (targetState.abilityRuntime?.pack.eventRules?.[eventCardId]) {
      initializeEventRulePlacements(targetState,targetState.abilityRuntime.pack);
    }
    // Match history must not alias the mutable battlefield/visibility record.
    const recordedPlacement = structuredClone(placement);
    const historicalSameDefinitionHidden = visibility === 'public' && targetState.eventPlacements.some(other =>
      other !== placement && other.eventCardId === eventCardId && other.visibility.scope !== 'public');
    if (placementIndex === undefined) this.record('event_placed', `${locationId}:${eventCardId}`, { placement: recordedPlacement,
      historicalSameDefinitionHidden, ...(visibility==='public' && extraSituationId ? {extraSituationId} : {}),
      ...(raniSelection?{raniSelectionId:raniSelection.id,...(raniSelection.chaldeasRevealId?{raniChaldeasRevealId:raniSelection.chaldeasRevealId}:{})}:{}) }, targetState);
    else this.record('event_revealed', 'shinto action start reveal', {
      locationId, count: 1, placement: recordedPlacement, historicalSameDefinitionHidden,
    }, targetState);
    if (visibility==='public') {
      announceEventPlacementReveal(targetState, placementIndex ?? targetState.eventPlacements.length-1,
        eventCardId === PROPER_HUMAN_HISTORY.id ? this.eventPoolId : undefined);

    }
  }

  private applySituation(targetState: GameState, resolvedSituation: MatchSituationDefinition): void {
    targetState.currentSituationCardId = resolvedSituation.id;
    delete targetState.currentSituationModifiers;
    delete targetState.currentSituationColorToken;
    if (resolvedSituation.battleModifiers) targetState.currentSituationModifiers = resolvedSituation.battleModifiers;
    const receipts:AutomaticReceipt[]=[];
    const eventStart=targetState.abilityRuntime?.events.length ?? 0;
    for (const player of targetState.players) {
      if (player.status === 'active') {
        const defeatCount = targetState.abilityRuntime?.effectDefeats?.length ?? 0;
        const grant=grantMana(targetState, player.id, resolvedSituation.mana, {
          source: 'situation',
          isClimaxSituation: Boolean(resolvedSituation.isClimax),
        });
        const fact=automaticResource('situation',{kind:'situation',id:resolvedSituation.id,name:resolvedSituation.name},
          player.id,'mana',grant.before,grant.after);
        if (fact) receipts.push(fact);
        offerCarmillaBloodbathFromManaOverflow(targetState, defeatCount);
      }
    }
    this.publishAutomaticEvents(targetState,'situation',eventStart);
    this.record('situation_applied', resolvedSituation.id, {
      name: resolvedSituation.name,
      mana: resolvedSituation.mana, // Printed reference only; actual movement is in automaticReceipts.
      automaticReceipts: receipts,
      isClimax: Boolean(resolvedSituation.isClimax),
      remaining: ordinarySituationDeck(targetState).length,
    }, targetState);
  }

  private applyExtraSituation(targetState: GameState, resolvedSituation: MatchSituationDefinition): void {
    if (resolvedSituation.battleModifiers?.length) {
      targetState.extraSituationModifiers = [...(targetState.extraSituationModifiers ?? []), ...resolvedSituation.battleModifiers];
    }
    const receipts: AutomaticReceipt[] = [];
    const eventStart = targetState.abilityRuntime?.events.length ?? 0;
    for (const player of targetState.players) {
      if (player.status === 'active') {
        const defeatCount = targetState.abilityRuntime?.effectDefeats?.length ?? 0;
        const grant = grantMana(targetState, player.id, resolvedSituation.mana, {
          source: 'situation',
          isClimaxSituation: Boolean(resolvedSituation.isClimax),
        });
        const fact = automaticResource('situation', { kind: 'situation', id: resolvedSituation.id, name: resolvedSituation.name },
          player.id, 'mana', grant.before, grant.after);
        if (fact) receipts.push(fact);
        offerCarmillaBloodbathFromManaOverflow(targetState, defeatCount);
      }
    }
    const mode = modeStateOf(targetState);
    if (resolvedSituation.closedLocations?.length) {
      mode.closedLocations = [...new Set([...((mode.closedLocations as string[] | undefined) ?? []), ...resolvedSituation.closedLocations])];
    }
    if (resolvedSituation.deploymentLimitOnly) {
      mode.deploymentLimitOnly = { ...((mode.deploymentLimitOnly as Record<string, number> | undefined) ?? {}), ...resolvedSituation.deploymentLimitOnly };
    }
    refreshDerivedCardPlayForbids(targetState, eventForbiddenAttributes);
    this.publishAutomaticEvents(targetState, 'situation', eventStart);
    this.record('situation_applied', resolvedSituation.id, {
      name: resolvedSituation.name,
      mana: resolvedSituation.mana,
      automaticReceipts: receipts,
      isClimax: Boolean(resolvedSituation.isClimax),
      extraActive: true,
      remaining: ordinarySituationDeck(targetState).length,
    }, targetState);
  }

  private applySituationModeState(targetState: GameState, situation: MatchSituationDefinition): void {
    const modeState = modeStateOf(targetState);
    refreshDerivedCardPlayForbids(targetState, eventForbiddenAttributes);
    // The printed power effects on the base Situation deck apply in the two cities.
    refreshSituationPowerScope(targetState);
    modeState.closedLocations = situation.closedLocations ?? [];
    modeState.deploymentLimitOnly = situation.deploymentLimitOnly ?? {};
  }

  private syncMoonHolyGrailActivationEvent(targetState: GameState = this.state): void {
    const closed = (modeStateOf(targetState).closedLocations as string[] | undefined) ?? [];
    if (!moonHolyGrailEnabled(targetState) || closed.includes('moon_holy_grail')) return;
    if (targetState.eventPlacements.some((e) => e.locationId === 'moon_holy_grail')) return;
    const mode = modeStateOf(targetState);
    if (mode.moonHolyGrailEventPlacedRound === targetState.round.roundNumber) return;
    const draw = this.drawEventCard(targetState);
    if (!draw) return;
    mode.moonHolyGrailEventPlacedRound = targetState.round.roundNumber;
    this.recordEventPlacement(targetState, draw.eventCardId, 'moon_holy_grail', 'public', undefined, undefined, draw.ruleInstanceId);
  }

  private hasPendingInteraction(state: GameState): boolean {
    const runtime = state.abilityRuntime;
    return !!(runtime?.pendingDecision || runtime?.responseWindows.length || runtime?.hostRequests.length);
  }

  private openMatchReveal(state: GameState, originalId: string,
    target: { kind: 'situation' } | { kind: 'event'; locationId: LocationId; placementIndex?: number }, borrowedId?:string): boolean {
    return openChaldeasReveal(state,originalId,target,borrowedId,id=>this.isHumanPlayer(id),processAbilityEvent);
  }

  /** A wholly unavailable venue is not an unfinished ordinary action.
   * This exact owner-bound fallback was explicitly adjudicated: no venue
   * and no executable Black Scorpion postponement, no fictional deployment. */
  private settleJuliusUnavailability():boolean {
    const p=this.priorityPlayer();
    if(!p||!juliusPendingDeployment(this.state,p.id)||this.hasPendingInteraction(this.state)||this.pendingHostDirectives().length||
        matchReveal(this.state)||shiftedRefillAwaitingEntry(this.state)||sionMoonRestartPlan(this.state)||this.legalDeploymentActions(p.id).length)return false;
    const delay=getLegalActions(this.state,p.id).some(a=>a.type==='activate_ability'&&a.abilityId===JULIUS_DELAY&&canJuliusDelay(this.state,p.id,a.cardInstanceId));
    if(delay||!completeJuliusUnavailability(this.state,p.id))return false;
    this.state.abilityRuntime!.revision++;
    this.record('julius_deployment_unavailable','Julius has no legal deployment destination',{playerId:p.id});
    this.resumeJuliusActionStart();
    return true;
  }

  private resumeJuliusActionStart():void {
    const p=this.priorityPlayer();
    if(!p||!juliusActionStartOwed(this.state,p.id)||this.hasPendingInteraction(this.state)||this.pendingHostDirectives().length)return;
    this.resolveAutomatic(this.state,'action',()=>processAbilityEvent(this.state,{id:nativeRoundAttemptEventId(this.state,'action-turn-start',p.id),type:'on_controller_action_turn_start',playerId:p.id}));
  }

  private finishActionReveal(): void {
    const state = this.state;
    const restarted=nativeRoundAttempt(state)>0;
    if (restarted?hasNativeRoundAttemptMarker(state,'session-action-reveal-complete'):
        this.logs.some(entry=>entry.round===state.round.roundNumber && entry.phase==='action' && entry.type==='phase_started')) return;
    const revealStatus=continueActionReveals(state,{
      open:(id,target,borrowedId)=>this.openMatchReveal(state,id,target,borrowedId),
      reveal:(id,location,index,borrowedId)=>this.recordEventPlacement(state,id,location,'public',index,undefined,borrowedId),
    });
    if(revealStatus!=='complete'){
      if(revealStatus==='after_reveal')modeStateOf(state).challengeOpeningResume=true;
      return;
    }
    this.refreshEventForbids(state);
    if(!validShiftedRefillState(state))throw Error('Invalid deferred ordinary refill phase entry');
    if(hasShiftedRefillInProgress(state))return;
    for(const claim of pendingShiftedRefills(state)){
      const handLimit = roundEndHandLimit(state, claim.ownerId);
      preflightMasterDeckOpeningBonus(state,claim.ownerId,Math.max(0,handLimit-ordinaryHandSize(state,claim.ownerId)),true);
      beginShiftedRefill(state,claim);
      if(this.drawToHandLimit(state,claim.ownerId,handLimit,claim)) {pauseShiftedRefill(state,claim);return;}
      finishShiftedRefill(state,claim);
    }
    this.resolveAutomatic(state,'action',()=>advanceAbilityPhase(state, 'action', state.round.roundNumber, undefined, 'action_reveal_settle'));
    if(restarted)setNativeRoundAttemptMarker(state,'session-action-reveal-complete');
    this.record('phase_started', `round ${state.round.roundNumber} action phase`);
    const firstActionPlayer = this.priorityPlayer();
    if(firstActionPlayer&&juliusPendingActionDeployment(state,firstActionPlayer.id))this.settleJuliusUnavailability();
    else if (firstActionPlayer) {
      this.resolveAutomatic(state,'action',()=>processAbilityEvent(state, { id: nativeRoundAttemptEventId(state,'action-turn-start',firstActionPlayer.id), type: 'on_controller_action_turn_start', playerId: firstActionPlayer.id }));
    }
  }

  private refreshEventForbids(targetState: GameState): void {
    const modeState = modeStateOf(targetState);
    refreshDerivedCardPlayForbids(targetState, eventForbiddenAttributes);
    // Diagnostic snapshot only. Legality/execution derive from authoritative placements.
    modeState.movementLocks = movementLocks(targetState);
    // Unaccepted D5 effects remain on the existing host-adjudication notice path.
    // Do not rebuild the removed speculative stores from event placement data.
  }

  private discardRoundSituationAndEvents(indiaRecon=false): void {
    const borrowedRemoved=removeProperHumanHistoryBorrowedEvents(this.state);
    const burnAll = hasAshwatthamaBurnAllSituations(this.state);
    if (this.state.currentSituationCardId) {
      if (burnAll) {
        this.state.burnedSituationCardIds = [...(this.state.burnedSituationCardIds ?? []), this.state.currentSituationCardId];
      } else {
        this.state.situationDiscardPile = [...(this.state.situationDiscardPile ?? []), this.state.currentSituationCardId];
      }
    }
    if (this.state.extraActiveSituationCardIds?.length) {
      this.state.burnedSituationCardIds = [...(this.state.burnedSituationCardIds ?? []), ...this.state.extraActiveSituationCardIds];
    }
    const india=currentIndiaCycle(this.state);
    const roundId='battle-phase:'+this.state.round.roundNumber;
    const settled=Object.values(this.state.abilityRuntime?.trustedBattleResultSnapshots??{}).filter(b=>b.battlePhaseResolutionId===roundId)
      .map(b=>({battlefieldId:b.battlefieldId,winnerPlayerIds:b.winners}));
    const indiaCleanup=india?classifyIndiaRoundCleanup(india,this.state.round.roundNumber,indiaRecon,this.state.eventPlacements,settled):undefined;
    const ordinary = this.state.eventPlacements.filter(p=>!civilizationRuin(p.eventCardId)&&!isLostbeltEventId(p.eventCardId)&&!indiaCleanup?.removePlacements.has(p));
    const returning = ordinary.filter((placement) => !indiaCleanup?.discardPlacements.has(placement)&&eventReturnsToDeck(placement.eventCardId)).map((placement) => placement.eventCardId);
    const discarding = ordinary.filter((placement) => indiaCleanup?.discardPlacements.has(placement)||!eventReturnsToDeck(placement.eventCardId));
    this.state.eventDiscardPile = [...(this.state.eventDiscardPile ?? []), ...discarding];
    if(india && indiaCleanup){
      // Only the dedicated Rock replacements arrive in these classified sets;
      // ordinary events retain their existing transfer/size path.
      recordLostbeltDeparture(this.state,[...indiaCleanup.removePlacements],'removed');
      recordLostbeltDeparture(this.state,[...indiaCleanup.discardPlacements],'discarded');
      commitIndiaRoundCleanup(india,this.state.round.roundNumber,indiaCleanup.removed,indiaCleanup.actualDiscard);
    }
    this.state.eventDeck = [...(this.state.eventDeck ?? []), ...returning];
    const cleanedEvents=this.state.eventPlacements.filter(p=>!civilizationRuin(p.eventCardId));
    const cleanup:AutomaticReceipt[]=cleanedEvents.length+borrowedRemoved ? [automaticReceipt('cleanup',{kind:'rule',id:'round_end.event_cleanup'},'board',
      {kind:'cleanup',count:cleanedEvents.length+borrowedRemoved})] : [];
    if (this.state.currentSituationCardId) cleanup.push(automaticReceipt('cleanup',
      {kind:'situation',id:this.state.currentSituationCardId},'board',{kind:'cleanup',count:1}));
    this.record('round_cards_discarded', 'situation and event cards cleaned up', {
      automaticReceipts:cleanup,
      situation: this.state.currentSituationCardId,
      eventDiscarded: discarding.map((event) => event.eventCardId),
      eventReturned: returning,
    });
    delete this.state.currentSituationCardId;
    delete this.state.currentSituationModifiers;
    delete this.state.extraActiveSituationCardIds;
    delete this.state.extraSituationModifiers;
    delete this.state.currentSituationColorToken;
    delete this.state.extraSituationColorTokens;
    for (const placement of this.state.eventPlacements) {
      delete placement.colorTokenAttribute;
    }
    for (const cs of Object.values(this.state.abilityRuntime?.cardState ?? {})) {
      if (cs.colorTokenExpiresAtRound === this.state.round.roundNumber) {
        delete cs.colorTokenAttribute;
        delete cs.colorTokenExpiresAtRound;
      }
    }
    refreshSituationPowerScope(this.state);
    const mode = modeStateOf(this.state);
    mode.closedLocations = [];
    mode.deploymentLimitOnly = {};
    refreshDerivedCardPlayForbids(this.state, eventForbiddenAttributes);
    for (const placement of this.state.eventPlacements) {
      if (civilizationRuin(placement.eventCardId)) {
        markCivilizationRuinBattlefield(this.state, placement.locationId);
        discardCivilizationRuinCard(this.state, placement.eventCardId);
      }
    }
    this.state.eventPlacements = [];
    this.returnRoundEndAttachedCards();
    this.discardRoundAttackAreaCards();
    this.refreshEventForbids(this.state);
  }

  private returnRoundEndAttachedCards(): void {
    const attachments = (modeStateOf(this.state).supportShotAttachments as Array<Record<string, unknown>> | undefined) ?? [];
    const remaining: Array<Record<string, unknown>> = [];
    for (const attachment of attachments) {
      const cardInstanceId = String(attachment.cardInstanceId ?? '');
      const sourceOwnerId = String(attachment.sourceOwnerId ?? '');
      const card = this.state.cards.find((candidate) => candidate.instanceId === cardInstanceId);
      if (!card || attachment.returnAtRoundEnd === false) {
        remaining.push(attachment);
        continue;
      }
      const previousZone = card.zone;
      const publicBefore=card.visibility.scope==='public' && this.state.abilityRuntime?.cardState[card.instanceId]?.faceDown!==true;
      card.zone = 'skill';
      card.controllerPlayerId = sourceOwnerId || card.ownerPlayerId;
      card.visibility = visibleScope('skill', card.ownerPlayerId);
      if (this.state.abilityRuntime?.cardState[card.instanceId]) {
        this.state.abilityRuntime.cardState[card.instanceId]!.active = false;
        delete this.state.abilityRuntime.cardState[card.instanceId]!.residualUntilBattleLoss;
      }
      clearTransientCardTransformState(this.state, card.instanceId);
      recordFouSkillReturn(this.state,card.instanceId,previousZone);
      this.record('attached_card_returned', `${card.instanceId}:skill`, { attachment, cleanupOwnerId:card.ownerPlayerId, cleanupWasPublic:publicBefore,
        automaticReceipts:previousZone!==card.zone?[automaticReceipt('cleanup',{kind:'card',id:card.instanceId},card.ownerPlayerId,
          {kind:'cleanup',count:1},publicBefore?undefined:card.ownerPlayerId)]:[] });
    }
    modeStateOf(this.state).supportShotAttachments = remaining;
  }

  private discardRoundAttackAreaCards(): void {
    const runtime = this.state.abilityRuntime;
    const spentShadowRealm = (candidate: GameState['cards'][number]): boolean => {
      if (!runtime || candidate.definitionId !== 'servant.scathach.skill.sc-scathach-3') return false;
      const state = runtime.cardState[candidate.instanceId];
      if (!state || state.playedRound !== this.state.round.roundNumber) return false;
      if (candidate.zone !== 'attack_area' &&
          (candidate.zone !== 'skill' || state.active !== false ||
           candidate.controllerPlayerId !== candidate.ownerPlayerId)) return false;
      const definition = runtime.pack.cards[candidate.definitionId];
      const limit = definition?.abilities.find(a => a.id === 'sc-scathach-3.true-name-release' &&
        a.kind === 'declaration_reveal' && a.execution.mode === 'automatic' &&
        a.limit.type === 'per_game' && a.limit.scope === 'this_card' && a.limit.uses === 1);
      return !!limit && runtime.abilityUsage[`play:${candidate.instanceId}:${limit.id}`] === 1;
    };
    for (const card of this.state.cards.filter(candidate => {
      if (candidate.zone === 'attack_area' || spentShadowRealm(candidate)) return true;
      // Rule 11.6 consumes a marked once-per-game non-residual skill at round
      // end even if another effect already closed it back into its owner's skill zone.
      if (candidate.zone !== 'skill' || candidate.controllerPlayerId !== candidate.ownerPlayerId) return false;
      const closed = runtime?.cardState[candidate.instanceId];
      if (!(closed?.active === false && closed.faceDown === false &&
          (closed.removeAtRoundEnd === true || runtime?.abilityUsage[`sei-copy-per-game:${candidate.instanceId}`] === 1) &&
          closed.playedRound === this.state.round.roundNumber)) return false;
      if (candidate.definitionId === 'servant.tezcat.skill.sc-tezcat-3') {
        return runtime?.abilityUsage[`play:${candidate.instanceId}:sc-tezcat-3.seal-play-cost`] === 1;
      }
      return true;
    })) {
      if (this.state.abilityRuntime?.cardState[card.instanceId]?.temporaryAttack) continue;
      const definition = this.state.abilityRuntime?.pack.cards[card.definitionId] ?? this.rawCards.get(card.definitionId);
      const abilities = (Array.isArray(definition?.abilities) ? definition.abilities : []) as Array<{ kind?: string; lifecycle?: { duration?: string; rounds?: number; cleanup?: string } }>;
      const playedRound = this.state.abilityRuntime?.cardState[card.instanceId]?.playedRound;
      const cardState = this.state.abilityRuntime?.cardState[card.instanceId];
      const isBeast = isBeastPoolCard(this.state, card);
      const shouldRemainActive = !isBeast && (coreEventRetainedAt(this.state,card)!==undefined || shouldKeepTimedAttackAtCleanup(this.state, card) || hasCommanderResidue(this.state,card) ||
        (cardState?.active === true && (cardState?.residualUntilBattleLoss === true ||
        bazettSwordPrivileges(this.state,card.instanceId).residual || abilities.some((ability) => {
        if (ability.kind !== 'residual') return false;
        if (isAmakusaEventPowerInitializer(card.definitionId, ability)) return false;
        const cleanup = String(ability.lifecycle?.cleanup ?? '');
        if (!['discard_at_round_end', 'close_at_round_end'].includes(cleanup)) return true;
        if (ability.lifecycle?.duration === 'round_count' && Number.isInteger(ability.lifecycle.rounds) && Number(ability.lifecycle.rounds) >= 2 && playedRound !== undefined) {
          return this.state.round.roundNumber < playedRound + Number(ability.lifecycle.rounds) - 1;
        }
        return false;
      }))));
      if (cardState?.attributeOverrideExpiresAtRound === this.state.round.roundNumber) {
        delete cardState.attributeOverrides;
        delete cardState.attributeOverrideExpiresAtRound;
        delete cardState.avalonGrantedAttribute;
      }
      if (cardState?.colorTokenExpiresAtRound === this.state.round.roundNumber) {
        delete cardState.colorTokenAttribute;
        delete cardState.colorTokenExpiresAtRound;
      }
      if (cardState?.garethOverloadStrengthRound !== undefined && cardState.garethOverloadStrengthRound <= this.state.round.roundNumber) {
        delete cardState.garethOverloadStrengthRound;
      }
      const closedOrdinaryGolem = cardState?.active === false && cardState.faceDown === true &&
        (abilities.some(ability => isGolemCloseAbility(card.definitionId,ability)) ||
          (GOLEM_DEFS.includes(card.definitionId) && hasCrownComparison(this.state.abilityRuntime)));
      if (shouldRemainActive && !closedOrdinaryGolem) {
        if (card.zone === 'attack_area') {
          recordTwelveLaborsAttackRetention(this.state,card);
          this.emitVisualEvent({
            kind: 'card_zone_transition',
            actorPlayerId: card.controllerPlayerId ?? card.ownerPlayerId,
            fromZone: 'attack_area',
            toZone: 'attack_area',
            transitionKind: 'residual_retain',
            cardInstanceId: card.instanceId,
            visibility: card.visibility.scope === 'public' && cardState?.faceDown !== true ? 'public' : 'owner_only',
          });
        }
        continue;
      }
      if (emperorResidueActive(this.state,card)) {
        if (card.zone === 'attack_area') {
          recordTwelveLaborsAttackRetention(this.state,card);
          this.emitVisualEvent({
            kind: 'card_zone_transition',
            actorPlayerId: card.controllerPlayerId ?? card.ownerPlayerId,
            fromZone: 'attack_area',
            toZone: 'attack_area',
            transitionKind: 'residual_retain',
            cardInstanceId: card.instanceId,
            visibility: card.visibility.scope === 'public' && cardState?.faceDown !== true ? 'public' : 'owner_only',
          });
        }
        continue;
      }
      const cleanupWasPublic=card.visibility.scope==='public' && cardState?.faceDown!==true;
      const cleanupOwnerId=card.ownerPlayerId;
      const cleanupReceipt=automaticReceipt('cleanup',{kind:'card',id:card.instanceId},cleanupOwnerId,
        {kind:'cleanup',count:1},cleanupWasPublic?undefined:cleanupOwnerId);
      if (returnBeastToDiscard(this.state,card)) {
        this.record('automatic_settlement','cleanup',{automaticReceipts:[cleanupReceipt]});
        continue;
      }
      // Rule 11.6 consumes this exact once-per-game non-residual card even
      // if another effect already closed it back into its owner's skill zone.
      const isPlayedSeiPerGameCopy = this.state.abilityRuntime?.abilityUsage[`sei-copy-per-game:${card.instanceId}`] === 1 &&
        cardState?.playedRound === this.state.round.roundNumber;
      if (cardState && (cardState.removeAtRoundEnd === true || spentShadowRealm(card) || isPlayedSeiPerGameCopy)) {
        const removalRecord = card.zone === 'attack_area' ? 'attack_area_card_removed' : 'spent_skill_removed_at_round_end';
        const previousZone=card.zone;
        card.zone = 'removed_from_game';
        recordTwelveLaborsZoneLifecycle(this.state,card,previousZone);
        card.controllerPlayerId = card.ownerPlayerId;
        card.visibility = { scope: 'public' };
        cardState.active = false;
        delete cardState.removeAtRoundEnd;
        clearTransientCardTransformState(this.state, card.instanceId);
        settleMoriartyPhysicalDeparture(this.state,card.instanceId,previousZone,card.zone);
        this.record(removalRecord, `${card.instanceId}:removed_from_game`, {
          cardInstanceId: card.instanceId,
          definitionId: card.definitionId,
          ownerPlayerId: card.ownerPlayerId,
          cleanupWasPublic, cleanupOwnerId, automaticReceipts:[cleanupReceipt],
        });
        continue;
      }
      const closesToSkill = definition?.cardType === 'servant_skill' || definition?.cardType === 'master_skill';
      const wasActive = this.state.abilityRuntime?.cardState[card.instanceId]?.active === true;
      const previousControllerId = card.controllerPlayerId;
      if (closesToSkill && card.definitionId==='servant.amor.skill.sc-amor-3') rememberAmorEliminationSource(this.state,card.instanceId);
      card.zone = closesToSkill ? 'skill' : 'discard';
      recordTwelveLaborsAttackExit(this.state,card,'attack_area');
      card.controllerPlayerId = card.ownerPlayerId;
      card.visibility = closesToSkill ? { scope: 'public' } : visibleScope('discard', card.ownerPlayerId);
      if (this.state.abilityRuntime?.cardState[card.instanceId]) {
        this.state.abilityRuntime.cardState[card.instanceId]!.active = false;
        delete this.state.abilityRuntime.cardState[card.instanceId]!.residualUntilBattleLoss;
      }
      clearTransientCardTransformState(this.state, card.instanceId);
      if (closesToSkill) recordFouSkillReturn(this.state,card.instanceId,'attack_area');
      this.record(closesToSkill ? 'attack_area_skill_closed' : 'attack_area_card_discarded', `${card.instanceId}:${card.zone}`, {
        cardInstanceId: card.instanceId,
        definitionId: card.definitionId,
        ownerPlayerId: card.ownerPlayerId,
        cleanupWasPublic, cleanupOwnerId, automaticReceipts:[cleanupReceipt],
      });
      if (closesToSkill && wasActive &&
          abilities.some((ability) => (ability as { activation?: { trigger?: string } }).activation?.trigger === 'on_source_card_closed')) {
        this.resolveAutomatic(this.state,'cleanup',()=>processAbilityEvent(this.state, {
          id: `source-closed:${this.state.round.roundNumber}:${card.instanceId}`,
          type: 'on_source_card_closed',
          playerId: previousControllerId,
          sourceCardId: card.instanceId,
        }));
      }
    }
    const garethWolfMap = (this.state as GameState & { modeState?: { garethWolfContestVpReductionByBattlefield?: Record<string, { round: number; amount: number }> } }).modeState?.garethWolfContestVpReductionByBattlefield;
    if (garethWolfMap) {
      for (const [field, entry] of Object.entries(garethWolfMap)) {
        if (!entry || entry.round <= this.state.round.roundNumber) delete garethWolfMap[field];
      }
      if (Object.keys(garethWolfMap).length === 0) {
        delete (this.state as GameState & { modeState?: { garethWolfContestVpReductionByBattlefield?: unknown } }).modeState!.garethWolfContestVpReductionByBattlefield;
      }
    }
    for (const card of this.state.cards.filter((candidate) => candidate.zone === 'removed_from_game')) {
      const tempRemoved = this.state.abilityRuntime?.cardState[card.instanceId]?.temporaryRemovedUntilRoundEnd;
      if (!tempRemoved || tempRemoved.round !== this.state.round.roundNumber) continue;
      const wasPublic=card.visibility.scope==='public' && this.state.abilityRuntime?.cardState[card.instanceId]?.faceDown!==true;
      card.zone = tempRemoved.returnZone;
      recordTwelveLaborsZoneLifecycle(this.state,card,'removed_from_game');
      card.controllerPlayerId = card.ownerPlayerId;
      card.visibility = tempRemoved.returnZone === 'skill' ? { scope: 'public' } : visibleScope('discard', card.ownerPlayerId);
      if (this.state.abilityRuntime?.cardState[card.instanceId]) {
        this.state.abilityRuntime.cardState[card.instanceId]!.active = false;
        delete this.state.abilityRuntime.cardState[card.instanceId]!.temporaryRemovedUntilRoundEnd;
      }
      clearTransientCardTransformState(this.state, card.instanceId);
      if (tempRemoved.returnZone === 'skill') recordFouSkillReturn(this.state,card.instanceId,'removed_from_game',true);
      const returnedName = this.state.abilityRuntime?.pack.cards[card.definitionId]?.name ?? card.definitionId;
      this.record('temporary_remove_returned', `${card.instanceId}:returned:${tempRemoved.returnZone}`, {
        cardInstanceId: card.instanceId,
        definitionId: card.definitionId,
        cardName: returnedName,
        ownerPlayerId: card.ownerPlayerId,
        returnZone: tempRemoved.returnZone,
        cleanupWasPublic:wasPublic, cleanupOwnerId:card.ownerPlayerId,
        automaticReceipts:[automaticReceipt('cleanup',{kind:'card',id:card.instanceId},card.ownerPlayerId,
          {kind:'cleanup',count:1},wasPublic?undefined:card.ownerPlayerId)],
      });
      this.emitVisualEvent({
        kind: 'temporary_remove_returned',
        actorPlayerId: card.ownerPlayerId,
        targetPlayerIds: [card.ownerPlayerId],
        cardInstanceId: card.instanceId,
        definitionId: card.definitionId,
        cardName: returnedName,
        returnZone: tempRemoved.returnZone,
        visibility: wasPublic ? 'public' : 'owner_only',
      });
    }
  }

  private recycleOrdinaryPreparationDiscard(targetState:GameState,playerId:string):GameState['cards'] {
      const indexes = targetState.cards.flatMap((card, index) => card.ownerPlayerId === playerId && card.zone === 'discard' ? [index] : []);
      const seat = targetState.players.find(player => player.id === playerId)!.seat;
      const recycled = shuffle(indexes.map(index => targetState.cards[index]!), this.seed ^ targetState.round.roundNumber ^ seat ^ 0x44524157);
      for (const [index, card] of recycled.entries()) {
        card.zone = 'deck';
        card.controllerPlayerId = card.ownerPlayerId;
        card.visibility = visibleScope('deck', playerId);
        const runtimeState = targetState.abilityRuntime?.cardState[card.instanceId];
        if (runtimeState) { runtimeState.active = false; runtimeState.faceDown = false; }
        clearTransientCardTransformState(targetState, card.instanceId);
        targetState.cards[indexes[index]!] = card;
      }
      if(recycled.length)settleOrdinaryMealRecycle(targetState,playerId,recycled.length);
      if (recycled.length) this.record('player_deck_recycled', `${playerId}:discard shuffled into deck`, { playerId, count: recycled.length }, targetState);
      return recycled;
  }

  private commitOrdinaryPreparationDrawCard(playerId:string,card:GameState['cards'][number]):void {
      card.zone = 'hand';
      card.visibility = visibleScope('hand', playerId);
      this.emitDeckDrawVisual(playerId, card.instanceId);
  }

  /** Sacrifice permanently ends the dispute, not the independent additional draw.
   * Actual preparation order retains the same existing deterministic full-discard recycle.
   */
  private drawAscendedOrdinaryWithRecycle(targetState:GameState,playerId:string,count:number,limit:number):boolean {
    const r=targetState.abilityRuntime!,claim={chain:'ordinary-draw-chain-'+(++r.sequence),baseRequested:count};
    let base=count,bonus=0;
    const drawn:string[]=[];
    while(base||bonus){
      let top=targetState.cards.find(c=>c.ownerPlayerId===playerId&&c.zone==='deck');
      if(!top){
        if(!this.recycleOrdinaryPreparationDiscard(targetState,playerId).length)break;
        top=targetState.cards.find(c=>c.ownerPlayerId===playerId&&c.zone==='deck');
        if(!top)break;
      }
      const kind=bonus?'bonus' as const:'base' as const;if(bonus)bonus--;else base--;
      const grantsBonus=provenMasterDeckDrawBonus(targetState,top,playerId);
      this.commitOrdinaryPreparationDrawCard(playerId,top);
      r.events.push(ordinaryDrawStepFact(targetState,playerId,'rule:preparation.draw','preparation.draw',claim,{id:top.instanceId,kind,grantsBonus},drawn.length));
      drawn.push(top.instanceId);if(grantsBonus)bonus++;
    }
    this.recordOpeningDraw(targetState,playerId,drawn,limit);
    return false;
  }
  private drawToHandLimit(targetState: GameState, playerId: string, limit = 3, shifted?:{sourceId:string;abilityId:string}): boolean {
    if (timedResourceSuppressed(targetState,'normal_card_draw',playerId) || hasActiveEmiyaUbw(targetState, playerId, (st, id) => Boolean(kuzukiSourceSuppression(st, id)))) return false;
    const handCount = targetState.cards.filter((card) => card.ownerPlayerId === playerId && card.zone === 'hand').length;
    const drawCount = Math.max(0, limit - handCount);
    if (!drawCount) return false;
    const ascendedPlan=!shifted&&readRocheSacrifice(targetState,playerId)!==undefined?planMasterDeckBonusDraw(targetState,playerId,drawCount,true):undefined;
    if(ascendedPlan?.needsContinuation)return this.drawAscendedOrdinaryWithRecycle(targetState,playerId,drawCount,limit);
        preflightMasterDeckOpeningBonus(targetState,playerId,drawCount,!!shifted);
    if(shifted){
      const before=targetState.abilityRuntime!.events.length;
      const pending=beginShiftedParticipantDraw(targetState,playerId,shifted.sourceId,shifted.abilityId,drawCount);
      if(pending!==undefined){
        const drawn=targetState.abilityRuntime!.events.slice(before).filter(e=>e.type===DRAW_BONUS_FACT&&e.playerId===playerId).map(e=>e.cardInstanceId!);
        if(drawn.length)this.recordOpeningDraw(targetState,playerId,drawn,limit,shifted);
        const disputeReceipts=automaticEventReceipts(targetState,'action',targetState.abilityRuntime!.events.slice(before).filter(e=>e.type===DISPUTE_DONE));
        if(disputeReceipts.length)this.record('automatic_settlement','action',{automaticReceipts:disputeReceipts},targetState);
        return pending;
      }
    }
    const bonusPlan=planMasterDeckBonusDraw(targetState,playerId,drawCount);
    const drawnIds: string[] = [];
    const openingCursor=kaynethCurrentOpeningCursor(targetState);
    const recycle = bonusPlan?undefined:drawOpeningCardsWithRecycleChoice(targetState, playerId, drawCount, id => drawnIds.push(id),openingCursor);
    if (recycle !== undefined) {

      if (drawnIds.length) this.recordOpeningDraw(targetState,playerId,drawnIds,limit,shifted);
      return recycle||this.hasPendingInteraction(targetState);
    }
    const deck = targetState.cards.filter((card) => card.ownerPlayerId === playerId && card.zone === 'deck');
    const drawn = bonusPlan?bonusPlan.entries.map(e=>deck.find(c=>c.instanceId===e.id)!):deck.slice(0, drawCount);
    if (!bonusPlan&&drawn.length < drawCount) {
      const recycled=this.recycleOrdinaryPreparationDiscard(targetState,playerId);
      drawn.push(...recycled.slice(0, drawCount - drawn.length));
    }
    const chain=bonusPlan?'ordinary-draw-chain-'+(++targetState.abilityRuntime!.sequence):undefined;
    for (const [index,card] of drawn.entries()) {
      if(bonusPlan&&targetState.cards.find(c=>c.ownerPlayerId===playerId&&c.zone==='deck')?.instanceId!==card.instanceId)throw Error('Ordinary draw plan changed');
      this.commitOrdinaryPreparationDrawCard(playerId,card);
      if(bonusPlan)targetState.abilityRuntime!.events.push(bonusDrawFact(targetState,playerId,shifted?.sourceId??'rule:preparation.draw',shifted?.abilityId??'preparation.draw',bonusPlan,index,chain!));
    }
    this.recordOpeningDraw(targetState,playerId,drawn.map(card=>card.instanceId),limit,shifted);
    let paused=false;
    for(const c of drawn)if(offerKaynethVolumenDraw(targetState,playerId,c.instanceId,openingCursor))paused=true;
    return paused;
  }

  private recordOpeningDraw(state:GameState,playerId:string,drawn:readonly string[],limit:number,shifted?:{sourceId:string;abilityId:string}):void {
    this.record('cards_drawn', `${playerId}:draw to ${limit}`, {playerId,drawn,handLimit:limit,
      automaticReceipts:drawn.length ? [automaticReceipt(shifted?'action':'preparation',shifted?{kind:'master_skill',id:state.cards.find(c=>c.instanceId===shifted.sourceId)!.definitionId,abilityId:shifted.abilityId}:{kind:'rule',id:'preparation.draw'},playerId,
        {kind:'draw',count:drawn.length})] : []},state);
  }

  private applyDeploymentLocationReward(playerId: string, locationId: LocationId, slotIndex?: number): void {
    if (locationId !== 'magic_workshop' || slotIndex === undefined || slotIndex < 0) return;
    const printedManaReward = workshopDeploymentManaSlots[slotIndex] ?? 0;
    const kariyaExtraManaReward = 2*kariyaStepTax(this.state,playerId);
    const manaReward = printedManaReward+kariyaExtraManaReward;
    if (!manaReward) return;
    if (this.state.players.some(p => fujinoPhysicalInjury(this.state,p.id,'stomach')))
      this.state.abilityRuntime!.abilityUsage[workshopReceiptKey(playerId)] = this.state.round.roundNumber * 8 + slotIndex;
    const defeatCount = this.state.abilityRuntime?.effectDefeats?.length ?? 0;
    const result = grantMana(this.state, playerId, manaReward, { source: 'deployment' });
    offerCarmillaBloodbathFromManaOverflow(this.state, defeatCount);
    this.record('workshop_deployment_mana_awarded', `${playerId}:magic_workshop mana +${result.actualAmount}`, {
      playerId,
      locationId,
      slotIndex,
      printedManaReward,
      ...(kariyaExtraManaReward?{kariyaExtraManaReward}:{}),
      manaBefore: result.before,
      manaAfter: result.after,
      requestedManaReward: result.requestedAmount,
      appliedManaReward: result.actualAmount,
      overflowManaReward: result.overflowAmount,
      automaticReceipts:[automaticResource('deployment',{kind:'location',id:locationId},playerId,
        'mana',result.before,result.after)].filter(Boolean),
    });
  }

  private startRound(round: number, targetState = this.state, startingSeat = 1): void {
    if (round===1 && !modeStateOf(targetState).roundOpening && resumeMandatoryMatchOpening(targetState)) {
      targetState.round.activePhase='round_start';
      return;
    }
    clearPriorNeroRoundOrder(targetState,round);
    // Runtime must observe the old round so its canonical reset and expiration run.
    if (round > targetState.round.roundNumber && targetState.abilityRuntime) {
      targetState.roundVpCredits=[];
      targetState.round.startingSeat = startingSeat;
      targetState.round.prioritySeat = startingSeat;
      this.resolveAutomatic(targetState,'preparation',()=>advanceAbilityPhase(targetState, 'round_start', round, 'defer'));
      // Old opening saves have no marker: their upkeep already ran at round_start.
      modeStateOf(targetState).preparationUpkeepRound = round;
      if (this.hasPendingInteraction(targetState)) return;
    }
    const mode = modeStateOf(targetState);
    let opening = mode.roundOpening as { nextEvent: number; drawCursor?: number } | undefined;
    if (!opening) {
      targetState.round = { roundNumber: round, activePhase: 'round_start', prioritySeat: startingSeat, startingSeat };
      for (const player of targetState.players) delete player.locationId;
      mode.terrainAssignments = {};
      targetState.eventPlacements = targetState.eventPlacements.filter(p=>civilizationRuin(p.eventCardId));
      delete targetState.currentSituationCardId;
      const runtime = targetState.abilityRuntime;
      if (runtime?.roundPlayBonuses) runtime.roundPlayBonuses = runtime.roundPlayBonuses.filter(entry => entry.dueRound >= round);
      opening = { nextEvent: 0, drawCursor: 0 };
      mode.roundOpening = opening;
    }
    if (opening.drawCursor !== undefined) {
      if (this.hasPendingInteraction(targetState)) return;
      if (round === 1 && opening.drawCursor === 0) {
        if(targetState.abilityRuntime?.openingDeckMembership?.status==='pending') requireJinakoNativeOpeningComposition(targetState);
        finalizeOpeningDeckMembership(targetState);
      }
      const drawOrder = targetState.players.filter(player => player.status === 'active').sort((a, b) =>
        Number(a.seat < startingSeat) - Number(b.seat < startingSeat) || a.seat - b.seat);
      while (opening.drawCursor < drawOrder.length * 2) {
        const index = opening.drawCursor++;
        const player = drawOrder[Math.floor(index / 2)]!;
        if (index % 2 === 0) {
          const shifted=livePublicShiftedRefill(targetState,player.id);
          if(shifted){skipShiftedOrdinaryRefill(targetState,player.id,shifted,index+1);continue;}
          // Every normal opening replenishes ordinary hand cards to the player's hand limit, retaining any excess.
          if (this.drawToHandLimit(targetState, player.id, roundEndHandLimit(targetState, player.id))) return;
          continue;
        }
        const bonuses = dueRoundPlayBonuses(targetState, player.id).filter(entry => !entry.drawn);
        if (bonuses.length) {
          const currentHand = targetState.cards.filter(card => card.ownerPlayerId === player.id && card.zone === 'hand').length;
          for (const bonus of bonuses) bonus.drawn = true;
          if (this.drawToHandLimit(targetState, player.id, currentHand + bonuses.length * 2)) return;
        }
      }
      delete opening.drawCursor;
      const original = round <= 8 ? targetState.situationDeck?.shift() :
        alienClimaxAtRound(targetState,round,situationById) ?? climaxSituations[round - 9]?.id;
      if (original && round <= 8 && this.openMatchReveal(targetState, original, { kind: 'situation' })) return;
      if(original && offerRaniSituation(targetState, original)) return;
      const situation = situationById.get(original ?? '') ?? nonClimaxSituations[0]!;
      this.applySituation(targetState, situation);
      this.applySituationModeState(targetState, situation);
    } else {
      if (this.hasPendingInteraction(targetState)) return;
      const pending = matchReveal(targetState);
      if (pending?.kind === 'situation') {
        if(offerRaniSituation(targetState,pending.chosenId)){delete modeStateOf(targetState).matchReveal;return;}
        const situation = situationById.get(pending.chosenId)!;
        this.applySituation(targetState, situation);
        this.applySituationModeState(targetState, situation);
      } else if (!targetState.currentSituationCardId && resolvedRaniSituation(targetState)) {
        const situation=situationById.get(resolvedRaniSituation(targetState)!)!;
        this.record('rani_situation_burned','rani astrology burns and replaces one situation',{count:1},targetState);
        this.applySituation(targetState,situation);this.applySituationModeState(targetState,situation);
      } else if (pending?.kind === 'event') {
        const prior = fullRoundEventSchedule(targetState)[opening.nextEvent - 1];
        const raniDraw=resolvedRaniEvent(targetState,opening.nextEvent-1);
        this.recordEventPlacement(targetState, pending.chosenId, pending.locationId, 'public', undefined,
          prior?.locationId===pending.locationId ? prior.extraSituationId : undefined,borrowedInTransit(targetState,pending.eventId),
          raniDraw?{id:raniDraw.selectionId,...(pending.chosenId!==pending.originalId?{chaldeasRevealId:pending.eventId}:{})}:undefined);
        setBorrowedInTransit(targetState,pending.eventId);
      }
      delete modeStateOf(targetState).matchReveal;
    }
    if (targetState === this.state && this.completeIliyaHeavensCup()) return;
    if (this.hasPendingInteraction(targetState)) return;
    // Ashwatthama S2: after drawing situation, offer extra situation activation from situation discard pile.
    for(const dueAshwatthama of targetState.players.filter(pl=>pl.status==='active')){
      if(!targetState.abilityRuntime||!hasAshwatthamaExtraSituationDue(targetState,dueAshwatthama.id))continue;
      const dec=buildAshwatthamaExtraSituationDecision(targetState,dueAshwatthama.id,`ashwatthama-extra-sit:${round}:${dueAshwatthama.id}`);
      if(dec){targetState.abilityRuntime.pendingDecision=dec;return;}
      consumeUnavailableAshwatthamaSituations(targetState,dueAshwatthama.id);
    }    if (offerLostbeltPredrawExpansion(targetState)) return;
    const schedule = fullRoundEventSchedule(targetState);
    while (opening.nextEvent < schedule.length) {
      const event = schedule[opening.nextEvent++]!;
      // Preserve the signed opening cursor's slot indices while skipping this draw.
      if (event.locationId === 'shinto' && event.visibility === 'hidden' && !event.extraSituationId &&
          (targetState.currentSituationCardId === 'situation.gate_of_hell' || targetState.currentSituationCardId === 'situation.heavens_cup')) continue;
      if (isCivilizationRuinBattlefield(targetState, event.locationId)) {
        const ruinCardId = drawCivilizationRuinCard(targetState);
        if (ruinCardId) {
          targetState.eventPlacements.push({
            locationId: event.locationId,
            eventCardId: ruinCardId,
            visibility: event.visibility === 'hidden' ? { scope: 'hidden_until_trigger' } : { scope: 'public' },
            victoryPoints: 4,
          });
        }
        continue;
      }
      const raniDraw = event.dedicatedLostbelt ? undefined : resolvedRaniEvent(targetState,opening.nextEvent-1);
      if(!event.dedicatedLostbelt&&!raniDraw&&offerRaniEvent(targetState,opening.nextEvent-1,event.locationId,event.visibility)){
        opening.nextEvent--;
        return;
      }
      if (event.visibility === 'hidden') {
        if(raniDraw){
          this.record('event_drawn',raniDraw.eventCardId,{remaining:targetState.eventDeck?.length??0,raniSelectionId:raniDraw.selectionId,...(raniDraw.ruleInstanceId?{raniRuleInstanceId:raniDraw.ruleInstanceId}:{})},targetState);
          this.recordEventPlacement(targetState,raniDraw.eventCardId,event.locationId,'hidden',undefined,event.extraSituationId,raniDraw.ruleInstanceId,{id:raniDraw.selectionId});
        }else this.placeEvent(targetState, event.locationId, 'hidden');
        continue;
      }
      const dedicated = event.dedicatedLostbelt ? drawLostbeltEvent(targetState) : undefined;
      const draw:PhysicalDeckEvent|undefined = event.dedicatedLostbelt ? (dedicated?{eventCardId:dedicated}:undefined) : raniDraw??this.drawEventCard(targetState);
      if(raniDraw)this.record('event_drawn',raniDraw.eventCardId,{remaining:targetState.eventDeck?.length??0,raniSelectionId:raniDraw.selectionId,...(raniDraw.ruleInstanceId?{raniRuleInstanceId:raniDraw.ruleInstanceId}:{})},targetState);
      if (!draw) continue;
      if (!event.dedicatedLostbelt && this.openMatchReveal(targetState, draw.eventCardId, { kind: 'event', locationId: event.locationId },draw.ruleInstanceId)) return;
      this.recordEventPlacement(targetState, draw.eventCardId, event.locationId, 'public', undefined, event.extraSituationId, draw.ruleInstanceId,raniDraw?{id:raniDraw.selectionId}:undefined);
      if (this.hasPendingInteraction(targetState)) return;
    }
    while (!this.hasPendingInteraction(targetState)) {
      const next = takeDueVladDeployment(targetState);
      if (!next) break;
      const {playerId,locationId,sourceId}=next;
      const recipient=targetState.players.find(p=>p.id===playerId)!;
      const occupants=targetState.players.filter(p=>p.id!==playerId&&p.status==='active'&&p.locationId===locationId).map(p=>p.id);
      const location=getEnabledLocations(targetState.map,targetState.locationConfig).find(l=>l.id===locationId);
      if (!location?.tags.includes('battlefield') || recipient.locationId || rulerSealMovementLocked(targetState,playerId) ||
          ((modeStateOf(targetState).closedLocations as LocationId[] | undefined) ?? []).includes(locationId) ||
          !stomachAllowsBattlefieldDeployment(targetState,playerId,locationId) ||
          !canOccupyLocationInState(targetState, {map:targetState.map,config:targetState.locationConfig,locationId,movingPlayerId:playerId,
            occupyingPlayerIds:occupants,...(targetState.ruleOverrides?{ruleOverrides:targetState.ruleOverrides}:{})})) continue;
      const entryManaCost=neutralIntimidationEntryFee(targetState,playerId,recipient.locationId,locationId);
      if(recipient.mana<entryManaCost)continue;
      const slots=deploymentSlots(targetState,playerId,locationId,terrainSlotCount(targetState,locationId),0);
      const eventStart=targetState.abilityRuntime?.events.length ?? 0;
      const before=recipient.mana;
      if(entryManaCost)spendMana(targetState,playerId,entryManaCost);
      releaseTerrain(targetState,playerId);
      recipient.locationId=locationId;
      targetState.abilityRuntime!.revision++;
      this.record('player_deployed',playerId+':deferred-deployment',{playerId,locationId,sourceCardId:sourceId,
        automaticReceipts:[automaticReceipt('deployment',{kind:'ability',id:sourceId},playerId,{kind:'deployment',to:locationId},playerId),
          automaticReceipt('deployment',{kind:'rule',id:'deferred_deployment'},playerId,{kind:'deployment',to:locationId}),
          automaticResource('deployment',{kind:'location',id:locationId},playerId,'mana',before,recipient.mana)].filter(Boolean)},targetState);
      processAbilityEvent(targetState,{id:'vlad-deploy-location:'+round+':'+sourceId,type:'after_player_deployed_to_location',playerId,locationId,locationChanged:true});
      assignDeploymentTerrain(targetState,playerId,locationId,slots.usableSlotIndexes);
      processAbilityEvent(targetState,{id:'vlad-deploy:'+round+':'+sourceId,type:'after_player_deployed_to_battlefield',playerId,locationId});
      this.publishAutomaticEvents(targetState,'deployment',eventStart);
    }
    if (this.hasPendingInteraction(targetState)) return;
    const finishedOpeningMode = modeStateOf(targetState);
    const settleUpkeep = finishedOpeningMode.preparationUpkeepRound === round;
    delete finishedOpeningMode.roundOpening;
    delete finishedOpeningMode.preparationUpkeepRound;
    this.refreshEventForbids(targetState);
    this.resolveAutomatic(targetState,'preparation',()=>advanceAbilityPhase(targetState, 'preparation', round, settleUpkeep ? 'settle' : undefined));
    this.record('round_start', `round ${round} started`, { situation: targetState.currentSituationCardId, events: structuredClone(targetState.eventPlacements), closedLocations: modeStateOf(targetState).closedLocations }, targetState);
    this.checkpoint(`round ${round} start`, targetState);
  }

  private battleLoserIds(battle: GameState['battleResults'][number]): string[] {
    const suppressed = new Set(battle.lossEffectSuppressedPlayerIds ?? []);
    if ((battle.participantBreakdowns?.length ?? 0) > 0) {
      return battle.participantBreakdowns!
        .map((participant) => participant.playerId)
        .filter((playerId) => !battle.winnerPlayerIds.includes(playerId) && !suppressed.has(playerId));
    }
    // Without authoritative participant facts no battle-loss event may be invented.
    return [];
  }

  private queuePostScoringBattleEvents(
    battles: GameState['battleResults'],
    freshScoringLogs: GameState['log'],
    akihaRemainders: ReadonlyMap<number, ReadonlyMap<string, 0 | 1>>,
  ): void {
    const runtime = this.state.abilityRuntime;
    if (!runtime) return;
    const round = this.state.round.roundNumber;
    const battlePhaseResolutionId = `battle-phase:${round}`;
    const scoredBattlefieldIds = freshScoringLogs
      .filter((entry) => entry.type === 'battle_scored')
      .map((entry) => String(entry.payload?.battlefieldId ?? ''))
      .filter(Boolean);
    const expectedBattlefieldIds = battles.map((battle) => battle.battlefieldId);
    if (expectedBattlefieldIds.some((battlefieldId) => !scoredBattlefieldIds.includes(battlefieldId))) {
      throw new Error('Post-scoring battle barrier requires every resolved battlefield scoring receipt');
    }

    const historyCountBeforePhase = this.battleHistory.length;
    const historyBeforePhase = this.doPreviouslyLost ? undefined : structuredClone(this.battleHistory);
    const pending = runtime.pendingPostBattleEvents ??= [];
    const resultIds: string[] = [];
    const battleIds: string[] = [];
    const battleParticipantIds: string[] = [];
    for (const [index, battle] of battles.entries()) {
      const battleOrdinal = historyCountBeforePhase + index + 1;
      const battleId = `${battlePhaseResolutionId}:battle:${battle.battlefieldId}:${battleOrdinal}`;
      const resultId = `${battleId}:result`;
      battleIds.push(battleId);
      resultIds.push(resultId);
      const loserIds = this.battleLoserIds(battle);
      const participants = [...new Set([...battle.winnerPlayerIds, ...loserIds])];
      const terminalParticipants = battle.participantBreakdowns?.map((participant) => participant.playerId) ?? participants;
      battleParticipantIds.push(...terminalParticipants);
      for (const [playerId, remainder] of akihaRemainders.get(index) ?? []) {
        if (participants.includes(playerId)) bindAkihaBattleVpRemainder(this.state, playerId, resultId, remainder);
      }
      const resultEvent: AbilityEvent = {
        id: resultId,
        type: 'after_battle_result_determined',
        battlePhaseResolutionId,
        battleId,
        resultId,
        battleParticipantIds: participants,
        battleParticipantPowers: Object.fromEntries((battle.participantBreakdowns ?? []).filter((participant) => participants.includes(participant.playerId)).map((participant) => [participant.playerId, participant.effectivePower])),
        ...fullBattleComparisonFacts(runtime,battle),
        ...(battle.battleEventPrintedVp ? { battleEventPrintedVp: [...battle.battleEventPrintedVp] } : {}),
      ...(battle.battleEventEffectiveVp!==undefined?{battleEventEffectiveVp:battle.battleEventEffectiveVp}:{}),
        battlefieldId: battle.battlefieldId,
        locationId: battle.battlefieldId,
        battleResult: { winners: [...battle.winnerPlayerIds], loserIds },
      };
      if (!doHasProcessedEvent(runtime.processedEvents, resultId) && !pending.some((event) => event.id === resultId)) {
        pending.push(resultEvent);
      }

      for (const playerId of loserIds) {
        const lostBefore = this.doPreviouslyLost?.has(playerId) ?? historyBeforePhase!
          .concat(battles.slice(0, index))
          .some((priorBattle) => this.battleLoserIds(priorBattle).includes(playerId));
        if (lostBefore) continue;
        const firstLossEvent: AbilityEvent = {
          id: `${resultId}:first-loss:${playerId}`,
          type: 'after_controller_first_loses_battle',
          battlePhaseResolutionId,
          battleId,
          resultId,
          battleParticipantIds: participants,
          playerId,
          battlefieldId: battle.battlefieldId,
          locationId: battle.battlefieldId,
          lossOrdinal: 1,
        };
        if (!doHasProcessedEvent(runtime.processedEvents, firstLossEvent.id) && !pending.some((event) => event.id === firstLossEvent.id)) {
          pending.push(firstLossEvent);
        }
      }
      this.battleHistory.push(structuredClone(battle));
      for (const playerId of loserIds) this.doPreviouslyLost?.add(playerId);
    }

    if (battles.length > 0) {
      this.record('battle_post_scoring_barrier_open', battlePhaseResolutionId, {
        battlePhaseResolutionId,
        scoredBattlefieldIds,
        resultIds,
      });
    }
    stageBattleTerminalEvent(this.state, {
      battlePhaseResolutionId,
      battleIds,
      resultIds,
      scoringReceiptIds: battles.map((battle) => `${battlePhaseResolutionId}:score:${battle.battlefieldId}`),
      battleParticipantIds: [...new Set(battleParticipantIds)],
      battleOutcomes: battles.map((battle) => ({
        battlefieldId: battle.battlefieldId,
        participantPlayerIds: battle.participantBreakdowns?.map((participant) => participant.playerId) ??
          [...new Set([...battle.winnerPlayerIds, ...this.battleLoserIds(battle)])],
        winnerPlayerIds: [...battle.winnerPlayerIds],
        ...(battle.strongerMatchingAttackWinnerIds ? { strongerMatchingAttackWinnerIds: battle.strongerMatchingAttackWinnerIds } : {}),
      })),
    });
  }

  private cleanupMorganJoinedTezcatAttacks(battlefieldId: string): void {
    const removed:AutomaticReceipt[]=[];
    // If an earlier effect prevented Morgan from removing the card, Tezcat
    // still removes an exact, still-present contribution. Never remove it twice.
    for (const [, , owner, id] of morganJoinedTezcatAttackIds(this.state, battlefieldId)) {
      const c = this.state.cards.find(card => card.instanceId === id);
      if (c?.zone !== 'attack_area' || c.controllerPlayerId !== owner || c.ownerPlayerId !== owner) continue;
      const wasPublic=c.visibility.scope==='public' && this.state.abilityRuntime?.cardState[id]?.faceDown!==true;
      c.zone = 'removed_from_game';
      recordTwelveLaborsZoneLifecycle(this.state,c,'attack_area');
      c.visibility = { scope: 'public' };
      removed.push(automaticReceipt('battle',{kind:'rule',id:'joined_attack.cleanup'},owner,
        {kind:'cleanup',count:1},wasPublic?undefined:owner));
      clearTransientCardTransformState(this.state, id);
      const cardState = this.state.abilityRuntime!.cardState[id]!;
      const permanentPowerBonus = cardState.permanentPowerBonus;
      this.state.abilityRuntime!.cardState[id] = { active: false, faceDown: false, playedRound: 0,
        ...(permanentPowerBonus === undefined ? {} : { permanentPowerBonus }) };
    }
    if (removed.length) this.record('automatic_settlement','battle',{automaticReceipts:removed});
  }

  /** Preserve existing joined-attack fallback until any same-field Morgan obligation actually consumes. */
  private resumeMorganPostScoringWinObligations(): void {
    const r=this.state.abilityRuntime;
    if(!r||r.pendingDecision||r.responseWindows.length||r.hostRequests.length)return;
    if(pendingMorganWinObligations(this.state).length)
      this.resolveAutomatic(this.state,'battle',()=>drainPostScoringWinObligations(this.state));
    if(r.pendingDecision||r.responseWindows.length||r.hostRequests.length)return;
    const pending=new Set(pendingMorganWinObligations(this.state).map(row=>row.event.battlefieldId));
    for(const battlefield of settledMorganWinBattlefields(this.state))
      if(!pending.has(battlefield))this.cleanupMorganJoinedTezcatAttacks(battlefield);
  }
  private flushPostScoringBattleEvents(): void {
    if (!this.state.abilityRuntime) return;
    this.state.abilityRuntime.pendingPostBattleEvents ??= [];
    this.resumeMorganPostScoringWinObligations();
    if(readMorganIdealOutcome(this.state)){this.stopReason='match_complete';this.ensureFinalScoring();return;}
    while ((this.state.abilityRuntime?.pendingPostBattleEvents?.length ?? 0) > 0) {
      const runtime:NonNullable<GameState['abilityRuntime']> = this.state.abilityRuntime!;
      if (runtime.pendingDecision || runtime.responseWindows.length || runtime.hostRequests.length) return;
      const event:AbilityEvent = structuredClone(runtime.pendingPostBattleEvents![0]!);
      if (event.locationId === undefined && event.battlefieldId !== undefined) event.locationId = event.battlefieldId;
      this.resolveAutomatic(this.state,'battle',()=>processAbilityEvent(this.state, event));
      if(this.state.abilityRuntime?.pendingPostScoringCursor?.rootId===event.id){
        this.autoResolveNonInteractiveWindows();
        if(this.state.abilityRuntime.pendingDecision||this.state.abilityRuntime.responseWindows.length||this.state.abilityRuntime.hostRequests.length)return;
        continue;
      }
      // A restart can discard the old queue during its own decision/effect.
      if(this.state.abilityRuntime?.pendingPostBattleEvents?.[0]?.id!==event.id)return;
      if (event.type === 'after_battle_result_determined' && event.battlefieldId &&
          !pendingMorganWinObligations(this.state).some(row=>row.event.battlefieldId===event.battlefieldId)) {
        this.cleanupMorganJoinedTezcatAttacks(event.battlefieldId);
      }
      this.state.abilityRuntime!.pendingPostBattleEvents!.shift();
      this.record(
        event.type === 'after_controller_first_loses_battle'
          ? 'battle_first_loss_event_dispatched'
          : 'battle_result_event_dispatched',
        event.id,
        {
          battlePhaseResolutionId: event.battlePhaseResolutionId,
          battleId: event.battleId,
          resultId: event.resultId,
          battlefieldId: event.battlefieldId,
          ...(event.playerId ? { playerId: event.playerId } : {}),
        },
      );
      if (readMorganIdealOutcome(this.state) || readSaberExcaliburVictory(this.state) || readLionKingRhongomyniadVictory(this.state)) {
        this.stopReason = 'match_complete';
        this.ensureFinalScoring();
        return;
      }
      this.autoResolveNonInteractiveWindows();
      this.resumeMorganPostScoringWinObligations();
      if(readMorganIdealOutcome(this.state)){this.stopReason='match_complete';this.ensureFinalScoring();return;}
    }
    if (!drainAliceOutcomeChoices(this.state)) return;
    do {
      const eventStart=this.state.abilityRuntime?.events.length ?? 0;
      const terminal = flushBattleTerminalEvent(this.state);
      if (terminal) {
        this.record('battle_terminal_event_dispatched', terminal.id, {
          battlePhaseResolutionId: terminal.battlePhaseResolutionId,
          battleIds: terminal.battleIds,
          resultIds: terminal.resultIds,
          scoringReceiptIds: terminal.scoringReceiptIds,
          battleParticipantIds: terminal.battleParticipantIds,
        });
      }
      // Publish both first entry and resumed work, even when no new receipt was produced.
      this.publishAutomaticEvents(this.state,'battle',eventStart);
      this.autoResolveNonInteractiveWindows();
      const r=this.state.abilityRuntime;
      if(!r?.pendingPostScoringCursor||r.pendingDecision||r.responseWindows.length||r.hostRequests.length)return;
    } while(this.state.abilityRuntime?.pendingBattleTerminalEvent);
  }

  private tezcatS2Planner() {
    return createTezcatS2BattlePlanner(this.persistenceScope, this.persistenceSecret);
  }

  private tezcatS2PrivateView(playerId: string) {
    const collection = tezcatS2Mode(this.state)?.collection;
    if (!collection) return;
    const basis = tezcatS2TrustedBasis(this.state, collection);
    if (!basis) return;
    const planner = this.tezcatS2Planner();
    const plan = planner.restorePrivate(basis, collection.battle, collection.checkpoint, collection.checkpoint.version);
    return plan ? planner.projectOwner(plan, playerId) : undefined;
  }

  private submitTezcatS2Choice(playerId: string, command: AbilityCommand): DispatchResult {
    const reject = (code: string): DispatchResult => ({ ok: false, view: this.projectAbilityView(playerId),
      events: [], calculations: [], rejection: { code, message: 'That battle choice is not available' } });
    const collection = tezcatS2Mode(this.state)?.collection;
    const current = collection && tezcatS2TrustedBasis(this.state, collection);
    if (!collection || !current || !command || typeof command !== 'object' || command.type !== 'choose_target' ||
        !Array.isArray(command.selectedIds) || command.selectedIds.length !== 1 ||
        typeof command.selectedIds[0] !== 'string' || !/^tezcat-x:(0|[1-9][0-9]*)$/.test(command.selectedIds[0]))
      return reject('illegal_target');
    const x = Number(command.selectedIds[0].slice('tezcat-x:'.length));
    const planner = this.tezcatS2Planner();
    const plan = planner.restorePrivate(current, collection.battle, collection.checkpoint, collection.checkpoint.version);
    if (!plan) return reject('stale_revision');
    const result = planner.submit(plan, current, collection.battle, playerId, command.decisionId, x);
    if (!result.ok) return reject(result.reason === 'stale' ? 'stale_revision' : 'illegal_target');
    const checkpoint = planner.checkpointPrivate(plan)!;
    const settled = planner.prepareSettlement(plan, current, collection.battle);
    if (settled) tezcatS2PutMode(this.state, { ready: { ...collection, checkpoint } });
    else tezcatS2PutMode(this.state, { collection: { ...collection, checkpoint } });
    // Intentional: no private choice, changed-seat ID, deck ID or amount in logs/replay/visuals.
    return { ok: true, view: this.projectAbilityView(playerId), events: [], calculations: [] };
  }

  private commitTezcatS2Rows(battle: TezcatS2TrustedBattle, settled: readonly TezcatS2ResolutionPlanRow[],
                             recoveryCheckpointId?: string): boolean {
    const next = (this.doIncremental ? cloneDoExecutionState(this.state, true) : undefined) ?? structuredClone(this.state);
    const runtime = next.abilityRuntime!;
    const rows: TezcatS2CommittedRow[] = [];
    for (const row of settled) {
      const owner = next.players.find(p => p.id === row.playerId && p.status === 'active' && p.locationId === battle.battlefieldId);
      if (!owner || !Number.isSafeInteger(row.requestedVpDebit) || row.requestedVpDebit < 0 ||
          !Number.isSafeInteger(owner.vp) || owner.vp < 0) return false;
      const debit = Math.min(row.requestedVpDebit, owner.vp);
      const drawPile = next.cards.filter(c => c.ownerPlayerId === owner.id && c.zone === 'deck');
      const expected = drawPile.slice(0, debit);
      if (expected.length !== row.deckTopInstanceIds.length ||
          expected.some((c, index) => c.instanceId !== row.deckTopInstanceIds[index])) return false;
      const vpDebit = commitVictoryPoints(next, {playerId: owner.id, after: owner.vp - debit, semantic: 'cost',
        visibility: owner.id, sourceCardId: battle.sourceCardInstanceId, abilityId: TEZCAT_S2_ABILITY_ID,
        battlefieldId: battle.battlefieldId, details: {reason: 'tezcat_stake'}});
      for (const id of row.deckTopInstanceIds) {
        const c = next.cards.find(x => x.instanceId === id);
        if (!c || c.zone !== 'deck' || c.ownerPlayerId !== owner.id || !runtime.pack.cards[c.definitionId]) return false;
        joinAttackArea(next,c,{controllerId:owner.id});
        c.visibility = { scope: 'public' };
        clearTransientCardTransformState(next, id);
        const permanentPowerBonus = runtime.cardState[id]?.permanentPowerBonus;
        runtime.cardState[id] = {
          active: true, faceDown: false, playedRound: 0,
          ...(permanentPowerBonus === undefined ? {} : { permanentPowerBonus }),
        };
        // Joining is not playing, but the face-up attack receives its current attributes.
        applyMorganAvalonAttackAttributes(next, id);
      }
      rows.push({ playerId: owner.id, actualDebit: vpDebit.before - vpDebit.after, ids: [...row.deckTopInstanceIds] });
    }
    runtime.revision++;
    tezcatS2PutMode(next, { committed: { round: next.round.roundNumber, battlefieldId: battle.battlefieldId as LocationId, rows,
      sourceCardInstanceId: battle.sourceCardInstanceId,
      ...(recoveryCheckpointId ? {recoveryCheckpointId} : {}) } });
    Object.assign(this.state, next);
    // Report committed movements only. Pending choices, future deck order and card IDs stay private.
    const source = next.cards.find(c => c.instanceId === battle.sourceCardInstanceId);
    if (source?.visibility.scope === 'public' && runtime.cardState[source.instanceId]?.faceDown === false) {
      for (const row of rows) {
        if (!row.ids.length) continue;
        this.emitVisualEvent({
          kind: 'skill_effect_feedback',
          actorPlayerId: row.playerId,
          targetPlayerIds: [row.playerId],
          locationId: battle.battlefieldId as LocationId,
          cardInstanceId: source.instanceId,
          ...(runtime.pack.cards[source.definitionId]?.name ? { cardName: runtime.pack.cards[source.definitionId]!.name } : {}),
          summaryZh: `牌堆顶 ${row.ids.length} 张 → 明置加入攻击`,
          attackCardRoutes: [{ deckPlayerId: row.playerId, destinationPlayerId: row.playerId,
            destination: 'attack_area', count: row.ids.length }],
          visibility: 'public',
        });
      }
    }
    return true;
  }

  private ensureTezcatS2OwnerBattleTurn(): boolean {
    if (this.state.round.activePhase !== 'battle' || this.battleSettlementInProgress()) return true;
    const mode = tezcatS2Mode(this.state);
    if (mode?.blocker || mode?.collection || mode?.committed) return false;
    if (this.pendingInteractionOwnerId() || this.pendingHostDirectives().length) return true;
    const owner = this.priorityPlayer();
    if (!owner?.locationId) return true;
    const runtime = this.state.abilityRuntime!;
    const candidateSources = this.state.cards.filter(c => c.controllerPlayerId === owner.id &&
      c.zone === 'attack_area' && c.visibility.scope === 'public' && runtime.cardState[c.instanceId]?.active === true &&
      runtime.cardState[c.instanceId]?.faceDown === false && hasTezcatS2OptIn(this.state,c.instanceId) &&
      isTezcatS2SessionSource(runtime.pack.cards[c.definitionId]));
    if (!candidateSources.length) return true;
    let battle: TezcatS2TrustedBattle | undefined;
    try { battle = tezcatS2ResolutionBattle(this.state, owner.locationId); }
    catch { tezcatS2PutMode(this.state, {...mode, blocker:'overlapping_sources'}); return false; }
    if (!battle) return true;
    const sourceCardInstanceId = battle.sourceCardInstanceId;
    if (!candidateSources.some(c => c.instanceId === sourceCardInstanceId)) return true;
    if (mode?.ready) {
      if (mode.ready.battle.sourceCardInstanceId === battle.sourceCardInstanceId &&
          mode.ready.battle.battlefieldId === battle.battlefieldId) return true;
      tezcatS2PutMode(this.state, {...mode, blocker:'multiple_sources_in_round'});
      return false;
    }
    battle = {...battle, resolutionId: battle.resolutionId + ':' + createOpponentCloseToOnePersistenceScope()};
    const planner = this.tezcatS2Planner();
    const baseRevision = runtime.revision;
    const plan = planner.open(this.state, battle);
    if (!plan) { tezcatS2PutMode(this.state, {blocker:'invalid_battle_basis'}); return false; }
    const replayCount = this.replay.length;
    this.checkpoint('combat priority ready');
    const recoveryCheckpointId = this.replay.length > replayCount ? this.replay[this.replay.length - 1]?.id : undefined;
    for (const playerId of battle.participantIds) {
      if (this.isHumanPlayer(playerId)) continue;
      const view = planner.projectOwner(plan, playerId)!;
      if (!planner.submit(plan, this.state, battle, playerId, view.planId, 0).ok) {
        tezcatS2PutMode(this.state, {blocker:'invalid_automated_combat_choice'});
        return false;
      }
    }
    const collection = {round: this.state.round.roundNumber, baseRevision, battle, sourceControllerId: owner.id,
      checkpoint: planner.checkpointPrivate(plan)!,
      ...(recoveryCheckpointId ? {recoveryCheckpointId} : {})};
    const ready = planner.prepareSettlement(plan, this.state, battle);
    tezcatS2PutMode(this.state, ready ? {ready:collection} : {collection});
    return !!ready;
  }

  private joinTezcatS2AtSettlement(battlefieldId: LocationId): boolean {
    const mode = tezcatS2Mode(this.state);
    if (mode?.blocker || mode?.collection) return false;
    if (mode?.committed) return mode.committed.battlefieldId === battlefieldId && mode.committed.round === this.state.round.roundNumber;
    const fail = (blocker: string) => { tezcatS2PutMode(this.state, {...mode, blocker}); return false; };
    let actual: TezcatS2TrustedBattle | undefined;
    try { actual = tezcatS2ResolutionBattle(this.state, battlefieldId); }
    catch { return fail('overlapping_sources'); }
    const ready = mode?.ready?.battle.battlefieldId === battlefieldId ? mode.ready : undefined;
    if (!ready) return actual ? fail('mandatory_choice_not_captured_on_owner_turn') : true;
    if (ready.round !== this.state.round.roundNumber) return fail('invalid_settlement_basis');
    const exactSource = this.state.cards.find(c => c.instanceId === ready.battle.sourceCardInstanceId);
    const runtime = this.state.abilityRuntime!;
    if (!actual && exactSource?.controllerPlayerId === ready.sourceControllerId &&
        isTezcatS2SessionSource(runtime.pack.cards[exactSource.definitionId]) &&
        runtime.cardState[exactSource.instanceId]?.active === false) {
      // FD Final §11.7 / §12.2: the source is now explicitly inactive and the
      // pending contribution to settlement has not paid or moved anything.
      // No controller transfer, missing source or roster change is implied.
      tezcatS2PutMode(this.state, undefined);
      return true;
    }
    if (!actual || actual.sourceCardInstanceId !== ready.battle.sourceCardInstanceId ||
        exactSource?.controllerPlayerId !== ready.sourceControllerId)
      return fail('battle_source_changed');
    const planner = this.tezcatS2Planner();
    const liveBattle={...actual,resolutionId:ready.battle.resolutionId};
    const changed=actual.participantIds.length!==ready.battle.participantIds.length ||
      actual.participantIds.some(id=>!ready.battle.participantIds.includes(id));
    let basis:GameState|undefined;
    let plan;
    if(changed){
      // User ruling 2026-12-05: drop departed choices, keep choices of those who
      // remain, and privately collect new arrivals before any VP or card move.
      const baseRevision=runtime.revision+1;
      basis={...this.state,abilityRuntime:{...runtime,revision:baseRevision}};
      plan=planner.reconcile(basis,ready.battle,liveBattle,ready.baseRevision,ready.checkpoint);
      if(!plan)return fail('invalid_settlement_plan');
      for(const id of actual.participantIds){
        if(this.isHumanPlayer(id))continue;
        const view=planner.projectOwner(plan,id);
        if(view?.chosenX===null && !planner.submit(plan,basis,actual,id,view.planId,0).ok)
          return fail('invalid_automated_combat_choice');
      }
      runtime.revision=baseRevision;
      const checkpoint=planner.checkpointPrivate(plan)!;
      if(!planner.prepareSettlement(plan,basis,liveBattle)){
        tezcatS2PutMode(this.state,{collection:{...ready,battle:liveBattle,baseRevision,checkpoint}});
        return false;
      }
    }else{
      basis=tezcatS2TrustedBasis(this.state,ready);
      if(!basis)return fail('invalid_settlement_basis');
      plan=planner.restorePrivate(basis,ready.battle,ready.checkpoint,ready.checkpoint.version);
    }
    const settled=plan&&planner.prepareSettlement(plan,basis,liveBattle);
    if (!settled) return fail('invalid_settlement_plan');
    if (!this.commitTezcatS2Rows(actual, settled, ready.recoveryCheckpointId)) return fail('settlement_cost_or_deck_invalid');
    return true;
  }

  private finishPaidTezcatS2AfterNurseryRestart(
    committed: TezcatS2Committed,
    interruptedBattle: GameState['battleResults'][number],
    freshEvents: readonly SafeEvent[],
  ): boolean {
    if (committed.round !== this.state.round.roundNumber || committed.battlefieldId !== interruptedBattle.battlefieldId ||
        this.state.round.activePhase !== 'preparation') return false;
    const nurseryRestartCardId = 'servant.nursery.skill.sc-nursery-1';
    const losingPlayers = this.battleLoserIds(interruptedBattle);
    const confirmed = freshEvents.some(event => {
      if (event.type !== 'round_restarted_from_preparation' || !event.playerId || !event.sourceCardId ||
          !event.abilityId || !losingPlayers.includes(event.playerId)) return false;
      const source = this.state.cards.find(card => card.instanceId === event.sourceCardId);
      if (source?.definitionId !== nurseryRestartCardId || source.controllerPlayerId !== event.playerId) return false;
      const ability = this.state.abilityRuntime?.pack.cards[nurseryRestartCardId]?.abilities.find(a => a.id === event.abilityId);
      return ability?.kind === 'forced_trigger' && ability.activation.trigger === 'before_controller_loses_battle' &&
        ability.activation.requiresSourceState === 'active' && ability.effects.length === 1 &&
        ability.effects[0]?.type === 'restart_round_from_preparation';
    });
    if (!confirmed) return false;
    // Owner ruling Sentinel_9ca945265f808191b4bf20fd6cd33082:
    // keep actual payments and the interpreter's native closure. No winner,
    // no refund, no Tezcat deck shuffle/removal, and no old ledger to replay.
    tezcatS2PutMode(this.state, undefined);
    return true;
  }

  private settleTezcatS2Cards(battle: GameState['battleResults'][number]): boolean {
    const committed = tezcatS2Mode(this.state)?.committed;
    if (!committed) return true;
    const blocked = () => {
      tezcatS2PutMode(this.state, { committed, blocker: 'joined_card_changed_zone_or_controller' });
      return false;
    };
    if (committed.round !== this.state.round.roundNumber || committed.battlefieldId !== battle.battlefieldId)
      return blocked();
    const next = (this.doIncremental ? cloneDoExecutionState(this.state, true) : undefined) ?? structuredClone(this.state);
    const runtime = next.abilityRuntime!;
    const winner = battle.winnerPlayerIds.length === 1 ? battle.winnerPlayerIds[0] : undefined;
    for (const row of committed.rows) {
      const player = next.players.find(p => p.id === row.playerId);
      if (!player || !Number.isSafeInteger(row.actualDebit) || row.actualDebit < 0) return blocked();
      const won = winner === row.playerId;
      if (won) commitVictoryPoints(next, {playerId: player.id, after: player.vp + row.actualDebit, semantic: 'refund',
        visibility: player.id, battlefieldId: battle.battlefieldId, details: {reason: 'tezcat_stake_refund'},
        ...(committed.sourceCardInstanceId ? {sourceCardId: committed.sourceCardInstanceId, abilityId: TEZCAT_S2_ABILITY_ID} : {})});
      for (const id of row.ids) {
        const card = next.cards.find(c => c.instanceId === id);
        if (!card || card.zone !== 'attack_area' || card.controllerPlayerId !== row.playerId || card.ownerPlayerId !== row.playerId)
          return blocked();
        // The VP refund and non-contested cards stay on the existing path.
        // For an overlapping winning NP, protect only the exact joined card
        // until Morgan's earlier, trusted win trigger can recheck it (§13.2).
        if (won && committed.sourceCardInstanceId &&
            deferMorganJoinedNoblePhantasm(next, battle.battlefieldId, row.playerId, id, committed.sourceCardInstanceId)) continue;
        card.zone = won ? 'removed_from_game' : 'deck';
        card.visibility = won ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: row.playerId };
        clearTransientCardTransformState(next, id);
        if (runtime.cardState[id]) {
          const bonus = runtime.cardState[id]!.permanentPowerBonus;
          runtime.cardState[id] = { active: false, faceDown: false, playedRound: 0,
            ...(bonus === undefined ? {} : { permanentPowerBonus: bonus }) };
        }
      }
      if (!won && row.ids.length > 0) tezcatS2ShuffleDeck(next, row.playerId);
    }
    runtime.revision++;
    tezcatS2PutMode(next, undefined);
    Object.assign(this.state, next);
    return true;
  }

  private rejectNitocrisBurial(playerId:string):DispatchResult{
    return {ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],
      rejection:{code:'illegal_target',message:'A legal Egyptian Magic burial choice is required'}};
  }

  private submitNitocrisBurial(playerId:string,command:AbilityCommand):DispatchResult{
    const pending=nitocrisBurialPending(this.state);
    const fresh=makeNitocrisBurialOffer(this.state,eventVictoryPoints);
    if(!pending || !fresh || JSON.stringify(pending)!==JSON.stringify(fresh) ||
       pending.controllerId!==playerId || command?.type!=='choose_target'||command.decisionId!==pending.id||
       !Array.isArray(command.selectedIds)||command.selectedIds.length!==1)return this.rejectNitocrisBurial(playerId);
    const row=fresh.rows.find(r=>r.id===command.selectedIds[0]);
    if(!row)return this.rejectNitocrisBurial(playerId);
    const tx=(this.doIncremental ? cloneDoExecutionState(this.state, true) : undefined) ?? structuredClone(this.state);
    const battle=tx.battleResults.find(b=>b.battlefieldId===fresh.battlefieldId)!;
    const [placement]=tx.eventPlacements.splice(row.index,1);
    if(!placement)return this.rejectNitocrisBurial(playerId);
    // Recompute only Nitocris's rounded share without the chosen event.
    // The mana gain follows this event's effective printed pool, not the rounding difference.
    const conversionVp=row.effectiveVp??row.vp;
    if (row.ownVpReduction) (battle.vpAdjustments ??= []).push({ playerId, delta: -row.ownVpReduction, source: 'battle_vp',
      label: 'nitocris.egyptian_magic' });
    const mana=grantMana(tx,playerId,conversionVp,{source:'generic'});
    const mode=nitocrisMode(tx);
    const buried={physicalId:row.id,controllerId:playerId,sourceId:fresh.sourceId,
      round:fresh.round,printedVp:row.vp,placement};
    (mode.nitocrisBuriedEvents??=[]).push(buried);
    const rockReleased=releaseIndiaRockForNitocrisBurial(tx,buried);
    delete mode.nitocrisBurialPending;
    tx.abilityRuntime!.revision++;
    const resultEvent:SafeEvent={type:'nitocris_event_buried',playerId,sourceCardId:fresh.sourceId,abilityId:NITO_MAGIC_ABILITY,
      battlefieldId:fresh.battlefieldId,resource:'mana',requestedDelta:conversionVp,delta:mana.actualAmount,
      details:{eventCardId:row.cardId,physicalId:row.id,printedVp:String(row.vp),ownVpReduction:String(row.ownVpReduction),
        ...(row.effectiveVp!==undefined?{effectiveVp:String(row.effectiveVp)}:{}),
        ...(rockReleased?{ruleInstanceId:placement.ruleInstanceId!,round:String(fresh.round)}:{})}};
    tx.abilityRuntime!.events.push(resultEvent);
    this.state=tx;
    const source={kind:'ability',id:NITO_MAGIC_ABILITY,name:'埃及魔术'};
    this.record('nitocris_event_buried',fresh.id,{eventCardId:row.cardId,printedVp:row.vp,ownVpReduction:row.ownVpReduction,playerId,
      ...(row.effectiveVp!==undefined?{effectiveVp:row.effectiveVp}:{}),
      automaticReceipts:[automaticReceipt('battle',source,playerId,{kind:'cleanup',count:1}),
        automaticResource('battle',source,playerId,'mana',mana.before,mana.after)].filter(Boolean)});
    this.resolveBattlePhase();
    this.checkpoint('Egyptian Magic burial');
    return {ok:true,view:this.projectAbilityView(playerId),events:[resultEvent],calculations:[]};
  }

  /** Scoring reasons already include suppression, splitting and per-battle rounding.
   * Never publish entire rows: a player's reasons can span other fields and private skills.
   * Only forward the fresh tail, so the signed Session log id remains the replay cursor. */
  private recordBoardAwards(entries: GameState['log'],
    specialByField?: ReadonlyMap<string,ReadOnlyBattleReasons>,
    committedByField?:ReadonlyMap<string,readonly AutomaticReceipt[]>): void {
    for (const { type, payload } of entries) {
      if (!payload || (type !== 'recon_reward_scored' && type !== 'battle_scored')) continue;
      const recon = type === 'recon_reward_scored';
      const place = recon ? 'recon' : payload.battlefieldId;
      const rows = recon ? [payload] : payload.scoringBreakdown;
      if (typeof place !== 'string' || !Array.isArray(rows)) continue;
      const scoringBreakdown = rows.flatMap(row => {
        if (typeof row?.playerId !== 'string' || !Array.isArray(row.reasons)) return [];
        const reasons: { source: string; label: string; value: number }[] = [];
        let vpDelta = 0;
        for (const reason of row.reasons) {
          if (!Number.isSafeInteger(reason?.value) || reason.value <= 0) continue;
          const { source, label, value } = reason;
          const matches = recon
            ? source === 'recon_vp' && (label === 'recon.scout' || label === 'akasha.s3.recon')
            : (source === 'competition_vp' && label === place + '.competition') ||
              (source === 'location_vp' && label === place + '.location');
          if (!matches) continue;
          reasons.push({ source, label, value });
          vpDelta += value;
        }
        return reasons.length ? [{ playerId: row.playerId, vpDelta, reasons }] : [];
      });
      const logStart=this.logs.length;
      if (recon) {
        for (const row of scoringBreakdown) this.record(type, place, row);
      } else {
        // Keep the history/round join even for battles paying no location award.
        // Win points are not a location award. The scorer's rows may span several
        // battles, so a matching place AND reason type are both required.
        const winAwards = rows.flatMap(row => {
          if (typeof row?.playerId !== 'string' || !Array.isArray(row.reasons) ||
              !Array.isArray(payload.winnerPlayerIds) || !payload.winnerPlayerIds.includes(row.playerId)) return [];
          return row.reasons.flatMap((r: { source?: string; label?: string; value?: number }) =>
            r?.source === 'battle_vp' && r.label === place + '.vp' && Number.isSafeInteger(r.value) && r.value! > 0
              ? [{playerId:row.playerId, amount:r.value}] : []);
        });
        const specialAwards=[...(specialByField?.get(place)??[])].flatMap(([playerId,reasons])=>
          reasons.length ? [{playerId,reasons}] : []);
        this.record(type, place, { battlefieldId: place, scoringBreakdown, ...(winAwards.length ? { winAwards } : {}),
          ...(specialAwards.length ? {specialAwards} : {}) });
      }
      const facts=committedByField?.get(place)?.filter(f=>!recon||payload.playerId===f.playerId);
      if (facts?.length) this.record('automatic_settlement','scoring',{automaticReceipts:facts,
        replacesLogIds:this.logs.slice(logStart).map(log=>log.id)});
    }
  }


  private recordCommittedBattle(battle:GameState['battleResults'][number],
    fairyBattle:GameState['battleResults'][number]|null=battle):void {
    this.record('battle_resolved',battle.battlefieldId,publicScoredBattle(battle) as unknown as Record<string,unknown>);
    const runtime=this.state.abilityRuntime;
    const eventStart=runtime?.events.length??0;
    const fairyReceipts:AutomaticReceipt[]=[];
    if (runtime && !runtime.preventEffects && fairyBattle && this.state.battleResults.includes(fairyBattle)) {
      for (const recipient of fairyRoundTableBattleRecipients(this.state,fairyBattle)) {
        const key='lostbelt.fairy.reward:'+JSON.stringify([recipient.placementId,battle.battlefieldId,recipient.playerId]);
        if (runtime.abilityUsage[key]===this.state.round.roundNumber) continue;
        runtime.abilityUsage[key]=this.state.round.roundNumber;
        const player=this.state.players.find(p=>p.id===recipient.playerId)!;
        const provenance={sourceCardId:recipient.placementId,abilityId:'lostbelt.fairy.battle-reward'};
        const physical=this.state.eventPlacements.find(p=>p.ruleInstanceId===recipient.placementId && p.eventCardId===FAIRY_ROUND_TABLE.id);
        const manaAmount=eventManaRewardComponentAmount(this.state,physical,'fairy_round_table',3);
        const vpAmount=fairyRoundTableVpComponentAmount(this.state,physical);
        const mana=grantMana(this.state,player.id,manaAmount,{source:'event',sourceCardId:recipient.placementId});
        notifyManaAdjusted(this.state,player.id,mana.before,mana.after,{...provenance,requestedDelta:manaAmount});
        const vp=commitVictoryPoints(this.state,{...provenance,playerId:player.id,after:player.vp+vpAmount,
          semantic:'rule',requestedDelta:vpAmount,battlefieldId:battle.battlefieldId});
        const source=physical && publicEventSource(this.state,physical);
        if (source) {
          const identity={kind:'event',id:recipient.placementId,name:FAIRY_ROUND_TABLE.name,abilityId:provenance.abilityId};
          for (const receipt of [automaticResource('battle',identity,player.id,'mana',mana.before,mana.after),
            automaticResource('battle',identity,player.id,'vp',vp.before,vp.after)])
            if (receipt) fairyReceipts.push({...receipt,eventSource:{...source,name:FAIRY_ROUND_TABLE.name}});
        }
      }
    }
    if (fairyReceipts.length) this.record('automatic_settlement','battle',{automaticReceipts:fairyReceipts});
    this.publishAutomaticEvents(this.state,'battle',eventStart);
    if (!battle.presenceConcealmentDefeatedPlayerIds?.length) return;
    const resultId=`battle-result:${this.state.round.roundNumber}:${battle.battlefieldId}`;
    const events=this.state.abilityRuntime?.events.filter(e=>
      e.type==='presence_concealment_defeat_committed' && e.resultId===resultId) ?? [];
    const receipts=automaticAbilityReceipts(this.state,'battle',events);
    if (receipts.length) this.record('automatic_settlement','battle',{automaticReceipts:receipts});
    for (const event of events) {
      if (event.controllerId && event.visibility==='public') this.captureAbilityVisualEvents(event.controllerId,[event]);
    }
  }

  private resolveBattlePhase(): void {
    if(nitocrisBurialPending(this.state))return;
    if (this.state.round.activePhase !== 'battle') {
      this.resolveAutomatic(this.state,'battle',()=>advanceAbilityPhase(this.state, 'battle', this.state.round.roundNumber));
    }
    const alreadyScored = this.battleScoringBarrierReached();
    this.flushPostScoringBattleEvents();
    if (this.standardOutcome()) return;
    if (this.state.abilityRuntime?.pendingDecision || this.state.abilityRuntime?.responseWindows.length ||
      this.state.abilityRuntime?.hostRequests.length || this.state.abilityRuntime?.pendingPostScoringCursor || this.state.abilityRuntime?.pendingPostBattleEvents?.length) return;

    if (!alreadyScored && offerUnresolvedJinAtSettlement(this.state)) return;
    if (tezcatS2Mode(this.state)?.collection || tezcatS2Mode(this.state)?.blocker) return;
    const previouslyJoined = tezcatS2Mode(this.state)?.committed;
    if (previouslyJoined) {
      const completed = this.state.battleResults.find(b => b.battlefieldId === previouslyJoined.battlefieldId);
      if (completed) {
        if (!this.settleTezcatS2Cards(completed)) return;
        // A provisional result remains native-only while pre-loss continuations
        // are pending. Publication happens once, after the paid ledger closes.
        this.recordCommittedBattle(completed);
      }
    }
    if (alreadyScored) { this.finishBattleRound(); return; }

    const reconLogStart = this.state.log.length;
    const reconEventStart=this.state.abilityRuntime?.events.length ?? 0;
    settleReconRewardsAtPowerSettlement(this.state);
    const reconFacts=(this.state.abilityRuntime?.events.slice(reconEventStart)??[]).flatMap(event=>{
      if (!event.playerId || (event.type!=='recon_reward_scored' && event.type!=='recon_reward_bonus_scored') ||
          event.resource!=='victory_points' || typeof event.before!=='number' || typeof event.after!=='number') return [];
      const fact=automaticResource('scoring',{kind:'score',id:event.abilityId??'recon.scout'},event.playerId,
        'vp',event.before,event.after);
      return fact?[fact]:[];
    });
    this.recordBoardAwards(this.state.log.slice(reconLogStart),undefined,new Map([['recon',reconFacts]]));
    const resolvedBattles: GameState['battleResults'] = structuredClone(this.state.battleResults);
    const battlefields = getEnabledLocations(this.state.map, this.state.locationConfig)
      .filter((location) => !((modeStateOf(this.state).closedLocations as string[] | undefined) ?? []).includes(location.id))
      .filter((location) => location.id === 'moon_holy_grail'
        ? moonHolyGrailBattlefieldActive(this.state)
        : (location.tags.includes('battlefield') || location.rewardHooks.includes('battle_rewards') || workshopActive(this.state,location.id)));
    const hasPowerEchoHunts=!!powerEchoState(this.state)?.hunts.length;
    const huntFields=hasPowerEchoHunts?powerEchoHuntBattlefields(this.state):[];
    if (huntFields.length) {
      const prepared=new Map<string,Readonly<Record<string,number>>>();
      const tezcat=tezcatS2Mode(this.state);
      const paidField=tezcat?.committed?.battlefieldId ?? tezcat?.ready?.battle.battlefieldId;
      // Only a hunt's own battlefield can affect its comparison. Do not pre-reveal the recipient's field.
      for (const id of huntFields) {
        if ((!paidField || paidField===id) && !this.joinTezcatS2AtSettlement(id as LocationId)) return;
        for (let step=0; !prepared.has(id) && step<2; step++) {
          const next=resolveBattlefield(this.state,{battlefieldId:id as LocationId,revealHiddenEvents:true,
            preparePowerFor:powers=>prepared.set(id,powers)});
          Object.assign(this.state,next.nextState);
          this.autoResolveNonInteractiveWindows();
          if (this.state.round.activePhase!=='battle' || this.state.abilityRuntime?.pendingDecision ||
              this.state.abilityRuntime?.responseWindows.length || this.state.abilityRuntime?.hostRequests.length) return;
        }
        if (!prepared.has(id)) throw new Error('Echo hunt could not obtain a pre-winner battle snapshot');
      }
      settlePowerEchoHunts(this.state,prepared);
      if (this.state.abilityRuntime?.responseWindows.length) return;
    } else if (hasPowerEchoHunts) {
      // Even without a valid origin battlefield the selected echo is consumed at round end.
      settlePowerEchoHunts(this.state,new Map());
    }
    const priorityField=hasPowerEchoHunts?tezcatS2Mode(this.state)?.committed?.battlefieldId:undefined;
    const executionOrder=priorityField?[...battlefields.filter(b=>b.id===priorityField),...battlefields.filter(b=>b.id!==priorityField)]:battlefields;
    // A later battlefield can assign defeat to the same player. Finish both
    // power-response windows before publishing either winner. Do not replay
    // an already settled field on restore or touch unrelated battlefields.
    const sharedFields = new Set<LocationId>();
    for (const player of this.state.players) {
      const phantom = alicePhantom(this.state, player.id);
      if (!phantom || !player.locationId) continue;
      const body = groupLocation(this.state, player.locationId);
      const copy = groupLocation(this.state, phantom.location);
      if (body === copy || ![body, copy].every(id => executionOrder.some(b => b.id === id))) continue;
      sharedFields.add(body); sharedFields.add(copy);
    }
    for (const { id } of executionOrder) {
      if (!sharedFields.has(id) || resolvedBattles.some(b => b.battlefieldId === id)) continue;
      if (doHasProcessedEvent(this.state.abilityRuntime?.processedEvents, 'battle-power:' + this.state.round.roundNumber + ':' + id)) continue;
      if (!this.joinTezcatS2AtSettlement(id)) return;
      const next = resolveBattlefield(this.state, { battlefieldId: id, revealHiddenEvents: true, preparePowerFor: () => {} });
      Object.assign(this.state, next.nextState);
      this.autoResolveNonInteractiveWindows();
      if (this.state.round.activePhase !== 'battle' || this.state.abilityRuntime?.pendingDecision ||
          this.state.abilityRuntime?.responseWindows.length || this.state.abilityRuntime?.hostRequests.length) return;
    }
    for(const {id} of executionOrder) {
      if(!sharedFields.has(id) || resolvedBattles.some(b=>b.battlefieldId===id))continue;
      settleSharedFieldDeclaredPresence(this.state,id);
      if(this.state.abilityRuntime?.responseWindows.length || this.state.abilityRuntime?.pendingDecision)return;
    }
    for (const battlefield of executionOrder) {
      if (this.state.abilityRuntime?.pendingDecision || this.state.abilityRuntime?.responseWindows.length) break;
      if (resolvedBattles.some(battle => battle.battlefieldId === battlefield.id)) continue;
      // Only this Tezcat battlefield needs an isolated native pre-loss attempt.
      // An unpublished outcome can be abandoned without undoing a game action.
      const untouched = tezcatS2Mode(this.state)?.ready?.battle.battlefieldId === battlefield.id ? this.state : undefined;
      if (untouched) this.state = structuredClone(untouched);
      const abandon = (blocker: string) => {
        if (untouched) this.state = untouched;
        tezcatS2PutMode(this.state, {...tezcatS2Mode(this.state), blocker});
      };
      if (!this.joinTezcatS2AtSettlement(battlefield.id as LocationId)) {
        if (untouched && !tezcatS2Mode(this.state)?.collection) abandon(tezcatS2Mode(this.state)?.blocker ?? 'settlement_not_available');
        return;
      }
      const before = this.state.battleResults.length;
      Object.assign(this.state, resolveBattlefield(this.state, { battlefieldId: battlefield.id, revealHiddenEvents: true }).nextState);
      if (this.state.battleResults.length > before) {
        const battle = this.state.battleResults[this.state.battleResults.length - 1]!;
        // Before-loss transactions clone the state and invalidate object identity.
        // Freeze the exact newly appended result for the Fairy consumer only.
        const fairyCommit=this.state.eventPlacements.some(p=>p.eventCardId===FAIRY_ROUND_TABLE.id)
          ? {round:this.state.round.roundNumber,frame:JSON.stringify(battle)}:undefined;
        const preLossEventOffset = this.state.abilityRuntime?.events.length ?? 0;
        for (const loserId of this.battleLoserIds(battle)) {
          if (this.state.round.activePhase === 'preparation') break;
          processAbilityEvent(this.state, {
            id: `before-lose:${this.state.round.roundNumber}:${battlefield.id}:${loserId}`,
            type: 'before_controller_loses_battle',
            playerId: loserId,
            battlefieldId: battlefield.id,
          });
        }
        if (this.state.round.activePhase === 'preparation') {
          const mode = tezcatS2Mode(this.state);
          const restartEvents = this.state.abilityRuntime?.events.slice(preLossEventOffset) ?? [];
          const nativeRestart = restartEvents.some(event => event.type === 'round_restarted_from_preparation');
          if (mode?.committed) {
            if (!this.finishPaidTezcatS2AfterNurseryRestart(mode.committed, battle, restartEvents)) {
              abandon('restart_during_tezcat_settlement');
              return;
            }
          } else if (mode?.ready) {
            if (nativeRestart) tezcatS2PutMode(this.state, undefined); // No cards joined or VP paid for this battlefield.
            else tezcatS2PutMode(this.state, {...mode, blocker:'unverified_round_restart'});
          }
          if (this.state.abilityRuntime?.structuredPlayerFlagsByPlayer) {
            for (const p of this.state.players) {
              const flags = this.state.abilityRuntime.structuredPlayerFlagsByPlayer[p.id];
              if (flags?.[MANDRICARDO_DURANDAL_ROUND_FLAG] === this.state.round.roundNumber) {
                delete flags[MANDRICARDO_DURANDAL_ROUND_FLAG];
              }
            }
          }
          this.record('round_restarted', `round ${this.state.round.roundNumber} restarted from preparation`);
          return;
        }
        if (tezcatS2Mode(this.state)?.committed) {
          if (this.state.abilityRuntime?.pendingDecision || this.state.abilityRuntime?.responseWindows.length ||
              this.state.abilityRuntime?.hostRequests.length) {
            // The continuation may cancel this provisional result. Do not put
            // it in Session logs or battle history before cleanup can succeed.
            return;
          }
          if (!this.settleTezcatS2Cards(battle)) {
            abandon(tezcatS2Mode(this.state)?.blocker ?? 'settlement_cleanup_interrupted');
            return;
          }
        }
        resolvedBattles.push(structuredClone(battle));
        const canonical=this.state.battleResults[before];
        const fairyBattle=fairyCommit&&this.state.round.roundNumber===fairyCommit.round&&
          this.state.battleResults.length===before+1&&canonical?.battlefieldId===battle.battlefieldId&&
          JSON.stringify(canonical)===fairyCommit.frame?canonical:null;
        this.recordCommittedBattle(battle,fairyBattle);
      } else if (tezcatS2Mode(this.state)?.committed) {
        if (this.state.abilityRuntime?.pendingDecision || this.state.abilityRuntime?.responseWindows.length ||
            this.state.abilityRuntime?.hostRequests.length) {
          // Native post-power windows can precede even a provisional result.
          // Keep the authenticated paid ledger and resume this battlefield only.
          return;
        }
        abandon('joined_without_battle_result');
        return;
      }
      this.autoResolveNonInteractiveWindows();
    }
    if (!this.state.abilityRuntime?.pendingDecision && !this.state.abilityRuntime?.responseWindows.length) {
      const tezcat = tezcatS2Mode(this.state);
      if (tezcat?.ready) {
        tezcatS2PutMode(this.state, {...tezcat, blocker:'confirmed_battle_no_longer_available'});
        return;
      }
      if (openAlicePrimaryBattleChoice(this.state)) return;
      const egyptianMagic=makeNitocrisBurialOffer(this.state,eventVictoryPoints);
      if(egyptianMagic){
        nitocrisMode(this.state).nitocrisBurialPending=egyptianMagic;
        return;
      }
      const scoringLogStart = this.state.log.length;
      // Record Mandricardo Wood Sword power at battle power settlement when Durandal removes it this round.
      if (this.state.abilityRuntime?.structuredPlayerFlagsByPlayer) {
        for (const p of this.state.players) {
          const flags = this.state.abilityRuntime.structuredPlayerFlagsByPlayer[p.id];
          if (flags?.[MANDRICARDO_DURANDAL_ROUND_FLAG] === this.state.round.roundNumber) {
            const ws = this.state.cards.find(c =>
              c.controllerPlayerId === p.id &&
              c.definitionId === MANDRICARDO_WOOD_SWORD_CARD &&
              c.zone === 'attack_area' &&
              this.state.abilityRuntime?.cardState[c.instanceId]?.active === true,
            );
            const settledPower = ws ? Math.max(0, calculateCardPower(this.state, ws.instanceId).value) : 0;
            flags[MANDRICARDO_REMOVED_POWER_FLAG] = settledPower;
            this.record(MANDRICARDO_SETTLED_LOG_TYPE, `${p.id}:${settledPower}`, {
              playerId: p.id,
              cardInstanceId: ws?.instanceId ?? null,
              settledPower,
              round: this.state.round.roundNumber,
            });
          }
        }
      }
      const akihaRemainders = new Map<number, Map<string, 0 | 1>>();
      const specialByField = new Map<string,Map<string,ScoringReasonBreakdown[]>>();
      const committedByField=new Map<string,AutomaticReceipt[]>();
      const grailScoringGains: {playerId:string; gain:number}[] = [];
      Object.assign(this.state, applyBattleScoring(this.state, (index, playerId, remainder) => {
        let byPlayer = akihaRemainders.get(index);
        if (!byPlayer) akihaRemainders.set(index, byPlayer = new Map());
        byPlayer.set(playerId, remainder);
      }, (index, playerId, reason) => {
        // Observe the already-multiplied/rounded signed delta at its owning
        // battlefield. A global vpDelta cannot identify same-named adjustments.
        const field=this.state.battleResults[index]?.battlefieldId;
        if (!field || reason.source!=='battle_vp' || !Number.isSafeInteger(reason.value) ||
            !(reason.value>0 && (reason.label===SLEEP_EVENT_AWARD || reason.label===VAST_OCEAN+'.sole_winner_bonus' || reason.label==='basic.preparation.win_bonus') ||
              reason.value<0 && reason.label==='nitocris.egyptian_magic')) return;
        const byPlayer=specialByField.get(field)??new Map<string,ScoringReasonBreakdown[]>();
        specialByField.set(field,byPlayer);
        const reasons=byPlayer.get(playerId)??[];
        reasons.push(reason);
        byPlayer.set(playerId,reasons);
      },(index,playerId,reason,before,after)=>{
        if (this.state.round.roundNumber > 8 && after > before) grailScoringGains.push({playerId, gain:after-before});
        const field=this.state.battleResults[index]?.battlefieldId;
        if (!field) return;
        // The public reasons have a pre-existing disclosure contract. An arbitrary
        // private rule label must not be promoted to a public source ID.
        const safeLabel=reason.label===field+'.vp'||reason.label===field+'.competition'||reason.label===field+'.location'||
          reason.label===SLEEP_EVENT_AWARD||reason.label===VAST_OCEAN+'.sole_winner_bonus'||reason.label==='nitocris.egyptian_magic'||reason.label==='basic.preparation.win_bonus';
        const fact=automaticResource('scoring',{kind:'score',id:safeLabel?reason.label:field+'.adjustment'},playerId,
          'vp',before,after);
        if (fact) {
          const items=committedByField.get(field)??[];
          items.push(fact);
          committedByField.set(field,items);
        }
      }).nextState);
      const cielVpEventStart=this.state.abilityRuntime?.events.length??0;
      observeCielRoundVpCredits(this.state);
      this.publishAutomaticEvents(this.state,'scoring',cielVpEventStart);
      const freshScoringLogs = this.state.log.slice(scoringLogStart);
      this.recordBoardAwards(freshScoringLogs,specialByField,committedByField);
      if (grailScoringGains.length) {
        const grailEventStart = this.state.abilityRuntime?.events.length ?? 0;
        for (const {playerId, gain} of grailScoringGains) applyShinjiGrailVpGain(this.state, playerId, gain);
        this.publishAutomaticEvents(this.state, 'scoring', grailEventStart);
      }
      this.queuePostScoringBattleEvents(resolvedBattles, freshScoringLogs, akihaRemainders);
      this.flushPostScoringBattleEvents();
      if (this.standardOutcome()) return;
      if (this.state.abilityRuntime?.pendingDecision || this.state.abilityRuntime?.responseWindows.length ||
        this.state.abilityRuntime?.hostRequests.length || this.state.abilityRuntime?.pendingPostScoringCursor || this.state.abilityRuntime?.pendingPostBattleEvents?.length) return;
      this.finishBattleRound();
    }
  }

  private settleHassanRoundVp(): void {
    const state=this.state, runtime=state.abilityRuntime, credits=state.roundVpCredits;
    if (!runtime || !credits) return; // Old saves already received the battlefield multiplier.
    const round=state.round.roundNumber;
    const start=runtime.events.length;
    for (const effect of runtime.ongoingEffects) {
      if (effect.abilityId!==HASSAN_ROUND_VP || effect.startRound!==round ||
          (effect.expiresAtRound!==undefined && effect.expiresAtRound<=round)) continue;
      const playerId=effect.controllerId;
      const key='hassan-round-vp:'+playerId;
      if (runtime.abilityUsage[key]===round || !Object.values(runtime.trustedBattleResultSnapshots??{}).some(b=>
        b.battlePhaseResolutionId==='battle-phase:'+round && b.winners.includes(playerId) && b.loserIds.some(id=>id!==playerId))) continue;
      const player=state.players.find(p=>p.id===playerId);
      if (!player) continue;
      const gain=credits.reduce((total,row)=>total+(row.playerId===playerId?row.amount:0),0);
      runtime.abilityUsage[key]=round;
      if (gain>0) commitObservedAbilityVictoryPoints(state,{playerId,controllerId:playerId,
        sourceCardId:effect.sourceCardId,abilityId:effect.abilityId,after:player.vp+gain,
        eventType:'victory_points_adjusted',roundNumber:round});
    }
    if (runtime.events.length>start) {
      settleDefinitionResourceAuditEvents(state,start);
      this.publishAutomaticEvents(state,'scoring',start);
    }
  }

  private finishBattleRound(): void {
    const expansion=startingAlienExpansionDecision(this.state);
    if (expansion && !this.state.abilityRuntime?.pendingDecision) {
      this.state.abilityRuntime!.pendingDecision=expansion;
      this.state.abilityRuntime!.revision++;
      return;
    }
    if (this.state.round.activePhase === 'battle' && this.state.abilityRuntime?.battleTerminalRefundEventId) {
      for (const p of orderedRoundPlayers(this.state,true)) if (!settleAvicebronGolemClose(this.state,p.id,true)) return;
    }
    const permafrostRuntime=this.state.abilityRuntime;
    if (permafrostRuntime && !permafrostRuntime.preventEffects) {
      const eventStart=permafrostRuntime.events.length;
      const receipts:AutomaticReceipt[]=[];
      for (const source of this.state.eventPlacements) {
        if (source.eventCardId!==PERMAFROST_EMPIRE.id || !source.ruleInstanceId || source.visibility.scope!=='public') continue;
        const key='lostbelt.permafrost.phase-completed:'+source.ruleInstanceId;
        if (permafrostRuntime.abilityUsage[key]===this.state.round.roundNumber) continue;
        permafrostRuntime.abilityUsage[key]=this.state.round.roundNumber;
        for (const playerId of permafrostTargets(this.state,source,this.state.battleResults)) {
          const player=this.state.players.find(p=>p.id===playerId)!;
          const vp=commitVictoryPoints(this.state,{playerId,after:Math.max(0,player.vp-PERMAFROST_EMPIRE.battleResultLoss),
            semantic:'rule',sourceCardId:source.ruleInstanceId,abilityId:'lostbelt.permafrost.battle-end',
            requestedDelta:-PERMAFROST_EMPIRE.battleResultLoss,battlefieldId:source.locationId});
          const eventSource=publicEventSource(this.state,source);
          const receipt=automaticResource('battle',{kind:'event',id:source.ruleInstanceId,name:PERMAFROST_EMPIRE.name,
            abilityId:'lostbelt.permafrost.battle-end'},playerId,'vp',vp.before,vp.after);
          if (eventSource && receipt) receipts.push({...receipt,eventSource:{...eventSource,name:PERMAFROST_EMPIRE.name}});
        }
      }
      for(const source of this.state.eventPlacements){
        if(!source.ruleInstanceId)continue;
        const rows=kadocRussiaBattleLosses(this.state,source);
        if(!rows.length)continue;
        const key='russia.battle-completed:'+source.ruleInstanceId;
        if(permafrostRuntime.abilityUsage[key]===this.state.round.roundNumber)continue;
        permafrostRuntime.abilityUsage[key]=this.state.round.roundNumber;
        for(const row of rows){
          const p=this.state.players.find(p=>p.id===row.playerId)!;
          const abilityId=source.eventCardId+'.battle-loss';
          const vp=commitVictoryPoints(this.state,{playerId:p.id,after:Math.max(0,p.vp-row.amount),semantic:'rule',sourceCardId:source.ruleInstanceId,abilityId,requestedDelta:-row.amount,battlefieldId:source.locationId});
          const eventSource=publicEventSource(this.state,source);
          const receipt=automaticResource('battle',{kind:'event',id:source.ruleInstanceId,name:eventSource?.name??source.eventCardId,abilityId},p.id,'vp',vp.before,vp.after);
          if(eventSource&&receipt)receipts.push({...receipt,eventSource});
        }
      }
      if (receipts.length) this.record('automatic_settlement','battle',{automaticReceipts:receipts});
      this.publishAutomaticEvents(this.state,'battle',eventStart);
    }
    if (this.state.round.activePhase==='battle') this.settleHassanRoundVp();
    if (this.state.round.activePhase==='battle') this.resolveAutomatic(this.state,'battle',()=>settleKuzukiOutsiderBattleEnd(this.state,kuzukiSourceSuppression,commitObservedAbilityVictoryPoints));
    if (this.state.round.activePhase !== 'cleanup') this.resolveAutomatic(this.state,'cleanup',()=>advanceAbilityPhase(this.state, 'cleanup', this.state.round.roundNumber));
    const runtime = this.state.abilityRuntime;
    if (runtime?.pendingDecision || runtime?.responseWindows.length || runtime?.hostRequests.length) return;
    const eventStart=this.state.abilityRuntime?.events.length ?? 0;
    expireLocalizedMoonEvent(this.state);
    this.publishAutomaticEvents(this.state,'cleanup',eventStart);
    if (runtime) delete runtime.battleBasicCardFacts;
    const indiaRecon=this.state.players.some(p=>p.id===currentIndiaCycle(this.state)?.controllerId&&p.status==='active'&&p.locationId==='recon');
    // The signed scoring barrier records the actual result before post-scoring movement.
    // Do not reclassify a completed independent Moon battle using cleanup occupancy.
    const moonPhaseId = `battle-phase:${this.state.round.roundNumber}`;
    const moonBattleScored = this.logs.some(entry => entry.round === this.state.round.roundNumber &&
      entry.type === 'battle_post_scoring_barrier_open' && entry.message === moonPhaseId &&
      entry.payload?.battlePhaseResolutionId === moonPhaseId &&
      Array.isArray(entry.payload.scoredBattlefieldIds) && entry.payload.scoredBattlefieldIds.includes('moon_holy_grail'));
    if (moonHolyGrailEnabled(this.state) && !activeMoonMerge(this.state) && !moonBattleScored) {
      const grailReceipts: AutomaticReceipt[] = [];
      for (const player of this.state.players) {
        if (player.status !== 'active' || player.locationId !== 'moon_holy_grail') continue;
        const grant = grantMana(this.state, player.id, 2, { source: 'generic', sourceCardId: 'moon_holy_grail' });
        const receipt = automaticResource('cleanup', { kind: 'generic', id: 'moon_holy_grail', name: '月之圣杯' },
          player.id, 'mana', grant.before, grant.after);
        if (receipt) grailReceipts.push(receipt);
      }
      if (grailReceipts.length) this.record('automatic_settlement', 'cleanup', { automaticReceipts: grailReceipts });
    }
    for (const player of this.state.players) delete player.locationId;
    const mode = modeStateOf(this.state);
    delete mode.alicePhantoms;
    delete mode.alicePrimaryBattles;
    mode.terrainAssignments = {};
    this.discardRoundSituationAndEvents(indiaRecon);
    this.resolveAutomatic(this.state,'cleanup',()=>advanceAbilityPhase(this.state, 'round_end', this.state.round.roundNumber));
    this.record('round_end', `round ${this.state.round.roundNumber} ended`);
    this.finalizeStandardRoundEnd();
    this.checkpoint(`round ${this.state.round.roundNumber} end`);
  }

  private projectPublicRoundRoutes(): PublicRoundRouteFacts {
    const state = this.state;
    const locations: PublicRoundRouteFacts['locations'] = {};
    const boardHasUnrevealed = state.eventPlacements.some(event=>event.visibility.scope!=='public');
    const closed = (state as GameState & { modeState?: { closedLocations?: LocationId[] } }).modeState?.closedLocations ?? [];
    for (const loc of getEnabledLocations(state.map,state.locationConfig)) {
      if (!['magic_workshop','recon','miyama_town','shinto','moon_holy_grail'].includes(loc.id) || closed.includes(loc.id)) continue;
      let eventVp = 0;
      const publicCardPower: NonNullable<NonNullable<PublicRoundRouteFacts['locations'][LocationId]>['publicCardPower']> = [];
      // The board publishes an aggregate count, not necessarily each unrevealed card's location.
      let incomplete = boardHasUnrevealed && loc.tags.includes('battlefield');
      for (const event of state.eventPlacements) {
        if (event.visibility.scope !== 'public' || event.locationId !== loc.id) continue;
        for (const rule of mapCombatModifierRulesByColorToken(event.battleModifiers, event.colorTokenAttribute) ?? []) {
          if ((rule.condition === 'has_attribute' || rule.condition === 'lacks_attribute') && Number.isFinite(rule.value))
            publicCardPower.push({ targetTag: rule.targetTag, value: rule.value, condition: rule.condition });
        }
        const vp = event.victoryPoints ?? state.abilityRuntime?.pack.eventCatalog?.[event.eventCardId]?.printedReward ??
          eventVictoryPoints(event.eventCardId);
        if (typeof vp === 'number' && Number.isSafeInteger(vp) && vp >= 0) eventVp += vp;
        else incomplete = true;
      }
      locations[loc.id] = {
        eventVp,
        ...(loc.rewardHooks.includes('competition_rewards') && loc.vpRewardRules?.competition != null
          ? {competitionVp:loc.vpRewardRules.competition} : {}),
        ...(loc.rewardHooks.includes('recon_rewards') && loc.vpRewardRules?.recon != null
          ? {reconVp:loc.vpRewardRules.recon} : {}),
        ...(incomplete ? {eventVpIncomplete:true} : {}),
        ...(publicCardPower.length ? {publicCardPower} : {}),
      };
    }
    return { locations, activePlayerIds:state.players.filter(p=>p.status==='active').map(p=>p.id) };
  }

  private projectCurrentSituation(): CurrentSituationView | undefined {
    const situation = situationById.get(this.state.currentSituationCardId ?? '');
    if (!situation) return undefined;
    const effects: SituationEffectView[] = [];
    const labels: Partial<Record<LocationId, string>> = { miyama_town: '深山町', shinto: '新都', magic_workshop: '魔术工房', recon: '侦察' };
    const add = (key: string, label: string, detail: string, kind: SituationEffectView['kind'], status: SituationEffectView['status']) =>
      effects.push({ id: situation.id + ':' + key, sourceId: situation.id, label, detail, kind, status });
    if (situation.mana > 0) add('mana', `牌面回蓝 +${situation.mana}`,
      `回合开始时所有在场玩家获得 ${situation.mana} 点魔力；实际获得量按个人上限和能力结算。`, 'resource', 'resolved');
    const sitColorToken = this.state.currentSituationColorToken;
    for (const rule of mapCombatModifierRulesByColorToken(situation.battleModifiers, sitColorToken) ?? []) {
      const total = rule.condition === 'has_repeated_attribute' && rule.targetTag === 'same_attribute';
      const attribute = rule.targetTag === '敏捷' ? '迅捷' : rule.targetTag;
      add('power', total ? `共有属性 · 合计威力 +${rule.value}` : `${attribute}攻击 +${rule.value}`,
        total ? '位于深山町或新都，且所有有效攻击至少有一种共同属性时，合计威力加成一次。'
          : `本回合深山町和新都的每张${attribute}攻击获得威力 +${rule.value}。`, 'power', 'active');
    }
    for (const attribute of mapReplaceableAttributes(situation.forbidAttributes ?? [], sitColorToken)) add('forbid:' + attribute, `${attribute}禁用`,
      `本回合禁止使用${attribute}；明确无视局势禁令的能力仍按其规则执行。`, 'restriction', 'active');
    for (const location of situation.closedLocations ?? []) {
      const name = labels[location] ?? location;
      const excluded = location === 'shinto' ? '不结算该战场。' : '';
      add('entry:' + location, `${name}关闭`, `本回合禁止部署或进入${name}。${excluded}`, 'restriction', 'active');
    }
    for (const [location, limit] of Object.entries(situation.deploymentLimitOnly ?? {})) add('capacity:' + location,
      `${labels[location as LocationId] ?? location}限${limit}人部署`, '本回合的部署人数限制，以服务端合法操作为准。', 'restriction', 'active');
    const extras = new Map<LocationId, number>();
    for (const event of situation.extraEvents ?? []) extras.set(event.locationId, (extras.get(event.locationId) ?? 0) + 1);
    for (const [location, count] of extras) add('event:' + location, `${labels[location] ?? location}明置事件 +${count}`,
      '回合开始时额外放置；不改变每回合通常放置的基础事件。', 'event', (this.state as GameState & {modeState?:Record<string,unknown>}).modeState?.roundOpening ? 'pending' : 'resolved');
    return {
      id: situation.id,
      name: situation.name,
      rulesText: situation.desc,
      manaRecovery: situation.mana,
      effects,
      ...(sitColorToken ? { colorTokenAttribute: sitColorToken } : {}),
    };
  }

  private projectZones(playerId: string): MatchZoneProjection[] {
    const s = this.state;
    const pairing = this.pairings.find((candidate) => candidate.playerId === playerId);
    const ascensionCardIds = (pairing?.master.excludedCards ?? [])
      .map((card) => card.id);
    const own = (zoneName: string) => (card: GameState['cards'][number]) => card.ownerPlayerId === playerId && card.zone === zoneName;
    const mayViewHiddenEvents = canViewFaceDownEvents(s, playerId);
    const mayPeekBottoms = !isChaldeasClimaxRound(s) && !!chaldeasSource(s, playerId, 'chaldeas.peek-bottoms');
    const eventDeck = s.eventDeck ?? [];
    const situationDeck = ordinarySituationDeck(s);
    const eventBottomId = mayPeekBottoms ? currentMatchDeckBottom(s, 'event') : undefined;
    const situationBottomId = mayPeekBottoms ? currentMatchDeckBottom(s, 'situation') : undefined;
    const eventBottom = eventBottomId ? eventCardById.get(eventBottomId) : undefined;
    const situationBottom = situationBottomId ? situationById.get(situationBottomId) : undefined;
    const visibleEventPlacementIds = s.eventPlacements
      .filter((event) => event.visibility.scope !== 'hidden_until_trigger' || mayViewHiddenEvents)
      .map((event) => event.eventCardId);
    const mayViewOpponentDiscards = canViewOpponentDiscard(s, playerId);
    const opponentDiscardIds = mayViewOpponentDiscards
      ? s.cards.filter((card) => card.ownerPlayerId !== playerId && card.zone === 'discard').map((card) => card.instanceId)
      : [];
    // Deck composition is visible to its owner, not its shuffled positions.
    const deck = zone(s, 'servant_deck', '牌库', own('deck'));
    return [
      zone(s, 'master_main', '御主主卡', (card) => card.definitionId === s.players.find((player) => player.id === playerId)?.masterCardId),
      zone(s, 'servant_identity', '从者身份', (card) => card.definitionId === s.players.find((player) => player.id === playerId)?.servantCardId, 'host_adjudicated'),
      zone(s, 'hand', '手牌', own('hand')),
      { ...deck, cardIds: [...deck.cardIds].sort() },
      zone(s, 'master_skill', '御主技能区', (card) => own('skill')(card) && this.rawCards.get(card.definitionId)?.cardType === 'master_skill'),
      zone(s, 'servant_skill', '从者技能区', (card) => own('skill')(card) && this.rawCards.get(card.definitionId)?.cardType === 'servant_skill'),
      zone(s, 'command_spell', '令咒区', (card) => own('skill')(card) && this.rawCards.get(card.definitionId)?.cardType === 'command_spell'),
      { id: 'ascension_skill', label: '升华技', cardIds: ascensionCardIds, count: ascensionCardIds.length, status: ascensionCardIds.length ? 'host_adjudicated' : 'empty' },
      zone(s, 'field', '场上', (card) => card.controllerPlayerId === playerId && card.zone === 'field'),
      zone(s, 'attack_area', '攻击区', (card) => card.controllerPlayerId === playerId && card.zone === 'attack_area'),
      zone(s, 'battlefield', '战斗参与区', (card) => ['field', 'attack_area'].includes(card.zone) && card.controllerPlayerId === playerId && ['miyama_town', 'shinto', ...(moonHolyGrailEnabled(s) ? ['moon_holy_grail'] : [])].includes(s.players.find((player) => player.id === card.controllerPlayerId)?.locationId ?? '')),
      zone(s, 'discard', '弃牌', own('discard')),
      ...(mayViewOpponentDiscards ? [{ id: 'opponent_discard', label: '对手弃牌', cardIds: opponentDiscardIds, count: opponentDiscardIds.length, status: opponentDiscardIds.length ? 'enabled' as const : 'empty' as const }] : []),
      { ...zone(s, 'removed_from_game', '移除', card => own('removed_from_game')(card) && !isFaceDownRemovedCard(card)),
        count: s.cards.filter(own('removed_from_game')).length, status: s.cards.some(own('removed_from_game')) ? 'enabled' : 'empty' },
      { id: 'event_deck', label: '事件牌库', cardIds: [], count: eventDeck.length, status: 'enabled',
        ...(eventBottom ? { bottomCard: revealCardDetails(eventBottom) } : {}) },
      { id: 'event_placements', label: '事件放置', cardIds: visibleEventPlacementIds, count: s.eventPlacements.length, status: s.eventPlacements.length ? 'enabled' : 'empty' },
      { id: 'event_discard', label: '事件弃牌', cardIds: (s.eventDiscardPile ?? []).map((event) => event.eventCardId), count: s.eventDiscardPile?.length ?? 0, status: s.eventDiscardPile?.length ? 'enabled' : 'empty' },
      { id: 'situation_deck', label: '局势牌库', cardIds: [], count: situationDeck.length, status: 'enabled',
        ...(situationBottom ? { bottomCard: revealCardDetails(situationBottom) } : {}) },
      { id: 'current_situation', label: '当前局势',
        cardIds: [...(s.currentSituationCardId ? [s.currentSituationCardId] : []), ...(s.extraActiveSituationCardIds ?? [])],
        count: (s.currentSituationCardId ? 1 : 0) + (s.extraActiveSituationCardIds?.length ?? 0),
        status: s.currentSituationCardId || s.extraActiveSituationCardIds?.length ? 'enabled' : 'empty' },
      { id: 'situation_discard', label: '局势弃牌/烧毁',
        cardIds: (s.situationDiscardPile ?? []).filter(id => !s.burnedSituationCardIds?.includes(id)||(raniAstrologySource(s,false)?.owner.id===playerId&&raniSituationPool(s)?.includes(id))),
        count: s.situationDiscardPile?.length ?? 0, status: s.situationDiscardPile?.length ? 'enabled' : 'empty' },
      zone(s, 'generated_cards', '生成牌', (card) => card.zone === 'generated' || (card.zone === 'looked_cards' && card.ownerPlayerId === playerId)),
      { ...zone(s, 'independent_deck', '独立牌堆', (card) => card.ownerPlayerId === playerId && card.zone === 'independent_deck'), cardIds: [] },
      { id: 'unowned_servant_pool', label: '无主从者池', cardIds: [], count: 0, status: 'host_adjudicated' },
      { id: 'host_directive_queue', label: 'host/directive 队列', cardIds: [], count: this.pendingHostDirectives().length, status: this.pendingHostDirectives().length ? 'host_adjudicated' : 'empty' },
    ];
  }

  private directiveViews(): MatchDirectiveView[] {
    const directives = (this.modeState().masterDirectives as Array<Record<string, unknown>> | undefined) ?? [];
    // Legacy saves stored event notices even for hidden placements. The current
    // public placements now determine these informational notices.
    const applied = directives.flatMap((entry, index) => entry.directive === 'event_effect_host_review'
      ? [] : [classifyDirective({ id: `directive:${index + 1}`, ...entry }, true)]);
    const host = (this.state.abilityRuntime?.hostRequests ?? []).map((entry, index) => ({
      id: `host:${index + 1}`,
      controllerId: entry.controllerId,
      kind: 'host_adjudicated' as const,
      status: 'pending' as const,
      label: `${entry.sourceCardId}:${entry.abilityId}`,
      payload: entry as unknown as Record<string, unknown>,
    }));
    return [...applied, ...host].filter((entry) => entry.status === 'pending' || entry.id.startsWith('directive:'));
  }

  private projectCurrentEventPlacementsAndPeeks(viewerId: string): {
    currentEventPlacements: CurrentEventPlacementView[];
    peekedHiddenEvents?: PeekedHiddenEventView[];
  } {
    const state = this.state;
    const enabled = new Set(getEnabledLocations(state.map, state.locationConfig).map(row => row.id));
    const placeKnown = canViewFaceDownEvents(state, viewerId);
    const copies = new Map<string,number>();
    const next = (key: string) => {
      const value = (copies.get(key) ?? 0) + 1;
      copies.set(key,value);
      return key + ':' + value;
    };
    const peekedHiddenEvents: PeekedHiddenEventView[] = [];
    const currentEventPlacements = state.eventPlacements.flatMap((placement): CurrentEventPlacementView[] => {
      if (!enabled.has(placement.locationId)) return [];
      const locationId = placement.locationId;
      const definitionId = placement.eventCardId;
      const face = eventCardById.get(definitionId);
      const name = state.abilityRuntime?.pack.eventCatalog?.[definitionId]?.name ?? face?.name ?? definitionId;
      if (placement.visibility.scope !== 'public') {
        if (!placeKnown) return [];
        const hiddenKey = next('hidden-event:'+state.round.roundNumber+':'+locationId);
        peekedHiddenEvents.push({
          key: hiddenKey,
          locationId,
          definitionId,
          name,
          ...(face?.printedText ? { rulesText: face.printedText } : {}),
          ...(Number.isSafeInteger(placement.victoryPoints) ? { poolVp: effectiveBattleEventPoolVp(this.state,placement) } : {}),
        });
        // Even viewers with an explicit private peek permission receive only
        // the anonymous back in the ordinary board projection.
        return [{ key: hiddenKey, locationId, visibility: 'hidden' }];
      }
      const publicKey = placement.publicRevealId ?? next('visible-event:'+state.round.roundNumber+':'+locationId+':'+definitionId);
      return [{key:publicKey,locationId,visibility:'public',definitionId,name,
        ...(face?.printedText ? {rulesText:face.printedText} : {}),
        ...(Number.isSafeInteger(placement.victoryPoints) ? {poolVp:effectiveBattleEventPoolVp(this.state,placement)} : {}),
        ...(placement.colorTokenAttribute ? {colorTokenAttribute:placement.colorTokenAttribute} : {})}];
    });
    return {
      currentEventPlacements,
      ...(peekedHiddenEvents.length ? { peekedHiddenEvents } : {}),
    };
  }

  private publicEventNotices(): MatchDirectiveView[] {
    return this.state.eventPlacements.flatMap((placement, index) =>
      placement.visibility.scope === 'public' && eventHasHostAdjudicatedEffects(placement.eventCardId)
        ? [classifyDirective({
          id: `event-notice:${this.state.round.roundNumber}:${index}`,
          directive: 'event_effect_host_review',
          eventCardId: placement.eventCardId,
          locationId: placement.locationId,
          timing: 'on_event_placed_or_revealed',
          consumed: true,
        }, true)]
        : []);
  }

  private pendingHostDirectives(): MatchDirectiveView[] {
    return this.directiveViews().filter((directive) => directive.status === 'pending' && directive.kind === 'host_adjudicated');
  }

  private consumeAppliedDirectives(): void {
    const directives = (this.modeState().masterDirectives as Array<Record<string, unknown>> | undefined) ?? [];
    for (let index = this.consumedDirectiveCount; index < directives.length; index++) {
      this.record('directive_recorded', String(directives[index]!.directive ?? 'directive'), directives[index]);
    }
    this.consumedDirectiveCount = directives.length;
  }

  private priorityPlayer() {
    return this.state.players.find((player) => player.seat === this.state.round.prioritySeat && player.status === 'active');
  }

  private isHumanPlayer(playerId: string): boolean {
    return this.humanPlayerIds.includes(playerId);
  }

  private readIliyaHeavensCupOutcome(): IliyaHeavensCupOutcome | undefined {
    const state = this.state;
    const round = state.round.roundNumber;
    const situation = 'situation.heavens_cup';
    if (state.currentSituationCardId !== situation || !this.logs.some(row =>
      row.type === 'situation_applied' && row.round === round && row.message === situation)) return undefined;
    const r = state.abilityRuntime;
    const iliya = state.players.find(p => p.masterCardId === 'master.iliya' && p.status === 'active');
    if (!r || !iliya) return undefined;
    const id = 'master.iliya.skill.ascension';
    const src = state.cards.find(c => c.instanceId === 'master-ascension:' + iliya.id + ':' + id &&
      c.definitionId === id && c.ownerPlayerId === iliya.id && c.controllerPlayerId === iliya.id &&
      c.zone === 'skill' && c.visibility.scope === 'public' && !!c.generatedBy);
    const def = r.pack.cards[id];
    if (!src || !def || !('ownerId' in def) || def.ownerId !== 'master.iliya' || def.initialPlacement !== 'outside_game' ||
        !def.abilities.some(a => a.id === 'iliya.third-magic.heavens-cup' && a.kind === 'passive' &&
          a.activation.trigger === 'while_active' && a.execution.mode === 'automatic') ||
        r.cardState[src.instanceId]?.faceDown === true || r.cardState[src.instanceId]?.revealedByFaceUpPlay !== true) return undefined;
    const grant = state.cards.find(c => c.instanceId === src.generatedBy && c.definitionId === 'servant.shakespeare.skill.sc-shakespeare-2');
    const thirdMagic = def.abilities.find(a => a.id === 'iliya.third-magic' && a.kind === 'forced_trigger' &&
      a.activation.trigger === 'after_master_ascension_unlocked' && a.execution.mode === 'automatic' &&
      a.limit.type === 'per_game' && a.limit.scope === 'this_card' && a.limit.uses === 1);
    if (!grant || !thirdMagic || r.abilityUsage[src.instanceId + ':' + thirdMagic.id] !== 1) return undefined;
    const grants = r.events.flatMap((entry,index) => entry.type === 'card_created' && entry.cardInstanceId === src.instanceId
      ? [index] : []);
    const created = grants.length === 1 ? r.events[grants[0]!] : undefined;
    if (!created || created.playerId !== iliya.id || created.sourceCardId !== grant.instanceId ||
        created.abilityId !== 'sc-shakespeare-2.role-reversal' || created.toZone !== 'skill' || created.movedCount !== 1) return undefined;
    // Public grant is not activation. The native once-only automatic Third Magic
    // program emits one ordered effect receipt per clause after creation. Legacy
    // reveal receipts were incidental to the old private grant; identical private
    // removal receipts have no separate effect ID and are witnessed by ordered
    // history positions plus the per-game execution ledger.
    const completed = r.events.flatMap((entry,index) => entry.type === 'effect_resolved' &&
      entry.sourceCardId === src.instanceId && entry.abilityId === thirdMagic.id ? [{entry,index}] : []);
    if (completed.length !== thirdMagic.effects.length || completed.some(({entry,index},position) =>
        index <= grants[0]! || entry.playerId !== iliya.id ||
        entry.visibility !== (thirdMagic.effects[position]?.type === 'move_card' ? iliya.id : undefined))) return undefined;
    const winnerPlayerIds = state.players.filter(p => p.status === 'active').sort((a,b) => a.seat-b.seat).map(p => p.id);
    return { kind:'co_winners', reason:'iliya_heavens_cup', round, winnerPlayerIds };
  }

  private completeIliyaHeavensCup(): boolean {
    if (this.standardOutcome()?.reason !== 'iliya_heavens_cup') return false;
    const iliyaId = this.state.players.find(p => p.masterCardId === 'master.iliya' && p.status === 'active')?.id;
    if (iliyaId) {
      recordMasterAscensionUsage(
        this.state,
        `master-ascension:${iliyaId}:master.iliya.skill.ascension`,
        iliyaId,
        'iliya.third-magic.heavens-cup',
      );
      this.flushCardMovementVisuals(this.state);
    }
    delete modeStateOf(this.state).roundOpening;
    this.stopReason = 'match_complete';
    this.ensureFinalScoring();
    return true;
  }

  private standardOutcome(): MatchClientState['outcome'] {
    const base = this.baseStandardOutcome();
    if (!base || base.kind === 'grail_overflow' || base.reason === 'lionking_rhongomyniad') return base;
    const original = base.kind === 'co_winners' ? base.winnerPlayerIds : [base.winnerPlayerId];
    const winnerPlayerIds = fouSharedWinners(this.state,original);
    if (winnerPlayerIds.length === original.length) return base;
    if (base.kind === 'co_winners') return {...base,winnerPlayerIds};
    return {kind:'co_winners',reason:'fou_shared_victory',round:base.round,winnerPlayerIds};
  }

  private baseStandardOutcome(): MatchClientState['outcome'] {
    const morgan = readMorganIdealOutcome(this.state);
    if (morgan) return morgan;
    const saber = readSaberExcaliburVictory(this.state);
    if (saber) return {kind:'winner', round:11, reason:'saber_excalibur', winnerPlayerId:saber.playerId, tiedTopPlayerIds:[saber.playerId]};
    const lionking = readLionKingRhongomyniadVictory(this.state);
    if (lionking) return { kind: 'winner', round: lionking.round, reason: 'lionking_rhongomyniad', winnerPlayerId: lionking.playerId, tiedTopPlayerIds: [lionking.playerId] };
    const cup = this.readIliyaHeavensCupOutcome();
    if (cup) return cup;
    const receipt = this.logs.find(entry => entry.type === 'standard_round_end_resolved' && entry.round === 11);
    return receipt?.payload?.outcome ? structuredClone(receipt.payload.outcome) as MatchClientState['outcome'] : undefined;
  }

  private submitRoundEndHandDiscard(playerId: string, command: AbilityCommand): DispatchResult {
    const reject=(code:string):DispatchResult=>({ok:false,view:this.projectAbilityView(playerId),events:[],calculations:[],
      rejection:{code,message:'That mandatory hand discard is unavailable'}});
    if (command?.type !== 'choose_target') return reject('illegal_decision');
    const next = (this.doIncremental ? cloneDoExecutionState(this.state,true) : undefined) ?? structuredClone(this.state);
    const prior=this.state, logStart=this.logs.length, eventStart=prior.abilityRuntime!.events.length;
    try {
      if (!commitRoundEndHandDiscard(next,playerId,command.decisionId,command.selectedIds)) return reject('illegal_target');
      this.state=next;
      this.record('round_end_hand_limit_discarded','round end: hand limit discard',{playerId,count:command.selectedIds.length});
      this.finalizeStandardRoundEnd();
    } catch {
      this.state=prior;
      this.logs.length=logStart;
      return reject('resolution_failed');
    }
    this.checkpoint('round end: hand limit discard');
    return {ok:true,view:this.projectAbilityView(playerId),
      events:this.withoutPrivateVisualReceipts(this.state.abilityRuntime!.events.slice(eventStart)),calculations:[]};
  }

  private submitFouRescue(playerId: string, command: AbilityCommand): DispatchResult {
    const reject = (code:string): DispatchResult => ({ok:false,view:this.projectAbilityView(playerId),
      rejection:{code,message:'That private elimination rescue choice is unavailable'},events:[],calculations:[]});
    if (command?.type !== 'choose_target') return reject('illegal_decision');
    const next = (this.doIncremental ? cloneDoExecutionState(this.state, true) : undefined) ?? structuredClone(this.state);
    if (!commitFouRescueChoice(next,playerId,command.decisionId,command.selectedIds)) return reject('illegal_target');
    const prior = this.state, logStart = this.logs.length, eventStart = prior.abilityRuntime!.events.length;
    this.state = next;
    try {
      this.finalizeStandardRoundEnd(true);
    } catch {
      this.state = prior;
      this.logs.length = logStart;
      return reject('resolution_failed');
    }
    this.checkpoint('round end: elimination response');
    return {ok:true,view:this.projectAbilityView(playerId),
      events:this.withoutPrivateVisualReceipts(this.state.abilityRuntime!.events.slice(eventStart)).filter(e=>e.type !== 'fou_elimination_rescue_declined'),
      calculations:[]};
  }

  private finalizeStandardRoundEnd(resumeFouRescue = false): void {
    const runtime = this.state.abilityRuntime;
    if (this.state.round.activePhase !== 'round_end' || runtime?.pendingDecision || runtime?.responseWindows.length ||
      runtime?.hostRequests.length || runtime?.pendingPostBattleEvents?.length) return;
    const round = this.state.round.roundNumber;
    if (this.logs.some(entry => entry.type === 'standard_round_end_resolved' && entry.round === round)) return;
    // No new forced discards. Already-issued legacy signed choices are handled above by the pending-decision gate.
    const hasDedicatedLostbeltRules = LOSTBELT_EVENT_IDS.every(id => eventCardById.has(id) &&
      runtime?.pack.eventCatalog?.[id] && runtime?.pack.eventRules?.[id]);
    const oliveReplacement = resumeFouRescue || !hasDedicatedLostbeltRules ? undefined :
      settleOlgaRoundEightReplacement(this.state,situationById,climaxSituations.map(row=>row.id));
    if (oliveReplacement) this.state.lostbeltEventPile = createLostbeltEventPile();
    if (oliveReplacement) this.record('olive_branch_identity_replaced', '奥尔加玛丽：异星神', {
      playerId:oliveReplacement.playerId, previousCardId:oliveReplacement.previousCardId,
      newCardId:oliveReplacement.newCardId, expansionSituationIds:oliveReplacement.expansionSituationIds,
    });
    const miyama = this.logs.filter(entry => entry.type === 'battle_resolved' && entry.round === round && entry.message === 'miyama_town').slice(-1)[0];
    const winners = (miyama?.payload?.winnerPlayerIds ?? []) as string[];
    if (!resumeFouRescue) {
      if (runtime) {
        closeParticipantEffectDefeatEpoch(this.state,'round_end');
        delete runtime.effectDefeats;
        delete runtime.creationDestructionNobleUsers;
        delete runtime.creationDestructionOutcome;
      }
      if (runtime) removeConsumedDefinitionSetRelocationSources(this.state);
      expireTemporaryServantConcealment(this.state);
      dissolveTemporaryAttacks(this.state);
    }
    const standard = withStartingAlienElimination(this.state, resolveStandardRoundEnd(this.state.players, round, winners));
    // Normal cleanup has moved this round's situation to the discard pile. Require
    // the matching same-round cleanup record, not a previous round's discard.
    const situationDiscards = this.state.situationDiscardPile;
    const discardedSituation = round === 11 && situationDiscards ? situationDiscards[situationDiscards.length - 1] : undefined;
    const cleanedSituation = discardedSituation && this.logs.some(entry => entry.type === 'round_cards_discarded' &&
      entry.round === round && entry.payload?.situation === discardedSituation) ? discardedSituation : undefined;
    const fantasyTree = fantasyTreeWinnerEvidence(this.state, cleanedSituation);
    const outcome: MatchClientState['outcome'] = fantasyTree
      ? { kind: 'winner', round: 11, reason: 'alien_fantasy_tree',
          winnerPlayerId: fantasyTree.winnerPlayerId, tiedTopPlayerIds: [fantasyTree.winnerPlayerId] }
      : standard.outcome;
    const result = outcome ? { ...standard, outcome } : standard;
    if (!resumeFouRescue && result.eliminatedPlayerIds.length && stageFouRescue(this.state)) return;
    const rescuedPlayerId = fouRescuedPlayerId(this.state,result.eliminatedPlayerIds);
    const eventStart=runtime?.events.length ?? 0;
    const removedOliveBranch = result.eliminatedPlayerIds.filter(id=>settleOliveEliminationSubstitution(this.state,id));
    const eliminatedPlayerIds = settleShirouAvalon(this.state,
      result.eliminatedPlayerIds.filter(id=>id!==rescuedPlayerId&&!removedOliveBranch.includes(id)));
    const eliminated:AutomaticReceipt[]=[];
    for (const player of this.state.players) if (eliminatedPlayerIds.includes(player.id) && player.status!=='eliminated') {
      const before=player.status;
      player.status = 'eliminated';
      eliminated.push(automaticReceipt('elimination',{kind:'rule',id:'round_end.elimination'},player.id,
        {kind:'elimination',before,after:player.status}));
    }
    returnBattleLoserSkillsOnElimination(this.state,eliminatedPlayerIds);
    for (const eliminatedId of eliminatedPlayerIds) {
      processAbilityEvent(this.state, {
        id: `player-eliminated:${round}:${eliminatedId}`,
        type: 'on_engaged_opponent_eliminated',
        playerId: eliminatedId,
      });
      processAbilityEvent(this.state, {
        id: `any-player-eliminated:${round}:${eliminatedId}`,
        type: 'on_any_player_defeated_or_eliminated',
        playerId: eliminatedId,
      });
    }
    if (rescuedPlayerId) settleFouRescue(this.state,result.eliminatedPlayerIds);
    settleRaniEliminationBatch(this.state,result.eliminatedPlayerIds,eliminatedPlayerIds,(actor,amount,sourceCardId,abilityId,triggerEventId)=>{
      const owner=this.state.players.find(p=>p.id===actor)!;
      commitObservedAbilityVictoryPoints(this.state,{playerId:actor,controllerId:actor,after:owner.vp+amount,requestedDelta:amount,emitZero:true,sourceCardId,abilityId,triggerEventId});
    });
    this.publishAutomaticEvents(this.state,'elimination',eventStart);
    const raniRoundFourRequired=round===4&&!result.outcome&&!!raniAstrologySource(this.state);
    this.record('standard_round_end_resolved', `standard-end:${round}`, {...result,eliminatedPlayerIds,...(raniAstrologySource(this.state,false)?{raniPlannedEliminationIds:result.eliminatedPlayerIds,...(round===4?{raniRoundFourPredictionRequired:raniRoundFourRequired}:{})}:{}),automaticReceipts:eliminated});
    if(raniRoundFourRequired) beginRaniPredictions(this.state,'rani-round-four:'+round,'round-four');
    if (runtime) runtime.revision++;
    if (result.outcome) this.ensureFinalScoring();
  }

  private ensureFinalScoring(): void {
    const outcome = this.standardOutcome();
    if (!outcome || this.logs.some(entry => entry.type === 'final_scoring')) return;
    this.record('final_scoring', outcome.reason === 'iliya_heavens_cup' ? '天之杯：未淘汰玩家共同获胜' : 'match_end',
      { outcome, ranking: this.finalRanking() });
    this.checkpoint('match end');
  }

  private finalRanking(): MatchClientState['finalRanking'] {
    const outcome = this.standardOutcome();
    if (outcome?.kind === 'co_winners') {
      const winners = new Set(outcome.winnerPlayerIds);
      const others = this.state.players.filter(p => !winners.has(p.id));
      return [...this.state.players].sort((a,b) => Number(winners.has(b.id))-Number(winners.has(a.id)) || b.vp-a.vp || a.seat-b.seat)
        .map(p => ({playerId:p.id,seat:p.seat,vp:p.vp,rank:winners.has(p.id)?1:1+winners.size+others.filter(o => o.vp>p.vp).length}));
    }
    const winner = outcome?.kind === 'winner' && (outcome.reason === 'morgan_ideal' || outcome.reason === 'saber_excalibur' || outcome.reason === 'alien_fantasy_tree' || outcome.reason === 'lionking_rhongomyniad')
      ? outcome.winnerPlayerId : undefined;
    const ordered = [...this.state.players].sort((a,b) => Number(b.id === winner) - Number(a.id === winner) || b.vp-a.vp);
    return ordered.map(p => ({playerId:p.id,seat:p.seat,vp:p.vp,
      rank:p.id === winner ? 1 : 1+ordered.filter(other=>other.id === winner || other.vp>p.vp).length}));
  }

  private roundSeatOrder() {
    return orderedRoundPlayers(this.state);
  }

  private advanceToNextActiveSeat(): boolean {
    const order=orderedRoundPlayers(this.state,true);
    const current=order.findIndex(p=>p.seat===this.state.round.prioritySeat);
    const next=order.slice(current+1).find(p=>p.status==='active');
    if (!next) return false;
    this.state.round.prioritySeat = next.seat;
    if (this.state.round.activePhase==='battle') this.resolveAutomatic(this.state,'battle',()=>settleReturnSilenceAtOwnerSeat(this.state));
    this.record('priority_changed', `priority seat ${next.seat}`);
    if(juliusPendingDeployment(this.state,next.id))this.settleJuliusUnavailability();
    else if (this.state.round.activePhase === 'action') {
      this.resolveAutomatic(this.state,'action',()=>processAbilityEvent(this.state, { id: nativeRoundAttemptEventId(this.state,'action-turn-start',next.id), type: 'on_controller_action_turn_start', playerId: next.id }));
    }
    return true;
  }

  private pause(reason: MatchPauseReason): MatchPauseReason {
    if (!tezcatS2Mode(this.state)) this.flushCardMovementVisuals(this.state);
    const last = this.logs[this.logs.length - 1];
    // Authenticated restore may recheck an already-paused boundary without
    // advancing it. Keep the existing pause and the bounded history window.
    const unchangedHumanPause = reason === 'human_input' &&
      last?.type === 'paused' && last.message === reason &&
      last.round === this.state.round.roundNumber && last.phase === this.state.round.activePhase;
    this.stopReason = reason;
    if (!unchangedHumanPause) this.record('paused', reason);
    return reason;
  }

  private record(type: string, message: string, payload?: Record<string, unknown>, state = this.state): void {
    const entry: MatchSessionLogEntry = {
      id: `log:${this.logs.length + 1}`,
      round: state?.round.roundNumber ?? 1,
      phase: state?.round.activePhase ?? 'action',
      type,
      message,
      ...(payload ? { payload } : {}),
    };
    this.logs.push(entry);
    if (this.doOptionalAi) trackDoOptionalAi(this.doOptionalAi, entry);
  }

  private sharedReplayPack(pack: ReplayPack, json?: string): ReplayPack {
    if (json === undefined && this.lastReplayPack && deepEqualJsonValue(pack, this.lastReplayPack.pack)) {
      return this.lastReplayPack.pack;
    }
    const resolvedJson = json ?? JSON.stringify(pack);
    if (this.lastReplayPack?.json !== resolvedJson) {
      // This is a detached immutable history copy, never the live Runtime pack.
      this.lastReplayPack = { json: resolvedJson, pack: freezeReplayJson(JSON.parse(resolvedJson) as ReplayPack) };
    }
    return this.lastReplayPack.pack;
  }

  /** Own copies of validated history, sharing only byte-identical immutable pack definitions. */
  installRestoredReplaySnapshots(snapshots: readonly MatchReplayStateSnapshot[]): void {
    this.replaySnapshots = snapshots.map(snapshot => {
      const pack = snapshot.state.abilityRuntime?.pack;
      if (this.restorePackKind !== 'production_executable' || !pack) return structuredClone(snapshot);
      const owned = structuredClone({ ...snapshot, state: withReplayPack(snapshot.state, null) });
      owned.state.abilityRuntime!.pack = this.sharedReplayPack(pack);
      return owned;
    });
  }

  private checkpoint(label: string, state = this.state): void {
    if (tezcatS2Mode(state)) return;
    this.flushCardMovementVisuals(state);
    if (!this.replayCaptureEnabled) return;
    const revision = state.abilityRuntime?.revision ?? 0;
    const checkpoint = {
      id: `checkpoint:${this.replay.length + 1}`,
      round: state.round.roundNumber,
      phase: state.round.activePhase,
      revision,
      label,
    };
    this.replay.push(checkpoint);
    if (this.doIncremental) {
      if (!this.doFrames) throw new Error('Durable checkpoint requires an isolated candidate');
      this.doFrames.push({ checkpoint, hot: this.createDoHot(checkpoint.id, state) });
      return;
    }
    if (this.offlineReplaySnapshots === 'none') return;
    this.visualEventSeqByCheckpoint.set(checkpoint.id, this.visualEventSeq);
    // Checkpoints persist JSON data. Build independent snapshots from those exact wire
    // bytes instead of cloning the entire graph and then serializing it again.
    // Keep the v1 wire shape and signed bytes intact. Only the in-memory pack
    // inside historical snapshots is shared, and only by exact serialized equality.
    const livePack = state.abilityRuntime?.pack;
    let stateJson: string;
    let stateSnapshot: GameState;
    if (this.restorePackKind === 'production_executable' && livePack && state.abilityRuntime) {
      // Reuse the last immutable pack JSON when structurally identical, avoiding repeated 600 KB JSON.stringify.
      const reuseLastPack = this.lastReplayPack !== undefined && deepEqualJsonValue(livePack, this.lastReplayPack.pack);
      const packJson = reuseLastPack ? this.lastReplayPack!.json : JSON.stringify(livePack);
      const compactStateJson = JSON.stringify(withReplayPack(state, null));
      stateSnapshot = JSON.parse(compactStateJson) as GameState;
      stateSnapshot.abilityRuntime!.pack = reuseLastPack ? this.lastReplayPack!.pack : this.sharedReplayPack(livePack, packJson);
      stateJson = serializeStateWithPackJson(state, livePack, packJson);
    } else {
      stateJson = JSON.stringify(state);
      stateSnapshot = JSON.parse(stateJson) as GameState;
    }
    const logsJson = JSON.stringify(this.logs);
    const battleHistoryJson = JSON.stringify(this.battleHistory);
    const replaySnapshotBase: MatchReplayStateSnapshot = {
      checkpointId: checkpoint.id,
      state: stateSnapshot,
      ...persistedOpponentCloseToOneAuthorityField(state, this.persistenceSecret, this.persistenceScope, checkpoint.id),
      ...persistedBattlefieldAttackOfferField(state, this.persistenceSecret, this.persistenceScope, checkpoint.id),
      ...persistedBattleCloseDrawPlayField(state, this.persistenceSecret, this.persistenceScope, checkpoint.id),
      logs: JSON.parse(logsJson) as MatchSessionLogEntry[],
      battleHistory: JSON.parse(battleHistoryJson) as GameState['battleResults'],
      consumedDirectiveCount: this.consumedDirectiveCount,
      ...(this.stopReason ? { stopReason: this.stopReason } : {}),
      ...(this.rejection ? { rejection: structuredClone(this.rejection) } : {}),
    };
    // These fragments belong only to this already-cloned checkpoint. The authority
    // payload and full replay snapshot share the same large values, but keep distinct hashes.
    const fragments = new Map<unknown, string>([
      [replaySnapshotBase.state, stateJson],
      [replaySnapshotBase.logs, logsJson],
      [replaySnapshotBase.battleHistory, battleHistoryJson],
    ]);
    const serializeCheckpointObject = (value: object) => '{' + Object.entries(value).flatMap(([key, child]) => {
      const encoded = fragments.get(child) ?? JSON.stringify(child);
      return encoded === undefined ? [] : [JSON.stringify(key) + ':' + encoded];
    }).join(',') + '}';
    const authorityPayload = replayDeferredAuthorityPayload(replaySnapshotBase);
    const replaySnapshot: MatchReplayStateSnapshot = {
      ...replaySnapshotBase,
      ...persistDeferredRuntimeStateSeal(
        authorityPayload,
        this.persistenceSecret,
        this.persistenceScope,
        checkpoint.id,
        serializeCheckpointObject(authorityPayload as object),
      ),
    };
    this.replaySnapshots.push(replaySnapshot);
    rememberOpponentCloseToOneTrustedReplayCheckpoint(
      this.persistenceScope,
      checkpoint.id,
      replayCheckpointDigest(replaySnapshot, serializeCheckpointObject(replaySnapshot)),
      replaySnapshot.opponentCloseToOneServerAuthority,
    );
    pruneOpponentCloseToOneTrustedReplayTransactions(
      this.persistenceScope,
      this.replaySnapshots.map((candidate) => candidate.checkpointId),
    );
  }

  private modeState(): Record<string, unknown> {
    const state = this.state as unknown as { modeState?: Record<string, unknown> };
    state.modeState ??= {};
    return state.modeState;
  }
}

export function createMatchSession(config?: MatchSessionConfig): MatchSession {
  return new MatchSession(config);
}

export function restoreMatchSession(
  snapshot: MatchSessionSnapshot,
  config: Pick<MatchSessionConfig, 'persistenceSecret' | 'persistenceScope' | 'restorePackKind'> = {},
  reconcileReplayTrust = true,
  inputSource: MatchSnapshotInputSource = 'in_process',
  environment?: 'local_offline',
): MatchSession {
  if (snapshot.version !== 1) throw new Error(`Unsupported MatchSession snapshot version: ${snapshot.version}`);
  const offlineReplay = snapshot.offlineReplaySnapshots === 'none';
  if (snapshot.offlineReplaySnapshots !== undefined && !offlineReplay) {
    throw new Error('Invalid offline replay snapshot mode');
  }
  const restorePackKind = config.restorePackKind ?? 'production_executable';
  const packMemo: RestorePackMemo | undefined =
    inputSource === 'parsed_http_json' && restorePackKind === 'production_executable' ? {} : undefined;
  if (offlineReplay) {
    if (!Array.isArray(snapshot.replay) || !snapshot.replay.every(isRestoreReplayEntry) ||
        !Array.isArray(snapshot.replaySnapshots) || snapshot.replaySnapshots.length !== 0) {
      throw new Error('Invalid offline replay metadata container');
    }
  } else if (!hasCoherentReplayRestoreEnvelope(snapshot.replay, snapshot.replaySnapshots, restorePackKind, packMemo)) {
    throw new Error('Invalid FB2-49 replay snapshot container');
  }
  if (!isRestoreGameState(snapshot.state, restorePackKind, packMemo, true)) throw new Error('Invalid MatchSession state container');
  if (!Array.isArray(snapshot.logs) || !snapshot.logs.every(isRestoreLogEntry) ||
      !Array.isArray(snapshot.battleHistory) || !snapshot.battleHistory.every((entry) => isRestoreBattleResult(entry)) ||
      typeof snapshot.seed !== 'number' || !Number.isFinite(snapshot.seed) || typeof snapshot.humanPlayerId !== 'string' ||
      !isRestoreStringArray(snapshot.humanPlayerIds) || new Set(snapshot.humanPlayerIds).size !== snapshot.humanPlayerIds.length ||
      !snapshot.humanPlayerIds.includes(snapshot.humanPlayerId) ||
      !snapshot.humanPlayerIds.every((playerId) => snapshot.state.players.some((player) => player.id === playerId)) ||
      !Number.isSafeInteger(snapshot.maxActionsPerPlayer) || snapshot.maxActionsPerPlayer < 1 ||
      (snapshot.stopReason !== undefined && (typeof snapshot.stopReason !== 'string' || !validPauseReasons.has(snapshot.stopReason))) ||
      (snapshot.rejection !== undefined && !isRestoreRejection(snapshot.rejection)) ||
      (snapshot.safeUndoCheckpoint !== undefined &&
        (!isRestoreSafeUndoCheckpointMeta(snapshot.safeUndoCheckpoint) ||
          !isRestoreGameState(snapshot.safeUndoCheckpoint.state, restorePackKind, packMemo, true))) ||
      !isRestoreDeferredBattleProvenance(snapshot.state, snapshot.battleHistory, snapshot.logs)) {
    throw new Error('Invalid MatchSession snapshot container');
  }
  if(!validRaniSessionHistory(snapshot.state,snapshot.logs,shuffle(nonClimaxSituations.map(s=>s.id),snapshot.seed^0x51545541).slice(0,2)))throw new Error('Invalid native Rani settlement or setup history');
  const trustedDeferredContext = snapshot.deferredRuntimeStateSeal
    ? trustedDeferredRestoreContextByMac.get(snapshot.deferredRuntimeStateSeal.mac)
    : undefined;
  const persistenceSecret = config.persistenceSecret ?? trustedDeferredContext?.persistenceSecret ?? resolveOpponentCloseToOnePersistenceSecret();
  const persistenceScope = config.persistenceScope ?? trustedDeferredContext?.persistenceScope ?? createOpponentCloseToOnePersistenceScope();
  const candidateState = structuredClone(snapshot.state);
  if (!restoreOpponentCloseToOneServerAuthority(
    candidateState,
    snapshot.opponentCloseToOneServerAuthority,
    persistenceSecret,
    persistenceScope,
  )) throw new Error('Invalid or missing FB2-49 persisted authority');
  if (!isCanonicalOpponentCloseToOneQueueForRestore(candidateState)) throw new Error('Invalid FB2-49 persisted legal close plan');
  if (!restoreBattlefieldAttackOfferField(candidateState, snapshot.battlefieldAttackOfferServerAuthority,
    persistenceSecret, persistenceScope)) throw new Error('Invalid or missing battlefield attack-offer persisted authority');
  if (!restoreBattleCloseDrawPlayField(candidateState, snapshot.battleCloseDrawPlayServerAuthority,
    persistenceSecret, persistenceScope)) throw new Error('Invalid or missing battle close/draw/play persisted authority');
  const replayCheckpointIds = snapshot.replaySnapshots.map((entry) => entry.checkpointId);
  let lastRestorePack: unknown;
  let lastRestorePackJson: string | undefined;
  const replayAuthorityDigests = new Array<string>(snapshot.replaySnapshots.length);
  const replayEntries: OpponentCloseToOneReplayManifestEntry[] = snapshot.replaySnapshots.map((entry, index) => {
    const pack = entry.state.abilityRuntime?.pack;
    let stateJson: string;
    if (pack !== undefined && entry.state.abilityRuntime) {
      if (lastRestorePack !== undefined && lastRestorePackJson !== undefined && deepEqualJsonValue(pack, lastRestorePack)) {
        stateJson = serializeStateWithPackJson(entry.state, pack, lastRestorePackJson);
      } else {
        const packJson = JSON.stringify(pack);
        lastRestorePack = pack;
        lastRestorePackJson = packJson;
        stateJson = serializeStateWithPackJson(entry.state, pack, packJson);
      }
    } else {
      stateJson = JSON.stringify(entry.state);
    }
    const logsJson = JSON.stringify(entry.logs);
    const battleHistoryJson = JSON.stringify(entry.battleHistory);
    const fragments = new Map<unknown, string>([
      [entry.state, stateJson],
      [entry.logs, logsJson],
      [entry.battleHistory, battleHistoryJson],
    ]);
    const authorityPayload = replayDeferredAuthorityPayload(entry);
    replayAuthorityDigests[index] = sha256Hex(serializeObjectWithFragments(authorityPayload as object, fragments));
    return {
      checkpointId: entry.checkpointId,
      checkpointDigest: replayCheckpointDigest(entry, serializeObjectWithFragments(entry, fragments)),
    };
  });
  if (!offlineReplay) {
    const suppliedReplayManifest = snapshot.opponentCloseToOneReplayManifest !== undefined;
    const omittedTrustedSensitiveReplay = hasOpponentCloseToOneOmittedTrustedReplayAuthority(persistenceScope, replayCheckpointIds);
    if (!suppliedReplayManifest && omittedTrustedSensitiveReplay &&
        !verifyOpponentCloseToOneTrustedReplayLineage(persistenceScope, candidateState, replayEntries)) {
      throw new Error('Invalid FB2-49 replay checkpoint lineage');
    }
    if (!suppliedReplayManifest && !verifyOpponentCloseToOneTrustedReplayCheckpoints(persistenceScope, replayEntries)) {
      throw new Error('Invalid FB2-49 replay checkpoint lineage');
    }
    const replaySensitive = suppliedReplayManifest || hasOpponentCloseToOneReplayAuthority(
      snapshot.opponentCloseToOneServerAuthority,
      snapshot.replaySnapshots,
    ) || hasOpponentCloseToOneTrustedReplayAuthority(persistenceScope, replayCheckpointIds);
    if (replaySensitive && !verifyOpponentCloseToOneReplayManifest(
      candidateState,
      replayEntries,
      snapshot.opponentCloseToOneReplayManifest,
      persistenceSecret,
      persistenceScope,
    )) throw new Error('Invalid or missing FB2-49 replay manifest');
  }
  // Preserve the dedicated FB2-49 restore error precedence above, then enforce the generic
  // host-owned state binding for every current/replay state, including snapshots that try to
  // downgrade by deleting both a continuation and its seal.
  if (!verifyDeferredRuntimeStateSeal(
    currentDeferredAuthorityPayload(snapshot),
    snapshot.deferredRuntimeStateSeal,
    persistenceSecret,
    persistenceScope,
  )) {
    throw new Error('Invalid or missing deferred runtime state authority');
  }
  const currentOffer = candidateState.abilityRuntime?.pendingDecision;
  if (currentOffer && isMordredHelmOffer(currentOffer) && !isOwnedMordredHelmOffer(candidateState,currentOffer))
    throw new Error('Invalid authenticated Mordred helm offer');
  if (!snapshot.replaySnapshots.every((entry, index) => verifyDeferredRuntimeStateSeal(
    replayDeferredAuthorityPayload(entry),
    entry.deferredRuntimeStateSeal,
    persistenceSecret,
    persistenceScope,
    entry.checkpointId,
    replayAuthorityDigests[index],
  ))) throw new Error('Invalid or missing replay deferred runtime state authority');
  if (snapshot.replaySnapshots.some(entry => !restoreBattlefieldAttackOfferField(entry.state,
    entry.battlefieldAttackOfferServerAuthority, persistenceSecret, persistenceScope, entry.checkpointId))) {
    throw new Error('Invalid or missing replay battlefield attack-offer persisted authority');
  }
  if (snapshot.replaySnapshots.some(entry => !restoreBattleCloseDrawPlayField(entry.state,
    entry.battleCloseDrawPlayServerAuthority, persistenceSecret, persistenceScope, entry.checkpointId))) {
    throw new Error('Invalid or missing replay battle close/draw/play persisted authority');
  }
  // Pool and AI settings come from the same signed opening log.
  const opening=snapshot.logs.find(entry=>entry.type==='session_start')?.payload;
  const chosenPool=opening?.eventPoolId;
  const eventPoolId=validateMatchEventPoolId(chosenPool === undefined ? LEGACY_IMPLICIT_EVENT_POOL_ID : chosenPool);
  const soloAiSeatConfigs=opening?.soloAiSeatConfigs;
  const latestAiToggle=[...snapshot.logs].reverse().find(entry=>entry.type==='solo_ai_host_skip_changed')?.payload?.enabled;
  const session = new MatchSession({
    seed: snapshot.seed, eventPoolId,
    localHabits: environment === 'local_offline',
    ...(soloAiSeatConfigs !== undefined ? {aiSeatConfigs:soloAiSeatConfigs as Record<string,AiSeatConfig>,autoSkipAiHostDirectives:typeof latestAiToggle==='boolean' ? latestAiToggle : opening?.soloAiSkipHost===true,manualAiSteps:opening?.soloAiManual===true} : {}),
    humanPlayerId: snapshot.humanPlayerId,
    humanPlayerIds: snapshot.humanPlayerIds ?? [snapshot.humanPlayerId],
    maxActionsPerPlayer: snapshot.maxActionsPerPlayer,
    persistenceSecret,
    persistenceScope,
    restorePackKind,
    ...(offlineReplay ? { offlineReplaySnapshots: 'none' as const } : {}),
  }, false);
  degradeStaleRestoredResponseWindows(candidateState);
  session.installRestoredState(candidateState);
  if (!actionTurnProgress(candidateState, session.humanPlayerId)) {
    if (candidateState.round.activePhase === 'action') throw new Error('Legacy action snapshot has no action-turn continuation; restore a preparation or advance checkpoint');
    initializeActionTurns(candidateState);
  }
  session.logs = structuredClone(snapshot.logs);
  session.installRestoredSafeUndoMetadata(session.logs, snapshot.safeUndoCheckpoint);
  session.replay = structuredClone(snapshot.replay);
  session.installRestoredReplaySnapshots(snapshot.replaySnapshots);
  session.battleHistory = structuredClone(snapshot.battleHistory);
  session.stopReason = snapshot.stopReason;
  session.rejection = snapshot.rejection ? structuredClone(snapshot.rejection) : undefined;
  if (reconcileReplayTrust) session.reconcileReplayPersistenceTrust();
  return session;
}

export const restoreSession = restoreMatchSession;

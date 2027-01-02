import {TOHNO_EFFECT,isTohnoCandidate,isTohnoAbility} from './shiki-tohno-contract';
import {KADOC_EFFECT,isKadocCandidate,isKadocAbility} from './kadoc-contract';
import {RANI_MARKER,isRaniNativeMarker} from './rani-contract';
import { BABYLON_PAYMENT } from './pre-stage-payment-contract';
import { ARCUEID_EFFECT,ARCUEID_REQUIREMENT,isArcueidCandidate,isArcueidAbility } from './arcueid-contract';
import { KARIYA_EFFECTS,isKariyaCandidate,isKariyaAbility } from "./kariya-contract";
import { REINES_EFFECTS, isReinesAbility, isReinesCandidate } from "./reines-contract";
import { SHIKI_CONTRACTS, isShikiAbilityId, isShikiEffectType, isShikiAbility } from "./shiki-nanaya-contract";
import { MEAL_EFFECTS } from "./shirou-meal-contract";
import {ASC_SOURCE,ASC_MARKER_EFFECT,isShishigouAscensionMarker,isShishigouReferenceAbility,COLD_SOURCE,COLD_EFFECT,COLD_REVEAL_EFFECT,isColdStorageAbility} from './shishigou-cold-storage';
import {JULIUS_AGING_EFFECT,isJuliusAgingCandidate,isJuliusAgingAbility} from './julius-aging-contract';
import {JULIUS_DELAY_EFFECT,isJuliusDelayCandidate,isJuliusDelayAbility,JULIUS_STEALTH_CARD,JULIUS_ASCENSION,JULIUS_STEALTH_EFFECT,JULIUS_WORKSHOP_EFFECT,isJuliusPassiveCandidate,isJuliusStealthAbility,isJuliusWorkshopAbility} from './julius-stealth-contract';
import { KIREI_EXECUTOR_CONDITION, KIREI_SUPERVISOR_CONDITION, KIREI_RECON_EFFECT, KIREI_SUPERVISOR, KIREI_ASCENSION, KIREI_BASIC_MARKER, KIREI_ASCENSION_SUPERVISOR, KIREI_ASCENSION_EXECUTOR, KIREI_ASCENSION_DEFEAT_EFFECT, KIREI_INTEL, KIREI_IDENTITY, KIREI_IDENTITY_ABILITY, isKireiIdentityAbility, isKireiIntelAbility, isKireiExecutorImmunity, isKireiSupervisorDefeat, isKireiBasicPower, isKireiRoleAction, isKireiRoleCondition } from './kirei-role';
import {
  ASHWATTHAMA_ANGER_EFFECT,
  ASHWATTHAMA_CURSE_EFFECT,
  ASHWATTHAMA_DUST_EFFECT,
  ASHWATTHAMA_TIME_EFFECT,
} from './ashwatthama-abilities';
import {ARTOIRA_BASIC_EFFECT,ARTOIRA_CLIMAX_EFFECT,isArtoiraRevisedCandidate,isArtoiraRevisedAuthoringSource,MURAMASA_PRINT_REF,isMuramasaEnvelope} from './artoira-revised-contracts';
import {
  MORIARTY_DETACH_EFFECT,
  MORIARTY_PEN_EFFECT,
  MORIARTY_RESIDUAL_EFFECT,
  MORIARTY_SETTLE_EFFECT,
} from './moriarty-abilities';
import { SHUTEN_DECK_EFFECT, isShutenDeckFraction } from './shuten-deck-fraction-contract';
export { SHUTEN_DECK_EFFECT, SHUTEN_SOURCE, isShutenDeckFraction } from './shuten-deck-fraction-contract';
import { TWELVE_LABORS_EFFECT, isTwelveLaborsCandidate, isTwelveLaborsAbility } from './twelve-labors';
import { ARASH_CLAIRVOYANCE_EFFECT, ARASH_DEVOTION_EFFECT, ARASH_STELLA_DEATH_EFFECT } from './arash-stella';
import { SEI, SEI_S1, SEI_SPRING_PLAY_ABILITY, SEI_SPRING_POWER_KEY, SEI_FULL_MOON_EFFECT, SEI_PILLOW_BOOK_EFFECT, SEI_SPRING_PLAY_EFFECT, SEI_SPRING_WIN_EFFECT } from './sei-shonagon-abilities';
import {
  ARJUNA_BLESSED_HERO_EFFECT,
  ARJUNA_JUDGMENT_EFFECT,
  ARJUNA_PROPHECY_EFFECT,
} from './arjuna-abilities';
import {
  CHLOE_CRANE_WING_EFFECT,
  CHLOE_PASSIVE_PLAY_EFFECT,
  CHLOE_PROJECTION_EFFECT,
  CHLOE_UBW_EFFECT,
} from './chloe-abilities';
import {acceptsRocheAscension,containsRocheAscensionNode,ROCHE_ASCENSION_EFFECT} from './roche-ascension-contract';
import { EMIYA_RHO_AIAS_ABILITY, EMIYA_RHO_AIAS_MODIFIER_ID, EMIYA_UBW_BUILD_EFFECT, isExactEmiyaRhoAiasRoute } from './emiya-ubw';
import { EVENT_POOL_LOSS_EFFECT, containsEventPoolLossNode, isEventPoolLossAbility } from './event-pool-loss-contract';
import { isRomulusCapabilityCandidate, isRomulusCapability } from './romulus-contract';
import { JINAKO_CONVERSION_CARD,JINAKO_CONVERSION_RULE,isJinakoConversionCandidate,isJinakoConversionAbility,JINAKO_ASCENSION_CARD,JINAKO_SKIP_EFFECT,JINAKO_RETAIN_RULE,isJinakoAscensionCandidate,isJinakoAscensionAbility } from './jinako-basic-conversion';
import { isTokiomiBurnCandidate, validTokiomiBurnAbility, TOKIOMI_BURN_AWARD, TOKIOMI_BURN_UPGRADE } from './tokiomi-burn-contracts';
import { isPublicToolCandidate, publicToolOperation } from './tokiomi-contracts';
import { SOUL_CRUSH_EFFECT, containsSoulCrush, isAcceptedCielSoulCrush } from './ciel-soul-crush';
import {isInnateMasterAbilityAuthoringCard} from './native-master-contracts';
import {CIEL_DOCTRINE,CIEL_DOCTRINE_CARD,CIEL_DOCTRINE_MARKER,isCielDoctrine} from './ciel-doctrine';
import { CIEL_ASCENSION, CIEL_STRENGTH_MARKER, CIEL_STRENGTH_TRAITS, isCielStrengthTraits } from './ciel-ascension-capability';
import { isOpeningDeckProvisionCandidate, isOpeningDeckProvisionForSource } from './kuzuki-contracts';
import { KUZUKI_ASC, KUZUKI_GRANT, KUZUKI_PURGE, KUZUKI_QUICK, KUZUKI_SNAKE, isKuzukiHandGrantCandidate, isKuzukiHandGrant, isKuzukiGrantPolicy, isKuzukiPurge, isKuzukiQuick, isKuzukiProviderCondition } from './kuzuki-contracts';
import {PARTICIPANT_DISPUTE_EFFECT,participantDisputeProducer} from './participant-dispute-contract';
import {DRAW_BONUS,drawBonusShape} from './master-deck-draw-bonus-contract';
import { JINAKO_MASTER,JINAKO_POWER_SOURCE,JINAKO_POWER_RULE,JINAKO_DEPARTURE_RULE, isJinakoPowerCandidate, isJinakoPrintedPower,isJinakoPrintedDeparture } from './jinako-opening-power';
import { node, nodes, str } from './authoring-value-readers';
import { SHIFT_REFILL,LIVE_PUBLIC_HAND,shiftedRefillShape } from './deferred-refill-contract';
import type { AuthoringAbility as ShiftedRefillAbility } from './types';
import { isNativeSkillSourceEligibility, validNativeSkillSourceEligibility } from './native-skill-source-policy';
import {gravityNpActions,acceptsGravityNp} from './uolga-gravity-np';
import { isRinGemAbility, rinGemDirective } from './rin-gem';
import { isRinOpeningAbility, rinOpeningDirective } from './rin-opening';
import { acceptsTimedRetentionAbility, mentionsTimedRetention, TIMED_RETENTION_EFFECT, IRISVIEL_MAGIC_ATTACK_EFFECT } from './timed-attack-retention';
import { fixedResourceCostTypes } from './fixed-resource-costs';
import { containsTerrainCapability, isTerrainCapability, UNCLAIMED_TERRAIN, TERRAIN_UPKEEP } from './unclaimed-terrain-upkeep-capability';
import {isIndiaEventMarker} from './peperoncino-era-cycle';
import { ALICE_NATIVE_EFFECTS, ALICE_DEPLOY_EFFECT, ALICE_MIRROR_EFFECT, ALICE_SHARED_EFFECT, ALICE_TERRAIN_EFFECT, ALICE_SACRIFICE_EFFECT, isAliceSecondaryAbility, isAliceNativePlayOrLoss, isAlicePresenceAbility } from './alice-play-and-loss';
import { isFujinoWarpAbility, FUJINO_WARP_ACTIVATE } from './fujino-movement-warp';
import { isFujinoInjuryDraw, FUJINO_INJURY_DRAW } from './fujino-injury-draw';
import {beast999StoredPowerId, mappedBeastVariableFee, isBeastSourcingType, validBeastEnvelope} from './chaos-beast-deck';
import { PERSISTENT_LOCATION_TERRAIN_REPLACE_INCREMENT_EFFECT, containsPersistentLocationTerrainPrivilegedNode, isAcceptedPersistentLocationTerrainAbility } from './persistent-location-terrain-capability';
import { EFFECTIVE_LOCATION_SAME_LOCATION_RESTRICTIONS_EFFECT, containsEffectiveLocationRestrictionPrivilegedNode, isAcceptedEffectiveLocationRestrictionAbility } from './effective-location-restriction-capability';
import { RECYCLE_ACTIVE_BASIC_FOR_PRINTED_COST_MANA_EFFECT, containsOriginStillnessPrintedCostPrivilegedNode, isAcceptedOriginStillnessPrintedCostAbility } from './origin-stillness-printed-cost-capability';
import { acceptedSiegAscensionAbility, SIEG_ASCENSION, SIEG_GALVANISM_EFFECT, SIEG_SYNC_EFFECT } from './sieg-ascension-semantics';
import { TIGER, tigerSource, WORKSHOP, workshopSource } from './taiga-stamps';
import { SWITCH_ROUND_SKILL_PROFILE_EFFECT, ROUND_CURRENT_LOCATION_TERRAIN_BONUS_EFFECT, ROUND_SKILL_CARD_POWER_BONUS_EFFECT, ROUND_PROFILE_DETERMINATION_REWARD_EFFECT, containsRoundSkillProfilePrivilegedNode, isAcceptedRoundSkillProfileAbility } from './round-skill-profile-capability';
import { isManaStorageCapEffect } from './mana-storage-cap';
import { containsLogicalDayCapability, isLogicalDayInitializer, isLogicalDayInitializationAbility, isLogicalDayBoundaryAbility, isLogicalDayBoundaryEffect, isLogicalDayJoinAbility, isLogicalDayJoinEffect, isLogicalDayCondition, isLogicalDayCounterAbility, isLogicalDayCounterEffect, isBazettDayVictoryReward, isBazettRestartAbility, isLogicalDayResetEffect, isLogicalDayAwakenAbility, isLogicalDayAwakenEffect, isLogicalDayAwakeSettlementAbility, isLogicalDayAwakeSettlementEffect, isBazettClimaxPenalty, isBazettSwordProfile } from './logical-day-cycle';
import { acceptsAmakusaLinkedShape, amakusaLinkedEffects, amakusaLinkedKeys, isAmakusaLinkedEffect } from './amakusa-linked-copy';
import {grantedAttackDefinition,NAMED_OPTIONAL_ATTACK} from './named-optional-attack-capability';
import {
  PROVISION_DEFINITION_SKILL_EFFECT, REMOVE_DEFINITION_SKILL_ON_FIRST_MANA_CROSSING_EFFECT,
  REACTIVE_OPPONENT_VP_MANA_CONVERSION_EFFECT, BIND_ENGAGED_OPPONENT_ROUND_RULE_EFFECT,
  GRANT_OPPONENT_BATTLE_WINNERS_VP_EFFECT, containsDefinitionResourceBindingPrivilegedNode,
  isAcceptedDefinitionResourceBindingAbility,
} from './definition-resource-binding-capability';
import { ALTERA_DISCOUNT, isAlteraDiscountAbility, ALTERA_PROTECTION, isAlteraProtectionAbility } from './altera-tear';
import { AMAKUSA_BORROW_ABILITY, AMAKUSA_BORROW_EFFECT, isAmakusaBorrowAbility } from './amakusa-borrow';
import { EVENT_PRINTED_VP_SUM, isAmakusaEventPowerInitializer, isAmakusaEventPrintedPower } from './event-removal-power';
import { DANZOU_OVERCLOCK, isDanzouOverclock } from './danzou-overclock';
import { BATTLE_LOSS_WAIVER_EFFECT, BATTLE_LOSS_WAIVER_TRIGGER, isBattleLossWaiverAbility } from './battle-loss-waiver';
import { CONTROLLER_CHALLENGED_EVENT_HERE, EVENT_CHALLENGE, EVENT_PLACEMENT_REVEALED, isControllerBasePowerMultiplier } from './event-challenge';
import { isAcceptedPermanentReturnedSkillTuningAbility } from './permanent-skill-tuning-capability';
import { FOU_RESCUE_CARD, FOU_RESCUE_EFFECT, isExactFouRescueAbility } from './fou-elimination-rescue';
import { SHIROU_SWORD, SHIROU_SWORD_AURA_EFFECT, isShirouSwordAura } from './shirou-golden-sword';
import { SHIROU_MASTER, SHIROU_AVALON_CARD, SHIROU_AVALON_EFFECT, isExactShirouAvalonAbility } from './shirou-elimination-rescue';
import {
  RIN, RIN_ASCENSION, RIN_ASCENSION_AURA_EFFECT, RIN_ASCENSION_GAIN_SPENT_EFFECT, RIN_ASCENSION_REMOVE_EFFECT,
  isRinAscensionAura, isRinAscensionGainSpent, isRinAscensionRemove,
} from './rin-opening';
import { ARM_BATTLE_CO_VICTORY, isPaidBattleCoVictory } from './battle-co-victory';
import { OPPONENT_CARD_ZONE_PROTECTION, isOpponentCardZoneProtectionScope } from './opponent-card-zone-protection';
import { DECLARE_ECHO_COLLECTION, DECLARE_ECHO_HUNT, isPowerEchoAbility } from './power-echoes';
import { SKILL_COPY_EFFECT, USE_STANCE_EFFECT, validSharedSkillNode, isRedSkillCard } from './skill-copy-stance';
import { ANDERSEN_STORY, STORY_RESIDUAL, BASE_VP_RULE, BASIC_LUCK_RULE, isStoryModifier } from './andersen-story-contract';
import { containsTimedGlobalResourceSuppression, isAcceptedTimedGlobalResourceSuppression } from '../core/rule-overrides';
import { TIMED_GLOBAL_RESOURCE_SUPPRESSION } from '../core/resource-suppression-id';
import { acceptsMaiyaDessert, containsMaiyaDessertNode, MAIYA_DESSERT_EFFECT } from './maiya-ascension';
import { SHINJI_GRAIL_MARKER, isShinjiGrailMarker, isShinjiGrailAbility } from './shinji-grail-core-ast';
import { CIEL_CREMATION_MARKER, containsCielCremationMarker, isCielAdditionalCremationMarker } from './ciel-cremation-mode';
import {MASTER_ASCENSION_UNLOCK_EFFECT,containsMasterAscensionUnlockPrivilegedNode,isAcceptedMasterAscensionUnlockAbility} from './master-ascension-unlock-capability';
import {SAKURA_CHALICE,SAKURA_CHALICE_ABILITY,SAKURA_CHALICE_MARKER,SAKURA_CORROSION,SAKURA_CORROSION_ABILITY,SAKURA_CORROSION_MARKER} from './sakura-master';
import { lowerWorkshopBattery,isThunderNode,exactThunder } from './definition-variant-battery-capability';
import { containsBattleWitherPrivilegedNode, isAcceptedBattleWitherAbility } from './battle-wither-capability';
import { firstActivationStoredValueId } from './first-activation-value';

export const BRADAMANTE_RING_CARD = 'servant.bradamante.skill.sc-bradamante-2';
export const CURSE_GUARD = 'sc-bradamante-2.curse-guard';
export const CURSE_GUARD_MARKER = 'offer_skill_use_protection';

export function isCurseGuard(cardId: string, a: AuthoringAbility): boolean {
  return cardId === BRADAMANTE_RING_CARD && a.id === CURSE_GUARD && a.kind === 'passive' &&
    !Object.keys(a.activation).length && !a.conditions.length && !a.targets.length && !a.cost.length &&
    !a.ruleModifiers.length && !a.creates.length && !a.bindings?.length && !Object.keys(a.lifecycle).length &&
    !Object.keys(a.visibility).length && Object.keys(a.responseWindow).every(key => ['order', 'passBehavior'].includes(key)) &&
    a.limit.type === 'per_round' && a.limit.uses === 1 && a.limit.scope === 'this_card' && Object.keys(a.limit).length === 3 &&
    a.execution.mode === 'automatic' && !a.execution.allowedOperations.length && a.effects.length === 1 &&
    a.effects[0]?.type === CURSE_GUARD_MARKER && Object.keys(a.effects[0]).length === 1;
}

export const BRADAMANTE_SHIELD_CARD = 'servant.bradamante.skill.sc-bradamante-3';
export const BRADAMANTE_SHIELD_ENVIRONMENT = 'sc-bradamante-3.prevent-positive-environment';
export const BRADAMANTE_SHIELD_EFFECT = 'prevent_positive_environment_attack_power';
export const bradamanteShieldCommitKey = (source: string, controller: string) =>
  'bradamante-shield:' + JSON.stringify([source,controller]);

export function isBradamanteShieldEnvironment(cardId: string, a: AuthoringAbility): boolean {
  return cardId === BRADAMANTE_SHIELD_CARD && a.id === BRADAMANTE_SHIELD_ENVIRONMENT && a.kind === 'phase_action' &&
    Object.keys(a.activation).length === 3 && a.activation.requiresSourceState === 'active' &&
    a.activation.phase === 'combat' && a.activation.opens === 'controller_combat_action_window' &&
    !a.targets.length && !a.conditions.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length && !a.bindings?.length &&
    !Object.keys(a.limit).length && !Object.keys(a.lifecycle).length && !Object.keys(a.visibility).length &&
    Object.keys(a.responseWindow).every(key => ['order','passBehavior'].includes(key)) &&
    a.execution.mode === 'automatic' && !a.execution.allowedOperations.length && a.effects.length === 1 &&
    a.effects[0]?.type === BRADAMANTE_SHIELD_EFFECT && Object.keys(a.effects[0]).length === 1;
}

import { ARM_OPPONENT_ACTION_REACTION_COUNTER_EFFECT, HALVE_REACTION_COUNTER_AFTER_BATTLE_EFFECT,
  SPEND_REACTION_COUNTER_MOVE_ONE_EFFECT, SPEND_REACTION_COUNTER_PLAY_TOP_EFFECT, SPEND_REACTION_COUNTER_PLAY_HAND_FREE_EFFECT,
  PAY_MANA_GAIN_REACTION_COUNTER_EFFECT, DOUBLE_SOURCE_BASE_POWER_IF_MOVED_EFFECT,
  containsReactionCounterPrivilegedNode, isAcceptedReactionCounterCapabilityAbility, isAcceptedReactionCounterPlayHandAbility } from './reaction-counter-capability';
import { containsSourceLocationCastleNode, isAcceptedSourceLocationBasicPowerAbility, isAcceptedSourceLocationManaGainForbidAbility } from './source-location-castle';
import { isAcceptedBattlePaidCostRefundAbility, isAcceptedConditionalRevealedAttributeMarkerAbility, isAcceptedRevealedBasicGrantMarkerAbility, isConditionalAttributeGrantEffect, isEventBattleOpponentAttackConstraint, isGainManaEqualSelectedPaidCostEffect, isGrantBasicDoubleRemoveEffect, isSourceRevealedCondition } from './revealed-card-mechanics';
import { JAGUAR_FOREST, JAGUAR_FOREST_POWER, JAGUAR_FOREST_CLOSE, isJaguarmanTerminalCloseAbility, isActiveDefeatIgnoreAbility, isCrowdedBattleCondition, isCrowdedTerminalCloseAbility, isDefeatIgnoreRule, isSoloPlayRule, soloPlayDefinition } from './play-alone-defeat-residual';
import { SAME_LOCATION_MANA_SPEND_REWARD_EFFECT, SELF_MANA_OVERFLOW_POWER_CLOSE_EFFECT, OPPONENT_MANA_OVERFLOW_DEFEAT_EFFECT, LOSE_ALL_MANA_ROUND_POWER_EFFECT, GRANT_SAME_LOCATION_OPPONENTS_MANA_EFFECT, containsManaTransactionPrivilegedNode, isAcceptedManaTransactionAbility } from './mana-transaction-semantics';
import { containsDeckRecycleReplayGrowthPrivilegedNode, isAcceptedDeckRecycleReplayGrowthAbility, isAutomaticRecycleKeepGainCounterEffect, isSpendCounterIgnoreBattleLossEffect, isDiscardBasicReplayCounterEffect, isPhysicalCardReplayGrowthEffect, sourceReplayCostStep, AUTOMATIC_RECYCLE_KEEP_GAIN_COUNTER_EFFECT, SPEND_COUNTER_IGNORE_BATTLE_LOSS_EFFECT, DISCARD_BASIC_REPLAY_COUNTER_EFFECT, PHYSICAL_CARD_REPLAY_GROWTH_EFFECT } from './deck-recycle-replay-growth-capability';
import { hasTemporaryCopyTarget } from './temporary-attacks';
import { isStoredCardValueId } from './stored-card-value-id';
import { isStoredModeGate } from './stored-mode-gate';
import { isActualLossPowerCandidate, lowerActualLossPower } from './actual-loss-power';
import { isAcceptedBattlefieldPlacement } from './battlefield-placement';
import { acceptedAkashaBaseAbility } from './akasha-vessel-base';
import { isExactVpTransferCost } from './exact-vp-transfer';
import { handRevealContractIssue } from './revealed-hand-play';
import { advanceGroupContractIssue, approvedAdvanceGroup } from './advance-group-play';
import { phaseTemplateIssue } from './phase-replacement';
import type { AuthoringAbility, AuthoringCard, AuthoringPack, ExecutionMode, RuleNode, AdapterReportEntry } from './types';
import { hostOperations } from './types';
import { ACTIVE_CARD_SOURCE_VALIDITY_POLICY_ID } from '../core/card-source-state';
import {
  isPrivateOptionalHandPlayInteractionCandidate, isPrivateOptionalHandPlayInteractionSemantic, isMeltStrengthCapAbility,
  isSameBattlefieldPrivateHandReturnInteractionCandidate, isSameBattlefieldPrivateHandReturnInteractionSemantic, isPrivateHandTopDeckInteraction,
} from './interaction-gateway';
import {
  BISHAMONTEN_SEAL_CARD, BISHAMONTEN_SEAL_GRANT, BISHAMONTEN_SEAL_TARGET, isBishamontenSealGrant, isBishamontenSealUse,
  isRulerSealBindingCandidate, isRulerSealBindingSemantic,
  isRulerSealUseCandidate, isRulerSealUseSemantic,
} from './ruler-seal';
import { isOuterGodLifeAbilityCandidate, isOuterGodLifeAbilitySemantic, OUTER_GOD_LIFE_CATEGORY } from './outer-god-life';
import { classifyAcceptedSkillUseForbidModifier } from './skill-use-forbid';
import { BOUDICA_CLOSE_PROTECTION, isBoudicaOpponentCloseProtection, isAcceptedControlledCardCloseForbidModifier } from './card-close-forbid';
import { isAcceptedStaticFaceUpCardsPerRoundAbility } from './face-up-cards-per-round';
import { isAcceptedLowerVpLoneBattlefieldDeploymentAbility } from './deployment-destinations';
import { isAcceptedCurrentRoundCombatLossAbsenceCondition } from './current-round-combat-loss-condition';
import { JUDGMENT_CARD, JUDGMENT_EFFECT, isJudgmentAbility, isJudgmentCardContract } from './leonardo-judgment-contract';
import { isAcceptedCurrentRoundCombatWinAbsenceCondition, PRIOR_BATTLE_WINS_CONDITION, BORN_KING_CARD, isAcceptedBornKingAbility } from './current-round-combat-win-condition';
import { EVENT_REWARD_COMPONENT_RULE, IMPERIAL_BEARING, isImperialBearingAbility } from './event-reward-component-bonus';
import { CIEL_SECRET_AGENT_CARD, CIEL_SECRET_AGENT, CIEL_NORMAL_ENGAGEMENT_RULE, isCielSecretAgent, isCielSecretAgentCard } from './ciel-normal-movement';
import { isAcceptedPreEntryEngagementCondition, isAcceptedEventLocationEqualsControllerCondition } from './event-location-equals-controller';
import { isAcceptedPreBattleDefeatAbility, isPreBattleDefeatCandidate } from './pre-battle-defeat';
import {
  CARD_PLAY_COMMAND_SEAL_COST_EFFECT, DEFEAT_ALL_ENGAGED_OPPONENTS_EFFECT, JOINT_OTHER_ATTACK_MODIFIER_EFFECT,
  containsJointBattlefieldAttackPrivilegedNode, isAcceptedJointBattlefieldAttackAbility,
  SAME_BATTLEFIELD_TURN_ORDER_ATTACK_EFFECT,
} from './joint-battlefield-attack-capability';
import { CUTTING_COST, CUTTING_DISCARD, containsCuttingNode, isAcceptedCuttingAbility } from './ryougi-cutting-capability';
import { VOID_CARD, VOID_INSPECTION, VOID_DEFEAT_EFFECT, PLAYER_DECK_BOTTOM_RULE, isAcceptedNativeDeckBottomDeclaration, isAcceptedVoidInspectionCard, isAcceptedVoidDefeat, isVoidDefeatCandidate } from './ryougi-void-visibility';
import { RYOUGI_ASCENSION, RYOUGI_ASCENSION_MARKER, isRyougiAscensionCandidate, isAcceptedRyougiAscensionAbility, isAcceptedRyougiAscensionCard } from './ryougi-ascension-capability';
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
import { ARTHUR_REVEAL_FORBID, hiddenLuckBasePowerBridgeModifier, ownFistDiscardPowerBridgeModifier, isArthurRevealForbid } from './resolution-dataflow';


import {
  RELOCATE_DEFINITION_SET_WITHOUT_PLAY_EFFECT, RECALL_ACTIVE_DEFINITION_AND_JOIN_SOURCE_EFFECT,
  RETRIGGER_ACTIVE_DEFINITION_SET_PLAY_EFFECTS, containsCommanderLifecyclePrivilegedNode,
  isAcceptedCommanderLifecyclePrivilegedAbility, isDefinitionSetActiveCardCountAtLeastCondition,
} from './commander-card-lifecycle-capability';

import { BATTLE_LUCK_CLOSE_DRAW_PLAY_EFFECT, containsBattleLuckCloseDrawPlayNode, isAcceptedBattleLuckCloseDrawPlayAbility, isBattleLuckCloseDrawPlayEffect } from './divine-core-capability';
import {
SET_OWNED_DEFINITION_SKILL_ACTIVE_EFFECT,
DEPLOYMENT_BATTERY_CHOICE_EFFECT,
DECLARED_ATTRIBUTE_PLAY_RULE_EFFECT,
ZERO_MATCHING_OPPONENT_BASIC_ATTACKS_EFFECT,
DECLARATION_SECRET_REWRITE_EFFECT,
SCHEDULE_DECK_REBUILD_AFTER_UNLOCK_EFFECT,
REVEAL_SECRET_DECLARATIONS_EFFECT
} from './definition-declaration-deck-ids';
import { containsDefinitionDeclarationDeckPrivilegedNode, isAcceptedDefinitionDeclarationDeckAbility } from './definition-declaration-deck-capability';

export { node, nodes, str } from './authoring-value-readers';

/** A choice option currently supports the typed moved-this-round gate. */
export const MOVING_OPPONENT_AT_OTHER_NON_WORKSHOP = 'moving_opponent_at_other_non_workshop';
export function isSourceCardValuePresenceCondition(c: RuleNode): boolean {
  return c.type === 'source_card_value_exists' && isStoredCardValueId(c.id) && typeof c.value === 'boolean' &&
    Object.keys(c).length === 3;
}
export function isModifierOnlyRoundPower(m: RuleNode): boolean {
  return m.type === 'power_bonus' && m.aggregate === 'total' && m.operation === 'add' && m.duration === 'this_round' &&
    m.cleanup === 'modifier_only' && m.sourceMustRemainActive === undefined &&
    node(m.scope).subject === 'controller' && Object.keys(node(m.scope)).length === 1 && Number.isSafeInteger(m.amount) &&
    Object.keys(m).length === 7;
}
export function isStoredValueChoiceOptionGate(value: unknown): value is RuleNode[] {
  return Array.isArray(value) && value.length === 1 && isSourceCardValuePresenceCondition(node(value[0])) &&
    value[0].value === false;
}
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

/** Only the signed printed turn-cost arithmetic is admitted at this boundary. */
export function validPrintedRoundCost(expression: unknown, depth = 0): boolean {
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

export const OKITA_FLAG = 'servant.okita.skill.sc-okita-1';
export const OKITA_HAORI = 'servant.okita.skill.sc-okita-3';
export const OKITA_HAORI_ABILITY = 'sc-okita-3.oath-haori';
function exactOkitaKeys(input:unknown, keys:string[]):boolean {
  const v=node(input);
  return Object.keys(v).length===keys.length && keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
}
export function isOkitaSincerityFlag(a:AuthoringAbility | RuleNode,id:string):boolean {
  const [t]=nodes(a.targets),sc=node(t?.scope), ct=node(t?.count), [play,draw]=nodes(a.effects), [exists]=nodes(a.conditions);
  const act=node(a.activation), limit=node(a.limit);
  return id===OKITA_FLAG && a.id==='sc-okita-1.sincerity-flag' && a.kind==='phase_action' &&
    node(a.execution).mode==='automatic' && exactOkitaKeys(act,['phase','opens','requiresSourceState']) &&
    act.phase==='action' && act.opens==='controller_action_window' && act.requiresSourceState==='active' &&
    exactOkitaKeys(limit,['type','uses','scope']) && limit.type==='per_round' && limit.uses===3 && limit.scope==='this_card' &&
    [a.cost,a.creates,a.ruleModifiers].every(v=>!nodes(v).length) && !Object.keys(node(a.lifecycle)).length && !node(a.responseWindow).opens &&
    nodes(a.targets).length===1 && t?.id==='hand_card' && t.type==='card_instance' && t.visibility==='private_to_controller' &&
    exactOkitaKeys(t,['id','type','scope','count','visibility']) && exactOkitaKeys(sc,['zone','owner','controller']) &&
    sc.zone==='hand' && sc.owner==='controller' && sc.controller==='self' && exactOkitaKeys(ct,['min','max']) && ct.min===1 && ct.max===1 &&
    nodes(a.conditions).length===1 && exactOkitaKeys(exists,['type','targetRef']) && exists?.type==='exists_target' && exists.targetRef==='hand_card' &&
    nodes(a.effects).length===2 && exactOkitaKeys(play,['type','target','face']) && play?.type==='play_selected_cards' && play.target==='hand_card' &&
    play.face==='face_up' && exactOkitaKeys(draw,['type','count']) && draw?.type==='draw_cards' && draw.count===1;
}
export function isBattleWinnerForecast(a:AuthoringAbility|RuleNode):boolean {
  const [e]=nodes(a.effects);
  return a.kind==='phase_action' && node(a.activation).phase==='advance' && node(a.execution).mode==='automatic' &&
    !nodes(a.targets).length && !nodes(a.cost).length && nodes(a.effects).length===1 &&
    exactOkitaKeys(e,['type','rewardPerBattlefield','excludeReconVp']) && e?.type==='predict_battlefield_winners' &&
    e.rewardPerBattlefield===1 && e.excludeReconVp===true;
}
export function isAdvanceEndLocationDiscard(a:AuthoringAbility|RuleNode):boolean {
  const [schedule]=nodes(a.effects), [discard]=nodes(schedule?.then), [cost]=nodes(a.cost);
  return node(a.activation).phase==='advance' && node(a.execution).mode==='automatic' &&
    nodes(a.cost).length===1 && cost?.type==='pay_mana' && cost.amount===5 &&
    nodes(a.effects).length===1 && exactOkitaKeys(schedule,['type','phase','edge','then']) &&
    schedule?.type==='schedule_at_phase' && schedule.phase==='advance' && schedule.edge==='end' &&
    nodes(schedule.then).length===1 && exactOkitaKeys(discard,['type','subject','count']) &&
    discard?.type==='discard_random_hand' && discard.subject==='players_at_same_location' && discard.count===2;
}
export function isIndiaCycleRemoval(a:AuthoringAbility|RuleNode,id:string):boolean {
 const [e]=nodes(a.effects);
 const act=node(a.activation), execution=node(a.execution);
 if(execution.mode!=='automatic'||nodes(execution.allowedOperations).length||nodes(a.targets).length||
    nodes(a.cost).length||nodes(a.conditions).length||nodes(a.creates).length||nodes(a.ruleModifiers).length||
    nodes(a.effects).length!==1||!exactOkitaKeys(e,['type'])||e?.type!=='select_india_cycle_removal')return false;
 return id==='master.peperoncino.skill.s3'&&a.id==='peperoncino.era.unexpanded'&&a.kind==='forced_trigger'&&
   exactOkitaKeys(act,['trigger'])&&act.trigger==='round_end' ||
 id==='master.peperoncino.skill.ascension'&&a.id==='peperoncino.nirvana.void'&&a.kind==='phase_action'&&
   exactOkitaKeys(act,['phase','opens'])&&act.phase==='advance'&&act.opens==='controller_action_window';
}
export function isIndiaForceExpansion(a:AuthoringAbility|RuleNode,id:string):boolean {
 const [e]=nodes(a.effects),[c]=nodes(a.cost),act=node(a.activation);
 return id==='master.peperoncino.skill.ascension'&&a.id==='peperoncino.nirvana.force-expansion'&&a.kind==='phase_action'&&
   exactOkitaKeys(act,['phase','opens'])&&act.phase==='action'&&act.opens==='controller_action_window'&&
   node(a.execution).mode==='automatic'&&!nodes(node(a.execution).allowedOperations).length&&
   !nodes(a.targets).length&&!nodes(a.conditions).length&&!nodes(a.creates).length&&!nodes(a.ruleModifiers).length&&
   nodes(a.effects).length===1&&exactOkitaKeys(e,['type'])&&e?.type==='increase_india_lostbelt_size'&&
   nodes(a.cost).length===1&&exactOkitaKeys(c,['type','amount'])&&c?.type==='pay_mana'&&c.amount===7;
}
export function isIndiaCycleInstall(a:AuthoringAbility|RuleNode,id:string):boolean {
 const [e]=nodes(a.effects);
 return id==='master.peperoncino.skill.s1' && a.id==='peperoncino.india-steward' && a.kind==='forced_trigger' &&
   node(a.execution).mode==='automatic' && exactOkitaKeys(node(a.activation),['trigger']) && node(a.activation).trigger==='game_start' &&
   !nodes(a.cost).length && !nodes(a.targets).length && !nodes(a.conditions).length && !nodes(a.creates).length && !nodes(a.ruleModifiers).length && nodes(a.effects).length===1 &&
   exactOkitaKeys(e,['type']) && e?.type==='install_india_era_cycle';
}
export function isOkitaHaoriSchedule(a:AuthoringAbility|RuleNode,id:string):boolean {
  const [show,power,schedule]=nodes(a.effects), [draw]=nodes(schedule?.then), modifier=node(power?.modifier);
  const act=node(a.activation), life=node(a.lifecycle),lim=node(a.limit);
  return id===OKITA_HAORI && a.id===OKITA_HAORI_ABILITY && a.kind==='passive' &&
    node(a.execution).mode==='automatic' && exactOkitaKeys(act,['phase']) && act.phase==='advance' &&
    exactOkitaKeys(life,['duration','cleanup']) && life.duration==='this_round' && life.cleanup==='expire_after_duration' &&
    exactOkitaKeys(lim,['type','uses','scope']) && lim.type==='per_round' && lim.uses===1 && lim.scope==='this_card' &&
    [a.targets,a.cost,a.creates,a.ruleModifiers].every(v=>!nodes(v).length) && !node(a.responseWindow).opens &&
    nodes(a.effects).length===3 && exactOkitaKeys(show,['type','zone','owner','visibility']) && show?.type==='set_zone_visibility' &&
    show.zone==='hand' && show.owner==='controller' && show.visibility==='public' &&
    exactOkitaKeys(power,['type','modifier']) && power?.type==='create_modifier' &&
    exactOkitaKeys(modifier,['type','aggregate','amount','duration','scope']) && modifier.type==='power_bonus' &&
    modifier.aggregate==='total' && modifier.amount===3 && modifier.duration==='this_round' &&
    exactOkitaKeys(modifier.scope,['subject']) && node(modifier.scope).subject==='controller' &&
    exactOkitaKeys(schedule,['type','phase','edge','then']) && schedule?.type==='schedule_at_phase' &&
    schedule.phase==='combat' && schedule.edge==='before' && nodes(schedule.then).length===1 &&
    exactOkitaKeys(draw,['type','count']) && draw?.type==='draw_cards' && draw.count===1;
}
export const OKITA_WEAKNESS = 'card.x-weak';
export function isOkitaWeaknessRules(id: string, face: RuleNode, move=face.zoneMoveReplacement, combat=face.combatHandRule): boolean {
  const z=node(move), c=node(combat);
  return id===OKITA_WEAKNESS && face.typeLabel==='被动' && face.cost===0 && face.basePower===0 &&
    Array.isArray(face.attributes) && face.attributes.length===0 &&
    Object.keys(z).length===3 && z.from==='hand' && z.requestedDestination==='removed_from_game' && z.replacementDestination==='discard' &&
    Object.keys(c).length===3 && c.revealWhenOwnerFights===true && c.totalPower===0 && c.discardAfterCombat===true;
}
export const ATALANTA_SERVANT = 'servant.atalanta';
export const ATALANTA_BOAR = ATALANTA_SERVANT + '.skill.sc-atalanta-1';
export const ATALANTA_INDEPENDENT = ATALANTA_SERVANT + '.skill.sc-atalanta-3';
export const ATALANTA_BOAR_RESIDUAL = ATALANTA_BOAR + '.residual';
export function isAtalantaBoarResidual(a: AuthoringAbility | RuleNode, cardId:string): boolean {
  const [lock,power,mana] = nodes(a.ruleModifiers);
  const exact = (v:unknown, keys:string[]) => Object.keys(node(v)).length===keys.length && keys.every(k=>Object.prototype.hasOwnProperty.call(node(v),k));
  const scopeMatches = (input:unknown, isPower:boolean) => {
    const scope=node(input), [origin, other]=nodes(scope.constraints);
    return exact(scope,['subject',isPower?'object':'zone','constraints']) && scope.subject==='controller' &&
      (isPower ? scope.object==='attack_card' : JSON.stringify(scope.zone)===JSON.stringify(['hand','skill','attack_area','field','deck','discard'])) &&
      nodes(scope.constraints).length===2 && exact(origin,['type','servantId']) && origin?.type==='has_origin_servant' &&
      origin.servantId===ATALANTA_SERVANT && exact(other,['type']) && other?.type==='not_source_card';
  };
  const modShape=(m:RuleNode|undefined,hasValue:boolean)=>exact(m,['id','printedClause','rule','operation','scope',...(hasValue?['value']:[])]);
  return cardId===ATALANTA_BOAR && a.id===ATALANTA_BOAR_RESIDUAL && a.kind==='residual' &&
    node(a.execution).mode==='automatic' && node(a.activation).trigger==='on_card_played' &&
    node(a.activation).opens==='immediate' && exact(a.activation,['trigger','opens']) &&
    exact(a.lifecycle,['duration','cleanup']) && node(a.lifecycle).duration==='while_card_active' &&
    node(a.lifecycle).cleanup==='when_card_leaves_active_area' &&
    [a.conditions,a.targets,a.cost,a.effects,a.creates].every(list=>!nodes(list).length) &&
    [node(a.limit),node(a.visibility)].every(entry=>!Object.keys(entry).length) &&
    (!Object.keys(node(a.responseWindow)).length || exact(a.responseWindow,['order','passBehavior']) &&
      node(a.responseWindow).order==='turn_order' && node(a.responseWindow).passBehavior==='decline_this_window') &&
    nodes(a.ruleModifiers).length===3 &&
    modShape(lock,false) && lock?.id==='forbid-independent-action' && lock.operation==='forbid' && lock.rule==='use_skill_card' &&
    exact(lock.scope,['subject','skillDefinitionIds']) && node(lock.scope).subject==='controller' &&
    JSON.stringify(node(lock.scope).skillDefinitionIds)===JSON.stringify([ATALANTA_INDEPENDENT]) &&
    modShape(power,true) && power?.id==='other-attacks-base-power' && power.operation==='add' &&
    power.rule==='attack.basePower' && power.value===4 && scopeMatches(power.scope,true) &&
    modShape(mana,true) && mana?.id==='other-attacks-cost-by-printed-power' && mana.operation==='add' &&
    mana.rule==='card.manaCost' && exact(mana.value,['formulaRef']) && node(mana.value).formulaRef==='cardFace.basePower' && scopeMatches(mana.scope,false);
}
export const GIL_BABYLON_CHOICE = BABYLON_PAYMENT.id;
export const GIL_BABYLON_CARD = 'servant.gil.skill.sc-gil-2';
export const GIL_BABYLON_ATTRIBUTES = ['力量', '敏捷', '魔术'] as const;
export function isGilBabylonChoiceCost(cardId: string, face: RuleNode): boolean {
  const cost = node(face.cost), formula = node(cost.formula);
  return cardId === GIL_BABYLON_CARD && cost.printedExpression === 'X' && Object.keys(cost).length === 2 &&
    formula.var === 'play.selected_non_special_attribute_count' && Object.keys(formula).length === 1 &&
    face.basePower === 4 && Array.isArray(face.attributes) &&
    face.attributes.length === 1 && face.attributes[0] === '宝具';
}

export function isExactWindKingStrengthRoute(cardId:string,abilityId:unknown):boolean {
  return cardId==='servant.arthur.skill.sc-arthur-2' && abilityId==='sc-arthur-2.invisible-air' ||
    cardId==='servant.saber.skill.sc-saber-2' && abilityId==='sc-saber-2.invisible-air';
}
export const ROBIN_BOW_CARD = 'servant.robin.skill.sc-robin-3';
export const ROBIN_BOW_HIDDEN_COST = 'robin.hiddenBowCost';
export function isRobinBowHiddenCost(a: AuthoringAbility, id: string): boolean {
  const m = a.ruleModifiers[0];
  return id === ROBIN_BOW_CARD && a.id === 'sc-robin-3.hidden-cost' && a.kind === 'passive' &&
    a.execution.mode === 'automatic' && a.activation.trigger === 'when_play_requirements_checked' &&
    Object.keys(a.activation).length === 1 &&
    [a.conditions,a.targets,a.effects,a.creates,a.cost,a.bindings??[]].every(list=>list.length===0) &&
    [a.lifecycle,a.limit,a.visibility].every(record=>Object.keys(record).length===0) &&
    a.ruleModifiers.length === 1 && m?.rule === ROBIN_BOW_HIDDEN_COST &&
    m.operation === 'set' && m.value === 0 && Object.keys(m).length === 3;
}
export const MELT_ABSORB_CARD = 'servant.meltryllis.skill.sc-meltryllis-1';
export const MELT_ABSORB = 'sc-meltryllis-1.absorb';
export const CAPTURE_NEXT_ACTION_SKILL = 'capture_next_action_skill';
export function isMeltAbsorb(a: AuthoringAbility, cardId: string): boolean {
  return cardId === MELT_ABSORB_CARD && a.id === MELT_ABSORB && a.kind === 'phase_action' &&
    a.execution.mode === 'automatic' && a.activation.phase === 'combat' &&
    a.activation.opens === 'controller_combat_action_window' && a.activation.requiresSourceState === 'active' &&
    Object.keys(a.activation).length === 3 && a.conditions.length === 1 &&
    a.conditions[0]?.type === 'controller_at_battlefield' && Object.keys(a.conditions[0]).length === 1 &&
    [a.targets, a.cost, a.creates, a.ruleModifiers, a.bindings ?? []].every(v => v.length === 0) &&
    [a.lifecycle, a.limit, a.visibility].every(v => Object.keys(v).length === 0) &&
    a.effects.length === 1 && a.effects[0]?.type === CAPTURE_NEXT_ACTION_SKILL && Object.keys(a.effects[0]).length === 1;
}
export const ROBIN_BOW_POISON = 'sc-robin-3.poison';
export const ROBIN_BOW_EFFECT = 'resolve_robin_poison_bow';
export function isRobinPoisonBow(a: AuthoringAbility, cardId: string): boolean {
  return cardId === ROBIN_BOW_CARD && a.id === ROBIN_BOW_POISON && a.kind === 'phase_action' &&
    a.execution.mode === 'automatic' && a.activation.phase === 'combat' &&
    a.activation.opens === 'controller_combat_action_window' && a.activation.requiresSourceState === 'active' &&
    Object.keys(a.activation).length === 3 &&
    a.conditions.length === 1 && a.conditions[0]?.type === 'controller_at_battlefield' && Object.keys(a.conditions[0]).length === 1 &&
    [a.targets,a.cost,a.creates,a.ruleModifiers,a.bindings??[]].every(list=>list.length===0) &&
    [a.lifecycle,a.limit,a.visibility].every(record=>Object.keys(record).length===0) &&
    a.effects.length === 1 && a.effects[0]?.type === ROBIN_BOW_EFFECT && Object.keys(a.effects[0]).length === 1;
}


function isComposedRobinPoisonBow(a: AuthoringAbility, cardId: string): boolean {
  const [poisoned, opponents] = a.targets;
  const [defeat, apply] = a.effects;
  const allEngaged = (target: RuleNode | undefined, id: string) => {
    const count = node(target?.count);
    return target?.id === id && target.type === 'player' && target.selection === 'all' &&
      target.selector === 'engaged_opponents_same_battlefield' && count.min === 0 && count.max === 6;
  };
  const filters = nodes(poisoned?.constraints);
  return cardId === ROBIN_BOW_CARD && a.id === ROBIN_BOW_POISON && a.kind === 'phase_action' &&
    a.execution.mode === 'automatic' && a.activation.phase === 'combat' &&
    a.activation.opens === 'controller_combat_action_window' && a.activation.requiresSourceState === 'active' &&
    Object.keys(a.activation).length === 3 && a.conditions.length === 1 && a.conditions[0]?.type === 'controller_at_battlefield' &&
    [a.cost,a.creates,a.ruleModifiers,a.bindings??[]].every(list => list.length === 0) &&
    [a.lifecycle,a.limit,a.visibility].every(record => Object.keys(record).length === 0) &&
    a.targets.length === 2 && allEngaged(poisoned, 'already_poisoned') && allEngaged(opponents, 'opponents') &&
    filters.length === 1 && filters[0]?.type === 'has_player_status' && filters[0]?.statusId === 'poisoned' &&
    !nodes(opponents?.constraints).length && a.effects.length === 2 &&
    defeat?.type === 'apply_defeat_status' && defeat.targetRef === 'already_poisoned' && Object.keys(defeat).length === 2 &&
    apply?.type === 'apply_player_status' && apply.targetRef === 'opponents' &&
    apply.statusId === 'poisoned' && apply.duration === 'until_end_of_next_round';
}

export const SABER_EXCALIBUR = 'servant.saber.skill.sc-saber-np';
export const SABER_ARM_WIN = 'arm_saber_round_eleven_battle_victory';
export const SABER_DECLARE_WIN = 'settle_saber_round_eleven_battle_victory';
export function isSaberExcaliburVictoryRoute(a: AuthoringAbility, definitionId: string, effect: string): boolean {
  if (definitionId !== SABER_EXCALIBUR || a.execution.mode !== 'automatic' ||
      [a.cost,a.targets,a.conditions,a.creates,a.ruleModifiers,a.bindings??[]].some(v=>v.length) ||
      Object.keys(a.lifecycle).length || a.activation.requiresSourceState !== 'active' ||
      a.effects[0]?.type !== effect || Object.keys(a.effects[0]).length !== 1) return false;
  if (effect===SABER_ARM_WIN) return a.id==='sc-saber-np.excalibur' && a.kind==='phase_action' &&
    a.activation.phase==='combat' && a.activation.opens==='controller_combat_action_window';
  return effect===SABER_DECLARE_WIN && a.id==='sc-saber-np.game-victory' && a.kind==='forced_trigger' &&
    a.activation.trigger==='after_controller_wins_battle' && a.effects.length===1;
}

export const SABER_WIND = 'servant.saber.skill.sc-saber-2';
export const SABER_HIDDEN_COST = 'saber.hiddenSourceCost';
export function isSaberWindHiddenCost(a:AuthoringAbility,id:string):boolean {
  const m=a.ruleModifiers[0];
  return id===SABER_WIND && a.id==='sc-saber-2.hidden-cost' && a.kind==='passive' && a.execution.mode==='automatic' &&
    a.activation.trigger==='when_play_requirements_checked' && Object.keys(a.activation).length===1 &&
    [a.conditions,a.targets,a.effects,a.creates,a.cost].every(v=>v.length===0) && Object.keys(a.lifecycle).length===0 &&
    a.ruleModifiers.length===1 && m?.rule===SABER_HIDDEN_COST && m.operation==='add' && m.value===-2 && Object.keys(m).length===3;
}
function isAcceptedMagicResistanceIndependentModifierLifecycle(rawAbility: RuleNode, modifier: RuleNode, cardId: string): boolean {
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
  if (modifier.id === 'set_engaged_opponent_strength_attack_power_zero' || ['sc-arthur-2.invisible-air','sc-saber-2.invisible-air'].includes(str(rawAbility.id))) {
    if (!isExactWindKingStrengthRoute(cardId,rawAbility.id) ||
        modifier.id !== 'set_engaged_opponent_strength_attack_power_zero' || c0?.attribute !== '力量') return false;
  }
  if (modifier.id === EMIYA_RHO_AIAS_MODIFIER_ID || str(rawAbility.id) === EMIYA_RHO_AIAS_ABILITY) {
    if (!isExactEmiyaRhoAiasRoute(cardId, rawAbility.id) ||
        modifier.id !== EMIYA_RHO_AIAS_MODIFIER_ID || c0?.attribute !== '迅捷') return false;
  }
  const isNotMagic = !!c0 && str(c0.type) === 'not' && Object.keys(c0).every((key) => ['type', 'condition'].includes(key)) &&
    str(node(c0.condition).type) === 'has_attribute' && str(node(c0.condition).attribute) === '魔术' &&
    Object.keys(node(c0.condition)).every((key) => ['type', 'attribute'].includes(key));
  const validConstraint = constraints.length === 1 && (
    (str(c0!.type) === 'has_attribute' && str(c0!.attribute) === '魔术' &&
      Object.keys(c0!).every((key) => ['type', 'attribute'].includes(key))) ||
    (isExactWindKingStrengthRoute(cardId,rawAbility.id) &&
     modifier.id === 'set_engaged_opponent_strength_attack_power_zero' && modifier.operation === 'set' && modifier.value === 0 &&
     nodes(rawAbility.conditions).length === 0 && str(c0!.type) === 'has_attribute' && str(c0!.attribute) === '力量' &&
     Object.keys(c0!).every(key => ['type','attribute'].includes(key))) ||
    (isExactEmiyaRhoAiasRoute(cardId, rawAbility.id) &&
     modifier.id === EMIYA_RHO_AIAS_MODIFIER_ID && modifier.operation === 'set' && modifier.value === 0 &&
     nodes(rawAbility.conditions).length === 0 && str(c0!.type) === 'has_attribute' && str(c0!.attribute) === '迅捷' &&
     Object.keys(c0!).every(key => ['type', 'attribute'].includes(key))) ||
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




















export const MORDRED_HELM = 'servant.mordred.skill.sc-mordred-1';
export const MORDRED_HELM_PLAY = MORDRED_HELM + '.close-and-play';
export const MORDRED_HELM_EFFECT = 'mordred_close_helm_paid_combat_play';
export function isMordredHelmPlay(a: AuthoringAbility, id: string): boolean {
  return id === MORDRED_HELM && a.id === MORDRED_HELM_PLAY && a.kind === 'phase_action' &&
    a.activation.phase === 'combat' && a.activation.opens === 'controller_combat_action_window' &&
    a.activation.requiresSourceState === 'active' && Object.keys(a.activation).length === 3 &&
    a.execution.mode === 'automatic' && [a.targets,a.cost,a.conditions,a.ruleModifiers,a.creates].every(v => v.length === 0) &&
    [a.lifecycle,a.limit,a.visibility].every(v => Object.keys(v).length === 0) &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window' &&
    Object.keys(a.responseWindow).length === 2 && a.effects.length === 1 &&
    a.effects[0]?.type === MORDRED_HELM_EFFECT && Object.keys(a.effects[0]).length === 1;
}
export const MORDRED_NP = 'servant.mordred.skill.sc-mordred-2';
export const MORDRED_LOSS_REFUND = MORDRED_NP + '.unpreventable-loss-refund';
export const MORDRED_REFUND_EFFECT = 'refund_mordred_burst_after_actual_loss';
export function isMordredLossRefund(a: AuthoringAbility, id: string): boolean {
  return id === MORDRED_NP && a.id === MORDRED_LOSS_REFUND && a.kind === 'forced_trigger' &&
    a.activation.trigger === 'after_controller_loses_battle' && a.activation.requiresSourceState === 'active' &&
    Object.keys(a.activation).length === 2 && a.execution.mode === 'automatic' &&
    [a.targets,a.cost,a.conditions,a.ruleModifiers,a.creates].every(v => v.length === 0) &&
    [a.lifecycle,a.limit,a.visibility].every(v => Object.keys(v).length === 0) &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window' &&
    Object.keys(a.responseWindow).length === 2 && a.effects.length === 1 &&
    a.effects[0]?.type === MORDRED_REFUND_EFFECT && Object.keys(a.effects[0]).length === 1;
}

export const BOUDICA_OATH_CARD='servant.boudica.skill.sc-boudica-2';
export const BOUDICA_OATH_LOSS=BOUDICA_OATH_CARD+'.loss-penalty';
export function isBoudicaOathLoss(a:AuthoringAbility,id:string):boolean {
  const e=a.effects[0];
  return id===BOUDICA_OATH_CARD && a.id===BOUDICA_OATH_LOSS && a.kind==='forced_trigger' &&
    a.activation.trigger==='after_controller_loses_battle' && a.activation.requiresSourceState==='active' &&
    Object.keys(a.activation).length===2 && a.execution.mode==='automatic' &&
    [a.targets,a.cost,a.conditions,a.ruleModifiers,a.creates].every(v=>v.length===0) &&
    [a.lifecycle,a.limit,a.visibility].every(v=>Object.keys(v).length===0) &&
    a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window' &&
    Object.keys(a.responseWindow).length===2 && a.effects.length===1 &&
    e?.type==='adjust_victory_points' && e.amount===-1 && Object.keys(e).length===2;
}
export const BOUDICA_OATH_ADVANCE=BOUDICA_OATH_CARD+'.discard-luck-and-power';
export const BOUDICA_OATH_ARM='arm_boudica_oath_round_outcome';
export function isBoudicaOathAdvance(a:AuthoringAbility,id:string):boolean {
  const t=a.targets[0],scope=node(t?.scope),count=node(t?.count),filter=nodes(t?.constraints);
  const [move,draw,arm]=a.effects,zone=node(move?.to), options=nodes(filter[0]?.conditions);
  return id===BOUDICA_OATH_CARD && a.id===BOUDICA_OATH_ADVANCE && a.kind==='passive' &&
    a.activation.phase==='advance' && a.activation.opens==='controller_action_window' && Object.keys(a.activation).length===2 &&
    a.execution.mode==='automatic' && [a.cost,a.conditions,a.ruleModifiers,a.creates,a.bindings??[]].every(v=>!v.length) &&
    [a.lifecycle,a.limit,a.visibility].every(v=>!Object.keys(v).length) &&
    a.targets.length===1 && t?.id==='luck' && t.type==='card_instance' && Object.keys(t).length===5 &&
    scope.zone==='hand' && scope.owner==='controller' && Object.keys(scope).length===2 &&
    count.min===1 && count.max===1 && Object.keys(count).length===2 &&
    filter.length===1 && filter[0]?.type==='or' && Object.keys(filter[0]).length===2 &&
    options.length===2 && ['basic.luck','card.luck'].every(cardId=>options.some(x=>
      x.type==='has_card_id' && x.cardId===cardId && Object.keys(x).length===2)) &&
    a.effects.length===3 && move?.type==='move_card' && move.target==='luck' && Object.keys(move).length===3 &&
    zone.zone==='discard' && Object.keys(zone).length===1 &&
    draw?.type==='draw_cards' && draw.count===1 && Object.keys(draw).length===2 &&
    arm?.type===BOUDICA_OATH_ARM && Object.keys(arm).length===1;
}

export const ENKIDU_ARMAMENT_CARD='servant.enkidu.skill.sc-enkidu-1';
export const ENKIDU_ARMAMENT_STACK='sc-enkidu-1.stack';
export const ENKIDU_ARMAMENT_HAND='enkidu-armament-hand';
export const ENKIDU_ARMAMENT_STACK_EFFECT='enkidu_armament_stack_basic';
export function isEnkiduArmamentStack(a:AuthoringAbility, cardId:string):boolean {
 const t=a.targets[0], scope=node(t?.scope), count=node(t?.count), e=a.effects[0];
 return cardId===ENKIDU_ARMAMENT_CARD && a.id===ENKIDU_ARMAMENT_STACK && a.kind==='phase_action' &&
  a.activation.phase==='action' && a.activation.opens==='controller_action_window' &&
  a.activation.requiresSourceState==='active' && Object.keys(a.activation).length===3 &&
  a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
  a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window' && Object.keys(a.responseWindow).length===2 &&
  [a.conditions,a.cost,a.ruleModifiers,a.creates,a.bindings??[]].every(v=>v.length===0) &&
  [a.limit,a.lifecycle,a.visibility].every(v=>Object.keys(v).length===0) &&
  a.targets.length===1 && t?.type==='card_instance' && t.id===ENKIDU_ARMAMENT_HAND && Object.keys(t).length===4 &&
  scope.zone==='hand' && scope.owner==='controller' && Object.keys(scope).length===2 &&
  count.min===1 && count.max===1 && Object.keys(count).length===2 &&
  a.effects.length===1 && e?.type===ENKIDU_ARMAMENT_STACK_EFFECT && e.targetRef===ENKIDU_ARMAMENT_HAND && Object.keys(e).length===2;
}
export const ENKIDU_ARMAMENT_DISCARD='sc-enkidu-1.discard-top';
export const ENKIDU_ARMAMENT_PREFIX='enkidu-armament-prefix';
export const ENKIDU_ARMAMENT_DISCARD_EFFECT='enkidu_armament_discard_prefix';
export function isEnkiduArmamentDiscard(a:AuthoringAbility, cardId:string):boolean {
 const t=a.targets[0], scope=node(t?.scope), count=node(t?.count), e=a.effects[0];
 return cardId===ENKIDU_ARMAMENT_CARD && a.id===ENKIDU_ARMAMENT_DISCARD && a.kind==='phase_action' &&
  a.activation.phase==='action' && a.activation.opens==='controller_action_window' && Object.keys(a.activation).length===2 &&
  a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
  a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window' && Object.keys(a.responseWindow).length===2 &&
  [a.conditions,a.cost,a.ruleModifiers,a.creates,a.bindings??[]].every(v=>v.length===0) &&
  [a.limit,a.lifecycle,a.visibility].every(v=>Object.keys(v).length===0) &&
  a.targets.length===1 && t?.type==='card_instance' && t.id===ENKIDU_ARMAMENT_PREFIX && Object.keys(t).length===4 &&
  scope.zone==='enkidu_stack' && scope.owner==='controller' && Object.keys(scope).length===2 &&
  count.min===0 && count.max===Number.MAX_SAFE_INTEGER && Object.keys(count).length===2 &&
  a.effects.length===1 && e?.type===ENKIDU_ARMAMENT_DISCARD_EFFECT && e.targetRef===ENKIDU_ARMAMENT_PREFIX && Object.keys(e).length===2;
}
export const ENKIDU_CHAINS_CARD='servant.enkidu.skill.sc-enkidu-2';
export const ENKIDU_ENUMA='sc-enkidu-2.enuma-choice';

export const MEDUSA_BELLEROPHON_CARD='servant.medusa.skill.sc-medusa-np';
export const MEDUSA_BELLEROPHON_ABILITY='sc-medusa-np.bellerophon-two-terrain';
export const MEDUSA_BELLEROPHON_TARGET='bellerophon-destination-terrain';
export const MEDUSA_BELLEROPHON_EFFECT='bellerophon_choose_two_terrain';
export function isMedusaBellerophon(a:AuthoringAbility, cardId:string):boolean {
  const t=a.targets[0], e=a.effects[0], opts=nodes(t?.options), count=node(t?.count);
  return cardId===MEDUSA_BELLEROPHON_CARD && a.id===MEDUSA_BELLEROPHON_ABILITY && a.kind==='phase_action' &&
    a.activation.phase==='action' && a.activation.opens==='controller_action_window' &&
    a.activation.requiresSourceState==='active' && Object.keys(a.activation).length===3 &&
    a.execution.mode==='automatic' && a.execution.allowedOperations.length===0 &&
    [a.cost,a.conditions,a.creates,a.ruleModifiers,a.bindings??[]].every(x=>x.length===0) &&
    [a.visibility,a.limit,a.lifecycle].every(x=>Object.keys(x).length===0) &&
    a.targets.length===1 && t?.type==='choice' && t.id===MEDUSA_BELLEROPHON_TARGET && Object.keys(t).length===4 &&
    count.min===1 && count.max===1 && Object.keys(count).length===2 &&
    opts.length===1 && opts[0]?.id==='runtime' && typeof opts[0]?.label==='string' && Object.keys(opts[0]!).length===2 &&
    a.effects.length===1 && e?.type===MEDUSA_BELLEROPHON_EFFECT && e.targetRef===MEDUSA_BELLEROPHON_TARGET &&
    Object.keys(e).length===2;
}
export const ENKIDU_ENUMA_OPTION='enkidu-enuma-option';
export const ENKIDU_ENUMA_COMPANION='enkidu-enuma-companion';
export const ENKIDU_ENUMA_DOUBLE='enkidu_enuma_double_companion';
export const ENKIDU_ENUMA_LOCK='enkidu_enuma_lock_battlefield';
export function isEnkiduEnuma(a:AuthoringAbility, cardId:string):boolean {
 const [choice,target]=a.targets, branch=a.effects[0], branches=nodes(branch?.branches), scope=node(target?.scope);
 const options=nodes(choice?.options), pick=(t:RuleNode|undefined)=>node(t?.count).min===1 && node(t?.count).max===1 && Object.keys(node(t?.count)).length===2;
 const mode=(i:number,id:string,effect:string,ref?:string)=>{
  const b=branches[i], gate=node(b?.if), results=nodes(b?.then), e=results[0];
  return !!b && Object.keys(b).length===2 && gate.type==='choice_is' && gate.choiceId===ENKIDU_ENUMA_OPTION && gate.value===id &&
    Object.keys(gate).length===3 && results.length===1 && e?.type===effect &&
    Object.keys(e).length===(ref?2:1) && (!ref || e.targetRef===ref);
 };
 return cardId===ENKIDU_CHAINS_CARD && a.id===ENKIDU_ENUMA && a.kind==='phase_action' &&
  a.activation.phase==='action' && a.activation.opens==='controller_action_window' &&
  a.activation.requiresSourceState==='active' && Object.keys(a.activation).length===3 &&
  a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
  a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window' && Object.keys(a.responseWindow).length===2 &&
  [a.conditions,a.cost,a.ruleModifiers,a.creates,a.bindings??[]].every(v=>!v.length) &&
  [a.limit,a.lifecycle,a.visibility].every(v=>!Object.keys(v).length) &&
  a.targets.length===2 && choice?.type==='choice' && choice.id===ENKIDU_ENUMA_OPTION && Object.keys(choice).length===4 && pick(choice) &&
  options.length===2 && options[0]?.id==='double' && options[1]?.id==='lock' &&
  options.every(o=>Object.keys(o).length===2 && typeof o.label==='string' && o.label.length>0) &&
  target?.type==='card_instance' && target.id===ENKIDU_ENUMA_COMPANION && Object.keys(target).length===4 && pick(target) &&
  scope.zone==='attack_area' && scope.owner==='controller' && Object.keys(scope).length===2 &&
  a.effects.length===1 && branch?.type==='branch' && Object.keys(branch).length===2 && branches.length===2 &&
  mode(0,'double',ENKIDU_ENUMA_DOUBLE,ENKIDU_ENUMA_COMPANION) && mode(1,'lock',ENKIDU_ENUMA_LOCK);
}
export const ENKIDU_CHAINS_ABILITY='sc-enkidu-2.chains-of-heaven';
export const ENKIDU_CHAINS_EFFECT='bind_engaged_opponents_noble_phantasms';
export function isEnkiduChains(a:AuthoringAbility,id:string):boolean {
  const t=a.targets[0],c=node(t?.count),e=a.effects[0];
  return id===ENKIDU_CHAINS_CARD && a.id===ENKIDU_CHAINS_ABILITY && a.kind==='phase_action' &&
    a.execution.mode==='automatic' && a.activation.phase==='combat' &&
    a.activation.opens==='controller_combat_action_window' && a.activation.requiresSourceState==='active' &&
    Object.keys(a.activation).length===3 &&
    [a.cost,a.conditions,a.ruleModifiers,a.creates].every(v=>v.length===0) &&
    [a.limit,a.lifecycle,a.visibility].every(v=>Object.keys(v).length===0) &&
    a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window' && Object.keys(a.responseWindow).length===2 &&
    a.targets.length===1 && t?.id==='opponents' && t.type==='player' && t.selector==='engaged_opponents' &&
    t.selection==='all' && c.min===0 && c.max===6 && Object.keys(c).length===2 && Object.keys(t).length===5 &&
    a.effects.length===1 && e?.type===ENKIDU_CHAINS_EFFECT && e.targetRef==='opponents' && Object.keys(e).length===2;
}
export const SHUTEN_DELIRIUM_CARD='servant.shuten.skill.sc-shuten-2';
export const SHUTEN_DELIRIUM='grant_per_game_play_limit_to_active_basic_attacks_at_source_battlefield';
export function isShutenDelirium(a:AuthoringAbility,id:string):boolean {
  const e=a.effects[0];
  return id===SHUTEN_DELIRIUM_CARD && a.id==='sc-shuten-2.delirium' && a.kind==='forced_trigger' &&
    a.execution.mode==='automatic' && a.activation.trigger==='controller_combat_action_window' &&
    a.activation.requiresSourceState==='active' && Object.keys(a.activation).length===2 &&
    [a.cost,a.conditions,a.targets,a.creates,a.ruleModifiers,a.bindings??[]].every(x=>!x.length) &&
    [a.limit,a.lifecycle].every(x=>!Object.keys(x).length) &&
    a.effects.length===1 && e?.type===SHUTEN_DELIRIUM && Object.keys(e).length===1;
}

export const SHUTEN_BANQUET='servant.shuten.skill.sc-shuten-1';
export const SHUTEN_PLACE='place_shuten_banquet_at_chosen_battlefield';
export const SHUTEN_PAYOUT='settle_shuten_banquet_vp';
export const SHUTEN_RETURN='return_shuten_banquet_to_skill_at_round_end';
export function isShutenBanquetAbility(a:AuthoringAbility,id:string):boolean {
  if(id!==SHUTEN_BANQUET || a.execution.mode!=='automatic' || ![a.cost,a.conditions,a.creates,a.ruleModifiers].every(x=>!x.length)) return false;
  const t=a.targets[0],e=a.effects[0],c=node(t?.count);
  if(a.id==='sc-shuten-1.place-banquet') return a.kind==='phase_action' &&
    a.activation.phase==='preparation' && a.activation.opens==='controller_action_window' && Object.keys(a.activation).length===2 &&
    a.targets.length===1 && t?.id==='banquet-battlefield' && t.type==='location' && c.min===1 && c.max===1 &&
    Object.keys(t).length===3 && Object.keys(c).length===2 && a.effects.length===1 &&
    e?.type===SHUTEN_PLACE && e.target===t.id && Object.keys(e).length===2;
  if(a.id==='sc-shuten-1.battle-end-vp') return a.kind==='forced_trigger' &&
    a.activation.trigger==='after_battle_ended' && a.activation.requiresSourceState==='active' && Object.keys(a.activation).length===2 &&
    !a.targets.length && a.effects.length===1 && e?.type===SHUTEN_PAYOUT && Object.keys(e).length===1;
  return a.id==='sc-shuten-1.round-cleanup' && a.kind==='forced_trigger' && a.activation.trigger==='round_end' &&
    a.activation.requiresSourceState==='active' && !a.targets.length && a.effects.length===1 && e?.type===SHUTEN_RETURN && Object.keys(e).length===1;
}
export const NERO_ORDER='schedule_round_turn_order_position';
export const NERO_ORDER_SOURCE='servant.nero.skill.sc-nero-3';
export function isNeroPreparationOrder(a:AuthoringAbility, cardId:string):boolean {
  const t=a.targets[0], e=a.effects[0], opts=nodes(t?.options), guard=a.conditions[0], zones=nodes(guard?.conditions);
  const shape=(x:RuleNode,keys:string[])=>Object.keys(x).length===keys.length && Object.keys(x).every(k=>keys.includes(k));
  return cardId===NERO_ORDER_SOURCE && a.id==='sc-nero-3.emperor-privilege' && a.kind==='passive' &&
    a.execution.mode==='automatic' && a.activation.phase==='preparation' && shape(a.activation,['phase']) &&
    a.conditions.length===1 && guard?.type==='or' && shape(guard,['type','conditions']) && zones.length===2 &&
    zones.every((z,j)=>z.type==='source_card_in_zone' && z.zone===['hand','skill'][j] && shape(z,['type','zone'])) &&
    a.targets.length===1 && t?.id==='position' && t.type==='choice' && shape(t,['id','type','count','options']) &&
    shape(node(t.count),['min','max']) && node(t.count).min===1 && node(t.count).max===1 &&
    opts.length===2 && opts.every((x,j)=>x.id===['first','last'][j] && !!str(x.label) && shape(x,['id','label'])) &&
    [a.cost,a.creates,a.ruleModifiers].every(x=>x.length===0) && shape(a.lifecycle,[]) &&
    a.limit.type==='per_round' && a.limit.uses===1 && a.limit.scope==='this_card' && shape(a.limit,['type','uses','scope']) &&
    a.effects.length===1 && e?.type===NERO_ORDER && e.target==='position' && shape(e,['type','target']);
}
export const ARTHUR_GROWTH = 'remove_arthur_skills_to_grow_excalibur';
export const ARTHUR_EXCALIBUR = 'servant.arthur.skill.sc-arthur-1';
export const ARTHUR_SKILLS = [ARTHUR_EXCALIBUR, 'servant.arthur.skill.sc-arthur-3', 'servant.arthur.skill.sc-arthur-2'];
export function isArthurExcaliburGrowth(a: AuthoringAbility, cardId: string): boolean {
  const act=node(a.activation), t=nodes(a.targets)[0], e=nodes(a.effects)[0], scope=node(t?.scope), c=nodes(t?.constraints)[0];
  const keys=(x:RuleNode, valid:string[])=>Object.keys(x).length===valid.length && Object.keys(x).every(k=>valid.includes(k));
  return cardId===ARTHUR_EXCALIBUR && a.id==='sc-arthur-1.excalibur' && a.kind==='phase_action' &&
    node(a.execution).mode==='automatic' && keys(act,['phase','opens','requiresSourceState']) &&
    act.phase==='action' && act.opens==='controller_action_window' && act.requiresSourceState==='active' &&
    [a.conditions,a.cost,a.creates,a.ruleModifiers,a.bindings].every(x=>nodes(x).length===0) &&
    Object.keys(node(a.limit)).length===0 && Object.keys(node(a.lifecycle)).length===0 &&
    nodes(a.targets).length===1 && t?.id==='skills' && t.type==='card_instance' &&
    keys(t,['id','type','scope','count','constraints']) && keys(scope,['zone','owner','controller']) &&
    scope.owner==='controller' && scope.controller==='self' && Array.isArray(scope.zone) &&
    scope.zone.join(',')==='skill,attack_area,hand,deck,discard' && keys(node(t.count),['min','max']) &&
    node(t.count).min===0 && node(t.count).max===3 && nodes(t.constraints).length===1 && c?.type==='or' &&
    keys(c,['type','conditions']) && nodes(c.conditions).length===3 && nodes(c.conditions).every((q,j)=>
      q.type==='has_card_id' && q.cardId===ARTHUR_SKILLS[j] && keys(q,['type','cardId'])) &&
    nodes(a.effects).length===1 && e?.type===ARTHUR_GROWTH && e.target==='skills' && keys(e,['type','target']);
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
  const beastId=beast999StoredPowerId(card);
  if (isStoredCardValueId(beastId)) ids.add(beastId);
  if (isGilBabylonChoiceCost(str(card.id), node(card.cardFace))) ids.add(GIL_BABYLON_CHOICE);
  if(card.id===SEI_S1&&isRedSkillCard(card as unknown as AuthoringCard)&&
    (card.ownerId===SEI||node(card.owner).type==='servant'&&node(card.owner).id===SEI)&&nodes(card.abilities).some(a=>{
    const activation=node(a.activation),effects=nodes(a.effects);
    return a.id===SEI_SPRING_PLAY_ABILITY&&a.kind==='forced_trigger'&&node(a.execution).mode==='automatic'&&
      activation.trigger==='on_card_played'&&activation.opens==='immediate'&&activation.requiresSourceState==='active'&&Object.keys(activation).length===3&&
      effects.length===1&&effects[0]?.type===SEI_SPRING_PLAY_EFFECT&&Object.keys(effects[0]!).length===1;
  }))ids.add(SEI_SPRING_POWER_KEY);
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
  containsOwnerSelfNode, containsInvalidServantTrueNameHide, containsRevealHandRoundPowerEffect, isAcceptedRevealHandRoundPowerAbility, isRevealHandRoundPowerEffect,
  isSameLocationAbilityImmunity, isSourcePlayVpLossAbility, isTemporaryConcealmentAbility, REVEAL_HAND_ROUND_POWER_EFFECT,
  SOURCE_PLAY_VP_LOSS, TEMPORARY_SERVANT_CONCEALMENT,
} from './owner-self-mechanics';

export function isNeroPrimordialFire(a: AuthoringAbility): boolean {
  const [draw,play,remove]=a.effects, t=a.targets[0], scope=node(t?.scope), n=node(t?.count);
  return a.id==='sc-nero-2.primordial-fire' && a.kind==='phase_action' && a.execution.mode==='automatic' &&
    a.activation.phase==='action' && a.activation.opens==='controller_action_window' && a.activation.requiresSourceState==='active' &&
    a.targets.length===1 && t?.id==='selected_attacks' && t.type==='card_instance' &&
    scope.zone==='hand' && scope.owner==='controller' && scope.controller==='self' &&
    t.visibility==='private_to_controller' && t.distinctBasePower===true &&
    n.min===0 && n.max===Number.MAX_SAFE_INTEGER && nodes(t.constraints).length===1 && nodes(t.constraints)[0]?.type==='is_attack' &&
    a.effects.length===3 && draw?.type==='draw_cards' && draw.count===2 && Object.keys(draw).length===2 &&
    play?.type==='play_selected_cards' && play.target===t.id && Object.keys(play).length===2 &&
    remove?.type==='move_all_remaining' && remove.from==='hand' && node(remove.to).zone==='removed_from_game' &&
    Object.keys(remove).length===3 && Object.keys(node(remove.to)).length===1 &&
    [a.conditions,a.cost,a.creates,a.ruleModifiers,a.bindings??[]].every(list=>list.length===0) &&
    [a.lifecycle,a.limit,a.visibility].every(record=>Object.keys(record).length===0);
}

const supportedTypes = new Set(['goredolf_declare_fist_warning','goredolf_commit_resolve','definition_side_deck_setup','definition_side_deck_mana_draw_rule','definition_side_deck_play_action','definition_side_deck_discard_for_mana','definition_side_deck_delayed_draw_discard','definition_side_deck_battle_loss_draw','definition_side_deck_discard_all_source_power','source_opponent_count_power','same_battlefield_definition_power_zero','definition_side_deck_one_shot_choice','definition_side_deck_unlimited_play','definition_side_deck_pay_mana_draw','defeat_engaged_definition_controller','unsealed_engaged_opponent_power_penalty','forward_move_source_power','discard_location_event_by_vp','definition_side_deck_virtual_command_seal',PERSISTENT_LOCATION_TERRAIN_REPLACE_INCREMENT_EFFECT,EFFECTIVE_LOCATION_SAME_LOCATION_RESTRICTIONS_EFFECT,RECYCLE_ACTIVE_BASIC_FOR_PRINTED_COST_MANA_EFFECT,...amakusaLinkedEffects, 'seed_attached_supply', 'play_attached_supply_definition','arm_movement_competition_suppression',
  WORKSHOP, TIGER,
  PROVISION_DEFINITION_SKILL_EFFECT, REMOVE_DEFINITION_SKILL_ON_FIRST_MANA_CROSSING_EFFECT,
  REACTIVE_OPPONENT_VP_MANA_CONVERSION_EFFECT, BIND_ENGAGED_OPPONENT_ROUND_RULE_EFFECT,
  GRANT_OPPONENT_BATTLE_WINNERS_VP_EFFECT,
  'controller_not_deployed_at_current_battlefield_this_round',
  SWITCH_ROUND_SKILL_PROFILE_EFFECT, ROUND_CURRENT_LOCATION_TERRAIN_BONUS_EFFECT, ROUND_SKILL_CARD_POWER_BONUS_EFFECT, ROUND_PROFILE_DETERMINATION_REWARD_EFFECT,
  'victory_points_greater_than_controller',
OPPONENT_CARD_ZONE_PROTECTION,
  'logical_day_cycle_initialize', 'logical_day_cycle_advance', 'round_is_climax', 'logical_day_definition_play_override', 'source_bound_definition_persistence_override', 'logical_day_cycle_awaken', 'restore_command_seals_return_definition_to_skill', 'logical_day_cycle_schedule_reset', 'logical_day_cycle_resolve_reset', 'logical_cycle_awake_is', 'logical_day_is', 'join_source_skill_card_to_attack_zero_cost', 'arm_next_opponent_attribute_use_defeat', 'event_source_card_is_source',
  'bind_private_round_player', 'is_private_round_player', 'controller_won_with_private_round_player',
  'schedule_on_selected_battle_loss',
  MEDUSA_BELLEROPHON_EFFECT,
  ENKIDU_ARMAMENT_STACK_EFFECT, ENKIDU_ARMAMENT_DISCARD_EFFECT, ENKIDU_ENUMA_DOUBLE, ENKIDU_ENUMA_LOCK,

  TIMED_GLOBAL_RESOURCE_SUPPRESSION,
  'edison_galvanic_battery', 'edison_mass_production', 'edison_wfd_has_battle_magic', 'kotarou_offer_stratagem', 'kotarou_used_presence_concealment', 'nursery_grief_matches_engaged_basic', 'ryouma_discard_strength_for_power',
    'ryouma_matched_batch_offer', 'ryouma_blade_agility_bonus', 'ryouma_blade_was_used', 'molay_is_foreigner', 'molay_pilgrimage_close', 'molay_special_penalty',
    'molay_friday_after_loss', 'molay_friday_preparation', 'molay_tempt_location',
  'drain_entering_opponent_mana', 'grant_same_location_mana_then_close_source', SIEG_GALVANISM_EFFECT, SIEG_SYNC_EFFECT,
  ENCOUNTER_DISCARD_POWER_EFFECT,
  BATTLE_LUCK_CLOSE_DRAW_PLAY_EFFECT,
  REVEAL_HAND_ROUND_POWER_EFFECT, REVEAL_SELECTED_HAND_FOR_PRINTED_POWER, SOURCE_PLAY_VP_LOSS, TEMPORARY_SERVANT_CONCEALMENT,
  RELOCATE_DEFINITION_SET_WITHOUT_PLAY_EFFECT, RECALL_ACTIVE_DEFINITION_AND_JOIN_SOURCE_EFFECT,
  RETRIGGER_ACTIVE_DEFINITION_SET_PLAY_EFFECTS, 'card_count_at_least',
  CARD_PLAY_COMMAND_SEAL_COST_EFFECT, DEFEAT_ALL_ENGAGED_OPPONENTS_EFFECT, JOINT_OTHER_ATTACK_MODIFIER_EFFECT,
  CUTTING_COST, CUTTING_DISCARD, VOID_DEFEAT_EFFECT, RYOUGI_ASCENSION_MARKER, SAME_BATTLEFIELD_TURN_ORDER_ATTACK_EFFECT,
  ARM_OPPONENT_ACTION_REACTION_COUNTER_EFFECT, HALVE_REACTION_COUNTER_AFTER_BATTLE_EFFECT,
  SPEND_REACTION_COUNTER_MOVE_ONE_EFFECT, SPEND_REACTION_COUNTER_PLAY_TOP_EFFECT, SPEND_REACTION_COUNTER_PLAY_HAND_FREE_EFFECT,
  PAY_MANA_GAIN_REACTION_COUNTER_EFFECT, DOUBLE_SOURCE_BASE_POWER_IF_MOVED_EFFECT, 'effect_playable_face_up',
  AUTOMATIC_RECYCLE_KEEP_GAIN_COUNTER_EFFECT, SPEND_COUNTER_IGNORE_BATTLE_LOSS_EFFECT,
  DISCARD_BASIC_REPLAY_COUNTER_EFFECT, PHYSICAL_CARD_REPLAY_GROWTH_EFFECT,
  SAME_LOCATION_MANA_SPEND_REWARD_EFFECT, SELF_MANA_OVERFLOW_POWER_CLOSE_EFFECT, OPPONENT_MANA_OVERFLOW_DEFEAT_EFFECT, LOSE_ALL_MANA_ROUND_POWER_EFFECT, GRANT_SAME_LOCATION_OPPONENTS_MANA_EFFECT,
  UNCLAIMED_TERRAIN, TERRAIN_UPKEEP, MASTER_ASCENSION_UNLOCK_EFFECT, ARTOIRA_BASIC_EFFECT, ARTOIRA_CLIMAX_EFFECT, SAKURA_CHALICE_MARKER, SAKURA_CORROSION_MARKER, MAIYA_DESSERT_EFFECT, ROCHE_ASCENSION_EFFECT, SHINJI_GRAIL_MARKER, CIEL_DOCTRINE_MARKER, CIEL_STRENGTH_MARKER, RANI_MARKER, NAMED_OPTIONAL_ATTACK, 'battery_access_marker', 'battery_workshop_available', 'battery_commit_use',
  'apply_defeat_status', 'flip_tengen_face', 'set_first_release_marker_face', 'claim_unowned_wheel', 'store_card_value', 'close_cards', 'copy_temporary_attack', 'create_temporary_attack',
  'replace_phase_abilities', 'schedule_at_player_action_end',
  'play_card_group',
  'merge_current_location_with_moon', 'localize_moon_event_until_battle_end', 'resolve_slot_discards', 'exchange_local_moon_events', 'repeat_committed_attack_ability', 'exchange_if_higher_current_power', 'allow_own_action_abilities_in_combat', 'departure_attack_or_defeat', 'penalize_effect_defeat', 'remember_attack_at_power_settlement', 'choose_baji_jin', 'activate_baji_until_defeat', 'toggle_baji_or_expire_peak', 'arm_ceil_half_power_defeat', 'cap_battle_attacks', 'each_player_preserves_attack', 'zero_unmatched_basic_attribute_attacks', 'play_shown_matching_basics_then_close', 'reveal_hands', 'play_revealed_card', 'close_active_controlled_card', 'schedule_round_bonus',
  'controller_vp_at_least', 'karna_spend_vp_for_mana_and_power', 'karna_zero_opponent_basic_attacks', 'karna_arm_losers_next_round_defeat',
  'elizabeth_has_volume', 'elizabeth_in_contested_battle', 'elizabeth_adjust_volume', 'elizabeth_stage_total_power', 'elizabeth_heavenly_voice', 'elizabeth_iron_maiden_settle',
  'caenis_is_female_form', 'caenis_is_male_form', 'caenis_wings_unused_this_round', 'caenis_advance_close_for_mana', 'caenis_boost_maelstrom', 'caenis_male_wings_surge', 'caenis_swap_with_recon', 'caenis_maelstrom_debuff',
  'ivan_steal_mana_eligible', 'ivan_steal_mana', 'ivan_tsar_wrath', 'ivan_banish_target_movable', 'ivan_beast_banish_and_surge',
  'mandricardo_durandal_double_and_remove',
  'controller_true_name_hidden', 'gareth_wolf_has_draws', 'gareth_crown_of_glory', 'gareth_wolf_sleepless', 'gareth_discard_magic_basic_play_cost', 'gareth_mana_overload',
  'parvati_at_elimination_risk', 'parvati_ashes_of_kama_boost', 'parvati_imaginary_draw_optional_discard', 'parvati_imaginary_around', 'parvati_trishula_play', 'parvati_trishula_armed',
  'lionking_blessing_of_world_end', 'lionking_remove_battlefield_events',
  'controller_alone_at_battlefield', 'claim_and_discard_location_events', 'any_enabled_location',
  'skill_zone_mana_at_least', 'played_with_basic_attack', 'draw_cards', 'play_selected_cards', 'base_power_at_most',
  PARTICIPANT_DISPUTE_EFFECT,DRAW_BONUS,SHIFT_REFILL,LIVE_PUBLIC_HAND,'reveal_information', 'set_zone_visibility', 'look_at_deck_top', 'move_card', 'move_all_remaining', AMAKUSA_BORROW_EFFECT,
  'controlled_by_battle_participant', 'exchange_cards_to_hands',
  'shuffle_zone_into_deck', 'shuffle_deck', 'shuffle_matching_discard_into_deck', 'additional_discard_play_cost', 'adjust_mana', 'adjust_victory_points', 'move_player', 'branch',
  'create_card', 'pay_mana', ...fixedResourceCostTypes, 'move_source_card', 'integer', 'lte', 'gt', 'exists_target', 'played_this_round',
  'distinct_battle_attack_name_from_previous', 'above_controller_highest_active_attack', 'or', 'and', 'not', 'not_card_type', 'robin_no_other_skill_in_batch', 'is_attack', 'has_attribute', 'not_source_card', 'has_card_id',
  'source_card_in_zone', 'controller_at_location_kind', 'reachable_along_arrows', 'can_adjust_mana', 'controller_all_attacks_face_down_this_round',
  'forbid_other_players_at_active_source_location_mana_gain', 'set_source_location_basic_base_power_multiplier_from_choice',
  'romulus_disarm_entering_opponent', 'romulus_boost_skills', 'romulus_grant_rome', 'romulus_rome_victory', 'romulus_all_battle_opponents_are_rome',
  CIEL_CREMATION_MARKER, 'source_revealed', 'all_in_game_skills_face_up', 'battle_winner_turned_skill_face_up_this_round', 'grant_controller_basic_attack_double_base_remove_action_while_source_revealed', 'gain_attribute_if_owned_definition_revealed', 'gain_mana_equal_selected_card_paid_cost', 'controlled_by_event_battle_opponent_at_controller_location',
  'moon_event_available', 'castle_has_committed_attack_ability', 'baji_can_set_jin', 'baji_can_release_jin', 'baji_inactive', 'controller_has_active_basic_attribute', 'event_played_card_has_attribute', 'source_reversed', 'transform_event_source_card',
  'event_location_is',

  'winner_faced_stronger_matching_attack', 'controller_won_battle', 'controller_sole_winner', 'controller_mana_at_least', 'min_mana',
  // New types for 5 servants
  ...gravityNpActions.map(row=>row[1]),
  'opponents_random_discard',
  'choice',
  'create_status', 'has_player_status', 'apply_player_status', 'controller_won_terminal_battle', 'terrain_multiplier', 'controller_seat_in_first_half', EMIYA_UBW_BUILD_EFFECT,
  ARJUNA_BLESSED_HERO_EFFECT, ARJUNA_PROPHECY_EFFECT, ARJUNA_JUDGMENT_EFFECT,
  ...MEAL_EFFECTS,...REINES_EFFECTS,...KARIYA_EFFECTS,KADOC_EFFECT,ARCUEID_EFFECT,ARCUEID_REQUIREMENT,TOHNO_EFFECT,...Object.values(SHIKI_CONTRACTS).map(c=>c.effect),
  ASHWATTHAMA_CURSE_EFFECT, ASHWATTHAMA_ANGER_EFFECT, ASHWATTHAMA_TIME_EFFECT, ASHWATTHAMA_DUST_EFFECT,
  'controller_at_battlefield', 'controller_engaged_in_battle', 'engaged_opponent_has_higher_victory_points', ARM_BATTLE_CO_VICTORY, EVENT_CHALLENGE, CONTROLLER_CHALLENGED_EVENT_HERE, CAPTURE_NEXT_ACTION_SKILL, 'increase_this_card_mana_cost', SABER_ARM_WIN, SABER_DECLARE_WIN, ROBIN_BOW_EFFECT, ARTHUR_GROWTH, NERO_ORDER, ENKIDU_CHAINS_EFFECT, BOUDICA_OATH_ARM,  MORDRED_HELM_EFFECT, MORDRED_REFUND_EFFECT, SHUTEN_DECK_EFFECT, SHUTEN_DELIRIUM, SHUTEN_PLACE, SHUTEN_RETURN, SHUTEN_PAYOUT, 'settle_cu_participant_vp', 'schedule_deployment_on_battle_win', 'replace_location_event_from_deck',
  KIREI_EXECUTOR_CONDITION, KIREI_SUPERVISOR_CONDITION, KIREI_RECON_EFFECT, KIREI_BASIC_MARKER, KIREI_ASCENSION_SUPERVISOR, KIREI_ASCENSION_EXECUTOR, KIREI_ASCENSION_DEFEAT_EFFECT, COLD_EFFECT, COLD_REVEAL_EFFECT, ASC_MARKER_EFFECT, 'shishigou_spell_reference',
  'controller_servant_revealed', 'choice_is', 'hide_servant_true_name', 'close_source_card',
  'controller_at_battlefield_with_exactly_one_opponent',
  CHLOE_UBW_EFFECT, CHLOE_PROJECTION_EFFECT, CHLOE_PASSIVE_PLAY_EFFECT, CHLOE_CRANE_WING_EFFECT,
  MORIARTY_RESIDUAL_EFFECT, MORIARTY_SETTLE_EFFECT, MORIARTY_DETACH_EFFECT, MORIARTY_PEN_EFFECT,
  'reverse_situation_and_event_power_modifiers', 'prevent_positive_environment_attack_power', CURSE_GUARD_MARKER,
  'controller_played_highest_cost_noble_phantasm_in_battle_this_round',
  'source_phase_ability_used_this_round',
  'controller_strict_second_battle_power', 'controller_below_battle_highest_power', 'defeat_highest_power_opponents',
  'highest_cost_noble_phantasm_cost_at_least', 'selected_count_at_least',
  'create_modifier', 'current_mana_cost_at_least', 'attribute_bonus', 'not_location_kind', 'location_kind', 'power_bonus', 'terrain_bonus', 'card_not_on_board', 'card_on_controller_battlefield', 'not_card_id',
  // Master authoring adapters
  'battle_wither_apply_to_winners', 'battle_wither_steal_from_participants', 'wither_pain_stake_action', 'modify_mana_storage_cap', 'record_master_directive', 'adjust_command_seals', 'set_mana', 'create_independent_deck',
  'draw_from_independent_deck', 'activate_card_by_id', 'replace_card_in_deck', 'return_card_by_definition', JINAKO_SKIP_EFFECT, JULIUS_DELAY_EFFECT, JULIUS_AGING_EFFECT, JULIUS_STEALTH_EFFECT, JULIUS_WORKSHOP_EFFECT,
  'movement_rule_override', 'deployment_rule_override', 'play_source_card',

  'attach_card_to_player_attack', 'append_only_rule', 'transfer_vp_to_owner',
  'look_at_match_deck_bottoms', 'swap_revealed_with_deck_bottom',
  'soul_drag_power_bonus', 'transform_to_return_silence_on_loss', 'return_silence_battle_start',
  'false_attendant_book_replacement', 'existing_attack_controlled_by_target', 'no_controlled_attack_above_stored_power', 'not_controller', 'at_battlefield',
  'same_battlefield_as_controller', 'inspect_target_hand_optional_return_one_to_owner_deck',
  'opponent_has_no_terrain', 'from_location_in', 'ignore_engagement', 'card_active', 'card_face_down', 'in_zone',
  'has_terrain', 'explicit_ids', 'directive_recorded_this_round', 'binding_cards_lack_attribute',
  'controller_used_command_spell_this_round',

  // Phase 3A resolution/data-flow infrastructure
  'provision_on_public_display','bind_training_cover','sion_moon_restart','sion_train_moon','sion_train_class_ex','sion_release_low_experience','sion_territory_tick','sion_territory_reward','sion_hunt_destination','sion_berserk_remove','sion_abyss_discard','sion_aether_resolution','sion_temporary_ruler_seal','sion_gym_basic_power','sion_gym_experience','sion_gym_train','sion_cafeteria_mana','sion_library_gain','sion_library_train', 'remove_advantage_position', 'noop', 'fail_invariant', 'install_rule_override', 'provision_skill_cards', 'public_tool_v1', TOKIOMI_BURN_AWARD, TOKIOMI_BURN_UPGRADE,
  // FB2-27 Ruler seal relationship subsystem
  'share_attack_mana_cost', 'grant_ruler_seals', 'ruler_copy_steal_guard', 'use_ruler_seal', 'move_to_recon_gain_if_moved','unspent_combat_alternative','draw_into_facedown_attack','mark_colocated_opponents','arm_winner_ruler_seal','grant_winner_ruler_seal','armed_ruler_seal_winner_available','transfer_held_ruler_seals', 'eliminated_event_player_holds_ruler_seals', 'held_ruler_seals_at_least', 'least_ruler_binding_count', 'bound_by_controller_ruler_seal',
  // FB2-28 event-rule executable bridge
  'event_location_is_source_event_battlefield', 'combat_occurs_at_source_event_battlefield', 'move_source_event',
  'active_situation_printed_mana_positive', 'current_round_attack_entry', 'highest_printed_attack_power_in_battlefield', 'base_attack_power_in',
  'event_has_tag', 'event_in_set', 'move_event_card',
  // FB2-31 event-player relation conditions
  'event_player_is_controller', 'event_player_is_opponent', 'source_terrain_tripled_this_round',
  // FB2-32 source-state conditions
  'source_active', 'source_owned',
  // FB2-33 event combat outcome conditions
  'event_player_won_combat', 'event_player_lost_combat',
  // FB2-43 exact movement-event location relation condition
  'event_location_equals_controller', 'event_controller_was_engaged_before_entry', 'source_card_value_exists',
  // FB2-45 exact action-phase pre-battle defeat selector/effect tokens; gated by whole-ability classifier below.
  'defeat_player', 'no_attack_played_this_round_with_attribute',
  // FB2-46 exact battle-loss VP -> same-result winners transaction; gated by whole-ability classifier below.
  TWELVE_LABORS_EFFECT, EVENT_POOL_LOSS_EFFECT, BATTLE_LOSS_VP_WINNER_REWARD_EFFECT, COMBAT_OPPONENT_POWER_VP_REWARD_EFFECT, OPPONENT_CLOSE_NON_RESIDUAL_TO_ONE_EFFECT, OPPONENT_CLOSE_ONE_NON_RESIDUAL_EFFECT,
  // FB2-29 source-owner relational power/return primitives
  'adjust_round_total_power', 'schedule_source_card_return',
  'source_definition_basic_attack_power_bonus',
  // FB2-39 exact game-start player-status assignment
  'add_status',
  // OZY-S3-01: check whether a specific card is placed at another location
  'card_placed_at_other_location',
  // BAR-S1-02: card used an action/combat phase ability this round
  'card_used_ability_in_phase',
  // BAR-S3-01: action-turn-start restricted draw-2 and discard-non-special-to-play-skill
  'repeat_draw_join_matching_basic', 'draw_restricted_play_pool', 'discard_restricted_draw_to_play_skill', 'in_restricted_drawn_pool',
  // OBE-S2-01: activate source skill on true name reveal and gain permanently captured first-activation round VP
  'activate_source_skill_and_gain_first_activation_round_vp',
  // CBT-POST-BATTLE: POOL40 combat settlement primitives
  'steal_vp', 'active_opponents_count_equals',
  'musashi_wind_ready', 'musashi_tengen_can_flip', 'controller_lost_battle_last_round', JUDGMENT_EFFECT, PRIOR_BATTLE_WINS_CONDITION, 'angra_verg_discard_at_battle_end',
  // AST-S2-01: per-card opponent binary choice (close+refund or pay mana to prevent)
  'close_engaged_opponent_attacks_with_pay_or_refund',
  // MEL-S1-01: reveal passive source card and replace controller servant package
  'reveal_source_card', 'replace_controller_servant',
  // MUR-S1-S2: remove selected cards & accumulate base power counter + sole play this round
  'remove_selected_cards_and_accumulate_base_power', 'sole_play_this_round',
  // HOK-S1-S2: temporary remove+place and color token attribute override
  TIMED_RETENTION_EFFECT, IRISVIEL_MAGIC_ATTACK_EFFECT, 'kayneth_reveal_drawn_volumen_and_draw',
  'temporarily_remove_attack_and_place_hand_card', 'override_card_attributes_until_round_end',
  // AST-S3-01: close same-location skill with volunteer mana pledges
  'close_same_location_skill_with_volunteer_mana',
  // NUR-S1-RESTART: intercept defeat and restart current round from preparation
  'restart_round_from_preparation', BATTLE_LOSS_WAIVER_EFFECT, SOUL_CRUSH_EFFECT,
  // FACEDOWN-ACTIVATE: Leonidas S3, Kotarou S2/S3, Hijikata S2/S3 primitives
  'activate_facedown_attack_in_combat', 'settle_facedown_stratagems',
  'remove_source_and_replace_hand_with_cards', 'controller_has_two_distinct_attribute_basic_attacks',
  // DAV-S2-SHOP: Da Vinci S2 independent shop deck & turn-order VP buyout auction
  'start_shop_auction',
  // SCA-S3-01: Scathach S3 drain engaged opponents mana to 0 and defeat those losing < threshold
  'drain_engaged_opponents_mana_or_defeat',
  // HSR-S2-01: HassanSer S2 Kiss of Death close same-battlefield basic card & both lose VP
  'close_same_battlefield_basic_and_both_lose_vp', 'close_same_location_magic_basic_gain_printed_power', 'gain_total_power_from_same_battlefield_printed_attack_mana', 'assign_self_defeat_next_round_start',
  ARASH_DEVOTION_EFFECT, ARASH_CLAIRVOYANCE_EFFECT, ARASH_STELLA_DEATH_EFFECT,
  SEI_SPRING_PLAY_EFFECT, SEI_SPRING_WIN_EFFECT, SEI_FULL_MOON_EFFECT, SEI_PILLOW_BOOK_EFFECT,
  // NOB-S1-01: Nobunaga S1 voluntary upkeep, permanent power cap +7, defeat+close attribute controllers
  'optional_pay_mana_or_close_source', 'increment_source_permanent_power',
  'defeat_and_close_attribute_controllers_at_battlefield',
  // LEO-S2-S3: Leonidas S2 next-round total power from opponent attack
  'gain_next_round_total_power_from_selected_attack',
  // ORI-S1-S2: Orion S1 post-activation basic power & same-attr bonus + S2 residual Luck until loss
  'grant_post_activation_basic_power_and_same_attr_bonus',
  'add_attribute_basic_from_hand_or_deck_as_residual_until_loss',
  SKILL_COPY_EFFECT, USE_STANCE_EFFECT, DECLARE_ECHO_COLLECTION, DECLARE_ECHO_HUNT,
  SET_OWNED_DEFINITION_SKILL_ACTIVE_EFFECT, DEPLOYMENT_BATTERY_CHOICE_EFFECT, DECLARED_ATTRIBUTE_PLAY_RULE_EFFECT,
  ZERO_MATCHING_OPPONENT_BASIC_ATTACKS_EFFECT, DECLARATION_SECRET_REWRITE_EFFECT, SCHEDULE_DECK_REBUILD_AFTER_UNLOCK_EFFECT,
  REVEAL_SECRET_DECLARATIONS_EFFECT,
]);
for (const type of ['permanent_returned_skill_tuning','controller_spent_command_seal_this_round','returned_to_skill_this_round']) supportedTypes.add(type);
supportedTypes.add(FOU_RESCUE_EFFECT);
supportedTypes.add(SHIROU_AVALON_EFFECT);
supportedTypes.add(SHIROU_SWORD_AURA_EFFECT);
supportedTypes.add(RIN_ASCENSION_AURA_EFFECT);
supportedTypes.add(RIN_ASCENSION_GAIN_SPENT_EFFECT);
supportedTypes.add(RIN_ASCENSION_REMOVE_EFFECT);
const formulaOps = new Set(['const', 'var', 'add', 'multiply', 'min', 'ceil', 'floor', 'divide', 'count_cards', 'gt', 'lte']);
/** FD-CANONICAL-EFFECT-IR: every rule modifier must name a rule that has a real reader. */
function validAttackPowerWardConstraint(value: unknown, depth = 0): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 16) return false;
  const filter = node(value);
  const only = (...keys: string[]) => Object.keys(filter).every(key => keys.includes(key));
  switch (filter.type) {
    case 'has_attribute': return !!str(filter.attribute) && only('type','attribute');
    case 'has_card_id': case 'not_card_id': return !!str(filter.cardId) && only('type','cardId');
    case 'in_zone': return ['attack_area','field','hand','skill','deck','discard','removed_from_game'].includes(str(filter.zone)) && only('type','zone');
    case 'card_active': case 'played_this_round': case 'not_source_card': return only('type');
    case 'not': return only('type','condition') && validAttackPowerWardConstraint(filter.condition,depth+1);
    case 'and': case 'or': return only('type','conditions') && Array.isArray(filter.conditions) &&
      filter.conditions.length>0 && filter.conditions.every(child=>validAttackPowerWardConstraint(child,depth+1));
    default: return false;
  }
}

/** Neutral automatic mana at the global action edge, not a controller turn trigger. */
export function neutralActionPhaseManaAmount(value: unknown): number | undefined {
  const ability = node(value), activation = node(ability.activation), response = node(ability.responseWindow);
  const [effect] = nodes(ability.effects);
  if (Object.keys(response).length && (Object.keys(response).length !== 2 ||
      response.order !== 'turn_order' || response.passBehavior !== 'decline_this_window')) return undefined;
  if (ability.kind !== 'forced_trigger' || node(ability.execution).mode !== 'automatic' ||
      activation.trigger !== 'phase_changed' || activation.phase !== 'action' ||
      activation.eventController !== 'event_player' || Object.keys(activation).length !== 3 ||
      nodes(ability.effects).length !== 1 || effect?.type !== 'adjust_mana' ||
      Object.keys(effect).length !== 2 || !Number.isSafeInteger(effect.amount) || Number(effect.amount) < 1 ||
      ['conditions','targets','cost','creates','ruleModifiers','bindings'].some(key => nodes(ability[key]).length) ||
      ['lifecycle','limit'].some(key => Object.keys(node(ability[key])).length)) return undefined;
  return Number(effect.amount);
}

/** A neutral event rewards each actual entrant once during this placement. */
export function neutralFirstEntryManaAmount(value: unknown): number | undefined {
  const a = node(value), activation = node(a.activation), limit = node(a.limit), response = node(a.responseWindow);
  const [effect] = nodes(a.effects), [condition] = nodes(a.conditions);
  if (a.kind !== 'forced_trigger' || node(a.execution).mode !== 'automatic' ||
      activation.trigger !== 'after_controller_enters_location' || activation.eventController !== 'event_player' ||
      Object.keys(activation).length !== 2 || nodes(a.conditions).length !== 1 ||
      condition?.type !== 'event_location_is_source_event_battlefield' || Object.keys(condition).length !== 1 ||
      nodes(a.effects).length !== 1 || effect?.type !== 'adjust_mana' || Object.keys(effect).length !== 2 ||
      !Number.isSafeInteger(effect.amount) || Number(effect.amount) < 1 ||
      limit.type !== 'per_game' || limit.scope !== 'this_card' || limit.uses !== 1 || Object.keys(limit).length !== 3 ||
      Object.keys(node(a.lifecycle)).length || (Object.keys(response).length &&
        (Object.keys(response).length !== 2 || response.order !== 'turn_order' || response.passBehavior !== 'decline_this_window')) ||
      ['targets','cost','creates','ruleModifiers','bindings'].some(key => nodes(a[key]).length)) return undefined;
  return Number(effect.amount);
}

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
  'ruler_seal.vp_reward', 'ruler_seal.first_option_add_attack_card', 'seal.use_total_power', 'ruler_seal.dual_controller_battlefield',
  'card.ability_uses_per_round', 'location.resource_gain', 'battle.win_vp_multiplier', 'card.attributes', 'musashi.regular_attack_power', 'musashi.equal_attack_base_terrain', BASE_VP_RULE, BASIC_LUCK_RULE,
  'card.allow_face_down_play', 'card.textEffects', 'opponent_power_reduction',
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
export const FULL_DISCARD_RECYCLE_TRIGGER = 'after_controller_discard_recycled';
export function isFullDiscardRecyclePowerAbility(a: AuthoringAbility): boolean {
  const [effect] = a.effects;
  const mod = node(effect?.modifier);
  const scope = node(mod.scope);
  return a.kind === 'forced_trigger' && a.activation.trigger === FULL_DISCARD_RECYCLE_TRIGGER &&
    Object.keys(a.activation).length === 1 && !a.conditions.length && !a.targets.length && !a.cost.length &&
    !a.creates.length && !a.ruleModifiers.length && !Object.keys(a.lifecycle).length &&
    !Object.keys(a.visibility).length && !Object.keys(a.limit).length &&
    a.execution.mode === 'automatic' && a.effects.length === 1 && effect?.type === 'create_modifier' &&
    Object.keys(effect).length === 2 && Object.keys(mod).length === 6 &&
    mod.type === 'power_bonus' && mod.aggregate === 'total' && mod.operation === 'add' && mod.duration === 'game' &&
    Number.isSafeInteger(mod.amount) && Number(mod.amount) !== 0 &&
    Object.keys(scope).length === 1 && scope.subject === 'controller';
}

const triggers = new Set(['kayneth_volumen_servant_draw','after_source_public_display','after_master_ascension_unlocked',
  'servant_package_revealed', 'mana_adjusted', 'victory_points_adjusted',
FULL_DISCARD_RECYCLE_TRIGGER, 'after_card_batch_played', 'after_player_spends_mana', 'after_controller_mana_overflow', 'after_player_mana_overflow', 'on_use_declared', 'on_card_played', 'on_source_card_closed', 'controller_action_window', 'controller_combat_action_window',
  'after_controller_action_turn_ended', 'on_controller_action_turn_start', 'on_engaged_opponent_eliminated', 'on_true_name_revealed', 'after_controller_first_true_name_release', 'after_controller_first_normal_move',
  'after_logical_day_cycle_awakened', 'after_battle_result_determined', 'after_controller_wins_battle', 'after_controller_gains_victory', 'when_formula_condition_met', 'when_all_in_game_skills_face_up',
  // New triggers for 5 servants
  'after_controller_loses_battle', 'before_controller_loses_battle', BATTLE_LOSS_WAIVER_TRIGGER, CONTROLLER_DEFEATED_TRIGGER, 'while_active', 'when_power_calculation_applied',
  'after_battle_ended', 'after_player_deployed_to_battlefield', 'when_play_requirements_checked',
  'after_controller_loses_battle', 'while_active', 'when_power_calculation_applied',
  'after_battle_ended', 'after_player_deployed_to_battlefield', 'after_player_deployed_to_location', 'after_master_ascension_unlocked', 'when_play_requirements_checked',
  // Master triggers
  'game_start', 'after_controller_enters_location', 'after_controller_loses_all_command_seals',
  'round_start', 'round_end', 'phase_changed', EVENT_PLACEMENT_REVEALED, 'after_controller_first_loses_battle', 'after_battle_power_calculated',
  'on_card_enters_skill_zone',

  'before_situation_or_event_resolves', 'when_movement_options_requested',
  // 部署到任意地点（含非战场，如魔术工房）
  'after_player_deployed_to_location',
  // 任意玩家败北或淘汰
  'on_any_player_defeated_or_eliminated',
]);
const mechanicKeys = new Set(['effectiveLocationKind','persistentTerrainMinimum','persistentTerrainProviderDefinitionId','persistentTerrainProviderAbilityId','blockOpponentExit','requireFaceDownStandardAttack','printedCostMultiplier',...amakusaLinkedKeys, 'drawAfterPlay', 'maxPerRound','opponentCount','suppresses','requireSameLocation', 'vpRounding',
  'createIfMissing', 'firstCrossing', 'qualifyingSourceCardTypes', 'controllerManaLossPerPreventedVp', 'controllerVpPerActualManaLost',
  'minimumPowerPenalty', 'maximumPowerPenalty', 'blockOwnTurnMovement', 'removeSourceIfTargetLosesThisRound',
  'stateKey', 'profileKey', 'enhancedDefinitionId', 'suppress', 'mode', 'requireHigherVictoryPointTarget', 'afterBattleManaLoss', 'onBattleLossVictoryPointLoss', 'requireBattlefield', 'requireNoAssignedTerrain', 'cardTypes',
'skillPlayGain', 'commandSealUseGain', 'moveToControllerBattlefieldGain', 'moveAwardOncePerPlayerPerRound', 'rounding', 'direction', 'manaCost', 'minimumMovementDistance', 'multiplier','manaCost', 'basePowerMultiplier', 'removeAfter', 'minimumSpent', 'rewardMana', 'powerBonus', 'closeAfterBattle', 'powerPerMana', 'mandatory', 'sameBattlefield', 'attributesFromBinding', 'roundOffset', 'after', 'drawCards', 'extraNormalPlays', 'costMultiplier', 'fixedManaCost', 'actionAbilityUses', 'stealVpAmount', 'shopDeckCardIds', 'drawCount', 'buyoutVpCost', 'instantWinCardId', 'awardZone', 'manaLossThreshold', 'vpLoss', 'maxBonus', 'basicPowerBonus', 'sameAttributeTotalPowerBonus', 'minSameAttributeAttacks', 'extraUseManaCost', 'type', 'id', 'printedClause', 'scope', 'subject', 'owner', 'player', 'target', 'amount', 'count',
  'lossAmount', 'winnerRewardAmount', 'returnWhen',
  'resultZone', 'visibility', 'to', 'from', 'optional', 'excluding', 'branches', 'if', 'then', 'else', 'cardId', 'zone',
  'var', 'op', 'args', 'left', 'right', 'formula', 'formulaRef', 'printedExpression', 'constraints', 'value', 'min', 'max',
  'targetRef', 'includeController', 'targetsFromBinding', 'resultVar', 'resultMetric', 'optionalCost', 'selection', 'uses', 'conditions', 'locationKind', 'maxSteps', 'cardType', 'face', 'attribute', 'sourceCard',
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
  'statusKey', 'clearRoundVpGainThreshold', 'discardPolicy', 'aggregate', 'operation', 'random', 'activate', 'deactivate', 'ignoreEngagement', 'locationIds', 'locationId',
  // Declarative target selectors, result bindings and resolution snapshots
  'selector', 'playerIds', 'read', 'prev', 'onFailure', 'transaction', 'snapshot', 'bindings', 'attributes',
  'targetsFromBinding', 'flag', 'phases', 'fromLocationIds', 'toLocationIds', 'bidirectional', 'discardTarget', 'skillTarget', 'manaDiscount', 'preventManaCost', 'refundManaBonus',
  'requiredServantId', 'servantId', 'deckCardIds', 'skillCardIds', 'revealTrueName',
  'counterKey', 'grantSourcePower', 'removeTarget', 'placeTarget', 'maxAssignments', 'definitionIds',
  'maxHelperManaPerPlayer', 'helperRewardVp',

  'definitionId', 'active', 'allowedAttributes', 'uniquePerGame', 'requiresActiveSkillSource', 'basicOnly', 'sameBattlefield', 'allowRepeat',
  'targetRoundOffset', 'definitionIds', 'workshopLocationId', 'battlefieldDefinitionId', 'manaGain', 'ignoreDefeatManaCost',
]);

for (const key of ['powerDelta','costDelta','minPrintedFraction','preventElimination','swapVictoryPointsWithOpponent','shareVictory']) mechanicKeys.add(key);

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
export function jaguarForestPowerModifier(sourceId:string,value:unknown): RuleNode | undefined {
  const a=node(value), effects=nodes(a.effects), effect=effects[0], modifier=node(effect?.modifier);
  if (sourceId!==JAGUAR_FOREST || a.id!==JAGUAR_FOREST_POWER || a.kind!=='passive' ||
      node(a.execution).mode!=='automatic' || node(a.activation).requiresSourceState!=='active' || Object.keys(node(a.activation)).length!==1 ||
      ['conditions','targets','cost','creates','ruleModifiers','bindings'].some(k=>nodes(a[k]).length) ||
      ['limit','lifecycle','visibility'].some(k=>Object.keys(node(a[k])).length) ||
      Object.entries(node(a.responseWindow)).some(([k,v])=>!(k==='order' && v==='turn_order' || k==='passBehavior' && v==='decline_this_window')) ||
      effects.length!==1 || effect?.type!=='create_modifier' || Object.keys(effect).length!==2 ||
      modifier.type!=='power_bonus' || !isAcceptedSourceCardModifier(modifier)) return undefined;
  return modifier;
}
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
    Object.keys(n).every(k => ['type','operation','scope','amount','duration','layer'].includes(k) || (k === 'locationId' && n.layer === 'base' && (n.locationId === 'miyama_town' || n.locationId === 'shinto')));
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
    ['after_controller_enters_location', 'after_player_deployed_to_location'].includes(str(ability.activation.trigger)) &&
    ability.conditions.length === required.length &&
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

/** The event-source count is read-only and accepts only explicit printed-value bounds. */
export const DEATH_CLAW = 'servant.jaguarman.skill.sc-jaguarman-3';
export const DEATH_CLAW_PULL = 'sc-jaguarman-3.pull';
export const DEATH_CLAW_VP = 'sc-jaguarman-3.battle-end-vp';
export const ADJACENT_UNENGAGED_OPPONENTS = 'adjacent_unengaged_opponents';
export const BATTLE_OPPONENTS_BELOW_POWER = 'terminal_battle_opponents_below_power';
export const CONTROLLER_LOCATION = 'controller.location';

export function isDeathClawAbility(sourceId: string, value: unknown): boolean {
  const a = node(value), activation = node(a.activation), [target] = nodes(a.targets), [effect] = nodes(a.effects);
  if (sourceId !== DEATH_CLAW || node(a.execution).mode !== 'automatic' ||
      ['cost','creates','ruleModifiers','bindings','markers'].some(key => nodes(a[key]).length) ||
      ['lifecycle','limit','visibility'].some(key => Object.keys(node(a[key])).length) ||
      node(a.responseWindow).opens || !target || !effect || nodes(a.targets).length !== 1 ||
      nodes(a.effects).length !== 1 || target.type !== 'player' || effect.targetRef !== target.id ||
      activation.requiresSourceState !== 'active' || Object.keys(effect).length !== 3) return false;
  if (a.id === DEATH_CLAW_PULL) {
    const count = node(target.count);
    return nodes(a.conditions).length === 0 && a.kind === 'phase_action' && activation.phase === 'action' &&
      activation.opens === 'controller_action_window' && Object.keys(activation).length === 3 &&
      target.id === 'opponent' && target.selector === ADJACENT_UNENGAGED_OPPONENTS &&
      Object.keys(target).length === 4 && Object.keys(count).length === 2 && count.min === 0 && count.max === 1 &&
      effect.type === 'move_player' && effect.to === CONTROLLER_LOCATION;
  }
  const [condition] = nodes(a.conditions);
  return nodes(a.conditions).length === 1 && condition?.type === 'source_phase_ability_used_this_round' &&
    condition.abilityId === DEATH_CLAW_PULL && Object.keys(condition).length === 2 &&
    a.id === DEATH_CLAW_VP && a.kind === 'forced_trigger' && activation.trigger === 'after_battle_ended' &&
    Object.keys(activation).length === 2 && target.id === 'opponents' &&
    Object.keys(target).length === 4 && target.selector === BATTLE_OPPONENTS_BELOW_POWER && target.powerBelow === 12 &&
    effect.type === 'adjust_victory_points' && effect.amount === -2;
}

export const GILLES_SEA_CARD='servant.gilles.skill.sc-gilles-np';
export const GILLES_SEA_ANCHOR='sc-gilles-np.anchor';
export const GILLES_SEA_LOSS='sc-gilles-np.close-on-anchor-loss';
export const GILLES_SEA_CHOICE='sea-placement';
export function isGillesSeaAbility(sourceId:string,value:unknown):boolean {
 const a=node(value), activation=node(a.activation);
 if (sourceId!==GILLES_SEA_CARD || node(a.execution).mode!=='automatic' ||
     ['conditions','cost','creates','ruleModifiers','bindings'].some(k=>nodes(a[k]).length) ||
     ['limit','visibility'].some(k=>Object.keys(node(a[k])).length)) return false;
 const effects=nodes(a.effects), targets=nodes(a.targets), lifecycle=node(a.lifecycle);
 if (a.id===GILLES_SEA_LOSS) return a.kind==='forced_trigger' && activation.trigger==='after_controller_loses_battle' &&
   activation.requiresSourceState==='active' && Object.keys(activation).length===2 && !targets.length && !Object.keys(lifecycle).length &&
   effects.length===1 && effects[0]?.type==='close_source_card' && Object.keys(effects[0]).length===1;
 const [t]=targets, opts=nodes(t?.options), count=node(t?.count);
 return a.id===GILLES_SEA_ANCHOR && a.kind==='residual' && activation.trigger==='on_card_played' &&
   activation.requiresSourceState==='active' && Object.keys(activation).length===2 &&
   lifecycle.starts==='immediate' && lifecycle.duration==='while_card_active' && lifecycle.cleanup==='remain_active' && Object.keys(lifecycle).length===3 &&
   targets.length===1 && t?.id===GILLES_SEA_CHOICE && t.type==='choice' && Object.keys(t).length===4 &&
   count.min===1 && count.max===1 && Object.keys(count).length===2 &&
   opts.length===2 && opts[0]?.id==='place' && opts[1]?.id==='close' &&
   opts.every(o=>Object.keys(o).length===1) &&
   effects.length===2 && !!effects[0] && isAcceptedBattlefieldPlacement(effects[0]) && effects[0].target==='this_card' &&
   effects[1]?.type==='close_source_card' && Object.keys(effects[1]).length===1;
}

export const GILLES_WATER_PLAY = 'sc-gilles-1.hand-magecraft-recolor';
export const GILLES_WATER_TARGET = 'water-attacks';
export const GILLES_WATER_COLORS = ['力量', '敏捷'] as const;
export function isGillesWaterPlay(sourceId: string, value: unknown): boolean {
  const a=node(value), activation=node(a.activation), [t]=nodes(a.targets), [play,color]=nodes(a.effects);
  const count=node(t?.count), scope=node(t?.scope), [c]=nodes(t?.constraints);
  return sourceId==='servant.gilles.skill.sc-gilles-1' && a.id===GILLES_WATER_PLAY && a.kind==='phase_action' &&
    activation.phase==='action' && activation.opens==='controller_action_window' && activation.requiresSourceState==='active' &&
    Object.keys(activation).length===3 && node(a.execution).mode==='automatic' &&
    ['conditions','cost','creates','ruleModifiers','bindings'].every(k=>a[k]===undefined || Array.isArray(a[k]) && (a[k] as unknown[]).length===0) &&
    ['limit','lifecycle','visibility'].every(k=>!Object.keys(node(a[k])).length) &&
    Object.entries(node(a.responseWindow)).every(([k,v])=>k==='order' && v==='turn_order' || k==='passBehavior' && v==='decline_this_window') &&
    nodes(a.targets).length===1 && t?.id===GILLES_WATER_TARGET && t.type==='card_instance' && Object.keys(t).length===5 &&
    scope.owner==='controller' && scope.zone==='hand' && Object.keys(scope).length===2 &&
    count.min===0 && count.max===3 && Object.keys(count).length===2 &&
    nodes(t.constraints).length===1 && c?.type==='has_attribute' && c.attribute==='魔术' && Object.keys(c).length===2 &&
    nodes(a.effects).length===2 && play?.type==='play_selected_cards' && play.target===t.id && Object.keys(play).length===2 &&
    color?.type==='override_card_attributes_until_round_end' && color.target===t.id && color.maxAssignments===3 &&
    Array.isArray(color.attributes) && color.attributes.length===2 &&
    GILLES_WATER_COLORS.every((entry,index)=>entry===(color.attributes as unknown[])[index]) && Object.keys(color).length===4;
}

export const BRADAMANTE_RING = 'servant.bradamante.skill.sc-bradamante-2';
import { ROUND_START_DEFEAT_EFFECT, isRoundStartDefeatAbility } from './round-start-player-defeat';

export const FRANK_BASIC_CLOSE = 'sc-frank-1.magecraft-close-refund';
export const FRANK_BASIC_CLOSE_EFFECT = 'close_same_location_magic_basic_gain_printed_power';
export function isFrankBasicClose(sourceId: string, value: unknown): boolean {
  const a = node(value), activation = node(a.activation), [target] = nodes(a.targets), [effect] = nodes(a.effects);
  const scope = node(target?.scope), count = node(target?.count), constraints = nodes(target?.constraints);
  return sourceId === 'servant.frank.skill.sc-frank-1' && a.id === FRANK_BASIC_CLOSE && a.kind === 'phase_action' &&
    node(a.execution).mode === 'automatic' && activation.phase === 'combat' && activation.opens === 'controller_combat_action_window' &&
    activation.requiresSourceState === 'active' && Object.keys(activation).length === 3 &&
    ['conditions','cost','creates','ruleModifiers','bindings'].every(k => a[k] === undefined || Array.isArray(a[k]) && (a[k] as unknown[]).length === 0) &&
    ['limit','lifecycle','visibility'].every(k => !Object.keys(node(a[k])).length) &&
    Object.entries(node(a.responseWindow)).every(([k,v]) => k === 'order' && v === 'turn_order' || k === 'passBehavior' && v === 'decline_this_window') &&
    nodes(a.targets).length === 1 && target?.id === 'basic' && target.type === 'card_instance' && Object.keys(target).length === 5 &&
    count.min === 1 && count.max === 1 && Object.keys(count).length === 2 && Object.keys(scope).length === 3 &&
    scope.zone === 'attack_area' && scope.owner === 'any' && scope.controller === 'any' &&
    constraints.length === 1 && constraints[0]?.type === 'has_attribute' && constraints[0].attribute === '魔术' && Object.keys(constraints[0]).length === 2 &&
    nodes(a.effects).length === 1 && effect?.type === FRANK_BASIC_CLOSE_EFFECT && effect.target === target.id && Object.keys(effect).length === 2;
}

export const FRANK_BATTLE_PRINTED_COST = 'sc-frank-2.battle-printed-mana-power';
export const FRANK_BATTLE_PRINTED_COST_EFFECT = 'gain_total_power_from_same_battlefield_printed_attack_mana';
export function isFrankBattlePrintedCost(sourceId: string, value: unknown): boolean {
  const a = node(value), activation = node(a.activation), [effect] = nodes(a.effects);
  return sourceId === 'servant.frank.skill.sc-frank-2' && a.id === FRANK_BATTLE_PRINTED_COST && a.kind === 'phase_action' &&
    node(a.execution).mode === 'automatic' && activation.phase === 'combat' && activation.opens === 'controller_combat_action_window' &&
    activation.requiresSourceState === 'active' && Object.keys(activation).length === 3 &&
    ['conditions','targets','cost','creates','ruleModifiers','bindings'].every(k => a[k] === undefined || Array.isArray(a[k]) && (a[k] as unknown[]).length === 0) &&
    ['limit','lifecycle','visibility'].every(k => !Object.keys(node(a[k])).length) &&
    Object.entries(node(a.responseWindow)).every(([k,v]) => k === 'order' && v === 'turn_order' || k === 'passBehavior' && v === 'decline_this_window') &&
    nodes(a.effects).length === 1 && effect?.type === FRANK_BATTLE_PRINTED_COST_EFFECT && Object.keys(effect).length === 1;
}

export const BRADAMANTE_RING_CLOSE = 'sc-bradamante-2.magecraft-close';
export const BRADAMANTE_RING_TARGET = 'spell';
export function isBradamanteRingClose(sourceId: string, value: unknown): boolean {
  const a = node(value), activation = node(a.activation), [target] = nodes(a.targets);
  const [pay, close] = nodes(a.effects), quote = node(pay?.amount), scope = node(target?.scope);
  const count = node(target?.count), constraints = nodes(target?.constraints);
  return sourceId === BRADAMANTE_RING && a.id === BRADAMANTE_RING_CLOSE && a.kind === 'phase_action' &&
    node(a.execution).mode === 'automatic' &&
    activation.phase === 'combat' && activation.opens === 'controller_combat_action_window' &&
    activation.requiresSourceState === 'active' && Object.keys(activation).length === 3 &&
    ['conditions','cost','creates','ruleModifiers','bindings'].every(k =>
      a[k] === undefined || Array.isArray(a[k]) && (a[k] as unknown[]).length === 0) &&
    ['limit','lifecycle','visibility'].every(k => !Object.keys(node(a[k])).length) &&
    Object.entries(node(a.responseWindow)).every(([k,v]) =>
      k === 'order' && v === 'turn_order' || k === 'passBehavior' && v === 'decline_this_window') &&
    nodes(a.targets).length === 1 && target?.id === BRADAMANTE_RING_TARGET && target.type === 'card_instance' &&
    Object.keys(target).length === 5 && count.min === 1 && count.max === 1 && Object.keys(count).length === 2 &&
    Object.keys(scope).length === 3 && scope.zone === 'attack_area' && scope.owner === 'any' &&
    scope.controller === 'battle_participants_at_current_battlefield' &&
    constraints.length === 1 && constraints[0]?.type === 'has_attribute' && constraints[0].attribute === '魔术' &&
    Object.keys(constraints[0]).length === 2 &&
    nodes(a.effects).length === 2 && pay?.type === 'pay_mana' && pay.targetRef === target.id &&
    Object.keys(pay).length === 3 && quote.formulaRef === 'target.currentManaCost' &&
    Object.keys(quote).length === 1 && close?.type === 'close_cards' && close.target === target.id && Object.keys(close).length === 2;
}

export function isScoredEventCount(n: RuleNode): boolean {
  return n.op === 'count_cards' && n.scope === 'scored_battle_events' &&
    Object.keys(n).every(key => ['op','scope','minPrintedVp','maxPrintedVp'].includes(key)) &&
    (n.minPrintedVp !== undefined || n.maxPrintedVp !== undefined) &&
    [n.minPrintedVp,n.maxPrintedVp].every(v => v === undefined ||
      typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000) &&
    Number(n.minPrintedVp ?? 0) <= Number(n.maxPrintedVp ?? 1_000_000);
}

export function isScoredEventCountVpAbility(raw: unknown): boolean {
  const a=node(raw), activation=node(a.activation), effect=nodes(a.effects)[0];
  const containsCount=(v:unknown):boolean => isScoredEventCount(node(v)) ||
    Array.isArray(node(v).args) && (node(v).args as unknown[]).some(containsCount);
  const validAmount=(v:unknown, depth=0):boolean => {
    if (depth>5) return false;
    if (typeof v === 'number') return Number.isSafeInteger(v) && Math.abs(v)<=100;
    const n=node(v);
    if (isScoredEventCount(n)) return true;
    return ['add','multiply'].includes(str(n.op)) && Object.keys(n).length===2 &&
      Array.isArray(n.args) && n.args.length===2 && n.args.every(term=>validAmount(term,depth+1));
  };
  return a.kind === 'forced_trigger' && activation.trigger === 'after_controller_wins_battle' &&
    Object.keys(activation).length===1 &&
    ['targets','cost','creates','ruleModifiers'].every(k=>a[k]===undefined || Array.isArray(a[k]) && (a[k] as unknown[]).length===0) &&
    ['limit','lifecycle'].every(k=>!Object.keys(node(a[k])).length) &&
    Object.entries(node(a.responseWindow)).every(([k,v]) =>
      k==='order' && v==='turn_order' || k==='passBehavior' && v==='decline_this_window') &&
    (a.bindings===undefined || Array.isArray(a.bindings) && a.bindings.length===0) &&
    node(a.execution).mode==='automatic' &&
    nodes(a.conditions).length===1 && node(nodes(a.conditions)[0]).type==='controller_won_battle' &&
    Object.keys(node(nodes(a.conditions)[0])).length===1 &&
    nodes(a.effects).length===1 && effect?.type==='adjust_victory_points' &&
    effect.player==='controller' && Object.keys(effect).length===3 &&
    validAmount(effect.amount) && containsCount(effect.amount);
}

function isOwnedBattleWinRewardInteraction(ability: AuthoringAbility | RuleNode): boolean {
  const response = node(ability.responseWindow);
  return ability.kind === 'forced_trigger' && !response.opens ||
    ability.kind === 'optional_trigger' && response.opens === 'after_controller_wins_battle' &&
    response.order === 'turn_order' && response.passBehavior === 'decline_this_window' &&
    Object.keys(response).every(key => ['opens','order','passBehavior'].includes(key));
}

export function isBattleOpponentCountReward(ability: AuthoringAbility | RuleNode): boolean {
  const activation = node(ability.activation);
  const conditions = nodes(ability.conditions);
  const effects = nodes(ability.effects);
  const effect = effects[0];
  const amount = node(effect?.amount);
  const abilityId = String(node(ability).id ?? '');
  const baseId = abilityId.endsWith('.settle') ? abilityId.slice(0, -'.settle'.length) : abilityId;
  const winConditions = conditions.filter(c => c.type === 'controller_won_battle' && Object.keys(c).length === 1);
  const sourceConditions = conditions.filter(c => c.type === 'source_phase_ability_used_this_round' &&
    c.abilityId === baseId && Object.keys(c).every(key => ['type', 'abilityId'].includes(key)));
  return isOwnedBattleWinRewardInteraction(ability) && activation.trigger === 'after_controller_wins_battle' &&
    activation.requiresSourceState === 'active' && Object.keys(activation).length === 2 &&
    !Object.keys(node(ability.limit)).length && !Object.keys(node(ability.lifecycle)).length &&
    winConditions.length === 1 && sourceConditions.length <= 1 && conditions.length === winConditions.length + sourceConditions.length &&
    effects.length === 1 && effect?.type === 'adjust_victory_points' &&
    (effect.player === undefined || effect.player === 'controller') &&
    Object.keys(effect).every(key => ['type', 'player', 'amount'].includes(key)) &&
    amount.op === 'var' && amount.var === 'battle_opponent_count' && Object.keys(amount).length === 2 &&
    (['targets', 'cost', 'creates', 'ruleModifiers'] as const).every(key => ability[key] === undefined ||
      (Array.isArray(ability[key]) && (ability[key] as unknown[]).length === 0));
}

/** A narrow composition of existing random zone movement with real per-loser scope and a return lifecycle. */
export function hasBattleLoserSkillSetAside(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasBattleLoserSkillSetAside);
  if (!value || typeof value !== 'object') return false;
  const n = node(value);
  return n.returnWhen === 'controller_eliminated' || node(n.scope).subject === 'actual_battle_losers' ||
    Object.values(n).some(hasBattleLoserSkillSetAside);
}

export function isBattleLoserSkillSetAside(ability: unknown): boolean {
  const a = node(ability), activation = node(a.activation), effects = nodes(a.effects), effect = effects[0];
  const abilityId = str(a.id), baseId = abilityId.endsWith('.settle') ? abilityId.slice(0, -'.settle'.length) : abilityId;
  const conditions = nodes(a.conditions);
  const sourceGate = conditions.length === 1 && conditions[0]?.type === 'source_phase_ability_used_this_round' &&
    conditions[0]?.abilityId === baseId && Object.keys(conditions[0]!).every(key => ['type', 'abilityId'].includes(key));
  return isOwnedBattleWinRewardInteraction(a) && node(a.execution).mode === 'automatic' &&
    (node(a.execution).allowedOperations === undefined || Array.isArray(node(a.execution).allowedOperations) &&
      (node(a.execution).allowedOperations as unknown[]).length === 0) && !node(a.execution).hostOps &&
    exactOkitaKeys(activation, ['trigger', 'requiresSourceState']) &&
    activation.trigger === 'after_controller_wins_battle' && activation.requiresSourceState === 'active' &&
    (conditions.length === 0 || sourceGate) &&
    ['targets', 'cost', 'creates', 'ruleModifiers', 'bindings'].every(key => nodes(a[key]).length === 0) &&
    ['limit', 'lifecycle', 'visibility'].every(key => Object.keys(node(a[key])).length === 0) &&
    effects.length === 1 && exactOkitaKeys(effect, ['type', 'random', 'count', 'scope', 'to', 'returnWhen']) &&
    effect?.type === 'move_card' && effect.random === 'skill' && effect.count === 1 &&
    exactOkitaKeys(effect.scope, ['subject']) && node(effect.scope).subject === 'actual_battle_losers' &&
    exactOkitaKeys(effect.to, ['zone']) && node(effect.to).zone === 'removed_from_game' &&
    effect.returnWhen === 'controller_eliminated';
}

/** The authorized Biten target uses existing effect play without relaxing other hand-only routes. */

export const BITEN_MANA_SHARE = 'sc-kagetora-2.share-mana';
export const BITEN_SHARE_EFFECT = 'share_attack_mana_cost';

export function isBitenManaShare(cardId: string, a: AuthoringAbility): boolean {
  return cardId === BITEN_AFTER_MOVE_CARD && a.id === BITEN_MANA_SHARE && a.kind === 'passive' &&
    Object.keys(a.activation).length === 0 && Object.keys(a.limit).length === 0 &&
    Object.keys(a.lifecycle).length === 0 && Object.keys(a.visibility).length === 0 &&
    Object.keys(a.responseWindow).every(key => ['order', 'passBehavior'].includes(key)) &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    !a.bindings?.length && a.execution.mode === 'automatic' && !a.execution.allowedOperations.length &&
    a.effects.length === 1 && a.effects[0]?.type === BITEN_SHARE_EFFECT && Object.keys(a.effects[0]).length === 1;
}

export const BITEN_AFTER_MOVE_CARD = 'servant.kagetora.skill.sc-kagetora-2';
export const BITEN_AFTER_MOVE = 'sc-kagetora-2.after-move';
export const BITEN_MOVE_ATTACK = 'biten-move-attack';
export const BITEN_MOVE_FACE = 'biten-move-face';

export function isBitenAfterMove(cardId: string, value: unknown): boolean {
  const a = node(value), act = node(a.activation), res = node(a.responseWindow);
  if (cardId !== BITEN_AFTER_MOVE_CARD || a.id !== BITEN_AFTER_MOVE || a.kind !== 'optional_trigger' ||
      !exactOkitaKeys(act,['trigger']) || act.trigger !== 'after_controller_enters_location' ||
      !exactOkitaKeys(res,['opens','order','passBehavior']) || res.opens !== act.trigger ||
      res.order !== 'turn_order' || res.passBehavior !== 'decline_this_window' || node(a.execution).mode !== 'automatic' ||
      ['conditions','cost','creates','ruleModifiers','bindings','markers'].some(k => nodes(a[k]).length) ||
      ['limit','lifecycle','visibility'].some(k => Object.keys(node(a[k])).length)) return false;
  const [attack,face,...other] = nodes(a.targets), [play,...effects] = nodes(a.effects);
  if (!attack || !face || !play || other.length || effects.length) return false;
  const scope = node(attack.scope), zones = scope.zone, constraints=nodes(attack.constraints);
  const countIsOne = (t: RuleNode) => {
    const count = node(t.count);
    return exactOkitaKeys(count,['min','max']) && count.min === 1 && count.max === 1;
  };
  const choices=nodes(face.options);
  return exactOkitaKeys(attack,['id','type','scope','count','constraints','visibility']) &&
    attack.id === BITEN_MOVE_ATTACK && attack.type === 'card_instance' && attack.visibility === 'private_to_controller' &&
    countIsOne(attack) && exactOkitaKeys(scope,['zone','owner','controller']) && scope.owner === 'controller' &&
    scope.controller === 'self' && Array.isArray(zones) && zones.length === 2 && zones[0] === 'hand' && zones[1] === 'skill' &&
    constraints.length === 1 && constraints[0]!.type === 'is_attack' && exactOkitaKeys(constraints[0]!,['type']) &&
    exactOkitaKeys(face,['id','type','options','count']) && face.id === BITEN_MOVE_FACE && face.type === 'choice' &&
    countIsOne(face) && choices.length === 2 && choices[0]?.id === '明置' && choices[1]?.id === '暗置' &&
    choices.every(choice=>exactOkitaKeys(choice,['id'])) && exactOkitaKeys(play,['type','target']) &&
    play.type === 'play_selected_cards' && play.target === BITEN_MOVE_ATTACK;
}

function isKagetoraBitenDualSource(cardId: string, raw: RuleNode, ability: RuleNode): boolean {
  if (cardId !== 'servant.kagetora.skill.sc-kagetora-2' || raw.cardType !== 'servant_skill' ||
      ability.id !== 'sc-kagetora-2.play-at-most-three' || ability.kind !== 'forced_trigger') return false;
  const activation = node(ability.activation);
  const [target] = nodes(ability.targets), [effect] = nodes(ability.effects), [condition] = nodes(ability.conditions);
  const scope = node(target?.scope), count = node(target?.count), constraints = nodes(target?.constraints);
  return exactOkitaKeys(activation, ['trigger','requiresSourceState']) &&
    activation.trigger === 'on_card_played' && activation.requiresSourceState === 'active' &&
    node(ability.execution).mode === 'automatic' && !node(ability.responseWindow).opens &&
    ['cost','creates','ruleModifiers','bindings'].every(key => nodes(ability[key]).length === 0) &&
    nodes(ability.targets).length === 1 && nodes(ability.effects).length === 1 && nodes(ability.conditions).length === 1 &&
    target?.type === 'card_instance' && target.visibility === 'private_to_controller' && target.selection === undefined &&
    exactOkitaKeys(scope, ['zone','owner','controller']) && scope.owner === 'controller' && scope.controller === 'self' &&
    Array.isArray(scope.zone) && scope.zone.length === 2 && scope.zone.includes('hand') && scope.zone.includes('skill') &&
    exactOkitaKeys(count, ['min','max']) && count.min === 1 && count.max === 1 &&
    constraints.length === 2 && constraints.some(c => exactOkitaKeys(c,['type']) && c.type === 'is_attack') &&
    constraints.some(c => exactOkitaKeys(c,['type','value']) && c.type === 'base_power_at_most' && c.value === 3) &&
    exactOkitaKeys(condition,['type','targetRef']) && condition?.type === 'exists_target' && condition.targetRef === target.id &&
    exactOkitaKeys(effect,['type','target','face']) && effect?.type === 'play_selected_cards' &&
    effect.target === target.id && effect.face === 'face_up';
}

export const ANDERSEN_SCOUT_CARD = 'servant.andersen.skill.sc-andersen-3';
export const ANDERSEN_SCOUT = 'sc-andersen-3.scout-watch';
export const SELECTED_BATTLE_LOSS = 'schedule_on_selected_battle_loss';
export function isAndersenScout(sourceId: string, ability: unknown): boolean {
  const a = node(ability), activation = node(a.activation), visibility = node(a.visibility), response = node(a.responseWindow);
  const [effect, extra] = nodes(a.effects), [reward, extraReward] = nodes(effect?.then);
  const [cost, extraCost] = nodes(a.cost), [target, extraTarget] = nodes(a.targets);
  const [constraint, extraConstraint] = nodes(target?.constraints), count = node(target?.count), limit = node(a.limit);
  const [condition, extraCondition] = nodes(a.conditions), execution = node(a.execution);
  const allowedOperations = execution.allowedOperations;
  return sourceId === ANDERSEN_SCOUT_CARD && a.id === ANDERSEN_SCOUT && a.kind === 'phase_action' &&
    activation.phase === 'advance' && activation.opens === 'controller_action_window' && Object.keys(activation).length === 2 &&
    cost?.type === 'pay_mana' && cost.amount === 1 && Object.keys(cost).length === 2 && !extraCost &&
    target?.id === 'scout_opponent' && target.type === 'player' && count.min === 1 && count.max === 1 && Object.keys(count).length === 2 &&
    constraint?.type === 'not_controller' && Object.keys(constraint).length === 1 && !extraConstraint && !extraTarget && Object.keys(target).length === 4 &&
    condition?.type === 'source_owned' && Object.keys(condition).length === 1 && !extraCondition &&
    effect?.type === SELECTED_BATTLE_LOSS && effect.targetRef === target.id && Object.keys(effect).length === 3 && !extra &&
    reward?.type === 'adjust_victory_points' && reward.amount === 2 && Object.keys(reward).length === 2 && !extraReward &&
    limit.type === 'per_round' && limit.uses === 1 && limit.scope === 'this_card' && Object.keys(limit).length === 3 &&
    visibility.revealTiming === 'on_use_declared' && visibility.revealScope === 'servant_package' && Object.keys(visibility).length === 2 &&
    execution.mode === 'automatic' && (allowedOperations === undefined || Array.isArray(allowedOperations) && allowedOperations.length === 0) &&
    !nodes(a.creates).length && !nodes(a.ruleModifiers).length && !nodes(a.bindings).length &&
    !Object.keys(node(a.lifecycle)).length &&
    (!Object.keys(response).length || Object.keys(response).length === 2 && response.order === 'turn_order' && response.passBehavior === 'decline_this_window');
}

export const GOLEM_DEFS = [4,5].map(n => 'servant.avicebron.skill.sc-avicebron-'+n);
export const GOLEM_CLOSE = 'avicebron.golem-unique-close';
export const GOLEM_TARGET = 'golems_to_close';
export const GOLEM_RETIME = 'sc-avicebron-1.defer-golem-close';
export const GOLEM_NUMEROLOGY = 'servant.avicebron.skill.sc-avicebron-1';
export const DON_LANCE = 'servant.donquixote.skill.sc-donquixote-1';
export const DON_GROWTH = 'sc-donquixote-1.fools-courage';
export function isDonLanceGrowth(source: string, input: unknown): boolean {
  const a = node(input), act = node(a.activation), [effect, ...others] = nodes(a.effects);
  const execution = node(a.execution), allowed = execution.allowedOperations;
  return source === DON_LANCE && a.id === DON_GROWTH && a.kind === 'forced_trigger' &&
    exactOkitaKeys(act, ['trigger', 'requiresSourceState']) &&
    act.trigger === 'after_controller_loses_battle' && act.requiresSourceState === 'active' &&
    !others.length && exactOkitaKeys(effect, ['type','amount','maxBonus']) &&
    effect?.type === 'increment_source_permanent_power' && effect.amount === 3 && effect.maxBonus === 12 &&
    ['cost','conditions','targets','creates','ruleModifiers','bindings'].every(key => !nodes(a[key]).length) &&
    ['limit','visibility','lifecycle'].every(key => !Object.keys(node(a[key])).length) &&
    execution.mode === 'automatic' && Array.isArray(allowed) && allowed.length === 0;
}

export const CROWN_DEF = 'servant.avicebron.skill.sc-avicebron-2';
export const CROWN_CLOSE = 'sc-avicebron-2.close-golems';
export const CROWN_CLOSE_DELAYED = 'sc-avicebron-2.close-golems-delayed';
export const CROWN_REWARD = 'sc-avicebron-2.join-golem';
export const CROWN_TARGET = 'crown_golem_to_join';
export const CROWN_FAMILY = [CROWN_DEF, ...GOLEM_DEFS];
const CROWN_ZONES = ['hand', 'deck', 'discard'];
function exactStrings(input: unknown, expected: readonly string[]): boolean {
  return Array.isArray(input) && input.length === expected.length && input.every((value, i) => value === expected[i]);
}
export function isCrownBattleAbility(source: string, input: unknown): boolean {
  const a = node(input), activation = node(a.activation), [e, ...moreEffects] = nodes(a.effects);
  if (source !== CROWN_DEF || a.kind !== 'forced_trigger' || moreEffects.length ||
      !exactOkitaKeys(activation, ['trigger', 'requiresSourceState']) || activation.requiresSourceState !== 'active' ||
      node(a.execution).mode !== 'automatic' || nodes(a.execution && node(a.execution).allowedOperations).length ||
      ['cost','creates','ruleModifiers','bindings'].some(key => nodes(a[key]).length) ||
      ['limit','visibility','lifecycle'].some(key => Object.keys(node(a[key])).length)) return false;
  const [cond, ...others] = nodes(a.conditions);
  if (others.length) return false;
  if (a.id === CROWN_CLOSE || a.id === CROWN_CLOSE_DELAYED) {
    return activation.trigger === (a.id === CROWN_CLOSE ? 'after_battle_result_determined' : 'after_battle_ended') &&
      !nodes(a.targets).length && exactOkitaKeys(cond, ['type']) && cond?.type === 'controller_below_battle_highest_power' &&
      exactOkitaKeys(e, ['type', 'selection', 'cardIds']) && e?.type === 'close_cards' &&
      e.selection === 'all' && exactStrings(e.cardIds, CROWN_FAMILY);
  }
  const [t,...moreTargets] = nodes(a.targets), scope = node(t?.scope), count = node(t?.count);
  const [filter, ...moreFilters] = nodes(t?.constraints), ids = nodes(filter?.conditions);
  return a.id === CROWN_REWARD && activation.trigger === 'after_controller_wins_battle' &&
    exactOkitaKeys(cond, ['type', 'targetRef']) && cond?.type === 'exists_target' && cond.targetRef === CROWN_TARGET &&
    !moreTargets.length && exactOkitaKeys(t, ['id','type','scope','count','constraints']) && t?.id === CROWN_TARGET &&
    t.type === 'card_instance' && exactOkitaKeys(scope, ['zone','owner','controller']) &&
    exactStrings(scope.zone, CROWN_ZONES) && scope.owner === 'controller' && scope.controller === 'self' &&
    exactOkitaKeys(count, ['min','max']) && count.min === 1 && count.max === 1 &&
    !moreFilters.length && exactOkitaKeys(filter, ['type','conditions']) && filter?.type === 'or' &&
    ids.length === GOLEM_DEFS.length && ids.every((item,i) =>
      exactOkitaKeys(item,['type','cardId']) && item.type === 'has_card_id' && item.cardId === GOLEM_DEFS[i]) &&
    exactOkitaKeys(e,['type','target','to','activate']) && e?.type === 'move_card' && e.target === CROWN_TARGET &&
    e.activate === true && exactOkitaKeys(e.to,['zone']) && node(e.to).zone === 'attack_area';
}
export function isGolemCloseAbility(source: string, input: unknown): boolean {
  const a=node(input),[t,...moreTargets]=nodes(a.targets),[e,...moreEffects]=nodes(a.effects);
  const scope=node(t?.scope), count=node(t?.count), [active,nonSkill, family,...moreFilters]=nodes(t?.constraints);
  const aliases=nodes(family?.conditions);
  return GOLEM_DEFS.includes(source) && a.id===GOLEM_CLOSE && a.kind==='passive' && !Object.keys(node(a.activation)).length &&
    t?.id===GOLEM_TARGET && t.type==='card_instance' && Object.keys(t).length===5 && !moreTargets.length &&
    scope.owner==='controller' && scope.controller==='self' && scope.zone==='attack_area' && Object.keys(scope).length===3 &&
    count.min===0 && count.max===6 && Object.keys(count).length===2 && !moreFilters.length &&
    active?.type==='card_active' && Object.keys(active).length===1 &&
    nonSkill?.type==='not_card_type' && nonSkill.cardType==='servant_skill' && Object.keys(nonSkill).length===2 &&
    family?.type==='or' && Object.keys(family).length===2 && aliases.length===GOLEM_DEFS.length &&
    aliases.every((c,i)=>c.type==='has_card_id' && c.cardId===GOLEM_DEFS[i] && Object.keys(c).length===2) &&
    e?.type==='close_cards' && e.target===GOLEM_TARGET && Object.keys(e).length===2 && !moreEffects.length &&
    ['conditions','cost','creates','ruleModifiers','bindings'].every(k=>!nodes(a[k]).length) &&
    node(a.execution).mode==='automatic';
}
export function isGolemRetimeAbility(source: string, input: unknown): boolean {
  const a=node(input), act=node(a.activation), lim=node(a.limit), [cond,...extra]=nodes(a.conditions);
  return source===GOLEM_NUMEROLOGY && a.id===GOLEM_RETIME && a.kind==='phase_action' &&
    act.phase==='combat' && act.opens==='controller_combat_action_window' && act.requiresSourceState==='active' && Object.keys(act).length===3 &&
    lim.type==='per_round' && lim.scope==='this_card' && lim.uses===1 && Object.keys(lim).length===3 &&
    cond?.type==='source_owned' && Object.keys(cond).length===1 && !extra.length &&
    ['targets','cost','effects','creates','ruleModifiers','bindings'].every(k=>!nodes(a[k]).length) &&
    node(a.execution).mode==='automatic';
}

export const AKIHA_BLOODLUST_TOKEN = 'akiha.bloodlust';
export const AKIHA_ASCENSION='akiha.ascension.bloodlust';
export const AKIHA_ASCENSION_CARD='master.akiha.skill.ascension';
export const AKIHA_MANA_PAYMENT = 'akiha.s1.colocated-mana';
export const AKIHA_BLOODLUST_MANA = 'akiha.s1a.spend';
export const AKIHA_BLOODLUST_DECAY = 'akiha.s1a.decay';
export const AKIHA_BLOODLUST_ACTION = 'akiha.s3.low-action';
export const AKIHA_BLOODLUST_THRESHOLDS = 'akiha.s3.thresholds';
export const AKIHA_BLOODLUST_TRANSFORM = 'akiha.s2.transform';
const akihaBloodlustShapes: Record<string, RuleNode> = {
  bloodlust_ascension_modifier_and_plunder: {type:'bloodlust_ascension_modifier_and_plunder',resourceKey:AKIHA_BLOODLUST_TOKEN,
    transformedCostAdd:3,transformedPowerAdd:4,contributorPowerPenalty:-3},
  akiha_colocated_mana_payment: {type:'akiha_colocated_mana_payment',minimumPayerMana:6,perPayerPerRound:1},
  bloodlust_transform_at_round_end: {type:'bloodlust_transform_at_round_end',resourceKey:AKIHA_BLOODLUST_TOKEN,
    threshold:15,lockValue:15,removeAllCommandSeals:true,manaGainMultiplier:2,vpGainNumerator:1,vpGainDenominator:2,vpRounding:'floor'},
  bloodlust_threshold_rules: {type:'bloodlust_threshold_rules',resourceKey:AKIHA_BLOODLUST_TOKEN,
    skillPowerThreshold:5,skillPowerBonus:1,playWaiverThreshold:10,playRequirementType:'skill_zone_mana_at_least',
    playRequirementValue:8,transformThreshold:15},
  bloodlust_initialize: { type: 'bloodlust_initialize', resourceKey: AKIHA_BLOODLUST_TOKEN, initial: 0 },
  bloodlust_track_controller_mana_spend: { type: 'bloodlust_track_controller_mana_spend', resourceKey: AKIHA_BLOODLUST_TOKEN, gainPerManaSpent: 1 },
  bloodlust_decay_after_battle: { type: 'bloodlust_decay_after_battle', resourceKey: AKIHA_BLOODLUST_TOKEN, minLoss: 1, maxLoss: 3, workshopMultiplier: 2 },
  bloodlust_low_threshold_action: { type: 'bloodlust_low_threshold_action', resourceKey: AKIHA_BLOODLUST_TOKEN, maximumResourceExclusive: 5, manaGain: 1, roundPowerGain: 2, resourceGain: 3, blockDecayThisRound: true },
};
const AKIHA_BLOODLUST_EFFECTS = new Set(Object.keys(akihaBloodlustShapes));
function sameAkihaRecord(actual: RuleNode, expected: RuleNode): boolean {
  return Object.keys(actual).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key, value]) => actual[key] === value);
}
function isAkihaBloodlustEffect(a: RuleNode): boolean {
  const expected = akihaBloodlustShapes[str(a.type)];
  return AKIHA_BLOODLUST_EFFECTS.has(str(a.type)) && !!expected && sameAkihaRecord(a, expected);
}
export function isAkihaBloodlustAbility(cardId: string, raw: unknown): boolean {
  const a = node(raw), effects = nodes(a.effects), kind = str(a.kind);
  if (effects.length !== 1 || !isAkihaBloodlustEffect(effects[0]!) ||
      ['conditions','targets','cost','creates','ruleModifiers'].some(key =>
        Array.isArray(a[key]) ? (a[key] as unknown[]).length !== 0 : Object.keys(node(a[key])).length !== 0) ||
      ['lifecycle','limit','visibility'].some(key => Object.keys(node(a[key])).length !== 0)) return false;
  const response = node(a.responseWindow);
  if (Object.keys(response).length && !sameAkihaRecord(response,{order:'turn_order',passBehavior:'decline_this_window'})) return false;
  const execution = node(a.execution);
  if (execution.mode !== 'automatic' || (Array.isArray(execution.allowedOperations) && execution.allowedOperations.length)) return false;
  const type = effects[0]!.type, activation = node(a.activation);
  if (type === 'bloodlust_ascension_modifier_and_plunder') return cardId===AKIHA_ASCENSION_CARD &&
    a.id===AKIHA_ASCENSION && kind==='passive' && !Object.keys(activation).length;
  if (type === 'akiha_colocated_mana_payment') return cardId === 'master.akiha.skill.s1' && a.id === AKIHA_MANA_PAYMENT &&
    kind === 'passive' && !Object.keys(activation).length;
  if (type === 'bloodlust_low_threshold_action') return cardId === 'master.akiha.skill.s3' && a.id === AKIHA_BLOODLUST_ACTION &&
    kind === 'phase_action' && sameAkihaRecord(activation,{phase:'action',opens:'controller_action_window'});
  if (type === 'bloodlust_threshold_rules') return cardId === 'master.akiha.skill.s3' &&
    a.id === AKIHA_BLOODLUST_THRESHOLDS && kind === 'passive' && !Object.keys(activation).length;
  if (type === 'bloodlust_transform_at_round_end') return cardId === 'master.akiha.skill.s2' &&
    a.id === AKIHA_BLOODLUST_TRANSFORM && kind === 'forced_trigger' && sameAkihaRecord(activation,{trigger:'round_end'});
  if (cardId !== 'master.akiha.skill.s1a') return false;
  if (type === 'bloodlust_track_controller_mana_spend') return a.id === AKIHA_BLOODLUST_MANA && kind === 'passive' && !Object.keys(activation).length;
  if (type === 'bloodlust_decay_after_battle') return a.id === AKIHA_BLOODLUST_DECAY && kind === 'forced_trigger' &&
    sameAkihaRecord(activation,{trigger:'after_battle_ended'});
  return a.id === 'akiha.s1a.initialize' && kind === 'forced_trigger' && sameAkihaRecord(activation,{trigger:'game_start'});
}
export function isAkihaAscensionAttackCard(raw: unknown): boolean {
  const a=node(raw), timing=node(a.playTiming), face=node(a.cardFace), ability=nodes(a.abilities);
  return a.id===AKIHA_ASCENSION_CARD && a.cardType==='master_skill' && a.ascensionSkill===true &&
    a.initialPlacement==='outside_game' && sameAkihaRecord(timing,{mode:'attack',phase:'action',window:'controller_play_card_window'}) &&
    face.cost===3 && face.basePower===6 && ability.length===1 && isAkihaBloodlustAbility(AKIHA_ASCENSION_CARD,ability[0]);
}
export function loadAuthoringJson(input: unknown): AuthoringPack {
  const root = node(typeof input === 'string' ? JSON.parse(input) : structuredClone(input));
  if (root.schemaVersion !== 'fd-card-authoring-v1' || !Array.isArray(root.cards) || !str(root.id)) throw new Error('Invalid authoring archive');
  const report: AdapterReportEntry[] = [];
  const cards: Record<string, AuthoringCard> = Object.create(null) as Record<string, AuthoringCard>;
  for (const raw of nodes(root.cards)) {
    const cardId = str(raw.id);
    if (!cardId || cards[cardId] || !Array.isArray(raw.abilities)) throw new Error('Invalid or duplicate card definition');
    const innerBatteryTypes = new Set(['battery_access_marker','battery_commit_use','battery_workshop_available']);
    const containsInnerBattery = (value: unknown): boolean => !!value && typeof value === 'object' &&
      (innerBatteryTypes.has(str(node(value).type)) || Object.values(value).some(containsInnerBattery));
    for(const ability of nodes(raw.abilities)) {
      if(containsInnerBattery(ability)) report.push({cardId,abilityId:str(ability.id),path:'abilities',reason:'Battery internals cannot be authored directly',status:'unsupported',suggestedImplementation:'Use an accepted battery envelope.'});
      else lowerWorkshopBattery(ability);
    }
    const collectResultVars = (value: unknown): string[] => {
      if (Array.isArray(value)) return value.flatMap(collectResultVars);
      if (!value || typeof value !== 'object') return [];
      const n = node(value);
      return [str(n.resultVar), ...Object.values(n).flatMap(collectResultVars)].filter(Boolean);
    };
    const boundVariables = new Map(nodes(raw.abilities).map(a => [str(a.id), [
      ...nodes(Array.isArray(a.cost) ? a.cost : a.cost ? [a.cost] : []).filter(c => c.type === 'pay_mana' || c.type === 'pay_victory_points').map(c => str(node(c.amount).var)).filter(Boolean),
      ...nodes(a.bindings).map(b => str(b.id)).filter(Boolean),
      ...collectResultVars(a.effects),
      ...collectResultVars(a.creates),
    ]]));
    const issue = (path: string, reason: string, abilityId?: string, status: ExecutionMode = 'unsupported') => {
      report.push({ cardId, ...(abilityId ? { abilityId } : {}), path, status, reason,
        suggestedImplementation: 'Add a validated handler and behavioral tests for this field before enabling automation.' });
    };
    if (cardId === BORN_KING_CARD && (raw.abilities.length !== 3 ||
        raw.abilities.filter(a => isAcceptedBornKingAbility(a, cardId)).length !== 2 ||
        raw.abilities.filter(a => isImperialBearingAbility(a,cardId)).length !== 1 ||
        new Set(nodes(raw.abilities).map(a => a.id)).size !== 3)) {
      issue('abilities', 'Prior consecutive wins require exactly the two distinct Born King round-start modifiers and the exact Imperial Bearing component marker');
    }
    if(cardId===JUDGMENT_CARD&&!isJudgmentCardContract(raw))issue('abilities','Final Judgment requires the exact declaration and terminal pair');
    if(cardId===VOID_CARD&&!isAcceptedVoidInspectionCard(raw))
      issue('abilities','Void requires an exact native private deck-bottom permission and defeat capability');
    if(cardId===RYOUGI_ASCENSION&&!isAcceptedRyougiAscensionCard(raw))issue('abilities','Invalid exact Ryougi ascension card envelope');
    if(cardId===CIEL_SECRET_AGENT_CARD&&!isCielSecretAgentCard(raw))
      issue('abilities','Ciel Secret Agent requires the exact native normal engagement marker');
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
      if (n.type==='requires_provider') {
        if(path!=='conditions[0]' || cardId!==KUZUKI_SNAKE || !isKuzukiProviderCondition(n))
          issue(path,'Granted hand ability requires exact owner, provider and hand eligibility',abilityId);
        return;
      }
      if (path==='effects[0]' && str(n.type).startsWith('vessel_cycle_') && nodes(raw.abilities).some(ability =>
          ability.id===abilityId && acceptedAkashaBaseAbility(cardId,ability as unknown as AuthoringAbility))) return;
      if(isThunderNode(n)){
        if(path!=='effects[0]'||!exactThunder(nodes(raw.abilities).find(x=>x.id===abilityId)??{})) issue(path,'Unsupported thunder variant shape',abilityId);
        return;
      }
      if(n.type===ALICE_SHARED_EFFECT||n.type===ALICE_TERRAIN_EFFECT||n.type===ALICE_SACRIFICE_EFFECT){
        if(path!=='effects[0]'||!isAliceSecondaryAbility(nodes(raw.abilities).find(a=>a.id===abilityId) as unknown as AuthoringAbility,cardId))
          issue(path,'Unsupported Alice secondary ability shape',abilityId);
        return;
      }
      if (n.type===ALICE_DEPLOY_EFFECT || n.type===ALICE_MIRROR_EFFECT) {
        if(path!=='effects[0]' || !isAlicePresenceAbility(nodes(raw.abilities).find(a=>a.id===abilityId) as unknown as AuthoringAbility,cardId))
          issue(path,'Unsupported Alice presence ability shape',abilityId);
        return;
      }
      if (ALICE_NATIVE_EFFECTS.includes(str(n.type))) {
        if (path !== 'effects[0]' || !isAliceNativePlayOrLoss(nodes(raw.abilities).find(a=>a.id===abilityId) as unknown as AuthoringAbility,cardId))
          issue(path,'Unsupported Alice play or loss ability shape',abilityId);
        return;
      }
      if (n.type === FUJINO_WARP_ACTIVATE) {
        if (path !== 'effects[0]' || !isFujinoWarpAbility(nodes(raw.abilities).find(a=>a.id===abilityId) as unknown as AuthoringAbility,cardId))
          issue(path,'Unsupported movement topology override shape',abilityId);
        return;
      }
      if (n.type === FUJINO_INJURY_DRAW) {
        if (path !== 'effects[0]' || !isFujinoInjuryDraw(nodes(raw.abilities).find(a=>a.id===abilityId) as unknown as AuthoringAbility,cardId))
          issue(path,'Unsupported injury draw ability shape',abilityId);
        return;
      }
      if ((fixedResourceCostTypes as readonly unknown[]).includes(n.type) && !/^cost\[\d+\]$/.test(path)) {
        issue(path, 'Fixed resource payment is supported only in ability.cost[]', abilityId);
      }
      if(n.type==='predict_battlefield_winners' && path==='effects[0]' && nodes(raw.abilities).some(a=>a.id===abilityId && isBattleWinnerForecast(a))) return;
      if (n.type==='schedule_at_phase' && path==='effects[0]' && nodes(raw.abilities).some(a=>a.id===abilityId && isAdvanceEndLocationDiscard(a))) return;
      if(n.type==='india_event_opponent_immunity'||n.type==='india_milk_no_np_defeat'||n.type==='india_judgment_age'){
        if(path!=='effects[0]'||!nodes(raw.abilities).some(a=>a.id===abilityId&&isIndiaEventMarker(a,cardId)))
          issue(path,'Unsupported India event marker shape',abilityId);
        return;
      }
      if (n.type==='select_india_cycle_removal'||n.type==='increase_india_lostbelt_size') {
        if(path!=='effects[0]'||!nodes(raw.abilities).some(a=>a.id===abilityId&&(n.type==='select_india_cycle_removal'?isIndiaCycleRemoval(a,cardId):isIndiaForceExpansion(a,cardId))))
          issue(path,'Unsupported India cycle effect shape',abilityId);
        return;
      }
      if (n.type==='install_india_era_cycle' && path==='effects[0]' && nodes(raw.abilities).some(a=>a.id===abilityId && isIndiaCycleInstall(a,cardId))) return;
      if (n.type==='schedule_at_phase' && path==='effects[2]' &&
          nodes(raw.abilities).some(a=>a.id===abilityId && isOkitaHaoriSchedule(a,cardId))) return;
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
      if (n.type === 'existing_attack_controlled_by_target' && n.constraints !== undefined) {
        const filters = nodes(n.constraints);
        if (!Array.isArray(n.constraints) || !filters.length || filters.length !== n.constraints.length ||
            filters.some(rule => rule.type !== 'has_attribute' || !str(rule.attribute).trim() || Object.keys(rule).length !== 2)) {
          issue(path, 'Existing-attack constraint accepts only nonempty same-card attribute filters', abilityId);
        }
      }
      if (n.op === 'count_cards' && n.controller !== undefined && (n.scope !== 'public_board' ||
           !['self','engaged_opponents_same_battlefield'].includes(str(n.controller)) || n.owner !== undefined))
        issue(path,'Unsupported public board count controller filter',abilityId);
      if (n.type === 'current_mana_cost_at_least' && (Object.keys(n).length !== 2 ||
          !Number.isSafeInteger(n.value) || Number(n.value) < 0 ||
          !/^effects\[\d+\]\.value\.constraints\[\d+\]$/.test(path))) {
        issue(path, 'Current mana cost threshold is only supported as a card-count filter in a stored effect value', abilityId);
      }
      if (n.op === 'count_cards' && n.scope === 'scored_battle_events' &&
          (!isScoredEventCount(n) || !path.startsWith('effects[0].amount') || !nodes(raw.abilities).some(a =>
            a.id === abilityId && isScoredEventCountVpAbility(a)))) {
        issue(path, 'Scored event count requires explicit printed VP bounds in an automatic winner VP formula', abilityId);
      }
      if (n.op === 'count_cards' && n.controller !== undefined && (n.scope !== 'public_board' || (n.controller !== 'self' && !(n.controller==='engaged_opponents_same_battlefield' && nodes(n.constraints).length===1 && nodes(n.constraints)[0]?.type==='above_controller_highest_active_attack' && Object.keys(nodes(n.constraints)[0]!).length===1)) || n.owner !== undefined))
        issue(path,'Public count only accepts the exact self controller filter',abilityId);
      if (n.type === 'controller_all_attacks_face_down_this_round') {
        const a = nodes(raw.abilities).find(entry => entry.id === abilityId);
        const grant = nodes(a?.effects);
        const limit = node(a?.limit);
        if (Object.keys(n).length !== 1 || path !== 'conditions[0]' || cardId !== 'master.iliya.skill.s3' ||
            abilityId !== 'iliya.small-grail.round-end-mana' || a?.kind !== 'forced_trigger' ||
            node(a.activation).trigger !== 'round_end' || nodes(a.conditions).length !== 1 || nodes(a.targets).length ||
            nodes(a.cost).length || nodes(a.creates).length || nodes(a.ruleModifiers).length || Object.keys(limit).length !== 3 ||
            limit.type !== 'per_round' || limit.uses !== 1 || limit.scope !== 'this_card' || grant.length !== 1 ||
            Object.keys(grant[0]!).length !== 2 || grant[0]?.type !== 'adjust_mana' || grant[0]?.amount !== 1)
          issue(path, 'Small Grail requires the exact source-scoped round-end recovery', abilityId);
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
      const akihaBloodlustNode = isAkihaBloodlustEffect(n);
      if (AKIHA_BLOODLUST_EFFECTS.has(str(n.type)) && (path !== 'effects[0]' ||
          node(raw.owner).id !== 'master.akiha' || raw.cardType !== 'master_skill' ||
          !isAkihaBloodlustAbility(cardId, nodes(raw.abilities).find(candidate => candidate.id === abilityId)))) {
        issue(path, 'Bloodlust requires the original Akiha ability and exact effect shape', abilityId);
      }
      const exactRecycleNode = isAutomaticRecycleKeepGainCounterEffect(n) || isSpendCounterIgnoreBattleLossEffect(n) ||
        isDiscardBasicReplayCounterEffect(n) || isPhysicalCardReplayGrowthEffect(n);
      const privateRoundNode = ['bind_private_round_player', 'is_private_round_player', 'controller_won_with_private_round_player'].includes(str(n.type));
      if (privateRoundNode) {
        const keys = n.type === 'bind_private_round_player' ? ['type','key','targetRef'] : ['type','key'];
        if (!/^[a-z][a-z0-9.-]{0,79}$/.test(str(n.key)) ||
            Object.keys(n).length !== keys.length || Object.keys(n).some(key=>!keys.includes(key)) ||
            (n.type === 'bind_private_round_player' && !str(n.targetRef))) {
          issue(path, 'Invalid private round player binding node', abilityId);
        }
      }
      if (n.type === OPPONENT_CARD_ZONE_PROTECTION &&
          (n.duration !== 'this_round' || !isOpponentCardZoneProtectionScope(n.scope) ||
           !Object.prototype.hasOwnProperty.call(n,'amount') ||
           Object.keys(n).some(key=>!['type','duration','scope','amount'].includes(key)))) {
        issue(path, 'Invalid opponent card-zone protection modifier', abilityId);
      }
      const commanderNode = containsCommanderLifecyclePrivilegedNode({ type: n.type }) || isDefinitionSetActiveCardCountAtLeastCondition(n);
      for (const key of Object.keys(n)) if (!mechanicKeys.has(key) && !(n.type===PARTICIPANT_DISPUTE_EFFECT&&['minimumHandCount','victoryPointLoss','sealPayment'].includes(key)) &&
          !(n.type===TOKIOMI_BURN_UPGRADE&&['costBonus','powerBonus','penaltyPerMark','removeManaCost'].includes(key)) && !(key === 'cards' && n.type === 'seed_attached_supply') &&
          !isBeastSourcingType(n) && !(['source_bound_definition_persistence_override','logical_day_definition_play_override'].includes(str(n.type)) &&
            ['targetDefinitionId','cycleKey','day','requirementType','requirementValue','ignorePerGamePlayLimit','grantResidual'].includes(key)) &&
          !isLogicalDayAwakenEffect(n) && !isLogicalDayAwakeSettlementEffect(n) && !isLogicalDayInitializer(n) && !isLogicalDayBoundaryEffect(n) && !isLogicalDayResetEffect(n) && !isLogicalDayJoinEffect(n) && !isLogicalDayCounterEffect(n) && !isLogicalDayCondition(n) &&
          !(isBattleLuckCloseDrawPlayEffect(n) && ['discardAttribute', 'maxClosePerOpponent', 'excludePerGame', 'refund',
            'drawCount', 'playDrawnCard', 'immediatePlayQuota', 'actionAbilityPermission'].includes(key)) &&
          !(isRevealHandRoundPowerEffect(n) && ['minBasePower', 'perCard'].includes(key)) &&
          !(commanderNode && ['definitionIds', 'activeOnly', 'sourceZone', 'destinationZone'].includes(key)) &&
          !(privateRoundNode && key === 'key') &&
          !(n.type === CUTTING_COST && key === 'targetDefinitionId') &&
          !(n.type === JOINT_OTHER_ATTACK_MODIFIER_EFFECT && key === 'manaCostIncrease') &&
          !(n.type === SAME_BATTLEFIELD_TURN_ORDER_ATTACK_EFFECT && key === 'lossVp') && !exactRecycleNode && !reactionEffect && !akihaBloodlustNode &&
        !(n.type === 'create_temporary_attack' && ['basePower', 'basic', 'cardId', 'residual'].includes(key)) &&
        !(n.type === 'close_cards' && ['ratio', 'cardId', 'cardIds', 'selection'].includes(key)) &&
        !(innerBatteryTypes.has(str(n.type)) && key === 'key') &&
        !(n.type === TIMED_GLOBAL_RESOURCE_SUPPRESSION && ['resource','roundsAfterCurrent'].includes(key)) &&
        !(isScoredEventCount(n) && ['minPrintedVp','maxPrintedVp'].includes(key)) &&
        !(n.type==='move_player' && key==='retainOriginalTerrain' && n.retainOriginalTerrain===true) &&
        !(n.type === 'inspect_target_hand_optional_return_one_to_owner_deck' && key === 'cooldown' && n.destination === 'owner_deck_top' && n.cooldown === 'next_round_after_move') &&
        !(n.type === 'create_independent_deck' && key === 'definitions') &&
        !(n.type === 'source_phase_ability_used_this_round' && key === 'abilityId') &&
        !(n.type === CIEL_CREMATION_MARKER && ['minimumMana','extraManaCost'].includes(key)) && !(n.type === TERRAIN_UPKEEP && key === 'victoryPointCost') && !(n.type === 'power_bonus' && ['starts','cleanup'].includes(key))) issue(`${path}.${key}`, 'Unmapped mechanic field', abilityId);
      if (n.type === 'power_bonus' && n.cleanup !== undefined && !isModifierOnlyRoundPower(n))
        issue(path, 'Modifier-only expiry needs additive controller round total power', abilityId);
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
      if (n.type === ROUND_START_DEFEAT_EFFECT && (path !== 'effects[0]' || !isRoundStartDefeatAbility(cardId,nodes(raw.abilities).find(a=>a.id===abilityId)))) {
        issue(path,'Round-start defeat requires the precise committed attack play envelope',abilityId);
      }
      if (n.type === FRANK_BATTLE_PRINTED_COST_EFFECT && (path !== 'effects[0]' || !isFrankBattlePrintedCost(cardId, nodes(raw.abilities).find(a => a.id === abilityId)))) {
        issue(path, 'Printed attack mana power requires the precise active combat source envelope', abilityId);
      }
      if (n.type === FRANK_BASIC_CLOSE_EFFECT && (path !== 'effects[0]' || !isFrankBasicClose(cardId, nodes(raw.abilities).find(a => a.id === abilityId)))) {
        issue(path, 'Close and printed-power refund requires the precise declared active combat target envelope', abilityId);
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
      if (n.type === 'increase_this_card_mana_cost') {
        const a = nodes(raw.abilities).find(candidate => candidate.id === abilityId), activation = node(a?.activation);
        if (cardId !== 'servant.cu.skill.sc-cu-1' || abilityId !== 'sc-cu-1.cost-increase' ||
            a?.kind !== 'forced_trigger' || activation.trigger !== 'on_card_played' || activation.opens !== 'immediate' ||
            Object.keys(activation).length !== 2 || nodes(a.effects).length !== 1 ||
            [a.cost,a.conditions,a.targets,a.creates,a.ruleModifiers,a.bindings].some(v => nodes(v).length) ||
            n.amount !== 2 || Object.keys(n).length !== 2) issue(path,'Unsupported exact Cu source cost growth shape',abilityId);
      }
      if (n.type === 'settle_cu_participant_vp') {
        const a = nodes(raw.abilities).find(candidate => candidate.id === abilityId), activation = node(a?.activation);
        if (cardId !== 'servant.cu.skill.sc-cu-3' || abilityId !== 'sc-cu-3.gouging-soaring-spear' ||
            a?.kind !== 'forced_trigger' || activation.trigger !== 'after_battle_ended' || activation.opens !== 'immediate' ||
            activation.requiresSourceState !== 'active' || Object.keys(activation).length !== 3 ||
            nodes(a.effects).length !== 1 || [a.cost,a.conditions,a.targets,a.creates,a.ruleModifiers,a.bindings].some(v => nodes(v).length) ||
            Object.keys(n).length !== 1) issue(path,'Unsupported exact Cu terminal participant VP shape',abilityId);
      }
      if (n.type === 'replace_location_event_from_deck') {
        const a = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const activation = node(a?.activation);
        const targets = nodes(a?.targets), target = targets[0], scope = node(target?.scope), count = node(target?.count);
        if (cardId !== 'servant.iskandar.skill.sc-iskandar-2' || abilityId !== 'sc-iskandar-2.event-replacement' ||
            a?.kind !== 'phase_action' || activation.phase !== 'action' || activation.opens !== 'controller_action_window' ||
            activation.requiresSourceState !== 'active' || nodes(a?.effects).length !== 1 || targets.length !== 1 ||
            target?.id !== 'replacement_event' || target.type !== 'event_card' || target.visibility !== 'private_to_controller' ||
            Object.keys(target).length !== 5 || Object.keys(scope).length !== 1 ||
            !Array.isArray(scope.zones) || scope.zones.length !== 1 || scope.zones[0] !== 'event_battlefield' ||
            Object.keys(count).length !== 2 || count.min !== 1 || count.max !== 1 ||
            nodes(a?.cost).length || nodes(a?.ruleModifiers).length || nodes(a?.creates).length ||
            n.target !== target.id || Object.keys(n).length !== 2) issue(path, 'Unsupported exact Iskandar event replacement semantic shape', abilityId);
      }
      if (n.type === 'schedule_deployment_on_battle_win') {
        const ability = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const activation = node(ability?.activation), effects = nodes(ability?.effects), limit = node(ability?.limit);
        const modifier = node(effects[0]?.modifier);
        if (cardId !== 'servant.vlad.skill.sc-vlad-1' || abilityId !== 'sc-vlad-1.defend' ||
            ability?.kind !== 'passive' || activation.phase !== 'combat' || activation.opens !== 'controller_combat_action_window' ||
            effects.length !== 2 || effects[0]?.type !== 'create_modifier' || effects[1]?.type !== n.type ||
            modifier.type !== 'power_bonus' || modifier.aggregate !== 'total' || modifier.amount !== -4 ||
            modifier.duration !== 'this_round' || node(modifier.scope).subject !== 'players_moved_into_current_battlefield' ||
            nodes(ability.cost).length !== 1 || nodes(ability.cost)[0]?.type !== 'pay_mana' || nodes(ability.cost)[0]?.amount !== 1 ||
            limit.type !== 'per_round' || limit.uses !== 1 || limit.scope !== 'this_card' || Object.keys(n).length !== 1) {
          issue(path, 'Unsupported deferred battlefield deployment semantic shape', abilityId);
        }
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
            ability?.kind !== 'phase_action' || activation.phase !== 'action' ||
            activation.opens !== 'controller_action_window' || Object.keys(activation).length !== 3 ||
            activation.requiresSourceState !== 'active' || !path.includes('effects') || Object.keys(n).length !== 1 ||
            nodes(ability?.effects).length !== 1 || nodes(ability?.targets).length || nodes(ability?.cost).length ||
            nodes(ability?.creates).length || nodes(ability?.ruleModifiers).length || str(node(ability?.execution).mode || 'automatic') !== 'automatic') {
          issue(path, 'Stratagem offer belongs to the exact Kotarou action-phase activation', abilityId);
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
          molay_friday_preparation:[2,'sc-molay-2.preparation','','phase_action','effects'],
          molay_tempt_location:[3,'sc-molay-3.temptation','','phase_action','effects'],
        }[str(n.type)]!;
        if (cardId!==base+expected[0] || abilityId!==expected[1] || str(activation.trigger)!==expected[2] ||
            ability?.kind!==expected[3] || !path.includes(String(expected[4])) || Object.keys(n).length!==1 ||
            (n.type==='molay_friday_preparation' && (Object.keys(activation).length!==3 ||
              activation.phase!=='preparation' || activation.opens!=='controller_action_window' ||
              activation.requiresSourceState!=='active')) ||
            nodes(ability?.effects).length!==1 || nodes(ability?.cost).length || nodes(ability?.creates).length ||
            nodes(ability?.ruleModifiers).length || str(node(ability?.execution).mode||'automatic')!=='automatic' ||
            (expected[4]==='effects' && nodes(ability?.targets).length)) {
          issue(path,'Molay mechanic requires its exact printed card and activation',abilityId);
        }
      }
      if (n.type===ENKIDU_CHAINS_EFFECT && (abilityId!==ENKIDU_CHAINS_ABILITY || path!=='effects[0]'))
        issue(path,'Chains of Heaven requires the canonical top-level player binding',abilityId);
      if (n.type === 'has_player_status' &&
          (n.statusId !== 'poisoned' || Object.keys(n).length !== 2)) issue(path, 'Unsupported named player status read', abilityId);
      if (n.type === 'apply_player_status' &&
          (n.statusId !== 'poisoned' || !['until_end_of_this_round','until_end_of_next_round'].includes(str(n.duration)) ||
           Object.keys(n).length !== 4 || !nodes(nodes(raw.abilities).find(a => a.id === abilityId)?.targets)
             .some(t => t.id === n.targetRef && t.type === 'player' && t.selection === 'all'))) {
        issue(path, 'Named player status requires a declared automatic player target and supported duration', abilityId);
      }
      if (n.type === 'controller_won_terminal_battle' &&
          (Object.keys(n).length !== 1 || !['after_battle_ended', 'after_battle_result_determined'].includes(str(node(nodes(raw.abilities).find(a => a.id === abilityId)?.activation).trigger))))
        issue(path, 'Frozen terminal winner requires a phase-terminal trigger', abilityId);
      if (n.type === 'engaged_opponent_has_higher_victory_points' && (Object.keys(n).length !== 1 || node(nodes(raw.abilities).find(a => a.id === abilityId)?.activation).phase !== 'combat')) {
        issue(path, 'Comparing an engaged opponent’s current VP requires a parameterless combat condition', abilityId);
      }
      if (n.type === EVENT_CHALLENGE) {
        const a=nodes(raw.abilities).find(a=>a.id===abilityId), t=nodes(a?.targets)[0], scope=node(t?.scope), count=node(t?.count);
        if (a?.kind!=='optional_trigger' || node(a.activation).trigger!==EVENT_PLACEMENT_REVEALED || nodes(a.effects).length!==1 ||
            nodes(a.targets).length!==1 || t?.type!=='card_instance' || t.visibility!=='private_to_controller' || t.id!==n.target ||
            scope.owner!=='controller' || scope.controller!=='self' || scope.zone!=='hand' || count.min!==1 || count.max!==1 ||
            n.amount!==3 || Object.keys(n).length!==3) issue(path,'Challenge requires a single private own-hand payment for the revealed event',abilityId);
      }
      if (n.type === ARM_BATTLE_CO_VICTORY && !isPaidBattleCoVictory(node(nodes(raw.abilities).find(a => a.id === abilityId)))) {
        issue(path, 'Co-victory needs a once-per-game combat ability with a bound own-hand payment', abilityId);
      }
      if (n.type === WORKSHOP && !workshopSource(str(raw.id),nodes(raw.abilities).find(a=>a.id===abilityId))) issue(path,'Workshop requires the physical Taiga ascension',abilityId);
      if (n.type === TIGER && !tigerSource(str(raw.id),nodes(raw.abilities).find(a=>a.id===abilityId))) issue(path,'Tiger stamps require the original victory ability and exact loser set',abilityId);
      if (n.type === 'modify_mana_storage_cap' && !isManaStorageCapEffect(n)) issue(path, 'Invalid mana storage cap effect', abilityId);
      if (isAmakusaLinkedEffect(n.type)) {
        const a = nodes(raw.abilities).find(entry => entry.id === abilityId);
        if (node(raw.owner).id !== 'master.amakusa' || raw.cardType !== 'master_skill' || path !== 'effects[0]' ||
            !acceptsAmakusaLinkedShape(cardId,a as unknown as import('./types').AuthoringAbility | undefined)) {
          issue(path,'Linked role is restricted to the authorized Amakusa card and exact effect shape',abilityId);
        }
      }
      if(n.type===KIREI_ASCENSION_EXECUTOR&&(cardId!==KIREI_ASCENSION||path!=='conditions[0]'||raw.initialPlacement!=='outside_game'||
          !isKireiExecutorImmunity(nodes(raw.abilities).find(a=>a.id===abilityId))))issue(path,'Executor immunity requires the exact native ascension declaration',abilityId);
      if((n.type===KIREI_ASCENSION_SUPERVISOR||n.type===KIREI_ASCENSION_DEFEAT_EFFECT) && (cardId!==KIREI_ASCENSION||
          path!==(n.type===KIREI_ASCENSION_SUPERVISOR?'conditions[0]':'effects[0]')||raw.initialPlacement!=='outside_game'||
          !isKireiSupervisorDefeat(nodes(raw.abilities).find(a=>a.id===abilityId))))issue(path,'Supervisor true-name defeat requires the exact native ascension declaration',abilityId);
      if(n.type===KIREI_BASIC_MARKER && (cardId!==KIREI_ASCENSION||path!=='effects[0]'||raw.initialPlacement!=='outside_game'||
          !isKireiBasicPower(nodes(raw.abilities).find(a=>a.id===abilityId)))) issue(path,'Executor basic power requires the exact native ascension declaration',abilityId);
      if(n.type==='shishigou_spell_reference'&&(!['master.shishigou.skill.s2','master.shishigou.skill.s3'].includes(cardId)||path!=='effects[0]'||node(raw.owner).id!=='master.shishigou'||!isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard)||!isShishigouReferenceAbility(nodes(raw.abilities).find(a=>a.id===abilityId),cardId)))issue(path,'Necromancy reference requires its native card',abilityId);
      if(n.type===ASC_MARKER_EFFECT&&(cardId!==ASC_SOURCE||path!=='effects[0]'||node(raw.owner).id!=='master.shishigou'||raw.initialPlacement!=='outside_game'||!isShishigouAscensionMarker(nodes(raw.abilities).find(a=>a.id===abilityId),cardId)))issue(path,'Necromancy requires its exact native ascension marker',abilityId);
      if((n.type===COLD_EFFECT||n.type===COLD_REVEAL_EFFECT) && (cardId!==COLD_SOURCE||path!=='effects[0]'||node(raw.owner).id!=='master.shishigou'||!isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard)||!isColdStorageAbility(nodes(raw.abilities).find(a=>a.id===abilityId),cardId)))issue(path,'Cold storage requires its exact native clause',abilityId);
      if(n.type===KIREI_RECON_EFFECT && (cardId!==KIREI_SUPERVISOR||abilityId!=='kirei.supervisor-recon'||path!=='effects[0]'||Object.keys(n).length!==1)) issue(path,'Supervisor recon requires its exact native effect',abilityId);
      if ((n.type===KIREI_EXECUTOR_CONDITION||n.type===KIREI_SUPERVISOR_CONDITION) && (path!=='conditions[0]'||!isKireiRoleCondition(n,cardId,abilityId)||!isKireiRoleAction(nodes(raw.abilities).find(a=>a.id===abilityId),cardId))) issue(path,'Kirei role requires exact native role-card declaration',abilityId);
      if (n.type === 'source_definition_basic_attack_power_bonus') {
        const a = nodes(raw.abilities).find(entry => entry.id === abilityId);
        const activation = node(a?.activation);
        if (cardId !== 'master.amakusa.skill.ascension' || node(raw.owner).id !== 'master.amakusa' ||
            raw.cardType !== 'master_skill' || raw.initialPlacement !== 'outside_game' ||
            abilityId !== 'amakusa.ascension.applause' || path !== 'effects[0]' ||
            a?.kind !== 'forced_trigger' || activation.trigger !== 'on_card_played' ||
            activation.sourceDefinitionId !== 'servant.shakespeare.skill.sc-shakespeare-3' ||
            Object.keys(activation).length !== 2 || nodes(a?.effects).length !== 1 ||
            nodes(a?.conditions).length || nodes(a?.targets).length || nodes(a?.cost).length ||
            nodes(a?.creates).length || nodes(a?.ruleModifiers).length ||
            node(a?.execution).mode !== 'automatic' || nodes(node(a?.execution).allowedOperations).length ||
            n.amount !== 4 || n.duration !== 'while_source_active' || Object.keys(n).length !== 3) {
          issue(path, 'Applause requires the fixed Amakusa ascension and publicly played Shakespeare source', abilityId);
        }
      }
      if (n.type && !supportedTypes.has(str(n.type)) && !akihaBloodlustNode) issue(`${path}.type`, `Unmapped type: ${str(n.type)}`, abilityId);
      if (n.op && !formulaOps.has(str(n.op))) issue(`${path}.op`, `Unmapped formula: ${str(n.op)}`, abilityId);
      if (n.op) validateFormulaNode(n, path, abilityId);
      if (typeof n.value === 'number' && (!Number.isFinite(n.value) || Math.abs(n.value) > 1_000_000)) {
        issue(`${path}.value`, 'Formula literal outside the allowed bound', abilityId);
      }
      const rawVarName = str(n.var ?? n.name);
      const resultRefOk = rawVarName.startsWith('result.') && declaredResultBindings.has(rawVarName.split('.')[1] ?? '');
      const serverMetric = (['controller.water_wheel_amount', 'controller.wheel_count', 'controller.tengen_yin', 'controller.tengen_yang', 'controller.availableMana', 'controller.vp', 'controller.location_competition_vp', 'controller.deployment_bonus', 'source_card_active_round_count', 'game.round_number', 'consecutive_play_rounds',
        'controller.movement_distance_this_round',
        'round.number', 'controller.players_moved_in_this_round', 'controller.mana_spent_this_round',
        'controller.battlefields_passed_or_stayed_this_round'] as string[]).includes(rawVarName) || resultRefOk ||
        (rawVarName === 'play.selected_non_special_attribute_count' && !abilityId && path === 'cardFace.cost.formula' &&
          isGilBabylonChoiceCost(cardId, node(raw.cardFace))) ||
        (rawVarName==='beast.paid_x'&&!abilityId&&path==='cardFace.cost.formula'&&!!mappedBeastVariableFee(raw)) ||
        (rawVarName.startsWith('controller.counter.') && rawVarName.length > 'controller.counter.'.length) ||
        (rawVarName === 'battle_opponent_count' && path.startsWith('effects[') &&
          nodes(raw.abilities).some(a => a.id === abilityId && ['after_battle_ended', 'after_battle_result_determined'].includes(str(node(a.activation).trigger)) &&
            nodes(a.targets).some(t => t.type === 'player' && t.selection === 'all' && t.selector === 'frozen_battle_opponents'))) ||
        (rawVarName === 'battle_opponent_count' && path === 'effects[0].amount' &&
          nodes(raw.abilities).some(ability => ability.id === abilityId && isBattleOpponentCountReward(ability)));

      if ((n.var !== undefined || n.op === 'var') && !serverMetric &&
        !(abilityId && boundVariables.get(abilityId)?.includes(str(n.var ?? n.name)))) {
        issue(`${path}.var`, `Unbound server metric or variable: ${str(n.var ?? n.name)}`, abilityId);
      }
      if (n.formulaRef === 'card.currentManaCost' || n.formulaRef === 'karna.engagedOpponentCount') {
        const index = /^cost\[(\d+)\]\.amount$/.exec(path);
        const declaration = nodes(raw.abilities).find(ability => ability.id === abilityId);
        if (!index || !declaration || nodes(declaration.cost)[Number(index[1])]?.type !== 'pay_mana' || Object.keys(n).length !== 1) {
          issue(path + '.formulaRef', 'Current card mana cost is only supported as the direct amount of an ability pay_mana cost', abilityId);
        }
      } else if (n.formulaRef === 'target.currentManaCost') {
        if (path !== 'effects[0].amount' || !nodes(raw.abilities).some(a => a.id === abilityId && isBradamanteRingClose(cardId,a)))
          issue(`${path}.formulaRef`, 'Unmapped formula reference outside current-target mana close', abilityId);
      } else if (n.formulaRef===MURAMASA_PRINT_REF) {
        if (path!=='cardFace.basePower.formula' || root.id!=='master.artoira' || node(raw.owner).id!=='master.artoira' || !isMuramasaEnvelope(raw as unknown as AuthoringCard) || Object.keys(n).length!==1) issue(path+'.formulaRef','Muramasa printed reference requires the exact authored ascension envelope',abilityId);
      } else if (n.formulaRef && n.formulaRef !== 'cardFace.basePower' && n.formulaRef !== 'card.storedValue' && n.formulaRef !== 'ability.usesThisRound') issue(`${path}.formulaRef`, 'Unmapped formula reference', abilityId);
      if (n.formulaRef === 'ability.usesThisRound') {
        const reason = usageReferenceIssue(n, abilityId);
        if (reason) issue(`${path}.formulaRef`, reason, abilityId);
      }
      if (n.owner && n.owner !== 'controller') issue(`${path}.owner`, 'Only controller ownership is supported', abilityId);
      if (n.player && n.player !== 'controller') issue(`${path}.player`, 'Only controller resource/movement effects are supported', abilityId);
      if (['all_in_game_skills_face_up','battle_winner_turned_skill_face_up_this_round'].includes(str(n.type))) {
        const trigger = n.type === 'all_in_game_skills_face_up' ? 'when_all_in_game_skills_face_up' : 'after_controller_wins_battle';
        const consumer = nodes(raw.abilities).find(a => a.id === abilityId);
        if (!/^conditions\[\d+\]$/.test(path) || Object.keys(n).length !== 1 ||
            consumer?.kind !== 'forced_trigger' || node(consumer.activation).trigger !== trigger)
          issue(path, 'Skill face condition requires its authoritative forced trigger', abilityId);
      }
      if (n.type === 'reveal_information') {
        const subject = str(n.subject);
        if (!['controller.servant', 'target.servant'].includes(subject)) issue(`${path}.subject`, 'Unsupported reveal subject', abilityId);
        if (subject === 'target.servant' && !str(n.targetRef)) issue(`${path}.targetRef`, 'Targeted reveal requires targetRef', abilityId);
      }
      if (['adjust_mana', 'adjust_victory_points', 'pay_mana', 'can_adjust_mana'].includes(str(n.type)) &&
        (n.amount === undefined || typeof n.amount === 'string' || typeof n.amount === 'boolean')) issue(`${path}.amount`, 'Expected a numeric amount or controlled AST', abilityId);
      if (n.type === AMAKUSA_BORROW_EFFECT && (path !== 'effects[0]' || abilityId !== AMAKUSA_BORROW_ABILITY ||
          !isAmakusaBorrowAbility(cardId,nodes(raw.abilities).find(ability => ability.id === abilityId)))) {
        issue(path, 'Unsupported deck-top loan contract', abilityId);
      }
      if (n.type === 'move_card' && !str(n.target) && !hasBattleLoserSkillSetAside(n))
        issue(`${path}.target`, 'Card movement requires a declared target reference', abilityId);
      if (n.resultMetric !== undefined) {
        const ability = nodes(raw.abilities).find(a => a.id === abilityId);
        const target = nodes(ability?.targets).find(t => t.id === n.target);
        const scope = node(target?.scope), to = node(n.to);
        const eventSum = path === 'effects[0]' && n.resultMetric === EVENT_PRINTED_VP_SUM &&
          isAmakusaEventPowerInitializer(cardId, ability) && isAmakusaEventPrintedPower(face.basePower);
        if (!eventSum && (!/^effects\[\d+\]$/.test(path) || n.type !== 'move_card' || n.resultMetric !== 'base_power_sum' ||
            !/^[A-Za-z_][A-Za-z0-9_]*$/.test(str(n.resultVar)) || n.face !== 'face_up' ||
            to.zone !== 'discard' || Object.keys(to).length !== 1 ||
            target?.type !== 'card_instance' || scope.zone !== 'hand' || scope.owner !== 'controller' || scope.controller !== 'self' ||
            Object.keys(n).some(key => !['type', 'target', 'to', 'face', 'bind', 'resultVar', 'resultMetric'].includes(key)))) {
          issue(path, n.type === 'move_event_card' ? 'Printed event VP sum requires the supported face-up removal and power initializer' :
            'Base-power sum requires a public move of selected own hand cards to discard', abilityId);
        }
      }
      if (n.resultVar && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(str(n.resultVar))) issue(`${path}.resultVar`, 'Result variable must be a stable identifier', abilityId);
      if (n.type === 'move_player' && !str(n.to)) issue(`${path}.to`, 'Player movement requires a destination target reference', abilityId);
      if (n.type === 'draw_cards' && !(node(n.count).var==='controller.wheel_count' && Object.keys(node(n.count)).length===1) && (!Number.isSafeInteger(n.count) || Number(n.count) < 0)) issue(`${path}.count`, 'Draw count must be a nonnegative integer', abilityId);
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
      if (str(n.type) === 'source_card_value_exists' && (!path.startsWith('conditions') ||
          !isSourceCardValuePresenceCondition(n) || !storedIds.has(str(n.id))))
        issue(path, 'Physical value presence needs a declared same-card value key', abilityId);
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
        const acceptedGolemClose = isGolemCloseAbility(cardId,ability) && nodes(ability?.effects)[0]===n;
        if (!acceptedProportionalClose && !acceptedExplicitIdsClose && !acceptedGolemClose && !isBradamanteRingClose(cardId,ability) && ((!acceptedSameBasePower && !acceptedEngagedBoardClose) ||
            Object.keys(n).some(k => !['type','id','target','resultVar','bind'].includes(k)))) {
          issue(path, 'Close requires a declared card target and an accepted selector/envelope', abilityId);
        }
      }
      if (n.type === 'base_power_at_most' && (typeof n.value !== 'number' || !Number.isFinite(n.value))) issue(`${path}.value`, 'Base power bound must be finite', abilityId);
      if(n.type===JUDGMENT_EFFECT&&(path!=='effects[0]'||!isJudgmentAbility(nodes(raw.abilities).find(a=>a.id===abilityId),cardId,'settle'))) {
        issue(path,'Final Judgment requires the exact frozen post-scoring terminal',abilityId);
      }
      if (n.type === PRIOR_BATTLE_WINS_CONDITION) {
        const ability = nodes(raw.abilities).find(a => a.id === abilityId);
        if (path !== 'conditions[0]' || !isAcceptedBornKingAbility(ability, cardId)) {
          issue(path, 'Prior consecutive wins require the exact Born King round-start condition', abilityId);
        }
      }
      if (n.type === 'controller_lost_battle_last_round' && (cardId !== 'servant.angra.skill.sc-angra-2' ||
          abilityId !== 'sc-angra-2.eternal-binding' || Object.keys(n).length !== 1)) {
        issue(path, 'Previous-round loss requires the exact Eternal Binding route', abilityId);
      }
      if (n.type === 'move_card' && n.target === 'card.x-avenger' && node(n.scope).zone === 'discard' &&
          (cardId !== 'servant.angra.skill.sc-angra-2' || abilityId !== 'sc-angra-2.eternal-binding' ||
          Object.keys(n).length !== 4 || Object.keys(node(n.scope)).length !== 1 ||
          Object.keys(node(n.to)).length !== 1 || !['hand','attack_area'].includes(str(node(n.to).zone)))) {
        issue(path, 'Scoped Avenger movement requires the exact Eternal Binding route', abilityId);
      }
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
      if (n.type === 'create_modifier' && node(n.modifier).rule === 'card.manaCost' && path !== 'effects[0]')
        issue(path, 'Permanent replay cost must be a top-level source modifier', abilityId);
      if (n.type === 'create_modifier' && node(n.modifier).type === 'power_bonus' &&
          node(n.modifier).operation === 'multiply' && (!permittedSourceBaseMultiplier || n.modifier !== permittedSourceBaseMultiplier) &&
          !isAcceptedSourceCardModifier(node(n.modifier)) && !isControllerBasePowerMultiplier(node(n.modifier))) {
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
      if(n.type===PARTICIPANT_DISPUTE_EFFECT){const a=nodes(raw.abilities).find(x=>x.id===abilityId);if(!participantDisputeProducer(a as unknown as ShiftedRefillAbility|undefined)||String(raw.cardType)!=='master_deck_card')issue(path,'Exact participant dispute producer required',abilityId);}
      if(n.type===DRAW_BONUS){const a=nodes(raw.abilities).find(x=>x.id===abilityId);if(!drawBonusShape(a as unknown as ShiftedRefillAbility|undefined)||String(raw.cardType)!=='master_deck_card')issue(path,'Exact owned deck draw bonus shape required',abilityId);}
      if(n.type===SHIFT_REFILL||n.type===LIVE_PUBLIC_HAND){
        const a=nodes(raw.abilities).find(x=>x.id===abilityId);
        if(!shiftedRefillShape(a as unknown as ShiftedRefillAbility|undefined) || JSON.stringify([raw.cardType,node(raw.playTiming).mode])!==JSON.stringify(['master_skill','ability_only']))
          issue(path,'Native deferred refill requires its exact paired passive shape',abilityId);
      }
      if (n.type === 'set_zone_visibility') {
        const ability = nodes(raw.abilities).find(candidate => candidate.id === abilityId);
        const publicHand = n.zone === 'hand' && n.owner === 'controller' && n.visibility === 'public' &&
          node(ability?.lifecycle).duration === 'this_round';
        if (!publicHand && (n.visibility !== 'public' || n.zone !== 'discard')) {
          issue(`${path}.visibility`, 'Visibility requires public discard or controller hand with this_round lifecycle', abilityId);
        }
      }
      if (n.type === SELECTED_BATTLE_LOSS) {
        const authored = nodes(raw.abilities).find(a => a.id === abilityId);
        if (!isAndersenScout(str(raw.id), authored) || nodes(authored?.effects)[0] !== n)
          issue(path, 'Unsupported selected battle loss continuation', abilityId);
      }
      if (n.type === 'shuffle_matching_discard_into_deck' &&
          (!str(n.target) || !str(n.targetRef) || n.target === n.targetRef || !str(n.resultVar) ||
           Object.keys(n).some(key => !['type','target','targetRef','resultVar'].includes(key)))) {
        issue(path, 'Targeted discard shuffle requires an attribute choice, a player target and an actual result variable', abilityId);
      }
      if (n.type === 'additional_discard_play_cost' &&
          (!/^playRequirements\[\d+\]$/.test(path) || raw.additionalPlay !== true ||
           nodes(raw.playRequirements).filter(req=>req.type==='additional_discard_play_cost').length !== 1 ||
           n.count !== 2 || Object.keys(n).some(key=>!['type','count'].includes(key)))) {
        issue(path, 'Discard attribute payment requires an additional play and exactly two cards', abilityId);
      }
      if (n.type === 'shuffle_zone_into_deck' && (node(n.from).zone !== 'discard' || node(n.to).zone !== 'deck')) issue(`${path}.from`, 'Only discard-to-deck shuffle is supported', abilityId);
      for (const [key, child] of Object.entries(n)) scan(child, `${path}.${key}`, abilityId);
    };
    const face = node(raw.cardFace);
    const weakness = !Object.prototype.hasOwnProperty.call(face,'zoneMoveReplacement') &&
      !Object.prototype.hasOwnProperty.call(face,'combatHandRule') && str(root.id)==='servant.okita' &&
      raw.cardType==='servant_deck_card' && node(raw.owner).type==='servant' && node(raw.owner).id==='servant.okita' &&
      Array.isArray(raw.abilities) && raw.abilities.length===0 &&
      isOkitaWeaknessRules(cardId,face,raw.zoneMoveReplacement,raw.combatHandRule);
    if (!weakness && (cardId===OKITA_WEAKNESS || raw.zoneMoveReplacement!==undefined || raw.combatHandRule!==undefined ||
        face.zoneMoveReplacement!==undefined || face.combatHandRule!==undefined)) {
      issue('combatHandRule','Unsupported Weak Constitution card-level semantics');
    }
    scan(face.cost, 'cardFace.cost'); scan(face.basePower, 'cardFace.basePower'); scan(face.requirements, 'cardFace.requirements');
    if (face.hasReversalEffect !== undefined && typeof face.hasReversalEffect !== 'boolean') issue('cardFace.hasReversalEffect', 'Expected boolean reversal metadata');
    if (face.revealsTrueNameOnReverse !== undefined && typeof face.revealsTrueNameOnReverse !== 'boolean') issue('cardFace.revealsTrueNameOnReverse', 'Expected boolean reverse reveal metadata');
    if (face.revealsTrueNameOnReverse === true && face.hasReversalEffect !== true) issue('cardFace.revealsTrueNameOnReverse', 'Reverse reveal requires an authored reversal effect');
    if (face.semanticCategory !== undefined && face.semanticCategory !== OUTER_GOD_LIFE_CATEGORY) issue('cardFace.semanticCategory', 'Unsupported semantic card category');
    if (typeof face.basePower === 'string') issue('cardFace.basePower', 'String expressions are forbidden; provide a formula AST');
    scan(raw.playRequirements, 'playRequirements');
    const robinMaskRequirements = nodes(raw.playRequirements).filter(r=>r.type==='robin_no_other_skill_in_batch');
    if (robinMaskRequirements.length && (cardId!=='servant.robin.skill.sc-robin-2' ||
        robinMaskRequirements.length!==1 || Object.keys(robinMaskRequirements[0]!).length!==1)) {
      issue('playRequirements','Unsupported exact Robin Hood skill-batch restriction');
    }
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
    const hasEventPowerInitializer = isAmakusaEventPrintedPower(printedPower) &&
      nodes(raw.abilities).some(ability => isAmakusaEventPowerInitializer(cardId, ability));
    validateStoredNodes(printedPower, 'cardFace.basePower', hasNativeStoredPowerInitializer || hasEventPowerInitializer || !!beast999StoredPowerId(raw) ? 'formula' : 'dead');
    const babylonSelection = node(raw.playSelection);
    const babylonCost = isGilBabylonChoiceCost(cardId, face);
    if (babylonCost && (str(root.id) !== 'servant.gil' || raw.cardType !== 'servant_skill' ||
        node(raw.owner).id !== 'servant.gil' || node(raw.owner).type !== 'servant' ||
        babylonSelection.type !== 'attribute_selection' || Object.keys(babylonSelection).length !== 3 ||
        babylonSelection.costPerAttribute !== 1 ||
        JSON.stringify(babylonSelection.attributes) !== JSON.stringify(GIL_BABYLON_ATTRIBUTES))) {
      issue('playSelection', 'Babylon requires its exact distinct non-special attribute selection at X mana');
    }
    if (cardId === GIL_BABYLON_CARD && raw.playSelection !== undefined && !babylonCost) {
      issue('playSelection', 'Babylon attribute selection requires its exact printed X cost');
    }
    if (face.cost !== undefined && !(typeof face.cost === 'number' && Number.isFinite(face.cost) && face.cost >= 0)) {
      const cost = node(face.cost);
      if (cost.formula === undefined || Object.keys(cost).some(key => key !== 'formula' && key !== 'printedExpression') ||
          (cost.printedExpression !== undefined && typeof cost.printedExpression !== 'string')) {
        issue('cardFace.cost', 'Expected a nonnegative printed mana cost or a formula object');
      } else if (!babylonCost && !mappedBeastVariableFee(raw) && !validPrintedRoundCost(cost.formula)) {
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
    if (timing.role!==undefined &&
        (timing.role!=='regular_attack' || str(raw.cardType)!=='master_skill' || Object.keys(timing).length!==3 ||
         timing.phase!=='action' || timing.window!=='controller_play_card_window' || timing.mode!==undefined ||
         !Number.isSafeInteger(node(raw.cardFace).cost) || !Number.isSafeInteger(node(raw.cardFace).basePower) ||
         nodes(raw.abilities).some(a=>nodes(a.effects).some(e=>e.type==='append_only_rule'))))
      issue('playTiming','Invalid explicit regular master attack role');
    const abilityOnly = timing.mode === 'ability_only' && Object.keys(timing).length === 1;
    const bazettCounterAttack = str(root.id) === 'master.bazett' && str(raw.id) === 'master.bazett.skill.s2' &&
      str(raw.cardType) === 'master_skill' && timing.mode === 'attack' && timing.phase === 'action' &&
      timing.window === 'controller_play_card_window' && Object.keys(timing).length === 3 &&
      face.cost === 1 && face.basePower === 4;
    const siegBalmungAttack = str(root.id) === 'master.sieg' && cardId === 'master.sieg.skill.s2' &&
      str(raw.cardType) === 'master_skill' && timing.mode === 'attack' && timing.phase === 'action' &&
      timing.window === 'controller_play_card_window' && Object.keys(timing).length === 3 &&
      face.cost === 4 && face.basePower === 8 && initialPlacement === 'outside_game';
    const akihaAscensionAttack = root.id==='master.akiha' && node(raw.owner).id==='master.akiha' && isAkihaAscensionAttackCard(raw);
    if (timing.mode !== undefined ? !abilityOnly && !bazettCounterAttack && !siegBalmungAttack && !akihaAscensionAttack : str(raw.cardType) !== 'event' && (timing.phase !== 'action' || timing.window !== 'controller_play_card_window')) issue('playTiming', 'Unsupported card play window or mode');
    const seen = new Set<string>();
    const abilities = nodes(raw.abilities).map((a): AuthoringAbility => {
      const beastNodes = (value:unknown):number => value && typeof value==='object'
        ? (isBeastSourcingType(value)?1:0)+Object.values(value).reduce<number>((n,v)=>n+beastNodes(v),0) : 0;
      if (beastNodes(a) && (beastNodes(a)!==1 || root.id!=='master.chaos' || !validBeastEnvelope(cardId,a as unknown as AuthoringAbility))) {
        issue('abilities','Beast side deck requires the accepted exact source and envelope',str(a.id));
      }
      const id = str(a.id); if (!id || seen.has(id)) throw new Error('Invalid or duplicate ability id'); seen.add(id);
    if(id===KIREI_IDENTITY_ABILITY&&(cardId!==KIREI_IDENTITY||!isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard)||node(raw.owner).id!=='master.kirei'||!isKireiIdentityAbility(a)))issue('abilities','Kirei identity requires exact native overview marker',id);
    if(id===KIREI_INTEL&&(cardId!==KIREI_SUPERVISOR||!isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard)||node(raw.owner).id!=='master.kirei'||!isKireiIntelAbility(a)))issue('abilities','Private class grant requires the exact native Kirei Supervisor marker',id);
      if (id==='sion.s17.seal-play-cost' && (cardId!=='master.sion.skill.s17' || Object.keys(node(a.limit)).length!==0 ||
          nodes(a.effects).length!==1 || nodes(a.effects)[0]?.type!==CARD_PLAY_COMMAND_SEAL_COST_EFFECT))
        issue('effects','The recurring Black Barrel seal cost only belongs to its own card',id);
      if (selectsAttackToClose(a) && isAcceptedOpponentCloseToOneAbility(a, 'authoring')) {
        a = { ...a, conditions: [{ type: 'controller_at_battlefield_with_exactly_one_opponent' }] };
      }
      const activation = node(a.activation); const lifecycle = node(a.lifecycle);
      const soloPlay = soloPlayDefinition(a) === cardId;
      const defeatIgnore = isActiveDefeatIgnoreAbility(a,false,cardId);
      const alteraProtection = isAlteraProtectionAbility(cardId,a);
      if (id===ALTERA_PROTECTION && !alteraProtection) issue('ruleModifiers','Unsupported Altera attack protection',id);
      if (id===ALTERA_DISCOUNT && !isAlteraDiscountAbility(cardId,a)) issue('ruleModifiers','Unsupported Altera current-event cost discount',id);
      const terminalClose = isCrowdedTerminalCloseAbility(a) || isJaguarmanTerminalCloseAbility(cardId,a);
      if (id===JAGUAR_FOREST_CLOSE && !isJaguarmanTerminalCloseAbility(cardId,a))
        issue('conditions','Unsupported Forest terminal close shape',id);
      if (id===JAGUAR_FOREST_POWER && !jaguarForestPowerModifier(cardId,a))
        issue('effects','Unsupported Forest moved or redeployed multiplier shape',id);
      const abilityKeys = new Set(['id', 'kind', 'printedClause', 'markers', 'activation', 'conditions', 'targets', 'effects', 'cost',
        'ruleModifiers', 'creates', 'lifecycle', 'responseWindow', 'limit', 'visibility', 'execution', 'copies', 'transforms',
        'bindings', 'sourceEligibility']);
      for (const key of Object.keys(a)) if (!abilityKeys.has(key)) issue(key, 'Unmapped ability field', id);
      const execution = node(a.execution); const mode = str(execution.mode || 'automatic');
      if (!['automatic', 'host_adjudicated', 'unsupported', 'text_unconfirmed'].includes(mode)) issue('execution.mode', 'Invalid execution mode', id);
      if (activation.trigger && !triggers.has(str(activation.trigger))) issue('activation.trigger', 'Unmapped trigger', id);
      const situationReads = nodes(a.conditions).filter(c=>c.type==='active_situation_printed_mana_positive');
      if (situationReads.length && (str(raw.cardType)!=='event' || a.kind!=='passive' || mode!=='automatic' ||
          activation.trigger!=='while_active' || activation.eventController!=='event_player' ||
          nodes(a.conditions).length!==1 || situationReads.some(c=>Object.keys(c).some(k=>!['type','negated'].includes(k)) ||
            (c.negated!==undefined && c.negated!==true)))) {
        issue('conditions', 'Printed situation mana is only supported by neutral continuous event bonuses', id);
      }
      const kaynethCleanupEntry = cardId === 'master.kayneth.skill.ascension' && id === 'kayneth.ascension.retain-attacks' &&
        activation.trigger === 'phase_changed' && nodes(a.effects)[0]?.type === TIMED_RETENTION_EFFECT;
      if ((activation.trigger === 'kayneth_volumen_servant_draw' ||
          nodes(a.effects).some(e => e.type === 'kayneth_reveal_drawn_volumen_and_draw')) &&
          !(cardId === 'master.kayneth.skill.ascension' && id === 'kayneth.ascension.reveal-volumen' &&
            a.kind === 'optional_trigger' && mode === 'automatic' && activation.trigger === 'kayneth_volumen_servant_draw' &&
            activation.requiresSourceState === 'active' && !activation.phase && nodes(a.effects).length === 1 &&
            nodes(a.effects)[0]?.type === 'kayneth_reveal_drawn_volumen_and_draw' && !nodes(a.targets).length)) {
        issue('activation.trigger', 'Volumen reaction requires the native owned Fluid Mechanics draw', id);
      }
      const neutralActionMana = str(raw.cardType) === 'event' && neutralActionPhaseManaAmount(a) !== undefined;
      const kariyaPreparation=cardId==='master.kariya.skill.s4'&&id==='kariya.collapse'&&a.kind==='forced_trigger'&&mode==='automatic'&&
          activation.trigger==='phase_changed'&&activation.phase==='preparation'&&Object.keys(activation).length===2&&nodes(a.effects).length===1&&nodes(a.effects)[0]?.type==='kariya_collapse';
      if (activation.trigger === 'phase_changed' && !kaynethCleanupEntry && !neutralActionMana && !kariyaPreparation &&
          (cardId !== 'servant.molay.skill.sc-molay-2' || id !== 'sc-molay-2.preparation' ||
            activation.phase !== 'preparation' || activation.requiresSourceState !== 'active' ||
            nodes(a.effects)[0]?.type !== 'molay_friday_preparation')) {
        issue('activation.trigger', 'Phase transition entry is restricted to accepted printed phase hooks', id);
      }
      if (activation.phase && !['preparation', 'advance', 'action', 'combat'].includes(str(activation.phase))) issue('activation.phase', 'Unmapped phase', id);
      if (activation.requiresSourceState && activation.requiresSourceState !== 'active') issue('activation.requiresSourceState', 'Unmapped source state', id);
      if (activation.eventController !== undefined && !['placement_controller', 'event_player'].includes(str(activation.eventController))) {
        issue('activation.eventController', 'Unsupported event-rule controller source', id);
      }
      if (activation.eventLocationId !== undefined &&
          (!str(activation.eventLocationId) || !['after_controller_enters_location', 'after_player_deployed_to_battlefield', 'after_player_deployed_to_location'].includes(str(activation.trigger)))) issue('activation.eventLocationId', 'Event location requires a supported location-bearing trigger', id);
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
      permittedSourceBaseMultiplier = hiddenLuckBasePowerBridgeModifier(a) ?? ownFistDiscardPowerBridgeModifier(a);
      for (const field of ['effects', 'conditions', 'cost', 'creates']) {
        if (field === 'conditions' && terminalClose) scan(nodes(a.conditions).filter(c => !isCrowdedBattleCondition(c)), field, id);
        else scan(a[field], field, id);
      }
      if (id===GOLEM_RETIME && !isGolemRetimeAbility(cardId,a)) issue('effects','Invalid Golem retiming declaration',id);
      const neutralSlotModifiers=nodes(a.ruleModifiers);
      const neutralSlotModifier=node(neutralSlotModifiers[0]), neutralSlotScope=node(neutralSlotModifier.scope);
      const validNeutralSlotLayer = str(raw.cardType)==='event' && a.kind==='passive' && mode==='automatic' &&
        activation.trigger==='while_active' && activation.eventController==='event_player' && Object.keys(activation).length===2 &&
        !['effects','conditions','targets','cost','creates','bindings'].some(key=>nodes(a[key]).length) &&
        !Object.keys(node(a.limit)).length && lifecycle.duration==='while_card_active' &&
        lifecycle.cleanup==='when_card_leaves_active_area' && Object.keys(lifecycle).length===2 &&
        neutralSlotModifiers.length===1 && neutralSlotModifier.rule==='battle.totalPower' &&
        typeof neutralSlotModifier.id==='string' && neutralSlotScope.subject==='controller' &&
        neutralSlotScope.powerRule==='terrain_bonus' && neutralSlotScope.layer==='base' && Object.keys(neutralSlotScope).length===3 &&
        ((neutralSlotModifier.operation==='ignore' && Object.keys(neutralSlotModifier).length===4) ||
         (neutralSlotModifier.operation==='add' && Number.isSafeInteger(neutralSlotModifier.value) && Object.keys(neutralSlotModifier).length===5));
      if (invalidTerrainLayer(validNeutralSlotLayer ? {...a,ruleModifiers:[]} : a)) issue('effects', 'Unsupported terrain layer shape', id);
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
      if (containsTerrainCapability(a) && !isTerrainCapability(a as unknown as AuthoringAbility)) {
        issue('effects', 'Unsupported unclaimed terrain/upkeep passive envelope', id);
      }
      for (const cost of nodes(a.cost)) if (cost.type === 'transfer_vp_to_owner' && !isExactVpTransferCost(cost)) issue('cost', 'Unsupported exact VP transfer cost shape', id);
      if (cardId === 'servant.chiron.skill.sc-chiron-2' && /^sc-chiron-2\.exchange\.(strength|quick|agility|magic|special|np)(\.settle)?$/.test(id))
        issue('activation', 'Legacy per-attribute Chiron exchange is replaced by the unified sc-chiron-2.exchange declaration', id);
      const chironDeclaration = cardId === 'servant.chiron.skill.sc-chiron-2' && id === 'sc-chiron-2.exchange' &&
        a.kind === 'phase_action' && node(a.activation).phase === 'combat' && node(a.activation).opens === 'controller_combat_action_window' &&
        nodes(a.conditions).length === 1 && nodes(a.conditions)[0]?.type === 'source_card_in_zone' && nodes(a.conditions)[0]?.zone === 'skill' &&
        !nodes(a.targets).length && !nodes(a.effects).length && !nodes(a.cost).length && !nodes(a.creates).length &&
        !nodes(a.ruleModifiers).length && !Object.keys(node(a.limit)).length && !Object.keys(node(a.lifecycle)).length &&
        !Object.keys(node(a.visibility)).length && !nodes(a.bindings).length;
      const chironSettlement = cardId === 'servant.chiron.skill.sc-chiron-2' && id === 'sc-chiron-2.exchange.settle' &&
        a.kind === 'forced_trigger' && node(a.activation).trigger === 'after_battle_result_determined';
      if (cardId === 'servant.chiron.skill.sc-chiron-2' && ['sc-chiron-2.exchange','sc-chiron-2.exchange.settle'].includes(id) &&
          !(chironDeclaration || chironSettlement)) issue('effects', 'Invalid unified Chiron exchange declaration/settlement shape', id);
      const chironTargets = nodes(a.targets);
      const chironRefs = chironTargets.map(target => str(target.id));
      const chironConditions = nodes(a.conditions);
      const chironEffects = nodes(a.effects);
      const reward = nodes(chironEffects[1]?.branches);
      const comparison = node(reward[0]?.if);
      const grant = nodes(reward[0]?.then);
      const chironExchangeShape = chironSettlement &&
        chironConditions.some(c => c.type === 'source_phase_ability_used_this_round' && c.abilityId === 'sc-chiron-2.exchange') &&
        chironConditions.some(c => c.type === 'source_card_in_zone' && c.zone === 'skill') &&
        ['own','other'].every(ref => chironConditions.some(c => c.type === 'exists_target' && c.targetRef === ref)) &&
        chironRefs.join(',') === 'own,other' &&
        chironTargets.every((target,index) => {
          const scope = node(target.scope), count = node(target.count), constraints = nodes(target.constraints);
          const battle = constraints.find(x => x.type === 'controlled_by_battle_participant');
          return target.type === 'card_instance' && scope.zone === 'attack_area' && scope.owner === 'any' &&
            scope.controller === (index ? 'any' : 'self') && count.min === 1 && count.max === 1 &&
            battle?.type === 'controlled_by_battle_participant' && battle.value === (index ? 'opponent' : undefined) &&
            Object.keys(battle).length === (index ? 2 : 1) && constraints.length === 4 &&
            constraints.some(x => x.type === 'card_active') &&
            constraints.some(x => x.type === 'not' && node(x.condition).type === 'card_face_down') &&
            constraints.some(x => x.type === 'not' && node(x.condition).type === 'not_card_type' && node(x.condition).cardType === 'basic_attack');
        }) && nodes(a.effects)[0]?.type === 'exchange_cards_to_hands' &&
        nodes(a.effects)[0]?.target === 'own' && nodes(a.effects)[0]?.targetRef === 'other' &&
        chironEffects.length === 2 && chironEffects[1]?.type === 'branch' && reward.length === 1 &&
        comparison.type === 'gt' && node(comparison.left).var === 'ownPower' && node(comparison.right).var === 'otherPower' &&
        grant.length === 1 && grant[0]?.type === 'adjust_victory_points' && grant[0]?.amount === 2 &&
        Object.keys(grant[0]).every(k => k === 'type' || k === 'amount') &&
        !Object.keys(node(a.limit)).length && nodes(a.cost).length === 0 &&
        nodes(a.creates).length === 0 && nodes(a.ruleModifiers).length === 0 &&
        nodes(a.bindings).length === 2 && ['own','other'].every(ref => nodes(a.bindings).some(b => b.read === 'target.base_power' && b.targetRef === ref));
      if (JSON.stringify([a.targets,a.effects]).match(/"(controlled_by_battle_participant|exchange_cards_to_hands)"/) &&
        !chironExchangeShape) issue('effects', 'Battle exchange requires the exact Chiron two-target battle route', id);
      for (const snapshot of nodes(a.bindings)) {
        if (snapshot.read === 'target.base_power') {
          if (!chironExchangeShape || !chironRefs.includes(str(snapshot.targetRef)) ||
              snapshot.id !== (snapshot.targetRef === 'own' ? 'ownPower' : 'otherPower') ||
              Object.keys(snapshot).some(key => !['id','read','targetRef','readAt'].includes(key)))
            issue('bindings.read', 'Exchange base power requires the corresponding singleton card target', id);
        } else if (!['controller.mana', 'controller.command_seals', 'round.number', 'target.mana', 'target.command_seals','engaged_opponents.unused_seals','battle.actual_seal_using_opponents'].includes(str(snapshot.read))) {
          issue('bindings.read', `Unsupported snapshot source: ${str(snapshot.read)}`, id);
        }
        const readAt = str(snapshot.readAt);
        if (readAt && !['resolution_start', 'after_target_selection'].includes(readAt)) {
          issue('bindings.readAt', `Unsupported snapshot readAt: ${readAt}`, id);
        }
      }
      if (hasBattleLoserSkillSetAside(a) && (str(raw.cardType) !== 'servant_skill' || !isBattleLoserSkillSetAside(a))) {
        issue('effects', 'Battle-loser skill set-aside requires its exact forced win movement and elimination lifecycle', id);
      }
      const bitenMove = isBitenAfterMove(cardId, a);
      if ((id === BITEN_AFTER_MOVE || nodes(a.targets).some(t=>[BITEN_MOVE_ATTACK,BITEN_MOVE_FACE].includes(str(t.id)))) && !bitenMove)
        issue('effects','Unsupported Biten movement play contract',id);
      const bitenDualSource = isKagetoraBitenDualSource(cardId, raw, a);
      const danzouOverclock = isDanzouOverclock(cardId, a);
      if (id === DANZOU_OVERCLOCK && !danzouOverclock) issue('effects', 'Invalid Overclock extra-play contract', id);
      if (containsInvalidServantTrueNameHide(a.effects) || containsInvalidServantTrueNameHide(a.creates)) {
        issue('effects', 'hide_servant_true_name accepts only type or duration until_round_end', id);
      }
      for (const effect of nodes(a.effects)) {
        if (effect.type === 'activate_source_skill_and_gain_first_activation_round_vp' && !Object.keys(effect).every(k => k === 'type')) {
          issue('effects', 'activate_source_skill_and_gain_first_activation_round_vp accepts no extra fields', id);
        }
        if (effect.type === 'angra_verg_discard_at_battle_end' && (
          cardId !== 'servant.angra.skill.sc-angra-1' || id !== 'sc-angra-1.verg-settlement' ||
          a.kind !== 'forced_trigger' || node(a.activation).trigger !== 'after_battle_ended' ||
          Object.keys(effect).length !== 1
        )) issue('effects', 'Angra battle end discard requires its exact printed source', id);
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
        if (effect.type === 'play_selected_cards' && !bitenDualSource && !bitenMove && !danzouOverclock &&
            !nodes(a.targets).some(t => t.id === effect.target && t.type === 'card_instance' && (node(t.scope).zone === 'hand' || (node(t.scope).zone === 'discard' && node(t.scope).owner === 'controller' && node(t.scope).controller === 'self')))) {
          issue('effects.target', 'Effect play requires a declared hand-card or controlled own discard target', id);
        }
        if (effect.type === 'move_event_card' && !(effect.resultMetric === EVENT_PRINTED_VP_SUM && hasEventPowerInitializer && isAmakusaEventPowerInitializer(cardId,a)) &&
            !nodes(a.targets).some(t => t.id === effect.target && t.type === 'event_card')) {
          issue('effects.target', 'Event movement requires a declared event-card target', id);
        }
        if (effect.type === 'move_source_event' && str(raw.cardType) !== 'event') {
          issue('effects.type', 'move_source_event is valid only on an event rule definition', id);
        }
        if (effect.type === 'move_player') {
          const to = str(effect.to);
          const declared = nodes(a.targets).some(t => t.id === to);
          const canonical = (locationIds as readonly string[]).includes(to);
          if (!declared && !canonical && !(to === CONTROLLER_LOCATION && isDeathClawAbility(cardId,a))) issue('effects.to', `move_player destination '${to}' is neither a declared target nor a map location`, id);
          // No targetRef means "move the controller itself", which is the common authored shape.

        }
      }
      for (const target of nodes(a.targets)) {
        if (!['card_instance', 'location', 'choice', 'player', 'event_card'].includes(str(target.type))) issue('targets.type', 'Unmapped target type', id);
        if (target.type === 'choice') {
          for (const [index, option] of nodes(target.options).entries()) {
            const storedGate = isStoredValueChoiceOptionGate(option.conditions) && storedIds.has(str(nodes(option.conditions)[0]?.id));
            if (option.conditions !== undefined && !isMovedThisRoundChoiceOptionGate(option.conditions) && !isManaThresholdChoiceOptionGate(option.conditions) && !storedGate) {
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
            const exactEnkiduScope = cardId===ENKIDU_ARMAMENT_CARD && id===ENKIDU_ARMAMENT_DISCARD && target.id===ENKIDU_ARMAMENT_PREFIX && scope.zone==='enkidu_stack';
            if (!union && !validZones.includes(str(scope.zone)) && !exactEnkiduScope && !(cardId==='master.reines.skill.s1' && id==='reines.alchemist' && target.id==='reines_stock' && scope.zone==='outside_game') && !(cardId==='master.shiki-nanaya.skill.s1b'&&id==='shiki.demon-hunter.opening'&&target.id==='shiki_stock_selection'&&scope.zone==='outside_game')) issue('targets.scope.zone', 'Unmapped target zone', id);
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
          const acceptedSameLocationSkillController = target.type === 'card_instance' && scope.controller === 'opponents_same_location' && scope.zone === 'skill';
          if (scope.controller && !['self', 'any'].includes(str(scope.controller)) && !acceptedEngagedBoardController && !acceptedSameLocationSkillController && !isBradamanteRingClose(cardId,a)) issue('targets.scope.controller', 'Only self or any controller targets are supported', id);
        }
        for (const filter of nodes(target.constraints).filter(c => c.type === 'no_controlled_attack_above_stored_power')) {
          if (target.type !== 'player' || target.selector !== 'engaged_opponents' ||
              a.kind !== 'phase_action' || node(a.activation).phase !== 'combat' ||
              !isStoredCardValueId(filter.id) || !storedIds.has(filter.id) || Object.keys(filter).length !== 2) {
            issue('targets.constraints', 'Attack-power threshold requires one stored same-card value on a combat opponent target', id);
          }
        }
        if (target.selector === MOVING_OPPONENT_AT_OTHER_NON_WORKSHOP &&
            (target.type !== 'player' || target.selection !== 'all' || !['after_controller_enters_location','after_player_deployed_to_location'].includes(str(node(a.activation).trigger)) ||
             a.kind !== 'forced_trigger' || node(target.count).min !== 1 || node(target.count).max !== 1 ||
             !nodes(a.conditions).some(c => c.type === 'event_player_is_opponent') ||
             !nodes(a.conditions).some(c => c.type === 'exists_target' && c.targetRef === target.id))) {
          issue('targets.selector', 'Moving opponent must be the uniquely bound entrant at the native movement event', id);
        }
        if (target.selector === 'deployment_event_player' &&
            (target.type !== 'player' || target.selection !== 'all' ||
             node(a.activation).trigger !== 'after_player_deployed_to_location' ||
             !nodes(a.conditions).some(c=>c.type==='exists_target' && c.targetRef===target.id))) {
          issue('targets.selector', 'Deployment recipient needs an automatic set gated by the native deployment event', id);
        }
        if (target.selector === 'frozen_battle_opponents' &&
            (target.type !== 'player' || target.selection !== 'all' || !['after_battle_ended', 'after_battle_result_determined'].includes(str(node(a.activation).trigger)))) {
          issue('targets.selector', 'Frozen battle opponents require an automatic player set at the phase terminal', id);
        }
        const count = node(target.count); const min = Number(count.min ?? 1); const max = Number(count.max ?? 1);
        if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || min > max) issue('targets.count', 'Invalid target cardinality', id);
      }
      if (([DEATH_CLAW_PULL, DEATH_CLAW_VP].includes(id) || nodes(a.targets).some(t =>
          [ADJACENT_UNENGAGED_OPPONENTS, BATTLE_OPPONENTS_BELOW_POWER].includes(str(t.selector)))) && !isDeathClawAbility(cardId, a))
        issue('effects', 'Unsupported scoped Death Claw target/settlement contract', id);
      if (id === BRADAMANTE_RING_CLOSE && !isBradamanteRingClose(cardId,a))
        issue('effects', 'Unsupported exact current-target mana close contract', id);
      const acceptedStaticCombatRewardDistribution = isAcceptedStaticCombatRewardDistributionAbility(a);
      const acceptedImperialBearing=isImperialBearingAbility(a,cardId);
      if(id===IMPERIAL_BEARING&&!acceptedImperialBearing)issue('ruleModifiers','Unsupported exact Imperial Bearing component marker',id);
      const acceptedDeckBottomInspection=isAcceptedNativeDeckBottomDeclaration(a,cardId);
      if(id===VOID_INSPECTION&&!acceptedDeckBottomInspection)issue('ruleModifiers','Unsupported private deck-bottom permission',id);
      if (isVoidDefeatCandidate(a)&&!isAcceptedVoidDefeat(a,cardId)) issue('effects','Unsupported native Void battle defeat',id);
      const acceptedCielSecretAgent=isCielSecretAgent(a,cardId);
      if(id===CIEL_SECRET_AGENT&&!acceptedCielSecretAgent)issue('ruleModifiers','Unsupported exact Secret Agent normal movement rule',id);
      const acceptedPaidCostCombatPower = isAcceptedRoundActiveAttackPaidCostCombatPowerAbility(a);
      const acceptedDeploymentDestinationReplacement = isAcceptedLowerVpLoneBattlefieldDeploymentAbility(a);
      const acceptedFaceUpCardsPerRound = isAcceptedStaticFaceUpCardsPerRoundAbility(a, 'authoring');
      const boudicaCloseProtection = isBoudicaOpponentCloseProtection(a, cardId);
      const atalantaBoar = isAtalantaBoarResidual(a, cardId);
      if (id===ATALANTA_BOAR_RESIDUAL && !atalantaBoar) issue('ruleModifiers','Unsupported exact Atalanta Boar contract',id);
      if (id === BOUDICA_CLOSE_PROTECTION && mode === 'automatic' && !boudicaCloseProtection) {
        issue('ruleModifiers', 'Unsupported exact Boudica opponent close protection', id);
      }
      for (const m of nodes(a.ruleModifiers)) {
        if (atalantaBoar) continue; // All three nodes are consumed by the exact physical-source readers.
        if ((m.id === 'set_engaged_opponent_strength_attack_power_zero' || id === 'sc-arthur-2.invisible-air') &&
            !isAcceptedMagicResistanceIndependentModifierLifecycle(a, m, cardId)) {
          issue('ruleModifiers', 'Unsupported exact Arthur Strength-zero modifier', id);
        }
        const acceptedRewardModifier = acceptedStaticCombatRewardDistribution && m === nodes(a.ruleModifiers)[0];
        const acceptedPaidCostModifier = acceptedPaidCostCombatPower && m === nodes(a.ruleModifiers)[0];
        const acceptedDeploymentModifier = acceptedDeploymentDestinationReplacement && m === nodes(a.ruleModifiers)[0];
        const acceptedSkillUseForbid = classifyAcceptedSkillUseForbidModifier(m);
        const acceptedCardCloseForbid = boudicaCloseProtection || (mode === 'automatic' && lifecycle.duration === 'this_round' &&
          isAcceptedControlledCardCloseForbidModifier(m));
        const acceptedFaceUpPlayLimit = acceptedFaceUpCardsPerRound && m === nodes(a.ruleModifiers)[0];
        const acceptedCardPlayPhase = mode === 'automatic' && lifecycle.duration === 'while_card_active' &&
          str(m.rule) === 'card.playPhase' && str(m.operation) === 'add' && str(m.value) === 'combat' &&
          str(node(m.scope).subject) === 'all_players' && str(node(m.scope).zone) === 'hand' &&
          nodes(node(m.scope).constraints).length > 0;
        const acceptedStrengthCap = mode === 'automatic' && isMeltStrengthCapAbility(a, cardId);
        const operationSupported = acceptedStrengthCap || (ruleModifierOperations as readonly string[]).includes(str(m.operation)) ||
          (acceptedRewardModifier && m.operation === 'replace') ||
          (acceptedDeploymentModifier && m.operation === 'replace');
        if ((m.rule==='attack.currentPower' || m.rule==='card.currentPower') && !['add','set'].includes(str(m.operation))) {
          const scope=node(m.scope);
          const duration=str(lifecycle.duration) || str(node(m.lifecycle).duration);
          const supportedWard=m.rule==='attack.currentPower' && m.operation==='ignore' &&
            mode==='automatic' && a.kind==='phase_action' && ['this_round','next_round'].includes(duration) &&
            (scope.constraints===undefined || Array.isArray(scope.constraints) &&
              scope.constraints.every(filter=>validAttackPowerWardConstraint(filter))) &&
            ['attack_card','source_card','this_card'].includes(str(scope.object)) &&
            (m.value===undefined || m.value===true) &&
            (scope.subject===undefined || ['controller','self','all_players','source_card','source_card_owner',
              'opponents_same_battlefield','engaged_opponents_same_battlefield','opponents_at_same_battlefield','opponents_same_location'].includes(str(scope.subject))) &&
            Object.keys(scope).every(key=>['object','subject','controller','constraints'].includes(key));
          if (!supportedWard && !acceptedStrengthCap) issue('ruleModifiers','Unsupported current-power protection or operation',id);
        }
        const sharedScope = node(m.scope);
        const strictScopeKeys = (...fields: string[]) => Object.keys(sharedScope).length === fields.length &&
          fields.every(key => Object.prototype.hasOwnProperty.call(sharedScope,key));
        if (m.rule === 'card.textEffects' && (m.operation !== 'forbid' || a.kind !== 'passive' ||
            node(a.activation).trigger !== 'while_active' || mode !== 'automatic' ||
            !strictScopeKeys('subject','object','attribute','activeCompanion') ||
            sharedScope.subject !== 'opponents_same_location' || sharedScope.object !== 'attack_card' ||
            !str(sharedScope.attribute) || !/^servant[.][a-z0-9.-]+[.]skill[.][a-z0-9.-]+$/.test(str(sharedScope.activeCompanion)))) {
          issue('ruleModifiers','Unsupported non-skill attack text suppression',id);
        }
        if (m.rule === 'card.attributes' && m.operation === 'exclude' && (mode !== 'automatic' ||
            a.kind !== 'phase_action' || node(a.activation).phase !== 'combat' || (node(m.lifecycle).duration ?? lifecycle.duration) !== 'this_round' ||
            !strictScopeKeys('subject','object') || sharedScope.subject !== 'engaged_opponents_same_battlefield' ||
            sharedScope.object !== 'attack_card' || !Array.isArray(m.attributes) || m.attributes.length === 0 ||
            !m.attributes.every(attribute => typeof attribute === 'string' && !!attribute))) {
          issue('ruleModifiers','Unsupported attack attribute retention',id);
        }
        if (m.rule === 'opponent_power_reduction' && !alteraProtection && (m.operation !== 'forbid' || a.kind !== 'phase_action' ||
            mode !== 'automatic' || node(a.activation).phase !== 'combat' || (node(m.lifecycle).duration ?? lifecycle.duration) !== 'this_round' ||
            sharedScope.subject !== 'controller' || !(sharedScope.powerRule === 'battle.totalPower' && strictScopeKeys('subject','powerRule') ||
              sharedScope.powerRule === 'attack.currentPower' && strictScopeKeys('subject','powerRule','attribute') && !!str(sharedScope.attribute)))) {
          issue('ruleModifiers','Unsupported opponent power reduction protection',id);
        }
        if (m.rule === 'card.manaCost' && !validManaCostAuraModifier(m) && !isAlteraDiscountAbility(cardId,a)) {
          issue('ruleModifiers', 'Unsupported mana-cost aura scope, filter or numeric addition', id);
        }
        if (m.rule === 'movement.forbid_edges' && !isAcceptedMovementForbidEdgesModifier(m)) {
          issue('ruleModifiers', 'Unsupported movement.forbid_edges modifier shape', id);
        }
        const baseScope = node(m.scope), [baseFilter] = nodes(baseScope.constraints);
        const isNeutralEventBase = str(raw.cardType)==='event' && a.kind==='passive' && mode==='automatic' &&
          activation.trigger==='while_active' && activation.eventController==='event_player' &&
          m.rule==='attack.basePower' && baseScope.subject==='controller' && baseScope.object==='attack_card' &&
          Object.keys(baseScope).length===3 && nodes(baseScope.constraints).length===1 &&
          ((m.operation==='multiply' && m.value===2 && baseFilter?.type==='highest_printed_attack_power_in_battlefield' && Object.keys(baseFilter).length===1) ||
           (m.operation==='set' && m.value===1 && baseFilter?.type==='base_attack_power_in' && Object.keys(baseFilter).length===2 &&
             Array.isArray(baseFilter.value) && baseFilter.value.length===2 && baseFilter.value[0]===4 && baseFilter.value[1]===5));
        const ruleSupported = isNeutralEventBase || (isSoloPlayRule(m) && soloPlay) || (isDefeatIgnoreRule(m) && defeatIgnore) || (ruleModifierRules as readonly string[]).includes(str(m.rule)) || (m.rule===JINAKO_POWER_RULE||m.rule===JINAKO_DEPARTURE_RULE||m.rule===JINAKO_CONVERSION_RULE||m.rule===JINAKO_RETAIN_RULE) || ['attack.currentPower', 'card.currentPower', 'effect_prevention', 'battlefield', 'terrain_and_external_effects', 'use_skill_card', 'play_card_attribute', 'enter_or_leave_current_battlefield', 'terrain_and_external_effects_for_controller_and_opponents', 'terrain_and_external_servant_or_npc_effects', 'situation_restrictions', 'situation_play_forbid', 'skill_zone_mana_requirement', 'skill_zone_mana_at_least', 'netherworld_protection'].includes(str(m.rule)) ||
          (acceptedRewardModifier && m.rule === 'combat_reward_distribution') ||
          (acceptedImperialBearing && m.rule === EVENT_REWARD_COMPONENT_RULE) ||
          (acceptedDeckBottomInspection && m.rule === PLAYER_DECK_BOTTOM_RULE) ||
          (acceptedCielSecretAgent && m.rule === CIEL_NORMAL_ENGAGEMENT_RULE) ||
          (acceptedPaidCostModifier && m.rule === 'combat_power') ||
          (acceptedDeploymentModifier && m.rule === 'deployment_destinations') ||
          (acceptedSkillUseForbid !== undefined && m.rule === 'skill_use') ||
          ((acceptedCardCloseForbid || alteraProtection) && m.rule === 'card_close') ||
          (acceptedFaceUpPlayLimit && m.rule === 'face_up_cards_per_round') ||
          (acceptedCardPlayPhase && m.rule === 'card.playPhase');
        if ((!operationSupported && !isNeutralEventBase) || (!ruleSupported && !isSameLocationAbilityImmunity(m) && m.rule!==ARTHUR_REVEAL_FORBID && m.rule!==SABER_HIDDEN_COST && m.rule!==ROBIN_BOW_HIDDEN_COST && m.rule!=='karna.forbid_other_noble_phantasm' && m.rule!=='elizabeth.torture_cost_discount' && m.rule!=='caenis.card_movement_restrictions' && m.rule!=='lionking.luck_all_attributes_and_unreducible')) issue('ruleModifiers', 'Unmapped rule or operation', id);
        if (m.rule === 'skill_use' && acceptedSkillUseForbid === undefined) issue('ruleModifiers', 'Unsupported skill-use forbid selector shape', id);
        if (m.rule === 'card_close' && !acceptedCardCloseForbid && !alteraProtection) issue('ruleModifiers', 'Unsupported card-close forbid selector shape', id);
        if (m.rule === 'face_up_cards_per_round' && !acceptedFaceUpPlayLimit) issue('ruleModifiers', 'Unsupported face-up cards-per-round selector shape', id);
        if (m.rule === 'card.playPhase' && !acceptedCardPlayPhase) issue('ruleModifiers', 'Unsupported card.playPhase modifier shape', id);
        if (m.rule === 'deployment_destinations' && !acceptedDeploymentModifier) issue('ruleModifiers', 'Unsupported deployment-destination replacement shape', id);
        if (m.rule === 'combat_reward_distribution' && !acceptedRewardModifier) issue('ruleModifiers', 'Unsupported combat reward distribution modifier shape', id);
        if (m.rule === 'seal.use_total_power' && (a.kind!=='passive' || m.operation!=='set' || m.value!==4 ||
          node(m.scope).subject!=='controller' || Object.keys(node(m.scope)).length!==1 ||
          Object.keys(m).some(key=>!['rule','operation','value','scope'].includes(key)))) issue('ruleModifiers','Unsupported seal replacement',id);
        if (m.rule==='ruler_seal.dual_controller_battlefield' && (m.operation!=='set'||m.value!==true||node(m.scope).subject!=='controller')) issue('ruleModifiers','Golden Arrow requires controller-scoped true',id);
        if (m.rule === 'ruler_seal.vp_reward' && m.operation !== 'forbid') issue('ruleModifiers', 'ruler_seal.vp_reward requires forbid operation', id);
        if (m.rule === 'ruler_seal.first_option_add_attack_card' && (m.operation !== 'set' || !str(m.cardId))) issue('ruleModifiers', 'ruler_seal.first_option_add_attack_card requires set operation and cardId', id);
        if (m.rule === 'card.ability_uses_per_round' && (m.operation !== 'set' || !Number.isSafeInteger(m.value) || Number(m.value) < 1 || !str(node(m.scope).cardId))) {
          issue('ruleModifiers', 'card.ability_uses_per_round requires set operation, positive integer value, and scope.cardId', id);
        }
        if ((m.rule === BASE_VP_RULE || m.rule === BASIC_LUCK_RULE) &&
            (cardId !== ANDERSEN_STORY || id !== STORY_RESIDUAL || a.kind !== 'residual' ||
              node(a.activation).trigger !== 'while_active' || !isStoryModifier(m))) {
          issue('ruleModifiers', 'Unsupported Story residual modifier', id);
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
        const ruleIsLifecycleFree = boudicaCloseProtection || m.rule === SABER_HIDDEN_COST || m.rule === ROBIN_BOW_HIDDEN_COST || (soloPlay && isSoloPlayRule(m)) || (['command_spell_phase', 'movement.reverse_arrows', 'deployment.requirement'].includes(str(m.rule)) && ['require', 'add'].includes(str(m.operation))) ||
          ['ruler_seal.vp_reward', 'ruler_seal.first_option_add_attack_card','seal.use_total_power','ruler_seal.dual_controller_battlefield'].includes(str(m.rule)) ||
          (m.rule === 'card.manaCost' && m.operation === 'add' && node(a.activation).trigger === 'while_active' && ['passive', 'residual'].includes(str(a.kind)));
        if (m.rule !== 'effect_prevention' && !ruleIsPlayException && !ruleIsStaticException && !ruleIsLifecycleFree && !acceptedRewardModifier && !lifecycle.duration && !node(m.lifecycle).duration) issue('ruleModifiers.lifecycle', 'Modifier requires lifecycle', id);
        if (!acceptedPaidCostModifier) scan(m.value, 'ruleModifiers.value', id);
        const contract = nodes(node(m.scope).constraints).filter(c=>c.type==='current_round_attack_entry');
        if(contract.length && (str(raw.cardType)!=='event' || a.kind!=='passive' || mode!=='automatic' ||
            activation.trigger!=='while_active' || activation.eventController!=='event_player' ||
            m.rule!=='attack.currentPower' || m.operation!=='add' || contract.length!==1 ||
            Object.keys(contract[0]!).length!==2 || !['play_or_join','play_join_or_activate'].includes(str(contract[0]!.mode)) ||
            nodes(node(m.scope).constraints).length!==2 ||
            nodes(node(m.scope).constraints).filter(c=>c.type==='has_attribute' && Object.keys(c).length===2 && typeof c.attribute==='string').length!==1 ||
            node(m.scope).subject!=='controller' || node(m.scope).object!=='attack_card' ||
            (contract[0]!.mode==='play_or_join' ? !Number.isSafeInteger(m.value) || Object.keys(node(m.scope)).length!==3 :
              m.value!==0 || node(m.scope).powerRule!=='card.manaCost' || Object.keys(node(m.scope)).length!==4))) {
          issue('ruleModifiers.scope.constraints','Invalid neutral event actual entry rule',id);
        }
        const [basicOnly,freeOnly] = nodes(node(m.scope).constraints);
        const basicCheck=node(basicOnly?.condition), costCheck=node(freeOnly?.condition);
        const acceptedNeutralZeroBasic = str(raw.cardType)==='event' && a.kind==='passive' && mode==='automatic' &&
          activation.trigger==='while_active' && activation.eventController==='event_player' &&
          m.rule==='play_card_attribute' && m.operation==='forbid' && Object.keys(m).length===4 &&
          node(m.scope).subject==='controller' && node(m.scope).object==='attack_card' && Object.keys(node(m.scope)).length===3 &&
          nodes(node(m.scope).constraints).length===2 && basicOnly?.type==='not' && Object.keys(basicOnly).length===2 &&
          freeOnly?.type==='not' && Object.keys(freeOnly).length===2 &&
          basicCheck.type==='not_card_type' && basicCheck.cardType==='basic_attack' && Object.keys(basicCheck).length===2 &&
          costCheck.type==='current_mana_cost_at_least' && costCheck.value===1 && Object.keys(costCheck).length===2;
        if(!acceptedNeutralZeroBasic) scan(node(m.scope).constraints, 'ruleModifiers.scope.constraints', id);
        if (node(m.scope).object && !['source_card', 'this_card', 'attack_card', 'this_effect', 'engaged_opponents_same_battlefield', 'opponents_at_same_battlefield', 'all_players'].includes(str(node(m.scope).object))) issue('ruleModifiers.scope.object', 'Unmapped modifier scope', id);
        if (node(m.scope).controller && !['self', 'controller', 'engaged_opponents_same_battlefield', 'opponents_at_same_battlefield'].includes(str(node(m.scope).controller))) issue('ruleModifiers.scope.controller', 'Unmapped modifier controller', id);
        if (m.lifecycle && a.lifecycle && JSON.stringify(m.lifecycle) !== JSON.stringify(a.lifecycle) &&
          !isAcceptedMagicResistanceIndependentModifierLifecycle(a, m, cardId) && !acceptedPaidCostModifier && !acceptedDeploymentModifier) {
          issue('ruleModifiers.lifecycle', 'Independent modifier lifecycles require a separate ongoing handler', id);
        }
      }
      for (const effect of nodes(a.effects)) {
        if ((effect.type===DECLARE_ECHO_COLLECTION || effect.type===DECLARE_ECHO_HUNT) &&
            !isPowerEchoAbility(cardId,a as unknown as AuthoringAbility,effect)) issue('effects','Unsupported power echo contract',id);
        if ((effect.type===SKILL_COPY_EFFECT || effect.type===USE_STANCE_EFFECT) &&
            !validSharedSkillNode(cardId,a as unknown as AuthoringAbility,effect)) {
          issue('effects','Unsupported copied skill or opponent use-category contract',id);
        }
      }
      if(activation.trigger==='after_source_public_display'||nodes(a.effects).some(e=>e.type==='provision_on_public_display')){
        const e=nodes(a.effects)[0],ids=['battle-continuation','independent-action','riding','concealment','berserker','magic-resistance-saber'].map(id=>'master.sion.skill.new-chaldea.'+id);
        if(cardId!=='master.sion.skill.ascension'||id!=='sion.ascension.provision'||activation.trigger!=='after_source_public_display'||str(a.kind)!=='forced_trigger'||
          mode!=='automatic'||nodes(a.effects).length!==1||e?.type!=='provision_on_public_display'||e.player!=='controller'||!Array.isArray(e.targetDefinitionIds)||
          e.targetDefinitionIds.length!==ids.length||ids.some(target=>!(e.targetDefinitionIds as unknown[]).includes(target))||Object.keys(e).some(k=>!['type','player','targetDefinitionIds'].includes(k))||
          nodes(a.targets).length||nodes(a.conditions).length||nodes(a.creates).length||nodes(a.cost).length||nodes(a.ruleModifiers).length)
          issue('effects','Invalid source public display provisioning contract',id);
      }
      if (nodes(a.effects).some(e => ['sion_gym_basic_power','sion_gym_experience'].includes(str(e.type)))) {
        const power=nodes(a.effects)[0]?.type==='sion_gym_basic_power';
        if (cardId !== 'master.sion.skill.s4' || id !== (power ? 'sion.s4.gym' : 'sion.s4.gym-experience') ||
            str(a.kind) !== (power ? 'passive' : 'forced_trigger') || mode !== 'automatic' ||
            activation.trigger !== (power ? 'while_active' : 'after_battle_result_determined') || Object.keys(activation).length !== 1 ||
            nodes(a.effects).length !== 1 || Object.keys(nodes(a.effects)[0] ?? {}).length !== 1 ||
            nodes(a.targets).length || nodes(a.conditions).length || nodes(a.cost).length ||
            nodes(a.creates).length || nodes(a.ruleModifiers).length)
          issue('effects','Invalid bound Sion Gym active contract',id);
      }
      if (nodes(a.effects).some(e => e.type === 'sion_gym_train')) {
        const target=nodes(a.targets)[0];
        if (cardId !== 'master.sion.skill.s1' || id !== 'sion.s1.train-gym' || str(a.kind) !== 'phase_action' || mode !== 'automatic' ||
            activation.phase !== 'preparation' || activation.opens !== 'controller_action_window' || Object.keys(activation).length !== 2 ||
            nodes(a.effects).length !== 1 || Object.keys(nodes(a.effects)[0] ?? {}).length !== 1 ||
            nodes(a.targets).length !== 1 || target?.id !== 'sion_gym_reward' || target.type !== 'choice' ||
            target.visibility !== 'controller_only' || node(target.count).min !== 1 || node(target.count).max !== 1 ||
            JSON.stringify(nodes(target.options).map(x=>x.id)) !== '["power","attack_strength","attack_agility"]' ||
            nodes(a.conditions).length || nodes(a.cost).length || nodes(a.creates).length || nodes(a.ruleModifiers).length)
          issue('effects','Invalid bound Sion Gym training contract',id);
      }
      if (nodes(a.effects).some(e => e.type === 'sion_moon_restart') &&
          (cardId !== 'master.sion.skill.s15' || id !== 'sion.s15.restart' || str(a.kind) !== 'phase_action' || mode !== 'automatic' ||
           activation.phase !== 'combat' || activation.opens !== 'controller_combat_action_window' || Object.keys(activation).length !== 2 ||
           a.limit === undefined || node(a.limit).type !== 'per_game' || node(a.limit).uses !== 1 || node(a.limit).scope !== 'this_card' ||
           nodes(a.effects).length !== 1 || Object.keys(nodes(a.effects)[0] ?? {}).length !== 1 ||
           nodes(a.targets).length || nodes(a.conditions).length || nodes(a.cost).length ||
           nodes(a.creates).length || nodes(a.ruleModifiers).length))
        issue('effects','Invalid Sion Moon Cancer restart contract',id);
      if (nodes(a.effects).some(e=>e.type==='sion_temporary_ruler_seal')) {
        const t=nodes(a.targets)[0];
        if (cardId!=='master.sion.skill.s14' || id!=='sion.s14.ruler' || str(a.kind)!=='phase_action' || mode!=='automatic' ||
            activation.phase!=='advance' || activation.opens!=='controller_action_window' || Object.keys(activation).length!==2 ||
            nodes(a.effects).length!==1 || Object.keys(nodes(a.effects)[0]!).length!==2 ||
            nodes(a.targets).length!==1 || !t || t.type!=='player' || t.id!=='sion_temporary_seal_recipient' ||
            nodes(a.effects)[0]?.target!==t.id ||
            node(t.count).min!==0 || node(t.count).max!==1 || Object.keys(t).length!==3 || Object.keys(node(t.count)).length!==2 ||
            nodes(a.conditions).length || nodes(a.cost).length || nodes(a.creates).length || nodes(a.ruleModifiers).length)
          issue('effects','Invalid Sion temporary ruler seal grant',id);
      }
      if (nodes(a.effects).some(e=>e.type==='sion_aether_resolution') &&
          (cardId!=='master.sion.skill.s17' || id!=='sion.s17.aether' || str(a.kind)!=='phase_action' ||
           mode!=='automatic' || activation.phase!=='combat' || activation.opens!=='controller_combat_action_window' ||
           activation.requiresSourceState!=='active' || Object.keys(activation).length!==3 ||
           nodes(a.effects).length!==1 || Object.keys(nodes(a.effects)[0]??{}).length!==1 ||
           nodes(a.targets).length || nodes(a.conditions).length || nodes(a.cost).length ||
           nodes(a.creates).length || nodes(a.ruleModifiers).length))
        issue('effects','Invalid Black Barrel combat resolution',id);
      if (nodes(a.effects).some(e=>e.type==='sion_abyss_discard')) {
        const t=nodes(a.targets)[0], c=node(t?.count), options=nodes(t?.options);
        if (cardId!=='master.sion.skill.s16' || id!=='sion.s16.abyss' || str(a.kind)!=='phase_action' ||
            mode!=='automatic' || activation.phase!=='action' || activation.opens!=='controller_action_window' ||
            activation.requiresSourceState!=='active' || Object.keys(activation).length!==3 ||
            nodes(a.targets).length!==1 || t?.id!=='abyss_scope' || t.type!=='choice' ||
            c.min!==1 || c.max!==1 || Object.keys(c).length!==2 || Object.keys(t).length!==4 ||
            options.length!==2 || !options.every((opt,index)=>opt.id===['local','all'][index]&&Object.keys(opt).every(k=>k==='id'||k==='label')) ||
            nodes(a.effects).length!==1 || nodes(a.effects)[0]?.target!=='abyss_scope' || Object.keys(nodes(a.effects)[0]??{}).length!==2 ||
            nodes(a.conditions).length || nodes(a.cost).length || nodes(a.creates).length || nodes(a.ruleModifiers).length)
          issue('effects','Invalid Sion Abyss discard contract',id);
      }
      if (nodes(a.effects).some(e=>e.type==='sion_berserk_remove')) {
        const t=nodes(a.targets)[0], c=node(t?.count), options=nodes(t?.options);
        if (cardId!=='master.sion.skill.s11' || id!=='sion.s11.berserk' || str(a.kind)!=='phase_action' ||
            mode!=='automatic' || activation.phase!=='action' || activation.opens!=='controller_action_window' ||
            activation.requiresSourceState!=='active' || Object.keys(activation).length!==3 ||
            nodes(a.targets).length!==1 || t?.id!=='berserk_count' || t.type!=='choice' ||
            c.min!==1 || c.max!==1 || Object.keys(c).length!==2 || Object.keys(t).length!==4 ||
            options.length!==4 || !options.every((opt,index)=>opt.id===String(index)&&Object.keys(opt).every(k=>k==='id'||k==='label')) ||
            nodes(a.effects).length!==1 || nodes(a.effects)[0]?.target!=='berserk_count' || Object.keys(nodes(a.effects)[0]??{}).length!==2 ||
            nodes(a.conditions).length || nodes(a.cost).length || nodes(a.creates).length || nodes(a.ruleModifiers).length)
          issue('effects','Invalid Sion Berserk removal contract',id);
      }
      if (nodes(a.effects).some(e=>e.type==='sion_hunt_destination')) {
        const t=nodes(a.targets)[0], c=node(t?.count);
        if (cardId!=='master.sion.skill.s6' || id!=='sion.s6.hunt' || str(a.kind)!=='phase_action' ||
            mode!=='automatic' || activation.phase!=='action' || activation.opens!=='controller_action_window' ||
            activation.requiresSourceState!=='active' || Object.keys(activation).length!==3 ||
            nodes(a.targets).length!==1 || t?.id!=='hunt_destination' || t.type!=='location' ||
            c.min!==1 || c.max!==1 || Object.keys(c).length!==2 || Object.keys(t).length!==3 ||
            nodes(a.effects).length!==1 || nodes(a.effects)[0]?.target!=='hunt_destination' || Object.keys(nodes(a.effects)[0]??{}).length!==2 ||
            nodes(a.conditions).length || nodes(a.cost).length || nodes(a.creates).length || nodes(a.ruleModifiers).length)
          issue('effects','Invalid Sion Hunt destination contract',id);
      }
      for (const effect of nodes(a.effects).filter(e=>['sion_territory_tick','sion_territory_reward'].includes(str(e.type)))) {
        const win=effect.type==='sion_territory_tick';
        if (cardId!=='master.sion.skill.s9' || id!==(win?'sion.s9.territory-win':'sion.s9.territory-deploy') ||
            mode!=='automatic' || str(a.kind)!==(win?'forced_trigger':'residual') ||
            activation.trigger!==(win?'after_controller_wins_battle':'after_player_deployed_to_location') ||
            activation.requiresSourceState!=='active' || Object.keys(activation).length!==2 ||
            nodes(a.effects).length!==(win?2:1) ||
            win && (nodes(a.effects)[1]?.type!=='store_card_value' || nodes(a.effects)[1]?.id!=='sionTerritoryWins' ||
              node(nodes(a.effects)[1]?.value).op!=='add' || !Array.isArray(node(nodes(a.effects)[1]?.value).args) ||
              JSON.stringify(node(nodes(a.effects)[1]?.value).args)!==JSON.stringify([{formulaRef:'card.storedValue',id:'sionTerritoryWins'},1]) ||
              Object.keys(node(nodes(a.effects)[1]?.value)).length!==2 || Object.keys(nodes(a.effects)[1]!).length!==3) ||
            Object.keys(effect).length!==1 || nodes(a.targets).length || nodes(a.conditions).length ||
            nodes(a.cost).length || nodes(a.creates).length || nodes(a.ruleModifiers).length)
          issue('effects','Invalid Sion territory trigger',id);
      }
      if (nodes(a.effects).some(e => e.type === 'sion_release_low_experience') &&
          (cardId!=='master.sion.skill.s1' || !['sion.s1.release-cafeteria','sion.s1.release-gym'].includes(id) ||
           str(a.kind)!=='phase_action' || mode!=='automatic' || activation.phase!=='preparation' ||
           activation.opens!=='controller_action_window' || Object.keys(activation).length!==2 ||
           nodes(a.effects).length!==1 || Object.keys(nodes(a.effects)[0]??{}).length!==1 ||
           nodes(a.targets).length || nodes(a.conditions).length || nodes(a.cost).length ||
           nodes(a.creates).length || nodes(a.ruleModifiers).length))
        issue('effects','Invalid low-experience Sion school release',id);
      if (nodes(a.effects).some(e => e.type === 'sion_train_class_ex') &&
          (cardId !== 'master.sion.skill.s1' || id !== 'sion.s1.train-class-ex' || str(a.kind) !== 'phase_action' || mode !== 'automatic' ||
           activation.phase !== 'preparation' || activation.opens !== 'controller_action_window' || Object.keys(activation).length !== 2 ||
           nodes(a.effects).length !== 1 || Object.keys(nodes(a.effects)[0] ?? {}).length !== 1 ||
           nodes(a.targets).length || nodes(a.conditions).length || nodes(a.cost).length ||
           nodes(a.creates).length || nodes(a.ruleModifiers).length))
        issue('effects','Invalid Sion ordinary class EX training contract',id);
      if (nodes(a.effects).some(e => e.type === 'sion_train_moon') &&
          (cardId !== 'master.sion.skill.s1' || id !== 'sion.s1.train-moon' || str(a.kind) !== 'phase_action' || mode !== 'automatic' ||
           activation.phase !== 'preparation' || activation.opens !== 'controller_action_window' || Object.keys(activation).length !== 2 ||
           nodes(a.effects).length !== 1 || Object.keys(nodes(a.effects)[0] ?? {}).length !== 1 ||
           nodes(a.targets).length || nodes(a.conditions).length || nodes(a.cost).length ||
           nodes(a.creates).length || nodes(a.ruleModifiers).length))
        issue('effects','Invalid Sion Moon Cancer training contract',id);
      if (nodes(a.effects).some(e => e.type === 'sion_cafeteria_mana') &&
          (cardId !== 'master.sion.skill.s3' || id !== 'sion.s3.cafeteria' || str(a.kind) !== 'phase_action' || mode !== 'automatic' ||
           activation.phase !== 'combat' || activation.opens !== 'controller_combat_action_window' || Object.keys(activation).length !== 2 ||
           nodes(a.effects).length !== 1 || Object.keys(nodes(a.effects)[0] ?? {}).length !== 1 ||
           nodes(a.targets).length || nodes(a.conditions).length || nodes(a.cost).length ||
           nodes(a.creates).length || nodes(a.ruleModifiers).length))
        issue('effects','Invalid bound Sion cafeteria contract',id);
      if (nodes(a.effects).some(e => ['sion_library_gain','sion_library_train'].includes(str(e.type)))) {
        const gain = nodes(a.effects)[0]?.type === 'sion_library_gain';
        if (cardId !== (gain ? 'master.sion.skill.s2' : 'master.sion.skill.s1') ||
            id !== (gain ? 'sion.s2.library' : 'sion.s1.train-library') || mode !== 'automatic' ||
            str(a.kind) !== (gain ? 'forced_trigger' : 'phase_action') ||
            (gain ? activation.trigger !== 'after_controller_first_true_name_release' || Object.keys(activation).length !== 1 :
              activation.phase !== 'preparation' || activation.opens !== 'controller_action_window' || Object.keys(activation).length !== 2) ||
            nodes(a.effects).length !== 1 || Object.keys(nodes(a.effects)[0] ?? {}).length !== 1 ||
            nodes(a.targets).length || nodes(a.conditions).length || nodes(a.cost).length ||
            nodes(a.creates).length || nodes(a.ruleModifiers).length)
          issue('effects','Invalid bound Sion library contract',id);
      }
      if(nodes(a.effects).some(e=>e.type==='bind_training_cover')){
        const expected=['master.sion.skill.s2','master.sion.skill.s3','master.sion.skill.s4'];
        if(cardId!=='master.sion.skill.s1'||id!=='sion.s1.training'||str(a.kind)!=='forced_trigger'||activation.trigger!=='game_start'||
        nodes(a.effects).length!==3||nodes(a.targets).length!==3||nodes(a.effects).some((e,i)=>e.type!=='bind_training_cover'||e.definitionId!==expected[i]||e.target!=='original_'+(i+1))||
        nodes(a.targets).some((t,i)=>t.id!=='original_'+(i+1)||t.type!=='card_instance'||node(t.scope).zone!=='skill'||node(t.scope).owner!=='controller'||node(t.scope).controller!=='self'||node(t.count).min!==1||node(t.count).max!==1)||
        nodes(a.cost).length||nodes(a.creates).length||nodes(a.ruleModifiers).length||nodes(a.conditions).length||mode!=='automatic')issue('effects','Invalid instance-bound opening training contract',id);
      }
      const installsRuleOverride = nodes(a.effects).some(effect => effect.type === 'install_rule_override' || effect.type === 'logical_day_cycle_initialize');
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
      const defaultAllowed = mode === 'automatic' && (installsRuleOverride || provisionsSkillCards || assignsPlayerStatuses || isBattleLoserSkillSetAside(a) || nodes(a.effects).some(e => e.type === MASTER_ASCENSION_UNLOCK_EFFECT || e.type === NAMED_OPTIONAL_ATTACK)) ? [] : [...hostOperations];
      const allowed = Array.isArray(requested) ? hostOperations.filter(op => requested.includes(op)) : defaultAllowed;
      if (Array.isArray(requested) && requested.some(op => !hostOperations.includes(op as typeof hostOperations[number]))) issue('execution.hostOps', 'Operation outside the host allowlist', id);
      if (mode !== 'automatic') issue('execution.mode', str(execution.reason) || mode, id, mode as ExecutionMode);
      const candidateAbility: AuthoringAbility = { id, kind: str(a.kind), printedClause: str(a.printedClause), activation,
        ...(isNativeSkillSourceEligibility(a.sourceEligibility) ? {sourceEligibility:a.sourceEligibility} : {}),
        ...(nodes(a.bindings).length ? {
          bindings: nodes(a.bindings).map(entry => ({ id: str(entry.id), read: str(entry.read), ...(entry.read === 'target.base_power' ? { targetRef: str(entry.targetRef) } : {}), ...(entry.readAt ? { readAt: str(entry.readAt) } : {}) })),
        } : {}),

        conditions: nodes(a.conditions), targets: nodes(a.targets), effects: nodes(a.effects),
        cost: Array.isArray(a.cost) ? nodes(a.cost) : a.cost ? [node(a.cost)] : [],
        ruleModifiers: nodes(a.ruleModifiers), creates: nodes(a.creates), lifecycle,
        responseWindow: { ...response, order: 'turn_order', passBehavior: 'decline_this_window' },
        limit, visibility: node(a.visibility), execution: { mode: mode as ExecutionMode, allowedOperations: allowed } };
      if ((cardId===JINAKO_POWER_SOURCE||isJinakoPowerCandidate(candidateAbility)) && (!(isJinakoPrintedPower(candidateAbility,cardId)||isJinakoPrintedDeparture(candidateAbility,cardId))||
          !abilityOnly||node(raw.owner).type!=='master'||node(raw.owner).id!==JINAKO_MASTER))
        issue('jinakoOpeningPower.gateway','Invalid exact Jinako printed opening power contract',id);
      if ((cardId===JINAKO_CONVERSION_CARD||isJinakoConversionCandidate(candidateAbility)) && (!isJinakoConversionAbility(candidateAbility,cardId)||
          !abilityOnly||node(raw.owner).type!=='master'||node(raw.owner).id!==JINAKO_MASTER)) issue('jinakoConversion.gateway','Invalid exact Jinako conversion contract',id);
      if ((cardId===JINAKO_ASCENSION_CARD||isJinakoAscensionCandidate(candidateAbility)) && (!isJinakoAscensionAbility(candidateAbility,cardId)||
          !abilityOnly||node(raw.owner).type!=='master'||node(raw.owner).id!==JINAKO_MASTER)) issue('jinakoAscension.gateway','Invalid exact Jinako ascension contract',id);
      if(isJuliusAgingCandidate(candidateAbility)&&(!isJuliusAgingAbility(candidateAbility,cardId)||!abilityOnly||node(raw.owner).type!=='master'||node(raw.owner).id!=='master.julius'))issue('julius.aging.gateway','Invalid exact Julius aging contract',id);
      if(isJuliusPassiveCandidate(candidateAbility)&&(!(isJuliusStealthAbility(candidateAbility,cardId)||isJuliusWorkshopAbility(candidateAbility,cardId))||!abilityOnly||node(raw.owner).type!=='master'||node(raw.owner).id!=='master.julius'))issue('julius.passive.gateway','Invalid exact Julius passive contract',id);
      if(isJuliusDelayCandidate(candidateAbility)&&(!isJuliusDelayAbility(candidateAbility,cardId)||!abilityOnly||node(raw.owner).type!=='master'||node(raw.owner).id!=='master.julius'))issue('julius.delay.gateway','Invalid exact Julius delay contract',id);
      if (isTokiomiBurnCandidate(candidateAbility) && !validTokiomiBurnAbility(candidateAbility,cardId))
        issue('effects', 'Invalid exact Tokiomi Burn source or ability', id);
      if (isPublicToolCandidate(candidateAbility) && !publicToolOperation(candidateAbility,cardId))
        issue('publicTool.gateway','Invalid exact public tool declaration',id);
      if(isArtoiraRevisedCandidate(candidateAbility)&&!isArtoiraRevisedAuthoringSource(root.id,raw,candidateAbility)) issue('artoira.revised.gateway','Invalid exact revised Artoira source',id);
      if (isOpeningDeckProvisionCandidate(candidateAbility) && !isOpeningDeckProvisionForSource(candidateAbility,cardId))
        issue('openingDeck.gateway','Invalid Kuzuki opening deck provisioning shape',id);
      if (isKuzukiHandGrantCandidate(candidateAbility) && (cardId!==KUZUKI_SNAKE || !isKuzukiHandGrant(candidateAbility)))
        issue('requires_provider','Granted hand ability requires exact source and provider',id);
      if ([KUZUKI_GRANT,KUZUKI_PURGE,KUZUKI_QUICK].includes(id) && (cardId!==KUZUKI_ASC ||
        !(isKuzukiGrantPolicy(candidateAbility)||isKuzukiPurge(candidateAbility)||isKuzukiQuick(candidateAbility))))
        issue('kuzukiAscension.gateway','Invalid Kuzuki ascension grant or effect',id);
      if (a.sourceEligibility !== undefined && !validNativeSkillSourceEligibility(str(raw.cardType),candidateAbility))
        issue('sourceEligibility', 'Native skill source eligibility requires the exact policy, automatic phase/event use and no active prerequisite', id);
      if (containsPersistentLocationTerrainPrivilegedNode(candidateAbility) && !isAcceptedPersistentLocationTerrainAbility(candidateAbility)) issue('persistentLocationTerrain.gateway','Requires exact persistent terrain semantic',id);
      if (containsEffectiveLocationRestrictionPrivilegedNode(candidateAbility) && !isAcceptedEffectiveLocationRestrictionAbility(candidateAbility)) issue('effectiveLocationRestriction.gateway','Requires exact effective location restriction semantic',id);
      if (containsOriginStillnessPrintedCostPrivilegedNode(candidateAbility) && !isAcceptedOriginStillnessPrintedCostAbility(candidateAbility)) issue('originStillness.gateway','Requires exact printed-cost recycle semantic',id);
      if (containsDefinitionResourceBindingPrivilegedNode(candidateAbility) && !isAcceptedDefinitionResourceBindingAbility(candidateAbility)) {
        issue('definitionResourceBinding.gateway', 'Definition/resource/bound-opponent privileged mechanics require an accepted exact whole-ability semantic', id);
      }
      if (candidateAbility.effects.some(effect=>effect.type===SIEG_GALVANISM_EFFECT||effect.type===SIEG_SYNC_EFFECT) &&
          (str(root.id)!=='master.sieg'||str(raw.id)!==SIEG_ASCENSION||raw.initialPlacement!=='outside_game'||
           !acceptedSiegAscensionAbility(cardId,candidateAbility)))issue('effects','Unsupported Sieg ascension contract',id);
      if (containsLogicalDayCapability(candidateAbility)) {
        const effect = candidateAbility.effects[0];
        const bazettClock = str(root.id) === 'master.bazett' && str(raw.id) === 'master.bazett.skill.s1a' &&
          effect?.cycleKey === 'bazett.lost-in-time' &&
          ((candidateAbility.id === 'bazett.s1a.initialize' && isLogicalDayInitializationAbility(candidateAbility) &&
            effect.initialDay === 1 && effect.stageDay === 3 && effect.maxDay === 4 &&
            effect.stageDefinitionId === 'master.bazett.skill.s5' && effect.awakenDefinitionId === 'master.bazett.skill.s4') ||
           (candidateAbility.id === 'bazett.s1a.advance' && effect.type === 'logical_day_cycle_advance' && isLogicalDayBoundaryAbility(candidateAbility)));
        const bazettJoin = str(root.id) === 'master.bazett' && str(raw.id) === 'master.bazett.skill.s5' &&
          candidateAbility.id === 'bazett.s5.join' && isLogicalDayJoinAbility(candidateAbility) &&
          effect?.cycleKey === 'bazett.lost-in-time' && effect.day === 3;
        const bazettCounter = bazettCounterAttack && isLogicalDayCounterAbility(candidateAbility);
        const bazettVictory = str(root.id) === 'master.bazett' && str(raw.cardType) === 'master_skill' &&
          isBazettDayVictoryReward(str(raw.id), candidateAbility);
        const bazettRestart = str(root.id) === 'master.bazett' && str(raw.cardType) === 'master_skill' &&
          isBazettRestartAbility(str(raw.id), candidateAbility);
        const bazettAwaken = str(root.id) === 'master.bazett' && str(raw.cardType) === 'master_skill' &&
          effect?.cycleKey === 'bazett.lost-in-time' && !candidateAbility.bindings?.length &&
          ((str(raw.id) === 'master.bazett.skill.s1d' && id === 'bazett.s1d.awaken' &&
             isLogicalDayAwakenAbility(candidateAbility) && effect.day === 4) ||
           (str(raw.id) === 'master.bazett.skill.s4' && id === 'bazett.s4.awake-settlement' &&
             isLogicalDayAwakeSettlementAbility(candidateAbility) && effect.definitionId === 'master.bazett.skill.s2'));
        const bazettFinalProfiles = str(root.id) === 'master.bazett' && str(raw.cardType) === 'master_skill' &&
          (isBazettClimaxPenalty(str(raw.id),candidateAbility) || isBazettSwordProfile(str(raw.id),candidateAbility));
        if (!bazettClock && !bazettJoin && !bazettCounter && !bazettVictory && !bazettRestart && !bazettAwaken && !bazettFinalProfiles)
          issue('effects', 'Unsupported logical-day ability envelope', id);
      }
      if ((candidateAbility.activation.trigger === BATTLE_LOSS_WAIVER_TRIGGER ||
           candidateAbility.effects.some(effect => effect.type === BATTLE_LOSS_WAIVER_EFFECT)) &&
          !isBattleLossWaiverAbility(candidateAbility)) issue('effects', 'Battle-loss waiver requires the exact optional pre-settlement shape', id);
      if ((id === CURSE_GUARD || candidateAbility.effects.some(e => e.type === CURSE_GUARD_MARKER)) && !isCurseGuard(cardId, candidateAbility))
        issue('effects', 'Unsupported Curse Guard contract', id);
      if (candidateAbility.effects.some(e=>e.type==='create_modifier' && node(e.modifier).rule==='card.manaCost') &&
          (!sourceReplayCostStep(candidateAbility) || nodes(raw.abilities).filter(candidate =>
             nodes(candidate.effects).some(e => e.type === PHYSICAL_CARD_REPLAY_GROWTH_EFFECT ||
               e.type === SOURCE_PLAY_VP_LOSS || e.type === 'create_modifier' && node(e.modifier).rule === 'card.manaCost')).length !== 1)) {
        issue('effects', 'Permanent source cost uses a single unambiguous physical replay counter', id);
      }
      if ((id === BRADAMANTE_SHIELD_ENVIRONMENT || candidateAbility.effects.some(e => e.type === BRADAMANTE_SHIELD_EFFECT)) &&
          !isBradamanteShieldEnvironment(cardId,candidateAbility))
        issue('effects', 'Unsupported Bradamante environment-power combat action', id);
      if (mentionsTimedRetention(candidateAbility) && !acceptsTimedRetentionAbility(cardId,candidateAbility)) issue('timedAttackRetention.gateway','Unsupported ascension retention source or effect shape',id);
      if(candidateAbility.effects.some(e=>[SAKURA_CHALICE_MARKER,SAKURA_CORROSION_MARKER].includes(str(e.type)))) {
        const marker=candidateAbility.effects[0], shape=candidateAbility.effects.length===1&&marker&&Object.keys(marker).length===1&&
          candidateAbility.execution.mode==='automatic'&&candidateAbility.execution.allowedOperations.length===0;
        const cup=cardId===SAKURA_CHALICE&&id===SAKURA_CHALICE_ABILITY&&candidateAbility.kind==='passive'&&
          candidateAbility.activation.trigger==='while_active'&&marker?.type===SAKURA_CHALICE_MARKER;
        const corrosion=cardId===SAKURA_CORROSION&&id===SAKURA_CORROSION_ABILITY&&candidateAbility.kind==='optional_trigger'&&
          candidateAbility.activation.trigger==='on_any_player_defeated_or_eliminated'&&marker?.type===SAKURA_CORROSION_MARKER;
        if(!shape||!(cup||corrosion))issue('sakura.gateway','Only the exact native Sakura authority can use these effects',id);
      }
      if(containsMaiyaDessertNode(candidateAbility)&&!acceptsMaiyaDessert(cardId,candidateAbility)) issue('maiyaDessert.gateway','Unsupported Dessert Fanatic source or trigger',id);
      if(containsRocheAscensionNode(candidateAbility)&&!acceptsRocheAscension(cardId,candidateAbility)) issue('rocheAscension.gateway','Unsupported Sublime Sacrifice source or trigger',id);
      if (candidateAbility.effects.some(isShinjiGrailMarker) &&
          (str(root.id) !== 'master.shinji' || raw.initialPlacement !== 'outside_game' ||
           str(raw.cardType) !== 'master_skill' || !isShinjiGrailAbility(candidateAbility, cardId)))
        issue('shinjiGrailCore.gateway', 'Requires exact native Grail Core ability', id);
      if(candidateAbility.effects.some(e=>e.type===RANI_MARKER) && (str(root.id)!=='master.rani'||!isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard)||!isRaniNativeMarker(candidateAbility,cardId)))issue('rani.native.gateway','Requires exact printed Rani native marker',id);
      if ((id===CIEL_DOCTRINE || candidateAbility.effects.some(e=>e.type===CIEL_DOCTRINE_MARKER)) && (cardId!==CIEL_DOCTRINE_CARD || str(root.id)!=='master.ciel' || !isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard) || !isCielDoctrine(candidateAbility))) issue('ciel.doctrine.gateway','Requires exact innate Ciel round earned VP observer',id);
      if ((id===CIEL_STRENGTH_TRAITS || candidateAbility.effects.some(e=>e.type===CIEL_STRENGTH_MARKER)) && (cardId!==CIEL_ASCENSION || str(root.id)!=='master.ciel' || raw.initialPlacement!=='outside_game' || !isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard) || !isCielStrengthTraits(candidateAbility))) issue('ciel.strengthTraits.gateway','Requires exact native Ciel ascension strength trait source',id);
      if(containsCielCremationMarker(candidateAbility)&&(cardId!=='master.ciel.skill.ascension'||str(root.id)!=='master.ciel'||raw.initialPlacement!=='outside_game'||!isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard)||!isCielAdditionalCremationMarker(candidateAbility))) issue('cielCremation.gateway','Requires exact native Ciel additional cremation source',id);
      if(containsMasterAscensionUnlockPrivilegedNode(candidateAbility)&&!isAcceptedMasterAscensionUnlockAbility(candidateAbility)) issue('masterAscensionUnlock.gateway','Unsupported master ascension unlock source or trigger',id);
      if(candidateAbility.effects.some(e=>e.type===NAMED_OPTIONAL_ATTACK)&&!grantedAttackDefinition(candidateAbility))issue('namedOptionalAttack.gateway','Unsupported additional attack authorization',id);
      if (containsBattleWitherPrivilegedNode(candidateAbility) && !isAcceptedBattleWitherAbility(candidateAbility)) issue('effects', 'Battle-wither requires exact accepted ability', id);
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
      if ((id==='sc-arthur-2.hidden-name' || candidateAbility.ruleModifiers.some(m=>m.rule===ARTHUR_REVEAL_FORBID)) &&
          !isArthurRevealForbid(candidateAbility,cardId)) issue('ruleModifiers','Unsupported exact Arthur true-name forbid contract',id);
      if ((id==='sc-nero-3.emperor-privilege' || candidateAbility.effects.some(e=>e.type===NERO_ORDER)) &&
          !isNeroPreparationOrder(candidateAbility,cardId)) issue('effects','Unsupported exact Nero preparation order contract',id);
      for (const effect of [SABER_ARM_WIN,SABER_DECLARE_WIN]) {
        if (candidateAbility.effects.some(e=>e.type===effect) && !isSaberExcaliburVictoryRoute(candidateAbility,cardId,effect))
          issue('effects','Unsupported exact Saber Excalibur victory route',id);
      }
      if ((id==='sc-robin-3.hidden-cost' || candidateAbility.ruleModifiers.some(m=>m.rule===ROBIN_BOW_HIDDEN_COST)) &&
          !isRobinBowHiddenCost(candidateAbility,cardId)) issue('ruleModifiers','Unsupported exact Robin Hood hidden cost contract',id);
      if ((id === MELT_ABSORB || candidateAbility.effects.some(e => e.type === CAPTURE_NEXT_ACTION_SKILL)) &&
          !isMeltAbsorb(candidateAbility, cardId)) issue('effects', 'Unsupported next-action skill capture contract', id);
      if ((id===ROBIN_BOW_POISON || candidateAbility.effects.some(e=>e.type===ROBIN_BOW_EFFECT)) &&
          !isRobinPoisonBow(candidateAbility,cardId) && !isComposedRobinPoisonBow(candidateAbility,cardId)) issue('effects','Unsupported exact Robin Hood poison bow contract',id);
      if ((id===BOUDICA_OATH_ADVANCE || candidateAbility.effects.some(e=>e.type===BOUDICA_OATH_ARM)) &&
        !isBoudicaOathAdvance(candidateAbility,cardId)) issue('effects','Unsupported exact Boudica Oath Sword advance contract',id);




      if ((id === MORDRED_HELM_PLAY || candidateAbility.effects.some(effect => effect.type === MORDRED_HELM_EFFECT)) &&
          !isMordredHelmPlay(candidateAbility,cardId)) issue('effects','Unsupported exact Mordred helm continuation',id);
      if ((id === MORDRED_LOSS_REFUND || candidateAbility.effects.some(effect => effect.type === MORDRED_REFUND_EFFECT)) &&
          !isMordredLossRefund(candidateAbility,cardId)) issue('effects','Unsupported exact Mordred battle-loss refund',id);
    if (id===BOUDICA_OATH_LOSS && !isBoudicaOathLoss(candidateAbility,cardId))
        issue('effects','Unsupported exact Boudica Oath Sword battle-loss clause',id);
      const danNodes = JSON.stringify(candidateAbility.effects);
      if (danNodes.includes('"seed_attached_supply"') || danNodes.includes('"play_attached_supply_definition"')) {
        const seedShape = id==='dan.ascension.seed-attached-supply' && candidateAbility.kind==='forced_trigger' &&
          candidateAbility.activation.trigger==='after_master_ascension_unlocked' && candidateAbility.targets.length===0 &&
          danNodes==='[{"type":"seed_attached_supply","cards":[{"definitionId":"basic.preparation","count":3},{"definitionId":"basic.surveil","count":2}]}]';
        const danPlayBranches = nodes(candidateAbility.effects[0]?.branches);
        const playShape = id==='dan.ascension.play-attached' && candidateAbility.kind==='phase_action' &&
          candidateAbility.activation.phase==='action' && candidateAbility.activation.opens==='controller_action_window' &&
          candidateAbility.targets.length===1 && candidateAbility.targets[0]?.type==='choice' &&
          candidateAbility.targets[0]?.id==='supply_kind' && candidateAbility.limit.type==='per_round' &&
          candidateAbility.limit.uses===1 && candidateAbility.limit.scope==='this_card' &&
          candidateAbility.effects.length===1 && candidateAbility.effects[0]?.type==='branch' &&
          danPlayBranches.length===2 && ['basic.preparation','basic.surveil'].every(def=>danPlayBranches.some(b=>{
            const predicate=node(b.if), effects=nodes(b.then), effect=effects[0];
            return predicate.type==='choice_is' && predicate.choiceId==='supply_kind' && predicate.value===def &&
              effects.length===1 && effect?.type==='play_attached_supply_definition' && effect.definitionId===def &&
              effect.drawAfterPlay===1 && effect.maxPerRound===1 && Object.keys(effect).length===4;
          }));
        if (cardId!=='master.dan.skill.ascension' || (!seedShape && !playShape) || candidateAbility.cost.length ||
            candidateAbility.ruleModifiers.length || candidateAbility.creates.length)
          issue('effects','Unsupported Dan attached supply contract',id);
      }
      if ((candidateAbility.effects.some(effect=>effect.type===ENKIDU_ARMAMENT_STACK_EFFECT || effect.targetRef===ENKIDU_ARMAMENT_HAND) ||
        candidateAbility.targets.some(target=>target.id===ENKIDU_ARMAMENT_HAND)) && !isEnkiduArmamentStack(candidateAbility,cardId))
        issue('effects','Unsupported exact Enkidu armament stack contract',id);
      if ((candidateAbility.effects.some(effect=>effect.type===ENKIDU_ARMAMENT_DISCARD_EFFECT || effect.targetRef===ENKIDU_ARMAMENT_PREFIX) ||
        candidateAbility.targets.some(target=>target.id===ENKIDU_ARMAMENT_PREFIX)) && !isEnkiduArmamentDiscard(candidateAbility,cardId))
        issue('effects','Unsupported exact Enkidu armament discard contract',id);
      if ((id===MEDUSA_BELLEROPHON_ABILITY || candidateAbility.effects.some(e=>e.type===MEDUSA_BELLEROPHON_EFFECT) ||
          candidateAbility.targets.some(t=>t.id===MEDUSA_BELLEROPHON_TARGET)) && !isMedusaBellerophon(candidateAbility,cardId))
        issue("effects","Unsupported exact Medusa Bellerophon contract",id);
      if ((id===ENKIDU_ENUMA || candidateAbility.targets.some(t=>t.id===ENKIDU_ENUMA_OPTION || t.id===ENKIDU_ENUMA_COMPANION) ||
          JSON.stringify(candidateAbility.effects).includes(ENKIDU_ENUMA_DOUBLE) || JSON.stringify(candidateAbility.effects).includes(ENKIDU_ENUMA_LOCK)) &&
          !isEnkiduEnuma(candidateAbility,cardId)) issue('effects','Unsupported revised Enkidu Enuma Elish choice',id);
      if ((id===ENKIDU_CHAINS_ABILITY || candidateAbility.effects.some(e=>e.type===ENKIDU_CHAINS_EFFECT)) &&
          !isEnkiduChains(candidateAbility,cardId)) issue('effects','Unsupported exact Enkidu Chains of Heaven contract',id);
      if ((id==='sc-shuten-3.bone-collector' || candidateAbility.effects.some(e=>e.type===SHUTEN_DECK_EFFECT)) &&
          !isShutenDeckFraction(candidateAbility,cardId)) issue('effects','Unsupported exact Shuten deck fraction contract',id);
      if ((id==='sc-shuten-2.delirium' || candidateAbility.effects.some(e=>e.type===SHUTEN_DELIRIUM)) &&
        !isShutenDelirium(candidateAbility,cardId)) issue('effects','Unsupported exact Shuten Delirium contract',id);

    if (candidateAbility.effects.some(e=>[SHUTEN_PLACE,SHUTEN_RETURN,SHUTEN_PAYOUT].includes(str(e.type))) &&
          !isShutenBanquetAbility(candidateAbility,cardId)) issue('effects','Unsupported exact Shuten banquet contract',id);
      if ((id==='sc-saber-2.hidden-cost'||candidateAbility.ruleModifiers.some(m=>m.rule===SABER_HIDDEN_COST)) &&
          !isSaberWindHiddenCost(candidateAbility,cardId)) issue('ruleModifiers','Unsupported exact Saber hidden cost contract',id);
      const excaliburGrowth = isArthurExcaliburGrowth(candidateAbility,cardId);
      if (candidateAbility.effects.some(e=>e.type===ARTHUR_GROWTH) && !excaliburGrowth)
        issue('effects', 'Unsupported exact Arthur Excalibur growth contract', id);
      if (id === DON_GROWTH && !isDonLanceGrowth(cardId,candidateAbility))
        issue('effects','Unsupported exact active-lance growth contract',id);
      const crownBattle = isCrownBattleAbility(cardId, candidateAbility);
      if (([CROWN_CLOSE, CROWN_CLOSE_DELAYED, CROWN_REWARD].includes(id) ||
          candidateAbility.conditions.some(c => c.type === 'controller_below_battle_highest_power') ||
          candidateAbility.targets.some(t => t.id === CROWN_TARGET)) && !crownBattle)
        issue('effects','Unsupported exact Crown battle contract',id);
      if(isKadocCandidate(candidateAbility)&&(str(root.id)!=='master.kadoc'||!isKadocAbility(candidateAbility,cardId)))issue('effects','Invalid exact Kadoc ability contract',id);
      if (isArcueidCandidate(candidateAbility)&&!isArcueidAbility(candidateAbility,cardId))issue('effects','Invalid exact Arcueid ability contract',id);
      if(isTohnoCandidate(candidateAbility)&&(str(root.id)!=='master.shiki-tohno'||!isTohnoAbility(candidateAbility,cardId)))issue('effects','Invalid exact Tohno ability contract',id);
      if (isKariyaCandidate(candidateAbility)&&!isKariyaAbility(candidateAbility,cardId))issue('effects','Invalid exact Kariya ability contract',id);
      if (isReinesCandidate(candidateAbility)&&!isReinesAbility(candidateAbility,cardId))issue('effects','Invalid exact Reines ability contract',id);
      if((isShikiAbilityId(id)||candidateAbility.effects.some(e=>isShikiEffectType(str(e.type))))&&
         (str(root.id)!=='master.shiki-nanaya'||!isShikiAbility(candidateAbility,cardId)))issue('effects','Invalid exact Shiki Nanaya ability contract',id);
      if (candidateAbility.targets.some(target => Array.isArray(node(target.scope).zone) &&
          (!approvedGroup || target.id !== approvedGroup.target) &&
          !(candidateAbility.id==='reines.slash'&&isReinesAbility(candidateAbility,cardId)) &&
          !bitenDualSource && !bitenMove && !danzouOverclock && !excaliburGrowth && !crownBattle && !hasTemporaryCopyTarget(candidateAbility, target.id) &&
          !candidateAbility.effects.some(e => e.type === 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss' && str(e.target) === target.id))) {
        issue('targets.scope.zone', 'Union target zones are only supported by the exact approved advance-group contract', id);
      }
      if (isControllerSkillManaExceptionCandidate(candidateAbility) && !isAcceptedControllerSkillManaException(candidateAbility)) issue('ruleModifiers', 'Unsupported controller skill mana exception shape', id);
      if (isActualLossPowerCandidate(candidateAbility) && !lowerActualLossPower(candidateAbility)) issue('effects', 'Unsupported actual-loss power sequence', id);
      const neroFire=cardId==='servant.nero.skill.sc-nero-2' && isNeroPrimordialFire(candidateAbility);
      if (candidateAbility.targets.some(target=>target.distinctBasePower!==undefined && typeof target.distinctBasePower!=='boolean' ||
          target.distinctBasePower===true && !neroFire))
        issue('targets.distinctBasePower','Distinct base-power requires the verified private Nero draw/play/remove contract',id);
      const okitaFlag=isOkitaSincerityFlag(candidateAbility,cardId);
      if (id==='sc-okita-1.sincerity-flag' && !okitaFlag) issue('interaction.gateway','Unsupported exact Sincerity Flag play/draw contract',id);
      if (id===OKITA_HAORI_ABILITY && !isOkitaHaoriSchedule(candidateAbility,cardId)) issue('effects','Unsupported exact Haori schedule contract',id);
      if ([GILLES_SEA_ANCHOR,GILLES_SEA_LOSS].includes(id) && !isGillesSeaAbility(cardId,candidateAbility))
        issue('interaction.gateway','Unsupported battlefield-anchored Sea Demon shape',id);
      const gillesWater=isGillesWaterPlay(cardId,candidateAbility);
      if (id===GILLES_WATER_PLAY && !gillesWater) issue('interaction.gateway','Unsupported bound Magecraft play and recolor',id);
      if (!gillesWater && !okitaFlag && !neroFire && isPrivateOptionalHandPlayInteractionCandidate(candidateAbility) && !isPrivateOptionalHandPlayInteractionSemantic(candidateAbility, cardId) &&
          !isAcceptedSelectedHandPowerAbility(candidateAbility)) {
        issue('interaction.gateway', 'Unsupported private optional hand-play interaction semantic shape', id);
      }
      if (isSameBattlefieldPrivateHandReturnInteractionCandidate(candidateAbility) && !isPrivateHandTopDeckInteraction(candidateAbility) && !isSameBattlefieldPrivateHandReturnInteractionSemantic(candidateAbility)) {
        issue('interaction.gateway', 'Unsupported same-battlefield private hand-return interaction semantic shape', id);
      }
      if (containsDefinitionDeclarationDeckPrivilegedNode(candidateAbility) && !isAcceptedDefinitionDeclarationDeckAbility(candidateAbility)) {
        issue('definitionDeclarationDeck.gateway', 'Definition declaration/deck privileged mechanics require an accepted exact whole-ability semantic', id);
      }
      if ((id === BITEN_MANA_SHARE || candidateAbility.effects.some(effect => effect.type === BITEN_SHARE_EFFECT)) &&
          !isBitenManaShare(cardId, candidateAbility)) {
        issue('effects', 'Unsupported attack mana-sharing contract', id);
      }
      const bishopSealGrant = isBishamontenSealGrant(cardId, candidateAbility);
      if ((id === BISHAMONTEN_SEAL_GRANT || nodes(a.targets).some(t => t.selector === BISHAMONTEN_SEAL_TARGET)) && !bishopSealGrant) {
        issue('rulerSeal.gateway', 'Unsupported battle-end Ruler seal grant', id);
      }
      if ((cardId === BISHAMONTEN_SEAL_CARD || id === 'sc-kagetora-seal.use') &&
          (cardId !== BISHAMONTEN_SEAL_CARD || str(raw.cardType) !== 'servant_deck_card' ||
           node(raw.playTiming).mode !== 'ability_only' || nodes(raw.abilities).length !== 1 || !isBishamontenSealUse(candidateAbility))) {
        issue('rulerSeal.gateway', 'Unsupported granted Ruler seal use', id);
      }
      if (candidateAbility.activation.trigger==='after_card_batch_played' && !isAliceNativePlayOrLoss(candidateAbility,cardId)) {
        issue('activation.trigger', 'Unsupported batch-play trigger outside the accepted Alice envelope', id);
      }
      if (isRulerSealBindingCandidate(candidateAbility) && !isRulerSealBindingSemantic(candidateAbility) && !bishopSealGrant) {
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
      if ((candidateAbility.activation.trigger === FULL_DISCARD_RECYCLE_TRIGGER ||
          candidateAbility.effects.some(effect=>effect.type === 'create_modifier' &&
            node(effect.modifier).type === 'power_bonus' && node(effect.modifier).aggregate === 'total' &&
            node(effect.modifier).duration === 'game')) &&
          !isFullDiscardRecyclePowerAbility(candidateAbility)) {
        issue('effects', 'Permanent power requires the authoritative full discard-recycle trigger', id);
      }
      if (isPreBattleDefeatCandidate(a) && !isAcceptedPreBattleDefeatAbility(a, 'authoring')) {
        issue('preBattleDefeat.gateway', 'Unsupported pre-battle defeat semantic shape', id);
      }
      if (isTwelveLaborsCandidate(a) && !isTwelveLaborsAbility(a,'authoring')) issue('effects', 'Unsupported Twelve Labors loss shape', id);
      if (containsEventPoolLossNode(a)&&!isEventPoolLossAbility(a,'authoring')) issue('eventPoolLoss.gateway','Unsupported event-pool loss play-trigger shape',id);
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
      if ((cardId===RYOUGI_ASCENSION||isRyougiAscensionCandidate(candidateAbility))&&!isAcceptedRyougiAscensionAbility(candidateAbility,cardId))
        issue('effects','Invalid exact Ryougi ascension source or ability',id);
      if (containsCuttingNode(candidateAbility) && !isAcceptedCuttingAbility(cardId,candidateAbility)) {
        issue('ryougiCutting.gateway', 'Unsupported Cutting semantic shape', id);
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
      if (isRomulusCapabilityCandidate(a) && !isRomulusCapability(cardId,a,'authoring')) issue('effects','Unsupported exact Romulus capability',id);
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
      if (gravityNpActions.some(row=>JSON.stringify(a).includes('"'+row[1]+'"'))&&!acceptsGravityNp(cardId,candidateAbility))
        issue('effects','Gravity noble phantasm requires its exact printed source, phase and cost',id);
      if (containsSoulCrush(a) && !isAcceptedCielSoulCrush(candidateAbility,cardId)) issue('effects','Soul Crush requires its exact native Seventh Scripture combat capability',id);
      if (containsTimedGlobalResourceSuppression(a) && !isAcceptedTimedGlobalResourceSuppression(candidateAbility)) {
        issue('effects','Timed resource suppression requires its exact action-phase reversal shell',id);
      }
      if (containsBattleLuckCloseDrawPlayNode(candidateAbility) && !isAcceptedBattleLuckCloseDrawPlayAbility(candidateAbility)) {
        issue('battleCloseDrawPlay.gateway', 'Unsupported battle close/refund/draw/immediate-play semantic', id);
      }
      if (containsRoundSkillProfilePrivilegedNode(candidateAbility) && !isAcceptedRoundSkillProfileAbility(candidateAbility)) {
        issue('roundSkillProfile.gateway', 'Round skill-profile privileged mechanics require an accepted exact whole-ability semantic', id);
      }
      if (candidateAbility.conditions.some(c => c.type === 'controller_spent_command_seal_this_round') ||
          candidateAbility.effects.some(e => e.type === 'permanent_returned_skill_tuning') ||
          candidateAbility.targets.some(t => Array.isArray(t.constraints) && t.constraints.some(c => c.type === 'returned_to_skill_this_round'))) {
        if (cardId !== 'master.fou.skill.s1' || id !== 'fou.mark-of-beast' ||
            !isAcceptedPermanentReturnedSkillTuningAbility(candidateAbility)) {
          issue('fouTuning.gateway', 'Fou tuning requires its exact source-bound contract', id);
        }
      }
      if (candidateAbility.effects.some(e=>e.type===FOU_RESCUE_EFFECT) &&
          (cardId!==FOU_RESCUE_CARD || !isExactFouRescueAbility(candidateAbility))) {
        issue('fouRescue.gateway','Fou rescue requires its exact unlocked-source contract',id);
      }
      if (candidateAbility.effects.some(e => e.type === SHIROU_SWORD_AURA_EFFECT) &&
          (str(root.id) !== SHIROU_MASTER || cardId !== SHIROU_SWORD || raw.initialPlacement !== 'outside_game' ||
            str(raw.cardType) !== 'master_skill' || !isShirouSwordAura(candidateAbility))) {
        issue('shirouSword.gateway', 'Golden Sword power requires the exact ascension source', id);
      }
      if (candidateAbility.effects.some(e => e.type === SHIROU_AVALON_EFFECT) &&
          (cardId !== SHIROU_AVALON_CARD || !isExactShirouAvalonAbility(candidateAbility))) {
        issue('shirouAvalon.gateway', 'Shirou rescue requires its exact printed source contract', id);
      }
      if (candidateAbility.effects.some(effect=>effect.type==='record_master_directive' && rinOpeningDirective(effect.directive)) &&
          !isRinOpeningAbility(str(root.id),cardId,candidateAbility)) {
        issue('effects','Rin opening directive requires its exact printed trigger and source',id);
      }
      if (candidateAbility.effects.some(effect=>effect.type==='record_master_directive' && rinGemDirective(effect.directive)) &&
          !isRinGemAbility(str(root.id),cardId,candidateAbility)) {
        issue('effects','Rin gem requires its exact option shape',id);
      }
      if (candidateAbility.effects.some(e => e.type === RIN_ASCENSION_AURA_EFFECT) &&
          (str(root.id) !== RIN || cardId !== RIN_ASCENSION || raw.initialPlacement !== 'outside_game' ||
            str(raw.cardType) !== 'master_skill' || !isRinAscensionAura(candidateAbility))) {
        issue('rinAscension.gateway', 'Jeweled Sword aura requires the exact ascension source', id);
      }
      if (candidateAbility.effects.some(e => e.type === RIN_ASCENSION_GAIN_SPENT_EFFECT) &&
          (str(root.id) !== RIN || cardId !== RIN_ASCENSION || raw.initialPlacement !== 'outside_game' ||
            str(raw.cardType) !== 'master_skill' || !isRinAscensionGainSpent(candidateAbility))) {
        issue('rinAscension.gateway', 'Jeweled Sword mana gain requires the exact ascension source', id);
      }
      if (candidateAbility.effects.some(e => e.type === RIN_ASCENSION_REMOVE_EFFECT) &&
          (str(root.id) !== RIN || cardId !== RIN_ASCENSION || raw.initialPlacement !== 'outside_game' ||
            str(raw.cardType) !== 'master_skill' || !isRinAscensionRemove(candidateAbility))) {
        issue('rinAscension.gateway', 'Jeweled Sword removal requires the exact ascension source', id);
      }
      const failure = report.find(r => r.abilityId === id && r.status === 'unsupported');
      const visibility = candidateAbility.visibility;
      if (Array.isArray(a.markers) && a.markers.includes('真名解放') && !visibility.revealTiming) {
        visibility.revealsTrueName = true; visibility.revealTiming = 'on_use_declared'; visibility.revealScope = 'servant_package';
      }
      return { ...candidateAbility, visibility,
        execution: { mode: failure ? 'unsupported' : mode as ExecutionMode, allowedOperations: allowed } };
    });
    if(cardId===JULIUS_STEALTH_CARD||cardId===JULIUS_ASCENSION){
      const ascension=cardId===JULIUS_ASCENSION;
      const exactOwner=str(root.id)==='master.julius'&&node(raw.owner).type==='master'&&node(raw.owner).id==='master.julius';
      const exactEnvelope=isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard)&&!nodes(raw.playRequirements).length&&raw.additionalPlay!==true&&
        (ascension?initialPlacement==='outside_game'&&raw.ascensionSkill===true:raw.initialPlacement===undefined&&raw.ascensionSkill!==true);
      const exactAbilities=ascension?abilities.length===2&&abilities.filter(a=>isJuliusWorkshopAbility(a,cardId)).length===1&&
        abilities.filter(a=>isJuliusDelayAbility(a,cardId)).length===1:abilities.length===1&&isJuliusStealthAbility(abilities[0]!,cardId);
      if(!exactOwner||!exactEnvelope||!exactAbilities)issue('julius.passive.card','Invalid canonical Julius card declaration');
    }
    if (abilities.some(isOuterGodLifeAbilityCandidate) && face.semanticCategory !== OUTER_GOD_LIFE_CATEGORY) {
      issue('cardFace.semanticCategory', 'Outer-God-Life relational abilities require semanticCategory=outer_god_life');
    }
    const refs=raw.referencedOptionalLocations;
    const validMoonRefs=Array.isArray(refs)&&refs.length===1&&refs[0]==='moon_holy_grail'&&(['servant_skill','master_skill'].includes(str(raw.cardType))||str(raw.cardType)==='servant_deck_card');
    if(refs!==undefined&&!validMoonRefs)issue('referencedOptionalLocations','Expected one supported optional location on a skill card');
    cards[cardId] = { ...(validMoonRefs?{referencedOptionalLocations:['moon_holy_grail'] as const}:{}), id: cardId, name: str(raw.name), cardType: str(raw.cardType), cardFace: weakness
      ? {...face,zoneMoveReplacement:raw.zoneMoveReplacement,combatHandRule:raw.combatHandRule}
      : face,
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

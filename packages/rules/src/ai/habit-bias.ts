import type { LegalAction } from '../ability/types';
import type { Context } from './context';
import type { PairingPlaybookV1, PlaybookPhasePlan } from './playbook-types';
import { findMatchingPlaybooks, getPlaybookById, REGISTERED_PLAYBOOKS } from './playbooks';
import { canonicalizeLegalAction } from './telemetry-codec';
import { RULES_ENGINE_VERSION, type PlayerHabitProfileV1 } from './telemetry-types';
import type { AiSeatConfig, StrategyProfile } from './types';

/**
 * Explicit soft-bias clamping limits.
 * Kept strictly below survival/Grail tactical tiers (e.g. pressureScore * 100, safeExit = 50)
 * so learned habits shape style without overriding lethal survival or mandatory rule gates.
 */
export const HABIT_BIAS_LIMITS = {
  MAX_PAIRING_BONUS: 2.5,
  MAX_ROUTE_LOCATION_BIAS: 1.6,
  MAX_ROUTE_TOTAL_BIAS: 2.5,
  MAX_ACTION_CARD_BIAS: 1.5,
  MAX_ACTION_COMBO_BIAS: 1.8,
  MAX_ACTION_PHASE_BIAS: 1.2,
  MAX_ACTION_TOTAL_BIAS: 2.5,
  DEFAULT_EXPLORATION_RATE: 0.15,
} as const;

const STRATEGY_KEYS: ReadonlyArray<keyof StrategyProfile> = [
  'aggression',
  'manaConservation',
  'vpGreed',
  'leaderTargeting',
  'responseReadiness',
  'bluffFaceDown',
  'riskTolerance',
  'noiseLevel',
];

const BATTLEFIELD_LOCATIONS: ReadonlyArray<string> = ['miyama_town', 'shinto'];

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(min, Math.min(max, value));
}

export interface ResolvedSeatGuidance {
  readonly habitProfile?: PlayerHabitProfileV1;
  readonly playbook?: PairingPlaybookV1;
  readonly styleOverrides?: Partial<StrategyProfile>;
}

/**
 * Resolves active habit profile and registered playbook for an AI seat.
 * Unknown, disabled, or rulesVersion-mismatched playbookId / personaId safely degrade to undefined.
 */
export function resolveSeatGuidance(
  config: AiSeatConfig,
  rulesVersion: string = RULES_ENGINE_VERSION,
  playbooks: readonly PairingPlaybookV1[] = REGISTERED_PLAYBOOKS,
): ResolvedSeatGuidance {
  const playbook = config.playbookId
    ? getPlaybookById(config.playbookId, rulesVersion, playbooks)
    : undefined;
  return {
    ...(config.habitProfile ? { habitProfile: config.habitProfile } : {}),
    ...(playbook ? { playbook } : {}),
    ...(config.styleOverrides ? { styleOverrides: config.styleOverrides } : {}),
  };
}

export function hasSeatHabitGuidance(config: AiSeatConfig): boolean {
  return Boolean(config.habitProfile || config.playbookId || config.styleOverrides || config.personaId);
}

/**
 * Deterministically merges base StrategyProfile with optional playbook, habitProfile, and explicit styleOverrides.
 * Priority: base -> playbook.styleOverrides -> habitProfile.styleWeights -> config.styleOverrides.
 */
export function mergeHabitStyleOverrides(
  base: StrategyProfile,
  config: AiSeatConfig,
  rulesVersion: string = RULES_ENGINE_VERSION,
  playbooks: readonly PairingPlaybookV1[] = REGISTERED_PLAYBOOKS,
): StrategyProfile {
  if (!config.playbookId && !config.habitProfile && !config.styleOverrides) {
    return base;
  }
  const { playbook, habitProfile, styleOverrides } = resolveSeatGuidance(config, rulesVersion, playbooks);
  const layers = [playbook?.styleOverrides, habitProfile?.styleWeights, styleOverrides];
  if (!layers.some(Boolean)) return base;

  const merged: StrategyProfile = { ...base };
  for (const layer of layers) {
    if (!layer) continue;
    for (const key of STRATEGY_KEYS) {
      const value = layer[key];
      if (value !== undefined && Number.isFinite(value)) {
        merged[key] = clamp(value, 0, 2);
      }
    }
  }
  return merged;
}

/**
 * Pure draft-pair preference bias from inline habitProfile.preferredPairings and/or matching Playbooks.
 * Clamped to [-MAX_PAIRING_BONUS, MAX_PAIRING_BONUS].
 */
export function computeDraftPairHabitBias(
  masterId: string,
  servantId: string,
  config: AiSeatConfig,
  options?: {
    rulesVersion?: string;
    playbooks?: readonly PairingPlaybookV1[];
  },
): number {
  const rulesVersion = options?.rulesVersion ?? RULES_ENGINE_VERSION;
  const playbooks = options?.playbooks ?? REGISTERED_PLAYBOOKS;
  let bonus = 0;

  if (config.habitProfile) {
    const match = config.habitProfile.preferredPairings.find(
      (p) => p.masterId === masterId && p.servantId === servantId,
    );
    if (match && Number.isFinite(match.weight) && match.weight > 0) {
      bonus += Math.min(HABIT_BIAS_LIMITS.MAX_PAIRING_BONUS, Math.log2(match.weight + 1) * 0.65);
    }
  }

  if (config.playbookId) {
    const pb = getPlaybookById(config.playbookId, rulesVersion, playbooks);
    if (pb && pb.masterId === masterId && pb.servantId === servantId && pb.pickWeight > 0) {
      bonus += Math.min(HABIT_BIAS_LIMITS.MAX_PAIRING_BONUS, Math.log2(pb.pickWeight + 1) * 0.75);
    }
  } else if (playbooks.length > 0) {
    const matched = findMatchingPlaybooks(masterId, servantId, rulesVersion, playbooks);
    if (matched.length > 0) {
      const topWeight = Math.max(...matched.map((p) => (Number.isFinite(p.pickWeight) ? p.pickWeight : 0)));
      if (topWeight > 0) {
        bonus += Math.min(HABIT_BIAS_LIMITS.MAX_PAIRING_BONUS, Math.log2(topWeight + 1) * 0.55);
      }
    }
  }

  return clamp(bonus, -HABIT_BIAS_LIMITS.MAX_PAIRING_BONUS, HABIT_BIAS_LIMITS.MAX_PAIRING_BONUS);
}

function activePhasePlan(playbook: PairingPlaybookV1 | undefined, round: number): PlaybookPhasePlan | undefined {
  if (!playbook) return undefined;
  return playbook.phasePlan.find((plan) => round >= plan.rounds[0] && round <= plan.rounds[1]);
}

/**
 * Pure route-scoring soft bias for deploy_player / normal_move / skip_normal_move.
 * Clamped to [-MAX_ROUTE_TOTAL_BIAS, MAX_ROUTE_TOTAL_BIAS] so survival/Grail tiers stay dominant.
 */
export function computeRouteHabitBias(
  ctx: Context,
  locationId: string,
  moveManaCost: number,
  ownBasePower: number,
  fighting: boolean,
  options?: {
    rulesVersion?: string;
    playbooks?: readonly PairingPlaybookV1[];
  },
): number {
  const { config } = ctx.input;
  if (!config.habitProfile && !config.playbookId) return 0;

  const { habitProfile, playbook } = resolveSeatGuidance(
    config,
    options?.rulesVersion ?? RULES_ENGINE_VERSION,
    options?.playbooks ?? REGISTERED_PLAYBOOKS,
  );
  if (!habitProfile && !playbook) return 0;

  let total = 0;

  if (habitProfile) total+=personalLocationScore(habitProfile,locationId);

  const plan = activePhasePlan(playbook, ctx.input.view.round);
  if (plan) {
    if (plan.preferredLocations?.includes(locationId)) {
      total += 0.9;
    }
    if (plan.manaReserveFloor !== undefined && ctx.self.mana - moveManaCost < plan.manaReserveFloor) {
      total -= 0.8;
    }
    if (plan.minPowerThreshold !== undefined && fighting && ownBasePower < plan.minPowerThreshold) {
      total -= 0.9;
    }
    if (plan.intent === 'setup_and_mana' && locationId === 'magic_workshop') {
      total += 0.5;
    } else if (
      (plan.intent === 'multi_battle_burst' || plan.intent === 'endgame_push') &&
      BATTLEFIELD_LOCATIONS.includes(locationId)
    ) {
      total += 0.5;
    }
  }

  return clamp(total, -HABIT_BIAS_LIMITS.MAX_ROUTE_TOTAL_BIAS, HABIT_BIAS_LIMITS.MAX_ROUTE_TOTAL_BIAS);
}

function matchesStepPattern(pattern: string, templateKey: string, defId?: string, abilityId?: string): boolean {
  return pattern === templateKey || (defId !== undefined && pattern === defId) || (abilityId !== undefined && pattern === abilityId);
}

/**
 * Pure, stateless action soft bias applied only after legal/feasible verification in HeuristicPolicy.
 * Clamped per component and overall to [-MAX_ACTION_TOTAL_BIAS, MAX_ACTION_TOTAL_BIAS].
 */
export function computeActionHabitBias(
  ctx: Context,
  offer: LegalAction,
  recentOwnKeys: readonly string[] = [],
  options?: {
    rulesVersion?: string;
    playbooks?: readonly PairingPlaybookV1[];
  },
): number {
  const { config, view } = ctx.input;
  if (!config.habitProfile && !config.playbookId) return 0;

  const { habitProfile, playbook } = resolveSeatGuidance(
    config,
    options?.rulesVersion ?? RULES_ENGINE_VERSION,
    options?.playbooks ?? REGISTERED_PLAYBOOKS,
  );
  if (!habitProfile && !playbook) return 0;

  const canonical = canonicalizeLegalAction(offer, view, ctx.self.id);
  const { templateKey, defId, abilityId, manaCost } = canonical;

  // 1. Per-card / per-ability preference bias
  let cardBias = 0;
  if (habitProfile) cardBias=personalActionScore(habitProfile,canonical);
  if (playbook) {
    const raw =
      playbook.cardSynergyWeights[templateKey] ??
      (abilityId ? playbook.cardSynergyWeights[abilityId] : undefined) ??
      (defId ? playbook.cardSynergyWeights[defId] : undefined);
    if (raw !== undefined && Number.isFinite(raw)) {
      cardBias += raw * 0.5;
    }
  }
  cardBias = clamp(cardBias, -HABIT_BIAS_LIMITS.MAX_ACTION_CARD_BIAS, HABIT_BIAS_LIMITS.MAX_ACTION_CARD_BIAS);

  // 2. Stateless combo habit / playbook sequence bias from recentOwnKeys
  let comboBias = 0;
  if (recentOwnKeys.length > 0) {
    const lastKey = recentOwnKeys[recentOwnKeys.length - 1]!;
    if (habitProfile) {
      for (const combo of habitProfile.comboHabits) {
        if (combo.steps[0] === lastKey && matchesStepPattern(combo.steps[1], templateKey, defId, abilityId)) {
          comboBias = Math.max(comboBias, combo.scoreBonus);
        }
      }
    }
    if (playbook) {
      for (const seq of playbook.comboSequences) {
        for (let stepIdx = 0; stepIdx < seq.steps.length - 1; stepIdx++) {
          const prevPattern = seq.steps[stepIdx]!;
          const nextPattern = seq.steps[stepIdx + 1]!;
          if (!matchesStepPattern(nextPattern, templateKey, defId, abilityId)) continue;
          const windowStart = Math.max(0, recentOwnKeys.length - 1 - seq.maxGapSteps);
          const matchedPrev = recentOwnKeys.slice(windowStart).includes(prevPattern);
          if (matchedPrev) {
            comboBias = Math.max(comboBias, seq.scoreBonus);
          }
        }
      }
    }
  }
  comboBias = clamp(comboBias, -HABIT_BIAS_LIMITS.MAX_ACTION_COMBO_BIAS, HABIT_BIAS_LIMITS.MAX_ACTION_COMBO_BIAS);

  // 3. Playbook phase-plan bias (hold key cards, action priority, mana reserve floor)
  let phaseBias = 0;
  const plan = activePhasePlan(playbook, view.round);
  if (plan) {
    if (defId && plan.holdKeyCards?.includes(defId)) {
      phaseBias -= 1.2;
    }
    if (plan.actionPriority?.length) {
      const idx = plan.actionPriority.findIndex((p) => matchesStepPattern(p, templateKey, defId, abilityId));
      if (idx >= 0) {
        phaseBias += Math.max(0.25, 1.0 - idx * 0.2);
      }
    }
    if (plan.manaReserveFloor !== undefined && manaCost !== undefined && ctx.self.mana - manaCost < plan.manaReserveFloor) {
      phaseBias -= 0.7;
    }
  }
  phaseBias = clamp(phaseBias, -HABIT_BIAS_LIMITS.MAX_ACTION_PHASE_BIAS, HABIT_BIAS_LIMITS.MAX_ACTION_PHASE_BIAS);

  return clamp(
    cardBias + comboBias + phaseBias,
    -HABIT_BIAS_LIMITS.MAX_ACTION_TOTAL_BIAS,
    HABIT_BIAS_LIMITS.MAX_ACTION_TOTAL_BIAS,
  );
}

// Keep V1 replay and live scoring on the same key order. Zero is explicit.
export function personalActionScore(profile:PlayerHabitProfileV1,
  candidate:{templateKey:string;abilityId?:string;defId?:string}) {
  const {templateKey,abilityId,defId}=candidate;
  const weights=profile.cardPlayBias;
  const raw=weights[templateKey] ?? (abilityId ? weights[abilityId] : undefined)
    ?? (defId ? weights[defId] : undefined);
  return typeof raw==='number' && Number.isFinite(raw) ? raw*0.5 : 0;
}

export function personalLocationScore(profile:PlayerHabitProfileV1,locationId:string) {
  const limit=HABIT_BIAS_LIMITS.MAX_ROUTE_LOCATION_BIAS;
  const value=profile.locationPreference[locationId];
  return typeof value==='number' && Number.isFinite(value) ? clamp(value,-limit,limit) : 0;
}

import { validateStyleOverrides, type ValidationResult } from './telemetry-types';
import type { StrategyProfile } from './types';

export type PlaybookPhaseIntent =
  | 'setup_and_mana'
  | 'tempo_control'
  | 'multi_battle_burst'
  | 'endgame_push';

export interface PlaybookPhasePlan {
  rounds: [number, number];
  intent: PlaybookPhaseIntent;
  manaReserveFloor?: number;
  preferredLocations?: string[];
  holdKeyCards?: string[];
  minPowerThreshold?: number;
  actionPriority?: string[];
}

export interface PlaybookComboSequence {
  id: string;
  steps: string[];
  maxGapSteps: number;
  scoreBonus: number;
}

export interface PairingPlaybookV1 {
  playbookId: string;
  rulesVersion: string;
  masterId: string;
  servantId: string;
  enabled: boolean;
  pickWeight: number;
  sourceStats: {
    sampleMatches: number;
    validationMatches: number;
    avgVp: number;
    avgBattlesPerMatch: number;
    winRate: number;
    vpGainVsBaseline: number;
  };
  coreThesis: string;
  phasePlan: PlaybookPhasePlan[];
  comboSequences: PlaybookComboSequence[];
  cardSynergyWeights: Record<string, number>;
  styleOverrides?: Partial<StrategyProfile>;
}

const VALID_INTENTS = new Set<string>([
  'setup_and_mana',
  'tempo_control',
  'multi_battle_burst',
  'endgame_push',
]);

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonEmpty(v: unknown, maxLen = 160): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;
}

function isFin(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function validatePairingPlaybook(value: unknown): ValidationResult<PairingPlaybookV1> {
  if (!isObj(value)) return { ok: false, error: 'Playbook must be an object' };
  if (!isNonEmpty(value.playbookId, 128)) return { ok: false, error: 'Invalid playbookId' };
  if (!isNonEmpty(value.rulesVersion, 64)) return { ok: false, error: 'Invalid rulesVersion' };
  if (!isNonEmpty(value.masterId, 96) || !isNonEmpty(value.servantId, 96)) {
    return { ok: false, error: 'Invalid masterId or servantId' };
  }
  if (typeof value.enabled !== 'boolean') return { ok: false, error: 'Invalid enabled flag' };
  if (!isFin(value.pickWeight) || value.pickWeight < 0 || value.pickWeight > 100) {
    return { ok: false, error: 'Invalid pickWeight' };
  }
  if (!isObj(value.sourceStats)) return { ok: false, error: 'Invalid sourceStats' };
  const s = value.sourceStats;
  if (
    !isFin(s.sampleMatches) ||
    !isFin(s.validationMatches) ||
    !isFin(s.avgVp) ||
    !isFin(s.avgBattlesPerMatch) ||
    !isFin(s.winRate) ||
    !isFin(s.vpGainVsBaseline)
  ) {
    return { ok: false, error: 'Invalid sourceStats numeric fields' };
  }
  if (!isNonEmpty(value.coreThesis, 500)) return { ok: false, error: 'Invalid coreThesis' };
  if (!Array.isArray(value.phasePlan) || value.phasePlan.length > 12) {
    return { ok: false, error: 'Invalid phasePlan' };
  }
  for (const plan of value.phasePlan) {
    if (
      !isObj(plan) ||
      !Array.isArray(plan.rounds) ||
      plan.rounds.length !== 2 ||
      !isFin(plan.rounds[0]) ||
      !isFin(plan.rounds[1]) ||
      plan.rounds[0] < 1 ||
      plan.rounds[1] < plan.rounds[0] ||
      typeof plan.intent !== 'string' ||
      !VALID_INTENTS.has(plan.intent)
    ) {
      return { ok: false, error: 'Invalid phasePlan entry' };
    }
    if (plan.manaReserveFloor !== undefined && (!isFin(plan.manaReserveFloor) || plan.manaReserveFloor < 0)) {
      return { ok: false, error: 'Invalid phasePlan.manaReserveFloor' };
    }
    if (plan.minPowerThreshold !== undefined && (!isFin(plan.minPowerThreshold) || plan.minPowerThreshold < 0)) {
      return { ok: false, error: 'Invalid phasePlan.minPowerThreshold' };
    }
  }
  if (!Array.isArray(value.comboSequences) || value.comboSequences.length > 20) {
    return { ok: false, error: 'Invalid comboSequences' };
  }
  for (const combo of value.comboSequences) {
    if (
      !isObj(combo) ||
      !isNonEmpty(combo.id, 96) ||
      !Array.isArray(combo.steps) ||
      combo.steps.length < 2 ||
      combo.steps.length > 5 ||
      !combo.steps.every((step) => isNonEmpty(step, 160)) ||
      !isFin(combo.maxGapSteps) ||
      combo.maxGapSteps < 0 ||
      combo.maxGapSteps > 10 ||
      !isFin(combo.scoreBonus) ||
      combo.scoreBonus < -4 ||
      combo.scoreBonus > 8
    ) {
      return { ok: false, error: 'Invalid comboSequences entry' };
    }
  }
  if (!isObj(value.cardSynergyWeights)) return { ok: false, error: 'Invalid cardSynergyWeights' };
  for (const [k, v] of Object.entries(value.cardSynergyWeights)) {
    if (!isNonEmpty(k, 160) || !isFin(v) || v < -5 || v > 5) {
      return { ok: false, error: `Invalid cardSynergyWeights entry: ${k}` };
    }
  }
  if (value.styleOverrides !== undefined) {
    const check = validateStyleOverrides(value.styleOverrides);
    if (!check.ok) return check;
  }
  return { ok: true, value: value as unknown as PairingPlaybookV1 };
}

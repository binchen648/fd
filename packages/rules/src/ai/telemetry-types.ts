import type { StrategyProfile } from './types';

export const TELEMETRY_SCHEMA_VERSION = 1 as const;
export const RULES_ENGINE_VERSION = '0.1.0' as const;
export const HEURISTIC_VERSION = 'heuristic-v1' as const;

export const MAX_HABIT_CARD_BIASES = 60;
export const MAX_HABIT_LOCATION_PREFS = 16;
export const MAX_HABIT_COMBOS = 20;
export const MAX_HABIT_PAIRINGS = 20;
export const MAX_TRACE_ROUNDS = 16;
export const MAX_TRACE_SAMPLES_PER_ROUND = 64;
export const MAX_TRACE_CANDIDATES_PER_SAMPLE = 24;

export type VpSourceKind =
  | 'battle_vp'
  | 'location_vp'
  | 'recon_vp'
  | 'competition_vp'
  | 'ability_vp'
  | 'event_vp'
  | 'other';

export interface PowerBreakdownRecord {
  battleIndex: number;
  round: number;
  battlefieldId: string;
  basePower: number;
  totalModifier: number;
  /** Difference between effectivePower and (basePower + totalModifier), e.g. doubling/clamping. */
  multiplierDelta: number;
  effectivePower: number;
  won: boolean;
  bySource: {
    situation: number;
    event: number;
    location: number;
    skill: number;
  };
  /** Semantic contributor labels/IDs only — never runtime instance UUIDs. */
  contributors: string[];
}

export interface BattleTriggerRecord {
  round: number;
  sourceKind: 'master_skill' | 'servant_skill' | 'command_seal' | 'card' | 'noble_phantasm' | 'other';
  sourceId: string;
  extraBattlesGranted: number;
  resultingVp: number;
}

export interface CanonicalAction {
  /** Semantic template key aligned with legalActions (no runtime instance UUIDs). */
  templateKey: string;
  actionType: string;
  defId?: string;
  abilityId?: string;
  locationId?: string;
  targetBucket?: string;
  manaCost?: number;
  isFaceDown?: boolean;
  isDraftAction?: boolean;
}

export interface CanonicalStep {
  seq: number;
  phase: string;
  templateKey: string;
  actionType: string;
  defId?: string;
  abilityId?: string;
  locationId?: string;
  manaSpent: number;
  isFaceDown?: boolean;
  targetBucket?: string;
  paramSummary?: Record<string, string | number>;
}

export interface DecisionSampleV1 {
  seq: number;
  round: number;
  phase: string;
  windowKind: 'main' | 'response' | 'target' | 'deploy' | 'move' | 'other';
  /** Flat numeric features strictly derived from AbilityPlayerView + public MatchClientState. */
  stateFeatures: Record<string, number>;
  /** Truncated/sampled legal candidates; always includes chosenKey and heuristicTopKey when legal. */
  legalCandidates: CanonicalAction[];
  /** Total non-draft legal actions before truncation. */
  totalLegalCount: number;
  chosenKey: string;
  chosenParamSummary?: Record<string, string | number>;
  heuristicTopKey?: string;
  heuristicScoreGap?: number;
  thinkTimeMs?: number;
  roundOutcome?: {
    vpDelta: number;
    survivedRound: boolean;
    rankAfterRound: number;
  };
}

/** Pre-truncation opportunity counts to prevent common cards from skewing preference fitting. */
export interface OpportunityCounts {
  offered: Record<string, number>;
  chosen: Record<string, number>;
}

export interface RoundLedgerV1 {
  round: number;
  vpStart: number;
  vpEnd: number;
  vpDelta: number;
  manaStart: number;
  manaEnd: number;
  survived: boolean;
  rankAfterRound: number;
  vpSources: Partial<Record<VpSourceKind, number>>;
  battlesCount: number;
  battlesWon: number;
  battleTriggers: BattleTriggerRecord[];
  powerBreakdowns: PowerBreakdownRecord[];
  actionSequence: CanonicalStep[];
  strategicDecisions: DecisionSampleV1[];
  opportunities: OpportunityCounts;
}

export type TelemetryMatchMode = 'offline_ai' | 'internal_test' | 'online_pvp' | 'online_ai' | 'online_mixed';

export interface PlayerMatchTraceV1 {
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION;
  traceId: string;
  rulesVersion: string;
  catalogHash: string;
  heuristicVersion: string;
  playerStyleId: string;
  mode: TelemetryMatchMode;
  masterId: string;
  servantId: string;
  /** True when recovered from a local save (allows downstream filtering of save-scumming). */
  resumedFromSave?: boolean;
  opponentSummary: {
    totalSeats: number;
    aiCount: number;
    opponents: Array<{ isAi: boolean; masterId?: string; servantId?: string; aiProfile?: string }>;
  };
  matchOutcome: {
    finished: boolean;
    finalRank: number;
    finalVp: number;
    vpGapToLeader: number;
    totalRounds: number;
    totalBattles: number;
    totalBattlesWon: number;
    peakPower: number;
    multiDayHighPowerRounds: number;
  };
  rounds: RoundLedgerV1[];
  createdAt: string;
}

export interface HabitComboPattern {
  /** Ordered semantic keys (e.g. ["activate_ability:waver.s1", "play_card:basic.preparation"]). */
  steps: [string, string];
  /** Bounded score bonus in [-2, 4]. */
  scoreBonus: number;
  /** Number of observations supporting this habit. */
  observations: number;
}

export interface PreferredPairingHabit {
  masterId: string;
  servantId: string;
  weight: number;
}

export interface PlayerHabitProfileV1 {
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION;
  profileId: string;
  sampleMatches: number;
  totalDecisions: number;
  styleWeights: Partial<StrategyProfile>;
  /** Bounded per-card/ability preference deltas in [-3, 3], capped at MAX_HABIT_CARD_BIASES. */
  cardPlayBias: Record<string, number>;
  /** Bounded per-location preference deltas in [-2, 2], capped at MAX_HABIT_LOCATION_PREFS. */
  locationPreference: Record<string, number>;
  /** High-frequency 2-step action habits, capped at MAX_HABIT_COMBOS. */
  comboHabits: HabitComboPattern[];
  /** Frequently played Master+Servant pairings, capped at MAX_HABIT_PAIRINGS. */
  preferredPairings: PreferredPairingHabit[];
  updatedAt: string;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

const STRATEGY_PROFILE_KEYS: ReadonlyArray<keyof StrategyProfile> = [
  'aggression',
  'manaConservation',
  'vpGreed',
  'leaderTargeting',
  'responseReadiness',
  'bluffFaceDown',
  'riskTolerance',
  'noiseLevel',
];

const VALID_MODES = new Set<string>(['offline_ai', 'internal_test', 'online_pvp', 'online_ai', 'online_mixed']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown, maxLen = 128): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function validateStyleOverrides(value: unknown): ValidationResult<Partial<StrategyProfile>> {
  if (!isPlainObject(value)) return { ok: false, error: 'styleOverrides must be an object' };
  const out: Partial<StrategyProfile> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!STRATEGY_PROFILE_KEYS.includes(key as keyof StrategyProfile)) {
      return { ok: false, error: `Unknown strategy profile key: ${key}` };
    }
    if (!isFiniteNumber(raw) || raw < 0 || raw > 2) {
      return { ok: false, error: `Invalid strategy weight for ${key}: must be finite in [0, 2]` };
    }
    out[key as keyof StrategyProfile] = raw;
  }
  return { ok: true, value: out };
}

export function validatePlayerHabitProfile(value: unknown): ValidationResult<PlayerHabitProfileV1> {
  if (!isPlainObject(value)) return { ok: false, error: 'habitProfile must be an object' };
  if (value.schemaVersion !== TELEMETRY_SCHEMA_VERSION) {
    return { ok: false, error: 'Unsupported habitProfile schemaVersion' };
  }
  if (!isNonEmptyString(value.profileId, 96)) {
    return { ok: false, error: 'Invalid habitProfile.profileId' };
  }
  if (!isFiniteNumber(value.sampleMatches) || value.sampleMatches < 0 || !Number.isInteger(value.sampleMatches)) {
    return { ok: false, error: 'Invalid habitProfile.sampleMatches' };
  }
  if (!isFiniteNumber(value.totalDecisions) || value.totalDecisions < 0 || !Number.isInteger(value.totalDecisions)) {
    return { ok: false, error: 'Invalid habitProfile.totalDecisions' };
  }
  const styleCheck = validateStyleOverrides(value.styleWeights ?? {});
  if (!styleCheck.ok) return styleCheck;

  if (!isPlainObject(value.cardPlayBias)) {
    return { ok: false, error: 'Invalid habitProfile.cardPlayBias' };
  }
  const cardEntries = Object.entries(value.cardPlayBias);
  if (cardEntries.length > MAX_HABIT_CARD_BIASES) {
    return { ok: false, error: `habitProfile.cardPlayBias exceeds max ${MAX_HABIT_CARD_BIASES}` };
  }
  const cardPlayBias: Record<string, number> = {};
  for (const [k, v] of cardEntries) {
    if (!isNonEmptyString(k, 160) || !isFiniteNumber(v) || v < -3 || v > 3) {
      return { ok: false, error: `Invalid cardPlayBias entry: ${k}` };
    }
    cardPlayBias[k] = v;
  }

  if (!isPlainObject(value.locationPreference)) {
    return { ok: false, error: 'Invalid habitProfile.locationPreference' };
  }
  const locEntries = Object.entries(value.locationPreference);
  if (locEntries.length > MAX_HABIT_LOCATION_PREFS) {
    return { ok: false, error: `habitProfile.locationPreference exceeds max ${MAX_HABIT_LOCATION_PREFS}` };
  }
  const locationPreference: Record<string, number> = {};
  for (const [k, v] of locEntries) {
    if (!isNonEmptyString(k, 80) || !isFiniteNumber(v) || v < -2 || v > 2) {
      return { ok: false, error: `Invalid locationPreference entry: ${k}` };
    }
    locationPreference[k] = v;
  }

  if (!Array.isArray(value.comboHabits) || value.comboHabits.length > MAX_HABIT_COMBOS) {
    return { ok: false, error: `Invalid habitProfile.comboHabits (max ${MAX_HABIT_COMBOS})` };
  }
  const comboHabits: HabitComboPattern[] = [];
  for (const item of value.comboHabits) {
    if (
      !isPlainObject(item) ||
      !Array.isArray(item.steps) ||
      item.steps.length !== 2 ||
      !isNonEmptyString(item.steps[0], 160) ||
      !isNonEmptyString(item.steps[1], 160) ||
      !isFiniteNumber(item.scoreBonus) ||
      item.scoreBonus < -2 ||
      item.scoreBonus > 4 ||
      !isFiniteNumber(item.observations) ||
      item.observations < 1 ||
      !Number.isInteger(item.observations)
    ) {
      return { ok: false, error: 'Invalid comboHabits entry' };
    }
    comboHabits.push({
      steps: [item.steps[0], item.steps[1]],
      scoreBonus: item.scoreBonus,
      observations: item.observations,
    });
  }

  if (!Array.isArray(value.preferredPairings) || value.preferredPairings.length > MAX_HABIT_PAIRINGS) {
    return { ok: false, error: `Invalid habitProfile.preferredPairings (max ${MAX_HABIT_PAIRINGS})` };
  }
  const preferredPairings: PreferredPairingHabit[] = [];
  for (const item of value.preferredPairings) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.masterId, 96) ||
      !isNonEmptyString(item.servantId, 96) ||
      !isFiniteNumber(item.weight) ||
      item.weight < 0 ||
      item.weight > 10
    ) {
      return { ok: false, error: 'Invalid preferredPairings entry' };
    }
    preferredPairings.push({
      masterId: item.masterId,
      servantId: item.servantId,
      weight: item.weight,
    });
  }

  if (!isNonEmptyString(value.updatedAt, 64)) {
    return { ok: false, error: 'Invalid habitProfile.updatedAt' };
  }

  return {
    ok: true,
    value: {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      profileId: value.profileId,
      sampleMatches: value.sampleMatches,
      totalDecisions: value.totalDecisions,
      styleWeights: styleCheck.value,
      cardPlayBias,
      locationPreference,
      comboHabits,
      preferredPairings,
      updatedAt: value.updatedAt,
    },
  };
}

// Closed wire shapes: only these keys may cross the telemetry boundary.
type Check = (value: unknown) => boolean;
const text: Check = v => isNonEmptyString(v, 256);
const flag: Check = v => typeof v === 'boolean';
const count: Check = v => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const optional = (check: Check): Check => v => v === undefined || check(v);
const list = (check: Check): Check => v => Array.isArray(v) && v.every(check);
const oneOf = (...values: string[]): Check => v => typeof v === 'string' && values.includes(v);
const shape = (fields: Record<string, Check>): Check => v =>
  isPlainObject(v) && Object.keys(v).every(k => Object.prototype.hasOwnProperty.call(fields, k)) &&
  Object.entries(fields).every(([k, check]) => check(v[k]));
const dictionary = (check: Check): Check => v => isPlainObject(v) &&
  Object.entries(v).every(([k,x]) => text(k) && !Object.prototype.hasOwnProperty.call(Object.prototype,k) && check(x));
const bucket: Check = v => typeof v === 'string' && (
  ['self','leader','rival_same_loc','rival_high_power','other_player','own_card','hidden_card','other_target'].includes(v)
  || /^(own_card|public_card|loc):[a-zA-Z0-9_.:-]{1,128}$/.test(v)
);
const params = optional(shape({
  selectedCount:optional(count), primaryTarget:optional(bucket), secondaryTarget:optional(bucket),
  terrainBid:optional(isFiniteNumber), variableTotal:optional(isFiniteNumber),
}));
const features = shape(Object.fromEntries([
  'round','phaseIdx','isPriority','selfMana','selfManaCap','selfVp','selfRank','vpGapToLeader',
  'selfCommandSpells','selfHandCount','selfDeckCount','selfPower','ownHandAttacks','ownHandAffordable',
  'ownSkillActive','ownAttackAreaCount','ownFaceDownAttackCount','activeOpponentCount','sameLocRivalCount',
  'powerGapSameLoc','maxOppPower','publicOppAttackCount','hasPendingDecision','hasResponseWindow',
  'regularPlayComplete','movementComplete',
].map(k => [k,optional(isFiniteNumber)])));
const actionFields = {
  templateKey:text, actionType:text, defId:optional(text), abilityId:optional(text),
  locationId:optional(text), targetBucket:optional(bucket), isFaceDown:optional(flag),
};
const decision = shape({
  seq:count, round:count, phase:text, windowKind:oneOf('main','response','target','deploy','move','other'),
  stateFeatures:features, totalLegalCount:count, chosenKey:text,
  legalCandidates:list(shape({...actionFields, manaCost:optional(isFiniteNumber), isDraftAction:optional(flag)})),
  chosenParamSummary:params, heuristicTopKey:optional(text), heuristicScoreGap:optional(isFiniteNumber),
  thinkTimeMs:optional(isFiniteNumber),
  roundOutcome:optional(shape({vpDelta:isFiniteNumber,survivedRound:flag,rankAfterRound:count})),
});
const ledger = shape({
  round:count, vpStart:isFiniteNumber, vpEnd:isFiniteNumber, vpDelta:isFiniteNumber,
  manaStart:isFiniteNumber, manaEnd:isFiniteNumber, survived:flag, rankAfterRound:count,
  vpSources:shape(Object.fromEntries(['battle_vp','location_vp','recon_vp','competition_vp','ability_vp','event_vp','other']
    .map(k => [k,optional(isFiniteNumber)]))),
  battlesCount:count, battlesWon:count, strategicDecisions:list(decision),
  opportunities:shape({offered:dictionary(count),chosen:dictionary(count)}),
  actionSequence:list(shape({...actionFields,seq:count,phase:text,manaSpent:isFiniteNumber,paramSummary:params})),
  battleTriggers:list(shape({round:count,sourceId:text,extraBattlesGranted:count,resultingVp:isFiniteNumber,
    sourceKind:oneOf('master_skill','servant_skill','command_seal','card','noble_phantasm','other')})),
  powerBreakdowns:list(shape({
    battleIndex:count,round:count,battlefieldId:text,basePower:isFiniteNumber,totalModifier:isFiniteNumber,
    multiplierDelta:isFiniteNumber,effectivePower:isFiniteNumber,won:flag,contributors:list(text),
    bySource:shape({situation:isFiniteNumber,event:isFiniteNumber,location:isFiniteNumber,skill:isFiniteNumber}),
  })),
});
const traceShape = shape({
  traceId:text,schemaVersion:count,rulesVersion:text,catalogHash:text,heuristicVersion:text,
  playerStyleId:text,mode:text,masterId:text,servantId:text,resumedFromSave:optional(flag),createdAt:text,
  opponentSummary:shape({totalSeats:count,aiCount:count,opponents:list(shape({
    isAi:flag,masterId:optional(text),servantId:optional(text),aiProfile:optional(text),
  }))}),
  matchOutcome:shape({finished:flag,finalRank:count,finalVp:isFiniteNumber,vpGapToLeader:isFiniteNumber,
    totalRounds:count,totalBattles:count,totalBattlesWon:count,peakPower:isFiniteNumber,multiDayHighPowerRounds:count}),
  rounds:list(ledger),
});

export function validatePlayerMatchTrace(value: unknown): ValidationResult<PlayerMatchTraceV1> {
  if (!isPlainObject(value)) return { ok: false, error: 'trace must be an object' };
  if (value.schemaVersion !== TELEMETRY_SCHEMA_VERSION) {
    return { ok: false, error: 'Unsupported trace schemaVersion' };
  }
  if (!isNonEmptyString(value.traceId, 96)) return { ok: false, error: 'Invalid traceId' };
  if (!isNonEmptyString(value.rulesVersion, 64)) return { ok: false, error: 'Invalid rulesVersion' };
  if (!isNonEmptyString(value.catalogHash, 128)) return { ok: false, error: 'Invalid catalogHash' };
  if (!isNonEmptyString(value.heuristicVersion, 64)) return { ok: false, error: 'Invalid heuristicVersion' };
  if (!isNonEmptyString(value.playerStyleId, 96)) return { ok: false, error: 'Invalid playerStyleId' };
  if (typeof value.mode !== 'string' || !VALID_MODES.has(value.mode)) {
    return { ok: false, error: 'Invalid mode' };
  }
  if (!isNonEmptyString(value.masterId, 96) || !isNonEmptyString(value.servantId, 96)) {
    return { ok: false, error: 'Invalid masterId or servantId' };
  }
  if (!isPlainObject(value.opponentSummary)) return { ok: false, error: 'Invalid opponentSummary' };
  if (
    !isFiniteNumber(value.opponentSummary.totalSeats) ||
    !isFiniteNumber(value.opponentSummary.aiCount) ||
    !Array.isArray(value.opponentSummary.opponents)
  ) {
    return { ok: false, error: 'Invalid opponentSummary fields' };
  }
  if (!isPlainObject(value.matchOutcome)) return { ok: false, error: 'Invalid matchOutcome' };
  const mo = value.matchOutcome;
  if (
    typeof mo.finished !== 'boolean' ||
    !isFiniteNumber(mo.finalRank) ||
    !isFiniteNumber(mo.finalVp) ||
    !isFiniteNumber(mo.vpGapToLeader) ||
    !isFiniteNumber(mo.totalRounds) ||
    !isFiniteNumber(mo.totalBattles) ||
    !isFiniteNumber(mo.totalBattlesWon) ||
    !isFiniteNumber(mo.peakPower) ||
    !isFiniteNumber(mo.multiDayHighPowerRounds)
  ) {
    return { ok: false, error: 'Invalid matchOutcome fields' };
  }
  if (!Array.isArray(value.rounds) || value.rounds.length > MAX_TRACE_ROUNDS) {
    return { ok: false, error: `Invalid rounds array (max ${MAX_TRACE_ROUNDS})` };
  }
  for (const round of value.rounds) {
    if (!isPlainObject(round) || !isFiniteNumber(round.round) || !isFiniteNumber(round.vpDelta)) {
      return { ok: false, error: 'Invalid round ledger entry' };
    }
    if (
      !Array.isArray(round.strategicDecisions) ||
      round.strategicDecisions.length > MAX_TRACE_SAMPLES_PER_ROUND
    ) {
      return { ok: false, error: 'Invalid round strategicDecisions' };
    }
    for (const sample of round.strategicDecisions) {
      if (
        !isPlainObject(sample) ||
        !isNonEmptyString(sample.chosenKey, 200) ||
        !Array.isArray(sample.legalCandidates) ||
        sample.legalCandidates.length > MAX_TRACE_CANDIDATES_PER_SAMPLE ||
        !isFiniteNumber(sample.totalLegalCount) ||
        !isPlainObject(sample.stateFeatures)
      ) {
        return { ok: false, error: 'Invalid decision sample' };
      }
      for (const featVal of Object.values(sample.stateFeatures)) {
        if (!isFiniteNumber(featVal)) return { ok: false, error: 'Non-finite stateFeature value' };
      }
    }
  }
  if (!isNonEmptyString(value.createdAt, 64)) return { ok: false, error: 'Invalid createdAt' };
  if (!traceShape(value)) return {ok:false,error:'Invalid or unexpected trace fields'};
  return { ok: true, value: value as unknown as PlayerMatchTraceV1 };
}

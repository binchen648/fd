import {
  MAX_HABIT_CARD_BIASES,
  MAX_HABIT_COMBOS,
  MAX_HABIT_LOCATION_PREFS,
  MAX_HABIT_PAIRINGS,
  TELEMETRY_SCHEMA_VERSION,
  type HabitComboPattern,
  type PlayerHabitProfileV1,
  type PlayerMatchTraceV1,
  type PreferredPairingHabit,
} from './telemetry-types';
import type { StrategyProfile } from './types';

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function blendValue(prev: number | undefined, next: number, alpha: number): number {
  if (prev === undefined || !Number.isFinite(prev)) return next;
  return prev * (1 - alpha) + next * alpha;
}

/**
 * Pure statistical fitter that derives a PlayerHabitProfileV1 from one or more PlayerMatchTraceV1.
 *
 * Uses pre-truncation offered vs chosen opportunity counts with Laplace smoothing + confidence decay
 * so frequently drawn basic cards do not drown out rarer "always play when available" habits.
 */
export function fitPlayerHabitProfile(
  traces: readonly PlayerMatchTraceV1[],
  previous?: PlayerHabitProfileV1,
  options?: { nowIso?: string; emaAlpha?: number },
): PlayerHabitProfileV1 {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const profileId = previous?.profileId ?? traces[0]?.playerStyleId ?? 'local-player';

  const offeredTotals = new Map<string, number>();
  const chosenTotals = new Map<string, number>();
  const locationOffered = new Map<string, number>();
  const locationChosen = new Map<string, number>();
  const bigramCounts = new Map<string, number>();
  const pairingCounts = new Map<string, { masterId: string; servantId: string; count: number; vpSum: number }>();

  let totalDecisions = 0;
  let attackPlays = 0;
  let faceDownPlays = 0;
  let responseOffered = 0;
  let responseAccepted = 0;
  let leaderTargets = 0;
  let totalTargetChoices = 0;
  let manaSpentSum = 0;
  let manaStartSum = 0;
  let passChoices = 0;
  let battleRounds = 0;
  let totalRounds = 0;

  for (const trace of traces) {
    const pairKey = `${trace.masterId}__${trace.servantId}`;
    const pairEntry = pairingCounts.get(pairKey) ?? {
      masterId: trace.masterId,
      servantId: trace.servantId,
      count: 0,
      vpSum: 0,
    };
    pairEntry.count += 1;
    pairEntry.vpSum += trace.matchOutcome.finalVp;
    pairingCounts.set(pairKey, pairEntry);

    for (const round of trace.rounds) {
      totalRounds += 1;
      manaStartSum += Math.max(0, round.manaStart);
      if (round.battlesCount > 0) battleRounds += 1;

      for (const [key, count] of Object.entries(round.opportunities.offered)) {
        if (!Number.isFinite(count) || count <= 0) continue;
        offeredTotals.set(key, (offeredTotals.get(key) ?? 0) + count);
        if (key.startsWith('deploy_player:') || key.startsWith('normal_move:')) {
          const loc = key.slice(key.indexOf(':') + 1);
          locationOffered.set(loc, (locationOffered.get(loc) ?? 0) + count);
        }
      }
      for (const [key, count] of Object.entries(round.opportunities.chosen)) {
        if (!Number.isFinite(count) || count <= 0) continue;
        chosenTotals.set(key, (chosenTotals.get(key) ?? 0) + count);
        if (key.startsWith('deploy_player:') || key.startsWith('normal_move:')) {
          const loc = key.slice(key.indexOf(':') + 1);
          locationChosen.set(loc, (locationChosen.get(loc) ?? 0) + count);
        }
      }

      const seq = round.actionSequence;
      for (let i = 0; i < seq.length; i++) {
        const step = seq[i]!;
        manaSpentSum += Math.max(0, step.manaSpent);
        if (step.actionType === 'play_card') {
          attackPlays += 1;
          if (step.isFaceDown) faceDownPlays += 1;
        }
        if (step.actionType === 'choose_target' && step.targetBucket) {
          totalTargetChoices += 1;
          if (step.targetBucket === 'leader') leaderTargets += 1;
        }
        if (i > 0) {
          const prevStep = seq[i - 1]!;
          if (prevStep.templateKey !== step.templateKey) {
            const bgKey = `${prevStep.templateKey}=>${step.templateKey}`;
            bigramCounts.set(bgKey, (bigramCounts.get(bgKey) ?? 0) + 1);
          }
        }
      }

      for (const sample of round.strategicDecisions) {
        totalDecisions += 1;
        if (sample.chosenKey === 'pass_turn') passChoices += 1;
        if (sample.windowKind === 'response') {
          responseOffered += 1;
          if (sample.chosenKey !== 'decline_this_window') responseAccepted += 1;
        }
      }
    }
  }

  // Compute global baseline selection rate across all offered actions
  let sumOffered = 0;
  let sumChosen = 0;
  for (const [k, off] of offeredTotals) {
    sumOffered += off;
    sumChosen += chosenTotals.get(k) ?? 0;
  }
  const baselineRate = sumOffered > 0 ? sumChosen / sumOffered : 0.25;

  // Laplace-smoothed card/ability preference bias with confidence decay
  const PRIOR_STRENGTH = 3;
  const CONFIDENCE_HALF_LIFE = 4;
  const rawCardBiases: Array<[string, number]> = [];
  for (const [key, offered] of offeredTotals) {
    if (
      !key.startsWith('play_card:') &&
      !key.startsWith('activate_ability:') &&
      !key.startsWith('resolve_response:')
    ) {
      continue;
    }
    const chosen = chosenTotals.get(key) ?? 0;
    const smoothedRate = (chosen + PRIOR_STRENGTH * baselineRate) / (offered + PRIOR_STRENGTH);
    const confidence = offered / (offered + CONFIDENCE_HALF_LIFE);
    const bias = clamp((smoothedRate - baselineRate) * 4.5 * confidence, -3, 3);
    if (Math.abs(bias) >= 0.05) {
      rawCardBiases.push([key, round3(bias)]);
    }
  }
  rawCardBiases.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || a[0].localeCompare(b[0]));

  const cardPlayBias: Record<string, number> = {};
  for (const [k, v] of rawCardBiases.slice(0, MAX_HABIT_CARD_BIASES)) {
    cardPlayBias[k] = v;
  }

  // Location preferences with Laplace smoothing
  let locOfferedSum = 0;
  let locChosenSum = 0;
  for (const [loc, off] of locationOffered) {
    locOfferedSum += off;
    locChosenSum += locationChosen.get(loc) ?? 0;
  }
  const locBaseline = locOfferedSum > 0 ? locChosenSum / locOfferedSum : 0.2;
  const rawLocPrefs: Array<[string, number]> = [];
  for (const [loc, offered] of locationOffered) {
    const chosen = locationChosen.get(loc) ?? 0;
    const rate = (chosen + 2 * locBaseline) / (offered + 2);
    const confidence = offered / (offered + 3);
    const pref = clamp((rate - locBaseline) * 3.0 * confidence, -2, 2);
    if (Math.abs(pref) >= 0.05) rawLocPrefs.push([loc, round3(pref)]);
  }
  rawLocPrefs.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || a[0].localeCompare(b[0]));
  const locationPreference: Record<string, number> = {};
  for (const [loc, pref] of rawLocPrefs.slice(0, MAX_HABIT_LOCATION_PREFS)) {
    locationPreference[loc] = pref;
  }

  // Frequent 2-step combo habits
  const comboHabits: HabitComboPattern[] = [...bigramCounts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_HABIT_COMBOS)
    .map(([bgKey, observations]) => {
      const idx = bgKey.indexOf('=>');
      const first = bgKey.slice(0, idx);
      const second = bgKey.slice(idx + 2);
      const scoreBonus = round3(clamp(0.4 + Math.log2(observations) * 0.45, 0.4, 2.5));
      return { steps: [first, second], scoreBonus, observations };
    });

  // Preferred Master+Servant pairings
  const preferredPairings: PreferredPairingHabit[] = [...pairingCounts.values()]
    .sort((a, b) => b.count - a.count || b.vpSum - a.vpSum)
    .slice(0, MAX_HABIT_PAIRINGS)
    .map((p) => ({
      masterId: p.masterId,
      servantId: p.servantId,
      weight: round3(clamp(1 + Math.log2(p.count + 1) * 1.2, 1, 10)),
    }));

  // 8-dimensional StrategyProfile inference (with conservative damping for low sample sizes)
  const sampleConfidence = clamp(traces.length / (traces.length + 3), 0, 1);
  const battleRate = totalRounds > 0 ? battleRounds / totalRounds : 0.4;
  const manaSpendRatio = manaStartSum > 0 ? clamp(manaSpentSum / manaStartSum, 0, 1.5) : 0.6;
  const faceDownRatio = attackPlays > 0 ? faceDownPlays / attackPlays : 0.2;
  const responseRate = responseOffered > 0 ? responseAccepted / responseOffered : 0.5;
  const leaderFocusRate = totalTargetChoices > 0 ? leaderTargets / totalTargetChoices : 0.35;
  const passRate = totalDecisions > 0 ? passChoices / totalDecisions : 0.2;

  const inferredStyle: Partial<StrategyProfile> = {
    aggression: round3(clamp(1 + (battleRate - 0.45) * 1.8 * sampleConfidence, 0.25, 1.9)),
    manaConservation: round3(clamp(1 + (0.65 - manaSpendRatio) * 1.5 * sampleConfidence, 0.25, 1.9)),
    vpGreed: round3(clamp(1 + (battleRate - 0.4) * 0.9 * sampleConfidence, 0.4, 1.8)),
    leaderTargeting: round3(clamp(1 + (leaderFocusRate - 0.35) * 1.8 * sampleConfidence, 0.3, 1.95)),
    responseReadiness: round3(clamp(1 + (responseRate - 0.5) * 1.4 * sampleConfidence, 0.3, 1.9)),
    bluffFaceDown: round3(clamp(0.45 + (faceDownRatio - 0.2) * 2.0 * sampleConfidence, 0.05, 1.8)),
    riskTolerance: round3(clamp(1 + (0.25 - passRate) * 1.2 * sampleConfidence, 0.3, 1.85)),
    noiseLevel: round3(clamp(0.16 * (1 - 0.5 * sampleConfidence), 0.02, 0.3)),
  };

  if (!previous) {
    return {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      profileId,
      sampleMatches: traces.length,
      totalDecisions,
      styleWeights: inferredStyle,
      cardPlayBias,
      locationPreference,
      comboHabits,
      preferredPairings,
      updatedAt: nowIso,
    };
  }

  // Incremental EMA merge with previous profile
  const alpha = clamp(options?.emaAlpha ?? traces.length / (previous.sampleMatches + traces.length), 0.1, 0.8);
  const mergedStyle: Partial<StrategyProfile> = {};
  for (const key of Object.keys(inferredStyle) as Array<keyof StrategyProfile>) {
    const nextVal = inferredStyle[key];
    if (nextVal !== undefined) {
      mergedStyle[key] = round3(clamp(blendValue(previous.styleWeights[key], nextVal, alpha), 0, 2));
    }
  }

  const mergedCardMap = new Map<string, number>(Object.entries(previous.cardPlayBias));
  for (const [k, v] of Object.entries(cardPlayBias)) {
    mergedCardMap.set(k, round3(clamp(blendValue(mergedCardMap.get(k), v, alpha), -3, 3)));
  }
  const mergedCards: Record<string, number> = {};
  for (const [k, v] of [...mergedCardMap.entries()]
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || a[0].localeCompare(b[0]))
    .slice(0, MAX_HABIT_CARD_BIASES)) {
    mergedCards[k] = v;
  }

  const mergedLocMap = new Map<string, number>(Object.entries(previous.locationPreference));
  for (const [k, v] of Object.entries(locationPreference)) {
    mergedLocMap.set(k, round3(clamp(blendValue(mergedLocMap.get(k), v, alpha), -2, 2)));
  }
  const mergedLocs: Record<string, number> = {};
  for (const [k, v] of [...mergedLocMap.entries()]
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || a[0].localeCompare(b[0]))
    .slice(0, MAX_HABIT_LOCATION_PREFS)) {
    mergedLocs[k] = v;
  }

  const mergedComboMap = new Map<string, HabitComboPattern>();
  for (const c of previous.comboHabits) {
    mergedComboMap.set(`${c.steps[0]}=>${c.steps[1]}`, { ...c });
  }
  for (const c of comboHabits) {
    const key = `${c.steps[0]}=>${c.steps[1]}`;
    const existing = mergedComboMap.get(key);
    if (existing) {
      const obs = existing.observations + c.observations;
      mergedComboMap.set(key, {
        steps: c.steps,
        observations: obs,
        scoreBonus: round3(clamp(0.4 + Math.log2(obs) * 0.45, 0.4, 2.5)),
      });
    } else {
      mergedComboMap.set(key, c);
    }
  }
  const mergedCombos = [...mergedComboMap.values()]
    .sort((a, b) => b.observations - a.observations)
    .slice(0, MAX_HABIT_COMBOS);

  const mergedPairMap = new Map<string, PreferredPairingHabit>();
  for (const p of previous.preferredPairings) {
    mergedPairMap.set(`${p.masterId}__${p.servantId}`, { ...p });
  }
  for (const p of preferredPairings) {
    const key = `${p.masterId}__${p.servantId}`;
    const existing = mergedPairMap.get(key);
    mergedPairMap.set(key, {
      masterId: p.masterId,
      servantId: p.servantId,
      weight: round3(clamp(blendValue(existing?.weight, p.weight, alpha), 0, 10)),
    });
  }
  const mergedPairs = [...mergedPairMap.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, MAX_HABIT_PAIRINGS);

  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    profileId,
    sampleMatches: previous.sampleMatches + traces.length,
    totalDecisions: previous.totalDecisions + totalDecisions,
    styleWeights: mergedStyle,
    cardPlayBias: mergedCards,
    locationPreference: mergedLocs,
    comboHabits: mergedCombos,
    preferredPairings: mergedPairs,
    updatedAt: nowIso,
  };
}

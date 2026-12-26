import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RULES_ENGINE_VERSION,
  fitPlayerHabitProfile,
  validatePlayerMatchTrace,
  type PairingPlaybookV1,
  type PlayerHabitProfileV1,
  type PlayerMatchTraceV1,
} from '../packages/rules/src/ai/index.ts';

export interface PairingAggregateStats {
  masterId: string;
  servantId: string;
  matches: number;
  avgVp: number;
  winRate: number;
  avgBattles: number;
  avgPeakPower: number;
  avgHighPowerRounds: number;
  candidatePlaybook: PairingPlaybookV1;
}

export interface StyleAggregateStats {
  playerStyleId: string;
  matches: number;
  avgVp: number;
  winRate: number;
  habitProfile: PlayerHabitProfileV1;
}

export interface TraceAnalysisReport {
  totalInput: number;
  validCount: number;
  skippedCount: number;
  pairings: PairingAggregateStats[];
  styles: StyleAggregateStats[];
}

export function parseTraceInput(rawText: string): { traces: PlayerMatchTraceV1[]; skipped: number } {
  const trimmed = rawText.trim();
  if (!trimmed) return { traces: [], skipped: 0 };

  const rawItems: unknown[] = [];
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { traces?: unknown };
      if (Array.isArray(parsed.traces)) {
        rawItems.push(...parsed.traces);
      } else {
        rawItems.push(parsed);
      }
    } catch {
      for (const line of trimmed.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          rawItems.push(JSON.parse(line));
        } catch {
          rawItems.push(null);
        }
      }
    }
  } else {
    for (const line of trimmed.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        rawItems.push(JSON.parse(line));
      } catch {
        rawItems.push(null);
      }
    }
  }

  const traces: PlayerMatchTraceV1[] = [];
  let skipped = 0;
  for (const item of rawItems) {
    const check = validatePlayerMatchTrace(item);
    if (check.ok) traces.push(check.value);
    else skipped += 1;
  }
  return { traces, skipped };
}

export function analyzePlayerTraces(
  traces: readonly PlayerMatchTraceV1[],
  options?: {
    includeResumed?: boolean;
    includeUnfinished?: boolean;
    rulesVersion?: string;
    minMatches?: number;
  },
): TraceAnalysisReport {
  const includeResumed = options?.includeResumed === true;
  const includeUnfinished = options?.includeUnfinished === true;
  const minMatches = Math.max(1, options?.minMatches ?? 1);

  const seen = new Set<string>();
  const eligible = traces.filter((t) => {
    if (!includeUnfinished && !t.matchOutcome.finished) return false;
    if (!includeResumed && t.resumedFromSave) return false;
    if (options?.rulesVersion && t.rulesVersion !== options.rulesVersion) return false;
    if (seen.has(t.traceId)) return false;
    seen.add(t.traceId);
    return true;
  });

  const byPairing = new Map<string, PlayerMatchTraceV1[]>();
  const byStyle = new Map<string, PlayerMatchTraceV1[]>();

  for (const t of eligible) {
    const pKey = `${t.masterId}__${t.servantId}`;
    const pList = byPairing.get(pKey) ?? [];
    pList.push(t);
    byPairing.set(pKey, pList);

    const sList = byStyle.get(t.playerStyleId) ?? [];
    sList.push(t);
    byStyle.set(t.playerStyleId, sList);
  }

  const pairings: PairingAggregateStats[] = [];
  for (const group of byPairing.values()) {
    if (group.length < minMatches) continue;
    const first = group[0]!;
    const n = group.length;
    const avgVp = group.reduce((s, t) => s + t.matchOutcome.finalVp, 0) / n;
    const winRate = group.filter((t) => t.matchOutcome.finalRank === 1).length / n;
    const avgBattles = group.reduce((s, t) => s + t.matchOutcome.totalBattles, 0) / n;
    const avgPeakPower = group.reduce((s, t) => s + t.matchOutcome.peakPower, 0) / n;
    const avgHighPowerRounds = group.reduce((s, t) => s + t.matchOutcome.multiDayHighPowerRounds, 0) / n;

    const fitted = fitPlayerHabitProfile(group);
    const preferredLocs = Object.entries(fitted.locationPreference)
      .filter(([, v]) => v > 0.25)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([k]) => k);

    const candidatePlaybook: PairingPlaybookV1 = {
      playbookId: `${first.masterId}__${first.servantId}__draft_v1`,
      rulesVersion: first.rulesVersion || RULES_ENGINE_VERSION,
      masterId: first.masterId,
      servantId: first.servantId,
      enabled: false,
      pickWeight: Math.min(10, Math.max(1, Math.round((avgVp / 10 + winRate * 4) * 10) / 10)),
      sourceStats: {
        sampleMatches: n,
        validationMatches: 0,
        avgVp: Math.round(avgVp * 100) / 100,
        avgBattlesPerMatch: Math.round(avgBattles * 100) / 100,
        winRate: Math.round(winRate * 1000) / 1000,
        vpGainVsBaseline: 0,
      },
      coreThesis: `Auto-distilled from ${n} player matches (avgVP=${avgVp.toFixed(1)}, winRate=${(winRate * 100).toFixed(1)}%).`,
      phasePlan: [
        {
          rounds: [1, 4],
          intent: 'setup_and_mana',
          ...(preferredLocs.length ? { preferredLocations: preferredLocs } : {}),
        },
        {
          rounds: [5, 11],
          intent: avgBattles >= 5 ? 'multi_battle_burst' : 'tempo_control',
          ...(preferredLocs.length ? { preferredLocations: preferredLocs } : {}),
        },
      ],
      comboSequences: fitted.comboHabits.slice(0, 5).map((c, idx) => ({
        id: `combo-${idx + 1}`,
        steps: c.steps,
        maxGapSteps: 2,
        scoreBonus: c.scoreBonus,
      })),
      cardSynergyWeights: fitted.cardPlayBias,
      styleOverrides: fitted.styleWeights,
    };

    pairings.push({
      masterId: first.masterId,
      servantId: first.servantId,
      matches: n,
      avgVp: Math.round(avgVp * 100) / 100,
      winRate: Math.round(winRate * 1000) / 1000,
      avgBattles: Math.round(avgBattles * 100) / 100,
      avgPeakPower: Math.round(avgPeakPower * 100) / 100,
      avgHighPowerRounds: Math.round(avgHighPowerRounds * 100) / 100,
      candidatePlaybook,
    });
  }
  pairings.sort((a, b) => b.avgVp - a.avgVp || b.winRate - a.winRate);

  const styles: StyleAggregateStats[] = [];
  for (const [playerStyleId, group] of byStyle.entries()) {
    if (group.length < minMatches) continue;
    const n = group.length;
    const avgVp = group.reduce((s, t) => s + t.matchOutcome.finalVp, 0) / n;
    const winRate = group.filter((t) => t.matchOutcome.finalRank === 1).length / n;
    styles.push({
      playerStyleId,
      matches: n,
      avgVp: Math.round(avgVp * 100) / 100,
      winRate: Math.round(winRate * 1000) / 1000,
      habitProfile: fitPlayerHabitProfile(group),
    });
  }
  styles.sort((a, b) => b.matches - a.matches || b.avgVp - a.avgVp);

  return {
    totalInput: traces.length,
    validCount: eligible.length,
    skippedCount: traces.length - eligible.length,
    pairings,
    styles,
  };
}

function main(): void {
  const args = process.argv.slice(2);
  const inputIdx = args.indexOf('--input');
  if (inputIdx < 0 || !args[inputIdx + 1]) {
    console.error('Usage: npx tsx scripts/analyze-player-traces.ts --input <file.jsonl|.fdtrace.json> [--out-dir <dir>] [--min-matches 1]');
    process.exitCode = 2;
    return;
  }
  const inputPath = resolve(process.cwd(), args[inputIdx + 1]!);
  const outIdx = args.indexOf('--out-dir');
  const outDir = outIdx >= 0 && args[outIdx + 1] ? resolve(process.cwd(), args[outIdx + 1]!) : undefined;
  const minIdx = args.indexOf('--min-matches');
  const minMatches = minIdx >= 0 ? Number(args[minIdx + 1]) : 1;

  const raw = readFileSync(inputPath, 'utf8');
  const parsed = parseTraceInput(raw);
  const report = analyzePlayerTraces(parsed.traces, {
    includeResumed: args.includes('--include-resumed'),
    minMatches: Number.isFinite(minMatches) ? minMatches : 1,
  });

  console.log(
    JSON.stringify(
      {
        parsedTraces: parsed.traces.length,
        malformedSkipped: parsed.skipped,
        eligibleTraces: report.validCount,
        pairings: report.pairings.map((p) => ({
          pairing: `${p.masterId} + ${p.servantId}`,
          matches: p.matches,
          avgVp: p.avgVp,
          winRate: p.winRate,
          avgBattles: p.avgBattles,
          avgPeakPower: p.avgPeakPower,
        })),
        styles: report.styles.map((s) => ({
          playerStyleId: s.playerStyleId,
          matches: s.matches,
          avgVp: s.avgVp,
          winRate: s.winRate,
        })),
      },
      null,
      2,
    ),
  );

  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    for (const s of report.styles) {
      writeFileSync(
        resolve(outDir, `persona-${s.playerStyleId}.json`),
        JSON.stringify(s.habitProfile, null, 2),
        'utf8',
      );
    }
    for (const p of report.pairings) {
      writeFileSync(
        resolve(outDir, `playbook-${p.candidatePlaybook.playbookId}.json`),
        JSON.stringify(p.candidatePlaybook, null, 2),
        'utf8',
      );
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}

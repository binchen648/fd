import {
  HEURISTIC_VERSION,
  RULES_ENGINE_VERSION,
  TELEMETRY_SCHEMA_VERSION,
  canonicalizeCommand,
  extractCompactStateFeatures,
  extractPowerBreakdown,
  extractVpSourcesFromBattles,
  isDraftOnlyAction,
  sampleLegalCandidates,
  truncateTraceFromRound,
  validatePlayerMatchTrace,
  type DecisionSampleV1,
  type PlayerMatchTraceV1,
  type RoundLedgerV1,
  type TelemetryCommand,
  type TelemetryMatchMode,
} from '@fd/rules/ai';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import type { TelemetryDraftRecord } from './telemetry-storage';

const MAX_THINK_TIME_MS = 120_000;
const HIGH_POWER_THRESHOLD = 10;

export type LocalTelemetryEvent =
  | { kind: 'draft'; draft: TelemetryDraftRecord }
  | { kind: 'completed'; draftKey: string; trace: PlayerMatchTraceV1 };

export interface LocalTraceRecorderConfig {
  enabled: boolean;
  roomId: string;
  playerStyleId: string;
  mode?: TelemetryMatchMode;
  traceId?: string;
}

export interface CapturedPreCommandState {
  round: number;
  phase: string;
  playerId: string;
  vp: number;
  mana: number;
  battleCount: number;
  command: TelemetryCommand;
  capturedAtMs: number;
  projection: MatchRoomProjection;
}

function createTraceId(roomId: string, nowMs: number): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `trace-${crypto.randomUUID()}`;
    }
  } catch {
    // Fallback below
  }
  return `trace-${roomId}-${nowMs.toString(36)}-${Math.floor(Math.random() * 0xffff).toString(16)}`;
}

function classifyWindowKind(projection: MatchRoomProjection, commandType: string): DecisionSampleV1['windowKind'] {
  const view = projection.match?.view;
  if (view?.pendingDecision || commandType === 'choose_target') return 'target';
  if (view?.responseWindow || commandType === 'resolve_response' || commandType === 'decline_this_window') {
    return 'response';
  }
  if (commandType === 'deploy_player') return 'deploy';
  if (commandType === 'normal_move' || commandType === 'skip_normal_move') return 'move';
  if (view?.phase === 'action') return 'main';
  return 'other';
}

function computeRank(projection: MatchRoomProjection, playerId: string): number {
  const players = projection.match?.view.players ?? [];
  const self = players.find((p) => p.id === playerId);
  if (!self) return 0;
  return (
    1 +
    players.filter(
      (p) =>
        p.id !== playerId &&
        !p.eliminated &&
        !p.effectDefeated &&
        (p.vp > self.vp || (p.vp === self.vp && p.seat < self.seat)),
    ).length
  );
}

/**
 * Pure Worker-safe sidecar recorder for local offline rooms.
 * - Never accesses window, localStorage, document, or fetch.
 * - Records ONLY the human player seat.
 * - Strictly captures restricted view BEFORE command execution and commits ONLY after result.ok === true.
 * - All public entrypoints are wrapped in try/catch so telemetry can never disrupt gameplay.
 */
export class LocalTraceRecorder {
  private readonly enabled: boolean;
  private readonly roomId: string;
  private readonly playerStyleId: string;
  private readonly mode: TelemetryMatchMode;
  private traceId: string;
  private catalogHash = 'unknown';
  private masterId = 'unknown_master';
  private servantId = 'unknown_servant';
  private resumedFromSave = false;
  private seq = 0;
  private lastPromptMs: number | null = null;
  private lastRecordedBattleCount = 0;
  private finalized = false;
  private rounds = new Map<number, RoundLedgerV1>();
  private opponents: PlayerMatchTraceV1['opponentSummary'] = {
    totalSeats: 7,
    aiCount: 6,
    opponents: [],
  };
  private pendingEvents: LocalTelemetryEvent[] = [];

  constructor(config: LocalTraceRecorderConfig, nowMs = Date.now()) {
    this.enabled = config.enabled;
    this.roomId = config.roomId;
    this.playerStyleId = config.playerStyleId || 'local-anon';
    this.mode = config.mode ?? 'offline_ai';
    this.traceId = config.traceId ?? createTraceId(config.roomId, nowMs);
  }

  // Only a successful choice by this local human can supply an unrevealed identity.
  recordOwnDraftPick(servantId: string): void {
    if (this.enabled && !this.finalized) this.servantId = servantId;
  }

  get currentTraceId(): string {
    return this.traceId;
  }

  get isResumedFromSave(): boolean {
    return this.resumedFromSave;
  }

  drainEvents(): LocalTelemetryEvent[] {
    if (this.pendingEvents.length === 0) return [];
    const out = this.pendingEvents;
    this.pendingEvents = [];
    return out;
  }

  /**
   * Restores recorder state from a saved draft when resuming an offline room.
   * If currentRound/seq rolled back (SL), truncates rounds >= currentRound via truncateTraceFromRound
   * and marks resumedFromSave = true.
   */
  restoreFromDraft(
    draft: TelemetryDraftRecord | null | undefined,
    currentProjection: MatchRoomProjection,
    reconnect = false,
  ): void {
    if (!this.enabled) return;
    this.resumedFromSave = !reconnect || draft?.resumedFromSave === true;
    if (!draft || draft.trace.playerStyleId !== this.playerStyleId ||
        draft.trace.mode !== this.mode || draft.draftKey !== this.roomId ||
        draft.traceId !== draft.trace.traceId) return;
    try {
      const currentRound = currentProjection.match?.round ?? 1;
      const rolledBack = !reconnect && currentRound <= draft.lastRound;
      const baseTrace = rolledBack
        ? truncateTraceFromRound(draft.trace, currentRound)
        : draft.trace;

      this.traceId = baseTrace.traceId;
      this.catalogHash = baseTrace.catalogHash;
      this.masterId = baseTrace.masterId;
      this.servantId = baseTrace.servantId;
      this.opponents = structuredClone(baseTrace.opponentSummary);
      this.rounds.clear();
      let maxSeq = 0;
      let historyCursor = 0;
      for (const r of baseTrace.rounds) {
        this.rounds.set(r.round, structuredClone(r));
        // The projection includes battles in which this seat never participated.
        for (const battle of r.powerBreakdowns) {
          historyCursor = Math.max(historyCursor, battle.battleIndex + 1);
        }
        for (const step of r.actionSequence) {
          if (step.seq > maxSeq) maxSeq = step.seq;
        }
        for (const sample of r.strategicDecisions) {
          if (sample.seq > maxSeq) maxSeq = sample.seq;
        }
      }
      this.seq = maxSeq;
      this.lastRecordedBattleCount = Math.min(
        historyCursor,
        currentProjection.match?.battleBreakdowns.length ?? historyCursor,
      );
      this.syncMetadataFromProjection(currentProjection);
    } catch {
      // Never block room restore
    }
  }

  /**
   * Call BEFORE executing a human command in LocalRoomRuntime.
   */
  captureBeforeCommand(
    projection: MatchRoomProjection,
    command: TelemetryCommand,
    nowMs = Date.now(),
  ): CapturedPreCommandState | null {
    if (!this.enabled || this.finalized || !projection.match) return null;
    try {
      const match = projection.match;
      const playerId = match.humanPlayerId;
      const self = match.view.players.find((p) => p.id === playerId);
      if (!self) return null;
      this.syncMetadataFromProjection(projection);
      this.ensureRoundLedger(match.round, self.vp, self.mana);
      return {
        round: match.round,
        phase: match.phase,
        playerId,
        vp: self.vp,
        mana: self.mana,
        battleCount: match.battleBreakdowns.length,
        command,
        capturedAtMs: nowMs,
        projection,
      };
    } catch {
      return null;
    }
  }

  /**
   * Call ONLY AFTER result.ok === true for the human command.
   */
  commitAfterCommand(
    before: CapturedPreCommandState | null,
    afterProjection: MatchRoomProjection,
    nowMs = Date.now(),
  ): void {
    if (!this.enabled || this.finalized || !before || !before.projection.match) return;
    try {
      const beforeMatch = before.projection.match;
      const beforeView = beforeMatch.view;
      const playerId = before.playerId;

      // Ignore draft-only staging/cancel commands
      if (isDraftOnlyAction(before.command)) {
        this.lastPromptMs = nowMs;
        return;
      }

      const ledger = this.ensureRoundLedger(before.round, before.vp, before.mana);
      const { action: chosenAction, paramSummary } = canonicalizeCommand(
        before.command,
        beforeView,
        playerId,
      );

      const canPassTurn =
        before.command.type === 'pass_turn' ||
        (beforeView.phase === 'action' &&
          beforeView.actionTurn !== undefined &&
          beforeView.actionTurn.movement !== 'pending' &&
          beforeView.actionTurn.regularPlay === 'complete');
      const sampled = sampleLegalCandidates(
        beforeView.legalActions,
        beforeView,
        playerId,
        chosenAction.templateKey,
        { includePassTurn: canPassTurn },
      );

      // Accumulate pre-truncation opportunity counts
      for (const [key, count] of Object.entries(sampled.opportunitiesOffered)) {
        ledger.opportunities.offered[key] = (ledger.opportunities.offered[key] ?? 0) + count;
      }
      ledger.opportunities.chosen[chosenAction.templateKey] =
        (ledger.opportunities.chosen[chosenAction.templateKey] ?? 0) + 1;

      this.seq += 1;
      const afterSelf = afterProjection.match?.view.players.find((p) => p.id === playerId);
      const manaSpent = Math.max(0, before.mana - (afterSelf?.mana ?? before.mana));

      ledger.actionSequence.push({
        seq: this.seq,
        phase: before.phase,
        templateKey: chosenAction.templateKey,
        actionType: chosenAction.actionType,
        ...(chosenAction.defId ? { defId: chosenAction.defId } : {}),
        ...(chosenAction.abilityId ? { abilityId: chosenAction.abilityId } : {}),
        ...(chosenAction.locationId ? { locationId: chosenAction.locationId } : {}),
        manaSpent,
        ...(chosenAction.isFaceDown !== undefined ? { isFaceDown: chosenAction.isFaceDown } : {}),
        ...(chosenAction.targetBucket ? { targetBucket: chosenAction.targetBucket } : {}),
        ...(paramSummary ? { paramSummary } : {}),
      });

      // Only store DecisionSampleV1 when there was a genuine choice (totalLegalCount > 1)
      if (sampled.totalLegalCount > 1) {
        const rawThink = this.lastPromptMs !== null ? nowMs - this.lastPromptMs : 0;
        const thinkTimeMs = Math.max(0, Math.min(MAX_THINK_TIME_MS, Math.round(rawThink)));
        const stateFeatures = extractCompactStateFeatures(beforeView, beforeMatch, playerId);
        ledger.strategicDecisions.push({
          seq: this.seq,
          round: before.round,
          phase: before.phase,
          windowKind: classifyWindowKind(before.projection, before.command.type),
          stateFeatures,
          legalCandidates: sampled.candidates,
          totalLegalCount: sampled.totalLegalCount,
          chosenKey: chosenAction.templateKey,
          ...(paramSummary ? { chosenParamSummary: paramSummary } : {}),
          thinkTimeMs,
        });
      }

      this.lastPromptMs = nowMs;
      this.observeProjection(afterProjection, nowMs, before.round);
    } catch {
      // Never disrupt gameplay
    }
  }

  /**
   * Observes post-command or post-AI projections to settle round ledgers, battles,
   * emit draft checkpoints on round advance, and finalize the trace on match end.
   */
  observeProjection(
    projection: MatchRoomProjection,
    nowMs = Date.now(),
    previousRound?: number,
  ): void {
    if (!this.enabled || this.finalized || !projection.match) return;
    try {
      const match = projection.match;
      const playerId = match.humanPlayerId;
      const self = match.view.players.find((p) => p.id === playerId);
      if (!self) return;

      this.syncMetadataFromProjection(projection);

      // Attribute any newly settled battles since last observation
      const battles = match.battleBreakdowns;
      if (battles.length > this.lastRecordedBattleCount) {
        const newBattles = battles.slice(this.lastRecordedBattleCount);
        const targetRound = previousRound ?? match.round;
        const roundLedger = this.ensureRoundLedger(targetRound, self.vp, self.mana);
        for (let i = 0; i < newBattles.length; i++) {
          const battle = newBattles[i]!;
          const pb = extractPowerBreakdown(
            battle,
            playerId,
            targetRound,
            this.lastRecordedBattleCount + i,
          );
          if (pb) {
            roundLedger.powerBreakdowns.push(pb);
            roundLedger.battlesCount += 1;
            if (pb.won) roundLedger.battlesWon += 1;
          }
        }
        this.lastRecordedBattleCount = battles.length;
      }

      const activeLedger = this.ensureRoundLedger(match.round, self.vp, self.mana);
      activeLedger.vpEnd = self.vp;
      activeLedger.vpDelta = activeLedger.vpEnd - activeLedger.vpStart;
      activeLedger.manaEnd = self.mana;
      activeLedger.survived = !self.eliminated && !self.effectDefeated;
      activeLedger.rankAfterRound = computeRank(projection, playerId);

      // If round advanced, backfill previous round outcome and emit draft checkpoint
      if (previousRound !== undefined && match.round > previousRound) {
        this.backfillRoundOutcome(previousRound, projection, playerId);
        this.emitDraftEvent(nowMs);
      }

      // If match finished, finalize & emit completed trace
      if (match.outcome) {
        this.backfillRoundOutcome(match.round, projection, playerId);
        this.finalizeMatch(projection, nowMs);
      }
    } catch {
      // Never disrupt gameplay
    }
  }

  /**
   * Explicitly emits a draft snapshot (e.g. when local save is triggered).
   */
  emitDraftSnapshot(nowMs = Date.now()): TelemetryDraftRecord | null {
    if (!this.enabled || this.finalized || this.rounds.size === 0) return null;
    try {
      const draft = this.buildDraftRecord(nowMs);
      this.pendingEvents.push({ kind: 'draft', draft });
      return draft;
    } catch {
      return null;
    }
  }

  private emitDraftEvent(nowMs: number): void {
    const draft = this.buildDraftRecord(nowMs);
    this.pendingEvents.push({ kind: 'draft', draft });
  }

  private buildDraftRecord(nowMs: number): TelemetryDraftRecord {
    const sortedRounds = [...this.rounds.values()].sort((a, b) => a.round - b.round);
    const lastRound = sortedRounds[sortedRounds.length - 1]?.round ?? 1;
    const trace = this.buildTraceEnvelope(false, sortedRounds, nowMs);
    return {
      draftKey: this.roomId,
      traceId: this.traceId,
      lastRound,
      lastSeq: this.seq,
      resumedFromSave: this.resumedFromSave,
      updatedAt: nowMs,
      trace,
    };
  }

  private finalizeMatch(projection: MatchRoomProjection, nowMs: number): void {
    if (this.finalized || !projection.match) return;
    const match = projection.match;
    const playerId = match.humanPlayerId;
    const sortedRounds = [...this.rounds.values()].sort((a, b) => a.round - b.round);

    // Fill final outcome fields from authoritative matchView
    const self = match.view.players.find((p) => p.id === playerId);
    const finalRankRow = match.finalRanking.find((r) => r.playerId === playerId);
    const maxVp = Math.max(
      self?.vp ?? 0,
      ...match.view.players.map((p) => p.vp),
    );
    const finalVp = finalRankRow?.vp ?? self?.vp ?? 0;
    const finalRank = finalRankRow?.rank ?? computeRank(projection, playerId);

    const trace = this.buildTraceEnvelope(true, sortedRounds, nowMs, {
      finalRank,
      finalVp,
      vpGapToLeader: finalVp - maxVp,
    });

    const check = validatePlayerMatchTrace(trace);
    this.finalized = true;
    if (check.ok) {
      this.pendingEvents.push({
        kind: 'completed',
        draftKey: this.roomId,
        trace: check.value,
      });
    }
  }

  private buildTraceEnvelope(
    finished: boolean,
    sortedRounds: RoundLedgerV1[],
    nowMs: number,
    outcomeOverrides?: { finalRank: number; finalVp: number; vpGapToLeader: number },
  ): PlayerMatchTraceV1 {
    let totalBattles = 0;
    let totalBattlesWon = 0;
    let peakPower = 0;
    let multiDayHighPowerRounds = 0;

    for (const r of sortedRounds) {
      totalBattles += r.battlesCount;
      totalBattlesWon += r.battlesWon;
      let roundPeak = 0;
      for (const pb of r.powerBreakdowns) {
        if (pb.effectivePower > roundPeak) roundPeak = pb.effectivePower;
      }
      if (roundPeak > peakPower) peakPower = roundPeak;
      if (roundPeak >= HIGH_POWER_THRESHOLD) multiDayHighPowerRounds += 1;
    }

    const last = sortedRounds[sortedRounds.length - 1];
    return {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      traceId: this.traceId,
      rulesVersion: RULES_ENGINE_VERSION,
      catalogHash: this.catalogHash,
      heuristicVersion: HEURISTIC_VERSION,
      playerStyleId: this.playerStyleId,
      mode: this.mode,
      masterId: this.masterId,
      servantId: this.servantId,
      ...(this.resumedFromSave ? { resumedFromSave: true } : {}),
      opponentSummary: structuredClone(this.opponents),
      matchOutcome: {
        finished,
        finalRank: outcomeOverrides?.finalRank ?? last?.rankAfterRound ?? 0,
        finalVp: outcomeOverrides?.finalVp ?? last?.vpEnd ?? 0,
        vpGapToLeader: outcomeOverrides?.vpGapToLeader ?? 0,
        totalRounds: sortedRounds.length,
        totalBattles,
        totalBattlesWon,
        peakPower,
        multiDayHighPowerRounds,
      },
      rounds: structuredClone(sortedRounds),
      createdAt: new Date(nowMs).toISOString(),
    };
  }

  private backfillRoundOutcome(roundNum: number, projection: MatchRoomProjection, playerId: string): void {
    const ledger = this.rounds.get(roundNum);
    const match = projection.match;
    if (!ledger || !match) return;
    const self = match.view.players.find((p) => p.id === playerId);
    if (!self) return;

    ledger.vpEnd = self.vp;
    ledger.vpDelta = ledger.vpEnd - ledger.vpStart;
    ledger.manaEnd = self.mana;
    ledger.survived = !self.eliminated && !self.effectDefeated;
    ledger.rankAfterRound = computeRank(projection, playerId);

    const roundBattles = ledger.powerBreakdowns.flatMap(({battleIndex}) => {
      const result = match.battleBreakdowns[battleIndex];
      return result ? [result] : [];
    });
    ledger.vpSources = extractVpSourcesFromBattles(roundBattles, playerId, ledger.vpDelta);

    for (const sample of ledger.strategicDecisions) {
      sample.roundOutcome = {
        vpDelta: ledger.vpDelta,
        survivedRound: ledger.survived,
        rankAfterRound: ledger.rankAfterRound,
      };
    }
  }

  private ensureRoundLedger(round: number, vpStart: number, manaStart: number): RoundLedgerV1 {
    const existing = this.rounds.get(round);
    if (existing) return existing;
    const created: RoundLedgerV1 = {
      round,
      vpStart,
      vpEnd: vpStart,
      vpDelta: 0,
      manaStart,
      manaEnd: manaStart,
      survived: true,
      rankAfterRound: 0,
      vpSources: {},
      battlesCount: 0,
      battlesWon: 0,
      battleTriggers: [],
      powerBreakdowns: [],
      actionSequence: [],
      strategicDecisions: [],
      opportunities: { offered: {}, chosen: {} },
    };
    this.rounds.set(round, created);
    return created;
  }

  private syncMetadataFromProjection(projection: MatchRoomProjection): void {
    const match = projection.match;
    if (!match) return;
    if (match.contentPack?.definitionHash) {
      this.catalogHash = match.contentPack.definitionHash;
    }
    const playerId = match.humanPlayerId;
    const self = match.view.players.find((p) => p.id === playerId);
    if (self?.masterCardId) this.masterId = self.masterCardId;
    const ownServantId = (self?.servantPackage as { id?: string } | undefined)?.id;
    if (ownServantId && this.servantId === 'unknown_servant') this.servantId = ownServantId;

    const aiSeats = projection.seats.filter((s) => s.controller === 'ai');
    this.opponents = {
      totalSeats: projection.seats.length,
      aiCount: aiSeats.length,
      opponents: projection.seats
        .filter((s) => s.playerId !== playerId)
        .map((s) => {
          const vp = match.view.players.find((p) => p.id === s.playerId);
          return {
            isAi: s.controller === 'ai',
            ...(vp?.masterCardId ? { masterId: vp.masterCardId } : {}),
            ...(s.aiConfig?.difficulty ? { aiProfile: s.aiConfig.difficulty } : {}),
          };
        }),
    };
  }
}

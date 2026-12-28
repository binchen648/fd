import {
  validatePlayerHabitProfile,
  type AiSeatConfig,
  type PlayerHabitProfileV1,
  type TelemetryMatchMode,
} from '@fd/rules/ai';
import {
  applyMatchRoomLobbyCommand,
  createMatchRoom,
  restoreMatchRoom,
  validateRoomAiSeatConfig,
  type MatchRoom,
  type MatchRoomConfig,
  type MatchRoomProjection,
  type MatchRoomSnapshot,
} from '@fd/rules/match-room';
import type { ClientRoomMessage } from '@fd/rules/match-room-protocol';
import {
  LocalTraceRecorder,
  type LocalTelemetryEvent,
} from './local-trace-recorder';
import type { RoomAiCue } from './room-session';
import type { TelemetryDraftRecord } from './telemetry-storage';

export const MAX_CONSECUTIVE_AI_NOOPS = 3;
export const MAX_BATCH_STEPS = 32;
export const AI_BATCH_BUDGET_MS = 120;

export type LocalAiBatchBoundary =
  | 'confirmed'
  | 'phase_or_round'
  | 'max_steps'
  | 'time_budget'
  | 'paused'
  | 'error';

const AI_PUBLIC_LABELS: Record<string, string> = {
  deploy_player: '部署',
  normal_move: '移动',
  skip_normal_move: '留在原地',
  stage_attack_card: '准备出牌',
  confirm_staged_attack: '已提交出牌',
  play_card: '已提交出牌',
  pass_turn: '结束行动',
};

export interface LocalRoomTelemetryOptions {
  enabled: boolean;
  playerStyleId: string;
  mode?: TelemetryMatchMode;
}

export interface LocalRoomTelemetryRestoreOptions extends LocalRoomTelemetryOptions {
  draft?: TelemetryDraftRecord | null;
}

export interface LocalRoomCreateOptions {
  roomId: string;
  roomName: string;
  seed: number;
  hostClientId: string;
  hostName: string;
  eventPoolId?: string;
  soloAiDifficulty?: AiSeatConfig['difficulty'];
  soloAiHabitProfile?: PlayerHabitProfileV1;
  telemetry?: LocalRoomTelemetryOptions;
}

export interface LocalAiStepOutcome {
  acted: boolean;
  stopped: boolean;
  error: boolean;
  circuitBroken: boolean;
  actionType?: string;
  playerId?: string;
  cue: RoomAiCue | null;
  projection: MatchRoomProjection;
  version: number;
}

export interface LocalAiBatchOutcome {
  acted: boolean;
  stopped: boolean;
  error: boolean;
  circuitBroken: boolean;
  boundary: LocalAiBatchBoundary;
  steps: number;
  actionType?: string;
  playerId?: string;
  cue: RoomAiCue | null;
  cues: RoomAiCue[];
  projection: MatchRoomProjection;
  version: number;
}

export type LocalRuntimeDispatchResult =
  | {
      kind: 'projection';
      requestId?: string;
      roomId: string;
      version: number;
      projection: MatchRoomProjection;
    }
  | {
      kind: 'room_event';
      roomId: string;
      version: number;
      event: string;
    }
  | {
      kind: 'error';
      requestId?: string;
      roomId: string;
      code: string;
      message: string;
    };

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function stateDigest(room: MatchRoom): string {
  const session = room.session;
  if (!session) return room.status;
  const state = session.state;
  const runtime = state.abilityRuntime;
  const lastLog = session.logs[session.logs.length - 1];
  return [
    room.status,
    runtime?.revision ?? -1,
    state.round.roundNumber,
    state.round.activePhase,
    state.round.prioritySeat ?? -1,
    runtime?.pendingDecision?.id ?? '',
    runtime?.responseWindows?.[0]?.id ?? '',
    session.logs.length,
    lastLog?.id ?? '',
    runtime?.events.length ?? 0,
    runtime?.processedEvents?.length ?? 0,
    session.replay.length,
    session.battleHistory.length,
  ].join('|');
}

function currentVisualSeq(room: MatchRoom): number {
  const session = room.session as unknown as { visualEventSeq?: unknown } | undefined;
  return typeof session?.visualEventSeq === 'number' ? session.visualEventSeq : 0;
}

function hasVisibleAiCardPlay(room: MatchRoom, beforeSeq: number, afterSeq: number): boolean {
  const session = room.session as unknown as {
    visualEvents?: Array<{ seq?: number; kind?: string; actorPlayerId?: string; visibility?: string }>;
  } | undefined;
  return (session?.visualEvents ?? []).some(
    (event) =>
      typeof event.seq === 'number' &&
      event.seq > beforeSeq &&
      event.seq <= afterSeq &&
      event.kind === 'card_played' &&
      !!event.actorPlayerId &&
      event.visibility !== 'owner_only' &&
      room.seats.some((seat) => seat.playerId === event.actorPlayerId && seat.controller === 'ai'),
  );
}

function buildAiCue(
  beforeSeq: number,
  projection: MatchRoomProjection,
  playerId: string | undefined,
  actionType: string | undefined,
  error: boolean,
  circuitBroken: boolean,
  afterSeq = Infinity,
): RoomAiCue | null {
  if (circuitBroken) {
    return { label: 'AI 已暂停：触发连续空转熔断保护', error: true };
  }
  if (error) {
    return { label: 'AI 已暂停：当前操作无法继续', error: true };
  }
  const played = projection.match?.recentVisualEvents?.find(
    (event) =>
      event.seq > beforeSeq &&
      event.seq <= afterSeq &&
      event.kind === 'card_played' &&
      event.actorPlayerId &&
      projection.seats.some(
        (seat) => seat.playerId === event.actorPlayerId && seat.controller === 'ai',
      ),
  );
  const actor = played?.actorPlayerId ?? playerId;
  const label = played
    ? actionType === 'play_card'
      ? '打出卡牌'
      : '确认出牌'
    : AI_PUBLIC_LABELS[actionType ?? ''];
  if (!actor || !label) return null;
  return {
    label: `AI ${actor.toUpperCase()} · ${label}`,
    confirmed: played?.actorPlayerId,
  };
}

/**
 * Pure offline room runtime executed inside the Web Worker (or directly in unit tests).
 * Zero network I/O (`fetch` / `WebSocket` are never referenced).
 * Reuses the exact shared `@fd/rules` MatchRoom, AI policy, and player view masking.
 */
export class LocalRoomRuntime {
  private room: MatchRoom;
  readonly hostClientId: string;
  private version = 1;
  private closed = false;
  private consecutiveNoOps = 0;
  private circuitBroken = false;
  private lastAiFingerprint: string | null = null;
  private recorder: LocalTraceRecorder | null = null;

  private constructor(room: MatchRoom, recorder: LocalTraceRecorder | null = null) {
    this.room = room;
    this.hostClientId = room.hostClientId;
    this.recorder = recorder;
  }

  static create(options: LocalRoomCreateOptions): LocalRoomRuntime {
    const difficulty = options.soloAiDifficulty ?? 'standard';
    let soloDefaultAiConfig: AiSeatConfig | undefined = options.soloAiDifficulty
      ? { difficulty: options.soloAiDifficulty }
      : undefined;

    if (options.soloAiHabitProfile !== undefined) {
      const profileCheck = validatePlayerHabitProfile(options.soloAiHabitProfile);
      if (profileCheck.ok) {
        try {
          soloDefaultAiConfig = validateRoomAiSeatConfig(
            { difficulty, habitProfile: profileCheck.value },
            { allowInlineHabitProfile: true },
          );
        } catch {
          // Safely fall back to default AI if inline habit profile fails validation
          soloDefaultAiConfig = { difficulty };
        }
      } else {
        soloDefaultAiConfig = { difficulty };
      }
    }

    const config: MatchRoomConfig = {
      roomId: options.roomId,
      roomName: options.roomName,
      emptySeats: true,
      seed: options.seed,
      randomizeInitialSeats: true,
      hostClientId: options.hostClientId,
      hostName: options.hostName,
      manualAiSteps: true,
      offlineReplaySnapshots: 'none',
      ...(options.eventPoolId ? { eventPoolId: options.eventPoolId } : {}),
      ...(soloDefaultAiConfig ? { soloDefaultAiConfig } : {}),
    };
    const room = createMatchRoom(config, 'local_offline');
    room.manageBotSeat(options.hostClientId, 'fill_all');
    const recorder = options.telemetry?.enabled
      ? new LocalTraceRecorder({
          enabled: true,
          roomId: options.roomId,
          playerStyleId: options.telemetry.playerStyleId,
          mode: options.telemetry.mode ?? 'offline_ai',
        })
      : null;
    return new LocalRoomRuntime(room, recorder);
  }

  static restore(
    snapshot: MatchRoomSnapshot,
    telemetry?: LocalRoomTelemetryRestoreOptions,
  ): LocalRoomRuntime {
    const room = restoreMatchRoom(snapshot, {}, true, 'in_process', 'local_offline');
    const recorder = telemetry?.enabled
      ? new LocalTraceRecorder({
          enabled: true,
          roomId: room.roomId,
          playerStyleId: telemetry.playerStyleId,
          mode: telemetry.mode ?? 'offline_ai',
        })
      : null;
    const runtime = new LocalRoomRuntime(room, recorder);
    if (recorder) {
      recorder.restoreFromDraft(telemetry?.draft, runtime.getProjection());
    }
    return runtime;
  }

  drainTelemetryEvents(): LocalTelemetryEvent[] {
    return this.recorder ? this.recorder.drainEvents() : [];
  }

  get roomId(): string {
    return this.room.roomId;
  }

  get currentVersion(): number {
    return this.version;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  getProjection(): MatchRoomProjection {
    return this.room.getProjection(this.hostClientId);
  }

  exportSnapshot(): MatchRoomSnapshot {
    // Emit sidecar telemetry draft on save without touching MatchRoomSnapshot.
    this.recorder?.emitDraftSnapshot();
    // Offline save encoding is immediate/synchronous; skip cloning the full replay history again.
    // The snapshot still carries every signed replay checkpoint required by restore validation.
    return this.room.serializeRoom(false);
  }

  dispatch(message: ClientRoomMessage): LocalRuntimeDispatchResult {
    if (this.closed) {
      return {
        kind: 'error',
        requestId: message.requestId,
        roomId: this.room.roomId,
        code: 'ROOM_CLOSED',
        message: '本地房间已关闭',
      };
    }

    try {
      switch (message.type) {
        case 'client:request_projection':
          return {
            kind: 'projection',
            requestId: message.requestId,
            roomId: this.room.roomId,
            version: this.version,
            projection: this.getProjection(),
          };
        case 'client:dissolve_room':
          this.closed = true;
          this.version += 1;
          return {
            kind: 'room_event',
            roomId: this.room.roomId,
            version: this.version,
            event: 'ROOM_CLOSED',
          };
        case 'client:select_seat':
        case 'client:leave_seat':
        case 'client:set_ready':
        case 'client:manage_bot':
        case 'client:select_event_pool':
        case 'client:set_ai_personality':
        case 'client:set_ai_difficulty':
        case 'client:set_ai_seat_config':
        case 'client:start_draft':
        case 'client:draft_pick_master':
        case 'client:draft_pick_servant':
        case 'client:buy_saint_quartz_option':
          applyMatchRoomLobbyCommand(this.room, this.hostClientId, message);
          if (message.type === 'client:draft_pick_servant') {
            this.recorder?.recordOwnDraftPick(message.servantId);
          }
          break;
        case 'client:start_match':
          this.room.startMatch(this.hostClientId);
          break;
        case 'client:dispatch_command': {
          const beforeProjection = this.getProjection();
          const currentRevision = beforeProjection.match?.view.revision ?? 0;
          if (message.expectedRevision !== currentRevision) {
            return {
              kind: 'error',
              requestId: message.requestId,
              roomId: this.room.roomId,
              code: 'REVISION_MISMATCH',
              message: `Revision mismatch: expected ${message.expectedRevision}, actual ${currentRevision}`,
            };
          }
          const preCapture = this.recorder?.captureBeforeCommand(beforeProjection, message.command) ?? null;
          const result = this.room.dispatchClientCommand(this.hostClientId, message.command);
          if (!result.ok) {
            return {
              kind: 'error',
              requestId: message.requestId,
              roomId: this.room.roomId,
              code: 'COMMAND_REJECTED',
              message: result.rejection?.message ?? '操作被规则引擎拒绝',
            };
          }
          this.recorder?.commitAfterCommand(preCapture, this.getProjection());
          break;
        }
        case 'client:end_turn': {
          const beforeProjection = this.getProjection();
          const currentRevision = beforeProjection.match?.view.revision ?? 0;
          if (message.expectedRevision !== currentRevision) {
            return {
              kind: 'error',
              requestId: message.requestId,
              roomId: this.room.roomId,
              code: 'REVISION_MISMATCH',
              message: `Revision mismatch: expected ${message.expectedRevision}, actual ${currentRevision}`,
            };
          }
          const preCapture = this.recorder?.captureBeforeCommand(beforeProjection, { type: 'pass_turn' }) ?? null;
          const result = this.room.endClientTurn(this.hostClientId);
          if (!result.ok) {
            return {
              kind: 'error',
              requestId: message.requestId,
              roomId: this.room.roomId,
              code: 'COMMAND_REJECTED',
              message: result.rejection?.message ?? '当前无法结束行动',
            };
          }
          this.recorder?.commitAfterCommand(preCapture, this.getProjection());
          break;
        }
        case 'client:consume_directive':
          this.room.consumeDirective(this.hostClientId, message.directiveId);
          break;
        case 'client:restore_replay':
          this.room.restoreToReplayCheckpoint(this.hostClientId, message.checkpointId);
          break;
        default:
          return {
            kind: 'error',
            requestId: (message as { requestId?: string }).requestId,
            roomId: this.room.roomId,
            code: 'UNSUPPORTED_COMMAND',
            message: '不支持的房间指令',
          };
      }

      // Human action succeeded: reset AI circuit breaker
      this.consecutiveNoOps = 0;
      this.circuitBroken = false;
      this.lastAiFingerprint = null;
      this.version += 1;
      return {
        kind: 'projection',
        requestId: message.requestId,
        roomId: this.room.roomId,
        version: this.version,
        projection: this.getProjection(),
      };
    } catch (err) {
      return {
        kind: 'error',
        requestId: message.requestId,
        roomId: this.room.roomId,
        code: 'COMMAND_FAILED',
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  tickDraftDeadline(now: number): { changed: boolean; projection?: MatchRoomProjection; version: number } {
    if (this.closed || this.room.status !== 'draft') {
      return { changed: false, version: this.version };
    }
    if (!this.room.autoLockExpiredDraft(now)) {
      return { changed: false, version: this.version };
    }
    this.version += 1;
    return {
      changed: true,
      projection: this.getProjection(),
      version: this.version,
    };
  }

  stepAi(): LocalAiStepOutcome {
    const beforeProjection = this.getProjection();
    if (this.closed || this.room.status !== 'running') {
      return {
        acted: false,
        stopped: true,
        error: false,
        circuitBroken: false,
        cue: null,
        projection: beforeProjection,
        version: this.version,
      };
    }
    if (this.circuitBroken) {
      return {
        acted: false,
        stopped: true,
        error: true,
        circuitBroken: true,
        cue: buildAiCue(0, beforeProjection, undefined, undefined, true, true),
        projection: beforeProjection,
        version: this.version,
      };
    }

    const beforeSeq = beforeProjection.match?.latestVisualEventSeq ?? 0;
    const beforeRound = beforeProjection.match?.round;
    const beforeFp = stateDigest(this.room);
    const step = this.room.stepSoloAi(this.hostClientId);
    const afterProjection = this.getProjection();
    this.recorder?.observeProjection(afterProjection, Date.now(), beforeRound);
    const afterFp = stateDigest(this.room);

    const terminalAiError =
      step.pauseReason === 'backend_rejection' ||
      step.pauseReason === 'no_legal_action' ||
      step.pauseReason === 'state_loop';

    const stateUnchanged = beforeFp === afterFp;
    const duplicateAct = step.acted && stateUnchanged;
    const unexpectedNoOp =
      !step.acted &&
      step.pauseReason !== 'human_input' &&
      step.pauseReason !== 'match_complete' &&
      step.pauseReason !== 'host_directive';

    if (terminalAiError || duplicateAct || unexpectedNoOp) {
      this.consecutiveNoOps += 1;
      if (this.consecutiveNoOps >= MAX_CONSECUTIVE_AI_NOOPS || terminalAiError) {
        this.circuitBroken = true;
      }
    } else if (step.acted && afterFp !== this.lastAiFingerprint) {
      this.consecutiveNoOps = 0;
      this.lastAiFingerprint = afterFp;
    } else if (!step.acted) {
      this.consecutiveNoOps = 0;
    }

    const refreshed = (step.acted && !duplicateAct) || step.pauseReason === 'match_complete';
    if (refreshed) {
      this.version += 1;
    }

    const stopped = !step.acted || this.circuitBroken || duplicateAct;
    const error = terminalAiError || this.circuitBroken;
    return {
      acted: step.acted && !duplicateAct,
      stopped,
      error,
      circuitBroken: this.circuitBroken,
      actionType: step.actionType,
      playerId: step.playerId,
      cue: buildAiCue(beforeSeq, afterProjection, step.playerId, step.actionType, error, this.circuitBroken),
      projection: afterProjection,
      version: this.version,
    };
  }

  stepAiBatch(options: { maxSteps?: number; budgetMs?: number } = {}): LocalAiBatchOutcome {
    const maxSteps = Math.max(1, Math.min(MAX_BATCH_STEPS, Math.floor(options.maxSteps ?? MAX_BATCH_STEPS)));
    const budgetMs = Math.max(0, options.budgetMs ?? AI_BATCH_BUDGET_MS);
    const startedAt = nowMs();
    if (this.closed || this.room.status !== 'running') {
      const projection = this.getProjection();
      return {
        acted: false,
        stopped: true,
        error: false,
        circuitBroken: false,
        boundary: 'paused',
        steps: 0,
        cue: null,
        cues: [],
        projection,
        version: this.version,
      };
    }
    if (this.circuitBroken) {
      const projection = this.getProjection();
      const cue = buildAiCue(0, projection, undefined, undefined, true, true);
      const cues = cue ? [cue] : [];
      return {
        acted: false,
        stopped: true,
        error: true,
        circuitBroken: true,
        boundary: 'error',
        steps: 0,
        cue: cues[cues.length - 1] ?? null,
        cues,
        projection,
        version: this.version,
      };
    }

    const batchRound = this.room.session?.state.round.roundNumber;
    const records: Array<{
      beforeSeq: number;
      afterSeq: number;
      playerId?: string;
      actionType?: string;
      error: boolean;
      circuitBroken: boolean;
    }> = [];
    let actedAny = false;
    let steps = 0;
    let stopped = false;
    let error = false;
    let boundary: LocalAiBatchBoundary = 'max_steps';
    let lastActionType: string | undefined;
    let lastPlayerId: string | undefined;

    while (steps < maxSteps) {
      if (this.closed || this.room.status !== 'running') {
        stopped = true;
        boundary = 'paused';
        break;
      }
      if (this.circuitBroken) {
        stopped = true;
        error = true;
        boundary = 'error';
        break;
      }
      const beforeSeq = currentVisualSeq(this.room);
      const beforeFp = stateDigest(this.room);
      const beforePhase = this.room.session?.state.round.activePhase;
      const beforeRound = this.room.session?.state.round.roundNumber;

      const step = this.room.stepSoloAi(this.hostClientId);
      steps += 1;
      const afterSeq = currentVisualSeq(this.room);
      const afterFp = stateDigest(this.room);
      const afterPhase = this.room.session?.state.round.activePhase;
      const afterRound = this.room.session?.state.round.roundNumber;

      const terminalAiError =
        step.pauseReason === 'backend_rejection' ||
        step.pauseReason === 'no_legal_action' ||
        step.pauseReason === 'state_loop';
      const stateUnchanged = beforeFp === afterFp;
      const duplicateAct = step.acted && stateUnchanged;
      const unexpectedNoOp =
        !step.acted &&
        step.pauseReason !== 'human_input' &&
        step.pauseReason !== 'match_complete' &&
        step.pauseReason !== 'host_directive';

      if (terminalAiError || duplicateAct || unexpectedNoOp) {
        this.consecutiveNoOps += 1;
        if (this.consecutiveNoOps >= MAX_CONSECUTIVE_AI_NOOPS || terminalAiError) {
          this.circuitBroken = true;
        }
      } else if (step.acted && afterFp !== this.lastAiFingerprint) {
        this.consecutiveNoOps = 0;
        this.lastAiFingerprint = afterFp;
      } else if (!step.acted) {
        this.consecutiveNoOps = 0;
      }

      const refreshed = (step.acted && !duplicateAct) || step.pauseReason === 'match_complete';
      if (refreshed) this.version += 1;
      if (step.acted && !duplicateAct) actedAny = true;
      lastActionType = step.actionType;
      lastPlayerId = step.playerId;

      const stepStopped = !step.acted || this.circuitBroken || duplicateAct;
      const stepError = terminalAiError || this.circuitBroken;
      records.push({
        beforeSeq,
        afterSeq,
        playerId: step.playerId,
        actionType: step.actionType,
        error: stepError,
        circuitBroken: this.circuitBroken,
      });

      if (stepStopped || stepError) {
        stopped = stepStopped;
        error = stepError;
        boundary = stepError ? 'error' : 'paused';
        break;
      }
      if (this.room.status !== 'running') {
        stopped = true;
        boundary = 'paused';
        break;
      }
      if (hasVisibleAiCardPlay(this.room, beforeSeq, afterSeq)) {
        boundary = 'confirmed';
        break;
      }
      if (afterPhase !== beforePhase || afterRound !== beforeRound) {
        boundary = 'phase_or_round';
        break;
      }
      if (steps >= maxSteps) {
        boundary = 'max_steps';
        break;
      }
      if (nowMs() - startedAt >= budgetMs) {
        boundary = 'time_budget';
        break;
      }
    }

    const projection = this.getProjection();
    this.recorder?.observeProjection(projection, Date.now(), batchRound);
    const cues = records
      .map((record) =>
        buildAiCue(
          record.beforeSeq,
          projection,
          record.playerId,
          record.actionType,
          record.error,
          record.circuitBroken,
          record.afterSeq,
        ),
      )
      .filter((cue): cue is RoomAiCue => !!cue);
    return {
      acted: actedAny,
      stopped,
      error,
      circuitBroken: this.circuitBroken,
      boundary,
      steps,
      actionType: lastActionType,
      playerId: lastPlayerId,
      cue: cues[cues.length - 1] ?? null,
      cues,
      projection,
      version: this.version,
    };
  }
}

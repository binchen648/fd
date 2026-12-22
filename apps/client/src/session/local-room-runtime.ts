import type { AiSeatConfig } from '@fd/rules/ai';
import {
  applyMatchRoomLobbyCommand,
  createMatchRoom,
  restoreMatchRoom,
  type MatchRoom,
  type MatchRoomConfig,
  type MatchRoomProjection,
  type MatchRoomSnapshot,
} from '@fd/rules/match-room';
import type { ClientRoomMessage } from '@fd/rules/match-room-protocol';
import type { RoomAiCue } from './room-session';

export const MAX_CONSECUTIVE_AI_NOOPS = 3;

const AI_PUBLIC_LABELS: Record<string, string> = {
  deploy_player: '部署',
  normal_move: '移动',
  skip_normal_move: '留在原地',
  stage_attack_card: '准备出牌',
  confirm_staged_attack: '已提交出牌',
  play_card: '已提交出牌',
  pass_turn: '结束行动',
};

export interface LocalRoomCreateOptions {
  roomId: string;
  roomName: string;
  seed: number;
  hostClientId: string;
  hostName: string;
  eventPoolId?: string;
  soloAiDifficulty?: AiSeatConfig['difficulty'];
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

function stateFingerprint(projection: MatchRoomProjection): string {
  const m = projection.match;
  return JSON.stringify([
    projection.status,
    m?.view.revision ?? -1,
    m?.latestVisualEventSeq ?? -1,
    m?.round ?? 0,
    m?.phase ?? '',
    m?.priorityPlayerId ?? '',
    m?.view.pendingDecision?.id ?? '',
    m?.view.responseWindow?.id ?? '',
    m?.logs.length ?? 0,
    m?.logs[m.logs.length - 1]?.id ?? '',
  ]);
}

function buildAiCue(
  beforeSeq: number,
  projection: MatchRoomProjection,
  playerId: string | undefined,
  actionType: string | undefined,
  error: boolean,
  circuitBroken: boolean,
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

  private constructor(room: MatchRoom) {
    this.room = room;
    this.hostClientId = room.hostClientId;
  }

  static create(options: LocalRoomCreateOptions): LocalRoomRuntime {
    const config: MatchRoomConfig = {
      roomId: options.roomId,
      roomName: options.roomName,
      emptySeats: true,
      seed: options.seed,
      hostClientId: options.hostClientId,
      hostName: options.hostName,
      manualAiSteps: true,
      ...(options.eventPoolId ? { eventPoolId: options.eventPoolId } : {}),
      ...(options.soloAiDifficulty
        ? { soloDefaultAiConfig: { difficulty: options.soloAiDifficulty } }
        : {}),
    };
    const room = createMatchRoom(config);
    room.manageBotSeat(options.hostClientId, 'fill_all');
    return new LocalRoomRuntime(room);
  }

  static restore(snapshot: MatchRoomSnapshot): LocalRoomRuntime {
    const room = restoreMatchRoom(snapshot, {}, true, 'in_process');
    return new LocalRoomRuntime(room);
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
        case 'client:set_ai_seat_config':
        case 'client:start_draft':
        case 'client:draft_pick_master':
        case 'client:draft_pick_servant':
          applyMatchRoomLobbyCommand(this.room, this.hostClientId, message);
          break;
        case 'client:start_match':
          this.room.startMatch(this.hostClientId);
          break;
        case 'client:dispatch_command': {
          const currentRevision = this.getProjection().match?.view.revision ?? 0;
          if (message.expectedRevision !== currentRevision) {
            return {
              kind: 'error',
              requestId: message.requestId,
              roomId: this.room.roomId,
              code: 'REVISION_MISMATCH',
              message: `Revision mismatch: expected ${message.expectedRevision}, actual ${currentRevision}`,
            };
          }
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
          break;
        }
        case 'client:end_turn': {
          const currentRevision = this.getProjection().match?.view.revision ?? 0;
          if (message.expectedRevision !== currentRevision) {
            return {
              kind: 'error',
              requestId: message.requestId,
              roomId: this.room.roomId,
              code: 'REVISION_MISMATCH',
              message: `Revision mismatch: expected ${message.expectedRevision}, actual ${currentRevision}`,
            };
          }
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
    const beforeFp = stateFingerprint(beforeProjection);
    const step = this.room.stepSoloAi(this.hostClientId);
    const afterProjection = this.getProjection();
    const afterFp = stateFingerprint(afterProjection);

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
}

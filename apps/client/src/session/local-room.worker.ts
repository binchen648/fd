import type { MatchRoomProjection, MatchRoomSnapshot } from '@fd/rules/match-room';
import type { ClientRoomMessage } from '@fd/rules/match-room-protocol';
import { encodeLocalRoomSnapshot } from '../state/local-room-snapshot';
import {
  LocalRoomRuntime,
  type LocalAiBatchOutcome,
  type LocalAiStepOutcome,
  type LocalRoomCreateOptions,
  type LocalRoomTelemetryRestoreOptions,
  type LocalRuntimeDispatchResult,
} from './local-room-runtime';
import type { LocalTelemetryEvent } from './local-trace-recorder';

export type LocalWorkerRequest =
  | { id: number; type: 'init_create'; options: LocalRoomCreateOptions }
  | { id: number; type: 'init_restore'; snapshot: MatchRoomSnapshot; telemetry?: LocalRoomTelemetryRestoreOptions }
  | { id: number; type: 'dispatch'; message: ClientRoomMessage }
  | { id: number; type: 'step_ai' }
  | { id: number; type: 'step_ai_batch'; maxSteps?: number; budgetMs?: number }
  | { id: number; type: 'tick_draft'; now: number }
  | { id: number; type: 'export_snapshot' }
  | { id: number; type: 'export_encoded_snapshot' }
  | { id: number; type: 'destroy' };

export type LocalWorkerResponse =
  | {
      id: number;
      type: 'ready';
      roomId: string;
      hostClientId: string;
      version: number;
      projection: MatchRoomProjection;
    }
  | { id: number; type: 'init_error'; message: string }
  | { id: number; type: 'dispatch_result'; result: LocalRuntimeDispatchResult; telemetryEvents?: LocalTelemetryEvent[] }
  | { id: number; type: 'ai_step_result'; outcome: LocalAiStepOutcome; telemetryEvents?: LocalTelemetryEvent[] }
  | { id: number; type: 'ai_batch_result'; outcome: LocalAiBatchOutcome; telemetryEvents?: LocalTelemetryEvent[] }
  | {
      id: number;
      type: 'draft_tick_result';
      changed: boolean;
      projection?: MatchRoomProjection;
      version: number;
    }
  | { id: number; type: 'snapshot'; snapshot: MatchRoomSnapshot; telemetryEvents?: LocalTelemetryEvent[] }
  | { id: number; type: 'encoded_snapshot'; encoded: string; telemetryEvents?: LocalTelemetryEvent[] }
  | { id: number; type: 'snapshot_error'; message: string };

let runtime: LocalRoomRuntime | null = null;

function handleRequest(req: LocalWorkerRequest): LocalWorkerResponse | null {
  switch (req.type) {
    case 'init_create': {
      try {
        runtime = LocalRoomRuntime.create(req.options);
        return {
          id: req.id,
          type: 'ready',
          roomId: runtime.roomId,
          hostClientId: runtime.hostClientId,
          version: runtime.currentVersion,
          projection: runtime.getProjection(),
        };
      } catch (err) {
        runtime = null;
        return {
          id: req.id,
          type: 'init_error',
          message: err instanceof Error ? err.message : String(err),
        };
      }
    }
    case 'init_restore': {
      try {
        runtime = LocalRoomRuntime.restore(req.snapshot, req.telemetry);
        return {
          id: req.id,
          type: 'ready',
          roomId: runtime.roomId,
          hostClientId: runtime.hostClientId,
          version: runtime.currentVersion,
          projection: runtime.getProjection(),
        };
      } catch (err) {
        runtime = null;
        return {
          id: req.id,
          type: 'init_error',
          message: err instanceof Error ? err.message : String(err),
        };
      }
    }
    case 'dispatch': {
      if (!runtime) {
        return {
          id: req.id,
          type: 'dispatch_result',
          result: {
            kind: 'error',
            requestId: req.message.requestId,
            roomId: '',
            code: 'NOT_INITIALIZED',
            message: '本地引擎尚未初始化',
          },
        };
      }
      const result = runtime.dispatch(req.message);
      const telemetryEvents = runtime.drainTelemetryEvents();
      return {
        id: req.id,
        type: 'dispatch_result',
        result,
        ...(telemetryEvents.length > 0 ? { telemetryEvents } : {}),
      };
    }
    case 'step_ai': {
      if (!runtime) return null;
      const outcome = runtime.stepAi();
      const telemetryEvents = runtime.drainTelemetryEvents();
      return {
        id: req.id,
        type: 'ai_step_result',
        outcome,
        ...(telemetryEvents.length > 0 ? { telemetryEvents } : {}),
      };
    }
    case 'step_ai_batch': {
      if (!runtime) return null;
      const outcome = runtime.stepAiBatch({ maxSteps: req.maxSteps, budgetMs: req.budgetMs });
      const telemetryEvents = runtime.drainTelemetryEvents();
      return {
        id: req.id,
        type: 'ai_batch_result',
        outcome,
        ...(telemetryEvents.length > 0 ? { telemetryEvents } : {}),
      };
    }
    case 'tick_draft': {
      if (!runtime) {
        return { id: req.id, type: 'draft_tick_result', changed: false, version: 0 };
      }
      const tick = runtime.tickDraftDeadline(req.now);
      return { id: req.id, type: 'draft_tick_result', ...tick };
    }
    case 'export_snapshot': {
      if (!runtime) {
        return { id: req.id, type: 'snapshot_error', message: '本地引擎尚未初始化' };
      }
      try {
        return { id: req.id, type: 'snapshot', snapshot: runtime.exportSnapshot() };
      } catch (err) {
        return {
          id: req.id,
          type: 'snapshot_error',
          message: err instanceof Error ? err.message : String(err),
        };
      }
    }
    case 'export_encoded_snapshot': {
      if (!runtime) {
        return { id: req.id, type: 'snapshot_error', message: '本地引擎尚未初始化' };
      }
      try {
        const encoded = encodeLocalRoomSnapshot(runtime.exportSnapshot());
        const telemetryEvents = runtime.drainTelemetryEvents();
        return {
          id: req.id,
          type: 'encoded_snapshot',
          encoded,
          ...(telemetryEvents.length > 0 ? { telemetryEvents } : {}),
        };
      } catch (err) {
        return {
          id: req.id,
          type: 'snapshot_error',
          message: err instanceof Error ? err.message : String(err),
        };
      }
    }
    case 'destroy': {
      runtime = null;
      return null;
    }
  }
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<LocalWorkerRequest>) => void) | null;
  postMessage: (message: LocalWorkerResponse) => void;
};

workerScope.onmessage = (event: MessageEvent<LocalWorkerRequest>) => {
  const response = handleRequest(event.data);
  if (response) {
    workerScope.postMessage(response);
  }
};

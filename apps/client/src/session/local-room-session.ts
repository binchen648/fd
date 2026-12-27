import type { MatchRoomProjection, MatchRoomSnapshot } from '@fd/rules/match-room';
import type { ClientRoomMessage } from '@fd/rules/match-room-protocol';
import { encodeLocalRoomSnapshot } from '../state/local-room-snapshot';
import type {
  LocalAiBatchBoundary,
  LocalAiBatchOutcome,
  LocalAiStepOutcome,
  LocalRoomCreateOptions,
  LocalRoomRuntime,
  LocalRoomTelemetryRestoreOptions,
} from './local-room-runtime';
import type { LocalTelemetryEvent } from './local-trace-recorder';
import {
  defaultLocalRoomSaveStore,
  type LocalRoomSaveStore,
  type LocalSaveMeta,
} from './local-room-storage';
import type { LocalWorkerRequest, LocalWorkerResponse } from './local-room.worker';
import { defaultOutboxSink, type TraceSink } from './telemetry-sink';
import { defaultTelemetryStorage, type LocalTelemetryStorage } from './telemetry-storage';
import { flushTelemetryOutbox } from './telemetry-uploader';
import type {
  LocalAiSpeed,
  RoomAiCue,
  RoomConnectionState,
  RoomSession,
  RoomSessionEvent,
  RoomSessionListener,
} from './room-session';

export interface LocalWorkerTransport {
  postMessage(message: LocalWorkerRequest): void;
  onMessage(handler: (response: LocalWorkerResponse) => void): void;
  onError(handler: (error: Error) => void): void;
  terminate(): void;
}

function createBrowserWorkerTransport(): LocalWorkerTransport {
  const worker = new Worker(new URL('./local-room.worker.ts', import.meta.url), {
    type: 'module',
  });
  return {
    postMessage(message) {
      worker.postMessage(message);
    },
    onMessage(handler) {
      worker.onmessage = (event: MessageEvent<LocalWorkerResponse>) => {
        handler(event.data);
      };
    },
    onError(handler) {
      worker.onerror = (event: ErrorEvent) => {
        handler(new Error(event.message || 'Local room worker error'));
      };
    },
    terminate() {
      worker.terminate();
    },
  };
}

/**
 * In-process fallback transport for environments without Web Worker support
 * (e.g. Node/jsdom unit tests). Uses dynamic import of LocalRoomRuntime so it
 * shares the exact same protocol and zero-network guarantees.
 */
export async function createInProcessLocalTransport(): Promise<LocalWorkerTransport> {
  const { LocalRoomRuntime: RuntimeCtor } = await import('./local-room-runtime');
  let runtime: LocalRoomRuntime | null = null;
  let messageHandler: ((response: LocalWorkerResponse) => void) | null = null;
  let terminated = false;

  const deliver = (response: LocalWorkerResponse) => {
    if (terminated || !messageHandler) return;
    queueMicrotask(() => {
      if (!terminated && messageHandler) messageHandler(response);
    });
  };

  return {
    postMessage(req) {
      if (terminated) return;
      switch (req.type) {
        case 'init_create':
          try {
            runtime = RuntimeCtor.create(req.options);
            deliver({
              id: req.id,
              type: 'ready',
              roomId: runtime.roomId,
              hostClientId: runtime.hostClientId,
              version: runtime.currentVersion,
              projection: runtime.getProjection(),
            });
          } catch (err) {
            runtime = null;
            deliver({
              id: req.id,
              type: 'init_error',
              message: err instanceof Error ? err.message : String(err),
            });
          }
          return;
        case 'init_restore':
          try {
            runtime = RuntimeCtor.restore(req.snapshot, req.telemetry);
            deliver({
              id: req.id,
              type: 'ready',
              roomId: runtime.roomId,
              hostClientId: runtime.hostClientId,
              version: runtime.currentVersion,
              projection: runtime.getProjection(),
            });
          } catch (err) {
            runtime = null;
            deliver({
              id: req.id,
              type: 'init_error',
              message: err instanceof Error ? err.message : String(err),
            });
          }
          return;
        case 'dispatch':
          if (!runtime) {
            deliver({
              id: req.id,
              type: 'dispatch_result',
              result: {
                kind: 'error',
                requestId: req.message.requestId,
                roomId: '',
                code: 'NOT_INITIALIZED',
                message: '本地引擎尚未初始化',
              },
            });
            return;
          }
          {
            const result = runtime.dispatch(req.message);
            const telemetryEvents = runtime.drainTelemetryEvents();
            deliver({
              id: req.id,
              type: 'dispatch_result',
              result,
              ...(telemetryEvents.length > 0 ? { telemetryEvents } : {}),
            });
          }
          return;
        case 'step_ai':
          if (!runtime) return;
          {
            const outcome = runtime.stepAi();
            const telemetryEvents = runtime.drainTelemetryEvents();
            deliver({
              id: req.id,
              type: 'ai_step_result',
              outcome,
              ...(telemetryEvents.length > 0 ? { telemetryEvents } : {}),
            });
          }
          return;
        case 'step_ai_batch':
          if (!runtime) return;
          {
            const outcome = runtime.stepAiBatch({ maxSteps: req.maxSteps, budgetMs: req.budgetMs });
            const telemetryEvents = runtime.drainTelemetryEvents();
            deliver({
              id: req.id,
              type: 'ai_batch_result',
              outcome,
              ...(telemetryEvents.length > 0 ? { telemetryEvents } : {}),
            });
          }
          return;
        case 'tick_draft':
          if (!runtime) {
            deliver({ id: req.id, type: 'draft_tick_result', changed: false, version: 0 });
            return;
          }
          deliver({ id: req.id, type: 'draft_tick_result', ...runtime.tickDraftDeadline(req.now) });
          return;
        case 'export_snapshot':
          if (!runtime) {
            deliver({ id: req.id, type: 'snapshot_error', message: '本地引擎尚未初始化' });
            return;
          }
          try {
            deliver({ id: req.id, type: 'snapshot', snapshot: runtime.exportSnapshot() });
          } catch (err) {
            deliver({
              id: req.id,
              type: 'snapshot_error',
              message: err instanceof Error ? err.message : String(err),
            });
          }
          return;
        case 'export_encoded_snapshot':
          if (!runtime) {
            deliver({ id: req.id, type: 'snapshot_error', message: '本地引擎尚未初始化' });
            return;
          }
          try {
            const encoded = encodeLocalRoomSnapshot(runtime.exportSnapshot());
            const telemetryEvents = runtime.drainTelemetryEvents();
            deliver({
              id: req.id,
              type: 'encoded_snapshot',
              encoded,
              ...(telemetryEvents.length > 0 ? { telemetryEvents } : {}),
            });
          } catch (err) {
            deliver({
              id: req.id,
              type: 'snapshot_error',
              message: err instanceof Error ? err.message : String(err),
            });
          }
          return;
        case 'destroy':
          runtime = null;
          return;
        default: {
          const exhaustive: never = req;
          throw new Error(`Unsupported local worker request: ${JSON.stringify(exhaustive)}`);
        }
      }
    },
    onMessage(handler) {
      messageHandler = handler;
    },
    onError() {
      // Handled inline in postMessage
    },
    terminate() {
      terminated = true;
      runtime = null;
      messageHandler = null;
    },
  };
}

export interface LocalRoomSessionOptions {
  saveStore?: LocalRoomSaveStore;
  telemetryStorage?: LocalTelemetryStorage;
  outboxSink?: TraceSink;
  transport?: LocalWorkerTransport;
  aiSpeed?: LocalAiSpeed;
  /** Override step delay (ms) for deterministic fast tests. */
  aiStepDelayMs?: number;
  autoSave?: boolean;
  /** Batch consecutive AI microsteps inside one Worker request. Defaults to true. */
  batchAiSteps?: boolean;
}

type InitSpec =
  | { kind: 'create'; options: LocalRoomCreateOptions }
  | { kind: 'restore'; snapshot: MatchRoomSnapshot; telemetry?: LocalRoomTelemetryRestoreOptions };

/**
 * Local offline room driver.
 * - Executes shared `@fd/rules` MatchRoom + 6 AI seats inside a dedicated Web Worker.
 * - Zero network I/O (`fetch` / `WebSocket` are never called).
 * - Reuses authoritative `MatchRoom.getProjection(hostClientId)` so AI hands stay hidden.
 * - Persists checkpoints to `fd:local:*` with serialized writes and lifecycle flush.
 */
export class LocalRoomSession implements RoomSession {
  readonly mode = 'local' as const;
  readonly roomId: string;
  readonly clientId: string;

  private readonly initSpec: InitSpec;
  private readonly saveStore: LocalRoomSaveStore;
  private readonly telemetryStorage: LocalTelemetryStorage;
  private readonly outboxSink: TraceSink;
  private readonly autoSave: boolean;
  private readonly batchAiSteps: boolean;
  private readonly customTransport?: LocalWorkerTransport;
  private readonly fixedAiStepDelayMs?: number;
  private readonly listeners = new Set<RoomSessionListener>();

  private transport: LocalWorkerTransport | null = null;
  private _connectionState: RoomConnectionState = 'connecting';
  private _connectionGeneration = 0;
  private _projection: MatchRoomProjection | null = null;
  private aiSpeed: LocalAiSpeed;
  private reqSeq = 0;
  private destroyed = false;

  private connectPromise: Promise<void> | null = null;
  private resolveConnect: (() => void) | null = null;
  private rejectConnect: ((err: Error) => void) | null = null;

  private pendingSnapshots = new Map<
    number,
    { resolve: (encoded: string) => void; reject: (err: Error) => void }
  >();

  // AI step pacing state
  private aiFrameId: number | null = null;
  private aiTimerId: ReturnType<typeof setTimeout> | null = null;
  private aiStepInFlight = false;
  private aiPausedUntilHumanAction = false;
  private lastAiCue: RoomAiCue | null = null;
  private lastAiActionType: string | undefined;
  private lastAiBoundary: LocalAiBatchBoundary | undefined;

  // Draft deadline sweep & autosave debounce
  private draftTimerId: ReturnType<typeof setInterval> | null = null;
  private saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  private boundVisibilityHandler: (() => void) | null = null;
  private boundPageHideHandler: (() => void) | null = null;

  constructor(initSpec: InitSpec, options: LocalRoomSessionOptions = {}) {
    this.initSpec = initSpec;
    this.roomId =
      initSpec.kind === 'create' ? initSpec.options.roomId : initSpec.snapshot.roomId;
    this.clientId =
      initSpec.kind === 'create' ? initSpec.options.hostClientId : initSpec.snapshot.hostClientId;
    this.saveStore = options.saveStore ?? defaultLocalRoomSaveStore;
    this.telemetryStorage = options.telemetryStorage ?? defaultTelemetryStorage;
    this.outboxSink = options.outboxSink ?? defaultOutboxSink;
    this.customTransport = options.transport;
    this.aiSpeed = options.aiSpeed ?? 1;
    this.fixedAiStepDelayMs = options.aiStepDelayMs;
    this.autoSave = options.autoSave ?? true;
    this.batchAiSteps = options.batchAiSteps ?? true;
  }

  get connectionState(): RoomConnectionState {
    return this.destroyed ? 'closed' : this._connectionState;
  }

  get connectionGeneration(): number {
    return this._connectionGeneration;
  }

  get projection(): MatchRoomProjection | null {
    return this._projection;
  }

  async connect(): Promise<void> {
    if (this.destroyed) return;
    if (this.connectPromise) return this.connectPromise;

    this.setConnectionState('connecting');
    this.transport =
      this.customTransport ??
      (typeof Worker !== 'undefined'
        ? createBrowserWorkerTransport()
        : await createInProcessLocalTransport());

    this.transport.onMessage((response) => this.handleWorkerResponse(response));
    this.transport.onError((err) => {
      if (this.rejectConnect) {
        const reject = this.rejectConnect;
        this.resolveConnect = null;
        this.rejectConnect = null;
        reject(err);
      }
      this.emit({
        type: 'error',
        roomId: this.roomId,
        code: 'WORKER_ERROR',
        message: err.message,
      });
    });

    this.attachLifecycleListeners();

    this.connectPromise = new Promise<void>((resolve, reject) => {
      this.resolveConnect = resolve;
      this.rejectConnect = reject;
    });

    const id = ++this.reqSeq;
    if (this.initSpec.kind === 'create') {
      this.transport.postMessage({ id, type: 'init_create', options: this.initSpec.options });
    } else {
      this.transport.postMessage({
        id,
        type: 'init_restore',
        snapshot: this.initSpec.snapshot,
        ...(this.initSpec.telemetry ? { telemetry: this.initSpec.telemetry } : {}),
      });
    }

    return this.connectPromise;
  }

  dispatch(message: ClientRoomMessage): void {
    if (this.destroyed || !this.transport || this._connectionState !== 'connected') return;
    this.cancelAiSchedule();
    this.aiPausedUntilHumanAction = false;
    const id = ++this.reqSeq;
    this.transport.postMessage({ id, type: 'dispatch', message });
  }

  subscribe(listener: RoomSessionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setAiSpeed(speed: LocalAiSpeed): void {
    if (this.aiSpeed === speed) return;
    this.aiSpeed = speed;
    if (
      !this.destroyed &&
      this._projection?.status === 'running' &&
      !this.aiPausedUntilHumanAction &&
      !this.aiStepInFlight
    ) {
      this.scheduleNextAiStep();
    }
  }

  async saveCheckpoint(): Promise<void> {
    if (this.destroyed || !this.transport || !this._projection) return;
    if (this.saveDebounceTimer !== null) {
      clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = null;
    }
    const encoded = await this.requestEncodedSnapshot();
    const meta = this.buildSaveMeta(this._projection);
    await this.saveStore.saveEncoded(encoded, meta);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cancelAiSchedule();
    this.stopDraftTimer();
    if (this.saveDebounceTimer !== null) {
      clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = null;
    }
    this.detachLifecycleListeners();
    for (const pending of this.pendingSnapshots.values()) {
      pending.reject(new Error('LocalRoomSession destroyed'));
    }
    this.pendingSnapshots.clear();
    if (this.transport) {
      try {
        this.transport.postMessage({ id: ++this.reqSeq, type: 'destroy' });
      } catch {
        // Ignore postMessage failure on shutdown
      }
      this.transport.terminate();
      this.transport = null;
    }
    this.setConnectionState('closed');
    this.listeners.clear();
  }

  private handleWorkerResponse(response: LocalWorkerResponse): void {
    if (this.destroyed) return;

    switch (response.type) {
      case 'ready': {
        this._projection = response.projection;
        this._connectionGeneration += 1;
        this.setConnectionState('connected');
        this.syncDraftTimer();
        this.emit({
          type: 'projection',
          roomId: response.roomId,
          version: response.version,
          projection: response.projection,
        });
        if (this.resolveConnect) {
          const resolve = this.resolveConnect;
          this.resolveConnect = null;
          this.rejectConnect = null;
          resolve();
        }
        if (this.autoSave && this.initSpec.kind === 'create') {
          this.scheduleSave(0);
        }
        if (response.projection.status === 'running') {
          this.aiPausedUntilHumanAction = false;
          this.scheduleNextAiStep();
        }
        return;
      }
      case 'init_error': {
        const err = new Error(response.message);
        if (this.rejectConnect) {
          const reject = this.rejectConnect;
          this.resolveConnect = null;
          this.rejectConnect = null;
          reject(err);
        }
        return;
      }
      case 'dispatch_result': {
        this.processTelemetryEvents(response.telemetryEvents);
        const { result } = response;
        if (result.kind === 'error') {
          this.emit({
            type: 'error',
            requestId: result.requestId,
            roomId: result.roomId,
            code: result.code,
            message: result.message,
          });
          return;
        }
        if (result.kind === 'room_event') {
          if (result.event === 'ROOM_CLOSED') {
            this._projection = null;
            this.cancelAiSchedule();
            this.stopDraftTimer();
            if (this.autoSave) {
              void this.saveStore.clear();
            }
          }
          this.emit({
            type: 'room_event',
            roomId: result.roomId,
            version: result.version,
            event: result.event,
          });
          return;
        }
        this._projection = result.projection;
        this.lastAiCue = null;
        this.lastAiActionType = undefined;
        this.lastAiBoundary = undefined;
        this.emit({ type: 'ai_cue', cue: null });
        this.syncDraftTimer();
        this.emit({
          type: 'projection',
          requestId: result.requestId,
          roomId: result.roomId,
          version: result.version,
          projection: result.projection,
        });
        if (result.projection.status === 'running') {
          // The following AI batch will persist on its human boundary; do not pay a
          // full-snapshot save while the continuous AI segment is about to start.
          if (this.saveDebounceTimer !== null) {
            clearTimeout(this.saveDebounceTimer);
            this.saveDebounceTimer = null;
          }
          this.aiPausedUntilHumanAction = false;
          this.scheduleNextAiStep();
        } else {
          if (this.autoSave) this.scheduleSave(1500);
          this.cancelAiSchedule();
        }
        return;
      }
      case 'ai_step_result': {
        this.processTelemetryEvents(response.telemetryEvents);
        const outcome = response.outcome;
        this.handleAiOutcome(outcome, outcome.cue ? [outcome.cue] : []);
        return;
      }
      case 'ai_batch_result': {
        this.processTelemetryEvents(response.telemetryEvents);
        const outcome = response.outcome;
        const cues = outcome.cues ?? (outcome.cue ? [outcome.cue] : []);
        this.handleAiOutcome(outcome, cues);
        return;
      }
      case 'draft_tick_result': {
        if (response.changed && response.projection) {
          this._projection = response.projection;
          this.syncDraftTimer();
          this.emit({
            type: 'projection',
            roomId: this.roomId,
            version: response.version,
            projection: response.projection,
          });
          if (this.autoSave) {
            this.scheduleSave(100);
          }
          if (response.projection.status === 'running') {
            this.aiPausedUntilHumanAction = false;
            this.scheduleNextAiStep();
          }
        }
        return;
      }
      case 'encoded_snapshot': {
        this.processTelemetryEvents(response.telemetryEvents);
        const pending = this.pendingSnapshots.get(response.id);
        if (pending) {
          this.pendingSnapshots.delete(response.id);
          pending.resolve(response.encoded);
        }
        return;
      }
      case 'snapshot_error': {
        const pending = this.pendingSnapshots.get(response.id);
        if (pending) {
          this.pendingSnapshots.delete(response.id);
          pending.reject(new Error(response.message));
        }
      }
    }
  }

  private handleAiOutcome(
    outcome: LocalAiStepOutcome | LocalAiBatchOutcome,
    cues: RoomAiCue[],
  ): void {
    this.aiStepInFlight = false;
    this.lastAiCue = cues.length ? cues[cues.length - 1]! : outcome.cue;
    this.lastAiActionType = outcome.actionType;
    this.lastAiBoundary = 'boundary' in outcome ? outcome.boundary : undefined;
    if (cues.length) {
      for (const cue of cues) this.emit({ type: 'ai_cue', cue });
    } else {
      this.emit({ type: 'ai_cue', cue: outcome.cue });
    }
    if (outcome.acted || outcome.projection.status === 'ended') {
      this._projection = outcome.projection;
      this.emit({
        type: 'projection',
        roomId: this.roomId,
        version: outcome.version,
        projection: outcome.projection,
      });
    }
    const paused =
      outcome.stopped || outcome.error || outcome.projection.status !== 'running';
    if (this.autoSave && paused) {
      this.scheduleSave(0);
    }
    if (paused) {
      this.aiPausedUntilHumanAction = true;
      this.cancelAiSchedule();
    } else {
      this.scheduleNextAiStep();
    }
  }

  private requestEncodedSnapshot(): Promise<string> {
    if (!this.transport) {
      return Promise.reject(new Error('Local transport not initialized'));
    }
    const id = ++this.reqSeq;
    return new Promise<string>((resolve, reject) => {
      this.pendingSnapshots.set(id, { resolve, reject });
      this.transport!.postMessage({ id, type: 'export_encoded_snapshot' });
    });
  }

  private isBatchChunkContinuation(): boolean {
    return this.lastAiBoundary === 'max_steps' || this.lastAiBoundary === 'time_budget';
  }

  private computeAiStepDelay(): number {
    if (this.fixedAiStepDelayMs !== undefined) return this.fixedAiStepDelayMs;
    if (this.isBatchChunkContinuation()) return 0;
    if (this.lastAiCue?.confirmed) return [260, 650, 320][this.aiSpeed]!;
    if (this.lastAiActionType === 'stage_attack_card') return [60, 280, 140][this.aiSpeed]!;
    return [0, 240, 120][this.aiSpeed]!;
  }

  private scheduleNextAiStep(): void {
    this.cancelAiSchedule();
    if (
      this.destroyed ||
      !this.transport ||
      this._projection?.status !== 'running' ||
      this.aiPausedUntilHumanAction ||
      this.aiStepInFlight
    ) {
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    const delay = this.computeAiStepDelay();
    const fire = () => {
      if (
        this.destroyed ||
        !this.transport ||
        this._projection?.status !== 'running' ||
        this.aiPausedUntilHumanAction ||
        this.aiStepInFlight
      ) {
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      this.aiStepInFlight = true;
      this.transport.postMessage({
        id: ++this.reqSeq,
        type: this.batchAiSteps ? 'step_ai_batch' : 'step_ai',
      });
    };

    const scheduleTimer = () => {
      this.aiTimerId = setTimeout(() => {
        this.aiTimerId = null;
        fire();
      }, delay);
    };
    const browserFrame =
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function' &&
      this.fixedAiStepDelayMs === undefined &&
      !this.isBatchChunkContinuation();
    if (browserFrame && this.aiSpeed !== 0) {
      this.aiFrameId = window.requestAnimationFrame(() => {
        this.aiFrameId = null;
        scheduleTimer();
      });
    } else {
      scheduleTimer();
    }
  }

  private cancelAiSchedule(): void {
    if (this.aiFrameId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.aiFrameId);
      this.aiFrameId = null;
    }
    if (this.aiTimerId !== null) {
      clearTimeout(this.aiTimerId);
      this.aiTimerId = null;
    }
  }

  private syncDraftTimer(): void {
    if (
      this._projection?.status === 'draft' &&
      typeof this._projection.draft?.deadlineAt === 'number'
    ) {
      if (this.draftTimerId === null) {
        this.draftTimerId = setInterval(() => {
          if (this.destroyed || !this.transport) return;
          this.transport.postMessage({
            id: ++this.reqSeq,
            type: 'tick_draft',
            now: Date.now(),
          });
        }, 500);
      }
    } else {
      this.stopDraftTimer();
    }
  }

  private stopDraftTimer(): void {
    if (this.draftTimerId !== null) {
      clearInterval(this.draftTimerId);
      this.draftTimerId = null;
    }
  }

  private scheduleSave(delayMs: number): void {
    if (this.saveDebounceTimer !== null) {
      clearTimeout(this.saveDebounceTimer);
    }
    this.saveDebounceTimer = setTimeout(() => {
      this.saveDebounceTimer = null;
      void this.saveCheckpoint().catch(() => {});
    }, delayMs);
  }

  private attachLifecycleListeners(): void {
    if (typeof document !== 'undefined') {
      this.boundVisibilityHandler = () => {
        if (this.destroyed) return;
        if (document.hidden) {
          this.cancelAiSchedule();
          if (this.autoSave && this._projection) {
            void this.saveCheckpoint().catch(() => {});
          }
        } else if (
          this._projection?.status === 'running' &&
          !this.aiPausedUntilHumanAction &&
          !this.aiStepInFlight
        ) {
          this.scheduleNextAiStep();
        }
      };
      document.addEventListener('visibilitychange', this.boundVisibilityHandler);
    }
    if (typeof window !== 'undefined') {
      this.boundPageHideHandler = () => {
        if (this.destroyed || !this.autoSave || !this._projection) return;
        void this.saveCheckpoint().catch(() => {});
      };
      window.addEventListener('pagehide', this.boundPageHideHandler);
    }
  }

  private detachLifecycleListeners(): void {
    if (this.boundVisibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundVisibilityHandler);
      this.boundVisibilityHandler = null;
    }
    if (this.boundPageHideHandler && typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.boundPageHideHandler);
      this.boundPageHideHandler = null;
    }
  }

  private buildSaveMeta(projection: MatchRoomProjection): Omit<LocalSaveMeta, 'schemaVersion' | 'savedAt'> {
    const hostClient = projection.clients.find((c) => c.id === this.clientId);
    return {
      roomId: projection.roomId,
      roomName: projection.roomName ?? projection.roomId,
      hostClientId: this.clientId,
      hostName: hostClient?.displayName ?? '御主一号',
      status: projection.status,
      round: projection.match?.round,
      phase: projection.match?.phase,
    };
  }

  private setConnectionState(next: RoomConnectionState): void {
    if (this._connectionState === next) return;
    this._connectionState = next;
    this.emit({
      type: 'connection',
      state: next,
      generation: this._connectionGeneration,
    });
  }

  private telemetryQueue = Promise.resolve();

  private processTelemetryEvents(events?: LocalTelemetryEvent[]): void {
    if (!events || events.length === 0) return;
    this.telemetryQueue = this.telemetryQueue.then(async () => {
      for (const ev of events) {
        const settings = await this.telemetryStorage.loadSettings();
        const trace = ev.kind === 'draft' ? ev.draft.trace : ev.trace;
        if (!settings.localRecordEnabled || settings.playerStyleId !== trace.playerStyleId) continue;
        if (ev.kind === 'draft') {
          await this.telemetryStorage.saveDraft(ev.draft);
        } else if (await this.outboxSink.writeCompletedTrace(ev.trace, ev.draftKey)) {
          void flushTelemetryOutbox({ storage: this.telemetryStorage });
        }
      }
    }).catch(() => {});
  }

  private emit(event: RoomSessionEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

export async function createLocalRoomSession(
  createOptions: LocalRoomCreateOptions,
  sessionOptions: LocalRoomSessionOptions = {},
): Promise<LocalRoomSession> {
  const telemetryStorage = sessionOptions.telemetryStorage ?? defaultTelemetryStorage;
  let enrichedOptions = createOptions;
  if (!createOptions.telemetry) {
    try {
      const settings = await telemetryStorage.loadSettings();
      // Starting a new match on this roomId discards any stale draft for the same key
      await telemetryStorage.deleteDraft(createOptions.roomId);
      enrichedOptions = {
        ...createOptions,
        telemetry: {
          enabled: settings.localRecordEnabled,
          playerStyleId: settings.playerStyleId,
          mode: 'offline_ai',
        },
      };
    } catch {
      // Never block local room creation if telemetry storage fails
    }
  }
  const session = new LocalRoomSession(
    { kind: 'create', options: enrichedOptions },
    { ...sessionOptions, telemetryStorage },
  );
  await session.connect();
  return session;
}

export async function resumeLocalRoomSession(
  sessionOptions: LocalRoomSessionOptions = {},
): Promise<LocalRoomSession | null> {
  const saveStore = sessionOptions.saveStore ?? defaultLocalRoomSaveStore;
  const telemetryStorage = sessionOptions.telemetryStorage ?? defaultTelemetryStorage;
  const loaded = await saveStore.load();
  if (!loaded) return null;
  let telemetryRestore: LocalRoomTelemetryRestoreOptions | undefined;
  try {
    const settings = await telemetryStorage.loadSettings();
    const draft = settings.localRecordEnabled
      ? await telemetryStorage.loadDraft(loaded.snapshot.roomId)
      : null;
    telemetryRestore = {
      enabled: settings.localRecordEnabled,
      playerStyleId: settings.playerStyleId,
      mode: 'offline_ai',
      draft: draft?.trace.playerStyleId === settings.playerStyleId ? draft : null,
    };
  } catch {
    telemetryRestore = undefined;
  }
  const session = new LocalRoomSession(
    { kind: 'restore', snapshot: loaded.snapshot, telemetry: telemetryRestore },
    { ...sessionOptions, saveStore, telemetryStorage },
  );
  try {
    await session.connect();
    return session;
  } catch {
    session.destroy();
    await saveStore.clear();
    return null;
  }
}

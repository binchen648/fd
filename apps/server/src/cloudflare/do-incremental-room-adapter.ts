import { performance } from 'node:perf_hooks';
import { createHmac } from 'node:crypto';
import { MatchSession, type DoIncrementalFrame, type DoIncrementalHistory, type DoIncrementalHotBoundary } from '@fd/rules/match-session';
import type { MatchRoom } from '@fd/rules/match-room';
import { sha256 } from './codec';
import { ARCHIVE_ROOT, DO_COLD_BYTES_LIMIT, DO_COLD_FRAME_WORK_LIMIT, DO_COLD_ROW_LIMIT, DoArchiveReader, advancePointer, appendLedger, compactCheckpointFrame, expandCheckpointFrame, initialLedger, sealExecution, verifyExecution, type ChainPointer, type CompactCheckpointFrame, type SealContext } from './do-execution-seal';
import type { DurableRoomStore } from './durable-room-store';

type AbilityCommand = Parameters<MatchSession['dispatchPlayerCommand']>[1];
type NativeAction = { kind: 'command'; command: AbilityCommand } | { kind: 'end_turn' } | { kind: 'consume_directive'; directiveId: string; expectedSequence: number };
type DoAction = NativeAction | { kind: 'step_ai' };
type HumanRequest = { generation: string; clientId: string; reconnectToken: string; requestId: string; expectedRevision: number; action: NativeAction };
type SchedulerRequest = { generation: string; requestId: string; expectedRevision: number };
type Receipt = { generation: string; revision: number; historyRows: number; logicalRecords: number };
type Committed = { sequence: number; duplicate: boolean; result: Receipt };
type Status = MatchRoom['status'];
type HotRoom = {
  telemetrySeatIds?: string[];
  roomId: string; generation: string; status: Status;
  clients: Parameters<MatchRoom['restoreClients']>[0]; seats: MatchRoom['seats'];
  session: DoIncrementalHotBoundary;
};
type FrameProof = {
  roomId: string; generation: string; packId: string;
  previous: ChainPointer; frame: CompactCheckpointFrame;
};
type SignedFrame = ReturnType<typeof sealExecution<FrameProof>>;
type SignedHotRoom = ReturnType<typeof sealExecution<{ context: SealContext; hot: HotRoom; archiveMac: string }>>;
type HistoryRow = { kind: 'delta'; append: DoIncrementalHistory } | { kind: 'checkpoint'; proof: SignedFrame };
const ROW_TARGET_BYTES = 512 * 1024;
const BATCH_LIMIT = 32;

function emptyAppend(): DoIncrementalHistory { return { logs: [], replay: [], battles: [], runtimeEvents: [], nativeLogs: [], processedUpdates: [] }; }

function batchHistory(append: DoIncrementalHistory): HistoryRow[] {
  // Preserve order within each native stream, never cut off a batch mid-commit.
  // A 512 KiB target leaves ample room under the store's 1 MiB row/page cap.
  const rows: HistoryRow[] = [];
  let delta = emptyAppend(), estimate = 150;
  const flush = () => {
    if (delta.logs.length || delta.replay.length || delta.battles.length || delta.runtimeEvents.length || delta.nativeLogs.length || delta.processedUpdates.length) rows.push({ kind: 'delta', append: delta });
    delta = emptyAppend(); estimate = 150;
  };
  function appendTo<K extends keyof DoIncrementalHistory>(key: K, records: DoIncrementalHistory[K]) {
    for (const record of records) {
      const bytes = Buffer.byteLength(JSON.stringify(record)) + 1;
      if (bytes + 150 > ROW_TARGET_BYTES) throw new Error('Native record exceeds durable row limit');
      if (estimate + bytes > ROW_TARGET_BYTES) flush();
      (delta[key] as Array<typeof record>).push(record);
      estimate += bytes;
    }
  }
  appendTo('logs', append.logs); appendTo('replay', append.replay); appendTo('battles', append.battles);
  appendTo('runtimeEvents', append.runtimeEvents); appendTo('nativeLogs', append.nativeLogs); appendTo('processedUpdates', append.processedUpdates);
  flush();

  if (!rows.length) rows.push({ kind: 'delta', append: emptyAppend() });
  if (rows.length > BATCH_LIMIT || rows.some(row => Buffer.byteLength(JSON.stringify(row)) > ROW_TARGET_BYTES)) {
    throw new Error('Native transition exceeds one atomic durable batch');
  }
  return rows;
}

/** Runtime adapter only. No routes, socket operations, or untrusted snapshot imports. */
export class DoIncrementalRoomAdapter {
  private quarantined = false;

  private constructor(
    private readonly room: MatchRoom,
    private readonly store: DurableRoomStore,
    readonly generation: string,
    private head: ChainPointer,
    private ledger = initialLedger(),
    private decodedBytes = 0,
    private expandedFrameBytes = 0,
  ) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(generation)) throw new Error('Invalid durable room generation');
  }

  static initialize(room: MatchRoom, store: DurableRoomStore, generation: string): DoIncrementalRoomAdapter {
    if (store.head()) throw new Error('Durable room already initialized');
    if (!room.session || !room.manualAiSteps || room.status !== 'running' || room.session.replay.length > 2) {
      throw new Error('Durable genesis requires a new, active manually paced room');
    }
    const owner = new DoIncrementalRoomAdapter(room, store, generation, { sequence: 0, tip: ARCHIVE_ROOT });
    const prior = room.session;
    const initial = prior.stageDoIncremental();
    try {
      const { hot } = initial.snapshot();
      const append = { logs: prior.logs, replay: prior.replay, battles: prior.battleHistory,
        runtimeEvents: prior.state.abilityRuntime!.events, nativeLogs: prior.state.log,
        processedUpdates: [{kind:'replace' as const,ids:prior.state.abilityRuntime!.processedEvents}] };
      const rows = batchHistory(append);
      const next = owner.sealStep(hot, 'running', sha256(JSON.stringify(initial.pack)), append, rows);
      const saved = store.commit({
        actor: sha256(JSON.stringify(['genesis', generation])), requestId: generation, command: { kind: 'genesis', generation },
        expectedSequence: 0, pack: initial.pack, hot: next.seal, entries: rows, result: null, advanceMs: 0,
      });
      owner.verifyCommittedHead(next.context, next.seal, saved.sequence);
      owner.head = next.context.head;
      owner.ledger = next.context.ledger;
      owner.decodedBytes = next.context.decodedBytes;
      room.session = initial.publish();
      return owner;
    } catch (error) { initial.discard(); throw error; }
  }

  /** Server-only fresh restore. room supplies its provisioned persistence secret. */
  static open(room: MatchRoom, store: DurableRoomStore, generation: string, reader: DoArchiveReader): DoIncrementalRoomAdapter {
    const loaded = store.load<SignedHotRoom>();
    if (room.session || !loaded) throw new Error('Unknown or unsupported durable room generation');
    const secret = room.getPersistenceContext().persistenceSecret;
    if (!secret) throw new Error('Missing provisioned durable runtime secret');
    const { context, hot, archiveMac } = verifyExecution(secret, 'boundary', loaded.hot);
    if (context.roomId !== room.roomId || context.generation !== generation || context.packId !== loaded.head.packId ||
      context.head.sequence !== loaded.head.sequence || context.head.tip !== loaded.head.tip ||
      hot.roomId !== room.roomId || hot.generation !== generation || !['running', 'ended'].includes(hot.status) ||
      context.revision !== hot.session.state.abilityRuntime?.revision ||
      !Number.isSafeInteger(context.parent.sequence) || context.parent.sequence < 0 ||
      context.parent.sequence >= context.head.sequence || context.head.sequence - context.parent.sequence > BATCH_LIMIT) {
      throw new Error('Invalid durable room execution context');
    }
    const archive = emptyAppend();
    let ledger = initialLedger(), sawParent = false, expandedFrameBytes = 0;
    const walkStarted = performance.now();
    const decodedBytes = reader.walk<HistoryRow>(loaded.head, (row, previous) => {
      if (previous.sequence === context.parent.sequence) {
        if (previous.tip !== context.parent.tip) throw new Error('Wrong durable archive parent');
        sawParent = true;
      }
      if (row?.kind === 'delta') {
        ledger = appendLedger(ledger, row.append);
        archive.logs.push(...row.append.logs);
        archive.replay.push(...row.append.replay);
        archive.battles.push(...row.append.battles);
        archive.runtimeEvents.push(...row.append.runtimeEvents);
        archive.nativeLogs.push(...row.append.nativeLogs);
        archive.processedUpdates.push(...row.append.processedUpdates);
      } else if (row?.kind === 'checkpoint') {
        const proof = verifyExecution(secret, 'frame', row.proof);
        if (proof.roomId !== room.roomId || proof.generation !== generation || proof.packId !== loaded.head.packId ||
            proof.previous.sequence !== previous.sequence || proof.previous.tip !== previous.tip ||
            !Number.isSafeInteger(proof.frame?.expandedBytes) || proof.frame.expandedBytes < 1)
          throw new Error('Bad durable checkpoint context');
        expandedFrameBytes += proof.frame.expandedBytes;
        if (expandedFrameBytes > DO_COLD_FRAME_WORK_LIMIT) throw new Error('Durable checkpoint expansion exceeds recovery budget');
        const checkpoint = expandCheckpointFrame<DoIncrementalFrame>(proof.frame);
        if (checkpoint.hot.checkpointId !== checkpoint.checkpoint.id ||
            checkpoint.hot.logCount > ledger.logs.count || checkpoint.hot.replayCount > ledger.replay.count ||
            checkpoint.hot.battleCount > ledger.battles.count || checkpoint.hot.runtimeEventCount > ledger.runtimeEvents.count ||
            checkpoint.hot.nativeLogCount > ledger.nativeLogs.count ||
            archive.replay[checkpoint.hot.replayCount - 1]?.id !== checkpoint.checkpoint.id)
          throw new Error('Bad durable checkpoint witness');
      } else throw new Error('Invalid durable archive row');
    });
    if (!sawParent || decodedBytes !== context.decodedBytes || expandedFrameBytes !== context.expandedFrameBytes ||
        JSON.stringify(ledger) !== JSON.stringify(context.ledger))
      throw new Error('Invalid durable ordered stream roots or byte count');
    console.log(JSON.stringify({
      event: 'fd.do.archive_walk', roomId: room.roomId, generation,
      historySequence: loaded.head.sequence, walkMs: Math.round((performance.now() - walkStarted) * 10) / 10,
      decodedBytes, expandedFrameBytes,
    }));
    const owner = new DoIncrementalRoomAdapter(room, store, generation, context.head, ledger, decodedBytes, expandedFrameBytes);
    const session = MatchSession.openDoBoundary(hot.session, loaded.pack, archive, secret, { context, mac: archiveMac });
    room.restoreTelemetrySeats(hot.telemetrySeatIds);
    room.restoreClients(hot.clients);
    room.seats = structuredClone(hot.seats);
    room.status = hot.status;
    room.session = session;
    return owner;
  }

  project(generation: string, id: string, token: string) {
    this.authenticate(generation, id, token);
    return this.room.getProjection(id);
  }

  submit(request: HumanRequest): Committed {
    this.authenticate(request.generation, request.clientId, request.reconnectToken);
    const player = this.room.seats.find(seat => seat.clientId === request.clientId && seat.controller === 'human');
    if (request.action.kind === 'consume_directive') {
      if (request.clientId !== this.room.hostClientId) throw new Error('Host permission required');
    } else if (!player) throw new Error('Client does not control a human seat');
    if (!this.room.clients.some(client => client.id === request.clientId && client.connected)) throw new Error('Client is disconnected');
    const actor = sha256(JSON.stringify(['human', this.generation, request.clientId]));
    const out = this.advance(actor, request.requestId, request.expectedRevision, request.action, player?.playerId);
    if (!out) throw new Error('Native command made no durable advancement');
    return out;
  }

  /** Call only from the trusted room scheduler, never a client request parser. */
  stepAi(request: SchedulerRequest): Committed | undefined {
    if (request.generation !== this.generation) throw new Error('Stale durable generation');
    return this.advance(sha256(JSON.stringify(['scheduler', this.generation])),
      request.requestId, request.expectedRevision, { kind: 'step_ai' });
  }

  private authenticate(generation: string, clientId: string, reconnectToken: string) {
    if (this.quarantined) throw new Error('Durable room requires authenticated cold recovery');
    if (generation !== this.generation) throw new Error('Stale durable generation');
    this.room.authenticateClient(clientId, reconnectToken);
  }

  private wrap(session: DoIncrementalHotBoundary, status: Status): HotRoom {
    return {
      ...this.room.telemetrySnapshot(),
      roomId: this.room.roomId, generation: this.generation, status, session,
      clients: this.room.clients.map(client => ({ ...client, reconnectToken: this.room.getIssuedCredential(client.id) })),
      seats: structuredClone(this.room.seats),
    };
  }

  private sealStep(hot: DoIncrementalHotBoundary, status: Status, packId: string, append: DoIncrementalHistory, entries: readonly HistoryRow[]) {
    const decodedBytes = entries.reduce((total, entry) => total + Buffer.byteLength(JSON.stringify(entry)), this.decodedBytes);
    const expandedFrameBytes = entries.reduce((total, entry) => total + (entry.kind === 'checkpoint' ? entry.proof.value.frame.expandedBytes : 0), this.expandedFrameBytes);
    if (decodedBytes > DO_COLD_BYTES_LIMIT || expandedFrameBytes > DO_COLD_FRAME_WORK_LIMIT ||
        this.head.sequence + entries.length > DO_COLD_ROW_LIMIT)
      throw new Error('Native transition exceeds durable archive recovery budget');
    const context = {
      roomId: this.room.roomId, generation: this.generation, packId, revision: hot.state.abilityRuntime!.revision,
      parent: this.head, head: advancePointer(this.head, entries), ledger: appendLedger(this.ledger, append), decodedBytes, expandedFrameBytes,
    };
    const secret = this.room.getPersistenceContext().persistenceSecret;
    if (!secret) throw new Error('Missing provisioned durable runtime secret');
    const archiveMac = createHmac('sha256', secret).update(JSON.stringify(['fd-do/native-archive/v1', context, hot.mac])).digest('hex');
    return { context, seal: sealExecution(secret, 'boundary', { context, hot: this.wrap(hot, status), archiveMac }) };
  }

  private verifyCommittedHead(context: SealContext, seal: SignedHotRoom, savedSequence: number): void {
    const head = this.store.head();
    if (savedSequence !== context.head.sequence || head?.sequence !== context.head.sequence ||
        head.tip !== context.head.tip || head.packId !== context.packId || head.hotDigest !== sha256(JSON.stringify(seal)))
      throw new Error('Committed execution disagrees with authenticated durable head');
  }

  private advance(actor: string, requestId: string, expectedRevision: number, action: DoAction, playerId?: string): Committed | undefined {
    if (this.quarantined) throw new Error('Durable room requires authenticated cold recovery');
    const command = { expectedRevision, action };
    const stored = this.store.receipt<Receipt>(actor, requestId, command);
    if (stored) return { sequence: stored.sequence, result: stored.result, duplicate: true };
    const committed = this.room.session;
    const dbHead = this.store.head();
    if (!committed || this.room.status !== 'running' || !Number.isSafeInteger(expectedRevision)
      || expectedRevision !== committed.state.abilityRuntime?.revision || dbHead?.sequence !== this.head.sequence ||
      dbHead.tip !== this.head.tip) {
      throw new Error('Stale durable revision or sequence');
    }
    if (action.kind === 'consume_directive') {
      // host:N indexes may shift without advancing the gameplay revision.
      if (action.expectedSequence !== this.head.sequence) throw new Error('Stale host directive sequence');
      const pending=this.room.getProjection(this.room.hostClientId).match?.directives;
      if (!pending?.some(d=>d.id===action.directiveId && d.status==='pending' && d.kind==='host_adjudicated')) {
        throw new Error('Host directive is not pending');
      }
    }
    const start = performance.now();
    const staged = committed.stageDoIncremental();
    try {
      const runtime = staged.candidate;
      if (action.kind === 'step_ai') {
        const ai = runtime.stepAiOnce(true);
        if (!ai.acted && ai.pauseReason !== 'match_complete') { staged.discard(); return undefined; }
      } else if (action.kind === 'consume_directive') {
        if (!runtime.consumeDirective(action.directiveId)) throw new Error('Native host directive rejected');
      } else {
        if (!playerId) throw new Error('Missing authenticated acting seat');
        const change = action.kind === 'command' ? runtime.dispatchPlayerCommand(playerId, action.command) : runtime.passPriority(playerId);
        if (!change.ok) throw new Error(change.rejection?.message ?? 'Native command rejected');
      }
      const status = runtime.stopReason === 'match_complete' ? 'ended' : 'running';
      const { hot, append } = staged.snapshot();
      const entries = batchHistory(append);
      let previous = advancePointer(this.head, entries);
      const secret = this.room.getPersistenceContext().persistenceSecret;
      if (!secret) throw new Error('Missing provisioned durable runtime secret');
      for (const frame of staged.frames) {
        const row: HistoryRow = { kind: 'checkpoint', proof: sealExecution(secret, 'frame', {
          roomId: this.room.roomId, generation: this.generation, packId: dbHead.packId, previous, frame: compactCheckpointFrame(frame),
        }) };
        if (Buffer.byteLength(JSON.stringify(row)) > ROW_TARGET_BYTES) throw new Error('Durable checkpoint row exceeds byte budget');
        entries.push(row);
        previous = advancePointer(previous, [row]);
      }
      if (entries.length > BATCH_LIMIT) throw new Error('Native transition exceeds one atomic durable batch');
      const next = this.sealStep(hot, status, dbHead.packId, append, entries);
      const result = {
        generation: this.generation, revision: runtime.state.abilityRuntime!.revision,
        historyRows: entries.length, logicalRecords: append.logs.length + append.replay.length + append.battles.length + append.runtimeEvents.length + append.nativeLogs.length + append.processedUpdates.length + staged.frames.length,
      };
      const saved = this.store.commit({
        actor, requestId, command, expectedSequence: this.head.sequence, pack: staged.pack,
        hot: next.seal, entries, result, advanceMs: performance.now() - start,
      });
      if (saved.duplicate) { staged.discard(); return saved; }
      // The database transaction has committed. If the authenticated readback
      // disagrees or cannot be read, fail closed; do not claim it was rolled back.
      this.quarantined = true;
      this.verifyCommittedHead(next.context, next.seal, saved.sequence);
      this.head = next.context.head;
      this.ledger = next.context.ledger;
      this.decodedBytes = next.context.decodedBytes;
      this.expandedFrameBytes = next.context.expandedFrameBytes;
      this.room.session = staged.publish();
      this.room.status = status;
      this.quarantined = false;
      return saved;
    } catch (error) { staged.discard(); throw error; }
  }
}

/** Isolated local-only proof, never a player transport or deployment entrypoint. */
import { createMatchRoom } from '@fd/rules/match-room';
import { MatchSession } from '@fd/rules/match-session';
import { DurableRoomStore } from './durable-room-store.ts';
import { DoIncrementalRoomAdapter } from './do-incremental-room-adapter.ts';
import { DoArchiveReader } from './do-execution-seal.ts';
import { configFor, families, clients, watcher, buildRoom, hotPathGuard, openPending, assertPrivacy,
  buildPendingRequest, assertSettled, requirement } from './cf-do-native-scenarios.mjs';

const generation = 'phase-one-native';
let boot;
const key = new Uint8Array(32).fill(41); // fixed test fixture, not used in a production room
const answered = (value, status = 200) => Response.json(value, { status });

export default {
  fetch(request, env) {
    const path = /^\/f\/([a-z0-9-]+)\/([a-z0-9-]+)\/(prepare|resume)(\/behavioral-only)?$/.exec(new URL(request.url).pathname);
    if (!path || !families.includes(path[2]) || request.method !== 'POST') return answered({ ok: false }, 404);
    const id = env.PROBE_ROOMS.idFromName(path[1] + ':' + path[2]);
    return env.PROBE_ROOMS.get(id).fetch(request);
  },
};
function throws(fn, label, pattern) {
  let failure = false;
  try { fn(); } catch (error) { failure = !pattern || pattern.test(String(error)); }
  requirement(failure, label);
}
function open(storage, roomId, family, expected = generation, storageRoomId = roomId) {
  const room = createMatchRoom(configFor(roomId, family));
  const store = new DurableRoomStore(storage, key, storageRoomId);
  const reader = new DoArchiveReader(storage, key, storageRoomId);
  const adapter = DoIncrementalRoomAdapter.open(room, store, expected, reader);
  return { room, store, adapter };
}
function hotPathEvidence(guard, mode) {
  const e = guard.evidence;
  if (guard.hits.length) console.error('[fd-native-hot-path-stack]', JSON.stringify(guard.hits));
  requirement(e.executions > 0, 'no measured native executions');
  if (mode === 'strict') requirement(e.legacySnapshots === 0 && e.stateSerializations === 0 && e.historyCopies === 0,
    'hot path touched whole native state/history ' + JSON.stringify(e));
  return e;
}
function assertHistory(room, marker) {
  const session = room.session, state = session.state, r = state.abilityRuntime;
  requirement(r.events[marker.eventIndex]?.tag === marker.marker &&
    r.processedEvents[marker.processedIndex] === marker.marker &&
    state.log[marker.gameLogIndex]?.message === marker.marker &&
    session.logs[marker.sessionLogIndex]?.message === marker.marker,
    'native recovery lost a preserved ledger prefix');
}
function beat(storage, room, request, adapter, store, guard) {
  const before = store.head();
  const live = room.session;
  const view = room.getProjection(request.clientId);
  storage.sql.exec("CREATE TRIGGER fail_fd_native_head BEFORE UPDATE ON fd_room_rows WHEN NEW.id='head' BEGIN SELECT RAISE(ABORT,'fixture-write-interruption'); END");
  try { throws(() => guard.run(() => adapter.submit(request)), 'storage interruption produced a success receipt', /fixture-write-interruption/); }
  finally { storage.sql.exec('DROP TRIGGER fail_fd_native_head'); }
  requirement(room.session === live &&
    JSON.stringify(room.getProjection(request.clientId)) === JSON.stringify(view) &&
    JSON.stringify(store.head()) === JSON.stringify(before), 'storage interruption changed live or durable state');
  return true;
}

function diskDenials(storage, roomId, family, store) {
  const get = name => storage.sql.exec('SELECT data FROM fd_room_rows WHERE id = ?', name).toArray()[0]?.data;
  const restore = (name, data) => storage.sql.exec('INSERT INTO fd_room_rows(id,data) VALUES(?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data', name, data);
  const one = get('history:1'), two = get('history:2');
  const before = store.head();
  requirement(one && two && before.sequence >= 2, 'fixture missing two committed history rows');
  function caseOf(operate, reset) {
    operate();
    try { throws(() => open(storage, roomId, family), 'altered durable archive yielded a success receipt'); }
    finally { reset(); }
    requirement(JSON.stringify(store.head()) === JSON.stringify(before), 'invalid archive changed trusted head');
    return true;
  }
  const mutated = new Uint8Array(one.slice(0)); mutated[mutated.length - 1] ^= 1;
  const erased = caseOf(() => storage.sql.exec('DELETE FROM fd_room_rows WHERE id = ?', 'history:1'), () => restore('history:1', one));
  const changed = caseOf(() => restore('history:1', mutated), () => restore('history:1', one));
  const swapped = caseOf(() => storage.transactionSync(() => {
    restore('history:1', two); restore('history:2', one);
  }), () => storage.transactionSync(() => { restore('history:1', one); restore('history:2', two); }));
  throws(() => open(storage, roomId, family, generation, roomId + '-different'), 'cross-room storage accepted');
  throws(() => open(storage, roomId, family, 'generation-two'), 'cross-generation boundary accepted');
  return { erased, changed, swapped, crossRoom: true, crossGeneration: true };
}

export class NativeProbe {
  constructor(ctx, env) { this.ctx = ctx; this.input = env.FD_NATIVE_INPUT; }
  async fetch(request) {
    boot ??= crypto.randomUUID();
    const [, , run, family, phase, mode = 'strict'] = new URL(request.url).pathname.split('/');
    const storage = this.ctx.storage, roomId = 'native-' + run + '-' + family;
    try {
      requirement(typeof this.input === 'string' && /^[a-f0-9]{40}(?::[a-f0-9]{64})?$/.test(this.input), 'label the exact checkout inputs via FD_NATIVE_INPUT');
      requirement(typeof MatchSession.prototype.stageDoIncremental === 'function', 'bundle did not use staged local runtime');
      storage.sql.exec('CREATE TABLE IF NOT EXISTS fd_native_fixture (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)');
      if (phase === 'prepare') {
        const checkpoint = buildRoom(roomId, family);
        const { room, setup, marker, eventIndex, processedIndex, gameLogIndex, sessionLogIndex } = checkpoint;
        requirement(Object.getPrototypeOf(room.session) === MatchSession.prototype, 'conflicting runtime modules in bundle');
        const store = new DurableRoomStore(storage, key, roomId);
        // Positive control: prove the instrumentation can actually see each
        // prohibited whole-state/history operation, outside the measured path.
        const control = hotPathGuard(room, checkpoint);
        control.run(() => {
          JSON.stringify(room.session.state);
          structuredClone(room.session.logs);
          room.session.state.log.slice();
          throws(() => room.session.serializeSession(), 'legacy snapshot guard not armed', /unexpected legacy full snapshot/);
        });
        requirement(control.evidence.legacySnapshots === 1 && control.evidence.stateSerializations === 1 &&
          control.evidence.historyCopies >= 3, 'negative metrics were not calibrated');
        const adapter = DoIncrementalRoomAdapter.initialize(room, store, generation);
        const guard = hotPathGuard(room, checkpoint);
        const d = openPending(room, adapter, guard, family, setup, generation);
        const evidence = hotPathEvidence(guard, mode);
        assertHistory(room, checkpoint);
        if (family.startsWith('ordinary')) {
          requirement(d?.result?.revision === room.session.state.abilityRuntime.revision, 'no ordinary committed receipt');
          return answered({ ok: true, input: this.input, mode, phase, family, boot, evidence, sequence: store.head().sequence, battleResults: room.session.battleHistory.length });
        }
        assertPrivacy(room, adapter, generation, d.controllerId);
        const meta = { setup, marker, eventIndex, processedIndex, gameLogIndex, sessionLogIndex, boot, decisionId: d.id,
          input: this.input, mode, expectedSequence: store.head().sequence, expectedRevision: room.session.state.abilityRuntime.revision };
        storage.sql.exec('INSERT INTO fd_native_fixture VALUES(1, ?)', JSON.stringify(meta));
        return answered({ ok: true, input: this.input, mode, phase, family, boot, evidence, sequence: meta.expectedSequence,
          ownerPrivacy: true });
      }
      const row = storage.sql.exec('SELECT data FROM fd_native_fixture WHERE id = 1').toArray()[0];
      requirement(row, 'missing cold fixture');
      const meta = JSON.parse(row.data);
      requirement(boot !== meta.boot && this.input === meta.input && mode === meta.mode, 'cold proof requires a fresh isolate with identical inputs');
      const { room, store, adapter } = open(storage, roomId, family);
      assertHistory(room, meta);
      const before = room.session.state.abilityRuntime;
      requirement(store.head()?.sequence === meta.expectedSequence && before.revision === meta.expectedRevision &&
        before.pendingDecision?.id === meta.decisionId, 'cold reopen changed the native choice');
      assertPrivacy(room, adapter, generation, before.pendingDecision.controllerId);
      const request = buildPendingRequest(room, family, meta.setup, generation);
      const guard = hotPathGuard(room, meta);
      const interrupted = beat(storage, room, request, adapter, store, guard);
      const wrongOwner = clients.find(id => id !== request.clientId);
      throws(() => adapter.submit({ ...request, clientId: wrongOwner, reconnectToken: room.getIssuedCredential(wrongOwner) }),
        'another viewer committed the private selection');
      throws(() => adapter.submit({ ...request, generation: 'generation-two' }), 'wrong generation committed');
      throws(() => adapter.submit({ ...request, reconnectToken: room.getIssuedCredential(watcher) }), 'wrong token committed');
      const negative = diskDenials(storage, roomId, family, store);
      const beforeCount = before.events.length;
      const receipt = guard.run(() => adapter.submit(request));
      const settledState = room.session;
      requirement(!receipt.duplicate && receipt.result.revision > meta.expectedRevision &&
        receipt.sequence > meta.expectedSequence, 'expected a single fresh commit after the interrupted write');
      const duplicate = guard.run(() => adapter.submit(request));
      requirement(duplicate.duplicate && duplicate.sequence === receipt.sequence && room.session === settledState,
        'retry advanced or repeated native effects');
      throws(() => adapter.submit({ ...request, requestId: 'native-final-stale' }), 'old decision/expected revision advanced');
      let finalSequence = receipt.sequence;
      // This real drawn card may have a native follow-on phase window; close
      // it through an offered command, not by mutating away authority.
      if (family === 'close-draw-play' && room.session.state.abilityRuntime.pendingBattleCloseDrawPlayTransaction) {
        const target = room.session.getPlayerView('p2');
        const finish = target.legalActions.find(a => a.type === 'decline_this_window' && a.windowId === target.responseWindow?.id);
        requirement(target.responseWindow?.kind === 'drawn_card_phase' && finish, 'unexpected additional drawn-card continuation');
        const follow = { ...request, expectedRevision: room.session.state.abilityRuntime.revision, requestId: 'native-finish-drawn-phase',
          action: { kind: 'command', command: finish } };
        finalSequence = guard.run(() => adapter.submit(follow)).sequence;
      }
      assertSettled(room, family, meta.setup, beforeCount);
      const fresh = open(storage, roomId, family);
      assertHistory(fresh.room, meta);
      assertSettled(fresh.room, family, meta.setup, beforeCount);
      requirement(fresh.store.head().sequence === finalSequence, 'cold verification advanced durable history');
      const evidence = hotPathEvidence(guard, mode);
      return answered({ ok: true, input: this.input, mode, phase, family, boot, preparedBoot: meta.boot, evidence, coldRestored: true,
        ownerPrivacy: true, interrupted, negative, once: true, sequence: finalSequence, failures: store.metrics().failures });
    } catch (error) {
      // Reports labels and generic runtime reasons only; never snapshots, credentials, or private rows.
      console.error('[fd-native-workerd]', family, phase, String(error).slice(0, 400));
      return answered({ ok: false, family, phase, error: String(error).slice(0, 400) }, 500);
    }
  }
}

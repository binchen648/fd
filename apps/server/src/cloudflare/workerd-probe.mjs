/** Local integration fixture. This is never a public Worker router. */
import { DurableRoomStore } from './durable-room-store.ts';
export default {
  fetch(request, env) {
    const id = env.ROOMS.idFromName(new URL(request.url).pathname);
    return env.ROOMS.get(id).fetch(request);
  },
};
export class StoreProbe {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(request) {
    const key = new Uint8Array(32).fill(7), room = this.ctx.id.toString();
    const store = new DurableRoomStore(this.ctx.storage, key, room);
    const input = { actor: 'p1', requestId: 'one', command: { type: 'pass' }, expectedSequence: 0,
      pack: { immutable: true }, hot: { revision: 1, logs: ['private'] },
      entries: [{ public: 1 }, { private: 2 }], result: { ok: true }, advanceMs: 45 };
    const initialWrites = store.io.writes;
    const result = store.commit(input);
    const firstCounters = store.metrics();
    if (firstCounters.rowsWritten !== store.io.writes - initialWrites) throw Error('initial storage accounting mismatch');
    const duplicate = store.commit(input);
    const fresh = new DurableRoomStore(this.ctx.storage, key, room);
    const page = fresh.page(1, 1);
    const restored = fresh.load();
    const metrics = fresh.metrics();
    if (restored.hot.revision !== 1 || page.entries.length !== 1 || !duplicate.duplicate) throw Error('restore mismatch');
    if (metrics.rowsWritten !== store.io.writes) throw Error('storage accounting mismatch');
    // Trigger actual SQLite rollback after writing candidate hot state.
    this.ctx.storage.sql.exec("CREATE TRIGGER fail_head BEFORE UPDATE ON fd_room_rows WHEN NEW.id='head' BEGIN SELECT RAISE(ABORT,'injected'); END");
    let rejected = false;
    try { fresh.commit({ ...input, requestId: 'two', expectedSequence: 2, hot: { revision: 2 }, entries: [{ newer: true }] }); }
    catch { rejected = true; }
    if (!rejected || fresh.load().hot.revision !== 1 || fresh.head().sequence !== 2 || fresh.receipt('p1', 'two', input.command)) throw Error('rollback mismatch');
    const failed = fresh.metrics();
    if (failed.requests !== 3 || failed.failures !== 1 || failed.duplicates !== 1) throw Error('metrics mismatch');
    return Response.json({ result, firstCounters, metrics, failed, restoredRevision: restored.hot.revision,
      physicalWrites: store.io.writes, rollbackVerified: rejected, pageVerified: true });
  }
}

import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { DurableRoomStore } from './durable-room-store';
import { sqliteStorage } from './sqlite-test-storage';

function fixture() {
  const db = new DatabaseSync(':memory:'), key = randomBytes(32), storage = sqliteStorage(db);
  const store = new DurableRoomStore(storage, key, 'room');
  const input = { actor: 'p1', requestId: 'one', command: { type: 'pass' }, expectedSequence: 0,
    pack: { id: 'pack' }, hot: { revision: 1, private: 'secret hand' },
    entries: [{ event: 'a' }, { event: 'b' }], result: { ok: true }, advanceMs: 42 };
  return { db, key, storage, store, input };
}
it('atomically commits encrypted state, history and receipt and restores on a fresh store', () => {
  const f = fixture();
  try {
    expect(f.store.commit(f.input)).toEqual({ sequence: 2, result: { ok: true }, duplicate: false });
    const restored = new DurableRoomStore(f.storage, f.key, 'room');
    expect(restored.load()?.hot).toEqual(f.input.hot);
    expect(restored.receipt('p1', 'one', f.input.command)?.sequence).toBe(2);
    expect(restored.page(1, 1).entries.map(x => x.payload)).toEqual([f.input.entries[0]]);
    expect(restored.page(2, 32).entries).toHaveLength(1);
    const raw = f.db.prepare('SELECT data FROM fd_room_rows').all();
    expect(JSON.stringify(raw)).not.toContain('secret hand');
    expect(restored.metrics()).toMatchObject({ requests: 1, failures: 0, maxAdvanceMs: 42 });
  } finally { f.db.close(); }
});
it('rejects conflicting identities, stale writes, pack replacement and invalid page budgets', () => {
  const f = fixture();
  try {
    f.store.commit(f.input);
    expect(f.store.commit(f.input).duplicate).toBe(true);
    expect(f.store.head()?.sequence).toBe(2);
    expect(() => f.store.commit({ ...f.input, command: 'different' })).toThrow('conflict');
    expect(() => f.store.commit({ ...f.input, requestId: 'two' })).toThrow('Stale');
    expect(() => f.store.commit({ ...f.input, requestId: 'two', expectedSequence: 2, pack: {} })).toThrow('Immutable');
    expect(f.store.metrics()).toMatchObject({ requests: 5, failures: 3, duplicates: 1 });
    for (const args of [[0, 1], [1, 33], [3, 1], [1, 1, 1]]) {
      expect(() => f.store.page(args[0]!, args[1]!, args[2])).toThrow();
    }
  } finally { f.db.close(); }
});
it('rolls back a failure after hot state writing and persists its failure count', () => {
  const f = fixture();
  try {
    f.store.commit(f.input);
    f.db.exec("CREATE TRIGGER refuse_head BEFORE UPDATE ON fd_room_rows WHEN NEW.id='head' BEGIN SELECT RAISE(ABORT, 'injected'); END");
    expect(() => f.store.commit({ ...f.input, requestId: 'two', expectedSequence: 2, hot: { revision: 2, private: 'changed' } })).toThrow('injected');
    expect(f.store.load()?.hot).toEqual(f.input.hot);
    expect(f.store.receipt('p1', 'two', f.input.command)).toBeUndefined();
    expect(f.store.head()?.sequence).toBe(2);
    expect(f.store.metrics()).toMatchObject({ requests: 2, failures: 1 });
  } finally { f.db.close(); }
});
it('detects missing rows and room substitution', () => {
  const f = fixture();
  try {
    f.store.commit(f.input);
    expect(() => new DurableRoomStore(f.storage, f.key, 'other').load()).toThrow();
    f.db.exec("DELETE FROM fd_room_rows WHERE id='history:2'");
    expect(() => f.store.page(1, 1)).toThrow('Corrupt');
  } finally { f.db.close(); }
});
it('rejects oversized plaintext before committing compressed rows', () => {
  const f = fixture();
  try {
    expect(() => f.store.commit({ ...f.input, hot: { revision: 1, private: 'x'.repeat(9 * 1024 * 1024) } })).toThrow('Plaintext');
    expect(f.store.head()).toBeUndefined();
    expect(f.store.metrics()).toMatchObject({ requests: 1, failures: 1 });
  } finally { f.db.close(); }
});
it('rejects empty batches and counts rejected validation', () => {
  const f = fixture();
  try {
    expect(() => f.store.commit({ ...f.input, entries: [] })).toThrow('Invalid batch');
    expect(() => f.store.commit({ ...f.input, advanceMs: -1 })).toThrow('Invalid batch');
    expect(f.store.metrics()).toMatchObject({ requests: 2, failures: 2 });
  } finally { f.db.close(); }
});
it('binds hot state to head and refuses same-room stale row substitution', () => {
  const f = fixture();
  try {
    f.store.commit(f.input);
    const old = f.db.prepare("SELECT data FROM fd_room_rows WHERE id='hot'").get()!.data as Uint8Array;
    f.store.commit({ ...f.input, requestId: 'two', expectedSequence: 2, hot: { revision: 2, private: 'updated' } });
    f.db.prepare("UPDATE fd_room_rows SET data=? WHERE id='hot'").run(old);
    expect(() => f.store.load()).toThrow('hot state');
  } finally { f.db.close(); }
});
it('enforces a hard verification budget independent of caller limits', () => {
 const f = fixture();
 try {
  f.store.commit(f.input);
  expect(() => f.store.page(1, 1, 2049)).toThrow('Invalid page');
 } finally { f.db.close(); }
});
it('bounds returned plaintext bytes as well as page row count', () => {
 const f = fixture();
 try {
  f.store.commit({ ...f.input, entries: [{ value: 'x'.repeat(600000) }, { value: 'y'.repeat(600000) }] });
  expect(() => f.store.page(1, 2)).toThrow('Page byte budget');
  expect(f.store.page<{value:string}>(2, 1).entries).toHaveLength(1);
 } finally { f.db.close(); }
});
it('rejects history rows that could never fit in a one-item page', () => {
 const f = fixture();
 try {
  expect(() => f.store.commit({ ...f.input, entries: [{ value: 'x'.repeat(1024 * 1024) }] })).toThrow('History row too large');
  expect(f.store.head()).toBeUndefined();
  expect(f.store.metrics()).toMatchObject({ failures: 1 });
 } finally { f.db.close(); }
});

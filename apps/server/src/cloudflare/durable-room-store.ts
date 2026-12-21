import { AuthenticatedCodec, chainHash, sha256 } from './codec';
import type { AtomicStorage, StoreMetrics } from './sql';

const ROOT = '0'.repeat(64);
const MAX_PAGE = 32;
const MAX_ROW = 7 * 1024 * 1024;
interface Head { version: 1; sequence: number; tip: string; packId: string; hotDigest: string }
interface RecordEnvelope<T> { previous: string; digest: string; payload: T }
export interface DurableCounters {
  requests: number; failures: number; duplicates: number; maxAdvanceMs: number;
  hotBytes: number; rowsWritten: number;
}
export interface CommitInput<S, E, R> {
  actor: string; requestId: string; command: unknown; expectedSequence: number;
  pack: unknown; hot: S; entries: readonly E[]; result: R; advanceMs: number;
}
interface Receipt<R> { commandHash: string; sequence: number; result: R }
export interface HistoryPage<T> {
  entries: { sequence: number; previous: string; digest: string; payload: T }[];
  /** This boundary must be authenticated by the caller before using a detached page. */
  boundary: { before: string; after: string; endSequence: number };
}
export class DurableRoomStore {
  private readonly codec: AuthenticatedCodec;
  readonly io: StoreMetrics = { reads: 0, writes: 0, largestRow: 0 };
  constructor(private readonly storage: AtomicStorage, key: Uint8Array, roomId: string) {
    this.codec = new AuthenticatedCodec(key, roomId);
    const existing = new Set(
      [...storage.sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('fd_room_rows','fd_room_metrics')")]
        .map(row => row.name),
    );
    if (!existing.has('fd_room_rows')) {
      storage.sql.exec('CREATE TABLE IF NOT EXISTS fd_room_rows (id TEXT PRIMARY KEY, data BLOB NOT NULL)');
    }
    if (!existing.has('fd_room_metrics')) {
      storage.sql.exec('CREATE TABLE IF NOT EXISTS fd_room_metrics (id INTEGER PRIMARY KEY CHECK(id=1), data BLOB NOT NULL)');
    }
  }
  private read<T>(id: string): T | undefined {
    const cursor = id === 'metrics'
      ? this.storage.sql.exec<{ data: ArrayBuffer | Uint8Array }>('SELECT data FROM fd_room_metrics WHERE id = 1')
      : this.storage.sql.exec<{ data: ArrayBuffer | Uint8Array }>('SELECT data FROM fd_room_rows WHERE id = ?', id);
    const rows = [...cursor];
    this.io.reads += cursor.rowsRead;
    const row = rows[0];
    return row ? this.codec.open<T>(id, new Uint8Array(row.data)) : undefined;
  }
  private write(id: string, value: unknown, insert = false): void {
    const bytes = this.codec.seal(id, value);
    if (bytes.byteLength > MAX_ROW) throw new Error('Encrypted row too large');
    const sql = insert
      ? 'INSERT INTO fd_room_rows (id, data) VALUES (?, ?)'
      : 'INSERT INTO fd_room_rows (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data';
    const cursor = id === 'metrics'
      ? this.storage.sql.exec('INSERT INTO fd_room_metrics VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data', bytes)
      : this.storage.sql.exec(sql, id, bytes);
    this.io.writes += cursor.rowsWritten;
    this.io.largestRow = Math.max(this.io.largestRow, bytes.byteLength);
  }
  private counters(): DurableCounters {
    return this.read<DurableCounters>('metrics') ?? {
      requests: 0, failures: 0, duplicates: 0, maxAdvanceMs: 0, hotBytes: 0, rowsWritten: 0,
    };
  }
  /** Read-only. Counters and diagnostics contain no cards, tokens, or payloads. */
  metrics(): DurableCounters { return this.counters(); }
  head(): Head | undefined { return this.read<Head>('head'); }
  load<S>(): { hot: S; pack: unknown; head: Head } | undefined {
    const head = this.head();
    if (!head) return undefined;
    if (head.version !== 1 || !Number.isSafeInteger(head.sequence) || head.sequence < 0 || !/^[a-f0-9]{64}$/.test(head.tip)) {
      throw new Error('Invalid head');
    }
    const hot = this.read<S>('hot');
    const pack = this.read<unknown>('pack:' + head.packId);
    if (hot === undefined || pack === undefined || sha256(JSON.stringify(hot)) !== head.hotDigest || sha256(JSON.stringify(pack)) !== head.packId) throw new Error('Incomplete hot state');
    return { hot, pack, head };
  }
  /** Lookup before executing Runtime. A caller must authenticate the actor first. */
  receipt<R>(actor: string, requestId: string, command: unknown): Receipt<R> | undefined {
    const receipt = this.read<Receipt<R>>(this.receiptId(actor, requestId));
    if (receipt && receipt.commandHash !== sha256(JSON.stringify(command))) throw new Error('Idempotency key conflict');
    return receipt;
  }
  private receiptId(actor: string, requestId: string): string {
    if (!actor || actor.length > 128 || !requestId || requestId.length > 128) throw new Error('Invalid receipt identity');
    return 'receipt:' + sha256(JSON.stringify([actor, requestId]));
  }
  commit<S, E, R>(input: CommitInput<S, E, R>): { sequence: number; result: R; duplicate: boolean } {
    let failed = false;
    try {
      return this.storage.transactionSync(() => {
        const m = this.counters(), before = this.io.writes;
        m.requests++;
        if (!Number.isFinite(input.advanceMs) || input.advanceMs < 0 || input.entries.length < 1 || input.entries.length > 32) throw new Error('Invalid batch');
        const duplicate = this.receipt<R>(input.actor, input.requestId, input.command);
        if (duplicate) {
          m.duplicates++; m.rowsWritten++;
          this.write('metrics', m);
          return { sequence: duplicate.sequence, result: duplicate.result, duplicate: true };
        }
        const old = this.head();
        if (!Number.isSafeInteger(input.expectedSequence) || input.expectedSequence !== (old?.sequence ?? 0)) throw new Error('Stale sequence');
        const packId = sha256(JSON.stringify(input.pack));
        if (old && old.packId !== packId) throw new Error('Immutable pack changed');
        if (!old) this.write('pack:' + packId, input.pack, true);
        let sequence = old?.sequence ?? 0, previous = old?.tip ?? ROOT;
        for (const payload of input.entries) {
          const digest = chainHash(previous, JSON.stringify(payload));
          const row = { previous, digest, payload };
          if (Buffer.byteLength(JSON.stringify({ sequence: sequence + 1, ...row })) + 256 > 1024 * 1024) throw new Error('History row too large');
          this.write('history:' + ++sequence, row, true);
          previous = digest;
        }
        this.write('hot', input.hot);
        this.write('head', { version: 1, sequence, tip: previous, packId, hotDigest: sha256(JSON.stringify(input.hot)) } satisfies Head);
        this.write(this.receiptId(input.actor, input.requestId), {
          commandHash: sha256(JSON.stringify(input.command)), sequence, result: input.result,
        } satisfies Receipt<R>, true);
        m.hotBytes = Buffer.byteLength(JSON.stringify(input.hot));
        m.maxAdvanceMs = Math.max(m.maxAdvanceMs, input.advanceMs);
        m.rowsWritten += this.io.writes - before + 1;
        this.write('metrics', m);
        return { sequence, result: input.result, duplicate: false };
      });
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      // Record rejected/rolled-back requests in a separate atomic transaction.
      // If storage itself is unavailable, propagate that failure to the owner.
      if (failed) this.storage.transactionSync(() => {
        const m = this.counters(); m.requests++; m.failures++; m.rowsWritten++;
        this.write('metrics', m);
      });
    }
  }
  /**
   * Raw private history is server-only. The transport must project each payload
   * for the authenticated viewer, never return this object directly to players.
   * Walks from the trusted head to anchor a historical page, using O(page) memory.
   */
  page<T>(start: number, limit: number, maximumVerificationRows = 2048): HistoryPage<T> {
    const head = this.head();
    if (!head || !Number.isSafeInteger(start) || start < 1 || !Number.isSafeInteger(limit) ||
        limit < 1 || limit > MAX_PAGE || start > head.sequence ||
        !Number.isSafeInteger(maximumVerificationRows) || maximumVerificationRows < 1 || maximumVerificationRows > 2048) throw new Error('Invalid page');
    if (head.sequence - start + 1 > maximumVerificationRows) throw new Error('Verification budget exceeded');
    const end = Math.min(start + limit - 1, head.sequence);
    let expected = head.tip;
    const entries: HistoryPage<T>['entries'] = [];
    // Reserve more than the fixed JSON boundary/key overhead.
    let returnedBytes = 256;
    for (let sequence = head.sequence; sequence >= start; sequence--) {
      const row = this.read<RecordEnvelope<T>>('history:' + sequence);
      if (!row || row.digest !== expected || chainHash(row.previous, JSON.stringify(row.payload)) !== row.digest) throw new Error('Corrupt history');
      expected = row.previous;
      if (sequence <= end) {
        returnedBytes += Buffer.byteLength(JSON.stringify({ sequence, ...row }));
        if (returnedBytes > 1024 * 1024) throw new Error('Page byte budget exceeded');
        entries.push({ sequence, ...row });
      }
    }
    entries.reverse();
    return { entries, boundary: { before: expected, after: entries.at(-1)!.digest, endSequence: end } };
  }
}

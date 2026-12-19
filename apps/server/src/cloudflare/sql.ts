/** Structural subset of Durable Object SQLite. No runtime or emulator dependency. */
export interface SqlCursor<T> extends Iterable<T> { rowsRead: number; rowsWritten: number }
export interface DurableSql {
  exec<T extends Record<string, unknown>>(query: string, ...bindings: (string | number | ArrayBuffer | Uint8Array | null)[]): SqlCursor<T>;
}
export interface AtomicStorage { sql: DurableSql; transactionSync<T>(callback: () => T): T }
export interface StoreMetrics { reads: number; writes: number; largestRow: number }

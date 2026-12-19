import { DatabaseSync } from 'node:sqlite';
import type { AtomicStorage, DurableSql, SqlCursor } from './sql';

/** Test-only real SQLite bridge. Production passes ctx.storage directly. */
export function sqliteStorage(db: DatabaseSync): AtomicStorage {
  const sql: DurableSql = {
    exec<T extends Record<string, unknown>>(query: string, ...bindings: (string | number | ArrayBuffer | Uint8Array | null)[]): SqlCursor<T> {
      const statement = db.prepare(query);
      const args = bindings.map(value => value instanceof ArrayBuffer ? new Uint8Array(value) : value);
      const isRead = /^SELECT/.test(query);
      const rows = isRead ? statement.all(...args) as T[] : [];
      const writes = isRead ? 0 : statement.run(...args).changes;
      return Object.assign(rows, { rowsRead: rows.length, rowsWritten: Number(writes) });
    },
  };
  return {
    sql,
    transactionSync<T>(fn: () => T): T {
      db.exec('BEGIN IMMEDIATE');
      try { const value = fn(); db.exec('COMMIT'); return value; }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
}

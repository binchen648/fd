import { describe, expect, it } from 'vitest';
import {
  DIRECTORY_DEFAULT_EMPTY_GRACE_MS,
  DIRECTORY_STALE_MS,
  FdMvpDirectory,
  isZombieDirectoryEntry,
} from './do-mvp-directory';

function createMemoryDirectoryStorage() {
  const tables = {
    directory: new Map<string, { room_id: string; generation: string; reserved_until: number; summary: string | null }>(),
    create_limits: new Map<string, { visitor: string; expires_at: number; hits: number }>(),
  };

  const sql = {
    exec<T = Record<string, unknown>>(query: string, ...params: unknown[]): Iterable<T> {
      if (query.includes("FROM sqlite_master")) {
        return [{ name: 'directory' }, { name: 'create_limits' }] as unknown as T[];
      }
      if (query.startsWith('SELECT room_id,generation,summary FROM directory WHERE summary IS NOT NULL')) {
        const limit = Number(params[0] ?? 250);
        return [...tables.directory.values()]
          .filter((r) => r.summary !== null)
          .sort((a, b) => a.room_id.localeCompare(b.room_id))
          .slice(0, limit) as unknown as T[];
      }
      if (query.startsWith('SELECT room_id,generation,summary FROM directory WHERE room_id=?')) {
        const row = tables.directory.get(String(params[0]));
        return (row ? [row] : []) as unknown as T[];
      }
      if (query.startsWith('DELETE FROM directory WHERE summary IS NULL')) {
        const now = Number(params[0]);
        for (const [k, v] of tables.directory.entries()) {
          if (v.summary === null && v.reserved_until <= now) tables.directory.delete(k);
        }
        return [] as unknown as T[];
      }
      if (query.startsWith('DELETE FROM directory WHERE room_id=? AND generation=?')) {
        const roomId = String(params[0]);
        const gen = String(params[1]);
        const existing = tables.directory.get(roomId);
        if (existing && existing.generation === gen) tables.directory.delete(roomId);
        return [] as unknown as T[];
      }
      if (query.startsWith('UPDATE directory SET summary=?')) {
        const summary = String(params[0]);
        const roomId = String(params[1]);
        const gen = String(params[2]);
        const existing = tables.directory.get(roomId);
        if (existing && existing.generation === gen) {
          existing.summary = summary;
        }
        return [] as unknown as T[];
      }
      if (query.startsWith('INSERT INTO directory')) {
        tables.directory.set(String(params[0]), {
          room_id: String(params[0]),
          generation: String(params[1]),
          reserved_until: Number(params[2]),
          summary: null,
        });
        return [] as unknown as T[];
      }
      return [] as unknown as T[];
    },
  };

  return {
    tables,
    storage: {
      sql,
      transactionSync<T>(fn: () => T): T {
        return fn();
      },
    },
  };
}

describe('FdMvpDirectory zombie & stale room cleanup', () => {
  it('identifies legacy, stale, and expired-empty entries accurately', () => {
    const now = 1_700_000_000_000;
    expect(isZombieDirectoryEntry({ roomId: 'legacy', humanCount: 1 } as never, now)).toBe(true);
    expect(isZombieDirectoryEntry({ roomId: 'stale', lastActiveAt: now - DIRECTORY_STALE_MS - 1 }, now)).toBe(true);
    expect(
      isZombieDirectoryEntry(
        {
          roomId: 'empty-expired',
          connectedHumans: 0,
          lastActiveAt: now - 10_000,
          emptySince: now - DIRECTORY_DEFAULT_EMPTY_GRACE_MS,
        },
        now,
      ),
    ).toBe(true);
    expect(
      isZombieDirectoryEntry(
        {
          roomId: 'empty-grace',
          connectedHumans: 0,
          lastActiveAt: now - 10_000,
          emptySince: now - 15_000,
          emptyGraceMs: 60_000,
        },
        now,
      ),
    ).toBe(false);
    expect(
      isZombieDirectoryEntry(
        { roomId: 'active', connectedHumans: 1, lastActiveAt: now - 5_000 },
        now,
      ),
    ).toBe(false);
  });

  it('filters legacy/stale/expired-empty rooms on GET without writes and purges them on write paths', async () => {
    const mem = createMemoryDirectoryStorage();
    const dir = new FdMvpDirectory({ storage: mem.storage as never });
    const now = Date.now();

    mem.tables.directory.set('legacy-zombie', {
      room_id: 'legacy-zombie',
      generation: '00000000-0000-4000-8000-000000000001',
      reserved_until: now + 60_000,
      summary: JSON.stringify({
        roomId: 'legacy-zombie',
        roomName: 'Old Zombie',
        hostName: 'Host',
        status: 'lobby',
        humanCount: 1,
        occupiedCount: 1,
        readyCount: 0,
        maxSeats: 7,
      }),
    });
    mem.tables.directory.set('stale-zombie', {
      room_id: 'stale-zombie',
      generation: '00000000-0000-4000-8000-000000000002',
      reserved_until: now + 60_000,
      summary: JSON.stringify({
        roomId: 'stale-zombie',
        roomName: 'Stale Room',
        hostName: 'Host',
        status: 'running',
        humanCount: 1,
        occupiedCount: 7,
        readyCount: 7,
        maxSeats: 7,
        connectedHumans: 1,
        lastActiveAt: now - DIRECTORY_STALE_MS - 5_000,
      }),
    });
    mem.tables.directory.set('empty-expired', {
      room_id: 'empty-expired',
      generation: '00000000-0000-4000-8000-000000000003',
      reserved_until: now + 60_000,
      summary: JSON.stringify({
        roomId: 'empty-expired',
        roomName: 'Empty Expired',
        hostName: 'Host',
        status: 'lobby',
        humanCount: 1,
        occupiedCount: 1,
        readyCount: 0,
        maxSeats: 7,
        connectedHumans: 0,
        lastActiveAt: now - 70_000,
        emptySince: now - 70_000,
        emptyGraceMs: 60_000,
      }),
    });
    mem.tables.directory.set('active-room', {
      room_id: 'active-room',
      generation: '00000000-0000-4000-8000-000000000004',
      reserved_until: now + 60_000,
      summary: JSON.stringify({
        roomId: 'active-room',
        roomName: 'Live Room',
        hostName: 'Host',
        status: 'running',
        humanCount: 1,
        occupiedCount: 7,
        readyCount: 7,
        maxSeats: 7,
        connectedHumans: 1,
        lastActiveAt: now - 2_000,
      }),
    });

    const res = await dir.fetch(new Request('https://fd-directory.internal/internal/rooms'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { rooms: Array<{ roomId: string }> };
    expect(body.rooms.map((r) => r.roomId)).toEqual(['active-room']);
    // GET is pure read: stale rows remain for write-path cleanup.
    expect(new Set(mem.tables.directory.keys())).toEqual(new Set(['legacy-zombie', 'stale-zombie', 'empty-expired', 'active-room']));

    const missing = await dir.fetch(new Request('https://fd-directory.internal/internal/room?roomId=legacy-zombie'));
    expect(missing.status).toBe(404);
    expect(mem.tables.directory.has('legacy-zombie')).toBe(true);

    // Write paths (remove) perform the stale cleanup.
    const removed = await dir.fetch(new Request('https://fd-directory.internal/internal/remove', {
      method: 'POST',
      body: JSON.stringify({ roomId: 'legacy-zombie', generation: '00000000-0000-4000-8000-000000000001' }),
    }));
    expect(removed.status).toBe(204);
    expect([...mem.tables.directory.keys()]).toEqual(['active-room']);
  });
});

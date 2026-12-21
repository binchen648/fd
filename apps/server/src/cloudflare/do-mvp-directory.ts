import type { RoomDirectoryEntry } from '@fd/rules/match-room';
import type { AtomicStorage } from './sql';

export const FD_MVP_DIRECTORY_ID = 'fd-mvp-directory-v1';
export const MVP_MAX_INBOUND_BYTES = 128 * 1024;
export const MVP_ROOM_ID = /^[a-zA-Z0-9_.-]{1,96}$/;
const MAX_ROOMS = 250;
const MAX_RATE_KEYS = 4096;
const MAX_CREATES = 6;
const RATE_WINDOW = 60_000;
const RESERVATION_TTL = 60_000;

type RoomRow = { room_id: string; generation: string; summary: string | null };
export interface MvpFetchBinding { fetch(request: Request): Promise<Response> }
export interface MvpNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): MvpFetchBinding;
}

const error = (status: number, code: string, message: string) => Response.json({ code, message }, { status });

function summaryFrom(value: Record<string, unknown>): RoomDirectoryEntry | undefined {
  const { roomId, roomName, hostName, status, humanCount, occupiedCount, readyCount, maxSeats } = value;
  if (typeof roomId !== 'string' || !MVP_ROOM_ID.test(roomId) ||
      typeof roomName !== 'string' || roomName.length > 128 ||
      typeof hostName !== 'string' || hostName.length > 128 ||
      (status !== 'lobby' && status !== 'draft' && status !== 'running' && status !== 'ended') ||
      typeof humanCount !== 'number' || typeof occupiedCount !== 'number' ||
      typeof readyCount !== 'number' || typeof maxSeats !== 'number' ||
      ![humanCount, occupiedCount, readyCount, maxSeats].every(Number.isSafeInteger) ||
      maxSeats < 1 || maxSeats > 7 || occupiedCount < 0 || occupiedCount > maxSeats ||
      humanCount < 0 || humanCount > occupiedCount || readyCount < 0 || readyCount > occupiedCount) return undefined;
  return { roomId, roomName, hostName, status, humanCount, occupiedCount, readyCount, maxSeats };
}

export class FdMvpDirectory {
  private readonly storage: AtomicStorage;

  constructor(ctx: { storage: AtomicStorage }) {
    this.storage = ctx.storage;
    const existing = new Set(
      [...this.storage.sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('directory','create_limits')")]
        .map(row => row.name),
    );
    if (!existing.has('directory')) {
      this.storage.sql.exec('CREATE TABLE IF NOT EXISTS directory (room_id TEXT PRIMARY KEY, generation TEXT NOT NULL, reserved_until INTEGER NOT NULL, summary TEXT)');
    }
    if (!existing.has('create_limits')) {
      this.storage.sql.exec('CREATE TABLE IF NOT EXISTS create_limits (visitor TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, hits INTEGER NOT NULL)');
    }
  }

  async fetch(req: Request): Promise<Response> {
    const { pathname, searchParams } = new URL(req.url);
    const sql = this.storage.sql;
    if (req.method === 'GET' && pathname === '/internal/rooms') {
      const rows = sql.exec<RoomRow>('SELECT room_id,generation,summary FROM directory WHERE summary IS NOT NULL ORDER BY room_id LIMIT ?', MAX_ROOMS);
      return Response.json({ rooms: Array.from(rows, row => JSON.parse(row.summary!) as RoomDirectoryEntry) });
    }
    if (req.method === 'GET' && pathname === '/internal/room') {
      const row = this.room(searchParams.get('roomId') ?? '');
      return row?.summary ? Response.json({ generation: row.generation }) : error(404, 'not_found', 'Room not found');
    }
    if (req.method !== 'POST' || !['/internal/reserve','/internal/register','/internal/remove'].includes(pathname)) {
      return error(404, 'not_found', 'Unknown route');
    }

    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return error(400, 'bad_request', 'Invalid room record');
    const value = parsed as Record<string, unknown>;
    const { roomId, generation } = value;
    if (typeof roomId !== 'string' || !MVP_ROOM_ID.test(roomId) ||
        typeof generation !== 'string' || !/^[a-z0-9-]{36}$/.test(generation)) {
      return error(400, 'bad_request', 'Invalid room generation');
    }

    return this.storage.transactionSync(() => {
      const now = Date.now();
      sql.exec('DELETE FROM directory WHERE summary IS NULL AND reserved_until <= ?', now);
      if (pathname === '/internal/remove') {
        sql.exec('DELETE FROM directory WHERE room_id=? AND generation=?', roomId, generation);
        return new Response(null, { status: 204 });
      }
      if (pathname === '/internal/register') {
        const room = this.room(roomId);
        if (room?.generation !== generation) return error(409, 'stale_room', 'Room generation is no longer registered');
        const summary = summaryFrom(value);
        if (!summary) return error(400, 'bad_request', 'Invalid room summary');
        sql.exec('UPDATE directory SET summary=? WHERE room_id=? AND generation=?', JSON.stringify(summary), roomId, generation);
        return new Response(null, { status: 204 });
      }

      const visitor = value.visitor;
      if (typeof visitor !== 'string' || !/^[a-zA-Z0-9:._-]{1,64}$/.test(visitor)) return error(400, 'bad_request', 'Invalid create identity');
      sql.exec('DELETE FROM create_limits WHERE expires_at <= ?', now);
      const limit = sql.exec<{ hits: number }>('SELECT hits FROM create_limits WHERE visitor=?', visitor)[Symbol.iterator]().next().value;
      if (limit && limit.hits >= MAX_CREATES) return error(429, 'rate_limited', 'Too many room creation requests');
      if (!limit && this.count('SELECT COUNT(*) AS n FROM create_limits') >= MAX_RATE_KEYS) return error(429, 'rate_limited', 'Room creation is temporarily busy');
      sql.exec('INSERT INTO create_limits(visitor,expires_at,hits) VALUES(?,?,1) ON CONFLICT(visitor) DO UPDATE SET hits=hits+1', visitor, now + RATE_WINDOW);
      if (this.room(roomId)) return error(409, 'room_exists', 'Room already exists');
      if (this.count('SELECT COUNT(*) AS n FROM directory') >= MAX_ROOMS) return error(503, 'directory_full', 'Room capacity reached');
      sql.exec('INSERT INTO directory(room_id,generation,reserved_until,summary) VALUES(?,?,?,NULL)', roomId, generation, now + RESERVATION_TTL);
      return new Response(null, { status: 201 });
    });
  }

  private room(roomId: string): RoomRow | undefined {
    return this.storage.sql.exec<RoomRow>('SELECT room_id,generation,summary FROM directory WHERE room_id=?', roomId)[Symbol.iterator]().next().value;
  }

  private count(query: string): number {
    return this.storage.sql.exec<{ n: number }>(query)[Symbol.iterator]().next().value?.n ?? 0;
  }
}

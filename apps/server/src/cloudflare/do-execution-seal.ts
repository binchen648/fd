import { createHmac, timingSafeEqual } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import type { DoIncrementalHistory } from '@fd/rules/match-session';
import { AuthenticatedCodec, chainHash, sha256 } from './codec';
import type { AtomicStorage } from './sql';

export const ARCHIVE_ROOT = '0'.repeat(64);
export const DO_COLD_ROW_LIMIT = 8192;
export const DO_COLD_BYTES_LIMIT = 80 * 1024 * 1024;
export const DO_COLD_FRAME_WORK_LIMIT = 160 * 1024 * 1024;
export const DO_CHECKPOINT_BYTES_LIMIT = 512 * 1024;
export const STREAMS = ['logs', 'replay', 'battles', 'runtimeEvents', 'nativeLogs', 'processedUpdates'] as const;
type Stream = typeof STREAMS[number];
export type Ledger = Record<Stream, { count: number; root: string }>;
export type ChainPointer = { sequence: number; tip: string };
export type SealContext = {
  roomId: string; generation: string; packId: string; revision: number;
  parent: ChainPointer; head: ChainPointer; ledger: Ledger; decodedBytes: number; expandedFrameBytes: number;
};

export function initialLedger(): Ledger {
  return Object.fromEntries(STREAMS.map(name => [name, { count: 0, root: ARCHIVE_ROOT }])) as Ledger;
}
export function appendLedger(before: Ledger, append: DoIncrementalHistory): Ledger {
  const next = {} as Ledger;
  for (const stream of STREAMS) {
    let { count, root } = before[stream];
    for (const record of append[stream]) {
      root = sha256(JSON.stringify(['fd-do/ordered-stream/v1', stream, ++count, root, record]));
    }
    next[stream] = { count, root };
  }
  return next;
}
export const advancePointer = (before: ChainPointer, entries: readonly unknown[]): ChainPointer => ({
  sequence: before.sequence + entries.length,
  tip: entries.reduce<string>((previous, payload) => chainHash(previous, JSON.stringify(payload)), before.tip),
});
function sealDigest(secret: string, kind: 'boundary' | 'frame', value: unknown): string {
  if (!secret) throw new Error('Missing provisioned durable runtime secret');
  const key = createHmac('sha256', secret).update('fd-do/execution-authority/key/v1').digest();
  return createHmac('sha256', key).update(JSON.stringify(['fd-do/execution-authority/v1', kind, value])).digest('hex');
}
export function sealExecution<T>(secret: string, kind: 'boundary' | 'frame', value: T) {
  return { value, mac: sealDigest(secret, kind, value) };
}
export function verifyExecution<T>(secret: string, kind: 'boundary' | 'frame', seal: { value: T; mac: string }): T {
  if (!seal || typeof seal.mac !== 'string' || !/^[a-f0-9]{64}$/.test(seal.mac) ||
      !timingSafeEqual(Buffer.from(seal.mac, 'hex'), Buffer.from(sealDigest(secret, kind, seal.value), 'hex'))) {
    throw new Error('Invalid durable execution seal');
  }
  return seal.value;
}

export type CompactCheckpointFrame = {
  encoding: 'gzip-json-v1'; expandedBytes: number; digest: string; data: string;
};
export function compactCheckpointFrame(value: unknown): CompactCheckpointFrame {
  const plain = Buffer.from(JSON.stringify(value));
  if (plain.byteLength < 1 || plain.byteLength > DO_CHECKPOINT_BYTES_LIMIT) throw new Error('Oversized durable checkpoint');
  return { encoding: 'gzip-json-v1', expandedBytes: plain.byteLength, digest: sha256(plain),
    data: gzipSync(plain, { level: 1 }).toString('base64'),
  };
}
export function expandCheckpointFrame<T>(frame: CompactCheckpointFrame): T {
  if (!frame || frame.encoding !== 'gzip-json-v1' || !Number.isSafeInteger(frame.expandedBytes) ||
      frame.expandedBytes < 1 || frame.expandedBytes > DO_CHECKPOINT_BYTES_LIMIT ||
      typeof frame.data !== 'string' || frame.data.length > DO_CHECKPOINT_BYTES_LIMIT)
    throw new Error('Invalid compact durable checkpoint');
  const compressed = Buffer.from(frame.data, 'base64');
  if (compressed.toString('base64') !== frame.data) throw new Error('Noncanonical durable checkpoint encoding');
  const plain = gunzipSync(compressed, { maxOutputLength: frame.expandedBytes });
  if (plain.byteLength !== frame.expandedBytes || sha256(plain) !== frame.digest)
    throw new Error('Invalid durable checkpoint bytes');
  return JSON.parse(plain.toString('utf8')) as T;
}

/**
 * Same room/row-associated encryption as the existing store. This is not a
 * detached page or a player API. Validate one ordered chain from genesis to an
 * authenticated head supplied by the companion DurableRoomStore.load().
 */
export class DoArchiveReader {
  private readonly codec: AuthenticatedCodec;
  constructor(private readonly storage: AtomicStorage, key: Uint8Array, roomId: string) {
    this.codec = new AuthenticatedCodec(key, roomId);
  }
  walk<T>(head: ChainPointer, consume: (payload: T, previous: ChainPointer) => void): number {
    if (!Number.isSafeInteger(head.sequence) || head.sequence < 1 || head.sequence > DO_COLD_ROW_LIMIT)
      throw new Error('Durable archive exceeds recovery row budget');
    let tip = ARCHIVE_ROOT, decodedBytes = 0;
    for (let sequence = 1; sequence <= head.sequence; sequence++) {
      const id = 'history:' + sequence;
      const [row] = this.storage.sql.exec<{ data: Uint8Array | ArrayBuffer }>('SELECT data FROM fd_room_rows WHERE id = ?', id);
      if (!row) throw new Error('Missing durable archive row');
      const stored = this.codec.open<{ previous: string; digest: string; payload: T }>(id, new Uint8Array(row.data));
      const payload = JSON.stringify(stored.payload);
      decodedBytes += Buffer.byteLength(payload);
      if (decodedBytes > DO_COLD_BYTES_LIMIT || stored.previous !== tip || chainHash(tip, payload) !== stored.digest)
        throw new Error('Corrupt or oversized durable archive');
      consume(stored.payload, { sequence: sequence - 1, tip });
      tip = stored.digest;
    }
    if (tip !== head.tip) throw new Error('Durable archive disagrees with authenticated head');
    return decodedBytes;
  }
}

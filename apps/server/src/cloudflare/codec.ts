import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';

export const sha256 = (value: string | Uint8Array): string => createHash('sha256').update(value).digest('hex');
export type PrefixDelta<T> = { prefix: number; suffix: T[] };
export function encodeDelta<T>(previous: readonly T[], current: readonly T[]): PrefixDelta<T> {
  let prefix = 0;
  while (prefix < previous.length && prefix < current.length &&
    JSON.stringify(previous[prefix]) === JSON.stringify(current[prefix])) prefix++;
  return { prefix, suffix: structuredClone(current.slice(prefix)) };
}
export function decodeDelta<T>(previous: readonly T[], delta: PrefixDelta<T>): T[] {
  if (!Number.isSafeInteger(delta.prefix) || delta.prefix < 0 || delta.prefix > previous.length || !Array.isArray(delta.suffix)) {
    throw new Error('Invalid prefix delta');
  }
  return structuredClone([...previous.slice(0, delta.prefix), ...delta.suffix]);
}
export function chainHash(previous: string, payload: string): string {
  if (!/^[a-f0-9]{64}$/.test(previous)) throw new Error('Invalid chain predecessor');
  return sha256(previous + payload);
}
/** Each row is scoped to a room, version and row ID. Secrets never enter snapshots. */
export class AuthenticatedCodec {
  private readonly key: Buffer;
  constructor(key: Uint8Array, private readonly room: string) {
    if (key.byteLength !== 32 || !room) throw new Error('AES-256 key and room required');
    this.key = Buffer.from(key);
  }
  seal(id: string, value: unknown): Uint8Array {
    const plain = JSON.stringify(value);
    if (plain === undefined || Buffer.byteLength(plain) > 7 * 1024 * 1024) throw new Error('Plaintext row too large');
    const iv = randomBytes(12);
    const actual = createCipheriv('aes-256-gcm', this.key, iv);
    actual.setAAD(Buffer.from(JSON.stringify([this.room, 1, id])));
    return Buffer.concat([iv, actual.update(gzipSync(plain, { level: 1 })), actual.final(), actual.getAuthTag()]);
  }
  open<T>(id: string, bytes: Uint8Array): T {
    if (bytes.byteLength < 28) throw new Error('Invalid encrypted row');
    const data = Buffer.from(bytes);
    const decipher = createDecipheriv('aes-256-gcm', this.key, data.subarray(0, 12));
    decipher.setAAD(Buffer.from(JSON.stringify([this.room, 1, id])));
    decipher.setAuthTag(data.subarray(-16));
    const plain = Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]);
    return JSON.parse(gunzipSync(plain, { maxOutputLength: 8 * 1024 * 1024 }).toString('utf8')) as T;
  }
}

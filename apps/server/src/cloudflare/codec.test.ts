import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AuthenticatedCodec, chainHash, decodeDelta, encodeDelta } from './codec';

describe('Durable persistence codec', () => {
  it('preserves append, replacement, removal and empty array transitions', () => {
    const before = [{ id: 1 }, { id: 2 }];
    for (const after of [[], before, [before[0]!], [{ id: 3 }], [...before, { id: 4 }]]) {
      expect(decodeDelta(before, encodeDelta(before, after))).toEqual(after);
    }
    expect(() => decodeDelta(before, { prefix: 3, suffix: [] })).toThrow();
    expect(() => decodeDelta(before, { prefix: -1, suffix: [] })).toThrow();
  });
  it('authenticates room, row, key and ciphertext and uses fresh nonces', () => {
    const key = randomBytes(32), a = new AuthenticatedCodec(key, 'a'), value = { private: 'hand' };
    const sealed = a.seal('hot', value);
    expect(a.open('hot', sealed)).toEqual(value);
    expect(a.seal('hot', value)).not.toEqual(sealed);
    expect(() => a.open('history', sealed)).toThrow();
    expect(() => new AuthenticatedCodec(key, 'b').open('hot', sealed)).toThrow();
    expect(() => new AuthenticatedCodec(randomBytes(32), 'a').open('hot', sealed)).toThrow();
    sealed[15] = sealed[15]! ^ 1;
    expect(() => a.open('hot', sealed)).toThrow();
    expect(() => a.open('hot', new Uint8Array(3))).toThrow();
  });
  it('binds ordered payloads to a fixed-size chain tip', () => {
    const root = '0'.repeat(64);
    expect(chainHash(root, 'a')).not.toBe(chainHash(root, 'b'));
    expect(chainHash(chainHash(root, 'a'), 'b')).not.toBe(chainHash(chainHash(root, 'b'), 'a'));
    expect(() => chainHash('bad', 'a')).toThrow();
  });
});

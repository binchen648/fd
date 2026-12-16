/** A fresh stream per decision. No shared mutable state survives save/restore. */
export function createAiRandom(seed: number, seat: number, revision: number): () => number {
  let state = Math.imul(Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ seat, 0xc2b2ae35) ^ revision;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

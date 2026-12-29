import { unusedShinjiBookServants } from '../../src/ability/shinji-false-attendant-book';
import type { Session } from './seven-roster-test-helpers';

// Test-only prediction of the native xorshift32/Fisher-Yates draw. No live
// state is written, and the actual full-pool replacement still has to pass.
function nextRandom(x: number): number {
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
  return x >>> 0;
}
function advance(seed: number, draws: number): number {
  for (let i = 0; i < draws; i++) seed = nextRandom(seed);
  return seed;
}
function drawDistance(seed: number, observed: number): number {
  for (let i = 0; i <= 4096; i++) {
    if (seed === observed) return i;
    seed = nextRandom(seed);
  }
  throw new Error('Native replacement fixture RNG prelude exceeds bounded prediction');
}
function predict(pool: readonly string[], state: number): string | undefined {
  const ids = [...pool];
  for (let i = ids.length - 1; i > 0; i--) {
    state = nextRandom(state);
    const j = Math.floor(state / 0x100000000 * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  return ids[0];
}

/** Find a real seed for role-specific late replacement evidence without
 * pinning the evolving catalog or replaying arbitrary game state. The factory
 * must perform the native opening and last-seal route, stopping just before
 * the genuine final battle pass. Recheck the observed RNG on each setup. */
export function targetNativeLateServant(
  target: string, firstSeed: number, prepare: (seed: number) => Session,
  settle: (session: Session) => void,
): Session {
  let seed = firstSeed;
  const tried = new Set<number>();
  for (let attempt = 0; attempt < 8; attempt++) {
    tried.add(seed);
    const session = prepare(seed);
    const pool = unusedShinjiBookServants(session.state).map(row => row.id);
    if (!pool.includes(target)) throw new Error('Late replacement target absent from full native pool: ' + target);
    const observed = session.state.abilityRuntime!.randomState;
    const prelude = drawDistance(seed >>> 0 || 1, observed);
    if (predict(pool, observed) === target) {
      settle(session);
      if (session.state.players.find(p => p.id === 'p1')?.servantCardId !== target) {
        throw new Error('Native late replacement diverged from predicted seed ' + seed + ' for ' + target);
      }
      console.info('Native late replacement fixture', {target, seed, prelude, poolSize:pool.length, candidateIndex:pool.indexOf(target)});
      return session;
    }
    const offset = Array.from({length:4096}, (_, i) => firstSeed + i)
      .find(candidate => !tried.has(candidate) && predict(pool, advance(candidate >>> 0 || 1, prelude)) === target);
    if (offset === undefined) throw new Error('No bounded seed for native late replacement: ' + target);
    seed = offset;
  }
  throw new Error('Native late replacement RNG prelude was unstable: ' + target);
}
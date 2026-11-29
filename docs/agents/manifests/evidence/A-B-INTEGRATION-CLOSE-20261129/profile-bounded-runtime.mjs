import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const { createMatchSession } = await import(pathToFileURL(resolve('packages/rules/src/match-session.ts')));
const pool = ['servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'];
const start = performance.now();
const session = createMatchSession({ startingServantIds: pool, seed: 20260904, humanPlayerIds: Array.from({ length: 7 }, (_, i) => `p${i + 1}`) });
console.log(JSON.stringify({ operation: 'construct', ms: performance.now() - start }));
for (const [name, action, count] of [
  ['abilityView', () => session.getPlayerView('p1'), 100],
  ['clientProjection', () => session.projectToClientState('p1'), 100],
  ['serialize', () => session.serializeSession(), 20],
]) {
  const before = performance.now();
  for (let i = 0; i < count; i++) action();
  console.log(JSON.stringify({ operation: name, count, ms: performance.now() - before }));
}
console.log(JSON.stringify({ round: session.state.round.roundNumber, phase: session.state.round.activePhase, scope: 'initial state queries only; no full match executed' }));

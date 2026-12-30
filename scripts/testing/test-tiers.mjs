import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { relative, resolve } from 'node:path';
import { readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const cli = fileURLToPath(new URL('../../node_modules/vitest/vitest.mjs', import.meta.url));

// The fast path is a representative cross-domain smoke, not the complete regression suite.
const fast = [
  'packages/rules/tests/regression/mana-balance-writer-boundary.test.ts',
  'packages/rules/tests/regression/victory-point-gate-guard.test.ts',
  'packages/rules/tests/regression/attack-join-writer-boundary.test.ts',
  'packages/rules/tests/regression/facedown-attack-activation-gate.test.ts',
  'scripts/tests/gate-baseline-diff.test.ts',
  'scripts/tests/roster-fixture-guard.test.ts',
  'scripts/tests/phase3-a111-current-main-execution-matrix.test.ts',
  'packages/rules/tests/ai/roster-coverage.test.ts',
  'packages/rules/tests/regression/gate-ast-guard.test.ts',
  'packages/rules/tests/regression/color-token-attribute-guard.test.ts',
  'packages/rules/tests/regression/event-printed-reward-guard.test.ts',
  'packages/rules/tests/regression/formal-pack-gate-contracts.test.ts',
  'packages/rules/tests/regression/deferred-cost-gate.test.ts',
  'packages/rules/tests/regression/seal-mutation-categories.test.ts',
  'packages/rules/tests/regression/seal-inventory-boundary.test.ts',
  'scripts/tests/test-tiers-performance.test.ts',
  'scripts/tests/invariant-validator.test.ts',
  'scripts/tests/invariant-runner.test.ts',
  'packages/rules/tests/core/phase-machine.test.ts',
  'packages/rules/tests/core/card-source-state.test.ts',
  'packages/rules/tests/core/game-loop-action-play.test.ts',
  'packages/rules/tests/core/game-loop-battle-cleanup.test.ts',
  'packages/rules/tests/regression/attack-play-classifier-regression.test.ts',
  'packages/rules/tests/regression/interaction-room-boundary.test.ts',
  'packages/rules/tests/regression/card-action-close.test.ts',
  'packages/rules/tests/regression/card-action-play.test.ts',
  'packages/rules/tests/regression/card-zone-core-direct-action.test.ts',
  'packages/rules/tests/regression/resource-numeric-core-direct-action.test.ts',
  'packages/rules/tests/regression/resource-numeric-room-boundary.test.ts',
  'packages/rules/tests/regression/golden-flow-2-combat-power-winner-vp.test.ts',
  'packages/rules/tests/regression/runtime-event-history-visibility.test.ts',
  'packages/rules/tests/regression/runtime-j01-authoritative-vp.test.ts',
  'packages/rules/tests/regression/runtime-table-journal.test.ts',
  'packages/rules/tests/regression/runtime-true-name-skill-publication.test.ts',
  'packages/rules/tests/regression/runtime-a-ast-s3.test.ts',
  'packages/rules/tests/regression/runtime-tesla-mana.test.ts',
  'packages/rules/tests/regression/runtime-xiangyu-reaction.test.ts',
  'packages/rules/tests/core/game-loop-action.test.ts',
];
// These suites actually read a separately supplied CHM extraction. Do not classify
// fixture-only metadata, synthetic paths or generated-pack checks as asset requirements.
const assets = [
  'packages/rules/tests/achilles-authoring.test.ts',
  'packages/rules/tests/artoria-alter-authoring.test.ts',
  'packages/rules/tests/bae-authoring.test.ts',
  'packages/rules/tests/drake-authoring.test.ts',
  'packages/rules/tests/ereshkigal-authoring.test.ts',
  'packages/rules/tests/five-servants-authoring.test.ts',
  'packages/rules/tests/kintoki-authoring.test.ts',
  'packages/rules/tests/seven-masters-authoring.test.ts',
  'packages/content/src/__tests__/fd-playtest-masters.test.ts',
  'packages/content/src/__tests__/fd-playtest-servants.test.ts',
];
const options = {
  fast,
  assets,
  slow: [...fast, ...assets].flatMap(path => ['--exclude', path]),
};

const run = (command, args) => execFileSync(process.execPath, [cli, command, ...args], {
  cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
});
const key = (projectName, path) => JSON.stringify([projectName, path]);
function collect(args) {
  const rows = JSON.parse(run('list', ['--filesOnly', ...args, '--json']));
  if (!Array.isArray(rows) || !rows.length) throw new Error('Unexpected empty Vitest collection');
  const paths = new Map();
  for (const { file, projectName } of rows) {
    if (typeof file !== 'string' || typeof projectName !== 'string') throw new Error('Unexpected Vitest file row');
    const path = relative(root, file).replaceAll('\\', '/');
    if (path.startsWith('../')) throw new Error('Vitest collected a file outside this root');
    const id = key(projectName, path);
    if (paths.has(id)) throw new Error('Duplicate Vitest project/file: ' + id);
    paths.set(id, path);
  }
  return paths;
}
function verifySelection(tier, found, full) {
  const wanted = tier === 'slow'
    ? new Set([...full.values()].filter(path => !fast.includes(path) && !assets.includes(path)))
    : new Set(options[tier]);
  const expected = new Map([...full].filter(([, path]) => wanted.has(path)));
  const missingPaths = [...wanted].filter(path => ![...expected.values()].includes(path));
  const missing = [...expected.keys()].filter(id => !found.has(id));
  const extra = [...found.keys()].filter(id => !expected.has(id));
  if (missingPaths.length || missing.length || extra.length)
    throw new Error(tier + ' collection mismatch: ' + JSON.stringify({ missingPaths, missing, extra }));
}

const [mode, ...extra] = process.argv.slice(2);
if (!extra.length && mode === 'fast-paths') {
  console.log(fast.join('\n'));
} else if (!extra.length && mode === 'asset-paths') {
  console.log(assets.join('\n'));
} else if (!extra.length && mode === 'affected') {
  const { runAffected } = await import('./test-affected.mjs');
  runAffected({ root, cli, fast, assets, collect });
} else if (extra.length || !['fast', 'slow', 'assets', 'check'].includes(mode)) {
  console.error('Usage: node scripts/testing/test-tiers.mjs <fast|slow|assets|check|affected|asset-paths|fast-paths>');
  process.exitCode = 2;
} else if (mode === 'check') {
  const full = collect([]);
  // The shared reader is the contract for suites that need the external bundle.
  for (const path of full.values()) {
    if (!path.startsWith('packages/')) continue;
    const importsReader = /from ['"][^'"]*\/source-assets['"]/.test(readFileSync(resolve(root, path), 'utf8'));
    if (importsReader !== assets.includes(path)) throw new Error('External asset tier mismatch: ' + path);
  }
  const union = new Set();
  for (const tier of ['fast', 'slow', 'assets']) {
    const found = collect(options[tier]);
    verifySelection(tier, found, full);
    for (const id of found.keys()) {
      if (union.has(id)) throw new Error('Tier overlap: ' + id);
      union.add(id);
    }
    console.log(tier + ': ' + found.size);
  }
  if (union.size !== full.size || [...full.keys()].some(id => !union.has(id)))
    throw new Error('Tier union does not match the default root suite');
  console.log('full: ' + full.size + ' (exact project/file partition, no overlap)');
} else {
  // Keep the repository's current serialized default pending repeatable measurements.
  const result = spawnSync(process.execPath, [cli, 'run', ...options[mode]], { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

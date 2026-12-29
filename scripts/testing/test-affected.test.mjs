import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { selectAffected, affectedInvocations, AFFECTED_LANES } from './test-affected.mjs';

const core = 'packages/rules/tests/core/combat-resolver.test.ts';
const long = 'packages/rules/tests/regression/full-seven-player-match.test.ts';
const direct = 'packages/rules/tests/match-room.test.ts';
const plan = (...paths) => selectAffected(paths, [core, long, direct, 'fast.test.ts', 'asset.test.ts'],
  ['fast.test.ts'], ['asset.test.ts']);

test('docs and client styles avoid backend suites', () => {
  assert.deepEqual(plan('docs/rules.md'), { client: false, server: false, tests: [] });
  assert.deepEqual(plan('apps/client/src/theme.css'), { client: true, server: false, tests: [] });
});

test('rules select core and matching tests once, without long simulations', () => {
  assert.deepEqual(plan('packages/rules/src/match-room.ts', direct, long, 'fast.test.ts', 'asset.test.ts'),
    { client: false, server: true, tests: [core, direct] });
});

test('server-only changes and shared contracts route independently', () => {
  assert.deepEqual(plan('apps/server/src/index.ts'), { client: false, server: true, tests: [] });
  assert.deepEqual(plan('packages/contracts/src/api.ts'), { client: true, server: true, tests: [] });
});

test('affected lanes partition the exact root plan and preserve the app suites', () => {
  const tests = Array.from({ length: 36 }, (_, i) => `packages/rules/tests/regression/example-${i}.test.ts`);
  const selected = { client: true, server: true, tests };
  const all = affectedInvocations(selected);
  assert.deepEqual(all, [
    { dir: '', args: tests },
    { dir: 'apps/client', args: ['--minWorkers=1', '--maxWorkers=2'] },
    { dir: 'apps/server', args: ['--exclude', 'src/*full-match.test.ts', '--exclude', 'src/full-seven-player-match.test.ts'] },
  ]);
  const root = AFFECTED_LANES.filter(lane => lane.startsWith('root-')).flatMap(lane => affectedInvocations(selected, lane));
  const paths = root.flatMap(x => x.args);
  assert.deepEqual([...paths].sort(), [...tests].sort());
  assert.equal(new Set(paths).size, tests.length);
  assert.ok(root.every(x => x.dir === '' && x.args.length === 9));
  assert.deepEqual(affectedInvocations(selected, 'client-1'), [{ dir: 'apps/client', args: [...all[1].args, '--shard=1/2'] }]);
  assert.deepEqual(affectedInvocations(selected, 'client-2'), [{ dir: 'apps/client', args: [...all[1].args, '--shard=2/2'] }]);
  assert.deepEqual(affectedInvocations(selected, 'server'), [all[2]]);
});

test('small, empty and disabled lanes never run an unfiltered root suite', () => {
  const selected = { client: false, server: false, tests: [core] };
  assert.deepEqual(affectedInvocations(selected, 'root-1'), [{ dir: '', args: [core] }]);
  for (const lane of AFFECTED_LANES.slice(1)) assert.deepEqual(affectedInvocations(selected, lane), []);
  for (const lane of AFFECTED_LANES) assert.deepEqual(affectedInvocations(plan('docs/rules.md'), lane), []);
  assert.throws(() => affectedInvocations(selected, 'root-5'), /Unknown affected lane/);
});

test('CI runs all affected lanes and requires aggregate success without relaxing the time budget', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/test.yml', import.meta.url), 'utf8');
  const laneLine = workflow.match(/^        lane: \[([^\]]+)\]$/m);
  assert.ok(laneLine, 'missing affected lane matrix');
  assert.deepEqual(laneLine[1].split(',').map(x => x.trim()), AFFECTED_LANES);
  const affected = workflow.slice(workflow.indexOf('\n  affected:'), workflow.indexOf('\n  test:'));
  assert.match(affected, /timeout-minutes: 15/);
  assert.match(affected, /fail-fast: false/);
  assert.match(affected, /AFFECTED_LANE: \$\{\{ matrix\.lane \}\}/);
  assert.match(affected, /Match tested merge commit to the policy inputs/);
  const aggregate = workflow.slice(workflow.indexOf('\n  test:'), workflow.indexOf('\n  roster-change:'));
  assert.match(aggregate, /needs: \[gate-policy, fast, affected\]/);
  assert.match(aggregate, /if: always\(\)/);
  assert.match(aggregate, /"\$FAST_RESULT" != success \|\| "\$AFFECTED_RESULT" != success/);
});

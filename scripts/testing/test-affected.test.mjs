import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectAffected } from './test-affected.mjs';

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

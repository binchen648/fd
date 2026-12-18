/** Drive local workerd in two separate process invocations with the same ephemeral --persist-to directory. */
import assert from 'node:assert/strict';

const [target, stage, run, ...options] = process.argv.slice(2);
const mode = options.includes('--behavioral-only') ? 'behavioral-only' : 'strict';
const selected = options.filter(flag => flag !== '--behavioral-only');
const all = ['close-to-one', 'close-draw-play', 'attack-offer', 'ordinary', 'ordinary-phase'];
const families = selected.length ? selected : stage === 'prepare' ? all : all.slice(0, 3);
assert(target && /^http:\/\/127\.0\.0\.1:\d+$/.test(target), 'local loopback URL required');
assert(stage === 'prepare' || stage === 'resume', 'stage must be prepare or resume');
assert(run && /^[a-z0-9-]{6,80}$/.test(run), 'unique local test run ID required');
assert(families.every(f => all.includes(f) && (!f.startsWith('ordinary') || stage === 'prepare')), 'unknown or inapplicable family');
const results = [];
for (const family of families) {
  const response = await fetch(target + '/f/' + run + '/' + family + '/' + stage + (mode === 'strict' ? '' : '/behavioral-only'), {
    method: 'POST', signal: AbortSignal.timeout(30000),
  });
  const text = await response.text();
  assert.equal(response.status, 200, family + ': ' + text);
  const val = JSON.parse(text);
  assert.equal(val.ok, true);
  assert.equal(val.family, family);
  assert.equal(val.phase, stage);
  assert.equal(val.mode, mode);
  assert(val.evidence.executions > 0);
  if (mode === 'strict') {
    assert.equal(val.evidence.legacySnapshots, 0);
    assert.equal(val.evidence.stateSerializations, 0);
    assert.equal(val.evidence.historyCopies, 0);
  }
  if (!family.startsWith('ordinary')) assert.equal(val.ownerPrivacy, true);
  if (family === 'ordinary-phase') assert(val.battleResults > 0);
  if (stage === 'resume') {
    assert.notEqual(val.boot, val.preparedBoot, 'process generation reused');
    assert.equal(val.coldRestored, true);
    assert.equal(val.once, true);
    assert.equal(val.interrupted, true);
    assert.equal(val.failures, 1, 'one write interruption must be audited');
    assert.deepEqual(val.negative, { erased: true, changed: true, swapped: true, crossRoom: true, crossGeneration: true });
  }
  results.push(val);
  console.log(JSON.stringify(val));
}
console.log(JSON.stringify({ mode, stage, cases: results.length, ok: true }));

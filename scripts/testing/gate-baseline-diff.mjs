// Offline multiset policy. The AST guard separately checks each revision's manifest vs its source.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compareFixtureBaseline, indexFixtureBaseline } from './roster-fixture-baseline-policy.mjs';

// Keep policy schemas separate: a classification in one guard can never be
// imported as an allowance for another. The default retains #913 semantics.
const policies = {
  'gate-ast': {
    manifest: 'packages/rules/tests/regression/gate-ast-guard-baseline.json',
    categories: ['face-state', 'red-skill', 'passive-source'],
    statuses: ['verified_allow', 'legacy_baseline', 'legacy_debt'],
    scanner: '../../packages/rules/tests/regression/gate-ast-guard.ts',
    scan: 'scanSource',
  },
  'color-token-attribute': {
    manifest: 'packages/rules/tests/regression/color-token-attribute-guard-baseline.json',
    categories: ['hardcoded-attribute-predicate', 'raw-attribute-membership'],
    statuses: ['printed_identity', 'deferred_topic', 'non_card_constant'],
    scanner: '../../packages/rules/tests/regression/color-token-attribute-guard.ts',
    scan: 'scanAttributeSource',
    abilityOnly: true,
  },
  'event-printed-reward': {
    manifest: 'packages/rules/tests/regression/event-printed-reward-guard-baseline.json',
    categories: ['raw-event-printed-reward-read'],
    statuses: ['verified_allow', 'legacy_debt'],
    scanner: '../../packages/rules/tests/regression/event-printed-reward-guard.ts',
    scan: 'scanEventPrintedRewardSource',
    allRuntime: true,
  },
};
const tuple = (...parts) => JSON.stringify(parts);
const location = r => tuple(r.file, r.function, r.normalizedExpression, r.category);
const describe = r => r.file + ' / ' + r.function + ' / ' + r.category + ' / ' + r.normalizedExpression;
const details = r => JSON.stringify({ file:r.file, function:r.function, normalizedExpression:r.normalizedExpression,
  category:r.category, status:r.status, count:r.count, reason:r.reason });
const keys = new Set(['file', 'function', 'normalizedExpression', 'category', 'count', 'baselineLine', 'status', 'reason']);
function index(rows, { categories, statuses, abilityOnly = false, allRuntime = false }) {
  if (!Array.isArray(rows)) throw Error('Invalid baseline: expected array');
  const entries = new Map();
  for (const r of rows) {
    if (!r || Object.keys(r).some(k => !keys.has(k)) ||
        !['file','function','normalizedExpression','reason'].every(k => typeof r[k] === 'string' && r[k].trim()) ||
        (allRuntime
          ? !/^(?:[\w.-]+\/)*[\w.-]+\.ts$/.test(r.file) ||
            r.file.split('/').some(part => ['..','.','__tests__','tests'].includes(part)) ||
            /\.(?:d|test|spec)\.ts$/.test(r.file)
          : abilityOnly
          ? !/^ability\/(?:[\w.-]+\/)*[\w.-]+\.ts$/.test(r.file) || r.file.split('/').some(part => part === '..' || part === '.')
          : !/^(ability|core)\/(?:[\w-]+\/)*[\w.-]+\.ts$/.test(r.file)) ||
        !Number.isSafeInteger(r.count) || r.count < 1 || !statuses.includes(r.status) || !categories.includes(r.category) ||
        (r.baselineLine !== undefined && (!Number.isSafeInteger(r.baselineLine) || r.baselineLine < 1))) {
      throw Error('Invalid baseline entry: ' + JSON.stringify(r));
    }
    const k = location(r);
    if (entries.has(k)) throw Error('Duplicate baseline entry: ' + describe(r));
    entries.set(k, r);
  }
  return entries;
}

export function compareBaselines(before, after, provesMove = () => false, policyName = 'gate-ast') {
  if (!Object.hasOwn(policies, policyName)) throw Error('Unknown baseline policy: ' + policyName);
  const policy = policies[policyName];
  const color = policyName === 'color-token-attribute';
  const printed = policyName === 'event-printed-reward';
  const old = index(before, policy), now = index(after, policy);
  const removed = [...old.values()].filter(r => !now.has(location(r)));
  const added = [...now.values()].filter(r => !old.has(location(r)));
  const errors = [], approvals = [], moves = [];
  for (const [k, r] of now) {
    const p = old.get(k);
    if (!p) continue;
    if (color || printed) {
      // Deferred debt is frozen: only shrink/removal and proven one-to-one
      // relocation are permitted. Verified classifications may change only
      // with independent exact-head approval.
      if (p.status !== r.status || r.count > p.count || p.reason !== r.reason)
        (r.status === (color ? 'deferred_topic' : 'legacy_debt') ? errors : approvals).push(
          (color ? 'Color attribute' : 'Event printed reward') + ' classification or count changed: ' + details(p) + ' -> ' + details(r));
    } else if (p.status !== r.status && r.status !== 'verified_allow')
      errors.push('Forbidden status transfer: ' + p.status + ' -> ' + r.status + ': ' + describe(r));
    else if (p.status !== r.status || r.count > p.count)
      (r.status === 'verified_allow' ? approvals : errors).push('Promotion or count growth: ' + details(r) + ' (' + p.count + ' -> ' + r.count + ')');
  }
  const pairings = new Map();
  for (const r of added) {
    if (removed.some(p => p.normalizedExpression === r.normalizedExpression && p.category !== r.category &&
        ((p.file === r.file && p.function === r.function) || provesMove(p, r)))) {
      errors.push('Forbidden gate category transfer: ' + details(r));
    }
    // No pooled allowances. In particular, a partial decrease at an existing site is not a move.
    const matches = removed.filter(p => p.normalizedExpression === r.normalizedExpression &&
      p.category === r.category && p.status === r.status &&
      p.count === r.count && (!(color || printed) || p.reason === r.reason) && provesMove(p, r));
    pairings.set(r, matches);
  }
  for (const [r, matches] of pairings) {
    const p = matches[0];
    if (p && matches.length === 1 && [...pairings.values()].filter(items => items.includes(p)).length === 1) {
      moves.push(describe(p) + ' -> ' + describe(r) + ' (x' + r.count + ', unchanged declaration, reason: ' + p.reason + ' -> ' + r.reason + ')');
    } else {
      ((color ? r.status !== 'deferred_topic' : r.status === 'verified_allow') ? approvals : errors).push('New or unproven ' + r.status + ': ' + details(r));
    }
  }
  return { errors, approvals, moves };
}

// Exact declaration witness: compare complete compiler tokens, not nearby lines, source line
// numbers, or names alone. Accept top-level function declarations and single const arrows.
// Other wrapper shapes or ambiguous overloads are not automatically considered pure moves.
export function declarationWitness(ts, text, file) {
  const out = new Map();
  if (text === null) return out;
  out.set('<module>', text);
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  if (sf.parseDiagnostics.length) throw Error('Cannot verify move in invalid TS: ' + file);
  for (const s of sf.statements) {
    // Keep unsupported declarations visible as occupants of a site. A rewritten
    // let/function expression or class using the old name is not a removed site.
    const names = ts.isVariableStatement(s) ? s.declarationList.declarations.map(d => d.name)
      : s.name ? [s.name] : [];
    let name;
    if (ts.isFunctionDeclaration(s) && s.name && s.body) name = s.name;
    if (ts.isVariableStatement(s) && (s.declarationList.flags & ts.NodeFlags.Const) && s.declarationList.declarations.length === 1) {
      const d = s.declarationList.declarations[0];
      if (ts.isIdentifier(d.name) && d.initializer && ts.isArrowFunction(d.initializer)) name = d.name;
    }
    if (!name) {
      for (const other of names) if (ts.isIdentifier(other)) out.set(other.getText(sf), null);
      continue;
    }
    const tokens = [];
    function visit(n) {
      if (n === name) { tokens.push(['declarator']); return; }
      if (ts.isJSDoc(n) || (n.parent === s && n.kind === ts.SyntaxKind.ExportKeyword)) return;
      const children = n.getChildren(sf);
      if (children.length) children.forEach(visit);
      else tokens.push([n.kind, n.getText(sf)]);
    }
    visit(s);
    const id = name.getText(sf);
    out.set(id, out.has(id) ? null : JSON.stringify(tokens));
  }
  return out;
}

export function matchWitness(load, hits) {
  return (p, r) => {
    // Scanner keys include enclosing named helpers ("outer.inner.visit").
    // A moved outer declaration proves inner sites only at the identical relative scope.
    const [from, ...oldScope] = p.function.split('.');
    const [to, ...newScope] = r.function.split('.');
    if (tuple(...oldScope) !== tuple(...newScope)) return false;
    const oldDecl = load('before', p.file).get(from);
    // A forwarding declaration at the original location is fine: it is the
    // old rule expression that must disappear, not necessarily its wrapper.
    return typeof oldDecl === 'string' && oldDecl === load('after', r.file).get(to) &&
      hits('before', p) === p.count && hits('after', p) === 0 &&
      hits('before', r) === 0 && hits('after', r) === r.count;
  };
}

function compareGit(base, head) {
  const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  for (const sha of [base, head]) {
    if (!/^[0-9a-f]{40}$/.test(sha ?? '') || git('rev-parse', '--verify', sha + '^{commit}').trim() !== sha)
      throw Error('An exact available commit SHA is required');
  }
  if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') throw Error('Shallow history: fetch full ancestry');
  const ancestors = git('merge-base', '--all', base, head).trim().split(/\s+/);
  if (ancestors.length !== 1 || !/^[0-9a-f]{40}$/.test(ancestors[0])) throw Error('Missing or ambiguous merge-base');
  const start = ancestors[0];
  console.log('Gate baseline: merge-base ' + start + ' -> PR head ' + head);
  const read = (sha, path) => {
    const meta = git('ls-tree', '-z', sha, '--', path);
    if (!meta) return null;
    if (!/^100(?:644|755) blob [\da-f]{40}\t/.test(meta)) throw Error('Not a regular file: ' + path);
    return git('cat-file', 'blob', sha + ':' + path);
  };
  const result = { errors: [], approvals: [], moves: [] };
  // The trusted base compares exact historical fixture debt; no candidate code runs.
  const fixtureManifest = 'scripts/tests/roster-fixture-guard-baseline.json';
  const beforeFixture = read(start, fixtureManifest), afterFixture = read(head, fixtureManifest);
  if (afterFixture === null) throw Error('Missing fixture baseline');
  if (beforeFixture === null) {
    if (read(base, fixtureManifest) !== null) throw Error('Fixture policy already adopted: rebase onto the current main');
    indexFixtureBaseline(JSON.parse(afterFixture));
    result.approvals.push('[roster-fixture] First adoption requires independent exact-head approval');
  } else {
    result.errors.push(...compareFixtureBaseline(JSON.parse(beforeFixture), JSON.parse(afterFixture)).map(e=>'[roster-fixture] '+e));
  }
  for (const [name, policy] of Object.entries(policies)) {
    const rows = sha => {
      const text = read(sha, policy.manifest);
      if (text === null) throw Error('Missing baseline: ' + policy.manifest + ' at ' + sha);
      return JSON.parse(text);
    };
    const cache = new Map();
    function evidence(side, file) {
      const k = tuple(side, file);
      if (!cache.has(k)) {
        const source = read(side === 'before' ? start : head, 'packages/rules/src/' + file);
        const require = createRequire(import.meta.url); // trusted policy checkout only
        const scanSource = require(policy.scanner)[policy.scan];
        const counts = new Map();
        for (const hit of source === null ? [] : scanSource(file, source)) {
          const id = location(hit); counts.set(id, (counts.get(id) ?? 0) + 1);
        }
        cache.set(k, { declarations:declarationWitness(require('typescript'), source, file), counts });
      }
      return cache.get(k);
    }
    const witness = matchWitness((s, f) => evidence(s, f).declarations,
      (s, r) => evidence(s, r.file).counts.get(location(r)) ?? 0);
    const compared = compareBaselines(rows(start), rows(head), witness, name);
    for (const key of Object.keys(result))
      result[key].push(...compared[key].map(message => '[' + name + '] ' + message));
  }
  return result;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { errors, approvals, moves } = compareGit(...process.argv.slice(2));
    for (const m of moves) console.log('MOVE:', JSON.stringify(m));
    for (const m of approvals) console.error('Independent exact-head approval required:', m);
    for (const e of errors) console.error('BLOCK:', e);
    process.exitCode = errors.length ? 1 : approvals.length ? 2 : 0;
  } catch (e) {
    console.error('Baseline comparison failed:', e.message);
    process.exitCode = 1;
  }
}

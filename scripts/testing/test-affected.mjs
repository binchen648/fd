import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';

// The checkout is GitHub's merge commit. Compare it to the exact base of this
// event, including deletions and both sides of a rename.
export function selectAffected(paths, files, fast, assets) {
  const changed = paths.filter(path => !/^(docs\/)|\.(md|mdx)$/i.test(path));
  const touches = pattern => changed.some(path => pattern.test(path));
  const shared = touches(/^(packages\/(contracts|game-contracts|content)\/|data\/|package(-lock)?\.json$|tsconfig)/);
  const client = shared || touches(/^(apps\/client\/|e2e\/)/);
  const server = shared || touches(/^(apps\/server\/|packages\/rules\/src\/)/);
  const stems = new Set(changed.map(path => basename(path).replace(/\.[^.]+$/, '')));
  const selected = new Set();
  for (const file of files) {
    if (fast.includes(file) || assets.includes(file) || /full-match|full-seven-player|\/match-session\.test\./.test(file)) continue;
    if (changed.includes(file) || stems.has(basename(file, '.test.ts')) ||
        (shared && file.startsWith('packages/content/src/__tests__/')) ||
        (touches(/^packages\/rules\/src\//) && file.startsWith('packages/rules/tests/core/')) ||
        (touches(/^packages\/(pipeline|providers)\//) && file.startsWith('packages/pipeline/tests/')) ||
        (touches(/^(\.github\/|scripts\/testing\/|vitest\.config)/) && file === 'scripts/tests/phase3-preflight.test.ts')) {
      selected.add(file);
    }
  }
  return { client, server, tests: [...selected] };
}

export function runAffected({ root, cli, fast, assets, collect }) {
  const base = process.env.BASE_SHA;
  if (!/^[a-f0-9]{40}$/.test(base)) throw new Error('Expected BASE_SHA from the push or PR event');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  const paths = (/^0+$/.test(base) ? git('ls-files', '-z') :
    git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD')).split('\0').filter(Boolean);
  const plan = selectAffected(paths, collect([]).values(), fast, assets);
  console.log('Affected tests', plan);
  function run(dir, args) {
    execFileSync(process.execPath, [cli, 'run', ...args], { cwd: root + dir, stdio: 'inherit' });
  }
  // Empty filters would run the entire root suite.
  if (plan.tests.length) run('', plan.tests);
  if (plan.client) run('apps/client', ['--minWorkers=1', '--maxWorkers=2']);
  if (plan.server) run('apps/server', ['--exclude', 'src/*full-match.test.ts', '--exclude', 'src/full-seven-player-match.test.ts']);
}

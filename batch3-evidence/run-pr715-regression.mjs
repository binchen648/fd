import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('../', import.meta.url));
function run(file, args) {
  const result = spawnSync(process.execPath, [file, ...args], { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run('node_modules/tsx/dist/cli.mjs', [
 'scripts/compile-playtest-content-pack.ts','--pack','batch3-evidence/preflight/medusa-with-seventeen-pilot.json',
 '--output','batch3-evidence/preflight/out-medusa-with-seventeen-pilot',
]);
run('node_modules/vitest/vitest.mjs', [
 'run','--configLoader','runner','--no-cache','--config','batch3-evidence/vitest.batch3.config.mts',
 '--fileParallelism','--maxWorkers=2', ...process.argv.slice(2),
]);

import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

for (const file of readdirSync('batch4-evidence').filter(name => name.endsWith('-pilot.pack.json'))) {
  const slug = file.slice(0, -'-pilot.pack.json'.length);
  const result = spawnSync(process.execPath, [
    '--import', 'tsx', 'scripts/compile-playtest-content-pack.ts',
    '--pack', 'batch4-evidence/' + file, '--output', 'batch4-evidence/out-' + slug,
  ], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Could not compile ' + file, { cause: result.error });
}

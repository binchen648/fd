import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../../packages/content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import * as dataflow from '../../src/ability/resolution-dataflow';

it('runs the same compiler data-flow validation on both real activation triggers', () => {
  const manifest = JSON.parse(readFileSync('data/packs/fd-playtest-v1/pack.json', 'utf8'));
  manifest.authoringMasterFiles.push('data/authoring-candidates/master-ryuunosuke/master.ryuunosuke.json');
  const directory = mkdtempSync(join(tmpdir(), 'fd-ryuunosuke-compiler-'));
  const file = join(directory, 'pack.json');
  const validate = vi.spyOn(dataflow, 'validateResolutionDataFlowNodes');
  try {
    writeFileSync(file, JSON.stringify(manifest));
    compileExecutableCardPack(compileLoadedPlaytestPack(loadPlaytestContentPack(file, { workspaceRoot: process.cwd() })).library);
    for (const id of ['ryuunosuke.serial.workshop-deploy', 'ryuunosuke.serial.battle-win']) {
      expect(validate.mock.calls.some(([, path]) => path.includes(id)), id).toBe(true);
    }
  } finally {
    validate.mockRestore();
    rmSync(file, { force: true });
  }
});

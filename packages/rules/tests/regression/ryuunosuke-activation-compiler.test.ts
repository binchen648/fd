import { expect, it, vi } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../../packages/content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import * as dataflow from '../../src/ability/resolution-dataflow';

it('runs the same compiler data-flow validation on both real activation triggers', () => {
  const validate = vi.spyOn(dataflow, 'validateResolutionDataFlowNodes');
  try {
    compileExecutableCardPack(compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {workspaceRoot:process.cwd()})).library);
    for (const id of ['ryuunosuke.serial.workshop-deploy', 'ryuunosuke.serial.battle-win']) {
      expect(validate.mock.calls.some(([, path]) => path.includes(id)), id).toBe(true);
    }
  } finally {
    validate.mockRestore();
  }
});

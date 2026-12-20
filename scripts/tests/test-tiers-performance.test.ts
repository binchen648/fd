import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sourceAssetPath } from '../../packages/content/src/__tests__/source-assets';
import { describe, expect, it } from 'vitest';
import config from '../../vitest.config';
import { cliExcludes, describeTiming, FULL_MATCH_TIMEOUT_MS, RUNTIME_TIMEOUT_MS, runtimeTestFiles } from '../testing/test-policy';

describe('bounded test tier policy', () => {
  it('rebases archived and relative CHM references to the same supplied root, not the historical drive', () => {
    const root = resolve('unused-original-source-fixture');
    const relative = 'chm-extract/图包/ScreenShot_A.png';
    expect(sourceAssetPath(relative, root)).toBe(resolve(root, relative));
    expect(sourceAssetPath('D:/fd/' + relative, root)).toBe(resolve(root, relative));
    const legacy = 'workspaces/fate-domination-ui-redesign/src/content/generated/legacy-content.json';
    expect(sourceAssetPath('D:/fd/' + legacy, root)).toBe(resolve(root, legacy));
  });

  it.each(['D:/elsewhere/secret', '/tmp/other', 'chm-extract/../outside', 'apps/client/public/fake.png'])(
    'rejects unrelated paths instead of reading outside the bundle: %s', reference => {
      expect(() => sourceAssetPath(reference)).toThrow('Unexpected external evidence path');
    });
  it('preserves both CLI exclude syntaxes in every tier and does not invent exclusions', () => {
    expect(cliExcludes(['run','--exclude','legacy/*.test.ts','--exclude=other/*.test.ts','--maxWorkers','2']))
      .toEqual(['legacy/*.test.ts','other/*.test.ts']);
    expect(cliExcludes(['run','--maxWorkers','2'])).toEqual([]);
  });
  it('preserves strict unit limits and assigns Runtime a 20s default without file contention', () => {
    const projects = config.test!.projects as Array<{test: {name: string; testTimeout: number; fileParallelism: boolean}}>;
    expect(projects.find(project => project.test.name === 'unit')!.test.testTimeout).toBe(5_000);
    expect(projects.find(project => project.test.name === 'runtime')!.test.testTimeout).toBe(20_000);
    expect(config.test!.fileParallelism).toBe(false);
  });
  it.each([
    'packages/rules/tests/regression/fb2-ruler-seal-subsystem.test.ts',
    'packages/rules/tests/regression/golden-flow-2-combat-power-winner-vp.test.ts',
    'packages/rules/tests/regression/fb2-required-additional-play.test.ts',
    'packages/rules/tests/fb2-48-combat-opponent-power-vp-reward.test.ts',
  ])('routes historical Runtime consumers to integration budget: %s', (file) => {
    expect(runtimeTestFiles).toContain(file);
  });
  it.each([
    ['packages/rules/tests/match-session.test.ts', '90_000'],
    ['packages/rules/tests/acceptance/seven-roster-full-match.test.ts', '90_000'],
    ['packages/rules/tests/regression/full-seven-player-match.test.ts', '90_000'],
    ['apps/server/src/full-seven-player-match.test.ts', '180_000'],
  ])('gives complete-match cases a finite budget in %s', (file, budget) => {
    const source = readFileSync(file, 'utf8');
    expect(source).toMatch(new RegExp(`},\\s*${budget}\\)`));
  });

  it('keeps functional pass distinct from exceeding the recorded old performance budget', () => {
    const row=describeTiming({file:'full.test.ts',name:'full',fullName:'full',project:'runtime',state:'passed',durationMs:35_000,timeoutMs:FULL_MATCH_TIMEOUT_MS},
      {file:'full.test.ts',name:'full',state:'passed',durationMs:25_000,oldLimitMs:30_000,platform:process.platform,nodeMajor:Number(process.versions.node.split('.')[0]),source:'previous-run'});
    expect(row).toMatchObject({state:'passed',tier:'L3',timeoutMs:90_000,exceedsOldLimit:true,deltaMs:10_000,regressionWarning:true});
  });

  it('does not invent a duration, baseline or regression for a skipped or unmatched test', () => {
    const row=describeTiming({file:'runtime.test.ts',name:'skip',fullName:'skip',project:'runtime',state:'skipped',durationMs:null,timeoutMs:RUNTIME_TIMEOUT_MS});
    expect(row).toMatchObject({tier:'L2',durationMs:null,previousDurationMs:null,deltaMs:null,exceedsOldLimit:null,regressionWarning:false});
  });

  it('retains failed timeout observations without treating them as completed performance baselines', () => {
    const failed={file:'full.test.ts',name:'full',state:'failed',durationMs:13_000,oldLimitMs:10_000,
      platform:process.platform,nodeMajor:Number(process.versions.node.split('.')[0]),source:'timed-out-run'};
    const row=describeTiming({file:'full.test.ts',name:'full',fullName:'full',project:'runtime',state:'passed',durationMs:35_000,timeoutMs:FULL_MATCH_TIMEOUT_MS},failed);
    expect(row).toMatchObject({state:'passed',previousState:'failed',exceedsOldLimit:true,
      comparableDuration:false,deltaMs:null,regressionWarning:false});
  });

  it('records cross-environment timing differences without declaring comparable regressions', () => {
    const row=describeTiming({file:'unit.test.ts',name:'unit',fullName:'unit',project:'unit',state:'passed',durationMs:4_000,timeoutMs:5_000},
      {file:'unit.test.ts',name:'unit',state:'passed',durationMs:1_000,oldLimitMs:5_000,platform:'different-platform',nodeMajor:Number(process.versions.node.split('.')[0]),source:'other-environment'});
    expect(row).toMatchObject({tier:'L1',deltaMs:3_000,comparableEnvironment:false,regressionWarning:false});
  });

  it.each([0,-1,Infinity,NaN])('rejects an invalid or unlimited timeout %s', (timeoutMs) => {
    expect(()=>describeTiming({file:'bad.test.ts',name:'bad',fullName:'bad',project:'unit',state:'passed',durationMs:1,timeoutMs})).toThrow('finite and positive');
  });
});

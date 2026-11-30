import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Reporter } from 'vitest/reporters';
import type { TestModule, Vitest } from 'vitest/node';
import { describeTiming, type TimingBaseline } from './test-policy';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default class PerformanceReporter implements Reporter {
  private context?: Vitest;
  constructor(private readonly label = 'root') {}

  onInit(context: Vitest) { this.context = context; }

  onTestRunEnd(modules: ReadonlyArray<TestModule>, errors: ReadonlyArray<unknown>, reason: string) {
    const output = resolve(root, `artifacts/test-performance/${this.label}.json`);
    const baselinePath = process.env.FD_TEST_PERF_BASELINE;
    const historyPath = baselinePath ? resolve(baselinePath) : output;
    const seed = JSON.parse(readFileSync(resolve(root, 'scripts/testing/performance-baseline.json'), 'utf8'));
    const previous: TimingBaseline[] = [...seed.tests];
    if (existsSync(historyPath)) {
      const history = JSON.parse(readFileSync(historyPath, 'utf8'));
      for (const row of history.tests) {
        if (row.durationMs === null || row.state === 'skipped') continue;
        previous.unshift({ file: row.file, name: row.fullName, state: row.state, durationMs: row.durationMs,
          oldLimitMs: row.oldLimitMs ?? row.timeoutMs, platform: history.run.platform,
          nodeMajor: Number(history.run.nodeVersion.split('.')[0]), source: history.run.commit });
      }
    }
    const tests = modules.flatMap(module => [...module.children.allTests()].map(test => {
      const file = relative(root, module.moduleId).split('\\').join('/');
      const baseline = previous.find(row => row.file === file
        && (row.name === test.fullName || row.name === test.name));
      // Reported TaskOptions omits per-case timeouts in Vitest 3. The actual
      // runner task retains the effective override, including the 90s cases.
      const task = this.context?.state.idMap.get(test.id);
      if (!task || task.type !== 'test') throw new Error(`Missing runner timing metadata: ${test.fullName}`);
      return describeTiming({ file, name: test.name, fullName: test.fullName,
        project: test.project.name || this.label, state: test.result().state,
        durationMs: test.diagnostic()?.duration ?? null,
        timeoutMs: task.timeout }, baseline);
    }));
    const oldBudgetWarnings = tests.filter(test => test.exceedsOldLimit).length;
    const regressions = tests.filter(test => test.regressionWarning).length;
    const comparableBaselines = tests.filter(test => test.comparableDuration).length;
    const nonComparableBaselines = tests.filter(test => test.previousDurationMs !== null && !test.comparableDuration).length;
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, JSON.stringify({ schemaVersion: 1, run: {
      label: this.label, reason, recordedAt: new Date().toISOString(),
      commit: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
      nodeVersion: process.versions.node, platform: process.platform, arch: process.arch,
    }, summary: { tests: tests.length, errors: errors.length, oldBudgetWarnings, regressions,
      comparableBaselines, nonComparableBaselines },
    modules: modules.map(module => ({ file: relative(root, module.moduleId).split('\\').join('/'), state: module.state() })),
    tests }, null, 2) + '\n');
    console.log(`[test-performance] ${this.label}: ${oldBudgetWarnings} exceed recorded old budgets; ${regressions} regressions among ${comparableBaselines} comparable completed baselines; ${nonComparableBaselines} non-comparable observations. ${output}`);
  }
}

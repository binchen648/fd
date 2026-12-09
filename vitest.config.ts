import { configDefaults, defineConfig } from "vitest/config";
import { cliExcludes, rootTestFiles, runtimeTestFiles, UNIT_TIMEOUT_MS, RUNTIME_TIMEOUT_MS } from './scripts/testing/test-policy';
import PerformanceReporter from './scripts/testing/performance-reporter';

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    // Full-match simulations and historical proof suites share limited CI CPU.
    // Preserve existing serialization; budget changes do not fix performance.
    fileParallelism: false,
    setupFiles: ['./scripts/testing/vitest-rpc-yield.ts'],
    reporters: ['default', new PerformanceReporter('root')],
    projects: [
      { extends: true, test: { name: 'unit', include: rootTestFiles,
        exclude: [...configDefaults.exclude, ...runtimeTestFiles, ...cliExcludes(process.argv)], testTimeout: UNIT_TIMEOUT_MS } },
      { extends: true, test: { name: 'runtime', include: runtimeTestFiles,
        exclude: [...configDefaults.exclude, ...cliExcludes(process.argv)],
        testTimeout: RUNTIME_TIMEOUT_MS } },
    ],
  },
});

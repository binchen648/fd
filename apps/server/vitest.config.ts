import { defineConfig } from 'vitest/config';
import { RUNTIME_TIMEOUT_MS } from '../../scripts/testing/test-policy';
import PerformanceReporter from '../../scripts/testing/performance-reporter';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    name: 'server',
    testTimeout: RUNTIME_TIMEOUT_MS,
    fileParallelism: false,
    reporters: ['default', new PerformanceReporter('server')],
  },
});

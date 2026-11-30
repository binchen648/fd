import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import PerformanceReporter from '../../scripts/testing/performance-reporter';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['./src/test/setup.ts'],
    reporters: ['default', new PerformanceReporter('client')],
  },
});

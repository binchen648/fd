import { defineConfig } from 'vitest/config';

// This deliberately is not collected by the root Vitest suite or test:fast.
export default defineConfig({test:{
  include:['scripts/testing/invariant-stress.ts'],environment:'node',fileParallelism:false,
  maxWorkers:1,reporters:['default'],testTimeout:0,
}});

import { defineConfig } from 'vitest/config';
import { aliases } from './local-alias.mjs';
export default defineConfig({
  resolve: { alias: Object.entries(aliases).map(([k,replacement])=>({find:new RegExp('^'+k+'$'),replacement})) },
  test:{ fileParallelism:false, testTimeout:12000 },
});

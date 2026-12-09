import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';
const local=(p:string)=>fileURLToPath(new URL(p,import.meta.url));
export default defineConfig({
  resolve:{alias:[
    {find:'@fd/content/rules',replacement:local('../packages/content/src/rules-api.ts')},
    {find:'@fd/content/playtest-pack',replacement:local('../packages/content/src/playtest-content-pack.ts')},
    {find:/^@fd\/content$/,replacement:local('../packages/content/src/index.ts')},
  ]},
  test:{include:['packages/rules/tests/regression/battle-shared-victory-vp-trigger.test.ts','packages/rules/tests/regression/battle-terminal-source-card-zone.test.ts','packages/rules/tests/regression/battle-winner-conformance.test.ts'],fileParallelism:false},
});

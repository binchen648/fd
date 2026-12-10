import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';
const local=(p:string)=>fileURLToPath(new URL(p,import.meta.url));
export default defineConfig({
  resolve:{alias:[
    {find:'@fd/content/rules',replacement:local('../packages/content/src/rules-api.ts')},
    {find:'@fd/content/playtest-pack',replacement:local('../packages/content/src/playtest-content-pack.ts')},
    {find:/^@fd\/content$/,replacement:local('../packages/content/src/index.ts')},
  ]},
  test:{include:[
    'batch5-evidence/*.test.ts',
    'packages/rules/tests/regression/fb2-saber-magic-resistance.test.ts',
    'packages/rules/tests/regression/fb2-event-rule-executable-bridge.test.ts',
    'packages/rules/tests/regression/runtime-a-facedown-activate.test.ts',
    'packages/rules/tests/regression/runtime-a-ozy-s1-s3.test.ts',
  ],fileParallelism:false},
});

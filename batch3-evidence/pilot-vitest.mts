import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
const p=(f:string)=>fileURLToPath(new URL(f,import.meta.url));
export default defineConfig({
 resolve:{alias:[
 {find:'@fd/content/rules',replacement:p('../packages/content/src/rules-api.ts')},
 {find:'@fd/content/playtest-pack',replacement:p('../packages/content/src/playtest-content-pack.ts')},
 {find:'@fd/content',replacement:p('../packages/content/src/index.ts')},
 {find:'@fd/game-contracts',replacement:p('../packages/game-contracts/src/index.ts')}]},
 test:{fileParallelism:false,testTimeout:12000},
});

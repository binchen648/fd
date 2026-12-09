import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import localRules from '../packages/rules/package.json';
import localContracts from '../packages/game-contracts/package.json';
const at=(path:string)=>fileURLToPath(new URL(path,import.meta.url));
export default defineConfig({
 resolve:{alias:[
  ...Object.entries(localRules.exports).map(([key,path])=>({find:key==='.'?/^@fd\/rules$/:new RegExp('^@fd/rules'+key.slice(1)+'$'),replacement:at('../packages/rules/'+path)})),
  ...Object.entries(localContracts.exports).filter(([,path])=>typeof path==='string').map(([key,path])=>({find:new RegExp('^@fd/game-contracts'+key.slice(1)+'$'),replacement:at('../packages/game-contracts/'+path)})),
  {find:'@fd/content/rules',replacement:at('../packages/content/src/rules-api.ts')},
  {find:'@fd/content/playtest-pack',replacement:at('../packages/content/src/playtest-content-pack.ts')},
  {find:/^@fd\/content$/,replacement:at('../packages/content/src/index.ts')},
 ]},
 test:{environment:'jsdom',include:['apps/client/src/state/remote-room-fixture.test.ts']},
});

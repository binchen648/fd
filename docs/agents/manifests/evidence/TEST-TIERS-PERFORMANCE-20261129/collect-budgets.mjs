import { createVitest } from 'vitest/node';
import { resolve, relative } from 'node:path';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root=process.cwd();
const rows=[];
for(const server of [false,true]){
 const context=await createVitest('test',{watch:false,maxWorkers:1,reporters:[],...(server?{root:resolve('apps/server'),config:resolve('apps/server/vitest.config.ts')}:{})});
 try{
  const filters=server?['src/full-seven-player-match.test.ts']:['packages/rules/tests/match-session.test.ts','packages/rules/tests/acceptance/seven-roster-full-match.test.ts','packages/rules/tests/regression/full-seven-player-match.test.ts','packages/rules/tests/core/map-engine.test.ts','packages/rules/tests/executable-card-pack.test.ts'];
  const specs=await context.globTestSpecifications(filters);
  await context.collectTests(specs);
  for(const module of context.state.getTestModules()) for(const test of module.children.allTests()){
   const task=context.state.idMap.get(test.id);
   assert.equal(task?.type,'test');
   assert.equal(test.diagnostic()?.duration,undefined,'Collection must not execute tests');
   rows.push({file:relative(root,module.moduleId).split('\\').join('/'),name:test.name,project:test.project.name,timeoutMs:task.timeout});
  }
 }finally{await context.close();}
}
const full=rows.filter(row=>row.timeoutMs===90000);
assert.equal(full.length,5);
for(const row of rows) {
 if(row.timeoutMs===90000) continue;
 if(row.project==='unit') assert.equal(row.timeoutMs,5000);
 else assert.equal(row.timeoutMs,20000);
}
writeFileSync('docs/agents/manifests/evidence/TEST-TIERS-PERFORMANCE-20261129/collected-budgets.json',JSON.stringify({executedTests:0,collectedTests:rows.length,fullMatchCases:full,tests:rows},null,2)+'\n');
console.log(JSON.stringify({executedTests:0,collectedTests:rows.length,fullMatchCases:full.length,budgets:[5000,20000,90000]}));

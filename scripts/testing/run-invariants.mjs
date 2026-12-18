import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../..', import.meta.url));
const cli=join(root,'node_modules','vitest','vitest.mjs');
const help='npm run test:invariants -- [--seed-from 20260904] [--seed-to 20260923 | --games 20] [--batch 4] [--max-steps 1600] [--report PATH]';
const raw=process.argv.slice(2);
if (raw.includes('--help')) { console.log(help); process.exit(0); }
const allowed=new Set(['seed-from','seed-to','games','batch','max-steps','report']);
const args=new Map();
for(let index=0;index<raw.length;index++) {
  const [key,...rest]=raw[index].replace(/^--/,'').split('=');
  const value=rest.length?rest.join('='):raw[++index];
  if (!allowed.has(key)||!value||value.startsWith('--')||args.has(key)) throw new Error(help);
  args.set(key,value);
}
function integer(name,fallback,min,max) {
  const value=args.has(name)?Number(args.get(name)):fallback;
  if (!Number.isSafeInteger(value)||value<min||value>max) throw new Error('Invalid --'+name);
  return value;
}
const from=integer('seed-from',20260904,1,2**32-1);
const to=integer('seed-to',from,from,2**32-1);
if (args.has('seed-to')&&args.has('games')) throw new Error('Use --seed-to or --games, not both');
const games=args.has('seed-to')?to-from+1:integer('games',20,1,10000);
if(games>10000||from+games-1>2**32-1)throw new Error('Seed range exceeds limits');
const batch=integer('batch',4,1,20);
const maxSteps=integer('max-steps',1600,20,10000);
const scratch=mkdtempSync(join(tmpdir(),'fd-invariants-'));
const report=resolve(args.get('report')??join(root,'artifacts','invariants','latest.json'));
const rows=[];
const infrastructureErrors=[];
const started=Date.now();
function checkpoint() {
  mkdirSync(dirname(report),{recursive:true});
  const completed=rows.filter(r=>r.complete).length;
  const passed=rows.filter(r=>r.complete&&r.violationCount===0).length;
  writeFileSync(report,JSON.stringify({seedFrom:from,seedTo:from+games-1,requested:games,attempted:rows.length,completed,passed,
    violations:rows.reduce((sum,row)=>sum+row.violationCount,0),durationMs:Date.now()-started,
    maxSteps,batch,infrastructureErrors,results:rows},null,2)+'\n');
}
try {
  for(let offset=0;offset<games;offset+=batch) {
    const count=Math.min(batch,games-offset), seed=from+offset;
    const part=join(scratch,'batch-'+offset+'.ndjson');
    console.log('[invariants] seeds '+seed+'–'+(seed+count-1));
    const child=spawnSync(process.execPath,[cli,'run','--config','scripts/testing/invariant-stress.config.ts'],{
      cwd:root,stdio:'inherit',env:{...process.env,FD_INVARIANT_FROM:String(seed),FD_INVARIANT_COUNT:String(count),
        FD_INVARIANT_STEPS:String(maxSteps),FD_INVARIANT_BATCH_REPORT:part},
      timeout:Math.max(240_000,count*180_000),
    });
    try {
      for(const line of readFileSync(part,'utf8').trim().split('\n').filter(Boolean)) rows.push(JSON.parse(line));
    } catch(error) { infrastructureErrors.push({seed,type:'missing_or_invalid_batch_evidence',message:String(error)}); }
    if (child.error||child.status!==0) infrastructureErrors.push({seed,type:'worker_failed',status:child.status,message:child.error?.message});
    checkpoint();
  }
} finally {
  checkpoint();
  for (const name of readdirSync(scratch)) if (/^batch-[0-9]+\.ndjson$/.test(name)) unlinkSync(join(scratch,name));
  rmdirSync(scratch);
}
const results=JSON.parse(readFileSync(report,'utf8'));
console.log('[invariants] '+JSON.stringify({requested:games,attempted:results.attempted,completed:results.completed,
  passed:results.passed,violations:results.violations,durationMs:results.durationMs,infrastructureErrors,report}));
if(results.passed!==games||infrastructureErrors.length)process.exitCode=1;

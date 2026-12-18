import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../..', import.meta.url));
const cli=join(root,'node_modules','vitest','vitest.mjs');
export const help='npm run test:invariants -- [--seeds=20260904,20260905 | --seed-from 20260904 [--seed-to 20260923 | --games 20]] [--workers=3] [--fail-fast] [--max-steps 1600] [--report PATH]';

export function parseInvariantArgs(raw) {
  const allowed=new Set(['seed-from','seed-to','games','seeds','workers','batch','max-steps','report']);
  const args=new Map();
  for(let index=0;index<raw.length;index++) {
    const token=raw[index];
    if (token==='--fail-fast') {
      if (args.has('fail-fast')) throw new Error(help);
      args.set('fail-fast',true);
      continue;
    }
    if(!token.startsWith('--'))throw new Error(help);
    const [key,...rest]=token.slice(2).split('=');
    const value=rest.length?rest.join('='):raw[++index];
    if (!allowed.has(key)||!value||value.startsWith('--')||args.has(key)) throw new Error(help);
    args.set(key,value);
  }
  function validNumber(value,min,max,name) {
    if(typeof value==='string'&&!/^\d+$/.test(value)) throw new Error('Invalid --'+name);
    const n=Number(value);
    if (!Number.isSafeInteger(n)||n<min||n>max) throw new Error('Invalid --'+name);
    return n;
  }
  const integer=(name,fallback,min,max)=>validNumber(args.get(name)??fallback,min,max,name);
  const limit=2**32-1;
  let seeds;
  if(args.has('seeds')){
    if(['seed-from','seed-to','games'].some(k=>args.has(k)))throw new Error('Use --seeds or a seed range, not both');
    seeds=args.get('seeds').split(',').map(v=>validNumber(v,1,limit,'seeds'));
    if(seeds.length!==new Set(seeds).size||seeds.length>10000)throw new Error('Duplicate or excessive seeds');
  }else{
    const from=integer('seed-from',20260904,1,limit);
    if (args.has('seed-to')&&args.has('games')) throw new Error('Use --seed-to or --games, not both');
    const games=args.has('seed-to')?integer('seed-to',from,from,limit)-from+1:integer('games',20,1,10000);
    if(games>10000||from+games-1>limit)throw new Error('Seed range exceeds limits');
    seeds=Array.from({length:games},(_,i)=>from+i);
  }
  // Keep the old option and JSON field for existing callers. For isolation a child
  // always executes exactly one seed; --workers exclusively controls concurrency.
  return {seeds,workers:integer('workers',1,1,12),batch:integer('batch',4,1,20),
    maxSteps:integer('max-steps',1600,20,10000),failFast:args.has('fail-fast'),
    report:resolve(args.get('report')??join(root,'artifacts','invariants','latest.json'))};
}

/** On first failure, fail-fast stops dispatching pending work; in-flight seeds finish and retain evidence. */
export async function runInvariantPool(seeds,workers,failFast,run,onResult=()=>{}) {
  let cursor=0, stopped=false;
  const results=new Map();
  await Promise.all(Array.from({length:Math.min(workers,seeds.length)},async()=>{
    while(!stopped&&cursor<seeds.length){
      const index=cursor++,seed=seeds[index];
      let result;
      try {result=await run(seed,index);}
      catch(error){result={error:{seed,type:'worker_failed',message:String(error)}};}
      results.set(index,result);
      if (failFast&&(result.error||!result.row?.complete||result.row.violationCount!==0)) stopped=true;
      onResult(collect(),stopped);
    }
  }));
  return {results:collect(),stopped};
  function collect(){return [...results].sort(([a],[b])=>a-b).map(([,value])=>value);}
}

async function runChild(seed,index,scratch,maxSteps) {
  const part=join(scratch,'seed-'+index+'.ndjson');
  console.log('[invariants] start '+seed);
  return await new Promise(resolveChild=>{
    execFile(process.execPath,[cli,'run','--config','scripts/testing/invariant-stress.config.ts'],{
      cwd:root,env:{...process.env,FD_INVARIANT_FROM:String(seed),FD_INVARIANT_COUNT:'1',FD_INVARIANT_STEPS:String(maxSteps),
        FD_INVARIANT_BATCH_REPORT:part},timeout:240_000,maxBuffer:2*1024*1024,windowsHide:true,
    },(error,stdout,stderr)=>{
      let row, failure;
      try {
        const records=readFileSync(part,'utf8').trim().split('\n').filter(Boolean);
        if(records.length!==1)throw new Error('Expected exactly one seed report');
        row=JSON.parse(records[0]);
        if(row.seed!==seed||typeof row.complete!=='boolean'||!Number.isSafeInteger(row.violationCount)||row.violationCount<0)
          throw new Error('Invalid seed report');
      } catch(e) {row=undefined;failure={seed,type:'missing_or_invalid_seed_evidence',message:String(e)};}
      if(error)failure={seed,type:'worker_failed',status:error.code,message:String(stderr||stdout||error.message).slice(-1500)};
      if(row)console.log('[invariant-game] '+JSON.stringify({seed,complete:row.complete,round:row.round,steps:row.steps,
        restores:row.restores,violations:row.violationCount,ms:row.durationMs}));
      if(failure)console.error('[invariants] '+JSON.stringify(failure));
      resolveChild({row,error:failure});
    });
  });
}

export async function main(raw) {
  if (raw.includes('--help')) { console.log(help); return 0; }
  const {seeds,workers,batch,maxSteps,failFast,report}=parseInvariantArgs(raw);
  const scratch=mkdtempSync(join(tmpdir(),'fd-invariants-'));
  const started=Date.now();
  let results=[],stopped=false;
  function checkpoint(){
    const rows=results.flatMap(r=>r.row?[r.row]:[]);
    const infrastructureErrors=results.flatMap(r=>r.error?[r.error]:[]);
    const snapshot={seedFrom:Math.min(...seeds),seedTo:Math.max(...seeds),requested:seeds.length,attempted:rows.length,
      completed:rows.filter(r=>r.complete).length,passed:rows.filter(r=>r.complete&&r.violationCount===0).length,
      violations:rows.reduce((sum,row)=>sum+row.violationCount,0),durationMs:Date.now()-started,
      maxSteps,batch,infrastructureErrors,results:rows,workers,failFast,stoppedEarly:stopped&&results.length<seeds.length,seeds};
    mkdirSync(dirname(report),{recursive:true});
    writeFileSync(report,JSON.stringify(snapshot,null,2)+'\n');
    return snapshot;
  }
  try{
    ({results,stopped}=await runInvariantPool(seeds,workers,failFast,(seed,index)=>runChild(seed,index,scratch,maxSteps),
      (next,early)=>{results=next;stopped=early;checkpoint();}));
    const {requested,attempted,completed,passed,violations,durationMs,infrastructureErrors,stoppedEarly}=checkpoint();
    console.log('[invariants] '+JSON.stringify({requested,attempted,completed,passed,violations,durationMs,infrastructureErrors,stoppedEarly,report}));
    return passed===requested&&!infrastructureErrors.length?0:1;
  } finally {
    for(const name of readdirSync(scratch))if(/^seed-[0-9]+\.ndjson$/.test(name))unlinkSync(join(scratch,name));
    rmdirSync(scratch);
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await main(process.argv.slice(2));

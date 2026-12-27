// Only catalog membership changes can trigger this additional legacy-roster lane.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, relative, isAbsolute } from 'node:path';
const root=fileURLToPath(new URL('../../',import.meta.url));
const catalog='data/generated/fd-playtest-v1.content-library.json';
const baseline='scripts/tests/roster-fixture-guard-baseline.json';

function ids(lib, key) {
  const list=lib[key]?.map(c=>c.id);
  if (!Array.isArray(list)||!list.every(id=>typeof id==='string')||new Set(list).size!==list.length) throw Error('Invalid roster catalog '+key);
  return [...list].sort();
}
function eligible(lib) {
  const c=lib.rules?.characters, decks=lib.rules?.decks;
  if (!c||typeof c!=='object'||!decks||typeof decks!=='object') throw Error('Missing compiled roster eligibility');
  return Object.values(c).filter(x=>
    x.publicInformation?.initialRoster!=='replacement_only'&&(
      (x.kind==='master'&&(x.id!=='master.sakura'||x.publicInformation?.initialRoster==='starting'))||
      (x.kind==='servant'&&decks[x.id]?.length===12)
    )).map(x=>x.id).sort();
}
export function rosterChanged(before,after) {
  return ['masters','servants'].some(key=>JSON.stringify(ids(before,key))!==JSON.stringify(ids(after,key))) ||
    JSON.stringify(eligible(before))!==JSON.stringify(eligible(after));
}
export function rosterRiskFiles(inventory,allFiles,skip,shard,total) {
  if (!Number.isInteger(shard)||!Number.isInteger(total)||shard<1||shard>total) throw Error('Invalid roster fixture shard');
  const allowed=new Set(allFiles), excluded=new Set(skip);
  const files=[...new Set(inventory.map(row=>row.file))].filter(f=>allowed.has(f)&&!excluded.has(f)&&f.startsWith('packages/rules/')).sort();
  return files.filter((_,i)=>i%total===shard-1);
}
function readRosterChange(base) {
  const git=(...args)=>execFileSync('git',['--no-replace-objects',...args],{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024});
  if (!/^[a-f0-9]{40}$/.test(base??'')||git('rev-parse','--verify',base+'^{commit}').trim()!==base) throw Error('Exact available BASE_SHA required');
  const before=JSON.parse(git('show',base+':'+catalog));
  const after=JSON.parse(readFileSync(root+catalog,'utf8'));
  return rosterChanged(before,after);
}
function run(base,shard,total,planOnly) {
  if (!readRosterChange(base)) {
    console.log('Roster membership unchanged; legacy fixture sweep not required.');
    return;
  }
  const cli=fileURLToPath(new URL('../../node_modules/vitest/vitest.mjs',import.meta.url));
  const collect=JSON.parse(execFileSync(process.execPath,[cli,'list','--filesOnly','--json'],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024}));
  if(!Array.isArray(collect)||!collect.length) throw Error('Empty or invalid Vitest fixture collection');
  const all=collect.map(x=>{
    if(typeof x?.file!=='string') throw Error('Invalid Vitest fixture file row');
    const name=relative(root,resolve(root,x.file)).replaceAll('\\','/');
    if(!name||name==='..'||name.startsWith('../')||isAbsolute(name)) throw Error('Vitest fixture path outside project: '+x.file);
    return name;
  });
  const tier=fileURLToPath(new URL('./test-tiers.mjs',import.meta.url));
  const skips=['fast-paths','asset-paths'].flatMap(mode=>execFileSync(process.execPath,[tier,mode],{cwd:root,encoding:'utf8'}).trim().split(/\r?\n/).filter(Boolean));
  const files=rosterRiskFiles(JSON.parse(readFileSync(root+baseline,'utf8')),all,skips,shard,total);
  console.log('Roster changed, legacy fixture shard '+shard+'/'+total+' ('+files.length+' files)');
  if (planOnly) { console.log(files.join('\n')); return; }
  if (files.length) execFileSync(process.execPath,[cli,'run','--maxWorkers=1',...files],{cwd:root,stdio:'inherit'});
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try { if(process.argv[3]==='--changed-only') console.log(readRosterChange(process.argv[2])); else run(process.argv[2],Number(process.argv[3]),Number(process.argv[4]),process.argv[5]==='--plan'); }
  catch(e){ console.error('Roster admission fixture sweep failed:',e.message); process.exitCode=1; }
}

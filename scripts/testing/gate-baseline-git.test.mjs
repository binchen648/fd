// Real Git ancestry/CLI contract, intentionally not on the no-Git test:fast path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, renameSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const cli = fileURLToPath(new URL('./gate-baseline-diff.mjs', import.meta.url));
const manifest = 'packages/rules/tests/regression/gate-ast-guard-baseline.json';
const colorManifest = 'packages/rules/tests/regression/color-token-attribute-guard-baseline.json';
const printedManifest = 'packages/rules/tests/regression/event-printed-reward-guard-baseline.json';
const fixtureManifest = 'scripts/tests/roster-fixture-guard-baseline.json';
const fixtureRow = {file:'packages/rules/tests/example.test.ts',scope:'old scenario',category:'unfixed-roster',expression:'createMatchSession ( { seed : 1 } )',count:1,baselineLine:1};
const row = { file:'ability/old.ts', function:'oldGate', category:'face-state', normalizedExpression:'! c . faceDown',
  status:'legacy_debt', reason:'old physical check', count:1 };
const verified = { ...row, file:'ability/new.ts', status:'verified_allow' };
test('actual merge-base, immutable Git objects, move proof, shallow and unavailable lineage', t => {
  const root = mkdtempSync(join(tmpdir(), 'fd-gate-diff-'));
  t.after(() => rmSync(root, { recursive:true, force:true }));
  const repo = join(root,'repo'); mkdirSync(repo);
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:join(root,'empty.gitconfig'),
    GIT_AUTHOR_NAME:'test',GIT_AUTHOR_EMAIL:'test@example.invalid',GIT_COMMITTER_NAME:'test',GIT_COMMITTER_EMAIL:'test@example.invalid' };
  const git = (...args) => execFileSync('git',args,{cwd:repo,env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  const run = (cwd,base,head) => spawnSync(process.execPath,[cli,base,head],{cwd,env,encoding:'utf8'});
  function write(path,value) { const p=join(repo,path); mkdirSync(dirname(p),{recursive:true}); writeFileSync(p,value); }
  function commit(rows) { write(manifest,JSON.stringify(rows)); git('add','--all'); git('commit','-qm','fixture'); return git('rev-parse','HEAD'); }
  git('init','-q','-b','main');
  const oldPath='packages/rules/src/ability/old.ts', newPath='packages/rules/src/ability/new.ts';
  write(colorManifest,'[]');
  write(printedManifest,'[]');
  write(fixtureManifest, JSON.stringify([fixtureRow]));
  write(oldPath,'function oldGate(c: Card) {return !c.faceDown;}\n');
  const fork = commit([row]);
  git('checkout','-qb','candidate');
  const candidate = commit([row,verified]);
  git('checkout','-q','main');
  // The target tip also adds this allowance. Comparing tips instead of merge-base would silently accept it.
  write('unrelated','target-only'); const base = commit([row,verified]);
  write(manifest,'invalid dirty worktree is not evidence');
  const result = run(repo,base,candidate);
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stdout,new RegExp(fork + ' -> PR head ' + candidate));
  write(manifest,JSON.stringify([row,verified]));
  git('checkout','-qb','move',fork);
  renameSync(join(repo,oldPath),join(repo,newPath));
  write(newPath,'export function newGate(c: Card) {return !c.faceDown;}\n');
  const dest = {...row,file:'ability/new.ts',function:'newGate'};
  const moved = commit([dest]);
  assert.equal(run(repo,base,moved).status,0);
  assert.match(run(repo,base,moved).stdout,/MOVE:.*oldGate.*newGate/);
  write(newPath,'export function newGate(c: Card) {return c.open && !c.faceDown;}\n');
  const changed = commit([dest]); assert.equal(run(repo,base,changed).status,1);
  const shallow = join(root,'shallow');
  git('clone','-q','--no-local','--depth=1','--branch','move',pathToFileURL(repo).href,shallow);
  assert.equal(run(shallow,changed,changed).status,1);
  assert.match(run(shallow,changed,changed).stderr,/shallow/i);
  assert.equal(run(repo,'0'.repeat(40),changed).status,1);
  git('checkout','-qb','nested',fork);
  const outer = 'function oldGate(c: Card) { const inner = () => !c.faceDown; return inner(); }';
  write(oldPath,outer); const nestedBase=commit([{...row,function:'oldGate.inner'}]);
  renameSync(join(repo,oldPath),join(repo,newPath));
  write(newPath,'export ' + outer.replace('oldGate','newGate'));
  const nestedRow={...dest,function:'newGate.inner'};
  const nestedHead=commit([nestedRow]);
  assert.equal(run(repo,nestedBase,nestedHead).status,0);
  assert.match(run(repo,nestedBase,nestedHead).stdout,/oldGate\.inner.*newGate\.inner/);
  write(newPath,outer.replace('oldGate','newGate').replace('return inner();','notify(c); return inner();'));
  const nestedChange=commit([nestedRow]);
  assert.equal(run(repo,nestedBase,nestedChange).status,1);
  git('checkout','-qb','color-policy',fork);
  const colorSource="function oldGate(card: Card) {return card.cardFace.attributes.includes('\u9b54\u672f');}";
  const color={...row, normalizedExpression:"card . cardFace . attributes . includes ( '\u9b54\u672f' )",
    category:'hardcoded-attribute-predicate',status:'deferred_topic'};
  write(oldPath,colorSource);
  write(colorManifest,JSON.stringify([color]));
  const colorBase=commit([]);
  const introduced=run(repo,fork,colorBase);
  assert.equal(introduced.status,1,introduced.stderr);
  assert.match(introduced.stderr,/color-token-attribute.*deferred_topic/);
  // A deliberate independently-reviewed identity classification would return 2,
  // never a green pass, whereas new deferred debt cannot be approved by CI.
  git('checkout','-qb','color-identity',fork);
  write(oldPath,colorSource);
  write(colorManifest,JSON.stringify([{...color,status:'printed_identity'}]));
  const printed=commit([]);
  assert.equal(run(repo,fork,printed).status,2);
  git('checkout','-q','color-policy');
  renameSync(join(repo,oldPath),join(repo,newPath));
  write(newPath,'export '+colorSource.replace('oldGate','newGate'));
  const movedColor={...color,file:'ability/new.ts',function:'newGate'};
  write(colorManifest,JSON.stringify([movedColor]));
  const colorHead=commit([]);
  const verifiedMove=run(repo,colorBase,colorHead);
  assert.equal(verifiedMove.status,0,verifiedMove.stderr);
  assert.match(verifiedMove.stdout,/MOVE:.*color-token-attribute.*oldGate.*newGate/);
  write(colorManifest,JSON.stringify([{...movedColor,count:2}]));
  const grown=commit([]); assert.equal(run(repo,colorHead,grown).status,1);
  write(colorManifest,JSON.stringify([{...movedColor,status:'printed_identity'}]));
  const promoted=commit([]); assert.equal(run(repo,colorHead,promoted).status,2);
  write(colorManifest,JSON.stringify([movedColor]));
  const demoted=commit([]); assert.equal(run(repo,promoted,demoted).status,1);
  write(colorManifest,JSON.stringify([{...movedColor,status:'verified_allow'}]));
  const forged=commit([]); assert.equal(run(repo,colorHead,forged).status,1);
  assert.equal(run(repo,forged,forged).status,1); // malformed old data must not grandfather itself
  git('rm','--',colorManifest);
  const missing=commit([]); assert.equal(run(repo,colorHead,missing).status,1);
  // Third policy must be checked from immutable Git objects just like the
  // original policies. Fixtures above explicitly carry an empty third manifest.
  git('checkout','-qb','printed-reward-policy',fork);
  const rewardSource='function oldGate(c: Card) {return c.printedReward;}';
  const reward={...row,category:'raw-event-printed-reward-read',
    normalizedExpression:'c . printedReward',status:'legacy_debt'};
  write(oldPath,rewardSource);
  write(printedManifest,JSON.stringify([reward]));
  const rewardBase=commit([]);
  const newDebt=run(repo,fork,rewardBase);
  assert.equal(newDebt.status,1,newDebt.stderr);
  assert.match(newDebt.stderr,/event-printed-reward.*legacy_debt/);

  renameSync(join(repo,oldPath),join(repo,newPath));
  write(newPath,'export '+rewardSource.replace('oldGate','newGate'));
  const movedReward={...reward,file:'ability/new.ts',function:'newGate'};
  write(printedManifest,JSON.stringify([movedReward]));
  const rewardHead=commit([]);
  const rewardMove=run(repo,rewardBase,rewardHead);
  assert.equal(rewardMove.status,0,rewardMove.stderr);
  assert.match(rewardMove.stdout,/MOVE:.*event-printed-reward.*oldGate.*newGate/);

  write(printedManifest,JSON.stringify([{...movedReward,count:2}]));
  const rewardGrowth=commit([]);
  assert.equal(run(repo,rewardHead,rewardGrowth).status,1);
  write(printedManifest,JSON.stringify([{...movedReward,status:'verified_allow'}]));
  const rewardApproved=commit([]);
  const promotion=run(repo,rewardHead,rewardApproved);
  assert.equal(promotion.status,2);
  assert.match(promotion.stderr,/event-printed-reward.*verified_allow/);

  write(printedManifest,JSON.stringify([{...movedReward,status:'printed_identity'}]));
  const rewardCrossPolicy=commit([]);
  assert.equal(run(repo,rewardHead,rewardCrossPolicy).status,1);
  git('rm','--',printedManifest);
  const rewardMissing=commit([]);
  assert.equal(run(repo,rewardHead,rewardMissing).status,1);
  const noOldManifest=run(repo,rewardMissing,rewardMissing);
  assert.equal(noOldManifest.status,1);
  assert.match(noOldManifest.stderr,/Missing baseline:.*event-printed-reward/);
  // Fixture inventory debt may shrink, but no new callsite or increased count.
  git('checkout','-qb','fixture-roster-policy',fork);
  write(fixtureManifest,'[]');
  const fixtureShrink=commit([]);
  assert.equal(run(repo,fork,fixtureShrink).status,0);
  write(fixtureManifest,JSON.stringify([{...fixtureRow,count:2}]));
  const fixtureGrowth=commit([]);
  assert.equal(run(repo,fork,fixtureGrowth).status,1);
  assert.match(run(repo,fork,fixtureGrowth).stderr,/roster-fixture.*only decrease/);
  write(fixtureManifest,JSON.stringify([{...fixtureRow,scope:'new scenario'}]));
  const fixtureReplacement=commit([]);
  assert.equal(run(repo,fork,fixtureReplacement).status,1);
  git('rm','--',fixtureManifest);
  assert.equal(run(repo,fork,commit([])).status,1);
  git('checkout','--orphan','unrelated-history');
  write('unrelated','independent root');
  const isolated=commit([dest]);
  assert.equal(run(repo,base,isolated).status,1);
});

test('CI first color adoption accepts only the exact old/new blob pair and governance paths', t => {
  const root = mkdtempSync(join(tmpdir(), 'fd-color-bootstrap-'));
  t.after(() => rmSync(root, { recursive:true, force:true }));
  const repo = join(root,'repo'); mkdirSync(repo);
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:join(root,'empty.gitconfig'),
    GIT_AUTHOR_NAME:'test',GIT_AUTHOR_EMAIL:'test@example.invalid',GIT_COMMITTER_NAME:'test',GIT_COMMITTER_EMAIL:'test@example.invalid' };
  const git = (...args) => execFileSync('git',args,{cwd:repo,env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  function write(path,value) { const p=join(repo,path); mkdirSync(dirname(p),{recursive:true}); writeFileSync(p,value); }
  function commit() { git('add','--all'); git('commit','-qm','fixture'); return git('rev-parse','HEAD'); }
  git('init','-q','-b','main');
  const policyPath = 'scripts/testing/gate-baseline-diff.mjs';
  write(policyPath,'// old trusted comparator\n'); write(colorManifest,'[]'); const old=commit();
  const oldPolicy=git('rev-parse',old+':'+policyPath), oldBlob=git('rev-parse',old+':'+colorManifest);
  git('checkout','-qb','candidate');
  write(colorManifest,'[{"status":"deferred_topic"}]'); const candidate=commit();
  const newBlob=git('rev-parse',candidate+':'+colorManifest);
  // Exercise the actual workflow shell, substituting just the three pinned
  // object IDs for this hermetic fixture repository.
  const workflow=readFileSync(new URL('../../.github/workflows/test.yml',import.meta.url),'utf8').replaceAll('\r\n','\n');
  const match=workflow.match(/# COLOR-ADOPTION-BEGIN\n([\s\S]*?)\n\s*# COLOR-ADOPTION-END/);
  assert.ok(match,'adoption must be explicitly bounded in CI workflow');
  const pins=['97fd30626721be5177fecdbba9e212e2d8661414','3ea98b439e64e607d3a0cbd8f53ab0759bd2b609','27d43565e3048be9735b2cb7b61aef21e9b0a4d9'];
  for(const pin of pins) assert.ok(match[1].includes(pin),'reviewed immutable blob pin missing: '+pin);
  const block=match[1].replaceAll(pins[0],oldPolicy).replaceAll(pins[1],oldBlob).replaceAll(pins[2],newBlob);
  const bash = process.platform==='win32' ? resolve(git('--exec-path'),'../../../bin/bash.exe') : 'bash';
  const run=(base,head,ancestor=base)=> {
    git('checkout','-q','--detach',base);
    return spawnSync(bash,['--noprofile','--norc','-c',
      'set -euo pipefail\n'+block+'\nprintf "%s\\n" "$color_adoption"\n'],
      {cwd:repo,env:{...env,BASE_SHA:base,HEAD_SHA:head,merge_base:ancestor,policy_path:policyPath},encoding:'utf8'});
  };
  const ok=run(old,candidate);
  assert.equal(ok.status,0,ok.stderr); assert.equal(ok.stdout.trim(),'true');
  assert.equal(run(old,old).stdout.trim(),'false');
  git('checkout','-q','candidate');
  write(colorManifest,'[{"status":"extra"}]'); const altered=commit();
  assert.notEqual(run(old,altered).status,0);
  git('checkout','-qb','unrelated-change',candidate);
  write('packages/rules/src/ability/changed.ts','// unrelated production change'); const prod=commit();
  const forbidden=run(old,prod);
  assert.notEqual(forbidden.status,0); assert.match(forbidden.stdout,/Unauthorized file/);
  git('checkout','-qb','authoring-change',candidate);
  write('data/authoring/changed.json','{}'); const authoring=commit();
  assert.notEqual(run(old,authoring).status,0);
  git('checkout','-qb','changed-old-policy',old);
  write(policyPath,'// different old comparator'); const incorrectOld=commit();
  write(colorManifest,'[{"status":"deferred_topic"}]'); const wrongOldHead=commit();
  assert.notEqual(run(incorrectOld,wrongOldHead).status,0);
  git('checkout','-qb','installed',old);
  write(policyPath,'// new policy: '+colorManifest); const installed=commit();
  write(colorManifest,'[{"status":"extra"}]'); const later=commit();
  // Installed evaluator handles the later change; first-adoption override is unreachable.
  const laterResult=run(installed,later);
  assert.equal(laterResult.status,0,laterResult.stderr); assert.equal(laterResult.stdout.trim(),'false');
});

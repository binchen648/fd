// Real Git ancestry/CLI contract, intentionally not on the no-Git test:fast path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const cli = fileURLToPath(new URL('./gate-baseline-diff.mjs', import.meta.url));
const manifest = 'packages/rules/tests/regression/gate-ast-guard-baseline.json';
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
  git('checkout','--orphan','unrelated-history');
  write('unrelated','independent root');
  const isolated=commit([dest]);
  assert.equal(run(repo,base,isolated).status,1);
});

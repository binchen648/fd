import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const snapshot = path.join(root, 'node_modules', '.oberon-first-x-review-context-20261130');
const tool = 'D:/fd/tools/fdkb.mjs';
const hash = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const provenance = [];
function copy(source, relative) {
  const destination = path.join(snapshot, relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
  provenance.push({ source, relative, sha256: hash(source) });
}
copy(tool, 'tools/fdkb.mjs');
const manifestDir = path.join(root, 'docs/agents/manifests/tasks');
for (const file of fs.readdirSync(manifestDir).filter((x) => x === 'A-OBERON-FIRST-ACTIVATION-X-20261130.json')) {
  copy(path.join(manifestDir, file), `docs/agents/manifests/tasks/${file}`);
}
// The existing indexer reads this legacy receipt location. Copy exact receipt
// bytes to its supported input; provenance retains their actual source paths.
const receipts = path.join(root, 'docs/agents/manifests/receipts');
for (const file of fs.readdirSync(receipts).filter((x) => x === 'A-OBERON-FIRST-ACTIVATION-X-20261130.json')) {
  copy(path.join(receipts, file), `docs/agent-efficiency/receipts/${file}`);
}
const api = await import(pathToFileURL(path.join(snapshot, 'tools/fdkb.mjs')));
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
// No global repository inventory is fabricated or imported. Unknown repository
// resolution stays unknown; manifests retain their explicit worktree paths.
const tasks = api.buildTasksIndex({ reposIndex: { entries: [], _meta: { mainHead: head } }, opts: { inferWorktree: false } });
const indexDir = path.join(snapshot, 'knowledge/index');
fs.mkdirSync(indexDir, { recursive: true });
fs.writeFileSync(path.join(indexDir, 'tasks.json'), JSON.stringify(tasks, null, 2));
fs.writeFileSync(path.join(snapshot, 'PROVENANCE.json'), JSON.stringify({ root, head, provenance, scope: 'Task-local context only; no global index replacement or verification promotion' }, null, 2));
const ids = ['A-OBERON-FIRST-ACTIVATION-X-20261130'];
for (const id of ids) {
  const result = api.findKnowledge({ root: snapshot, query: id, context: 'reviewer' });
  fs.writeFileSync(path.join(snapshot, `${id}.reviewer.json`), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ taskId: id, resolution: result.resolution, contextRoot: snapshot, source: 'exact manifest/receipt byte copies; existing unmodified fdkb generator', toolSha256: hash(tool) }));
}

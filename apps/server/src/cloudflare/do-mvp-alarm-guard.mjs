// Real workerd regression gate for DO Alarm runaway protection & SQLite rowsWritten bounds.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const require = createRequire(import.meta.url);
const cf = createRequire(path.resolve(process.env.FD_CF_TOOLCHAIN_ROOT ?? root, 'package.json'));
const { Miniflare } = cf('miniflare');
const { build } = require('esbuild');
const scriptName = 'fd-do-alarm-guard-proof';

const compiled = await build({
  absWorkingDir: root,
  write: false,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  external: ['node:*'],
  mainFields: ['module', 'main'],
  conditions: ['worker', 'import', 'default'],
  logLevel: 'silent',
  alias: {
    '@fd/rules/match-room': './packages/rules/src/match-room.ts',
    '@fd/rules/match-session': './packages/rules/src/match-session.ts',
    '@fd/content/rules': './packages/content/src/rules-api.ts',
    '@fd/content': './packages/content/src/index.ts',
    '@fd/game-contracts': './packages/game-contracts/src/index.ts',
  },
  stdin: {
    resolveDir: root,
    contents: `
      import worker, { FdMvpDirectory as NativeDir } from './apps/server/src/cloudflare/do-mvp-worker';
      import { FdMvpRoom as NativeRoom } from './apps/server/src/cloudflare/do-mvp-room';

      export default worker;
      export class FdMvpDirectory extends NativeDir {
        static failRemove = false;
        async fetch(req) {
          const url = new URL(req.url);
          if (url.hostname === 'fixture.invalid') {
            const body = await req.json();
            if (body.op === 'setFailRemove') { FdMvpDirectory.failRemove = Boolean(body.value); return new Response('ok'); }
          }
          if (FdMvpDirectory.failRemove && url.pathname === '/internal/remove') {
            return new Response('simulated directory outage', { status: 503 });
          }
          return super.fetch(req);
        }
      }

      export class FdMvpRoom extends NativeRoom {
        alarmCount = 0;
        rowsWrittenTotal = 0;
        lastAlarmRowsWritten = 0;
        constructor(ctx, env) {
          const origExec = ctx.storage.sql.exec.bind(ctx.storage.sql);
          ctx.storage.sql.exec = (...args) => {
            const cursor = origExec(...args);
            const rw = Number(cursor?.rowsWritten ?? 0);
            this.rowsWrittenTotal += rw;
            this.lastAlarmRowsWritten += rw;
            return cursor;
          };
          super(ctx, env);
        }
        async alarm() {
          this.alarmCount += 1;
          this.lastAlarmRowsWritten = 0;
          return super.alarm();
        }
        async fetch(req) {
          if (new URL(req.url).hostname !== 'fixture.invalid') return super.fetch(req);
          const data = await req.json();
          const storage = this.ctx.storage;
          if (data.op === 'metrics') {
            const exists = [...storage.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='fd_mvp_control'")];
            let control = null;
            if (exists.length) {
              const s = this.load();
              control = {
                aiAt: s.control.aiAt,
                noOpAlarms: s.control.noOpAlarms ?? 0,
                retireAttempts: s.control.retireAttempts ?? 0,
                closed: s.control.closed,
                hostExpires: s.control.hostExpires,
                status: s.room.status,
                headSeq: s.store.head()?.sequence ?? 0,
              };
            }
            return Response.json({
              now: Date.now(),
              alarmCount: this.alarmCount,
              rowsWrittenTotal: this.rowsWrittenTotal,
              lastAlarmRowsWritten: this.lastAlarmRowsWritten,
              scheduledAlarm: await storage.getAlarm(),
              control,
              tables: [...storage.sql.exec("SELECT name FROM sqlite_master WHERE name LIKE 'fd_mvp_%' OR name LIKE 'fd_room_%'")],
            });
          }
          if (data.op === 'resetCounters') {
            this.alarmCount = 0;
            this.rowsWrittenTotal = 0;
            this.lastAlarmRowsWritten = 0;
            return new Response('ok');
          }
          if (data.op === 'injectPastAi') {
            await this.queue;
            const s = this.load();
            const past = Date.now() - 5000;
            this.put(s, { ...s.control, aiAt: past });
            await this.arm(s, past);
            return Response.json({ now: Date.now(), scheduledAlarm: await storage.getAlarm() });
          }
          if (data.op === 'injectDuplicateAiReceipt') {
            await this.queue;
            const s = this.load();
            const seq = s.store.head().sequence;
            const revision = s.room.session.state.abilityRuntime.revision;
            const step = s.adapter.stepAi({ generation: s.control.generation, requestId: 'ai:' + seq, expectedRevision: revision });
            return Response.json({ seq, stepped: Boolean(step) });
          }
          if (data.op === 'runAlarm') {
            await this.alarm();
            return new Response('ok');
          }
          if (data.op === 'alarmAt') {
            const origNow = Date.now;
            Date.now = () => data.at;
            try { await this.alarm(); return new Response('ok'); }
            finally { Date.now = origNow; }
          }
          return new Response('unknown op', { status: 400 });
        }
      }
    `,
  },
});

const mf = new Miniflare({
  host: '127.0.0.1',
  port: 0,
  enableDevRegistry: false,
  cf: false,
  logRequests: false,
  telemetry: { enabled: false },
  unsafeInspectDurableObjects: true,
  workers: [{
    config: {
      name: scriptName,
      compatibilityDate: '2026-06-01',
      compatibilityFlags: ['nodejs_compat'],
      manifest: { mainModule: 'index.mjs', modules: { 'index.mjs': { type: 'esm', contents: compiled.outputFiles[0].text } } },
      exports: {
        FdMvpRoom: { type: 'durable-object', storage: 'sqlite' },
        FdMvpDirectory: { type: 'durable-object', storage: 'sqlite' },
      },
      env: {
        FD_MVP_SECRET: { type: 'text', value: randomBytes(32).toString('hex') },
        FD_MVP_ROOMS: { type: 'durable-object', worker: scriptName, exportName: 'FdMvpRoom' },
        FD_MVP_DIRECTORY: { type: 'durable-object', worker: scriptName, exportName: 'FdMvpDirectory' },
      },
    },
  }],
});

const sockets = [];
async function until(fn, label, ms = 15000) {
  const deadline = performance.now() + ms;
  while (performance.now() < deadline) {
    const out = await fn();
    if (out) return out;
    await sleep(40);
  }
  throw new Error('Timed out: ' + label);
}

try {
  const url = await mf.ready;
  async function post(p, v) {
    const r = await fetch(new URL(p, url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) });
    assert.equal(r.ok, true, `HTTP ${r.status} on ${p}`);
    return r.json();
  }
  async function roomStub(id) {
    const ns = await mf.getDurableObjectNamespace('FD_MVP_ROOMS', scriptName);
    return ns.get(ns.idFromString(id));
  }
  async function probe(stub, op, extra = {}) {
    const r = await stub.fetch('https://fixture.invalid/', { method: 'POST', body: JSON.stringify({ op, ...extra }) });
    assert.equal(r.ok, true, `probe ${op} failed: ${r.status}`);
    return ['resetCounters', 'runAlarm', 'alarmAt'].includes(op) ? r.text() : r.json();
  }
  function dial(who) {
    const u = new URL('/rooms/' + who.roomId, url);
    u.protocol = 'ws:';
    u.search = new URLSearchParams({ clientId: who.clientId, reconnectToken: who.reconnectToken });
    const ws = new WebSocket(u);
    sockets.push(ws);
    const frames = [];
    ws.on('message', v => frames.push(JSON.parse(String(v))));
    return {
      ws,
      frames,
      opened: () => until(() => frames.find(f => f.type === 'server:projection'), 'initial projection'),
      sendAndWait: async (type, extra = {}) => {
        const requestId = 'guard-' + Math.random().toString(36).slice(2, 8);
        ws.send(JSON.stringify({ type, requestId, ...extra }));
        return until(() => frames.find(f => f.requestId === requestId), `reply ${type}`);
      },
    };
  }

  // 1. Create 1+6 AI room, verify past-timestamp clamping & AI progression rowsWritten bounds
  const beforeIds = new Set(await mf.listDurableObjectIds('FdMvpRoom', scriptName));
  const hostCreds = await post('/rooms', { roomId: 'alarm-guard-1', hostClientId: 'host-1', emptySeats: true, seed: 20261221 });
  const roomId = (await mf.listDurableObjectIds('FdMvpRoom', scriptName)).find(id => !beforeIds.has(id));
  assert(roomId, 'missing room DO');
  const stub = await roomStub(roomId);
  const host = dial(hostCreds);
  await host.opened();
  assert.equal((await host.sendAndWait('client:manage_bot', { action: 'fill_all' })).type, 'server:projection');
  assert.equal((await host.sendAndWait('client:start_match')).type, 'server:projection');

  // Inject a past alarm deadline and verify arm() clamps to >= now + 250ms (never <= now or 1ms)
  const clamped = await probe(stub, 'injectPastAi');
  assert(clamped.scheduledAlarm >= clamped.now + 200, `alarm must never be scheduled in past or <250ms: ${clamped.scheduledAlarm - clamped.now}`);

  // Let AI step cleanly until human input (or quiet) and verify rowsWritten & alarm count stay bounded
  await probe(stub, 'resetCounters');
  await until(async () => {
    const m = await probe(stub, 'metrics');
    return m.control?.aiAt === null;
  }, 'AI settles at human turn');
  const afterAi = await probe(stub, 'metrics');
  assert(afterAi.alarmCount <= 25, `unexpected high AI alarm count: ${afterAi.alarmCount}`);
  assert(afterAi.rowsWrittenTotal <= 200, `unexpected high AI rowsWritten: ${afterAi.rowsWrittenTotal}`);
  assert(afterAi.scheduledAlarm - afterAi.now > 3_600_000, 'idle alarm should be ~2h once AI settles');

  // Verify idle silence: no alarms fire when no one acts
  await sleep(600);
  const silentCheck = await probe(stub, 'metrics');
  assert.equal(silentCheck.alarmCount, afterAi.alarmCount, 'alarm must stay completely silent when idle');
  console.log(`PASS 1: 1+6 AI settled in ${afterAi.alarmCount} alarms (${afterAi.rowsWrittenTotal} rowsWritten), 0 idle alarms`);

  // 2. Duplicate/no-op AI step circuit breaker (must not loop or broadcast command_dispatched)
  const framesBeforeDup = host.frames.length;
  for (let i = 0; i < 4; i++) {
    await probe(stub, 'injectPastAi');
    await probe(stub, 'runAlarm');
  }
  const afterNoOp = await probe(stub, 'metrics');
  assert(afterNoOp.control.noOpAlarms >= 3, `noOpAlarms should trip breaker: ${afterNoOp.control.noOpAlarms}`);
  assert.equal(afterNoOp.control.aiAt, null, 'aiAt must be cleared after no-op alarm');
  assert(afterNoOp.scheduledAlarm - afterNoOp.now > 3_600_000, 'tripped breaker must not schedule short alarm');
  const dupBroadcasts = host.frames.slice(framesBeforeDup).filter(f => f.type === 'server:room_event' && f.event === 'command_dispatched');
  assert.equal(dupBroadcasts.length, 0, 'no-op alarms must not spam command_dispatched WS frames');
  console.log(`PASS 2: no-op/past-deadline circuit breaker tripped cleanly (${afterNoOp.control.noOpAlarms} no-ops, 0 spam WS frames)`);

  // 3. Host disconnect clears AI immediately and schedules only 60s grace
  host.ws.close();
  await until(() => host.ws.readyState === 3, 'host socket close');
  await sleep(80);
  const disconnected = await probe(stub, 'metrics');
  assert.equal(disconnected.control.aiAt, null, 'host disconnect must clear aiAt');
  assert(disconnected.control.hostExpires !== null, 'host disconnect must set hostExpires');
  assert(disconnected.scheduledAlarm <= disconnected.control.hostExpires + 50, 'alarm should match hostExpires');
  const countOnDisconnect = disconnected.alarmCount;
  await sleep(600);
  assert.equal((await probe(stub, 'metrics')).alarmCount, countOnDisconnect, '0 alarms during host grace window');
  console.log('PASS 3: host disconnect stops AI and stays silent during 60s grace');

  // 4. Host dissolve wipes storage + alarm; directory outage caps retire retries and still cleans up
  const dirNs = await mf.getDurableObjectNamespace('FD_MVP_DIRECTORY', scriptName);
  const dirStub = dirNs.get(dirNs.idFromName('fd-mvp-directory-v1'));
  await dirStub.fetch('https://fixture.invalid/', { method: 'POST', body: JSON.stringify({ op: 'setFailRemove', value: true }) });

  // Trigger expiry via alarmAt -> retire() will fail directory remove up to MAX_RETIRE_ATTEMPTS (5), then force-clean
  const expAt = disconnected.control.hostExpires;
  for (let i = 0; i < 6; i++) {
    await probe(stub, 'alarmAt', { at: expAt + i * 100_000 });
  }
  const postRetire = await probe(stub, 'metrics');
  assert.equal(postRetire.scheduledAlarm, null, 'retired room must delete alarm even after directory failures');
  assert.deepEqual(postRetire.tables, [], 'retired room must delete all SQLite tables after bounded retries');

  await dirStub.fetch('https://fixture.invalid/', { method: 'POST', body: JSON.stringify({ op: 'setFailRemove', value: false }) });
  console.log('PASS 4: bounded retire retries wipe storage and deleteAlarm() with 0 lingering alarms');
} finally {
  for (const ws of sockets) ws.terminate();
  await mf.dispose();
}

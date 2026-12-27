import { describe, expect, it, vi } from 'vitest';
import {
  HEURISTIC_VERSION,
  RULES_ENGINE_VERSION,
  TELEMETRY_SCHEMA_VERSION,
  type PlayerMatchTraceV1,
} from '@fd/rules/ai';
import worker from './do-mvp-worker';
import { TELEMETRY_MAX_INBOUND_BYTES, type TelemetryD1Database } from './telemetry-routes';

function makeMockD1(): { db: TelemetryD1Database; rows: Map<string, Record<string, unknown>> } {
  const rows = new Map<string, Record<string, unknown>>();
  const db: TelemetryD1Database = {
    prepare(query: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async run() {
          if (query.startsWith('INSERT OR IGNORE INTO player_match_traces')) {
            const traceId = String(bound[0]);
            if (!rows.has(traceId)) {
              rows.set(traceId, {
                trace_id: traceId,
                rules_version: bound[1],
                catalog_hash: bound[2],
                player_style_id: bound[3],
                mode: bound[4],
                master_id: bound[5],
                servant_id: bound[6],
                final_vp: bound[7],
                final_rank: bound[8],
                total_battles: bound[9],
                peak_power: bound[10],
                finished: bound[11],
                resumed_from_save: bound[12],
                trace_json: bound[13],
                created_at: bound[14],
                deletion_hash: bound[15],
              });
            }
          }
          return { success: true };
        },
        async all<T>() {
          const allRows = [...rows.values()];
          if (query.startsWith('SELECT trace_id,')) {
            return {results: allRows.filter(row => row.deletion_hash === bound[0] && bound.includes(row.trace_id)) as T[]};
          }
          if (query.includes('FROM telemetry_revocations')) return {results: [] as T[]};
          const filtered = allRows.filter((row) => {
            if (query.includes('player_style_id = ?') && !bound.includes(row.player_style_id)) return false;
            if (query.includes('final_vp >= ?')) {
              const idx = query.slice(0, query.indexOf('final_vp >= ?')).split('?').length - 1;
              if (Number(row.final_vp) < Number(bound[idx])) return false;
            }
            return true;
          });
          return { results: filtered.map((r) => ({ trace_json: r.trace_json })) as T[] };
        },
      };
      return stmt;
    },
    async batch(statements) {
      for (const s of statements) await s.run();
      return Promise.all(statements.map(s => s.all()));
    },
  };
  return { db, rows };
}

function makeTrace(traceId: string, overrides: Partial<PlayerMatchTraceV1> = {}): PlayerMatchTraceV1 {
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    traceId,
    rulesVersion: RULES_ENGINE_VERSION,
    catalogHash: 'cat-1',
    heuristicVersion: HEURISTIC_VERSION,
    playerStyleId: 'style-1',
    mode: 'offline_ai',
    masterId: 'master.waver',
    servantId: 'servant.artoria',
    opponentSummary: { totalSeats: 7, aiCount: 6, opponents: [] },
    matchOutcome: {
      finished: true,
      finalRank: 1,
      finalVp: 28,
      vpGapToLeader: 4,
      totalRounds: 11,
      totalBattles: 6,
      totalBattlesWon: 5,
      peakPower: 14,
      multiDayHighPowerRounds: 2,
    },
    rounds: [],
    createdAt: '2026-12-25T18:00:00.000Z',
    ...overrides,
  };
}

function makeEnv(db: TelemetryD1Database) {
  const unused = { idFromName: (n: string) => n, get: () => ({ fetch: vi.fn() }) };
  return {
    FD_MVP_SECRET: 'a'.repeat(64),
    FD_MVP_DIRECTORY: unused,
    FD_MVP_ROOMS: unused,
    ASSETS: { fetch: vi.fn() },
    MAINTENANCE_MODE: 'true',
    TELEMETRY_DB: db,
    ADMIN_EXPORT_TOKEN: 'secret-admin-token',
  };
}

async function callWorker(request: Request, env: unknown): Promise<Response> {
  return (worker.fetch as (request: Request, env: unknown) => Promise<Response>)(request, env);
}

describe('Cloudflare Worker telemetry routes', () => {
  it('bypasses MAINTENANCE_MODE and Durable Objects, deduplicates traceId, handles mixed versions, and returns 410/413/401', async () => {
    const { db, rows } = makeMockD1();
    const env = makeEnv(db);

    // 1. /export without token -> 401
    const unauth = await callWorker(new Request('https://fd.test/api/telemetry/export'), env);
    expect(unauth.status).toBe(401);

    // 2. Oversize payload (> 512 KiB) -> 413
    const huge = 'x'.repeat(TELEMETRY_MAX_INBOUND_BYTES + 100);
    const tooBig = await callWorker(
      new Request('https://fd.test/api/telemetry/traces', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-FD-Deletion-Hash': 'a'.repeat(64) },
        body: JSON.stringify({ pad: huge }),
      }),
      env,
    );
    expect(tooBig.status).toBe(413);

    // 3. All-obsolete batch -> 410
    const allOld = await callWorker(
      new Request('https://fd.test/api/telemetry/traces', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-FD-Deletion-Hash': 'a'.repeat(64) },
        body: JSON.stringify({
          traces: [makeTrace('old-1', { rulesVersion: '0.0.1' })],
        }),
      }),
      env,
    );
    expect(allOld.status).toBe(410);

    // 4. Mixed batch (valid + obsolete + invalid) -> 200 per-trace receipt + idempotent duplicate
    const mixedReq = () =>
      new Request('https://fd.test/api/telemetry/traces', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-FD-Deletion-Hash': 'a'.repeat(64) },
        body: JSON.stringify({
          traces: [
            makeTrace('t-good-1', { playerStyleId: 'style-vip', matchOutcome: { ...makeTrace('x').matchOutcome, finalVp: 32 } }),
            makeTrace('t-old-2', { rulesVersion: '0.0.1' }),
            { traceId: 't-bad-3', schemaVersion: 999 },
          ],
        }),
      });
    const r1 = await callWorker(mixedReq(), env);
    expect(r1.status).toBe(200);
    await expect(r1.json()).resolves.toEqual({
      acceptedIds: ['t-good-1'],
      obsoleteIds: ['t-old-2'],
      rejectedIds: ['t-bad-3'],
    });
    await callWorker(mixedReq(), env);
    expect(rows.size).toBe(1);

    // 5. Authorized /export returns filtered NDJSON (.jsonl)
    const exp = await callWorker(
      new Request('https://fd.test/api/telemetry/export?playerStyleId=style-vip&minVp=30', {
        headers: { authorization: 'Bearer secret-admin-token' },
      }),
      env,
    );
    expect(exp.status).toBe(200);
    expect(exp.headers.get('content-type')).toContain('application/x-ndjson');
    const text = await exp.text();
    const lines = text.trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!).traceId).toBe('t-good-1');
  });
});

it('requires an independent deletion credential, never a playerStyleId', async () => {
  const {db, rows}=makeMockD1();
  const env=makeEnv(db);
  const url='https://fd.test/api/telemetry/traces';
  const unowned=await callWorker(new Request(url,{method:'POST',body:JSON.stringify({traces:[makeTrace('bad')]})}),env);
  expect.soft(unowned.status).toBe(400);
  expect.soft(rows.size).toBe(0);
  for(const method of ['GET','DELETE']){
    const response=await callWorker(new Request(url+'/mine?playerStyleId=style-1',{method}),env);
    expect.soft(response.status).toBe(401);
  }
});

it('isolates owners with a shared style, fences late writes and expires before hourly cleanup', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync } = await import('node:fs');
  const { createHash } = await import('node:crypto');
  const sql = new DatabaseSync(':memory:');
  try {
    const migrate = (name:string) =>
      sql.exec(readFileSync(new URL('./migrations/' + name + '.sql', import.meta.url), 'utf8'));
    migrate('0001_player_match_traces');
    sql.exec("INSERT INTO player_match_traces VALUES ('old','v','c','s','offline_ai','m','s',1,1,1,1,1,0,'{}','2000-01-01')");
    migrate('0002_trace_retention');
    expect(sql.prepare('SELECT expires_at <= unixepoch() AS expired FROM player_match_traces').get()?.expired).toBe(1);
    const db: TelemetryD1Database = {
      prepare(query) {
        const stmt = sql.prepare(query);
        let args: (string | number)[] = [];
        return {
          bind(...values) { args = values as (string | number)[]; return this; },
          async run() { stmt.run(...args); return {success:true}; },
          async all<T>() { return {results:stmt.all(...args) as T[]}; },
        };
      },
      async batch(statements) {
        const results = [];
        for (const stmt of statements) results.push(await stmt.all());
        return results;
      },
    };
    const env = makeEnv(db);
    await worker.scheduled({},env);
    const url = 'https://fd.test/api/telemetry/traces';
    const send = (secret:string, id:string) => callWorker(new Request(url, {
      method:'POST', headers:{'X-FD-Deletion-Hash':createHash('sha256').update(secret).digest('hex')},
      body:JSON.stringify({traces:[makeTrace(id)]}),
    }),env);
    const mine = async (secret:string, method='GET') => (await callWorker(new Request(url+'/mine',{
      method, headers:{Authorization:'Bearer '+secret},
    }),env)).json();
    const a='a'.repeat(64), b='b'.repeat(64);
    expect((await send(a,'a1')).status).toBe(200);
    expect(await (await send(a,'a1')).json()).toMatchObject({acceptedIds:['a1']});
    expect(await (await send(b,'a1')).json()).toMatchObject({acceptedIds:[],rejectedIds:['a1']});
    expect((await send(b,'b1')).status).toBe(200);
    expect(await mine(a)).toEqual({count:1,retentionDays:90});
    expect(await mine(a,'DELETE')).toEqual({count:0,revoked:true});
    expect(await mine(a,'DELETE')).toEqual({count:0,revoked:true});
    expect((await send(a,'late')).status).toBe(409);
    expect(await mine(b)).toMatchObject({count:1});
    expect(sql.prepare('SELECT expires_at-unixepoch() AS ttl FROM player_match_traces').get()?.ttl).toBeGreaterThan(7775900);
    sql.exec('UPDATE player_match_traces SET expires_at=unixepoch()');
    expect(await mine(b)).toMatchObject({count:0});
    const rows = await callWorker(new Request('https://fd.test/api/telemetry/export',{
      headers:{Authorization:'Bearer secret-admin-token'},
    }),env);
    expect(await rows.text()).toBe('');
    expect(sql.prepare('SELECT COUNT(*) AS n FROM player_match_traces').get()?.n).toBe(1);
    await worker.scheduled({},env);
    expect(sql.prepare('SELECT COUNT(*) AS n FROM player_match_traces').get()?.n).toBe(0);
  } finally {
    sql.close();
  }
});

it('limits public telemetry before D1 writes while keeping deletion separate from uploads', async () => {
  const {db, rows} = makeMockD1();
  const limit = vi.fn(async (_input: {key:string}) => ({success:false}));
  const env = {...makeEnv(db), TELEMETRY_LIMIT: {limit}};
  const url = 'https://fd.test/api/telemetry/traces';
  for (const method of ['POST','DELETE']) {
    const res = await callWorker(new Request(method === 'POST' ? url : url + '/mine', {
      method, headers:{'CF-Connecting-IP':'192.0.2.1','X-FD-Deletion-Hash':'a'.repeat(64)},
      body: JSON.stringify({traces:[makeTrace('blocked')]}),
    }),env);
    expect.soft(res.status).toBe(429);
  }
  expect(rows.size).toBe(0);
  expect(limit.mock.calls[0]).not.toEqual(limit.mock.calls[1]);
});

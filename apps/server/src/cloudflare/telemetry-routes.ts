import {
  RULES_ENGINE_VERSION,
  validatePlayerMatchTrace,
  type PlayerMatchTraceV1,
} from '@fd/rules/ai';

export const TELEMETRY_MAX_INBOUND_BYTES = 512 * 1024;
export const TELEMETRY_MAX_TRACES_PER_BATCH = 50;
export const TELEMETRY_EXPORT_MAX_LIMIT = 200;

export interface TelemetryD1PreparedStatement {
  bind(...values: unknown[]): TelemetryD1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success?: boolean }>;
}

export interface TelemetryD1Database {
  prepare(query: string): TelemetryD1PreparedStatement;
  batch(statements: TelemetryD1PreparedStatement[]): Promise<unknown[]>;
}

export interface TelemetryEnv {
  TELEMETRY_LIMIT?: { limit(input: {key: string}): Promise<{success: boolean}> };
  TELEMETRY_DB?: TelemetryD1Database;
  ADMIN_EXPORT_TOKEN?: string;
  TELEMETRY_ALLOWED_RULES_VERSIONS?: string;
}

function allowedRulesVersions(env: TelemetryEnv): Set<string> {
  if (typeof env.TELEMETRY_ALLOWED_RULES_VERSIONS === 'string' && env.TELEMETRY_ALLOWED_RULES_VERSIONS.trim()) {
    return new Set(
      env.TELEMETRY_ALLOWED_RULES_VERSIONS.split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    );
  }
  return new Set([RULES_ENGINE_VERSION]);
}

async function readTelemetryJson(
  request: Request,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
  const tooLarge = () =>
    Response.json(
      { code: 'payload_too_large', message: `Request exceeds ${TELEMETRY_MAX_INBOUND_BYTES} bytes` },
      { status: 413 },
    );

  const advertised = request.headers.get('content-length');
  if (advertised !== null && Number(advertised) > TELEMETRY_MAX_INBOUND_BYTES) {
    return { ok: false, response: tooLarge() };
  }
  if (!request.body) {
    return { ok: false, response: Response.json({ code: 'bad_request', message: 'JSON object required' }, { status: 400 }) };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > TELEMETRY_MAX_INBOUND_BYTES) {
        void reader.cancel().catch(() => {});
        return { ok: false, response: tooLarge() };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, response: Response.json({ code: 'bad_request', message: 'Invalid JSON' }, { status: 400 }) };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, response: Response.json({ code: 'bad_request', message: 'JSON object required' }, { status: 400 }) };
  }
  return { ok: true, body: parsed as Record<string, unknown> };
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function handleIngestTraces(request: Request, env: TelemetryEnv): Promise<Response> {
  if (!env.TELEMETRY_DB) {
    return Response.json(
      { code: 'telemetry_not_configured', message: 'TELEMETRY_DB binding is not configured' },
      { status: 503 },
    );
  }

  const json = await readTelemetryJson(request);
  if (!json.ok) return json.response;

  const rawTraces = json.body.traces;
  if (!Array.isArray(rawTraces) || rawTraces.length === 0 || rawTraces.length > TELEMETRY_MAX_TRACES_PER_BATCH) {
    return Response.json(
      { code: 'bad_request', message: `traces must be a non-empty array (max ${TELEMETRY_MAX_TRACES_PER_BATCH})` },
      { status: 400 },
    );
  }

  const allowedVersions = allowedRulesVersions(env);
  const accepted: PlayerMatchTraceV1[] = [];
  const obsoleteIds: string[] = [];
  const rejectedIds: string[] = [];

  for (const item of rawTraces) {
    const check = validatePlayerMatchTrace(item);
    const maybeId =
      item && typeof item === 'object' && typeof (item as { traceId?: unknown }).traceId === 'string'
        ? (item as { traceId: string }).traceId
        : 'unknown';
    if (!check.ok) {
      rejectedIds.push(maybeId);
      continue;
    }
    if (!allowedVersions.has(check.value.rulesVersion)) {
      obsoleteIds.push(check.value.traceId);
      continue;
    }
    accepted.push(check.value);
  }

  // If every item in the batch is obsolete (and none accepted or rejected), return 410
  if (accepted.length === 0 && rejectedIds.length === 0 && obsoleteIds.length > 0) {
    return Response.json(
      {
        code: 'obsolete_rules_version',
        message: 'All traces in batch belong to deprecated rules versions',
        acceptedIds: [],
        obsoleteIds,
        rejectedIds: [],
      },
      { status: 410 },
    );
  }

  const acceptedIds: string[] = [];
  if (accepted.length > 0) {
    const owner = request.headers.get('X-FD-Deletion-Hash');
    if (!owner || !/^[0-9a-f]{64}$/.test(owner)) {
      return Response.json({code:'deletion_hash_required'}, {status:400});
    }
    const stmt = env.TELEMETRY_DB.prepare(
      `INSERT OR IGNORE INTO player_match_traces (
        trace_id, rules_version, catalog_hash, player_style_id, mode,
        master_id, servant_id, final_vp, final_rank, total_battles,
        peak_power, finished, resumed_from_save, trace_json, created_at, deletion_hash, expires_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, unixepoch() + 7776000
        WHERE NOT EXISTS (SELECT 1 FROM telemetry_revocations WHERE deletion_hash = ?)`,
    );

    const statements = accepted.map((t) =>
      stmt.bind(
        t.traceId,
        t.rulesVersion,
        t.catalogHash,
        t.playerStyleId,
        t.mode,
        t.masterId,
        t.servantId,
        Math.round(t.matchOutcome.finalVp),
        Math.round(t.matchOutcome.finalRank),
        Math.round(t.matchOutcome.totalBattles),
        Math.round(t.matchOutcome.peakPower),
        t.matchOutcome.finished ? 1 : 0,
        t.resumedFromSave ? 1 : 0,
        JSON.stringify(t),
        t.createdAt, owner, owner,
      ),
    );
    // The fence and inserts share a transaction with respect to DELETE.
    const ids = accepted.map(t => t.traceId);
    const result = await env.TELEMETRY_DB.batch([...statements,
      env.TELEMETRY_DB.prepare(
        `SELECT trace_id, player_style_id FROM player_match_traces
          WHERE deletion_hash = ? AND expires_at > unixepoch() AND trace_id IN (${ids.map(() => '?').join(',')})`
      ).bind(owner, ...ids),
      env.TELEMETRY_DB.prepare('SELECT 1 FROM telemetry_revocations WHERE deletion_hash = ?').bind(owner),
    ]);
    const fence = result.at(-1) as {results?: unknown[]};
    if (fence.results?.length) return Response.json({code:'revoked'}, {status:409});
    const receipt = result.at(-2) as {results?: {trace_id:string; player_style_id:string}[]};
    if (!receipt.results) return Response.json({code:'receipt_unavailable'}, {status:503});
    const stored = new Map(receipt.results.map(row => [row.trace_id, row.player_style_id]));
    for (const trace of accepted) {
      const owned = stored.get(trace.traceId) === trace.playerStyleId;
      (owned ? acceptedIds : rejectedIds).push(trace.traceId);
    }
  }

  return Response.json(
    {
      acceptedIds,
      obsoleteIds,
      rejectedIds,
    },
    { status: 200 },
  );
}

async function handleExportTraces(request: Request, env: TelemetryEnv): Promise<Response> {
  const token = env.ADMIN_EXPORT_TOKEN;
  const auth = request.headers.get('authorization') ?? '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token || !bearer || !constantTimeEqual(bearer, token)) {
    return Response.json({ code: 'unauthorized', message: 'Valid ADMIN_EXPORT_TOKEN required' }, { status: 401 });
  }
  if (!env.TELEMETRY_DB) {
    return Response.json(
      { code: 'telemetry_not_configured', message: 'TELEMETRY_DB binding is not configured' },
      { status: 503 },
    );
  }

  const url = new URL(request.url);
  const conditions: string[] = ['expires_at > unixepoch()', 'deletion_hash IS NOT NULL'];
  const params: unknown[] = [];

  const rulesVersion = url.searchParams.get('rulesVersion');
  if (rulesVersion) {
    conditions.push('rules_version = ?');
    params.push(rulesVersion);
  }
  const playerStyleId = url.searchParams.get('playerStyleId');
  if (playerStyleId) {
    conditions.push('player_style_id = ?');
    params.push(playerStyleId);
  }
  const masterId = url.searchParams.get('masterId');
  if (masterId) {
    conditions.push('master_id = ?');
    params.push(masterId);
  }
  const servantId = url.searchParams.get('servantId');
  if (servantId) {
    conditions.push('servant_id = ?');
    params.push(servantId);
  }
  const mode = url.searchParams.get('mode');
  if (mode) {
    conditions.push('mode = ?');
    params.push(mode);
  }
  const minVpRaw = url.searchParams.get('minVp');
  if (minVpRaw !== null && Number.isFinite(Number(minVpRaw))) {
    conditions.push('final_vp >= ?');
    params.push(Number(minVpRaw));
  }
  const minBattlesRaw = url.searchParams.get('minBattles');
  if (minBattlesRaw !== null && Number.isFinite(Number(minBattlesRaw))) {
    conditions.push('total_battles >= ?');
    params.push(Number(minBattlesRaw));
  }
  const finishedRaw = url.searchParams.get('finished');
  if (finishedRaw === 'true' || finishedRaw === '1') {
    conditions.push('finished = 1');
  }

  const limitRaw = Number(url.searchParams.get('limit') ?? 50);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(TELEMETRY_EXPORT_MAX_LIMIT, Math.floor(limitRaw)))
    : 50;

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `SELECT trace_json FROM player_match_traces ${where} ORDER BY created_at DESC LIMIT ?`;
  params.push(limit);

  const { results } = await env.TELEMETRY_DB.prepare(sql)
    .bind(...params)
    .all<{ trace_json: string }>();

  const ndjson = (results ?? []).map((row) => row.trace_json).join('\n') + ((results?.length ?? 0) > 0 ? '\n' : '');
  return new Response(ndjson, {
    status: 200,
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'content-disposition': 'attachment; filename="player-traces.jsonl"',
      'cache-control': 'no-store',
    },
  });
}

/**
 * Standalone telemetry handler mounted BEFORE MAINTENANCE_MODE 503 gate and strictly bypassing Durable Objects.
 * Returns null if the request path is not a telemetry route.
 */
export async function handleTelemetryRequest(
  request: Request,
  env: TelemetryEnv,
): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  if (env.TELEMETRY_LIMIT && pathname.startsWith('/api/telemetry/')) {
    const bucket = pathname === '/api/telemetry/traces' ? 'upload' : 'manage';
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const { success } = await env.TELEMETRY_LIMIT.limit({key: bucket + ':' + ip});
    if (!success) return Response.json({code:'rate_limited'}, {
      status:429, headers:{'Retry-After':'60','Cache-Control':'no-store'},
    });
  }
  if (pathname === '/api/telemetry/traces/mine') return manageTraces(request, env);
  if (pathname === '/api/telemetry/traces') {
    if (request.method !== 'POST') {
      return Response.json({ code: 'method_not_allowed', message: 'POST required' }, { status: 405 });
    }
    return handleIngestTraces(request, env);
  }
  if (pathname === '/api/telemetry/export') {
    if (request.method !== 'GET') {
      return Response.json({ code: 'method_not_allowed', message: 'GET required' }, { status: 405 });
    }
    return handleExportTraces(request, env);
  }
  return null;
}

export async function purgeExpiredTelemetry(db: TelemetryD1Database): Promise<void> {
  await db.batch(['player_match_traces', 'telemetry_revocations'].map(table =>
    db.prepare(`DELETE FROM ${table} WHERE expires_at <= unixepoch()`)));
}

async function manageTraces(request: Request, env: TelemetryEnv): Promise<Response> {
  const json = (body: unknown, status = 200) =>
    Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
  if (request.method !== 'GET' && request.method !== 'DELETE') return json({code:'method_not_allowed'},405);
  const key = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!key) return json({code:'credential_required'},401);
  const db = env.TELEMETRY_DB;
  if (!db) return json({code:'telemetry_not_configured'},503);
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  const owner = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
  const count = db.prepare('SELECT COUNT(*) AS n FROM player_match_traces WHERE deletion_hash = ? AND expires_at > unixepoch()').bind(owner);
  if (request.method === 'GET') {
    const rows = await count.all<{n:number}>();
    return json({count:rows.results![0]!.n, retentionDays:90});
  }
  const results = await db.batch([
    db.prepare('INSERT OR REPLACE INTO telemetry_revocations(deletion_hash, expires_at) VALUES (?, unixepoch() + 7776000)').bind(owner),
    db.prepare('DELETE FROM player_match_traces WHERE deletion_hash = ?').bind(owner),
    count,
  ]);
  const remaining = (results[2] as {results?:{n:number}[]}).results?.[0]?.n;
  return remaining === 0 ? json({count:0, revoked:true}) : json({code:'deletion_unconfirmed'},503);
}

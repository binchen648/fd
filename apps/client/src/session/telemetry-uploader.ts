import { validatePlayerMatchTrace, stripOptionalDetailsForRetry, type PlayerMatchTraceV1 } from '@fd/rules/ai';
import {
  defaultTelemetryStorage,
  type LocalTelemetryStorage,
  type TelemetryOutboxRecord,
  type TelemetrySettingsRecord,
} from './telemetry-storage';

function authorized(settings: TelemetrySettingsRecord, trace: PlayerMatchTraceV1): boolean {
  if (settings.playerStyleId !== trace.playerStyleId) return false;
  if (trace.mode === 'offline_ai') return settings.remoteUploadEnabled === true;
  return settings.onlineRecordEnabled === true && settings.onlineUploadEnabled === true &&
    trace.mode.startsWith('online_');
}

export const DEFAULT_UPLOAD_MAX_BATCH_BYTES = 256 * 1024;
export const DEFAULT_UPLOAD_ENDPOINT = '/api/telemetry/traces';

export interface TelemetryUploadBatchResult {
  code?: string;
  acceptedIds: string[];
  obsoleteIds: string[];
  rejectedIds: string[];
}

export interface FlushTelemetryResult {
  attempted: number;
  accepted: number;
  obsolete: number;
  droppedOversize: number;
  retained: number;
}

function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).byteLength;
  }
  return text.length * 2;
}

function partitionByByteBudget(
  records: readonly TelemetryOutboxRecord[],
  maxBatchBytes: number,
): { batches: TelemetryOutboxRecord[][]; singleOversize: TelemetryOutboxRecord[] } {
  const batches: TelemetryOutboxRecord[][] = [];
  const singleOversize: TelemetryOutboxRecord[] = [];
  let current: TelemetryOutboxRecord[] = [];
  let currentBytes = 16; // {"traces":[]}

  for (const rec of records) {
    const itemBytes = utf8ByteLength(JSON.stringify(rec.payload)) + 2;
    if (itemBytes > maxBatchBytes) {
      singleOversize.push(rec);
      continue;
    }
    if (current.length > 0 && currentBytes + itemBytes > maxBatchBytes) {
      batches.push(current);
      current = [];
      currentBytes = 16;
    }
    current.push(rec);
    currentBytes += itemBytes;
  }
  if (current.length > 0) {
    batches.push(current);
  }
  return { batches, singleOversize };
}

export interface TelemetryUploaderDeps {
  storage?: LocalTelemetryStorage;
  endpoint?: string;
  maxBatchBytes?: number;
  fetchImpl?: typeof fetch;
  isOnline?: () => boolean;
}

/**
 * Byte-budgeted silent telemetry uploader.
 * - Requires separate local / online consent before each request.
 * - Handles 200 per-trace receipts ({ acceptedIds, obsoleteIds, rejectedIds }),
 *   410 whole-batch obsolete cleanup, and 413 oversize fallback via stripOptionalDetailsForRetry.
 * - Never throws or blocks match settlement.
 */
export async function flushTelemetryOutbox(
  deps: TelemetryUploaderDeps = {},
): Promise<FlushTelemetryResult> {
  const storage = deps.storage ?? defaultTelemetryStorage;
  const endpoint = deps.endpoint ?? DEFAULT_UPLOAD_ENDPOINT;
  const maxBatchBytes = deps.maxBatchBytes ?? DEFAULT_UPLOAD_MAX_BATCH_BYTES;
  const fetchFn = deps.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  const online = deps.isOnline ? deps.isOnline() : typeof navigator === 'undefined' ? true : navigator.onLine;

  const summary: FlushTelemetryResult = {
    attempted: 0,
    accepted: 0,
    obsolete: 0,
    droppedOversize: 0,
    retained: 0,
  };

  if (!fetchFn || !online) return summary;

  try {
    const settings = await storage.loadSettings();
    if (!settings.remoteUploadEnabled && !settings.onlineUploadEnabled) return summary;

    async function acknowledge(response: Response, ids: string[]) {
      const receipt = await response.json().catch(() => null) as Partial<TelemetryUploadBatchResult> | null;
      const { acceptedIds = [], obsoleteIds = [], rejectedIds = [] } = receipt ?? {};
      const groups = [acceptedIds,obsoleteIds,rejectedIds];
      const seen = groups.flat();
      const obsoleteBatch = response.status === 410 && receipt?.code === 'obsolete_rules_version' &&
        Array.isArray(obsoleteIds) && obsoleteIds.length === ids.length;
      if ((response.status !== 200 && !obsoleteBatch) || !groups.every(Array.isArray) ||
          new Set(seen).size !== seen.length || seen.some(id => !ids.includes(id))) {
        summary.retained += ids.length;
        return;
      }
      const confirmed = [...acceptedIds,...obsoleteIds];
      if (confirmed.length) await storage.removeOutboxByIds(confirmed);
      summary.accepted += acceptedIds.length;
      summary.obsolete += obsoleteIds.length;
      summary.retained += ids.length - confirmed.length;
    }

    // Existing IDB rows may predate the current wire validator.
    const rows = await storage.listOutboxBatch(50);
    const pending = rows.filter(row => validatePlayerMatchTrace(row.payload).ok && row.traceId === row.payload.traceId && authorized(settings,row.payload));
    summary.retained += rows.length - pending.length;
    if (pending.length === 0) return summary;
    summary.attempted = pending.length;

    const { batches, singleOversize } = partitionByByteBudget(pending, maxBatchBytes);

    // Handle single oversized records by stripping strategicDecisions first
    for (const rec of singleOversize) {
      const stripped: PlayerMatchTraceV1 = stripOptionalDetailsForRetry(rec.payload);
      const strippedBytes = utf8ByteLength(JSON.stringify({ traces: [stripped] }));
      if (strippedBytes > maxBatchBytes) {
        summary.retained += 1;
        continue;
      }
      batches.push([{ ...rec, payload: stripped }]);
    }

    for (const batch of batches) {
      const key = await storage.deletionKey(true);
      if (!key) break;
      const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
      const digest = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('');
      const current = await storage.loadSettings();
      if (!batch.every(row => authorized(current,row.payload))) {
        summary.retained += batch.length;
        continue;
      }
      const ids = batch.map((r) => r.traceId);
      try {
        const res = await fetchFn(endpoint, {
          method: 'POST',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json', 'X-FD-Deletion-Hash': digest },
          body: JSON.stringify({ traces: batch.map((r) => r.payload) }),
        });

        if (res.status === 410) {
          await acknowledge(res, ids);
          continue;
        }

        if (res.status === 413) {
          // Retry each payload at most once without mutating the exportable original.
          for (const item of batch) {
            if (batch.length === 1 && item.payload.rounds.every(r => r.strategicDecisions.length === 0)) {
              summary.retained++;
              continue;
            }
            batches.push([{...item, payload: stripOptionalDetailsForRetry(item.payload)}]);
          }
          continue;
        }

        if (res.ok) {
          await acknowledge(res, ids);
          continue;
        }

        // 5xx or transient errors: retain for future retry
        summary.retained += batch.length;
      } catch {
        summary.retained += batch.length;
      }
    }
  } catch {
    // Silent failure
  }

  return summary;
}

export async function manageCloudTraces(method: 'GET' | 'DELETE',
  storage = defaultTelemetryStorage, send = fetch): Promise<number | null> {
  if (method === 'DELETE') {
    await storage.saveSettings({remoteUploadEnabled:false, onlineUploadEnabled:false});
  }
  const key = await storage.deletionKey(false);
  if (!key) return null;
  const response = await send(DEFAULT_UPLOAD_ENDPOINT + '/mine', {
    method, cache:'no-store', redirect:'error', headers:{Authorization:'Bearer ' + key},
  });
  if (!response.ok) throw new Error('Cloud operation failed');
  const result = await response.json();
  if (!Number.isSafeInteger(result.count) || result.count < 0) throw new Error('Missing count');
  if (method === 'DELETE') {
    if (result.revoked !== true || result.count !== 0) throw new Error('Deletion not confirmed');
    await storage.deletionKey(false,key);
  }
  return result.count;
}

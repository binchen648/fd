import {
  RULES_ENGINE_VERSION,
  TELEMETRY_SCHEMA_VERSION,
  validatePlayerMatchTrace,
  type PlayerMatchTraceV1,
} from '@fd/rules/ai';
import {
  defaultTelemetryStorage,
  type LocalTelemetryStorage,
} from './telemetry-storage';

export interface TraceSink {
  writeCompletedTrace(trace: PlayerMatchTraceV1, draftKey?: string): Promise<boolean>;
}

export interface ExportedTraceBundleV1 {
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION;
  rulesVersion: string;
  exportedAt: string;
  count: number;
  traces: PlayerMatchTraceV1[];
}

/**
 * Persists validated completed traces to the standalone IndexedDB outbox,
 * removes the room's in-progress draft, and incrementally updates the local PlayerHabitProfileV1.
 * All errors are caught so game settlement is never blocked.
 */
export class IndexedDbOutboxSink implements TraceSink {
  constructor(private readonly storage: LocalTelemetryStorage = defaultTelemetryStorage) {}

  async writeCompletedTrace(trace: PlayerMatchTraceV1, draftKey?: string): Promise<boolean> {
    try {
      const check = validatePlayerMatchTrace(trace);
      if (!check.ok) return false;

      return await this.storage.completeTrace(check.value, draftKey);
    } catch {
      return false;
    }
  }
}

/**
 * Builds a validated .fdtrace.json bundle and triggers a browser file download.
 * Strictly zero network requests.
 */
export class LocalExportSink {
  constructor(private readonly storage: LocalTelemetryStorage = defaultTelemetryStorage) {}

  async buildExportBundle(nowIso = new Date().toISOString(), scope: 'offline' | 'online' = 'offline'): Promise<ExportedTraceBundleV1> {
    const traces = (await this.storage.listAllOutboxTraces()).filter(trace =>
      scope === 'online' ? trace.mode.startsWith('online_') : trace.mode === 'offline_ai');
    return {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      rulesVersion: RULES_ENGINE_VERSION,
      exportedAt: nowIso,
      count: traces.length,
      traces,
    };
  }

  async downloadTracesFile(filename?: string, scope: 'offline' | 'online' = 'offline'): Promise<{ exported: number; filename: string }> {
    const bundle = await this.buildExportBundle(undefined, scope);
    const stamp = bundle.exportedAt.replace(/[:.]/g, '-').slice(0, 19);
    const outName = filename ?? `fd-${scope}-traces-${stamp}.fdtrace.json`;

    if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof Blob !== 'undefined') {
      const json = JSON.stringify(bundle, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = outName;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    return { exported: bundle.count, filename: outName };
  }
}

export const defaultOutboxSink = new IndexedDbOutboxSink(defaultTelemetryStorage);
export const defaultExportSink = new LocalExportSink(defaultTelemetryStorage);

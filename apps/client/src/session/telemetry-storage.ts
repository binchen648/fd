import {
  fitPlayerHabitProfile,
  validatePlayerHabitProfile,
  validatePlayerMatchTrace,
  type PlayerHabitProfileV1,
  type PlayerMatchTraceV1,
} from '@fd/rules/ai';

export const TELEMETRY_IDB_NAME = 'fd:local:telemetry-outbox';
export const TELEMETRY_IDB_VERSION = 1;
export const STORE_OUTBOX = 'outbox' as const;
export const STORE_DRAFTS = 'drafts' as const;
export const STORE_PROFILE = 'profile' as const;

export const MAX_OUTBOX_TRACES = 50;
export const MAX_TELEMETRY_DRAFTS = 10;
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type TelemetryStoreName = typeof STORE_OUTBOX | typeof STORE_DRAFTS | typeof STORE_PROFILE;

export interface TelemetryOutboxRecord {
  traceId: string;
  savedAt: number;
  payload: PlayerMatchTraceV1;
}

export interface TelemetryDraftRecord {
  /** Stable draft key: offline roomId (preserved across save/restore of the same match). */
  draftKey: string;
  traceId: string;
  lastRound: number;
  lastSeq: number;
  resumedFromSave: boolean;
  updatedAt: number;
  trace: PlayerMatchTraceV1;
}

export interface TelemetrySettingsRecord {
  key: 'settings';
  playerStyleId: string;
  localRecordEnabled: boolean;
  remoteUploadEnabled: boolean;
  onlineRecordEnabled?: boolean;
  onlineUploadEnabled?: boolean;
}

export interface TelemetryHabitProfileRecord {
  key: 'habit_profile';
  profile: PlayerHabitProfileV1;
}

export type TelemetryProfileStoreRecord = TelemetrySettingsRecord | TelemetryHabitProfileRecord;

function learn(trace: PlayerMatchTraceV1, previous?: TelemetryHabitProfileRecord): TelemetryHabitProfileRecord {
  const check = validatePlayerHabitProfile(previous?.profile);
  const profile = fitPlayerHabitProfile([trace], check.ok ? check.value : undefined);
  if (!validatePlayerHabitProfile(profile).ok) throw new Error('Invalid fitted profile');
  return { key: 'habit_profile', profile };
}

// Completion keys survive queue eviction and successful uploads.
function learnedKey(trace: PlayerMatchTraceV1) {
  return 'learned:' + trace.traceId;
}

export interface TelemetryStorageBackend {
  deletionKey?(create: boolean, retire?: string): Promise<string | null>;
  complete?(record: TelemetryOutboxRecord, draftKey?: string): Promise<void>;
  get<T>(store: TelemetryStoreName, key: string): Promise<T | null>;
  getAll<T>(store: TelemetryStoreName): Promise<T[]>;
  put<T>(store: TelemetryStoreName, value: T): Promise<void>;
  delete(store: TelemetryStoreName, key: string): Promise<void>;
  count(store: TelemetryStoreName): Promise<number>;
}

export function generateAnonymousId(prefix = 'style'): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}-${crypto.randomUUID()}`;
    }
  } catch {
    // Fall through to deterministic-safe timestamp/random fallback
  }
  const rand = Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openTelemetryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(TELEMETRY_IDB_NAME, TELEMETRY_IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, { keyPath: 'traceId' });
      }
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'draftKey' });
      }
      if (!db.objectStoreNames.contains(STORE_PROFILE)) {
        db.createObjectStore(STORE_PROFILE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open telemetry IndexedDB'));
  });
}

function randomDeletionKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
}

function createIndexedDbBackend(): TelemetryStorageBackend {
  let dbPromise: Promise<IDBDatabase> | null = null;
  const getDb = () => {
    if (!dbPromise) {
      dbPromise = openTelemetryDb().catch((err) => {
        dbPromise = null;
        throw err;
      });
    }
    return dbPromise;
  };

  return {
    async deletionKey(create, retire) {
      const db = await getDb();
      return new Promise<string | null>((resolve, reject) => {
        // Serialize first use and rotation across tabs. Never upload with a key that failed to persist.
        const tx = db.transaction(STORE_PROFILE, 'readwrite');
        const table = tx.objectStore(STORE_PROFILE);
        const request = table.get('deletion_key');
        let secret: string | null = null;
        request.onsuccess = () => {
          secret = request.result?.secret ?? null;
          if (retire && secret === retire) {
            table.delete('deletion_key');
            secret = null;
          } else if (!secret && create) {
            secret = randomDeletionKey();
            table.add({key:'deletion_key', secret});
          }
        };
        tx.oncomplete = () => resolve(secret);
        tx.onabort = () => reject(tx.error);
      });
    },
    async complete(record, draftKey) {
      const db = await getDb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_PROFILE,STORE_OUTBOX,STORE_DRAFTS], 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error('Trace completion aborted'));
        const profiles = tx.objectStore(STORE_PROFILE);
        const outbox = tx.objectStore(STORE_OUTBOX);
        const key = learnedKey(record.payload);
        const marker = profiles.get(key);
        marker.onsuccess = () => {
          if (marker.result) return;
          const prior = profiles.get('habit_profile');
          prior.onsuccess = () => {
            profiles.put(learn(record.payload, prior.result));
            profiles.add({key});
            outbox.put(record);
            if (draftKey) tx.objectStore(STORE_DRAFTS).delete(draftKey);
            const all = outbox.getAll();
            all.onsuccess = () => {
              for (const old of evictions(all.result)) outbox.delete(old.traceId);
            };
          };
        };
      });
    },
    async get<T>(store: TelemetryStoreName, key: string): Promise<T | null> {
      const db = await getDb();
      return new Promise<T | null>((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).get(key);
        req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
        req.onerror = () => reject(req.error ?? new Error(`IndexedDB get failed on ${store}`));
      });
    },
    async getAll<T>(store: TelemetryStoreName): Promise<T[]> {
      const db = await getDb();
      return new Promise<T[]>((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
        req.onerror = () => reject(req.error ?? new Error(`IndexedDB getAll failed on ${store}`));
      });
    },
    async put<T>(store: TelemetryStoreName, value: T): Promise<void> {
      const db = await getDb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error(`IndexedDB put failed on ${store}`));
        tx.onabort = () => reject(tx.error ?? new Error(`IndexedDB put aborted on ${store}`));
      });
    },
    async delete(store: TelemetryStoreName, key: string): Promise<void> {
      const db = await getDb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error(`IndexedDB delete failed on ${store}`));
        tx.onabort = () => reject(tx.error ?? new Error(`IndexedDB delete aborted on ${store}`));
      });
    },
    async count(store: TelemetryStoreName): Promise<number> {
      const db = await getDb();
      return new Promise<number>((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).count();
        req.onsuccess = () => resolve(typeof req.result === 'number' ? req.result : 0);
        req.onerror = () => reject(req.error ?? new Error(`IndexedDB count failed on ${store}`));
      });
    },
  };
}

export function createMemoryTelemetryBackend(): TelemetryStorageBackend {
  const stores: Record<TelemetryStoreName, Map<string, unknown>> = {
    outbox: new Map(),
    drafts: new Map(),
    profile: new Map(),
  };

  function keyOf(store: TelemetryStoreName, value: unknown): string {
    const rec = value as Record<string, unknown>;
    if (store === STORE_OUTBOX) return String(rec.traceId);
    if (store === STORE_DRAFTS) return String(rec.draftKey);
    return String(rec.key);
  }

  return {
    async deletionKey(create, retire) {
      const table = stores.profile;
      if (retire && table.get('deletion_key') === retire) table.delete('deletion_key');
      if (create && !table.has('deletion_key')) table.set('deletion_key',randomDeletionKey());
      return (table.get('deletion_key') as string | undefined) ?? null;
    },
    async complete(record, draftKey) {
      const key = learnedKey(record.payload);
      if (stores.profile.has(key)) return;
      const profile = learn(record.payload, stores.profile.get('habit_profile') as TelemetryHabitProfileRecord | undefined);
      stores.outbox.set(record.traceId, structuredClone(record));
      stores.profile.set(profile.key, profile);
      stores.profile.set(key, {key});
      if (draftKey) stores.drafts.delete(draftKey);
      for (const old of evictions([...stores.outbox.values()] as TelemetryOutboxRecord[])) stores.outbox.delete(old.traceId);
    },
    async get<T>(store: TelemetryStoreName, key: string): Promise<T | null> {
      const val = stores[store].get(key);
      return val === undefined ? null : structuredClone(val as T);
    },
    async getAll<T>(store: TelemetryStoreName): Promise<T[]> {
      return [...stores[store].values()].map((v) => structuredClone(v as T));
    },
    async put<T>(store: TelemetryStoreName, value: T): Promise<void> {
      stores[store].set(keyOf(store, value), structuredClone(value));
    },
    async delete(store: TelemetryStoreName, key: string): Promise<void> {
      stores[store].delete(key);
    },
    async count(store: TelemetryStoreName): Promise<number> {
      return stores[store].size;
    },
  };
}

function evictions(all: TelemetryOutboxRecord[]) {
  return all.sort((a,b) => a.savedAt-b.savedAt || a.traceId.localeCompare(b.traceId))
    .slice(0, Math.max(0,all.length-MAX_OUTBOX_TRACES));
}

export class LocalTelemetryStorage {
  private readonly primary: TelemetryStorageBackend | null;
  private readonly fallback: TelemetryStorageBackend;
  private useFallback = false;
  private uploadPaused = false;

  // Require both the IDB settings and a browser-local grant. Remove the grant
  // first so even a failed IDB revocation stays closed after reload.
  private grant(settings: TelemetrySettingsRecord): string {
    return JSON.stringify([settings.playerStyleId, settings.remoteUploadEnabled, settings.onlineUploadEnabled === true]);
  }

  private async persistConsent(next: TelemetrySettingsRecord): Promise<void> {
    this.uploadPaused = true;
    const key = 'fd:local:telemetry-upload-grant';
    let cleared = false;
    try {
      localStorage.removeItem(key);
      cleared = true;
    } catch { /* Still try to persist an opt-out if browser storage is blocked. */ }
    if (!this.primary || this.useFallback) throw new Error('Persistent settings unavailable');
    const uploading = next.remoteUploadEnabled || next.onlineUploadEnabled;
    if (uploading && !cleared) throw new Error('Browser storage unavailable');
    await this.primary.put(STORE_PROFILE, next);
    if (uploading) localStorage.setItem(key, this.grant(next));
    this.uploadPaused = false;
  }

  private hasUploadGrant(settings: TelemetrySettingsRecord): boolean {
    if (this.uploadPaused || this.useFallback) return false;
    try {
      return localStorage.getItem('fd:local:telemetry-upload-grant') === this.grant(settings);
    } catch { return false; }
  }

  constructor(backend?: TelemetryStorageBackend) {
    this.fallback = createMemoryTelemetryBackend();
    if (backend) {
      this.primary = backend;
    } else {
      this.primary = hasIndexedDb() ? createIndexedDbBackend() : null;
      if (!this.primary) this.useFallback = true;
    }
  }

  private get backend(): TelemetryStorageBackend {
    return this.useFallback || !this.primary ? this.fallback : this.primary;
  }

  private async safeOp<T>(fn: (b: TelemetryStorageBackend) => Promise<T>, defaultValue: T): Promise<T> {
    try {
      return await fn(this.backend);
    } catch {
      // Gracefully degrade on QuotaExceededError or IDB unavailability without throwing
      if (!this.useFallback && this.primary) {
        this.useFallback = true;
        try {
          return await fn(this.fallback);
        } catch {
          return defaultValue;
        }
      }
      return defaultValue;
    }
  }

  // ---- Outbox (FIFO max 50, idempotent by traceId) ----

  async completeTrace(trace: PlayerMatchTraceV1, draftKey?: string): Promise<boolean> {
    return this.safeOp(async backend => {
      if (!backend.complete) return false;
      await backend.complete({traceId:trace.traceId, savedAt:Date.now(), payload:trace},draftKey);
      return true;
    }, false);
  }

  async putOutboxTrace(trace: PlayerMatchTraceV1, nowMs = Date.now()): Promise<boolean> {
    const check = validatePlayerMatchTrace(trace);
    if (!check.ok) return false;

    return this.safeOp(async (b) => {
      const existing = await b.get<TelemetryOutboxRecord>(STORE_OUTBOX, trace.traceId);
      if (existing) return true; // Idempotent by traceId

      await b.put<TelemetryOutboxRecord>(STORE_OUTBOX, {
        traceId: trace.traceId,
        savedAt: nowMs,
        payload: check.value,
      });

      const all = await b.getAll<TelemetryOutboxRecord>(STORE_OUTBOX);
      if (all.length > MAX_OUTBOX_TRACES) {
        all.sort((a, bRec) => a.savedAt - bRec.savedAt || a.traceId.localeCompare(bRec.traceId));
        const toEvict = all.slice(0, all.length - MAX_OUTBOX_TRACES);
        for (const item of toEvict) {
          await b.delete(STORE_OUTBOX, item.traceId);
        }
      }
      return true;
    }, false);
  }

  async listOutboxBatch(limit = 10): Promise<TelemetryOutboxRecord[]> {
    const safeLimit = Math.max(1, Math.min(MAX_OUTBOX_TRACES, Math.floor(limit)));
    return this.safeOp(async (b) => {
      const all = await b.getAll<TelemetryOutboxRecord>(STORE_OUTBOX);
      all.sort((a, bRec) => a.savedAt - bRec.savedAt || a.traceId.localeCompare(bRec.traceId));
      return all.slice(0, safeLimit);
    }, []);
  }

  async listAllOutboxTraces(): Promise<PlayerMatchTraceV1[]> {
    const records = await this.listOutboxBatch(MAX_OUTBOX_TRACES);
    const valid: PlayerMatchTraceV1[] = [];
    for (const rec of records) {
      const check = validatePlayerMatchTrace(rec.payload);
      if (check.ok) valid.push(check.value);
    }
    return valid;
  }

  async removeOutboxByIds(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.safeOp(async (b) => {
      for (const id of ids) {
        await b.delete(STORE_OUTBOX, id);
      }
    }, undefined);
  }

  async updateOutboxRecord(record: TelemetryOutboxRecord): Promise<boolean> {
    const check = validatePlayerMatchTrace(record.payload);
    if (!check.ok) return false;
    return this.safeOp(async (b) => {
      await b.put<TelemetryOutboxRecord>(STORE_OUTBOX, {
        ...record,
        payload: check.value,
      });
      return true;
    }, false);
  }

  async countOutbox(): Promise<number> {
    return this.safeOp((b) => b.count(STORE_OUTBOX), 0);
  }

  // ---- Drafts (max 10, TTL 7 days) ----

  async saveDraft(draft: TelemetryDraftRecord, nowMs = Date.now()): Promise<boolean> {
    return this.safeOp(async (b) => {
      await b.put<TelemetryDraftRecord>(STORE_DRAFTS, {
        ...draft,
        updatedAt: nowMs,
      });
      await this.pruneDraftsOnBackend(b, nowMs);
      return true;
    }, false);
  }

  async loadDraft(draftKey: string, nowMs = Date.now()): Promise<TelemetryDraftRecord | null> {
    return this.safeOp(async (b) => {
      const record = await b.get<TelemetryDraftRecord>(STORE_DRAFTS, draftKey);
      if (!record) return null;
      if (nowMs - record.updatedAt > DRAFT_TTL_MS) {
        await b.delete(STORE_DRAFTS, draftKey);
        return null;
      }
      return record;
    }, null);
  }

  async deleteDraft(draftKey: string): Promise<void> {
    await this.safeOp((b) => b.delete(STORE_DRAFTS, draftKey), undefined);
  }

  async pruneExpiredDrafts(nowMs = Date.now()): Promise<void> {
    await this.safeOp((b) => this.pruneDraftsOnBackend(b, nowMs), undefined);
  }

  private async pruneDraftsOnBackend(b: TelemetryStorageBackend, nowMs: number): Promise<void> {
    const all = await b.getAll<TelemetryDraftRecord>(STORE_DRAFTS);
    const active: TelemetryDraftRecord[] = [];
    for (const d of all) {
      if (nowMs - d.updatedAt > DRAFT_TTL_MS) {
        await b.delete(STORE_DRAFTS, d.draftKey);
      } else {
        active.push(d);
      }
    }
    if (active.length > MAX_TELEMETRY_DRAFTS) {
      active.sort((a, bRec) => a.updatedAt - bRec.updatedAt || a.draftKey.localeCompare(bRec.draftKey));
      const excess = active.slice(0, active.length - MAX_TELEMETRY_DRAFTS);
      for (const item of excess) {
        await b.delete(STORE_DRAFTS, item.draftKey);
      }
    }
  }

  // ---- Profile & Consent Settings ----

  async deletionKey(create: boolean, retire?: string): Promise<string | null> {
    if (this.useFallback || !this.primary?.deletionKey) throw new Error('Persistent storage unavailable');
    return this.primary.deletionKey(create, retire);
  }

  async loadSettings(): Promise<TelemetrySettingsRecord> {
    const defaults = (): TelemetrySettingsRecord => ({
      key: 'settings',
      playerStyleId: generateAnonymousId('style'),
      localRecordEnabled: true,
      remoteUploadEnabled: false,
      onlineRecordEnabled: false,
      onlineUploadEnabled: false,
    });

    return this.safeOp(async (b) => {
      const existing = await b.get<TelemetrySettingsRecord>(STORE_PROFILE, 'settings');
      if (
        existing &&
        typeof existing.playerStyleId === 'string' &&
        existing.playerStyleId.length > 0 &&
        typeof existing.localRecordEnabled === 'boolean' &&
        typeof existing.remoteUploadEnabled === 'boolean'
      ) {
        return this.hasUploadGrant(existing) ? existing :
          {...existing, remoteUploadEnabled:false, onlineUploadEnabled:false};
      }
      const fresh = defaults();
      await b.put(STORE_PROFILE, fresh);
      return fresh;
    }, defaults());
  }

  async saveSettings(
    patch: Partial<Pick<TelemetrySettingsRecord, 'localRecordEnabled' | 'remoteUploadEnabled' | 'onlineRecordEnabled' | 'onlineUploadEnabled' | 'playerStyleId'>>,
  ): Promise<TelemetrySettingsRecord> {
    const current = await this.loadSettings();
    const next: TelemetrySettingsRecord = {
      key: 'settings',
      playerStyleId: patch.playerStyleId ?? current.playerStyleId,
      localRecordEnabled: patch.localRecordEnabled ?? current.localRecordEnabled,
      remoteUploadEnabled: patch.remoteUploadEnabled ?? current.remoteUploadEnabled,
      onlineRecordEnabled: patch.onlineRecordEnabled ?? current.onlineRecordEnabled === true,
      onlineUploadEnabled: (patch.onlineRecordEnabled ?? current.onlineRecordEnabled === true)
        && (patch.onlineUploadEnabled ?? current.onlineUploadEnabled === true),
    };
    await this.persistConsent(next);
    return next;
  }

  async loadHabitProfile(): Promise<PlayerHabitProfileV1 | null> {
    return this.safeOp(async (b) => {
      const rec = await b.get<TelemetryHabitProfileRecord>(STORE_PROFILE, 'habit_profile');
      if (!rec?.profile) return null;
      const check = validatePlayerHabitProfile(rec.profile);
      if (!check.ok) {
        // Safely discard corrupted profile rather than crashing or poisoning AI
        await b.delete(STORE_PROFILE, 'habit_profile');
        return null;
      }
      return check.value;
    }, null);
  }

  async saveHabitProfile(profile: PlayerHabitProfileV1): Promise<boolean> {
    const check = validatePlayerHabitProfile(profile);
    if (!check.ok) return false;
    return this.safeOp(async (b) => {
      await b.put<TelemetryHabitProfileRecord>(STORE_PROFILE, {
        key: 'habit_profile',
        profile: check.value,
      });
      return true;
    }, false);
  }

  async resetIdentityAndProfile(): Promise<TelemetrySettingsRecord> {
    const current = await this.loadSettings();
    const next: TelemetrySettingsRecord = {
      key: 'settings',
      playerStyleId: generateAnonymousId('style'),
      localRecordEnabled: current.localRecordEnabled,
      remoteUploadEnabled: false,
      onlineRecordEnabled: false,
      onlineUploadEnabled: false,
    };
    await this.persistConsent(next);
    await this.primary!.delete(STORE_PROFILE, 'habit_profile');
    return next;
  }
}

export const defaultTelemetryStorage = new LocalTelemetryStorage();

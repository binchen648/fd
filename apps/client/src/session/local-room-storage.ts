import type { MatchRoomSnapshot, RoomStatus } from '@fd/rules/match-room';
import {
  decodeLocalRoomSnapshot,
  encodeLocalRoomSnapshot,
} from '../state/local-room-snapshot';

export const LOCAL_SAVE_SCHEMA_VERSION = 1;
export const LOCAL_STORAGE_PREFIX = 'fd:local:';
export const LOCAL_SAVE_META_KEY = `${LOCAL_STORAGE_PREFIX}meta`;
const LOCAL_IDB_NAME = 'fd:local:saves';
const LOCAL_IDB_STORE = 'entries';
const LOCAL_IDB_VERSION = 1;

export interface LocalSaveMeta {
  schemaVersion: number;
  roomId: string;
  roomName: string;
  hostClientId: string;
  hostName: string;
  status: RoomStatus;
  round?: number;
  phase?: string;
  savedAt: number;
}

export interface LoadedLocalSave {
  meta: LocalSaveMeta;
  snapshot: MatchRoomSnapshot;
}

export function localSnapshotKey(roomId: string): string {
  return `${LOCAL_STORAGE_PREFIX}snapshot:${roomId}`;
}

interface KeyValueBackend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openLocalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(LOCAL_IDB_NAME, LOCAL_IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOCAL_IDB_STORE)) {
        db.createObjectStore(LOCAL_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open local IndexedDB'));
  });
}

function createIndexedDbBackend(): KeyValueBackend {
  let dbPromise: Promise<IDBDatabase> | null = null;
  const getDb = () => {
    if (!dbPromise) {
      dbPromise = openLocalDb().catch((err) => {
        dbPromise = null;
        throw err;
      });
    }
    return dbPromise;
  };
  return {
    async get(key) {
      const db = await getDb();
      return new Promise<string | null>((resolve, reject) => {
        const tx = db.transaction(LOCAL_IDB_STORE, 'readonly');
        const req = tx.objectStore(LOCAL_IDB_STORE).get(key);
        req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
      });
    },
    async set(key, value) {
      const db = await getDb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(LOCAL_IDB_STORE, 'readwrite');
        tx.objectStore(LOCAL_IDB_STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
      });
    },
    async remove(key) {
      const db = await getDb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(LOCAL_IDB_STORE, 'readwrite');
        tx.objectStore(LOCAL_IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB delete aborted'));
      });
    },
  };
}

function createLocalStorageBackend(): KeyValueBackend {
  return {
    async get(key) {
      try {
        return typeof window !== 'undefined' && window.localStorage
          ? window.localStorage.getItem(key)
          : null;
      } catch {
        return null;
      }
    },
    async set(key, value) {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(key, value);
    },
    async remove(key) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(key);
        }
      } catch {
        // Ignore storage denial
      }
    },
  };
}

function isValidMeta(raw: unknown): raw is LocalSaveMeta {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const candidate = raw as Partial<LocalSaveMeta>;
  return (
    candidate.schemaVersion === LOCAL_SAVE_SCHEMA_VERSION &&
    typeof candidate.roomId === 'string' &&
    candidate.roomId.length > 0 &&
    typeof candidate.roomName === 'string' &&
    typeof candidate.hostClientId === 'string' &&
    candidate.hostClientId.length > 0 &&
    typeof candidate.hostName === 'string' &&
    (candidate.status === 'lobby' ||
      candidate.status === 'draft' ||
      candidate.status === 'running' ||
      candidate.status === 'ended') &&
    typeof candidate.savedAt === 'number' &&
    Number.isFinite(candidate.savedAt)
  );
}

/**
 * Serialized local-only save store (`fd:local:*`).
 * - All writes pass through a FIFO promise queue to prevent out-of-order overwrites.
 * - Uses IndexedDB when available and falls back cleanly to localStorage.
 * - Strictly isolated from `fd:online:*` sessionStorage credentials.
 */
export class LocalRoomSaveStore {
  private readonly primary: KeyValueBackend;
  private readonly fallback: KeyValueBackend;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(backend?: KeyValueBackend) {
    this.fallback = createLocalStorageBackend();
    this.primary = backend ?? (hasIndexedDb() ? createIndexedDbBackend() : this.fallback);
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.writeQueue.then(operation, operation);
    this.writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async getRaw(key: string): Promise<string | null> {
    try {
      const value = await this.primary.get(key);
      if (value !== null) return value;
    } catch {
      // Fall through to localStorage fallback
    }
    if (this.primary !== this.fallback) {
      return this.fallback.get(key);
    }
    return null;
  }

  private async setRaw(key: string, value: string): Promise<void> {
    try {
      await this.primary.set(key, value);
      return;
    } catch {
      if (this.primary !== this.fallback) {
        try {
          await this.fallback.set(key, value);
        } catch {
          // Quota or private-mode error must not crash live play
        }
      }
    }
  }

  private async removeRaw(key: string): Promise<void> {
    try {
      await this.primary.remove(key);
    } catch {
      // Ignore
    }
    if (this.primary !== this.fallback) {
      await this.fallback.remove(key);
    }
  }

  save(snapshot: MatchRoomSnapshot, meta: Omit<LocalSaveMeta, 'schemaVersion' | 'savedAt'>): Promise<LocalSaveMeta> {
    return this.saveEncoded(encodeLocalRoomSnapshot(snapshot), meta);
  }

  saveEncoded(encoded: string, meta: Omit<LocalSaveMeta, 'schemaVersion' | 'savedAt'>): Promise<LocalSaveMeta> {
    const fullMeta: LocalSaveMeta = {
      ...meta,
      schemaVersion: LOCAL_SAVE_SCHEMA_VERSION,
      savedAt: Date.now(),
    };
    return this.enqueue(async () => {
      const previousMeta = await this.readMetaInternal();
      await this.setRaw(localSnapshotKey(fullMeta.roomId), encoded);
      await this.setRaw(LOCAL_SAVE_META_KEY, JSON.stringify(fullMeta));
      if (previousMeta && previousMeta.roomId !== fullMeta.roomId) {
        await this.removeRaw(localSnapshotKey(previousMeta.roomId));
      }
      return fullMeta;
    });
  }

  private async readMetaInternal(): Promise<LocalSaveMeta | null> {
    const raw = await this.getRaw(LOCAL_SAVE_META_KEY);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isValidMeta(parsed)) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  async readMeta(): Promise<LocalSaveMeta | null> {
    await this.writeQueue;
    const raw = await this.getRaw(LOCAL_SAVE_META_KEY);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isValidMeta(parsed)) {
        await this.clear();
        return null;
      }
      return parsed;
    } catch {
      await this.clear();
      return null;
    }
  }

  async load(): Promise<LoadedLocalSave | null> {
    await this.writeQueue;
    const meta = await this.readMeta();
    if (!meta) return null;
    const rawSnapshot = await this.getRaw(localSnapshotKey(meta.roomId));
    if (!rawSnapshot) {
      await this.clear();
      return null;
    }
    try {
      const snapshot = decodeLocalRoomSnapshot(rawSnapshot);
      if (!snapshot || snapshot.version !== 1 || snapshot.roomId !== meta.roomId) {
        await this.clear();
        return null;
      }
      return { meta, snapshot };
    } catch {
      await this.clear();
      return null;
    }
  }

  clear(): Promise<void> {
    return this.enqueue(async () => {
      const existing = await this.readMetaInternal();
      if (existing) {
        await this.removeRaw(localSnapshotKey(existing.roomId));
      }
      await this.removeRaw(LOCAL_SAVE_META_KEY);
    });
  }

  flush(): Promise<void> {
    return this.writeQueue;
  }
}

export const defaultLocalRoomSaveStore = new LocalRoomSaveStore();

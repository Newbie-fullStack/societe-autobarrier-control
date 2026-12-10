const DB_NAME = 'autobarriere_offline_v1';
const DB_VERSION = 2;

export type OfflineStoreName =
  | 'pending_attendances'
  | 'attendance_drafts'
  | 'pending_inspections'
  | 'inspection_sheets'
  | 'cache';

interface CacheRecord<T = unknown> {
  key: string;
  value: T;
  updatedAt: string;
}

const memoryFallback = new Map<string, Map<string, unknown>>();

function getMemoryStore(store: OfflineStoreName): Map<string, unknown> {
  let map = memoryFallback.get(store);
  if (!map) {
    map = new Map<string, unknown>();
    memoryFallback.set(store, map);
  }
  return map;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

export function openOfflineDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('pending_attendances')) {
          db.createObjectStore('pending_attendances', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('attendance_drafts')) {
          db.createObjectStore('attendance_drafts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('pending_inspections')) {
          db.createObjectStore('pending_inspections', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('inspection_sheets')) {
          db.createObjectStore('inspection_sheets', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('cache')) {
          db.createObjectStore('cache', { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function getKeyField(store: OfflineStoreName): string {
  return store === 'cache' ? 'key' : 'id';
}

export async function idbGetAll<T>(store: OfflineStoreName): Promise<T[]> {
  const db = await openOfflineDb();
  if (!db) {
    return Array.from(getMemoryStore(store).values()) as T[];
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => resolve(Array.from(getMemoryStore(store).values()) as T[]);
    } catch {
      resolve(Array.from(getMemoryStore(store).values()) as T[]);
    }
  });
}

export async function idbGet<T>(store: OfflineStoreName, key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) {
    return (getMemoryStore(store).get(key) as T | undefined) ?? null;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve((getMemoryStore(store).get(key) as T | undefined) ?? null);
    } catch {
      resolve((getMemoryStore(store).get(key) as T | undefined) ?? null);
    }
  });
}

export async function idbPut<T extends object>(store: OfflineStoreName, item: T): Promise<void> {
  const keyField = getKeyField(store);
  const keyVal = String((item as Record<string, unknown>)[keyField] ?? '');
  if (keyVal) {
    getMemoryStore(store).set(keyVal, item);
  }

  const db = await openOfflineDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbDelete(store: OfflineStoreName, key: string): Promise<void> {
  getMemoryStore(store).delete(key);

  const db = await openOfflineDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbClear(store: OfflineStoreName): Promise<void> {
  getMemoryStore(store).clear();

  const db = await openOfflineDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbSetCache<T>(key: string, value: T): Promise<void> {
  const record: CacheRecord<T> = {
    key,
    value,
    updatedAt: new Date().toISOString(),
  };
  await idbPut('cache', record);
}

export async function idbGetCache<T>(key: string): Promise<T | null> {
  const rec = await idbGet<CacheRecord<T>>('cache', key);
  return rec ? rec.value : null;
}

export async function idbGetCacheRecord<T>(key: string): Promise<CacheRecord<T> | null> {
  return idbGet<CacheRecord<T>>('cache', key);
}

const LEGACY_QUEUE_KEY = 'ab_pending_attendances_v1';
const LEGACY_SYNC_KEY = 'ab_last_attendance_sync_v1';

export async function migrateLegacyLocalStorage(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const rawQueue = localStorage.getItem(LEGACY_QUEUE_KEY);
    if (rawQueue) {
      const parsed = JSON.parse(rawQueue);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.id === 'string') {
            await idbPut('pending_attendances', item);
          }
        }
      }
      localStorage.removeItem(LEGACY_QUEUE_KEY);
    }

    const rawSync = localStorage.getItem(LEGACY_SYNC_KEY);
    if (rawSync) {
      await idbSetCache('last_attendance_sync', rawSync);
      localStorage.removeItem(LEGACY_SYNC_KEY);
    }
  } catch {
    // Ignore migration errors
  }
}

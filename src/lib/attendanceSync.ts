import { useEffect, useState } from 'react';
import { apiFetch } from './api.ts';
import type { AttendanceStatus } from '../shared/types.ts';

const QUEUE_STORAGE_KEY = 'ab_pending_attendances_v1';
const LAST_SYNC_STORAGE_KEY = 'ab_last_attendance_sync_v1';

export interface QueuedAttendanceRecord {
  employeeId: string;
  matricule: string;
  name: string;
  shiftId: string;
  factoryId: string;
  date: string;
  status: AttendanceStatus;
  normalHours: number;
  overtimeHours: number;
}

export interface PendingAttendanceBatch {
  id: string;
  factoryId: string;
  factoryName: string;
  date: string;
  records: QueuedAttendanceRecord[];
  queuedAt: string;
}

export interface SyncState {
  online: boolean;
  syncing: boolean;
  pendingBatches: PendingAttendanceBatch[];
  pendingRecordsCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

function readQueue(): PendingAttendanceBatch[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(batches: PendingAttendanceBatch[]): void {
  try {
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(batches));
  } catch {
    // Ignore storage quota errors
  }
}

function readLastSync(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeLastSync(iso: string): void {
  try {
    localStorage.setItem(LAST_SYNC_STORAGE_KEY, iso);
  } catch {
    // Ignore storage errors
  }
}

let state: SyncState = {
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  syncing: false,
  pendingBatches: readQueue(),
  pendingRecordsCount: readQueue().reduce((sum, b) => sum + b.records.length, 0),
  lastSyncedAt: readLastSync(),
  lastError: null,
};

const listeners = new Set<(next: SyncState) => void>();

function emit(patch: Partial<SyncState>) {
  const nextBatches = patch.pendingBatches ?? state.pendingBatches;
  state = {
    ...state,
    ...patch,
    pendingBatches: nextBatches,
    pendingRecordsCount: nextBatches.reduce((sum, b) => sum + b.records.length, 0),
  };
  listeners.forEach((fn) => fn(state));
}

export async function checkNetworkReachability(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emit({ online: false });
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    const ok = res.ok;
    emit({ online: ok });
    return ok;
  } catch {
    emit({ online: false });
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function enqueueAttendanceBatch(params: {
  factoryId: string;
  factoryName: string;
  date: string;
  records: QueuedAttendanceRecord[];
}): void {
  const existing = readQueue().filter(
    (b) => !(b.factoryId === params.factoryId && b.date === params.date),
  );
  const nextBatches: PendingAttendanceBatch[] = [
    ...existing,
    {
      id: `${params.factoryId}:${params.date}`,
      factoryId: params.factoryId,
      factoryName: params.factoryName,
      date: params.date,
      records: params.records,
      queuedAt: new Date().toISOString(),
    },
  ];
  writeQueue(nextBatches);
  emit({ pendingBatches: nextBatches, lastError: null });
}

export function getPendingBatchFor(
  factoryId: string,
  date: string,
): PendingAttendanceBatch | undefined {
  return readQueue().find((b) => b.factoryId === factoryId && b.date === date);
}

export function markSyncedNow(): void {
  const now = new Date().toISOString();
  writeLastSync(now);
  emit({ lastSyncedAt: now, lastError: null });
}

let activeSyncPromise: Promise<{ syncedBatches: number; remainingBatches: number }> | null = null;

export async function syncPendingAttendances(): Promise<{
  syncedBatches: number;
  remainingBatches: number;
}> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    const queue = readQueue();
    if (queue.length === 0) {
      const reachable = await checkNetworkReachability();
      return { syncedBatches: 0, remainingBatches: 0, ...(reachable ? {} : {}) };
    }

    const reachable = await checkNetworkReachability();
    if (!reachable) {
      return { syncedBatches: 0, remainingBatches: queue.length };
    }

    emit({ syncing: true, lastError: null });
    let syncedBatches = 0;
    const remaining: PendingAttendanceBatch[] = [];

    for (let i = 0; i < queue.length; i++) {
      const batch = queue[i];
      try {
        await apiFetch('/attendances/bulk', {
          method: 'POST',
          body: JSON.stringify({ records: batch.records }),
        });
        syncedBatches += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Échec de synchronisation';
        // Keep failed batch and remaining batches in queue
        remaining.push(batch, ...queue.slice(i + 1));
        writeQueue(remaining);
        emit({
          syncing: false,
          online: msg.toLowerCase().includes('fetch') ? false : state.online,
          pendingBatches: remaining,
          lastError: msg,
        });
        return { syncedBatches, remainingBatches: remaining.length };
      }
    }

    writeQueue([]);
    const now = new Date().toISOString();
    writeLastSync(now);
    emit({
      syncing: false,
      online: true,
      pendingBatches: [],
      lastSyncedAt: now,
      lastError: null,
    });

    if (syncedBatches > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ab:attendance-synced', { detail: { syncedBatches } }));
    }

    return { syncedBatches, remainingBatches: 0 };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

let monitorInitialized = false;

function ensureNetworkMonitor() {
  if (monitorInitialized || typeof window === 'undefined') return;
  monitorInitialized = true;

  const handleOnline = () => {
    emit({ online: true });
    void syncPendingAttendances();
  };

  const handleOffline = () => {
    emit({ online: false });
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  // Initial probe & periodic background check + auto-sync
  void checkNetworkReachability().then((ok) => {
    if (ok && readQueue().length > 0) {
      void syncPendingAttendances();
    }
  });

  window.setInterval(() => {
    void checkNetworkReachability().then((ok) => {
      if (ok && readQueue().length > 0) {
        void syncPendingAttendances();
      }
    });
  }, 20000);
}

export function useNetworkSync(): SyncState {
  const [snapshot, setSnapshot] = useState<SyncState>(state);

  useEffect(() => {
    ensureNetworkMonitor();
    listeners.add(setSnapshot);
    setSnapshot(state);
    return () => {
      listeners.delete(setSnapshot);
    };
  }, []);

  return snapshot;
}

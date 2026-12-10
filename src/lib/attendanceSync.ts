import { useEffect, useState } from 'react';
import { apiFetch } from './api.ts';
import {
  idbDelete,
  idbGet,
  idbGetAll,
  idbGetCache,
  idbPut,
  idbSetCache,
  isIndexedDbAvailable,
  migrateLegacyLocalStorage,
} from './offlineDb.ts';
import type { Assignment, Attendance, AttendanceStatus, Factory, InspectionSheet } from '../shared/types.ts';

export interface QueuedAttendanceRecord {
  employeeId: string;
  matricule: string;
  name: string;
  shiftId: string;
  shiftName?: string;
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
  updatedAt?: string;
  retryCount?: number;
  lastError?: string | null;
}

export interface AttendanceDraft {
  id: string; // `${factoryId}:${date}`
  factoryId: string;
  date: string;
  records: QueuedAttendanceRecord[];
  updatedAt: string;
}

export interface SyncState {
  online: boolean;
  syncing: boolean;
  hydrated: boolean;
  storageEngine: 'IndexedDB' | 'Mémoire locale';
  pendingBatches: PendingAttendanceBatch[];
  pendingRecordsCount: number;
  pendingInspections: InspectionSheet[];
  cachedFactoriesCount: number;
  lastPrefetchedAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
}

let state: SyncState = {
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  syncing: false,
  hydrated: false,
  storageEngine: isIndexedDbAvailable() ? 'IndexedDB' : 'Mémoire locale',
  pendingBatches: [],
  pendingRecordsCount: 0,
  pendingInspections: [],
  cachedFactoriesCount: 0,
  lastPrefetchedAt: null,
  lastSyncedAt: null,
  lastError: null,
};

const listeners = new Set<(next: SyncState) => void>();

function emit(patch: Partial<SyncState>) {
  const nextBatches = patch.pendingBatches ?? state.pendingBatches;
  const nextInspections = patch.pendingInspections ?? state.pendingInspections;
  state = {
    ...state,
    ...patch,
    pendingBatches: nextBatches,
    pendingRecordsCount: nextBatches.reduce((sum, b) => sum + b.records.length, 0),
    pendingInspections: nextInspections,
  };
  listeners.forEach((fn) => fn(state));
}

let initPromise: Promise<void> | null = null;

export async function initOfflineSync(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await migrateLegacyLocalStorage();
    const [batches, inspections, lastSync, lastPrefetch, cachedCount] = await Promise.all([
      idbGetAll<PendingAttendanceBatch>('pending_attendances'),
      idbGetAll<InspectionSheet>('pending_inspections'),
      idbGetCache<string>('last_attendance_sync'),
      idbGetCache<string>('last_offline_prefetch'),
      idbGetCache<number>('cached_factories_count'),
    ]);
    emit({
      hydrated: true,
      storageEngine: isIndexedDbAvailable() ? 'IndexedDB' : 'Mémoire locale',
      pendingBatches: batches,
      pendingInspections: inspections,
      lastSyncedAt: lastSync || state.lastSyncedAt,
      lastPrefetchedAt: lastPrefetch || null,
      cachedFactoriesCount: typeof cachedCount === 'number' ? cachedCount : 0,
    });
  })();
  return initPromise;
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

/**
 * Saves an attendance batch into IndexedDB, merging by employeeId so saving a
 * single shift never erases queued pointages from another shift on the same day.
 */
export async function enqueueAttendanceBatch(params: {
  factoryId: string;
  factoryName: string;
  date: string;
  records: QueuedAttendanceRecord[];
}): Promise<void> {
  await initOfflineSync();
  const batchId = `${params.factoryId}:${params.date}`;
  const existing = await idbGet<PendingAttendanceBatch>('pending_attendances', batchId);

  const mergedMap = new Map<string, QueuedAttendanceRecord>();
  if (existing?.records) {
    for (const r of existing.records) {
      mergedMap.set(r.employeeId, r);
    }
  }
  for (const r of params.records) {
    mergedMap.set(r.employeeId, r);
  }

  const now = new Date().toISOString();
  const batch: PendingAttendanceBatch = {
    id: batchId,
    factoryId: params.factoryId,
    factoryName: params.factoryName,
    date: params.date,
    records: Array.from(mergedMap.values()),
    queuedAt: existing?.queuedAt || now,
    updatedAt: now,
    retryCount: 0,
    lastError: null,
  };
  await idbPut('pending_attendances', batch);
  const nextBatches = [
    ...state.pendingBatches.filter((b) => b.id !== batch.id),
    batch,
  ];
  emit({ pendingBatches: nextBatches, lastError: null });
}

export async function removePendingAttendanceBatch(batchId: string): Promise<void> {
  await initOfflineSync();
  await idbDelete('pending_attendances', batchId);
  emit({
    pendingBatches: state.pendingBatches.filter((b) => b.id !== batchId),
  });
}

export function getPendingBatchFor(
  factoryId: string,
  date: string,
): PendingAttendanceBatch | undefined {
  return state.pendingBatches.find((b) => b.factoryId === factoryId && b.date === date);
}

export async function getPendingBatchForAsync(
  factoryId: string,
  date: string,
): Promise<PendingAttendanceBatch | undefined> {
  await initOfflineSync();
  const id = `${factoryId}:${date}`;
  const stored = await idbGet<PendingAttendanceBatch>('pending_attendances', id);
  return stored || state.pendingBatches.find((b) => b.id === id);
}

export async function saveAttendanceDraft(params: {
  factoryId: string;
  date: string;
  records: QueuedAttendanceRecord[];
}): Promise<void> {
  await initOfflineSync();
  const draft: AttendanceDraft = {
    id: `${params.factoryId}:${params.date}`,
    factoryId: params.factoryId,
    date: params.date,
    records: params.records,
    updatedAt: new Date().toISOString(),
  };
  await idbPut('attendance_drafts', draft);
}

export async function getAttendanceDraft(
  factoryId: string,
  date: string,
): Promise<AttendanceDraft | null> {
  await initOfflineSync();
  return idbGet<AttendanceDraft>('attendance_drafts', `${factoryId}:${date}`);
}

export async function deleteAttendanceDraft(factoryId: string, date: string): Promise<void> {
  await initOfflineSync();
  await idbDelete('attendance_drafts', `${factoryId}:${date}`);
}

export async function markSyncedNow(): Promise<void> {
  const now = new Date().toISOString();
  await idbSetCache('last_attendance_sync', now);
  emit({ lastSyncedAt: now, lastError: null });
}

/**
 * Prefetches active factory assignments and reference attendances into IndexedDB
 * so supervisors can switch sites or dates offline without missing rosters.
 */
export async function prefetchOfflineAttendanceData(
  factoriesList?: Factory[],
  targetDate = '2026-12-09',
): Promise<{ cachedFactories: number }> {
  await initOfflineSync();
  try {
    let factories = factoriesList;
    if (!factories || factories.length === 0) {
      const meta = await apiFetch<{ factories: Factory[] }>('/meta');
      factories = meta.factories || [];
      await idbSetCache('meta_factories_only', factories);
    }
    if (factories.length === 0) return { cachedFactories: 0 };

    const [asgAllRes, attAllRes] = await Promise.all([
      apiFetch<{ data: Array<Assignment & { employeeName: string; employeeMatricule: string; shiftName: string }> }>(
        '/assignments?status=active',
      ),
      apiFetch<{ data: Array<Attendance & { employeeName: string; employeeMatricule: string }> }>(
        `/attendances?date=${targetDate}`,
      ),
    ]);

    for (const fac of factories) {
      const facAsg = asgAllRes.data.filter((a) => a.factoryId === fac.id);
      const facAtt = attAllRes.data.filter((a) => a.factoryId === fac.id);
      await idbSetCache(`assignments:${fac.id}`, facAsg);
      await idbSetCache(`attendances:${fac.id}:${targetDate}`, facAtt);
    }

    const now = new Date().toISOString();
    await Promise.all([
      idbSetCache('last_offline_prefetch', now),
      idbSetCache('cached_factories_count', factories.length),
    ]);
    emit({
      cachedFactoriesCount: factories.length,
      lastPrefetchedAt: now,
    });
    return { cachedFactories: factories.length };
  } catch {
    return { cachedFactories: state.cachedFactoriesCount };
  }
}

export async function saveInspectionSheetLocally(
  sheet: InspectionSheet,
  enqueueSync: boolean,
): Promise<void> {
  await initOfflineSync();
  await idbPut('inspection_sheets', sheet);
  if (enqueueSync) {
    await idbPut('pending_inspections', sheet);
    const nextPending = [
      ...state.pendingInspections.filter((s) => s.id !== sheet.id),
      sheet,
    ];
    emit({ pendingInspections: nextPending, lastError: null });
  } else {
    await idbDelete('pending_inspections', sheet.id);
    emit({
      pendingInspections: state.pendingInspections.filter((s) => s.id !== sheet.id),
    });
  }
}

export async function getLocalInspectionSheets(): Promise<InspectionSheet[]> {
  await initOfflineSync();
  const sheets = await idbGetAll<InspectionSheet>('inspection_sheets');
  return sheets.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function syncPendingInspections(): Promise<{
  syncedSheets: number;
  remainingSheets: number;
}> {
  await initOfflineSync();
  const queue = [...state.pendingInspections];
  if (queue.length === 0) {
    return { syncedSheets: 0, remainingSheets: 0 };
  }

  const reachable = await checkNetworkReachability();
  if (!reachable) {
    return { syncedSheets: 0, remainingSheets: queue.length };
  }

  let syncedSheets = 0;
  for (const sheet of queue) {
    try {
      const res = await apiFetch<{ data: InspectionSheet }>('/inspections', {
        method: 'POST',
        body: JSON.stringify(sheet),
      });
      const updated: InspectionSheet = {
        ...(res.data || sheet),
        syncedAt: new Date().toISOString(),
      };
      await idbPut('inspection_sheets', updated);
      await idbDelete('pending_inspections', sheet.id);
      syncedSheets += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Échec de synchronisation fiche contrôle';
      const remaining = await idbGetAll<InspectionSheet>('pending_inspections');
      emit({
        pendingInspections: remaining,
        online: msg.toLowerCase().includes('fetch') ? false : state.online,
        lastError: msg,
      });
      return { syncedSheets, remainingSheets: remaining.length };
    }
  }

  const remaining = await idbGetAll<InspectionSheet>('pending_inspections');
  emit({ pendingInspections: remaining });
  if (syncedSheets > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('ab:inspections-synced', { detail: { syncedSheets } }),
    );
  }
  return { syncedSheets, remainingSheets: remaining.length };
}

let activeSyncPromise: Promise<{
  syncedBatches: number;
  remainingBatches: number;
  syncedSheets: number;
  remainingSheets: number;
}> | null = null;

export async function syncPendingAttendances(): Promise<{
  syncedBatches: number;
  remainingBatches: number;
  syncedSheets: number;
  remainingSheets: number;
}> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    await initOfflineSync();
    const queue = await idbGetAll<PendingAttendanceBatch>('pending_attendances');
    const inspQueue = await idbGetAll<InspectionSheet>('pending_inspections');

    if (queue.length === 0 && inspQueue.length === 0) {
      await checkNetworkReachability();
      return { syncedBatches: 0, remainingBatches: 0, syncedSheets: 0, remainingSheets: 0 };
    }

    const reachable = await checkNetworkReachability();
    if (!reachable) {
      emit({ pendingBatches: queue, pendingInspections: inspQueue });
      return {
        syncedBatches: 0,
        remainingBatches: queue.length,
        syncedSheets: 0,
        remainingSheets: inspQueue.length,
      };
    }

    emit({ syncing: true, lastError: null });
    let syncedBatches = 0;

    for (const batch of queue) {
      try {
        await apiFetch('/attendances/bulk', {
          method: 'POST',
          body: JSON.stringify({ records: batch.records }),
        });
        await idbDelete('pending_attendances', batch.id);
        await idbDelete('attendance_drafts', batch.id);
        syncedBatches += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Échec de synchronisation';
        const status = (err as { status?: number })?.status;
        const isAuth = status === 401 || status === 403;
        const updatedBatch: PendingAttendanceBatch = {
          ...batch,
          retryCount: (batch.retryCount ?? 0) + 1,
          lastError: msg,
        };
        await idbPut('pending_attendances', updatedBatch);
        const remaining = await idbGetAll<PendingAttendanceBatch>('pending_attendances');
        emit({
          syncing: false,
          online: isAuth
            ? state.online
            : msg.toLowerCase().includes('fetch') || !navigator.onLine
              ? false
              : state.online,
          pendingBatches: remaining,
          lastError: isAuth
            ? 'Session expirée : reconnectez-vous pour synchroniser la file IndexedDB.'
            : msg,
        });
        return {
          syncedBatches,
          remainingBatches: remaining.length,
          syncedSheets: 0,
          remainingSheets: state.pendingInspections.length,
        };
      }
    }

    const inspRes = await syncPendingInspections();
    const remainingBatchesList = await idbGetAll<PendingAttendanceBatch>('pending_attendances');
    const now = new Date().toISOString();
    if (syncedBatches > 0 || inspRes.syncedSheets > 0) {
      await idbSetCache('last_attendance_sync', now);
    }

    emit({
      syncing: false,
      online: true,
      pendingBatches: remainingBatchesList,
      lastSyncedAt: syncedBatches > 0 || inspRes.syncedSheets > 0 ? now : state.lastSyncedAt,
      lastError: null,
    });

    if (syncedBatches > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('ab:attendance-synced', { detail: { syncedBatches } }),
      );
    }

    return {
      syncedBatches,
      remainingBatches: remainingBatchesList.length,
      syncedSheets: inspRes.syncedSheets,
      remainingSheets: inspRes.remainingSheets,
    };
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

  void initOfflineSync().then(() => {
    void checkNetworkReachability().then((ok) => {
      if (ok && (state.pendingBatches.length > 0 || state.pendingInspections.length > 0)) {
        void syncPendingAttendances();
      }
    });
  });

  const probeAndSync = () => {
    void checkNetworkReachability().then((ok) => {
      if (ok && (state.pendingBatches.length > 0 || state.pendingInspections.length > 0)) {
        void syncPendingAttendances();
      }
    });
  };

  const handleOnline = () => {
    emit({ online: true });
    void syncPendingAttendances();
  };

  const handleOffline = () => {
    emit({ online: false });
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      probeAndSync();
    }
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  document.addEventListener('visibilitychange', handleVisibility);

  window.setInterval(probeAndSync, 15000);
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

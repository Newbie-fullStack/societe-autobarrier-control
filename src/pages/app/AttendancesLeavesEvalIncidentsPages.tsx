import React, { useEffect, useState } from 'react';
import {
  Check,
  Database,
  HardDriveDownload,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { apiFetch } from '../../lib/api.ts';
import { idbGetCache, idbSetCache } from '../../lib/offlineDb.ts';
import {
  deleteAttendanceDraft,
  enqueueAttendanceBatch,
  getAttendanceDraft,
  getPendingBatchForAsync,
  markSyncedNow,
  prefetchOfflineAttendanceData,
  removePendingAttendanceBatch,
  saveAttendanceDraft,
  syncPendingAttendances,
  useNetworkSync,
} from '../../lib/attendanceSync.ts';
import type {
  Assignment,
  Attendance,
  AttendanceStatus,
  Employee,
  Evaluation,
  Factory,
  Incident,
  LeaveRequest,
} from '../../shared/types.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFactoryFilter } from '../../context/FactoryFilterContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useI18n } from '../../i18n/I18nContext.tsx';
import { AdvancedFiltersPanel } from '../../components/app/AdvancedFiltersPanel.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

interface EnrichedAttendance extends Attendance {
  employeeName: string;
  employeeMatricule: string;
  factoryName?: string;
  shiftName?: string;
}

interface EnrichedAssignment extends Assignment {
  employeeName: string;
  employeeMatricule: string;
  shiftName: string;
}

export function AttendancesPage() {
  const {
    factories: contextFactories,
    selectedFactoryId,
    setSelectedFactoryId,
    shiftId,
    selectedShift,
    dateFrom,
    dateTo,
  } = useFactoryFilter();
  const { showToast } = useToast();
  const syncState = useNetworkSync();
  const [factories, setFactories] = useState<Factory[]>([]);
  const [selectedFactory, setSelectedFactory] = useState('');
  const [date, setDate] = useState('2026-12-09');
  const [loadedFromCache, setLoadedFromCache] = useState(false);
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [prefetching, setPrefetching] = useState(false);
  const [rows, setRows] = useState<
    Array<{
      employeeId: string;
      matricule: string;
      name: string;
      shiftId: string;
      shiftName: string;
      status: AttendanceStatus;
      normalHours: number;
      overtimeHours: number;
    }>
  >([]);
  const [historyRows, setHistoryRows] = useState<EnrichedAttendance[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (contextFactories.length > 0) {
      setFactories(contextFactories);
      if (selectedFactoryId !== 'all') {
        setSelectedFactory(selectedFactoryId);
      } else if (!selectedFactory && contextFactories[0]) {
        setSelectedFactory(contextFactories[0].id);
      }
    }
  }, [contextFactories, selectedFactoryId]);

  useEffect(() => {
    apiFetch<{ factories: Factory[] }>('/meta')
      .then((res) => {
        setFactories(res.factories);
        void idbSetCache('meta_factories_only', res.factories);
        void prefetchOfflineAttendanceData(res.factories, date);
        if (selectedFactoryId !== 'all') {
          setSelectedFactory(selectedFactoryId);
        } else if (res.factories[0]) {
          setSelectedFactory(res.factories[0].id);
        }
      })
      .catch(async () => {
        const cached = await idbGetCache<Factory[]>('meta_factories_only');
        if (cached && cached.length > 0) {
          setFactories(cached);
          if (selectedFactoryId !== 'all') {
            setSelectedFactory(selectedFactoryId);
          } else if (cached[0]) {
            setSelectedFactory(cached[0].id);
          }
        }
      });
  }, []);

  const buildRowsFromSources = (
    assignments: EnrichedAssignment[],
    attendances: EnrichedAttendance[],
    overrideRecords?: Array<{
      employeeId: string;
      matricule: string;
      name: string;
      shiftId: string;
      shiftName?: string;
      status: AttendanceStatus;
      normalHours: number;
      overtimeHours: number;
    }>,
  ) => {
    const attMap = new Map(attendances.map((a) => [a.employeeId, a]));
    const overrideMap = new Map((overrideRecords || []).map((r) => [r.employeeId, r]));

    if (assignments.length > 0) {
      return assignments.map((asg) => {
        const queued = overrideMap.get(asg.employeeId);
        const existing = attMap.get(asg.employeeId);
        return {
          employeeId: asg.employeeId,
          matricule: asg.employeeMatricule,
          name: asg.employeeName,
          shiftId: asg.shiftId,
          shiftName: asg.shiftName,
          status: queued?.status || existing?.status || 'present',
          normalHours: queued?.normalHours ?? existing?.normalHours ?? 8,
          overtimeHours: queued?.overtimeHours ?? existing?.overtimeHours ?? 0,
        };
      });
    }

    if (overrideRecords && overrideRecords.length > 0) {
      return overrideRecords.map((r) => ({
        employeeId: r.employeeId,
        matricule: r.matricule,
        name: r.name,
        shiftId: r.shiftId,
        shiftName: r.shiftName || r.shiftId,
        status: r.status,
        normalHours: r.normalHours,
        overtimeHours: r.overtimeHours,
      }));
    }

    return [];
  };

  const loadDay = async () => {
    if (!selectedFactory) return;
    const [pendingBatch, draft] = await Promise.all([
      getPendingBatchForAsync(selectedFactory, date),
      getAttendanceDraft(selectedFactory, date),
    ]);
    const asgCacheKey = `assignments:${selectedFactory}`;
    const attCacheKey = `attendances:${selectedFactory}:${date}`;

    // Merge queued batch + uncommitted draft (draft overrides pending if more recent)
    const mergedOverrides = new Map<
      string,
      {
        employeeId: string;
        matricule: string;
        name: string;
        shiftId: string;
        shiftName?: string;
        status: AttendanceStatus;
        normalHours: number;
        overtimeHours: number;
      }
    >();
    if (pendingBatch?.records) {
      for (const r of pendingBatch.records) mergedOverrides.set(r.employeeId, r);
    }
    if (draft?.records) {
      for (const r of draft.records) mergedOverrides.set(r.employeeId, r);
    }
    setHasLocalDraft(Boolean(draft && draft.records.length > 0));
    const overrideList = Array.from(mergedOverrides.values());

    try {
      const [asgRes, attRes] = await Promise.all([
        apiFetch<{ data: EnrichedAssignment[] }>(`/assignments?factoryId=${selectedFactory}&status=active`),
        apiFetch<{ data: EnrichedAttendance[] }>(`/attendances?factoryId=${selectedFactory}&date=${date}`),
      ]);

      void idbSetCache(asgCacheKey, asgRes.data);
      void idbSetCache(attCacheKey, attRes.data);
      setLoadedFromCache(false);
      setRows(buildRowsFromSources(asgRes.data, attRes.data, overrideList));
    } catch {
      const [cachedAsg, cachedAtt] = await Promise.all([
        idbGetCache<EnrichedAssignment[]>(asgCacheKey),
        idbGetCache<EnrichedAttendance[]>(attCacheKey),
      ]);
      setLoadedFromCache(true);
      setRows(buildRowsFromSources(cachedAsg || [], cachedAtt || [], overrideList));
    }
  };

  useEffect(() => {
    void loadDay();
  }, [selectedFactory, date]);

  useEffect(() => {
    if (!selectedFactory || (!dateFrom && !dateTo)) {
      setHistoryRows([]);
      return;
    }
    const params = new URLSearchParams({
      factoryId: selectedFactory,
      shiftId,
    });
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    const cacheKey = `attendance_history:${params.toString()}`;
    apiFetch<{ data: EnrichedAttendance[] }>(`/attendances?${params.toString()}`)
      .then((res) => {
        setHistoryRows(res.data);
        void idbSetCache(cacheKey, res.data);
      })
      .catch(async () => {
        const cached = await idbGetCache<EnrichedAttendance[]>(cacheKey);
        setHistoryRows(cached || []);
      });
  }, [selectedFactory, shiftId, dateFrom, dateTo]);

  useEffect(() => {
    const onSynced = () => {
      void loadDay();
    };
    window.addEventListener('ab:attendance-synced', onSynced);
    return () => window.removeEventListener('ab:attendance-synced', onSynced);
  }, [selectedFactory, date]);

  const visibleRows = shiftId === 'all' ? rows : rows.filter((r) => r.shiftId === shiftId);

  const persistDraftLocally = (nextRows: typeof rows) => {
    if (!selectedFactory || nextRows.length === 0) return;
    setHasLocalDraft(true);
    void saveAttendanceDraft({
      factoryId: selectedFactory,
      date,
      records: nextRows.map((r) => ({
        ...r,
        factoryId: selectedFactory,
        date,
      })),
    });
  };

  const updateRow = (
    employeeId: string,
    patch: Partial<{ status: AttendanceStatus; normalHours: number; overtimeHours: number }>,
  ) => {
    setRows((prev) => {
      const nextRows = prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        const next = { ...r, ...patch };
        if (patch.status === 'absent' || patch.status === 'justified') {
          next.normalHours = 0;
          next.overtimeHours = 0;
        } else if (patch.status === 'present' && r.normalHours === 0) {
          next.normalHours = 8;
        }
        return next;
      });
      persistDraftLocally(nextRows);
      return nextRows;
    });
  };

  const handleMarkAllPresent = () => {
    if (visibleRows.length === 0) return;
    const visibleIds = new Set(visibleRows.map((r) => r.employeeId));
    setRows((prev) => {
      const nextRows = prev.map((r) =>
        visibleIds.has(r.employeeId)
          ? { ...r, status: 'present' as AttendanceStatus, normalHours: r.normalHours || 8 }
          : r,
      );
      persistDraftLocally(nextRows);
      return nextRows;
    });
    showToast(`${visibleRows.length} agent(s) marqués Présents (brouillon IndexedDB mis à jour).`, 'info');
  };

  const handlePrefetchOffline = async () => {
    setPrefetching(true);
    const res = await prefetchOfflineAttendanceData(factories, date);
    setPrefetching(false);
    if (res.cachedFactories > 0) {
      showToast(
        `${res.cachedFactories} site(s) et leurs effectifs préchargés dans IndexedDB pour le mode hors ligne.`,
      );
    } else {
      showToast('Impossible de précharger sans connexion active.', 'error');
    }
  };

  const handleSaveBulk = async () => {
    if (!selectedFactory || visibleRows.length === 0) return;
    setSaving(true);
    const factoryName = factories.find((f) => f.id === selectedFactory)?.name || selectedFactory;
    const records = visibleRows.map((r) => ({
      ...r,
      factoryId: selectedFactory,
      date,
    }));

    // Update local IndexedDB attendance cache immediately so reloads reflect latest changes
    const attCacheKey = `attendances:${selectedFactory}:${date}`;
    await idbSetCache(
      attCacheKey,
      records.map((r) => ({
        id: `local-${r.employeeId}-${r.date}`,
        employeeId: r.employeeId,
        factoryId: r.factoryId,
        shiftId: r.shiftId,
        date: r.date,
        status: r.status,
        checkIn: r.status === 'absent' || r.status === 'justified' ? null : '06:00',
        checkOut: r.status === 'absent' || r.status === 'justified' ? null : '14:00',
        normalHours: r.normalHours,
        overtimeHours: r.overtimeHours,
        validatedBy: null,
        validatedAt: new Date().toISOString(),
        employeeName: r.name,
        employeeMatricule: r.matricule,
      })),
    );

    if (!navigator.onLine || !syncState.online) {
      await enqueueAttendanceBatch({ factoryId: selectedFactory, factoryName, date, records });
      await deleteAttendanceDraft(selectedFactory, date);
      setHasLocalDraft(false);
      showToast(
        `Hors ligne (${syncState.storageEngine}) : pointage du ${date} mis en file d’attente (${visibleRows.length} agents). Synchronisation automatique dès reconnexion.`,
        'info',
      );
      setSaving(false);
      return;
    }

    try {
      await apiFetch('/attendances/bulk', {
        method: 'POST',
        body: JSON.stringify({ records }),
      });
      await removePendingAttendanceBatch(`${selectedFactory}:${date}`);
      await deleteAttendanceDraft(selectedFactory, date);
      setHasLocalDraft(false);
      await markSyncedNow();
      showToast(`Pointage du ${date} enregistré (${visibleRows.length} agents).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isNetworkIssue = !navigator.onLine || err instanceof TypeError || msg.toLowerCase().includes('fetch');
      if (isNetworkIssue) {
        await enqueueAttendanceBatch({ factoryId: selectedFactory, factoryName, date, records });
        await deleteAttendanceDraft(selectedFactory, date);
        setHasLocalDraft(false);
        showToast(
          `Réseau instable : pointage sauvegardé dans ${syncState.storageEngine} (${visibleRows.length} agents) pour synchronisation automatique.`,
          'info',
        );
      } else {
        showToast(msg || 'Erreur pointage', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const currentPendingBatch = syncState.pendingBatches.find(
    (b) => b.factoryId === selectedFactory && b.date === date,
  );

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
    let matched = 0;
    setRows((prev) => {
      const nextRows = prev.map((r) => {
        const hit = json.find((j) => String(j.matricule || j.Matricule || '').trim() === r.matricule);
        if (!hit) return r;
        matched += 1;
        return {
          ...r,
          status: (String(hit.status || 'present') as AttendanceStatus),
          normalHours: Number(hit.normalHours ?? 8),
          overtimeHours: Number(hit.overtimeHours ?? 0),
        };
      });
      persistDraftLocally(nextRows);
      return nextRows;
    });
    showToast(`${matched} ligne(s) importée(s) depuis ${file.name}. Cliquez sur Valider pour sauvegarder.`, 'info');
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Supervision Quotidienne & Offline Sync
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
            Présences & Pointage
          </h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            Saisie quotidienne par usine{selectedShift ? ` · Équipe ${selectedShift.name}` : ''}, brouillon auto-sauvegardé dans {syncState.storageEngine} et synchronisation hors-ligne.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedFactory}
            disabled={factories.length === 1}
            onChange={(e) => {
              const next = e.target.value;
              setSelectedFactory(next);
              if (selectedFactoryId !== 'all') setSelectedFactoryId(next);
            }}
            className="px-3 py-2 text-xs rounded-md border border-zinc-700 bg-[#070B12] text-zinc-100 disabled:opacity-70 focus:outline-none focus:border-orange-500"
          >
            {factories.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 text-xs font-mono rounded-md border border-zinc-700 bg-[#070B12] text-zinc-100 focus:outline-none focus:border-orange-500"
          />
          <button
            type="button"
            onClick={() => void handlePrefetchOffline()}
            disabled={prefetching || !syncState.online}
            title="Télécharger tous les effectifs des sites dans IndexedDB pour travailler sans réseau"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-700 bg-zinc-900 text-zinc-100 text-xs font-semibold hover:border-orange-500 disabled:opacity-50 whitespace-nowrap"
          >
            {prefetching ? (
              <RefreshCw className="w-3.5 h-3.5 text-orange-500 animate-spin" />
            ) : (
              <HardDriveDownload className="w-3.5 h-3.5 text-orange-500" />
            )}
            <span>{prefetching ? 'Préchargement…' : `Cache hors-ligne (${syncState.cachedFactoriesCount || factories.length})`}</span>
          </button>
          <button
            type="button"
            disabled={visibleRows.length === 0}
            onClick={handleMarkAllPresent}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-700 bg-zinc-900 text-zinc-100 text-xs font-semibold hover:border-emerald-500 disabled:opacity-50 whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span>Tous présents</span>
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-700 bg-zinc-900 text-zinc-100 text-xs font-semibold cursor-pointer hover:border-zinc-500 whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            <span>Importer Excel</span>
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImportExcel} />
          </label>
          <button
            type="button"
            disabled={saving || visibleRows.length === 0}
            onClick={handleSaveBulk}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {saving
                ? 'Validation…'
                : syncState.online
                  ? 'Valider le pointage'
                  : 'Enregistrer hors-ligne'}
            </span>
          </button>
        </div>
      </div>

      <AdvancedFiltersPanel periodLabel="Historique pointages" />

      {(loadedFromCache || !syncState.online || hasLocalDraft) && !currentPendingBatch && (
        <div className="ab-cockpit-panel bg-zinc-100 dark:bg-[#0F1722] border border-zinc-200 dark:border-zinc-800/90 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-700 dark:text-zinc-300">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-orange-500 shrink-0" />
            <span>
              {loadedFromCache || !syncState.online
                ? `Mode hors ligne actif (${syncState.storageEngine}) : effectif chargé depuis la base locale pour saisir et mettre en file d’attente sans réseau.`
                : `Brouillon en cours sauvegardé automatiquement dans ${syncState.storageEngine}.`}
            </span>
          </div>
          {hasLocalDraft && (
            <button
              type="button"
              onClick={async () => {
                await deleteAttendanceDraft(selectedFactory, date);
                setHasLocalDraft(false);
                void loadDay();
                showToast('Brouillon local réinitialisé.', 'info');
              }}
              className="text-[11px] font-semibold text-zinc-500 hover:text-red-600"
            >
              Annuler brouillon
            </button>
          )}
        </div>
      )}

      {currentPendingBatch && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-900 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              <strong>{currentPendingBatch.records.length} pointage(s)</strong> stockés dans {syncState.storageEngine} en attente de synchronisation pour le {date}.
              {currentPendingBatch.lastError ? ` (${currentPendingBatch.lastError})` : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await removePendingAttendanceBatch(currentPendingBatch.id);
                showToast('Lot en attente supprimé de IndexedDB.', 'info');
                void loadDay();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Supprimer lot</span>
            </button>
            <button
              type="button"
              disabled={syncState.syncing}
              onClick={() => void syncPendingAttendances()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncState.syncing ? 'animate-spin' : ''}`} />
              <span>Synchroniser maintenant</span>
            </button>
          </div>
        </div>
      )}

      <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-zinc-900 dark:bg-[#080C14] text-zinc-100 text-[11px] uppercase tracking-wider font-mono border-b border-zinc-800">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">Matricule</th>
              <th className="text-start px-4 py-3 font-semibold">Collaborateur</th>
              <th className="text-start px-4 py-3 font-semibold">Équipe</th>
              <th className="text-start px-4 py-3 font-semibold">Statut du jour</th>
              <th className="text-end px-4 py-3 font-semibold">Heures normales</th>
              <th className="text-end px-4 py-3 font-semibold">Heures sup.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                  Aucun collaborateur affecté à cette équipe sur ce site.
                </td>
              </tr>
            ) : (
              visibleRows.map((r) => (
                <tr key={r.employeeId} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                  <td className="px-4 py-2.5 font-mono font-semibold tabular-nums">{r.matricule}</td>
                  <td className="px-4 py-2.5 font-medium">{r.name}</td>
                  <td className="px-4 py-2.5 text-zinc-500">{r.shiftName}</td>
                  <td className="px-4 py-2.5">
                    <div className="inline-flex items-center gap-1 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 rounded-md">
                      {(
                        [
                          { id: 'present', label: 'Présent' },
                          { id: 'late', label: 'Retard' },
                          { id: 'absent', label: 'Absent' },
                          { id: 'justified', label: 'Justifié' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateRow(r.employeeId, { status: opt.id })}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                            r.status === opt.id
                              ? opt.id === 'absent'
                                ? 'bg-red-600 text-white'
                                : opt.id === 'late'
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-[#0B111A] dark:bg-orange-600 text-white'
                              : 'text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-end">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="12"
                      value={r.normalHours}
                      onChange={(e) => updateRow(r.employeeId, { normalHours: Number(e.target.value) })}
                      className="w-16 px-2 py-1 text-end font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]"
                    />
                  </td>
                  <td className="px-4 py-2.5 text-end">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="8"
                      value={r.overtimeHours}
                      onChange={(e) => updateRow(r.employeeId, { overtimeHours: Number(e.target.value) })}
                      className="w-16 px-2 py-1 text-end font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]"
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {(dateFrom || dateTo) && (
        <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800/90 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-sm text-zinc-950 dark:text-white">
              Historique des pointages sur la période ({dateFrom || '…'} → {dateTo || '…'})
            </h2>
            <span className="text-xs font-mono tabular-nums text-zinc-500">
              {historyRows.length} pointage(s)
            </span>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs">
              <thead className="bg-zinc-900 dark:bg-[#080C14] text-zinc-100 text-[11px] uppercase tracking-wider font-mono border-b border-zinc-800 sticky top-0">
                <tr>
                  <th className="text-start px-4 py-2.5 font-semibold">Date</th>
                  <th className="text-start px-4 py-2.5 font-semibold">Collaborateur</th>
                  <th className="text-start px-4 py-2.5 font-semibold">Équipe</th>
                  <th className="text-start px-4 py-2.5 font-semibold">Statut</th>
                  <th className="text-end px-4 py-2.5 font-semibold">H. Norm</th>
                  <th className="text-end px-4 py-2.5 font-semibold">H. Sup</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {historyRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-zinc-500">
                      Aucun pointage enregistré sur cette plage.
                    </td>
                  </tr>
                ) : (
                  historyRows.slice(0, 80).map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-2 font-mono tabular-nums">{h.date}</td>
                      <td className="px-4 py-2">
                        <span className="font-medium">{h.employeeName}</span>{' '}
                        <span className="font-mono text-[11px] text-zinc-500">({h.employeeMatricule})</span>
                      </td>
                      <td className="px-4 py-2 text-zinc-500">{h.shiftName || h.shiftId}</td>
                      <td className="px-4 py-2">
                        <StatusText status={h.status} label={h.status} />
                      </td>
                      <td className="px-4 py-2 text-end font-mono tabular-nums">{h.normalHours} h</td>
                      <td className="px-4 py-2 text-end font-mono tabular-nums">{h.overtimeHours} h</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

interface EnrichedLeave extends LeaveRequest {
  employeeName: string;
  employeeMatricule: string;
  leaveBalanceDays: number;
}

export function LeavesPage() {
  const { user } = useAuth();
  const { selectedFactoryId, selectedFactory, shiftId, selectedShift, dateFrom, dateTo } =
    useFactoryFilter();
  const { showToast } = useToast();
  const { t } = useI18n();
  const [leaves, setLeaves] = useState<EnrichedLeave[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');

  const canReview = user?.role === 'super_admin' || user?.role === 'hr_manager';

  const load = () => {
    const params = new URLSearchParams({
      factoryId: selectedFactoryId,
      shiftId,
      status: statusFilter,
    });
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    apiFetch<{ data: EnrichedLeave[] }>(`/leave-requests?${params.toString()}`).then((res) =>
      setLeaves(res.data),
    );
  };

  useEffect(() => {
    load();
  }, [selectedFactoryId, shiftId, statusFilter, dateFrom, dateTo]);

  const review = async (id: string, status: 'approved' | 'rejected') => {
    await apiFetch(`/leave-requests/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    showToast(status === 'approved' ? 'Congé approuvé et solde mis à jour.' : 'Demande refusée.');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 p-5 sm:p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
          Validation RH & Soldes
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">Congés & Absences</h1>
        <p className="text-xs text-zinc-400 font-mono mt-1">
          {selectedFactory
            ? `Site filtré : ${selectedFactory.name}${selectedShift ? ` · Équipe ${selectedShift.name}` : ''} · Validation RH avec déduction automatique du solde annuel.`
            : `${selectedShift ? `Équipe ${selectedShift.name} · ` : ''}Validation RH avec déduction automatique du solde annuel.`}
        </p>
      </div>

      <AdvancedFiltersPanel
        periodLabel="Période de congé"
        hasExtraActive={statusFilter !== 'all'}
        onResetExtra={() => setStatusFilter('all')}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              Statut de validation
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]"
            >
              <option value="all">Tous les statuts</option>
              <option value="pending">En attente</option>
              <option value="approved">Approuvés</option>
              <option value="rejected">Refusés</option>
            </select>
          </div>
        </div>
      </AdvancedFiltersPanel>

      <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-zinc-900 dark:bg-[#080C14] text-zinc-100 text-[11px] uppercase tracking-wider font-mono border-b border-zinc-800">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">Employé</th>
              <th className="text-start px-4 py-3 font-semibold">Type</th>
              <th className="text-start px-4 py-3 font-semibold">Période</th>
              <th className="text-end px-4 py-3 font-semibold">Jours</th>
              <th className="text-end px-4 py-3 font-semibold">Solde restant</th>
              <th className="text-start px-4 py-3 font-semibold">Motif</th>
              <th className="text-start px-4 py-3 font-semibold">Statut</th>
              {canReview && <th className="text-end px-4 py-3 font-semibold">Validation</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {leaves.length === 0 ? (
              <tr>
                <td colSpan={canReview ? 8 : 7} className="px-4 py-8 text-center text-zinc-500">
                  Aucune demande de congé pour cette sélection.
                </td>
              </tr>
            ) : (
              leaves.map((l) => (
                <tr key={l.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                  <td className="px-4 py-3">
                    <div className="font-semibold">{l.employeeName}</div>
                    <div className="font-mono text-[11px] text-zinc-500">{l.employeeMatricule}</div>
                  </td>
                  <td className="px-4 py-3">{l.type}</td>
                  <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                    {l.startDate} → {l.endDate}
                  </td>
                  <td className="px-4 py-3 text-end font-mono tabular-nums font-bold">{l.daysCount}</td>
                  <td className="px-4 py-3 text-end font-mono tabular-nums">{l.leaveBalanceDays} j</td>
                  <td className="px-4 py-3 max-w-xs truncate">{l.reason}</td>
                  <td className="px-4 py-3">
                    <StatusText status={l.status} label={t(`status.${l.status}`)} />
                  </td>
                  {canReview && (
                    <td className="px-4 py-3 text-end">
                      {l.status === 'pending' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => review(l.id, 'approved')}
                            className="p-1.5 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                            title="Approuver"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => review(l.id, 'rejected')}
                            className="p-1.5 rounded bg-red-600 text-white hover:bg-red-700"
                            title="Refuser"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface EnrichedEval extends Evaluation {
  employeeName: string;
  employeeMatricule: string;
  factoryName: string;
}

export function EvaluationsPage() {
  const { selectedFactoryId, selectedFactory, shiftId, selectedShift, dateFrom, dateTo } =
    useFactoryFilter();
  const { showToast } = useToast();
  const [evals, setEvals] = useState<EnrichedEval[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    employeeId: '',
    factoryId: '',
    period: '2026-12',
    quality: 5,
    productivity: 4,
    punctuality: 5,
    safety: 5,
    attitude: 5,
    comments: '',
  });

  const load = async () => {
    const evalParams = new URLSearchParams({
      factoryId: selectedFactoryId,
      shiftId,
    });
    if (dateFrom) evalParams.set('dateFrom', dateFrom);
    if (dateTo) evalParams.set('dateTo', dateTo);

    const empParams = new URLSearchParams({
      factoryId: selectedFactoryId,
      shiftId,
    });

    const [evRes, empRes, metaRes] = await Promise.all([
      apiFetch<{ data: EnrichedEval[] }>(`/evaluations?${evalParams.toString()}`),
      apiFetch<{ data: Employee[] }>(`/employees?${empParams.toString()}`),
      apiFetch<{ factories: Factory[] }>('/meta'),
    ]);
    setEvals(evRes.data);
    setEmployees(empRes.data);
    setFactories(metaRes.factories);
    const defaultFacId =
      selectedFactoryId !== 'all' ? selectedFactoryId : metaRes.factories[0]?.id || '';
    setForm((p) => ({
      ...p,
      employeeId: empRes.data.some((e) => e.id === p.employeeId)
        ? p.employeeId
        : empRes.data[0]?.id || '',
      factoryId: defaultFacId || p.factoryId,
    }));
  };

  useEffect(() => {
    load();
  }, [selectedFactoryId, shiftId, dateFrom, dateTo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/evaluations', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: form.employeeId,
          factoryId: form.factoryId,
          period: form.period,
          scores: {
            quality: form.quality,
            productivity: form.productivity,
            punctuality: form.punctuality,
            safety: form.safety,
            attitude: form.attitude,
          },
          comments: form.comments,
        }),
      });
      showToast('Évaluation enregistrée.');
      setOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Performance & Qualité Terrain
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">Évaluations</h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            {selectedFactory
              ? `Site filtré : ${selectedFactory.name}${selectedShift ? ` · Équipe ${selectedShift.name}` : ''} · Grille 5 critères (/5).`
              : `${selectedShift ? `Équipe ${selectedShift.name} · ` : ''}Grille 5 critères (/5) notée par le superviseur ou le responsable usine.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle évaluation</span>
        </button>
      </div>

      <AdvancedFiltersPanel periodLabel="Date d'évaluation" />

      <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-zinc-900 dark:bg-[#080C14] text-zinc-100 text-[11px] uppercase tracking-wider font-mono border-b border-zinc-800">
            <tr>
              <th className="text-start px-4 py-3">Employé</th>
              <th className="text-start px-4 py-3">Usine</th>
              <th className="text-start px-4 py-3">Période</th>
              <th className="text-end px-4 py-3">Qualité</th>
              <th className="text-end px-4 py-3">Prod.</th>
              <th className="text-end px-4 py-3">Ponct.</th>
              <th className="text-end px-4 py-3">Sécurité</th>
              <th className="text-end px-4 py-3">Moyenne</th>
              <th className="text-start px-4 py-3">Commentaire</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {evals.map((ev) => (
              <tr key={ev.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                <td className="px-4 py-3">
                  <div className="font-semibold">{ev.employeeName}</div>
                  <div className="font-mono text-[11px] text-zinc-500">{ev.employeeMatricule}</div>
                </td>
                <td className="px-4 py-3">{ev.factoryName}</td>
                <td className="px-4 py-3 font-mono">{ev.period}</td>
                <td className="px-4 py-3 text-end font-mono tabular-nums">{ev.scores.quality}</td>
                <td className="px-4 py-3 text-end font-mono tabular-nums">{ev.scores.productivity}</td>
                <td className="px-4 py-3 text-end font-mono tabular-nums">{ev.scores.punctuality}</td>
                <td className="px-4 py-3 text-end font-mono tabular-nums">{ev.scores.safety}</td>
                <td className="px-4 py-3 text-end font-mono font-bold text-orange-600 tabular-nums">
                  {ev.averageScore.toFixed(1)}/5
                </td>
                <td className="px-4 py-3 max-w-xs truncate">{ev.comments}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-zinc-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSubmit} className="ab-animate-in bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 max-w-md w-full p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="font-display text-lg font-bold">Évaluer un collaborateur</h2>
              <button type="button" onClick={() => setOpen(false)} className="p-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800"><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block font-semibold mb-1">Collaborateur</label>
              <select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]">
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Usine</label>
              <select value={form.factoryId} onChange={(e) => setForm({ ...form, factoryId: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]">
                {factories.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {(['quality', 'productivity', 'punctuality', 'safety', 'attitude'] as const).map((k) => (
                <div key={k}>
                  <label className="block text-[11px] font-semibold mb-1 capitalize">{k.slice(0, 5)}</label>
                  <input type="number" min="1" max="5" value={form[k]} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] text-center font-mono tabular-nums" />
                </div>
              ))}
            </div>
            <div>
              <label className="block font-semibold mb-1">Observations</label>
              <textarea rows={2} value={form.comments} onChange={(e) => setForm({ ...form, comments: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-md border border-zinc-300 dark:border-zinc-700">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white font-semibold">Enregistrer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

interface EnrichedIncident extends Incident {
  employeeName: string | null;
  factoryName: string;
}

export function IncidentsPage() {
  const { user } = useAuth();
  const { selectedFactoryId, selectedFactory, shiftId, selectedShift, dateFrom, dateTo } =
    useFactoryFilter();
  const { showToast } = useToast();
  const [incidents, setIncidents] = useState<EnrichedIncident[]>([]);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    factoryId: '',
    type: 'quality_nc',
    severity: 'medium',
    title: '',
    description: '',
  });

  const canResolve = user?.role === 'super_admin' || user?.role === 'hr_manager' || user?.role === 'supervisor';

  const load = async () => {
    const params = new URLSearchParams({
      factoryId: selectedFactoryId,
      shiftId,
      status: statusFilter,
    });
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);

    const [incRes, metaRes] = await Promise.all([
      apiFetch<{ data: EnrichedIncident[] }>(`/incidents?${params.toString()}`),
      apiFetch<{ factories: Factory[] }>('/meta'),
    ]);
    setIncidents(incRes.data);
    setFactories(metaRes.factories);
    const defaultFacId =
      selectedFactoryId !== 'all' ? selectedFactoryId : metaRes.factories[0]?.id || '';
    if (defaultFacId) {
      setForm((p) => ({ ...p, factoryId: defaultFacId }));
    }
  };

  useEffect(() => {
    load();
  }, [selectedFactoryId, shiftId, statusFilter, dateFrom, dateTo]);

  const createIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/incidents', { method: 'POST', body: JSON.stringify(form) });
    showToast('Signalement enregistré.');
    setOpen(false);
    setForm({ ...form, title: '', description: '' });
    load();
  };

  const resolveIncident = async (id: string) => {
    await apiFetch(`/incidents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'resolved', resolutionNotes: 'Action corrective vérifiée sur ligne.' }),
    });
    showToast('Incident clôturé.');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            HSE & Non-Conformités
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
            Incidents & Signalements
          </h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            {selectedFactory
              ? `Site filtré : ${selectedFactory.name}${selectedShift ? ` · Équipe ${selectedShift.name}` : ''} · Accidents de travail, non-conformités qualité et sécurité.`
              : `${selectedShift ? `Équipe ${selectedShift.name} · ` : ''}Accidents de travail, non-conformités qualité et sécurité.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Signaler un incident</span>
        </button>
      </div>

      <AdvancedFiltersPanel
        periodLabel="Date de l'incident"
        hasExtraActive={statusFilter !== 'all'}
        onResetExtra={() => setStatusFilter('all')}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              Statut de traitement
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]"
            >
              <option value="all">Tous les incidents</option>
              <option value="open">Ouverts</option>
              <option value="resolved">Résolus</option>
            </select>
          </div>
        </div>
      </AdvancedFiltersPanel>

      <div className="space-y-3">
        {incidents.length === 0 && (
          <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-8 rounded-lg border border-zinc-200 dark:border-zinc-800/90 text-center text-xs text-zinc-500">
            Aucun incident déclaré pour cette sélection.
          </div>
        )}
        {incidents.map((inc) => (
          <div key={inc.id} className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-5 rounded-lg border border-zinc-200 dark:border-zinc-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-zinc-500 font-mono">
                <span>{inc.factoryName}</span>
                <span> · </span>
                <span className="tabular-nums">{inc.occurredAt}</span>
                <span> · </span>
                <span>Déclaré par {inc.reportedByName}</span>
              </div>
              <h2 className="font-display font-bold text-sm text-zinc-950 dark:text-white">{inc.title}</h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-300">{inc.description}</p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <StatusText status={inc.status} label={inc.status === 'resolved' ? 'Résolu' : 'Ouvert'} />
              {canResolve && inc.status !== 'resolved' && (
                <button
                  type="button"
                  onClick={() => resolveIncident(inc.id)}
                  className="px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                >
                  Marquer résolu
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-zinc-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={createIncident} className="ab-animate-in bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 max-w-md w-full p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="font-display text-lg font-bold">Nouveau signalement</h2>
              <button type="button" onClick={() => setOpen(false)} className="p-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800"><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block font-semibold mb-1">Usine</label>
              <select value={form.factoryId} onChange={(e) => setForm({ ...form, factoryId: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]">
                {factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Type</label>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]">
                  <option value="quality_nc">Non-conformité qualité</option>
                  <option value="safety_near_miss">Sécurité / Presqu’accident</option>
                  <option value="work_accident">Accident de travail</option>
                  <option value="disciplinary">Disciplinaire</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Gravité</label>
                <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]">
                  <option value="low">Faible</option>
                  <option value="medium">Moyenne</option>
                  <option value="high">Élevée</option>
                  <option value="critical">Critique</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Titre *</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Description *</label>
              <textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-md border border-zinc-300 dark:border-zinc-700">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white font-semibold">Déclarer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

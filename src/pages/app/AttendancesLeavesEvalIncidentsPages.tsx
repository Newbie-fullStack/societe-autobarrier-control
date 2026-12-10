import React, { useEffect, useState } from 'react';
import { Check, Plus, RefreshCw, Save, Upload, WifiOff, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import { apiFetch } from '../../lib/api.ts';
import {
  enqueueAttendanceBatch,
  getPendingBatchFor,
  markSyncedNow,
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
  const { selectedFactoryId, setSelectedFactoryId, shiftId, selectedShift, dateFrom, dateTo } =
    useFactoryFilter();
  const { showToast } = useToast();
  const syncState = useNetworkSync();
  const [factories, setFactories] = useState<Factory[]>([]);
  const [selectedFactory, setSelectedFactory] = useState('');
  const [date, setDate] = useState('2026-12-09');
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
    apiFetch<{ factories: Factory[] }>('/meta').then((res) => {
      setFactories(res.factories);
      if (selectedFactoryId !== 'all') {
        setSelectedFactory(selectedFactoryId);
      } else if (res.factories[0]) {
        setSelectedFactory(res.factories[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (selectedFactoryId !== 'all') {
      setSelectedFactory(selectedFactoryId);
    } else if (!selectedFactory && factories[0]) {
      setSelectedFactory(factories[0].id);
    }
  }, [selectedFactoryId, factories]);

  const loadDay = async () => {
    if (!selectedFactory) return;
    const pendingBatch = getPendingBatchFor(selectedFactory, date);
    try {
      const [asgRes, attRes] = await Promise.all([
        apiFetch<{ data: EnrichedAssignment[] }>(`/assignments?factoryId=${selectedFactory}&status=active`),
        apiFetch<{ data: EnrichedAttendance[] }>(`/attendances?factoryId=${selectedFactory}&date=${date}`),
      ]);

      const attMap = new Map(attRes.data.map((a) => [a.employeeId, a]));
      const pendingMap = new Map((pendingBatch?.records || []).map((r) => [r.employeeId, r]));

      const built = asgRes.data.map((asg) => {
        const queued = pendingMap.get(asg.employeeId);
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
      setRows(built);
    } catch {
      if (pendingBatch) {
        setRows(
          pendingBatch.records.map((r) => ({
            employeeId: r.employeeId,
            matricule: r.matricule,
            name: r.name,
            shiftId: r.shiftId,
            shiftName: r.shiftId,
            status: r.status,
            normalHours: r.normalHours,
            overtimeHours: r.overtimeHours,
          })),
        );
      }
    }
  };

  useEffect(() => {
    loadDay();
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
    apiFetch<{ data: EnrichedAttendance[] }>(`/attendances?${params.toString()}`)
      .then((res) => setHistoryRows(res.data))
      .catch(() => setHistoryRows([]));
  }, [selectedFactory, shiftId, dateFrom, dateTo]);

  useEffect(() => {
    const onSynced = () => {
      void loadDay();
    };
    window.addEventListener('ab:attendance-synced', onSynced);
    return () => window.removeEventListener('ab:attendance-synced', onSynced);
  }, [selectedFactory, date]);

  const visibleRows = shiftId === 'all' ? rows : rows.filter((r) => r.shiftId === shiftId);

  const updateRow = (
    employeeId: string,
    patch: Partial<{ status: AttendanceStatus; normalHours: number; overtimeHours: number }>,
  ) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        const next = { ...r, ...patch };
        if (patch.status === 'absent' || patch.status === 'justified') {
          next.normalHours = 0;
          next.overtimeHours = 0;
        } else if (patch.status === 'present' && r.normalHours === 0) {
          next.normalHours = 8;
        }
        return next;
      }),
    );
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

    if (!navigator.onLine || !syncState.online) {
      enqueueAttendanceBatch({ factoryId: selectedFactory, factoryName, date, records });
      showToast(
        `Hors ligne : pointage du ${date} sauvegardé localement (${visibleRows.length} agents). Synchronisation automatique au retour du réseau.`,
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
      markSyncedNow();
      showToast(`Pointage du ${date} enregistré (${visibleRows.length} agents).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isNetworkIssue = !navigator.onLine || err instanceof TypeError || msg.toLowerCase().includes('fetch');
      if (isNetworkIssue) {
        enqueueAttendanceBatch({ factoryId: selectedFactory, factoryName, date, records });
        showToast(
          `Réseau instable : pointage sauvegardé en local (${visibleRows.length} agents) pour synchronisation automatique.`,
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
    setRows((prev) =>
      prev.map((r) => {
        const hit = json.find((j) => String(j.matricule || j.Matricule || '').trim() === r.matricule);
        if (!hit) return r;
        matched += 1;
        return {
          ...r,
          status: (String(hit.status || 'present') as AttendanceStatus),
          normalHours: Number(hit.normalHours ?? 8),
          overtimeHours: Number(hit.overtimeHours ?? 0),
        };
      }),
    );
    showToast(`${matched} ligne(s) importée(s) depuis ${file.name}. Cliquez sur Valider pour sauvegarder.`, 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">
            Présences & Pointage
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Saisie quotidienne par usine{selectedShift ? ` · Équipe ${selectedShift.name}` : ''}, heures normales, heures supplémentaires et import Excel.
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
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-70"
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
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer hover:bg-slate-50 whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            <span>Importer Excel</span>
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImportExcel} />
          </label>
          <button
            type="button"
            disabled={saving || visibleRows.length === 0}
            onClick={handleSaveBulk}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Validation…' : 'Valider le pointage'}</span>
          </button>
        </div>
      </div>

      <AdvancedFiltersPanel periodLabel="Historique pointages" />

      {currentPendingBatch && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              <strong>{currentPendingBatch.records.length} pointage(s)</strong> en attente de synchronisation pour le {date}.
            </span>
          </div>
          <button
            type="button"
            disabled={syncState.syncing}
            onClick={() => void syncPendingAttendances()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncState.syncing ? 'animate-spin' : ''}`} />
            <span>Synchroniser maintenant</span>
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">Matricule</th>
              <th className="text-start px-4 py-3 font-semibold">Collaborateur</th>
              <th className="text-start px-4 py-3 font-semibold">Équipe</th>
              <th className="text-start px-4 py-3 font-semibold">Statut du jour</th>
              <th className="text-end px-4 py-3 font-semibold">Heures normales</th>
              <th className="text-end px-4 py-3 font-semibold">Heures sup.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Aucun collaborateur affecté à cette équipe sur ce site.
                </td>
              </tr>
            ) : (
              visibleRows.map((r) => (
                <tr key={r.employeeId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-mono font-semibold tabular-nums">{r.matricule}</td>
                  <td className="px-4 py-2.5 font-medium">{r.name}</td>
                  <td className="px-4 py-2.5 text-slate-500">{r.shiftName}</td>
                  <td className="px-4 py-2.5">
                    <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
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
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-[#0F2A44] dark:bg-orange-500 text-white'
                              : 'text-slate-600 dark:text-slate-300'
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
                      className="w-16 px-2 py-1 text-end font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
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
                      className="w-16 px-2 py-1 text-end font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {(dateFrom || dateTo) && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-sm text-[#0F2A44] dark:text-white">
              Historique des pointages sur la période ({dateFrom || '…'} → {dateTo || '…'})
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {historyRows.length} pointage(s)
            </span>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                <tr>
                  <th className="text-start px-4 py-2.5 font-semibold">Date</th>
                  <th className="text-start px-4 py-2.5 font-semibold">Collaborateur</th>
                  <th className="text-start px-4 py-2.5 font-semibold">Équipe</th>
                  <th className="text-start px-4 py-2.5 font-semibold">Statut</th>
                  <th className="text-end px-4 py-2.5 font-semibold">H. Norm</th>
                  <th className="text-end px-4 py-2.5 font-semibold">H. Sup</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {historyRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      Aucun pointage enregistré sur cette plage.
                    </td>
                  </tr>
                ) : (
                  historyRows.slice(0, 80).map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-2 font-mono tabular-nums">{h.date}</td>
                      <td className="px-4 py-2">
                        <span className="font-medium">{h.employeeName}</span>{' '}
                        <span className="font-mono text-[11px] text-slate-500">({h.employeeMatricule})</span>
                      </td>
                      <td className="px-4 py-2 text-slate-500">{h.shiftName || h.shiftId}</td>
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
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Congés & Absences</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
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
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Statut de validation
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="all">Tous les statuts</option>
              <option value="pending">En attente</option>
              <option value="approved">Approuvés</option>
              <option value="rejected">Refusés</option>
            </select>
          </div>
        </div>
      </AdvancedFiltersPanel>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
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
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {leaves.length === 0 ? (
              <tr>
                <td colSpan={canReview ? 8 : 7} className="px-4 py-8 text-center text-slate-500">
                  Aucune demande de congé pour cette sélection.
                </td>
              </tr>
            ) : (
              leaves.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{l.employeeName}</div>
                    <div className="font-mono text-[11px] text-slate-500">{l.employeeMatricule}</div>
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Évaluations</h1>
          <p className="text-xs text-slate-500 mt-1">
            {selectedFactory
              ? `Site filtré : ${selectedFactory.name}${selectedShift ? ` · Équipe ${selectedShift.name}` : ''} · Grille 5 critères (/5).`
              : `${selectedShift ? `Équipe ${selectedShift.name} · ` : ''}Grille 5 critères (/5) notée par le superviseur ou le responsable usine.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle évaluation</span>
        </button>
      </div>

      <AdvancedFiltersPanel periodLabel="Date d'évaluation" />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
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
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {evals.map((ev) => (
              <tr key={ev.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold">{ev.employeeName}</div>
                  <div className="font-mono text-[11px] text-slate-500">{ev.employeeMatricule}</div>
                </td>
                <td className="px-4 py-3">{ev.factoryName}</td>
                <td className="px-4 py-3 font-mono">{ev.period}</td>
                <td className="px-4 py-3 text-end tabular-nums">{ev.scores.quality}</td>
                <td className="px-4 py-3 text-end tabular-nums">{ev.scores.productivity}</td>
                <td className="px-4 py-3 text-end tabular-nums">{ev.scores.punctuality}</td>
                <td className="px-4 py-3 text-end tabular-nums">{ev.scores.safety}</td>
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
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Évaluer un collaborateur</h2>
              <button type="button" onClick={() => setOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block font-semibold mb-1">Collaborateur</label>
              <select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Usine</label>
              <select value={form.factoryId} onChange={(e) => setForm({ ...form, factoryId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                {factories.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {(['quality', 'productivity', 'punctuality', 'safety', 'attitude'] as const).map((k) => (
                <div key={k}>
                  <label className="block text-[11px] font-semibold mb-1 capitalize">{k.slice(0, 5)}</label>
                  <input type="number" min="1" max="5" value={form[k]} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-center tabular-nums" />
                </div>
              ))}
            </div>
            <div>
              <label className="block font-semibold mb-1">Observations</label>
              <textarea rows={2} value={form.comments} onChange={(e) => setForm({ ...form, comments: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-orange-500 text-white font-semibold">Enregistrer</button>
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">
            Incidents & Signalements
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {selectedFactory
              ? `Site filtré : ${selectedFactory.name}${selectedShift ? ` · Équipe ${selectedShift.name}` : ''} · Accidents de travail, non-conformités qualité et sécurité.`
              : `${selectedShift ? `Équipe ${selectedShift.name} · ` : ''}Accidents de travail, non-conformités qualité et sécurité.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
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
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Statut de traitement
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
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
          <div className="bg-white dark:bg-slate-900 p-8 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
            Aucun incident déclaré pour cette sélection.
          </div>
        )}
        {incidents.map((inc) => (
          <div key={inc.id} className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-slate-500">
                <span>{inc.factoryName}</span>
                <span> · </span>
                <span className="font-mono tabular-nums">{inc.occurredAt}</span>
                <span> · </span>
                <span>Déclaré par {inc.reportedByName}</span>
              </div>
              <h2 className="font-display font-bold text-sm text-[#0F2A44] dark:text-white">{inc.title}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">{inc.description}</p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <StatusText status={inc.status} label={inc.status === 'resolved' ? 'Résolu' : 'Ouvert'} />
              {canResolve && inc.status !== 'resolved' && (
                <button
                  type="button"
                  onClick={() => resolveIncident(inc.id)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Marquer résolu
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={createIncident} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Nouveau signalement</h2>
              <button type="button" onClick={() => setOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block font-semibold mb-1">Usine</label>
              <select value={form.factoryId} onChange={(e) => setForm({ ...form, factoryId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                {factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Type</label>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <option value="quality_nc">Non-conformité qualité</option>
                  <option value="safety_near_miss">Sécurité / Presqu’accident</option>
                  <option value="work_accident">Accident de travail</option>
                  <option value="disciplinary">Disciplinaire</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Gravité</label>
                <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <option value="low">Faible</option>
                  <option value="medium">Moyenne</option>
                  <option value="high">Élevée</option>
                  <option value="critical">Critique</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Titre *</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Description *</label>
              <textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-orange-500 text-white font-semibold">Déclarer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

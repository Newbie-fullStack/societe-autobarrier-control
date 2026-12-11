import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, GripVertical, Plus, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { Assignment, Employee, Factory, Position, ProductionLine, Shift } from '../../shared/types.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFactoryFilter } from '../../context/FactoryFilterContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';
import { AdvancedFiltersPanel } from '../../components/app/AdvancedFiltersPanel.tsx';

interface EnrichedAssignment extends Assignment {
  employeeName: string;
  employeeMatricule: string;
  factoryName: string;
  factoryCity: string;
  lineName: string;
  positionTitle: string;
  shiftName: string;
  shiftCode: string;
}

export function AssignmentsPage() {
  const { user } = useAuth();
  const { selectedFactoryId, setSelectedFactoryId, shiftId, dateFrom, dateTo } = useFactoryFilter();
  const { showToast } = useToast();

  const [assignments, setAssignments] = useState<EnrichedAssignment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [lines, setLines] = useState<ProductionLine[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState<EnrichedAssignment | null>(null);

  const [form, setForm] = useState({
    employeeId: '',
    factoryId: '',
    productionLineId: '',
    positionId: 'pos-op-cnc',
    shiftId: 'shift-matin',
    startDate: '2026-12-10',
  });

  const canManage = user?.role === 'super_admin' || user?.role === 'hr_manager';

  const loadData = async () => {
    const params = new URLSearchParams();
    params.set('factoryId', selectedFactoryId);
    if (shiftId !== 'all') params.set('shiftId', shiftId);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);

    const [asgRes, empRes, metaRes] = await Promise.all([
      apiFetch<{ data: EnrichedAssignment[] }>(`/assignments?${params.toString()}`),
      apiFetch<{ data: Employee[] }>('/employees'),
      apiFetch<{ factories: Factory[]; productionLines: ProductionLine[]; positions: Position[]; shifts: Shift[] }>('/meta'),
    ]);
    setAssignments(asgRes.data);
    setEmployees(empRes.data);
    setFactories(metaRes.factories);
    setLines(metaRes.productionLines);
    setPositions(metaRes.positions);
    setShifts(metaRes.shifts);

    const preferredFactory =
      (selectedFactoryId !== 'all' && metaRes.factories.find((f) => f.id === selectedFactoryId)) ||
      metaRes.factories[0];
    if (preferredFactory) {
      const firstLine = metaRes.productionLines.find((l) => l.factoryId === preferredFactory.id);
      setForm((prev) => ({
        ...prev,
        factoryId: prev.factoryId && selectedFactoryId === 'all' ? prev.factoryId : preferredFactory.id,
        productionLineId:
          prev.productionLineId && selectedFactoryId === 'all'
            ? prev.productionLineId
            : firstLine?.id || '',
        shiftId: shiftId !== 'all' ? shiftId : prev.shiftId,
        employeeId: prev.employeeId || empRes.data.find((e) => e.status === 'available')?.id || empRes.data[0]?.id || '',
      }));
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedFactoryId, shiftId, statusFilter, dateFrom, dateTo]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ warning?: string | null }>('/assignments', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showToast(res.warning || 'Affectation enregistrée.', res.warning ? 'info' : 'success');
      setAssignModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Conflit d’affectation', 'error');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    try {
      await apiFetch(`/assignments/${transferTarget.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({
          factoryId: form.factoryId,
          productionLineId: form.productionLineId,
          positionId: form.positionId,
          shiftId: form.shiftId,
          startDate: form.startDate,
        }),
      });
      showToast(`Transfert effectué pour ${transferTarget.employeeName}.`);
      setTransferTarget(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur transfert', 'error');
    }
  };

  const availableLines = lines.filter((l) => l.factoryId === form.factoryId);

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Allocation Lignes & Postes
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">Affectations</h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            Contrôle automatique des conflits (1 affectation active max par employé) et des quotas ligne.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {canManage && (
            <button
              type="button"
              onClick={() => setAssignModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nouvelle affectation</span>
            </button>
          )}
        </div>
      </div>

      <AdvancedFiltersPanel
        periodLabel="Période de mission"
        hasExtraActive={statusFilter !== 'all'}
        onResetExtra={() => setStatusFilter('all')}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={selectedFactoryId}
            disabled={factories.length === 1}
            onChange={(e) => setSelectedFactoryId(e.target.value)}
            className="px-3 py-2 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] disabled:opacity-70"
          >
            {factories.length > 1 && <option value="all">Toutes les usines</option>}
            {factories.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
          >
            <option value="all">Tous les statuts d’affectation</option>
            <option value="active">Actives</option>
            <option value="transferred">Transférées</option>
            <option value="completed">Clôturées</option>
          </select>
        </div>
      </AdvancedFiltersPanel>

      <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-zinc-900 dark:bg-[#0B111A] text-zinc-100 text-[11px] uppercase tracking-wider font-mono border-b border-zinc-800">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">Employé</th>
              <th className="text-start px-4 py-3 font-semibold">Usine & Ligne</th>
              <th className="text-start px-4 py-3 font-semibold">Poste</th>
              <th className="text-start px-4 py-3 font-semibold">Équipe (Shift)</th>
              <th className="text-start px-4 py-3 font-semibold">Période</th>
              <th className="text-start px-4 py-3 font-semibold">Statut</th>
              {canManage && <th className="text-end px-4 py-3 font-semibold">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {assignments.length === 0 ? (
              <tr>
                <td colSpan={canManage ? 7 : 6} className="px-4 py-8 text-center text-zinc-500">
                  Aucune affectation trouvée pour ces critères.
                </td>
              </tr>
            ) : (
              assignments.map((asg) => (
              <tr key={asg.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-zinc-950 dark:text-white">{asg.employeeName}</div>
                  <div className="font-mono text-[11px] text-zinc-500">{asg.employeeMatricule}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium">{asg.factoryName}</div>
                  <div className="text-[11px] text-zinc-500">{asg.lineName}</div>
                </td>
                <td className="px-4 py-3">{asg.positionTitle}</td>
                <td className="px-4 py-3">{asg.shiftName}</td>
                <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                  {asg.startDate} → {asg.endDate || 'Indéterminé'}
                </td>
                <td className="px-4 py-3">
                  <StatusText
                    status={asg.status}
                    label={asg.status === 'active' ? 'Active' : asg.status === 'transferred' ? 'Transférée' : 'Clôturée'}
                  />
                </td>
                {canManage && (
                  <td className="px-4 py-3 text-end">
                    {asg.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => {
                          setTransferTarget(asg);
                          setForm((prev) => ({
                            ...prev,
                            factoryId: asg.factoryId,
                            productionLineId: asg.productionLineId,
                            positionId: asg.positionId,
                            shiftId: asg.shiftId,
                          }));
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>Transférer</span>
                      </button>
                    )}
                  </td>
                )}
              </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Assign or Transfer Modal */}
      {(assignModalOpen || transferTarget) && (
        <div className="fixed inset-0 z-50 bg-zinc-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={transferTarget ? handleTransfer : handleAssign}
            className="bg-white dark:bg-[#111824] rounded-lg border border-zinc-200 dark:border-zinc-800 max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="font-display text-lg font-bold">
                {transferTarget ? `Transférer : ${transferTarget.employeeName}` : 'Nouvelle affectation usine'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setAssignModalOpen(false);
                  setTransferTarget(null);
                }}
                className="p-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {!transferTarget && (
                <div>
                  <label className="block font-semibold mb-1">Employé *</label>
                  <select
                    value={form.employeeId}
                    onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.matricule} — {emp.firstName} {emp.lastName} ({emp.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Usine de destination *</label>
                <select
                  value={form.factoryId}
                  onChange={(e) => {
                    const nextFac = e.target.value;
                    const nextLine = lines.find((l) => l.factoryId === nextFac);
                    setForm({ ...form, factoryId: nextFac, productionLineId: nextLine?.id || '' });
                  }}
                  className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
                >
                  {factories.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.city})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Ligne / Atelier *</label>
                  <select
                    value={form.productionLineId}
                    onChange={(e) => setForm({ ...form, productionLineId: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
                  >
                    {availableLines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Équipe (Shift) *</label>
                  <select
                    value={form.shiftId}
                    onChange={(e) => setForm({ ...form, shiftId: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
                  >
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Poste *</label>
                  <select
                    value={form.positionId}
                    onChange={(e) => setForm({ ...form, positionId: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
                  >
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Date de prise de poste *</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAssignModalOpen(false);
                  setTransferTarget(null);
                }}
                className="px-4 py-2 text-xs font-semibold rounded-md border border-zinc-300 dark:border-zinc-700"
              >
                Annuler
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-md bg-orange-600 hover:bg-orange-700 text-white">
                {transferTarget ? 'Confirmer le transfert' : 'Affecter'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function SchedulesPage() {
  const { user } = useAuth();
  const { selectedFactoryId, setSelectedFactoryId, shiftId, dateFrom, dateTo } = useFactoryFilter();
  const { showToast } = useToast();
  const [factories, setFactories] = useState<Factory[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [assignments, setAssignments] = useState<EnrichedAssignment[]>([]);
  const [selectedFactory, setSelectedFactory] = useState<string>('');
  const [dragId, setDragId] = useState<string | null>(null);

  const canRotate = user?.role === 'super_admin' || user?.role === 'hr_manager' || user?.role === 'supervisor';

  const loadData = async () => {
    const params = new URLSearchParams({ status: 'active' });
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);

    const [metaRes, asgRes] = await Promise.all([
      apiFetch<{ factories: Factory[]; shifts: Shift[] }>('/meta'),
      apiFetch<{ data: EnrichedAssignment[] }>(`/assignments?${params.toString()}`),
    ]);
    setFactories(metaRes.factories);
    setShifts(metaRes.shifts);
    setAssignments(asgRes.data);
    if (selectedFactoryId !== 'all') {
      setSelectedFactory(selectedFactoryId);
    } else if (!selectedFactory && metaRes.factories[0]) {
      setSelectedFactory(metaRes.factories[0].id);
    }
  };

  useEffect(() => {
    loadData();
  }, [dateFrom, dateTo]);

  useEffect(() => {
    if (selectedFactoryId !== 'all') {
      setSelectedFactory(selectedFactoryId);
    } else if (!selectedFactory && factories[0]) {
      setSelectedFactory(factories[0].id);
    }
  }, [selectedFactoryId, factories]);

  const moveToShift = async (assignmentId: string, targetShiftId: string) => {
    if (!canRotate) return;
    try {
      await apiFetch(`/assignments/${assignmentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ shiftId: targetShiftId }),
      });
      showToast('Rotation d’équipe mise à jour.');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur rotation', 'error');
    }
  };

  const factoryAssignments = assignments.filter((a) => a.factoryId === selectedFactory);
  const visibleShifts = shifts.filter((s) => shiftId === 'all' || s.id === shiftId);

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Cadences & Rotations
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
            Planning & Équipes (3×8)
          </h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            Glissez-déposez un collaborateur entre les équipes Matin, Après-midi et Nuit pour planifier les rotations.
          </p>
        </div>

        <select
          value={selectedFactory}
          disabled={factories.length === 1}
          onChange={(e) => {
            const nextId = e.target.value;
            setSelectedFactory(nextId);
            if (selectedFactoryId !== 'all') setSelectedFactoryId(nextId);
          }}
          className="px-3 py-2 text-xs rounded-md border border-zinc-700 bg-zinc-900 text-zinc-100 font-medium disabled:opacity-70"
        >
          {factories.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.city})
            </option>
          ))}
        </select>
      </div>

      <AdvancedFiltersPanel periodLabel="Affectations planifiées" />

      <div className={`grid grid-cols-1 ${shiftId === 'all' ? 'lg:grid-cols-3' : 'lg:grid-cols-1'} gap-5`}>
        {visibleShifts.map((shift) => {
          const shiftWorkers = factoryAssignments.filter((a) => a.shiftId === shift.id);
          return (
            <div
              key={shift.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragId) {
                  moveToShift(dragId, shift.id);
                  setDragId(null);
                }
              }}
              className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 p-4 flex flex-col min-h-[420px]"
            >
              <div className="pb-3 mb-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <div>
                  <h2 className="font-display font-bold text-sm text-zinc-950 dark:text-white">
                    {shift.name}
                  </h2>
                  <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {shift.startTime} – {shift.endTime}
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                  {shiftWorkers.length} agents
                </span>
              </div>

              <div className="space-y-2 flex-1">
                {shiftWorkers.map((w) => (
                  <div
                    key={w.id}
                    draggable={canRotate}
                    onDragStart={() => setDragId(w.id)}
                    className={`p-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#090D14] flex items-center justify-between gap-2 ${
                      canRotate ? 'cursor-grab active:cursor-grabbing hover:border-orange-500' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {canRotate && <GripVertical className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{w.employeeName}</div>
                        <div className="text-[11px] text-zinc-500 font-mono truncate">
                          {w.employeeMatricule} · {w.lineName}
                        </div>
                      </div>
                    </div>
                    {canRotate && (
                      <select
                        value={w.shiftId}
                        onChange={(e) => moveToShift(w.id, e.target.value)}
                        className="text-[11px] font-mono px-1.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111824]"
                        aria-label="Changer d'équipe"
                      >
                        {shifts.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ))}
                {shiftWorkers.length === 0 && (
                  <div className="text-xs text-zinc-400 text-center py-8">
                    Aucun agent planifié sur cette équipe.
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

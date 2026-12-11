import React, { useEffect, useState } from 'react';
import { FileText, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { Employee, Factory, Position } from '../../shared/types.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFactoryFilter } from '../../context/FactoryFilterContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useI18n } from '../../i18n/I18nContext.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';
import { AdvancedFiltersPanel } from '../../components/app/AdvancedFiltersPanel.tsx';

interface EnrichedEmployee extends Employee {
  currentFactoryName: string | null;
  currentFactoryCity: string | null;
  currentShiftName: string | null;
  positionTitle: string;
}

export function EmployeesPage() {
  const { user } = useAuth();
  const {
    selectedFactoryId,
    setSelectedFactoryId,
    selectedFactory,
    shiftId,
    dateFrom,
    dateTo,
  } = useFactoryFilter();
  const { showToast } = useToast();
  const { t } = useI18n();

  const [employees, setEmployees] = useState<EnrichedEmployee[]>([]);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [selected, setSelected] = useState<EnrichedEmployee | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [newEmp, setNewEmp] = useState({
    firstName: '',
    lastName: '',
    cin: '',
    phone: '',
    email: '',
    city: 'Tanger',
    contractType: 'CDD' as 'CDI' | 'CDD' | 'Intérim' | 'ANAPEC',
    positionId: 'pos-op-cnc',
  });

  const canManage = user?.role === 'super_admin' || user?.role === 'hr_manager';

  const loadEmployees = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (selectedFactoryId !== 'all') params.set('factoryId', selectedFactoryId);
      if (shiftId !== 'all') params.set('shiftId', shiftId);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const [empRes, metaRes] = await Promise.all([
        apiFetch<{ data: EnrichedEmployee[] }>(`/employees?${params.toString()}`),
        apiFetch<{ factories: Factory[]; positions: Position[] }>('/meta'),
      ]);
      setEmployees(empRes.data);
      setFactories(metaRes.factories);
      setPositions(metaRes.positions);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEmployees();
  }, [search, statusFilter, categoryFilter, selectedFactoryId, shiftId, dateFrom, dateTo]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/employees', {
        method: 'POST',
        body: JSON.stringify(newEmp),
      });
      showToast('Employé créé avec matricule généré automatiquement.');
      setCreateOpen(false);
      loadEmployees();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur création', 'error');
    }
  };

  const handleArchive = async (emp: EnrichedEmployee) => {
    try {
      await apiFetch(`/employees/${emp.id}`, { method: 'DELETE' });
      showToast(`Dossier ${emp.matricule} archivé.`);
      setSelected(null);
      loadEmployees();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Effectifs & Habilitations
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
            Employés ({employees.length})
          </h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            {selectedFactory
              ? `Périmètre : ${selectedFactory.name} (${selectedFactory.city}) · Données CIN masquées hors RH/Admin.`
              : 'Opérateurs machine et contrôleurs qualité · Données CIN masquées hors RH/Admin.'}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvel employé</span>
          </button>
        )}
      </div>

      {/* Advanced Filters Bar */}
      <AdvancedFiltersPanel
        periodLabel="Activité & embauche"
        hasExtraActive={Boolean(search || statusFilter !== 'all' || categoryFilter !== 'all')}
        onResetExtra={() => {
          setSearch('');
          setStatusFilter('all');
          setCategoryFilter('all');
        }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Matricule, nom, compétence…"
              className="w-full ps-9 pe-3 py-2 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
          >
            <option value="all">Tous les métiers</option>
            <option value="operator">Opérateurs Machine</option>
            <option value="quality_controller">Contrôleurs Qualité</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
          >
            <option value="all">Tous les statuts</option>
            <option value="on_mission">En mission</option>
            <option value="available">Disponible</option>
            <option value="active">Actif</option>
            <option value="suspended">Suspendu</option>
          </select>
          <select
            value={selectedFactoryId}
            disabled={factories.length === 1}
            onChange={(e) => setSelectedFactoryId(e.target.value)}
            className="px-3 py-2 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] disabled:opacity-70"
          >
            {factories.length > 1 && <option value="all">Toutes les usines</option>}
            {factories.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.city})
              </option>
            ))}
          </select>
        </div>
      </AdvancedFiltersPanel>

      {/* Table */}
      <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-zinc-900 dark:bg-[#0B111A] text-zinc-100 text-[11px] uppercase tracking-wider font-mono border-b border-zinc-800">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">Matricule</th>
              <th className="text-start px-4 py-3 font-semibold">Collaborateur</th>
              <th className="text-start px-4 py-3 font-semibold">Poste</th>
              <th className="text-start px-4 py-3 font-semibold">Usine actuelle</th>
              <th className="text-start px-4 py-3 font-semibold">Contrat</th>
              <th className="text-start px-4 py-3 font-semibold">Statut</th>
              <th className="text-end px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-400">
                  Chargement des dossiers…
                </td>
              </tr>
            ) : employees.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                  Aucun employé trouvé pour ces filtres.
                </td>
              </tr>
            ) : (
              employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                  <td className="px-4 py-3 font-mono font-semibold tabular-nums whitespace-nowrap">
                    {emp.matricule}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-zinc-950 dark:text-white">
                      {emp.firstName} {emp.lastName}
                    </div>
                    <div className="text-[11px] text-zinc-500 font-mono">CIN {emp.cin} · {emp.city}</div>
                  </td>
                  <td className="px-4 py-3">{emp.positionTitle}</td>
                  <td className="px-4 py-3">
                    {emp.currentFactoryName ? (
                      <div>
                        <div className="font-medium">{emp.currentFactoryName}</div>
                        <div className="text-[11px] text-zinc-500">{emp.currentShiftName}</div>
                      </div>
                    ) : (
                      <span className="text-zinc-400">Non affecté</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono">{emp.contractType}</td>
                  <td className="px-4 py-3">
                    <StatusText status={emp.status} label={t(`status.${emp.status}`)} />
                  </td>
                  <td className="px-4 py-3 text-end">
                    <button
                      type="button"
                      onClick={() => setSelected(emp)}
                      className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
                    >
                      Fiche complète
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Employee Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-zinc-950/75 flex justify-end">
          <div className="bg-white dark:bg-[#111824] w-full max-w-xl h-full overflow-y-auto p-6 space-y-6 border-s border-zinc-200 dark:border-zinc-800">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <div className="font-mono text-xs text-orange-600 dark:text-orange-400 font-semibold">
                  {selected.matricule}
                </div>
                <h2 className="font-display text-xl font-bold mt-0.5">
                  {selected.firstName} {selected.lastName}
                </h2>
                <div className="text-xs text-zinc-500 mt-1">{selected.positionTitle} · {selected.contractType}</div>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-zinc-500 block">CIN</span>
                <span className="font-mono font-semibold">{selected.cin}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">Téléphone</span>
                <span className="font-mono">{selected.phone}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">Date d’embauche</span>
                <span className="font-mono tabular-nums">{selected.hireDate}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">Solde congés</span>
                <span className="font-mono font-semibold tabular-nums">{selected.leaveBalanceDays} jours</span>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold mb-2">Compétences & Machines maîtrisées</div>
              <div className="text-xs text-zinc-600 dark:text-zinc-300 space-y-1">
                <div><strong>Compétences :</strong> {selected.skills.join(' · ') || 'Standard'}</div>
                <div><strong>Machines :</strong> {selected.machines.join(' · ') || 'Polyvalent'}</div>
                <div><strong>Certifications :</strong> {selected.certifications.join(' · ')}</div>
              </div>
            </div>

            {selected.documents.length > 0 && (
              <div>
                <div className="text-xs font-bold mb-2">Documents RH & Expirations</div>
                <div className="space-y-2">
                  {selected.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between p-3 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-orange-600 shrink-0" />
                        <div>
                          <div className="font-semibold">{doc.label}</div>
                          <div className="text-[11px] text-zinc-500 font-mono">{doc.fileName}</div>
                        </div>
                      </div>
                      {doc.expiresAt && (
                        <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
                          Exp. {doc.expiresAt}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {canManage && (
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleArchive(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-red-200 dark:border-red-900 text-red-600 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Archiver le dossier</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Employee Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-[#111824] rounded-lg border border-zinc-200 dark:border-zinc-800 max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="font-display text-lg font-bold">Nouvel employé (matricule auto)</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Prénom *</label>
                <input required value={newEmp.firstName} onChange={(e) => setNewEmp({ ...newEmp, firstName: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nom *</label>
                <input required value={newEmp.lastName} onChange={(e) => setNewEmp({ ...newEmp, lastName: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">CIN *</label>
                <input required value={newEmp.cin} onChange={(e) => setNewEmp({ ...newEmp, cin: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Téléphone *</label>
                <input required value={newEmp.phone} onChange={(e) => setNewEmp({ ...newEmp, phone: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Email *</label>
                <input required type="email" value={newEmp.email} onChange={(e) => setNewEmp({ ...newEmp, email: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Ville *</label>
                <input required value={newEmp.city} onChange={(e) => setNewEmp({ ...newEmp, city: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Poste *</label>
                <select value={newEmp.positionId} onChange={(e) => setNewEmp({ ...newEmp, positionId: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]">
                  {positions.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Contrat *</label>
                <select value={newEmp.contractType} onChange={(e) => setNewEmp({ ...newEmp, contractType: e.target.value as 'CDI' | 'CDD' | 'Intérim' | 'ANAPEC' })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]">
                  <option value="CDI">CDI</option>
                  <option value="CDD">CDD</option>
                  <option value="Intérim">Intérim</option>
                  <option value="ANAPEC">ANAPEC</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-xs font-semibold rounded-md border border-zinc-300 dark:border-zinc-700">Annuler</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-md bg-orange-600 hover:bg-orange-700 text-white">Créer le dossier</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

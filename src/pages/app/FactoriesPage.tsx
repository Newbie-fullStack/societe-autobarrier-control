import React, { useEffect, useState } from 'react';
import { Building2, MapPin, Plus, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { Factory, Position, ProductionLine } from '../../shared/types.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFactoryFilter } from '../../context/FactoryFilterContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';
import { AdvancedFiltersPanel } from '../../components/app/AdvancedFiltersPanel.tsx';

interface EnrichedFactory extends Factory {
  lines: ProductionLine[];
  activeHeadcount: number;
}

export function FactoriesPage() {
  const { user } = useAuth();
  const { selectedFactoryId, refreshFactories, shiftId, dateFrom, dateTo } = useFactoryFilter();
  const { showToast } = useToast();
  const [factories, setFactories] = useState<EnrichedFactory[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<EnrichedFactory | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [newFac, setNewFac] = useState({
    name: '',
    ice: '',
    sector: 'Automobile',
    city: 'Tanger Free Zone',
    address: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    contractStart: '2026-12-01',
    contractEnd: '2027-12-31',
    contractRef: 'CTR-AB-2026-',
  });

  const [newLineName, setNewLineName] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (shiftId !== 'all') params.set('shiftId', shiftId);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const [facRes, metaRes] = await Promise.all([
        apiFetch<{ data: EnrichedFactory[] }>(`/factories?${params.toString()}`),
        apiFetch<{ positions: Position[] }>('/meta'),
      ]);
      setFactories(facRes.data);
      setPositions(metaRes.positions);
      if (selected) {
        setSelected(facRes.data.find((f) => f.id === selected.id) || null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [shiftId, dateFrom, dateTo]);

  const canManage = user?.role === 'super_admin' || user?.role === 'hr_manager';

  const handleCreateFactory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/factories', {
        method: 'POST',
        body: JSON.stringify(newFac),
      });
      showToast('Usine cliente ajoutée avec succès.');
      setCreateOpen(false);
      await Promise.all([loadData(), refreshFactories()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur création usine', 'error');
    }
  };

  const handleAddLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !newLineName.trim()) return;
    try {
      await apiFetch(`/factories/${selected.id}/lines`, {
        method: 'POST',
        body: JSON.stringify({ name: newLineName.trim(), quotaMorning: 6, quotaAfternoon: 6, quotaNight: 4 }),
      });
      setNewLineName('');
      showToast('Ligne de production ajoutée.');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Réseau Sites Partenaires
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">Usines clientes</h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            Contrats cadres, lignes de production, tarifs horaires et quotas par équipe.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvelle usine</span>
          </button>
        )}
      </div>

      <AdvancedFiltersPanel periodLabel="Affectations actives" />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 rounded-lg bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {(selectedFactoryId === 'all'
            ? factories
            : factories.filter((f) => f.id === selectedFactoryId)
          ).map((fac) => {
            const totalQuota = fac.lines.reduce((s, l) => {
              if (shiftId === 'shift-matin') return s + l.quotaMorning;
              if (shiftId === 'shift-aprem') return s + l.quotaAfternoon;
              if (shiftId === 'shift-nuit') return s + l.quotaNight;
              return s + l.quotaMorning + l.quotaAfternoon + l.quotaNight;
            }, 0);
            const ratio = totalQuota > 0 ? Math.min(100, Math.round((fac.activeHeadcount / totalQuota) * 100)) : 0;
            return (
              <div
                key={fac.id}
                className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                        {fac.sector} · ICE {fac.ice}
                      </div>
                      <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white mt-0.5">
                        {fac.name}
                      </h2>
                    </div>
                    <StatusText status={fac.status} label="Actif" />
                  </div>

                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mb-3">
                    <MapPin className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                    <span>{fac.address}</span>
                  </div>

                  <div className="h-1 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden mb-4">
                    <div
                      className="h-full rounded-full bg-orange-500 transition-all duration-500"
                      style={{ width: `${ratio}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800 text-xs">
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400">Effectif actif</div>
                      <div className="font-mono font-bold text-sm tabular-nums mt-0.5 text-zinc-950 dark:text-white">
                        {fac.activeHeadcount} / {totalQuota}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400">Lignes</div>
                      <div className="font-mono font-bold text-sm tabular-nums mt-0.5 text-zinc-950 dark:text-white">
                        {fac.lines.length}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400">Contrat</div>
                      <div className="font-mono text-xs font-semibold mt-0.5 truncate">{fac.contractRef}</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">Contact : {fac.contactName}</span>
                  <button
                    type="button"
                    onClick={() => setSelected(fac)}
                    className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    Voir lignes & tarifs →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Factory Detail Drawer/Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-zinc-950/75 flex justify-end">
          <div className="bg-white dark:bg-[#111824] w-full max-w-2xl h-full overflow-y-auto p-6 space-y-6 border-s border-zinc-200 dark:border-zinc-800">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <div className="text-xs text-zinc-500 font-mono flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-orange-600" />
                  <span>{selected.city} · ICE {selected.ice}</span>
                </div>
                <h2 className="font-display text-xl font-bold mt-1">{selected.name}</h2>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-zinc-500 block">Responsable usine</span>
                <span className="font-semibold">{selected.contactName} ({selected.contactPhone})</span>
              </div>
              <div>
                <span className="text-zinc-500 block">Validité contrat cadre</span>
                <span className="font-mono tabular-nums">{selected.contractStart} → {selected.contractEnd}</span>
              </div>
            </div>

            {/* Production Lines & Quotas */}
            <div>
              <h3 className="font-display font-bold text-sm mb-3">Lignes de production & Quotas par shift</h3>
              <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-zinc-900 dark:bg-[#0B111A] text-zinc-100 text-[11px] uppercase tracking-wider font-mono">
                    <tr>
                      <th className="text-start px-3 py-2.5">Ligne</th>
                      <th className="text-end px-3 py-2.5">Matin</th>
                      <th className="text-end px-3 py-2.5">Après-midi</th>
                      <th className="text-end px-3 py-2.5">Nuit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {selected.lines.map((line) => (
                      <tr key={line.id}>
                        <td className="px-3 py-2.5 font-medium">{line.name} ({line.code})</td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums">{line.quotaMorning}</td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums">{line.quotaAfternoon}</td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums">{line.quotaNight}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {canManage && (
                <form onSubmit={handleAddLine} className="mt-3 flex gap-2">
                  <input
                    value={newLineName}
                    onChange={(e) => setNewLineName(e.target.value)}
                    placeholder="Nom nouvelle ligne (ex: Ligne Assemblage L3)"
                    className="flex-1 px-3 py-2 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
                  />
                  <button type="submit" className="px-3.5 py-2 rounded-md bg-zinc-900 dark:bg-orange-600 text-white text-xs font-semibold hover:opacity-90">
                    Ajouter ligne
                  </button>
                </form>
              )}
            </div>

            {/* Hourly Rates */}
            <div>
              <h3 className="font-display font-bold text-sm mb-3">Grille tarifaire horaire (MAD HT)</h3>
              <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-zinc-900 dark:bg-[#0B111A] text-zinc-100 text-[11px] uppercase tracking-wider font-mono">
                    <tr>
                      <th className="text-start px-3 py-2.5">Poste</th>
                      <th className="text-end px-3 py-2.5">Tarif normal</th>
                      <th className="text-end px-3 py-2.5">Maj. Heures Sup</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {selected.positionRates.map((rate) => {
                      const pos = positions.find((p) => p.id === rate.positionId);
                      return (
                        <tr key={rate.positionId}>
                          <td className="px-3 py-2.5 font-medium">{pos?.title || rate.positionId}</td>
                          <td className="px-3 py-2.5 text-end font-mono tabular-nums">{rate.hourlyRateMad} MAD/h</td>
                          <td className="px-3 py-2.5 text-end font-mono tabular-nums">×{rate.overtimeMultiplier}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Factory Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateFactory}
            className="bg-white dark:bg-[#111824] rounded-lg border border-zinc-200 dark:border-zinc-800 max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="font-display text-lg font-bold">Ajouter une usine cliente</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Raison sociale *</label>
                <input required value={newFac.name} onChange={(e) => setNewFac({ ...newFac, name: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">ICE (15 chiffres) *</label>
                <input required value={newFac.ice} onChange={(e) => setNewFac({ ...newFac, ice: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Ville / Zone *</label>
                <input required value={newFac.city} onChange={(e) => setNewFac({ ...newFac, city: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Adresse complète *</label>
                <input required value={newFac.address} onChange={(e) => setNewFac({ ...newFac, address: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Contact usine *</label>
                <input required value={newFac.contactName} onChange={(e) => setNewFac({ ...newFac, contactName: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Téléphone *</label>
                <input required value={newFac.contactPhone} onChange={(e) => setNewFac({ ...newFac, contactPhone: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Email contact *</label>
                <input required type="email" value={newFac.contactEmail} onChange={(e) => setNewFac({ ...newFac, contactEmail: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Référence contrat *</label>
                <input required value={newFac.contractRef} onChange={(e) => setNewFac({ ...newFac, contractRef: e.target.value })} className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-xs font-semibold rounded-md border border-zinc-300 dark:border-zinc-700">
                Annuler
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-md bg-orange-600 hover:bg-orange-700 text-white">
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

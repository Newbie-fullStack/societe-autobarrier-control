import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, UserPlus, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { Application, ApplicationStage, JobOffer, StaffRequest } from '../../shared/types.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFactoryFilter } from '../../context/FactoryFilterContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { AdvancedFiltersPanel } from '../../components/app/AdvancedFiltersPanel.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

const STAGES: Array<{ id: ApplicationStage; label: string }> = [
  { id: 'new', label: 'Nouveau' },
  { id: 'screening', label: 'Présélection' },
  { id: 'interview', label: 'Entretien' },
  { id: 'test', label: 'Test pratique' },
  { id: 'accepted', label: 'Accepté' },
  { id: 'rejected', label: 'Refusé' },
];

export function RecruitmentPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'pipeline' | 'offers'>('pipeline');
  const [applications, setApplications] = useState<Application[]>([]);
  const [offers, setOffers] = useState<JobOffer[]>([]);
  const [selectedApp, setSelectedApp] = useState<Application | null>(null);
  const [noteText, setNoteText] = useState('');
  const [offerModal, setOfferModal] = useState(false);
  const [newOffer, setNewOffer] = useState({
    title: '',
    city: 'Tanger Free Zone',
    sector: 'Automobile',
    contractType: 'CDI',
    salaryRange: '4 200 – 5 200 MAD',
    positionsCount: 5,
    description: '',
  });

  const load = async () => {
    const [appRes, offRes] = await Promise.all([
      apiFetch<{ data: Application[] }>('/applications'),
      apiFetch<{ data: JobOffer[] }>('/job-offers'),
    ]);
    setApplications(appRes.data);
    setOffers(offRes.data);
    if (selectedApp) {
      setSelectedApp(appRes.data.find((a) => a.id === selectedApp.id) || null);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const moveStage = async (appId: string, stage: ApplicationStage) => {
    await apiFetch(`/applications/${appId}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage }),
    });
    showToast('Étape mise à jour.');
    load();
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp || !noteText.trim()) return;
    await apiFetch(`/applications/${selectedApp.id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ text: noteText.trim() }),
    });
    setNoteText('');
    load();
  };

  const convertToEmployee = async (app: Application) => {
    try {
      const res = await apiFetch<{ data: { matricule: string } }>(
        `/applications/${app.id}/convert-to-employee`,
        { method: 'POST', body: JSON.stringify({ contractType: 'CDD' }) },
      );
      showToast(`Candidat converti en employé (${res.data.matricule}) !`);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur conversion', 'error');
    }
  };

  const createOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/job-offers', {
      method: 'POST',
      body: JSON.stringify(newOffer),
    });
    showToast('Offre d’emploi publiée sur le site public.');
    setOfferModal(false);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Recrutement</h1>
          <p className="text-xs text-slate-500 mt-1">
            Pipeline Kanban des candidatures reçues depuis le site public et conversion 1-clic en employé.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('pipeline')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                tab === 'pipeline' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Pipeline ({applications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('offers')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                tab === 'offers' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Offres publiées ({offers.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setOfferModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Publier une offre</span>
          </button>
        </div>
      </div>

      {tab === 'pipeline' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {STAGES.map((stage) => {
            const items = applications.filter((a) => a.stage === stage.id);
            return (
              <div
                key={stage.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col min-h-[420px]"
              >
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-display font-bold text-xs">{stage.label}</span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">{items.length}</span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {items.map((app) => (
                    <div
                      key={app.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-2"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedApp(app)}
                        className="text-start w-full"
                      >
                        <div className="font-semibold text-xs hover:text-orange-600">
                          {app.firstName} {app.lastName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{app.targetPosition}</div>
                        <div className="text-[11px] text-slate-400">
                          {app.city} · {app.experienceYears} ans exp.
                        </div>
                      </button>

                      <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-1">
                        <select
                          value={app.stage}
                          onChange={(e) => moveStage(app.id, e.target.value as ApplicationStage)}
                          className="text-[10px] px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          {STAGES.map((s) => (
                            <option key={s.id} value={s.id}>{s.label}</option>
                          ))}
                        </select>
                        {!app.convertedEmployeeId ? (
                          <button
                            type="button"
                            onClick={() => convertToEmployee(app)}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
                            title="Convertir en employé"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>Embaucher</span>
                          </button>
                        ) : (
                          <span className="text-[10px] font-semibold text-emerald-600">Embauché</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-start px-4 py-3">Titre du poste</th>
                <th className="text-start px-4 py-3">Zone</th>
                <th className="text-start px-4 py-3">Contrat</th>
                <th className="text-end px-4 py-3">Postes</th>
                <th className="text-start px-4 py-3">Rémunération</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {offers.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 font-semibold">{o.title}</td>
                  <td className="px-4 py-3">{o.city}</td>
                  <td className="px-4 py-3">{o.contractType}</td>
                  <td className="px-4 py-3 text-end tabular-nums">{o.positionsCount}</td>
                  <td className="px-4 py-3">{o.salaryRange}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Candidate Detail Modal */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-bold">
                  {selectedApp.firstName} {selectedApp.lastName}
                </h2>
                <div className="text-slate-500">
                  {selectedApp.targetPosition} · {selectedApp.city} · CIN {selectedApp.cin}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedApp(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><strong>Email :</strong> {selectedApp.email}</div>
              <div><strong>Tél :</strong> {selectedApp.phone}</div>
              <div><strong>CV :</strong> {selectedApp.cvFileName}</div>
              <div><strong>Expérience :</strong> {selectedApp.experienceYears} ans</div>
            </div>
            <div>
              <div className="font-bold mb-2">Notes d’entretien</div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto mb-2">
                {selectedApp.notes.map((n) => (
                  <div key={n.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                    <div className="font-semibold text-[11px]">{n.authorName}</div>
                    <div>{n.text}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={addNote} className="flex gap-2">
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Ajouter une note d'entretien…"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <button type="submit" className="px-3 py-2 rounded-lg bg-[#0F2A44] text-white font-semibold">
                  Ajouter
                </button>
              </form>
            </div>
            {!selectedApp.convertedEmployeeId && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => convertToEmployee(selectedApp)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 text-white font-semibold"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Convertir en employé</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* New Offer Modal */}
      {offerModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={createOffer} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Publier une offre d’emploi</h2>
              <button type="button" onClick={() => setOfferModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block font-semibold mb-1">Intitulé du poste *</label>
              <input required value={newOffer.title} onChange={(e) => setNewOffer({ ...newOffer, title: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Ville / Zone</label>
                <input required value={newOffer.city} onChange={(e) => setNewOffer({ ...newOffer, city: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Contrat</label>
                <select value={newOffer.contractType} onChange={(e) => setNewOffer({ ...newOffer, contractType: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <option value="CDI">CDI</option>
                  <option value="CDD">CDD</option>
                  <option value="Intérim">Intérim</option>
                  <option value="ANAPEC">ANAPEC</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Description *</label>
              <textarea required rows={3} value={newOffer.description} onChange={(e) => setNewOffer({ ...newOffer, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOfferModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-orange-500 text-white font-semibold">Publier</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function StaffRequestsPage() {
  const { user } = useAuth();
  const { selectedFactoryId, selectedFactory, shiftId, selectedShift, dateFrom, dateTo } =
    useFactoryFilter();
  const { showToast } = useToast();
  const [requests, setRequests] = useState<StaffRequest[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    positionId: 'pos-op-cnc',
    profilesCount: 4,
    startDate: '2026-12-20',
    durationMonths: 6,
    shiftPreference: '2x8 (Matin / Après-midi)',
    notes: '',
  });

  const isHR = user?.role === 'super_admin' || user?.role === 'hr_manager';

  const load = () => {
    const params = new URLSearchParams({
      factoryId: selectedFactoryId,
      shiftId,
    });
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    apiFetch<{ data: StaffRequest[] }>(`/staff-requests?${params.toString()}`).then((res) =>
      setRequests(res.data),
    );
  };

  useEffect(() => {
    load();
  }, [selectedFactoryId, shiftId, dateFrom, dateTo]);

  const updateStatus = async (id: string, status: string) => {
    await apiFetch(`/staff-requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    showToast('Statut de la demande mis à jour.');
    load();
  };

  const createRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/staff-requests', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    showToast('Demande de renfort envoyée au service RH AutoBarrière.');
    setOpen(false);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">
            Demandes de personnel
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {selectedFactory
              ? `Site filtré : ${selectedFactory.name}${selectedShift ? ` · Équipe ${selectedShift.name}` : ''} · Besoins transmis pour ce site.`
              : `${selectedShift ? `Équipe ${selectedShift.name} · ` : ''}Besoins transmis depuis le site public ou directement par les responsables d’usine.`}
          </p>
        </div>
        {user?.role === 'factory_manager' && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvelle demande</span>
          </button>
        )}
      </div>

      <AdvancedFiltersPanel periodLabel="Date de démarrage" />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="text-start px-4 py-3">Entreprise / Usine</th>
              <th className="text-start px-4 py-3">Poste recherché</th>
              <th className="text-end px-4 py-3">Effectif</th>
              <th className="text-start px-4 py-3">Démarrage & Durée</th>
              <th className="text-start px-4 py-3">Shift</th>
              <th className="text-start px-4 py-3">Statut</th>
              {isHR && <th className="text-end px-4 py-3">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {requests.length === 0 ? (
              <tr>
                <td colSpan={isHR ? 7 : 6} className="px-4 py-8 text-center text-slate-500">
                  Aucune demande de personnel pour cette sélection.
                </td>
              </tr>
            ) : (
              requests.map((sr) => (
              <tr key={sr.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold">{sr.companyName}</div>
                  <div className="text-[11px] text-slate-500">{sr.city} · {sr.contactName}</div>
                </td>
                <td className="px-4 py-3">{sr.positionTitle}</td>
                <td className="px-4 py-3 text-end font-mono font-bold tabular-nums">{sr.profilesCount}</td>
                <td className="px-4 py-3 font-mono tabular-nums">{sr.startDate} ({sr.durationMonths} mois)</td>
                <td className="px-4 py-3">{sr.shiftPreference}</td>
                <td className="px-4 py-3">
                  <StatusText
                    status={sr.status}
                    label={
                      sr.status === 'fulfilled'
                        ? 'Pourvue'
                        : sr.status === 'in_progress'
                          ? 'En cours'
                          : 'En attente'
                    }
                  />
                </td>
                {isHR && (
                  <td className="px-4 py-3 text-end space-x-2 whitespace-nowrap">
                    <select
                      value={sr.status}
                      onChange={(e) => updateStatus(sr.id, e.target.value)}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                    >
                      <option value="pending">En attente</option>
                      <option value="in_progress">En cours</option>
                      <option value="fulfilled">Pourvue</option>
                    </select>
                    <Link to="/app/assignments" className="text-orange-600 font-semibold hover:underline">
                      Affecter →
                    </Link>
                  </td>
                )}
              </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={createRequest} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Demander du personnel pour votre usine</h2>
              <button type="button" onClick={() => setOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block font-semibold mb-1">Poste</label>
              <select value={form.positionId} onChange={(e) => setForm({ ...form, positionId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                <option value="pos-op-cnc">Opérateur Machine CNC</option>
                <option value="pos-op-inj">Opérateur Plasturgie / Injection</option>
                <option value="pos-op-cab">Opérateur Câblage Automobile</option>
                <option value="pos-qc-dim">Contrôleur Qualité Dimensionnel</option>
                <option value="pos-qc-vis">Contrôleur Qualité Finale</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Nombre de profils</label>
                <input type="number" min="1" value={form.profilesCount} onChange={(e) => setForm({ ...form, profilesCount: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Démarrage</label>
                <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Commentaires</label>
              <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-orange-500 text-white font-semibold">Envoyer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

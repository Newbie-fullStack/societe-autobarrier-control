import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileUp, MapPin, Search, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { JobOffer, Position } from '../../shared/types.ts';
import { useToast } from '../../context/ToastContext.tsx';

export function JobOffersPage() {
  const [offers, setOffers] = useState<JobOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [cityFilter, setCityFilter] = useState('all');
  const [contractFilter, setContractFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedOffer, setSelectedOffer] = useState<JobOffer | null>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (cityFilter !== 'all') params.set('city', cityFilter);
    if (contractFilter !== 'all') params.set('contractType', contractFilter);
    if (search.trim()) params.set('search', search.trim());
    apiFetch<{ data: JobOffer[] }>(`/public/job-offers?${params.toString()}`)
      .then((res) => setOffers(res.data))
      .finally(() => setLoading(false));
  }, [cityFilter, contractFilter, search]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-orange-600 dark:text-orange-400 mb-2">Recrutement AutoBarrière</div>
          <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">
            Offres d’emploi industrielles
          </h1>
        </div>
        <Link
          to="/postuler"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold whitespace-nowrap"
        >
          <span>Candidature spontanée</span>
          <ArrowRight className="w-4 h-4 rtl:rotate-180" />
        </Link>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Poste, secteur, mot-clé…"
            className="w-full ps-9 pe-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        >
          <option value="all">Toutes les villes</option>
          <option value="Tanger Free Zone">Tanger Free Zone</option>
          <option value="Tanger Med">Tanger Med</option>
          <option value="Kénitra">Kénitra</option>
          <option value="Casablanca">Casablanca</option>
        </select>
        <select
          value={contractFilter}
          onChange={(e) => setContractFilter(e.target.value)}
          className="px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        >
          <option value="all">Tous types de contrat</option>
          <option value="CDI">CDI</option>
          <option value="CDD">CDD</option>
          <option value="Intérim">Intérim</option>
          <option value="ANAPEC">ANAPEC</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : offers.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center">
          <p className="text-slate-600 dark:text-slate-300 mb-4">Aucune offre ne correspond à vos critères actuels.</p>
          <Link to="/postuler" className="text-sm font-semibold text-orange-600 hover:underline">
            Déposer une candidature spontanée →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {offers.map((offer) => (
            <div
              key={offer.id}
              className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  <span>{offer.sector}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{offer.contractType}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">{offer.positionsCount} postes</span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#0F2A44] dark:text-white mb-2">
                  {offer.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 mb-3">
                  {offer.description}
                </p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-orange-500" />
                    {offer.city}
                  </span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{offer.salaryRange}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedOffer(offer)}
                  className="text-sm font-semibold text-[#0F2A44] dark:text-slate-200 hover:underline"
                >
                  Voir les détails
                </button>
                <Link
                  to={`/postuler?offerId=${offer.id}&title=${encodeURIComponent(offer.title)}&city=${encodeURIComponent(offer.city)}`}
                  className="px-4 py-2 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  Postuler
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selectedOffer && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-xl w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {selectedOffer.sector} · {selectedOffer.city} · {selectedOffer.contractType}
                </div>
                <h2 className="font-display text-xl font-bold text-[#0F2A44] dark:text-white">
                  {selectedOffer.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOffer(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{selectedOffer.description}</p>
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">Profil recherché</div>
              <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                {selectedOffer.requirements.map((r) => (
                  <li key={r} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-orange-500 shrink-0" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{selectedOffer.salaryRange}</span>
              <Link
                to={`/postuler?offerId=${selectedOffer.id}&title=${encodeURIComponent(selectedOffer.title)}&city=${encodeURIComponent(selectedOffer.city)}`}
                className="px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
              >
                Postuler à cette offre
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ApplyPage() {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const [positions, setPositions] = useState<Position[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [form, setForm] = useState({
    jobOfferId: searchParams.get('offerId') || '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    cin: '',
    city: searchParams.get('city') || 'Tanger Free Zone',
    targetPosition: searchParams.get('title') || 'Opérateur Machine CNC',
    experienceYears: '1',
    consentLoi0908: false,
    website: '', // honeypot
  });
  const [cvFile, setCvFile] = useState<File | null>(null);

  useEffect(() => {
    apiFetch<{ positions: Position[] }>('/public/bootstrap')
      .then((res) => setPositions(res.positions))
      .catch(() => null);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.consentLoi0908) {
      showToast('Veuillez accepter le traitement de vos données conformément à la loi 09-08.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      if (form.jobOfferId) fd.append('jobOfferId', form.jobOfferId);
      fd.append('firstName', form.firstName);
      fd.append('lastName', form.lastName);
      fd.append('email', form.email);
      fd.append('phone', form.phone);
      fd.append('cin', form.cin);
      fd.append('city', form.city);
      fd.append('targetPosition', form.targetPosition);
      fd.append('experienceYears', form.experienceYears);
      fd.append('consentLoi0908', 'true');
      fd.append('website', form.website);
      if (cvFile) fd.append('cv', cvFile);

      await apiFetch('/public/applications', { method: 'POST', body: fd });
      setSubmitted(true);
      showToast('Votre candidature a été transmise au pôle recrutement AutoBarrière.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur lors de l’envoi', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-4" />
        <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white mb-3">
          Candidature enregistrée avec succès
        </h1>
        <p className="text-slate-600 dark:text-slate-300 mb-8">
          Notre équipe RH examine votre dossier et vous contactera par téléphone pour planifier un entretien et un test pratique.
        </p>
        <Link
          to="/offres"
          className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#0F2A44] text-white text-sm font-semibold"
        >
          Retour aux offres d’emploi
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <div className="mb-8">
        <div className="text-xs font-medium text-orange-600 dark:text-orange-400 mb-2">Espace Candidat</div>
        <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white mb-2">
          {form.jobOfferId ? `Postuler : ${form.targetPosition}` : 'Déposer une candidature'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Rejoignez nos équipes d’opérateurs machine et contrôleurs qualité au Maroc.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800 space-y-5"
      >
        {/* Honeypot anti-spam */}
        <input
          type="text"
          name="website"
          value={form.website}
          onChange={(e) => setForm({ ...form, website: e.target.value })}
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Prénom *</label>
            <input
              required
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Nom *</label>
            <input
              required
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">CIN *</label>
            <input
              required
              placeholder="ex: KB123456"
              value={form.cin}
              onChange={(e) => setForm({ ...form, cin: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Téléphone *</label>
            <input
              required
              placeholder="+212 6..."
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Email *</label>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Poste visé *</label>
            <select
              value={form.targetPosition}
              onChange={(e) => setForm({ ...form, targetPosition: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              {positions.length > 0 ? (
                positions.map((p) => (
                  <option key={p.id} value={p.title}>
                    {p.title}
                  </option>
                ))
              ) : (
                <>
                  <option value="Opérateur Machine CNC">Opérateur Machine CNC</option>
                  <option value="Contrôleur Qualité Dimensionnel">Contrôleur Qualité Dimensionnel</option>
                </>
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Zone souhaitée *</label>
            <select
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="Tanger Free Zone">Tanger Free Zone</option>
              <option value="Tanger Med">Tanger Med</option>
              <option value="Kénitra">Kénitra</option>
              <option value="Casablanca">Casablanca</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Années d’expérience</label>
            <input
              type="number"
              min="0"
              max="40"
              value={form.experienceYears}
              onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">CV (format PDF, max 5 Mo)</label>
          <label className="flex items-center justify-center gap-2 px-4 py-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 cursor-pointer hover:border-orange-500 transition-colors text-sm text-slate-600 dark:text-slate-300">
            <FileUp className="w-4 h-4 text-orange-500" />
            <span>{cvFile ? cvFile.name : 'Choisir un fichier PDF depuis votre appareil'}</span>
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => setCvFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={form.consentLoi0908}
            onChange={(e) => setForm({ ...form, consentLoi0908: e.target.checked })}
            className="mt-0.5 rounded border-slate-300 text-orange-500 focus:ring-orange-500"
          />
          <span>
            Conformément à la loi marocaine 09-08 relative à la protection des personnes physiques à l’égard du traitement des données à caractère personnel, j’accepte que AutoBarrière traite mes informations à des fins de recrutement industriel.
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full sm:w-auto px-6 py-3 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-semibold text-sm transition-colors"
        >
          {submitting ? 'Envoi en cours…' : 'Envoyer ma candidature'}
        </button>
      </form>
    </div>
  );
}

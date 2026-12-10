import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { CompanySettings, Position } from '../../shared/types.ts';
import { useToast } from '../../context/ToastContext.tsx';

const VERIFIED_COMPANY_FALLBACK: CompanySettings = {
  companyName: 'AUTOBARRIER CONTROL',
  legalForm: 'SARL',
  capital: '100 000 DHS',
  ice: '',
  rc: 'Tanger N° 173815',
  address: 'Av. Al Qods, Imcopa Lt 2, N° 11, 3ème Étage, Aouama, Tanger, Maroc',
  city: 'Tanger',
  phone: '+212 660 206 465',
  whatsapp: '+212 660 206 465',
  email: 'contact@autobarrier-ma.com',
  website: 'https://autobarrier-ma.com',
  charikaUrl: 'https://charika.ma/societe-autobarrier-control-1446427',
  activity:
    'Services annexes à la production, logistique, ingénierie, contrôle qualité et assurance qualité (tri industriel, murs qualité, retouche).',
  primaryColor: '#0F2A44',
  accentColor: '#F97316',
  defaultLeaveDaysPerYear: 18,
};

export function EntreprisesPage() {
  const { showToast } = useToast();
  const [positions, setPositions] = useState<Position[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    companyName: '',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    city: 'Tanger Free Zone',
    positionId: 'pos-op-cnc',
    profilesCount: '5',
    startDate: '2026-12-20',
    durationMonths: '6',
    shiftPreference: '2x8 (Matin / Après-midi)',
    notes: '',
    website: '',
  });

  useEffect(() => {
    apiFetch<{ positions: Position[] }>('/public/bootstrap')
      .then((res) => setPositions(res.positions))
      .catch(() => null);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/public/staff-requests', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setSubmitted(true);
      showToast('Demande de personnel enregistrée. Notre équipe vous contactera sous 24h.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur de validation', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-4" />
        <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white mb-3">
          Demande de personnel transmise
        </h1>
        <p className="text-slate-600 dark:text-slate-300">
          Votre besoin ({form.profilesCount} profils sur {form.city}) est désormais visible dans le back-office RH AutoBarrière. Un responsable de zone vous contactera dans les prochaines heures.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <div className="mb-8">
        <div className="text-xs font-medium text-orange-600 dark:text-orange-400 mb-2">Espace Entreprises</div>
        <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white mb-2">
          Demander du personnel industriel
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Décrivez vos besoins en opérateurs machine ou contrôleurs qualité. Réponse qualifiée sous 24 heures ouvrées.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800 space-y-5"
      >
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
            <label className="block text-xs font-semibold mb-1.5">Raison sociale / Usine *</label>
            <input
              required
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              placeholder="ex: Atlas Equipements SARL"
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Zone industrielle / Ville *</label>
            <select
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="Tanger Free Zone">Tanger Free Zone</option>
              <option value="Tanger Med">Tanger Med</option>
              <option value="Kénitra">Kénitra Atlantic Free Zone</option>
              <option value="Casablanca">Casablanca / Nouaceur</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Nom du responsable *</label>
            <input
              required
              value={form.contactName}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Email professionnel *</label>
            <input
              required
              type="email"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Téléphone *</label>
            <input
              required
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1.5">Poste requis *</label>
            <select
              value={form.positionId}
              onChange={(e) => setForm({ ...form, positionId: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              {positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Nombre de profils *</label>
            <input
              required
              type="number"
              min="1"
              max="200"
              value={form.profilesCount}
              onChange={(e) => setForm({ ...form, profilesCount: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Durée (mois)</label>
            <input
              required
              type="number"
              min="1"
              max="60"
              value={form.durationMonths}
              onChange={(e) => setForm({ ...form, durationMonths: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Date de démarrage souhaitée *</label>
            <input
              required
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Régime d’équipes (Shifts)</label>
            <select
              value={form.shiftPreference}
              onChange={(e) => setForm({ ...form, shiftPreference: e.target.value })}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="Équipe Matin (06h-14h)">Équipe Matin (06h-14h)</option>
              <option value="2x8 (Matin / Après-midi)">2x8 (Matin / Après-midi)</option>
              <option value="3x8 rotatif">3x8 rotatif (Matin / Après-midi / Nuit)</option>
              <option value="Équipe Nuit">Équipe Nuit (22h-06h)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Précisions techniques (machines, habilitations, EPI)</label>
          <textarea
            rows={3}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-3 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm transition-colors"
        >
          {submitting ? 'Envoi…' : 'Transmettre la demande de personnel'}
        </button>
      </form>
    </div>
  );
}

export function ContactPage() {
  const { showToast } = useToast();
  const [sent, setSent] = useState(false);
  const [settings, setSettings] = useState<CompanySettings>(VERIFIED_COMPANY_FALLBACK);
  const [form, setForm] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    subject: 'Demande de partenariat usine',
    message: '',
    website: '',
  });

  useEffect(() => {
    apiFetch<{ settings: CompanySettings }>('/public/bootstrap')
      .then((res) => {
        if (res.settings) setSettings(res.settings);
      })
      .catch(() => null);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/public/contact', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setSent(true);
      showToast('Message envoyé à l’équipe AUTOBARRIER CONTROL.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur', 'error');
    }
  };

  const whatsappDigits = (settings.whatsapp || settings.phone || '').replace(/\D/g, '');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
      <div className="lg:col-span-5 space-y-6">
        <div>
          <div className="text-xs font-medium text-orange-600 dark:text-orange-400 mb-2">Contact Direct</div>
          <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white mb-3">
            Échangez avec nos bureaux régionaux
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Nos superviseurs terrain assurent une permanence dans les principales zones franches et parcs industriels du Maroc.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4 text-sm">
          <div className="flex items-start gap-3">
            <MapPin className="w-4 h-4 text-orange-500 mt-1 shrink-0" />
            <div>
              <div className="font-semibold">
                Siège social — {settings.companyName} {settings.legalForm || 'SARL'}
              </div>
              <div className="text-slate-600 dark:text-slate-400">{settings.address}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Phone className="w-4 h-4 text-orange-500 shrink-0" />
            <span className="tabular-nums">{settings.phone}</span>
          </div>
          <div className="flex items-center gap-3">
            <Mail className="w-4 h-4 text-orange-500 shrink-0" />
            <span>{settings.email}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={`https://wa.me/${whatsappDigits || '212660206465'}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Contacter sur WhatsApp Pro</span>
            </a>
            {settings.website && (
              <a
                href={settings.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>autobarrier-ma.com</span>
              </a>
            )}
          </div>
        </div>

        {/* Regional hubs grid */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">Antennes opérationnelles</div>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="font-medium">Tanger Free Zone & Tanger Med</span>
              <span className="text-slate-500 tabular-nums">35.72° N, 5.90° O</span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium">Kénitra Atlantic Free Zone</span>
              <span className="text-slate-500 tabular-nums">34.34° N, 6.48° O</span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium">Casablanca Ain Sebaa</span>
              <span className="text-slate-500 tabular-nums">33.60° N, 7.51° O</span>
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7">
        {sent ? (
          <div className="bg-white dark:bg-slate-900 p-10 rounded-xl border border-slate-200 dark:border-slate-800 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
            <h2 className="font-display text-xl font-bold mb-2">Message envoyé</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">Nous vous répondrons dans les plus brefs délais.</p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4"
          >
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
                <label className="block text-xs font-semibold mb-1.5">Nom complet *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Entreprise</label>
                <input
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <div>
                <label className="block text-xs font-semibold mb-1.5">Téléphone *</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Objet *</label>
              <input
                required
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Message *</label>
              <textarea
                required
                rows={4}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white font-semibold text-sm hover:opacity-90"
            >
              Envoyer le message
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function FaqPage() {
  const items = [
    {
      q: 'Qui est l’employeur légal des opérateurs placés en usine ?',
      a: 'AUTOBARRIER CONTROL SARL est l’employeur légal unique de tous ses opérateurs et contrôleurs qualité. Nous gérons les contrats de travail, la CNSS, l’AMO, la médecine du travail et la paie.',
    },
    {
      q: 'Quel est le délai de déploiement d’une nouvelle équipe ?',
      a: 'Pour les profils opérateurs et contrôleurs qualité sur Tanger, Kénitra et Casablanca, le déploiement intervient sous 48 à 72 heures ouvrées après validation des fiches de poste.',
    },
    {
      q: 'Comment le responsable d’usine suit-il les présences et heures facturées ?',
      a: 'Chaque usine cliente dispose d’un accès dédié au portail AUTOBARRIER CONTROL lui permettant de consulter les effectifs en poste, valider les pointages quotidiens, évaluer les collaborateurs et télécharger le relevé mensuel d’heures en PDF ou Excel.',
    },
    {
      q: 'Comment se déroule la candidature pour devenir opérateur ou contrôleur qualité ?',
      a: 'Il suffit de postuler en ligne avec votre CIN et CV PDF. Les candidats présélectionnés passent un test pratique et sécuritaire dans nos centres avant affectation.',
    },
  ];
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
      <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">Foire aux questions</h1>
      <div className="space-y-4">
        {items.map((item) => (
          <div key={item.q} className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800">
            <h2 className="font-display font-bold text-[#0F2A44] dark:text-white mb-2">{item.q}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LegalPage() {
  const [settings, setSettings] = useState<CompanySettings>(VERIFIED_COMPANY_FALLBACK);

  useEffect(() => {
    apiFetch<{ settings: CompanySettings }>('/public/bootstrap')
      .then((res) => {
        if (res.settings) setSettings(res.settings);
      })
      .catch(() => null);
  }, []);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
      <div>
        <div className="text-xs font-medium text-orange-600 dark:text-orange-400 mb-2">
          Identification légale — Maroc
        </div>
        <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">Mentions légales</h1>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
        <div className="px-6 py-4 flex flex-col sm:flex-row sm:justify-between gap-1">
          <span className="text-slate-500 dark:text-slate-400">Raison sociale</span>
          <span className="font-semibold text-[#0F2A44] dark:text-white">
            {settings.companyName} ({settings.legalForm || 'SARL'})
          </span>
        </div>
        <div className="px-6 py-4 flex flex-col sm:flex-row sm:justify-between gap-1">
          <span className="text-slate-500 dark:text-slate-400">Registre du Commerce (RC)</span>
          <span className="font-mono tabular-nums font-semibold">{settings.rc}</span>
        </div>
        {settings.capital && (
          <div className="px-6 py-4 flex flex-col sm:flex-row sm:justify-between gap-1">
            <span className="text-slate-500 dark:text-slate-400">Capital social</span>
            <span className="font-mono tabular-nums font-semibold">{settings.capital}</span>
          </div>
        )}
        {settings.ice && (
          <div className="px-6 py-4 flex flex-col sm:flex-row sm:justify-between gap-1">
            <span className="text-slate-500 dark:text-slate-400">Identifiant Commun (ICE)</span>
            <span className="font-mono tabular-nums font-semibold">{settings.ice}</span>
          </div>
        )}
        <div className="px-6 py-4 flex flex-col sm:flex-row sm:justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400 shrink-0">Siège social</span>
          <span className="sm:text-end text-slate-700 dark:text-slate-200">{settings.address}</span>
        </div>
        {settings.activity && (
          <div className="px-6 py-4 flex flex-col sm:flex-row sm:justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400 shrink-0">Activité principale</span>
            <span className="sm:text-end text-slate-700 dark:text-slate-200 max-w-md">{settings.activity}</span>
          </div>
        )}
        <div className="px-6 py-4 flex flex-col sm:flex-row sm:justify-between gap-1">
          <span className="text-slate-500 dark:text-slate-400">Contact officiel</span>
          <span className="tabular-nums text-slate-700 dark:text-slate-200">
            {settings.email} · {settings.phone}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs">
        {settings.charikaUrl && (
          <a
            href={settings.charikaUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-orange-600 dark:text-orange-400 hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Consulter la fiche officielle sur Charika.ma</span>
          </a>
        )}
        {settings.website && (
          <a
            href={settings.website}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-[#0F2A44] dark:text-slate-200 hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Site vitrine : autobarrier-ma.com</span>
          </a>
        )}
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
      <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white mb-4">
        Politique de confidentialité (Loi 09-08)
      </h1>
      <p>
        Les données collectées via la plateforme AUTOBARRIER CONTROL SARL (identité, CIN, coordonnées, CV, dossiers médicaux d’aptitude et relevés de présence) sont traitées exclusivement pour la gestion du recrutement, l’exécution des contrats de travail et le suivi des affectations en usine.
      </p>
      <p>
        Conformément à la loi marocaine n° 09-08 relative à la protection des personnes physiques à l’égard du traitement des données à caractère personnel, vous disposez d’un droit d’accès, de rectification et d’opposition en écrivant à <span className="font-semibold">contact@autobarrier-ma.com</span>.
      </p>
      <p>
        L’accès aux données sensibles (CIN, téléphone personnel, documents contractuels) est strictement restreint aux rôles autorisés (Direction RH et Administrateurs) et cloisonné par usine.
      </p>
    </div>
  );
}

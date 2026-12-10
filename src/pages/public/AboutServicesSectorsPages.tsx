import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Cpu, ExternalLink, Factory, Shield, Wrench } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { CmsPage, CompanySettings } from '../../shared/types.ts';
import { useI18n } from '../../i18n/I18nContext.tsx';
import { SafeImage } from '../../components/ui/SafeImage.tsx';

export function AboutPage() {
  const { lang } = useI18n();
  const [aboutCms, setAboutCms] = useState<CmsPage | null>(null);
  const [settings, setSettings] = useState<CompanySettings | null>(null);

  useEffect(() => {
    apiFetch<{ cmsPages: CmsPage[]; settings?: CompanySettings }>('/public/bootstrap')
      .then((res) => {
        setAboutCms(res.cmsPages.find((p) => p.slug === 'about') || null);
        if (res.settings) setSettings(res.settings);
      })
      .catch(() => null);
  }, []);

  const title =
    lang === 'ar'
      ? aboutCms?.heroTitleAr
      : lang === 'en'
        ? aboutCms?.heroTitleEn
        : aboutCms?.heroTitleFr;
  const sub =
    lang === 'ar'
      ? aboutCms?.heroSubtitleAr
      : lang === 'en'
        ? aboutCms?.heroSubtitleEn
        : aboutCms?.heroSubtitleFr;
  const body =
    lang === 'ar' ? aboutCms?.bodyAr : lang === 'en' ? aboutCms?.bodyEn : aboutCms?.bodyFr;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6">
          <div className="text-xs font-medium text-orange-600 dark:text-orange-400 mb-3">
            À propos d’AutoBarrière
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2A44] dark:text-white [text-wrap:balance] mb-5">
            {title || '12 ans d’expertise au cœur de l’industrie marocaine.'}
          </h1>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
            {sub ||
              'Née à Tanger pour répondre aux exigences de précision des chaînes de production export, AutoBarrière allie rigueur RH et présence terrain permanente.'}
          </p>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            {body}
          </p>
        </div>
        <div className="lg:col-span-6">
          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-80 sm:h-96">
            <SafeImage
              src="/src/assets/images/about_industrial_team_1796883000699.jpg"
              alt="Équipe de supervision industrielle AutoBarrière"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8 border-t border-slate-200 dark:border-slate-800">
        {[
          {
            title: 'Sécurité Zéro Accident',
            desc: 'Chaque collaborateur bénéficie d’une visite médicale d’aptitude, d’EPI conformes et d’un briefing sécurité spécifique au site.',
          },
          {
            title: 'Qualité Certifiée',
            desc: 'Suivi mensuel des performances sur 5 critères (qualité, productivité, ponctualité, sécurité, posture) partagé avec le responsable usine.',
          },
          {
            title: 'Fiabilité des Relèves',
            desc: 'Supervision de terrain dédiée par zone industrielle et vivier permanent pour couvrir les pics saisonniers et absences imprévues.',
          },
        ].map((v) => (
          <div
            key={v.title}
            className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800"
          >
            <h2 className="font-display text-lg font-bold text-[#0F2A44] dark:text-white mb-2">{v.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{v.desc}</p>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F2A44] dark:text-white">
              Identification juridique & immatriculation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Données officielles du Registre du Commerce — Tribunal de Tanger
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <a
              href={settings?.charikaUrl || 'https://charika.ma/societe-autobarrier-control-1446427'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-orange-600 dark:text-orange-400 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Fiche Charika.ma</span>
            </a>
            <a
              href={settings?.website || 'https://autobarrier-ma.com'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#0F2A44] dark:text-slate-200 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>autobarrier-ma.com</span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Raison sociale</div>
            <div className="font-semibold text-[#0F2A44] dark:text-white mt-1">
              {settings?.companyName || 'AUTOBARRIER CONTROL'} ({settings?.legalForm || 'SARL'})
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Registre du Commerce</div>
            <div className="font-mono tabular-nums font-semibold mt-1">
              {settings?.rc || 'Tanger N° 173815'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Capital social</div>
            <div className="font-mono tabular-nums font-semibold mt-1">
              {settings?.capital || '100 000 DHS'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Siège social</div>
            <div className="text-slate-700 dark:text-slate-200 mt-1 text-xs leading-relaxed">
              {settings?.address || 'Av. Al Qods, Imcopa Lt 2, N° 11, 3ème Étage, Aouama, Tanger, Maroc'}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-800 dark:text-slate-100">Objet social : </span>
          {settings?.activity ||
            'Tous les services annexes à la production, la logistique, l’ingénierie, le contrôle de qualité et l’assurance qualité (tri industriel, murs qualité, retouche pour l’automobile et l’aéronautique).'}
        </div>
      </div>

      <div>
        <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white mb-6">
          Direction & Encadrement
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {[
            { name: 'Hassan Benali', role: 'Directeur Général', city: 'Tanger — Siège' },
            { name: 'Salma El Ouazzani', role: 'Directrice des Ressources Humaines', city: 'Tanger & Kénitra' },
            { name: 'Mohamed Idrissi', role: 'Responsable Opérations Terrain', city: 'Tanger Free Zone & Tanger Med' },
          ].map((m) => (
            <div
              key={m.name}
              className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <div className="font-display font-bold text-[#0F2A44] dark:text-white">{m.name}</div>
              <div className="text-sm text-orange-600 dark:text-orange-400 mt-1">{m.role}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">{m.city}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ServicesPage() {
  const services = [
    {
      num: '01',
      title: 'Mise à disposition d’opérateurs machine',
      desc: 'Opérateurs qualifiés pour centres d’usinage CNC, presses à injection plastique, presses d’emboutissage, sertissage et lignes d’assemblage automobile.',
      bullets: ['Intégration rapide en 2x8 et 3x8', 'Contrats CDI, CDD ou intérim conformes au Code du Travail marocain', 'Gestion complète de la paie, CNSS et AMO'],
    },
    {
      num: '02',
      title: 'Contrôleurs qualité & tri industriel',
      desc: 'Techniciens habilités au contrôle dimensionnel, contrôle visuel AQL, essais électriques de continuité et gestion des bacs rouges.',
      bullets: ['Maîtrise micromètre, pied à coulisse, MMT', 'Rédaction des fiches de non-conformité', 'Traçabilité des lots libérés'],
    },
    {
      num: '03',
      title: 'Recrutement ciblé & école de dextérité',
      desc: 'Tests pratiques sur bancs simulés, vérification des aptitudes visuelles et sensibilisation IATF 16949 / ISO 9001 avant prise de poste.',
      bullets: ['Vivier actif de candidats qualifiés sur Tanger, Kénitra et Casablanca', 'Tests techniques supervisés par nos chefs d’équipe'],
    },
    {
      num: '04',
      title: 'Pilotage de projets de staffing complets',
      desc: 'Déploiement d’îlots complets (10 à 100 collaborateurs) avec chef d’équipe AutoBarrière dédié sur site client et relevés d’heures consolidés.',
      bullets: ['Portail client dédié avec visibilité temps réel', 'Facturation mensuelle transparente aux heures validées'],
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
      <div className="max-w-3xl">
        <div className="text-xs font-medium text-orange-600 dark:text-orange-400 mb-2">Nos Services</div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2A44] dark:text-white [text-wrap:balance] mb-4">
          Externalisation industrielle maîtrisée de bout en bout.
        </h1>
        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
          AutoBarrière reste l’employeur légal et assure l’encadrement RH, pendant que vos équipes de production pilotent vos objectifs industriels.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {services.map((s) => (
          <div
            key={s.num}
            className="bg-white dark:bg-slate-900 p-7 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between"
          >
            <div>
              <span className="font-mono text-xs font-semibold text-orange-600 dark:text-orange-400">
                {s.num}
              </span>
              <h2 className="font-display text-xl font-bold text-[#0F2A44] dark:text-white mt-2 mb-3">
                {s.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">{s.desc}</p>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                {s.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-orange-500 mt-0.5 shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-[#0F2A44] text-white rounded-xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <h2 className="font-display text-xl font-bold">Planifier un besoin d’effectif</h2>
          <p className="text-sm text-slate-300 mt-1">Recevez une proposition de profils et un tarif horaire adapté à votre usine.</p>
        </div>
        <Link
          to="/entreprises"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold whitespace-nowrap"
        >
          <span>Demander du personnel</span>
          <ArrowRight className="w-4 h-4 rtl:rotate-180" />
        </Link>
      </div>
    </div>
  );
}

export function SectorsPage() {
  const sectors = [
    {
      icon: Factory,
      title: 'Automobile & Équipementiers Rang 1 / Rang 2',
      zones: 'Tanger Free Zone · Tanger Automotive City · Kénitra Atlantic Free Zone',
      roles: 'Opérateurs montage, conducteurs lignes automatisées, contrôleurs qualité finale, trieurs AQL.',
    },
    {
      icon: Cpu,
      title: 'Câblage & Faisceaux Électriques',
      zones: 'Kénitra · Tanger · Tétouan',
      roles: 'Opérateurs coupe/sertissage Komax, assemblage sur planche, contrôleurs continuité sur banc TSK.',
    },
    {
      icon: Shield,
      title: 'Plasturgie Technique & Injection',
      zones: 'Casablanca Ain Sebaa · Nouaceur · Tanger',
      roles: 'Conducteurs presses à injection, ébavureurs, contrôleurs aspect & dimensionnel.',
    },
    {
      icon: Wrench,
      title: 'Métallurgie, Usinage CNC & Sous-traitance Mécanique',
      zones: 'Tanger Med · Casablanca · Berrechid',
      roles: 'Opérateurs tours et centres CNC 3/5 axes, métrologues MMT, soudeurs et maintenanciers N1.',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div className="max-w-3xl">
        <div className="text-xs font-medium text-orange-600 dark:text-orange-400 mb-2">Secteurs d’intervention</div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2A44] dark:text-white [text-wrap:balance] mb-4">
          Une expertise ancrée dans les bassins industriels du Royaume.
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {sectors.map((s) => (
          <div
            key={s.title}
            className="bg-white dark:bg-slate-900 p-7 rounded-xl border border-slate-200 dark:border-slate-800"
          >
            <s.icon className="w-6 h-6 text-orange-500 mb-4" />
            <h2 className="font-display text-xl font-bold text-[#0F2A44] dark:text-white mb-2">{s.title}</h2>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">{s.zones}</div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{s.roles}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useI18n } from '../../i18n/I18nContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import type { CmsPage, Partner, Testimonial } from '../../shared/types.ts';
import { SafeImage } from '../../components/ui/SafeImage.tsx';

interface BootstrapData {
  cmsPages: CmsPage[];
  partners: Partner[];
  testimonials: Testimonial[];
  stats: {
    employeesPlaced: number;
    partnerFactories: number;
    yearsExperience: number;
    retentionRate: number;
  };
}

function AnimatedNumber({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const duration = 650;
    let raf = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(target * eased * 10) / 10);
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  return (
    <span className="tabular-nums">
      {Number.isInteger(target) ? Math.round(val) : val.toFixed(1)}
      {suffix}
    </span>
  );
}

interface ProcessStepItem {
  num: string;
  timing: string;
  title: string;
  desc: string;
  deliverable: string;
  guarantee: string;
}

const CLIENT_STEPS: ProcessStepItem[] = [
  {
    num: '01',
    timing: 'Jour 0',
    title: 'Audit de poste et quotas',
    desc: 'Définition des fiches techniques, habilitations machines, tarifs horaires et volumes par shift (Matin, Après-midi, Nuit).',
    deliverable: 'Cahier des charges poste et grille tarifaire MAD HT',
    guarantee: 'Chiffrage transparent transmis sous 4 heures ouvrées',
  },
  {
    num: '02',
    timing: 'Sous 24 h',
    title: 'Sélection et tests pratiques',
    desc: 'Vérification CIN, aptitude médicale, tests de dextérité ou métrologie et validation sécuritaire avant l’entrée sur site.',
    deliverable: 'Dossiers candidats qualifiés et habilités EPI',
    guarantee: '100 % des profils évalués en atelier avant affectation',
  },
  {
    num: '03',
    timing: 'Sous 48 h',
    title: 'Affectation et supervision',
    desc: 'Nos chefs d’équipe AutoBarrière encadrent la prise de poste, le pointage quotidien et les rotations sur vos lignes.',
    deliverable: 'Prise de poste 2x8 ou 3x8 encadrée sur ligne',
    guarantee: 'Remplacement garanti sous 24 heures en cas d’absence',
  },
  {
    num: '04',
    timing: 'En continu',
    title: 'Reporting et facturation claire',
    desc: 'Accès temps réel via votre portail usine aux présences, évaluations et relevés mensuels d’heures certifiés.',
    deliverable: 'Portail client, fiches FOR-INS-004 et relevés PDF / Excel',
    guarantee: 'Zéro écart entre heures pointées et facturation mensuelle',
  },
];

const CANDIDATE_STEPS: ProcessStepItem[] = [
  {
    num: '01',
    timing: '3 minutes',
    title: 'Candidature directe sans frais',
    desc: 'Déposez votre dossier en ligne ou en agence à Tanger, Kénitra ou Casablanca, sans aucun frais ni intermédiaire.',
    deliverable: 'Enregistrement immédiat dans notre vivier actif',
    guarantee: 'Recrutement 100 % gratuit, aucun frais de dossier',
  },
  {
    num: '02',
    timing: 'Sous 48 h',
    title: 'Évaluation pratique en atelier',
    desc: 'Passez des tests concrets adaptés à votre métier : conduite CNC, contrôle qualité AQL, câblage ou injection plastique.',
    deliverable: 'Validation de vos compétences techniques sur poste réel',
    guarantee: 'Retour rapide et transparent après entretien technique',
  },
  {
    num: '03',
    timing: 'Jour 1',
    title: 'Intégration et formation sécurité',
    desc: 'Bénéficiez d’une prise en main encadrée sur site, du port complet des EPI et des consignes qualité IATF 16949.',
    deliverable: 'Dotation EPI complète et binômage sur ligne',
    guarantee: 'Accompagnement terrain par nos chefs d’équipe',
  },
  {
    num: '04',
    timing: 'Continu',
    title: 'Contrat déclaré et évolution',
    desc: 'Accédez à votre couverture CNSS dès le premier jour, à votre Espace Employé numérique et aux promotions chef d’équipe.',
    deliverable: 'Contrat légal, CNSS et accès Espace Salarié mobile',
    guarantee: 'Paie ponctuelle et parcours évolutif vers l’encadrement',
  },
];

interface IndustrialPole {
  id: string;
  code: string;
  name: string;
  zone: string;
  cityKey: string;
  operatorsCount: number;
  countLabel: string;
  sharePercent: number;
  cadence: string;
  standard: string;
  summary: string;
  specialties: string[];
}

const INDUSTRIAL_POLES: IndustrialPole[] = [
  {
    id: 'pole-auto',
    code: 'Pôle 01',
    name: 'Automobile et Équipementiers',
    zone: 'Tanger Free Zone / Tanger Med',
    cityKey: 'Tanger',
    operatorsCount: 32,
    countLabel: '32 opérateurs et contrôleurs',
    sharePercent: 40,
    cadence: '3x8 continu (Matin, Après-midi, Nuit)',
    standard: 'IATF 16949 / Tri AQL 0.65',
    summary:
      'Équipes dédiées aux lignes d’assemblage rang 1, au mur qualité entrant et au contrôle dimensionnel haute cadence.',
    specialties: [
      'Montage sous-ensembles et contrôle couple de serrage',
      'Tri de lots et suivi numérique FOR-INS-004',
      'Chef d’équipe AutoBarrière présent sur chaque relève',
    ],
  },
  {
    id: 'pole-cablage',
    code: 'Pôle 02',
    name: 'Câblage et Faisceaux',
    zone: 'Kénitra Atlantic Free Zone',
    cityKey: 'Kénitra',
    operatorsCount: 24,
    countLabel: '24 opérateurs et contrôleurs',
    sharePercent: 30,
    cadence: '2x8 et 3x8 modulable',
    standard: 'IPC-A-620 / Contrôle continuité',
    summary:
      'Opérateurs formés au sertissage, à l’enrubannage sur planche, aux tests électriques et à l’inspection visuelle finale.',
    specialties: [
      'Sertissage de précision et insertion connecteurs',
      'Contrôle 100 % sur bancs de test électrique',
      'Renforts rapides lors des montées en cadence',
    ],
  },
  {
    id: 'pole-plasturgie',
    code: 'Pôle 03',
    name: 'Plasturgie Technique',
    zone: 'Casablanca / Ain Sebaa',
    cityKey: 'Casablanca',
    operatorsCount: 14,
    countLabel: '14 opérateurs injection',
    sharePercent: 18,
    cadence: '3x8 continu 6j/7',
    standard: 'ISO 9001 / Contrôle aspect',
    summary:
      'Conduite de presses à injecter multi-tonnages, ébavurage, contrôle aspect surface et conditionnement conforme client.',
    specialties: [
      'Surveillance cycles presses et changement bacs',
      'Détection défauts aspect, retassures et bavures',
      'Traçabilité complète des lots par numéro de moule',
    ],
  },
  {
    id: 'pole-cnc',
    code: 'Pôle 04',
    name: 'Métallurgie et Usinage CNC',
    zone: 'Tanger Automotive City',
    cityKey: 'Tanger',
    operatorsCount: 10,
    countLabel: '10 usineurs et métrologues',
    sharePercent: 12,
    cadence: '2x8 journée et nuit',
    standard: 'Tolérances ISO 2768-m',
    summary:
      'Régleurs et opérateurs qualifiés sur centres d’usinage 3 à 5 axes, tournage de précision et contrôle tridimensionnel.',
    specialties: [
      'Usinage CNC, suivi d’usure plaquettes et alésage',
      'Métrologie pied à coulisse, micromètre et jauge',
      'Rédaction des relevés SPC et rapports de conformité',
    ],
  },
];

export function HomePage() {
  const { t, lang, setLang } = useI18n();
  const [data, setData] = useState<BootstrapData | null>(null);
  const [processAudience, setProcessAudience] = useState<'client' | 'candidate'>('client');
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [selectedPoleId, setSelectedPoleId] = useState<string>(INDUSTRIAL_POLES[0].id);

  useEffect(() => {
    apiFetch<BootstrapData>('/public/bootstrap')
      .then(setData)
      .catch(() => null);
  }, []);

  const homeCms = data?.cmsPages.find((p) => p.slug === 'home');
  const heroTitle =
    lang === 'ar'
      ? homeCms?.heroTitleAr
      : lang === 'en'
        ? homeCms?.heroTitleEn
        : homeCms?.heroTitleFr;
  const heroSub =
    lang === 'ar'
      ? homeCms?.heroSubtitleAr
      : lang === 'en'
        ? homeCms?.heroSubtitleEn
        : homeCms?.heroSubtitleFr;

  const stats = data?.stats || {
    employeesPlaced: 500,
    partnerFactories: 18,
    yearsExperience: 12,
    retentionRate: 97.4,
  };

  const activeSteps = processAudience === 'client' ? CLIENT_STEPS : CANDIDATE_STEPS;
  const activeStep = activeSteps[activeStepIndex] || activeSteps[0];
  const selectedPole =
    INDUSTRIAL_POLES.find((p) => p.id === selectedPoleId) || INDUSTRIAL_POLES[0];

  return (
    <div className="bg-[#F2F4F7] dark:bg-[#090D14] text-zinc-900 dark:text-zinc-100">
      {/* HERO OBSIDIAN ARCHITECTURAL SPLIT */}
      <section className="bg-[#0B111A] text-white border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
          {/* Unboxed context line + inline language switcher */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-10 border-b border-zinc-800 text-xs text-zinc-400">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>{t('hero.kicker')}</span>
              <span className="text-zinc-600" aria-hidden="true">/</span>
              <span>Standards IATF 16949 et ISO 9001</span>
            </div>
            <div className="flex items-center gap-4">
              {(['fr', 'ar', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                    lang === code
                      ? 'text-white border-b border-orange-500'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {code === 'fr' ? 'Français' : code === 'ar' ? 'العربية' : 'English'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div>
                <h1 className="font-display text-[clamp(2.2rem,3.8vw,3.45rem)] font-bold leading-[1.08] tracking-tight text-white [text-wrap:balance] mb-6">
                  {heroTitle ||
                    'La main-d’œuvre industrielle qualifiée, opérationnelle sur vos lignes dès le premier jour.'}
                </h1>
                <p className="text-base sm:text-lg text-zinc-300 leading-relaxed max-w-xl mb-8">
                  {heroSub ||
                    'AutoBarrière recrute, forme et supervise vos opérateurs machine et contrôleurs qualité dans les pôles industriels du Maroc : Tanger, Kénitra et Casablanca.'}
                </p>

                <div className="flex flex-wrap items-center gap-4 mb-5">
                  <Link
                    to="/entreprises"
                    className="inline-flex items-center justify-center px-6 py-3.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    {t('hero.ctaStaff')}
                  </Link>
                  <Link
                    to="/postuler"
                    className="inline-flex items-center justify-center px-6 py-3.5 rounded-lg border border-zinc-700 hover:border-zinc-500 bg-zinc-900/60 hover:bg-zinc-900 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    {t('hero.ctaApply')}
                  </Link>
                </div>

                <div className="text-xs text-zinc-400">
                  <span>Déjà salarié ou chef d’équipe AutoBarrière ? </span>
                  <Link
                    to="/connexion"
                    className="text-orange-400 hover:text-orange-300 font-semibold underline underline-offset-4"
                  >
                    Accéder à l’Espace Employé
                  </Link>
                </div>
              </div>

              {/* Dual-audience value summary */}
              <div className="mt-10 pt-6 border-t border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <div className="text-xs font-semibold text-white mb-1.5">
                    Pour les entreprises industrielles
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Équipes 2x8 et 3x8 mobilisées sous 48 h, contrôle qualité AQL et remplacement garanti sous 24 h.
                  </p>
                </div>
                <div>
                  <div className="text-xs font-semibold text-white mb-1.5">
                    Pour les candidats et employés
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Embauche directe sans frais, déclaration CNSS intégrale, formation métier et suivi de carrière.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-80 sm:h-96 lg:h-full min-h-[400px] rounded-lg overflow-hidden border border-zinc-800 bg-zinc-900 relative">
                <SafeImage
                  src="/src/assets/images/hero_industrial_plant_1796882999822.jpg"
                  alt="Ligne de production industrielle automobile au Maroc avec opérateurs AutoBarrière"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B111A]/95 via-[#0B111A]/55 to-transparent p-6">
                  <div className="text-xs font-medium text-zinc-300">
                    Pôles Tanger Med, Kénitra et Casablanca — Opérateurs machine, contrôleurs qualité et chefs d’équipe en poste.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 4-column KPI strip below hero split */}
          <div className="mt-12 pt-10 border-t border-zinc-800 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-white">
                <AnimatedNumber target={stats.employeesPlaced} suffix="+" />
              </div>
              <div className="text-sm text-zinc-400 mt-1">{t('kpi.placed')}</div>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-white">
                <AnimatedNumber target={stats.partnerFactories} />
              </div>
              <div className="text-sm text-zinc-400 mt-1">{t('kpi.factories')}</div>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-white">
                <AnimatedNumber target={stats.yearsExperience} suffix=" ans" />
              </div>
              <div className="text-sm text-zinc-400 mt-1">{t('kpi.years')}</div>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-orange-400">
                <AnimatedNumber target={stats.retentionRate} suffix="%" />
              </div>
              <div className="text-sm text-zinc-400 mt-1">{t('kpi.attendance')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 1: DOUBLE ENGAGEMENT CLIENTS & CANDIDATS / EMPLOYES */}
      <section className="py-16 lg:py-24 bg-[#F2F4F7] dark:bg-[#090D14] border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mb-12">
            <div className="text-xs font-semibold text-orange-600 dark:text-orange-400 mb-2">
              01. Double engagement terrain
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white [text-wrap:balance]">
              Une performance industrielle durable pour nos clients, un cadre stable pour nos collaborateurs
            </h2>
            <p className="text-zinc-600 dark:text-zinc-400 mt-3 leading-relaxed">
              AutoBarrière relie les exigences de cadence des usines exportatrices au respect strict des droits, de la sécurité et de la progression professionnelle de chaque opérateur.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
            {/* Pôle Clients Industriels */}
            <article className="bg-white dark:bg-[#111824] border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden flex flex-col">
              <div className="h-64 overflow-hidden bg-zinc-100 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800">
                <SafeImage
                  src="/src/assets/images/service_quality_control_1796883000073.jpg"
                  alt="Contrôleur qualité AutoBarrière effectuant une mesure métrologique sur poste client"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-7 sm:p-8 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
                    Espace Clients et Directeurs d’Usine
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white mb-3 [text-wrap:balance]">
                    Sécurisez vos lignes de production et vos campagnes de tri qualité
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    Nous prenons en charge le sourcing, la qualification technique, l’encadrement sur site et le suivi horaire de vos équipes de production et de contrôle.
                  </p>

                  <dl className="my-6 divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800 text-sm">
                    <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <dt className="font-semibold text-zinc-900 dark:text-white">Démarrage sous 48 h</dt>
                      <dd className="text-zinc-600 dark:text-zinc-400 sm:text-right">Équipes prêtes en cycles 2x8 et 3x8</dd>
                    </div>
                    <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <dt className="font-semibold text-zinc-900 dark:text-white">Remplacement garanti</dt>
                      <dd className="text-zinc-600 dark:text-zinc-400 sm:text-right">Relève opérationnelle sous 24 heures</dd>
                    </div>
                    <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <dt className="font-semibold text-zinc-900 dark:text-white">Traçabilité FOR-INS-004</dt>
                      <dd className="text-zinc-600 dark:text-zinc-400 sm:text-right">Suivi des lots OK et NOK en direct</dd>
                    </div>
                    <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <dt className="font-semibold text-zinc-900 dark:text-white">Portail Usine dédié</dt>
                      <dd className="text-zinc-600 dark:text-zinc-400 sm:text-right">Pointages et relevés d’heures certifiés</dd>
                    </div>
                  </dl>
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-2">
                  <Link
                    to="/entreprises"
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    Mobiliser une équipe
                  </Link>
                  <Link
                    to="/services"
                    className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-orange-600 dark:hover:text-orange-400 underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    Découvrir nos prestations
                  </Link>
                </div>
              </div>
            </article>

            {/* Pôle Candidats et Employés */}
            <article className="bg-white dark:bg-[#111824] border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden flex flex-col">
              <div className="h-64 overflow-hidden bg-zinc-100 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800">
                <SafeImage
                  src="/src/assets/images/about_industrial_team_1796883000699.jpg"
                  alt="Chefs d’équipe et opérateurs AutoBarrière coordonnant la prise de poste en atelier"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-7 sm:p-8 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
                    Espace Candidats et Collaborateurs
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white mb-3 [text-wrap:balance]">
                    Intégrez les plus grandes usines du Maroc dans un cadre clair et déclaré
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    Que vous soyez opérateur débutant, technicien confirmé ou inspecteur qualité, nous vous accompagnons de la formation initiale jusqu’au pilotage d’équipe.
                  </p>

                  <dl className="my-6 divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800 text-sm">
                    <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <dt className="font-semibold text-zinc-900 dark:text-white">Zéro frais de recrutement</dt>
                      <dd className="text-zinc-600 dark:text-zinc-400 sm:text-right">Embauche directe sans intermédiaire</dd>
                    </div>
                    <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <dt className="font-semibold text-zinc-900 dark:text-white">Couverture CNSS intégrale</dt>
                      <dd className="text-zinc-600 dark:text-zinc-400 sm:text-right">Contrat légal et paie mensuelle régulière</dd>
                    </div>
                    <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <dt className="font-semibold text-zinc-900 dark:text-white">Formation et EPI fournis</dt>
                      <dd className="text-zinc-600 dark:text-zinc-400 sm:text-right">Métrologie, tri AQL et évolution chef d’équipe</dd>
                    </div>
                    <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <dt className="font-semibold text-zinc-900 dark:text-white">Espace Employé connecté</dt>
                      <dd className="text-zinc-600 dark:text-zinc-400 sm:text-right">Planning, heures, congés et poste de scan</dd>
                    </div>
                  </dl>
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-2">
                  <Link
                    to="/offres"
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#0B111A] dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-[#0B111A] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    Voir les offres et postuler
                  </Link>
                  <Link
                    to="/connexion"
                    className="text-sm font-semibold text-orange-600 dark:text-orange-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    Connexion Employé
                  </Link>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* SECTION 2: CAPACITES OPERATIONNELLES ASYMETRIQUES */}
      <section className="py-16 lg:py-24 bg-white dark:bg-[#111824] border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <div className="text-xs font-semibold text-orange-600 dark:text-orange-400 mb-2">
              02. Capacités opérationnelles
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white [text-wrap:balance]">
              {t('section.servicesTitle')}
            </h2>
            <p className="text-zinc-600 dark:text-zinc-400 mt-3 leading-relaxed">
              {t('section.servicesSub')}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            <div className="lg:col-span-2 bg-[#F2F4F7] dark:bg-[#090D14] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden grid grid-cols-1 md:grid-cols-2">
              <div className="h-64 md:h-full">
                <SafeImage
                  src="/src/assets/images/service_machine_operators_1796883001577.jpg"
                  alt="Opérateur CNC AutoBarrière sur centre d’usinage industriel"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="font-mono text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2 tabular-nums">
                    01. Production et Usinage
                  </div>
                  <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-white mb-3">
                    Opérateurs Machine Qualifiés
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed mb-6">
                    Conduite de centres d’usinage CNC, presses d’injection plastique, lignes d’assemblage automobile et sertissage câblage sur trois rotations continues.
                  </p>
                  <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-t border-zinc-200 dark:border-zinc-800 text-sm text-zinc-700 dark:text-zinc-300">
                    <div className="py-2.5">Habilitation sécurité et port des EPI contrôlés avant prise de poste</div>
                    <div className="py-2.5">Polyvalence multi-postes encadrée par nos chefs d’équipe sur site</div>
                  </div>
                </div>
                <Link
                  to="/services"
                  className="mt-6 inline-block text-sm font-semibold text-orange-600 dark:text-orange-400 hover:underline underline-offset-4"
                >
                  Découvrir le détail des compétences
                </Link>
              </div>
            </div>

            <div className="bg-[#F2F4F7] dark:bg-[#090D14] rounded-lg border border-zinc-200 dark:border-zinc-800 p-7 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="font-mono text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2 tabular-nums">
                  02. Assurance Qualité et Tri
                </div>
                <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-white mb-3">
                  Contrôleurs AQL, Métrologie et Mur Qualité
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed mb-6">
                  Tri de lots non conformes, contrôle dimensionnel, vérification visuelle de faisceaux et enregistrement numérique immédiat des quantités OK et NOK sur fiche FOR-INS-004.
                </p>
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800 text-xs">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-zinc-500 dark:text-zinc-400">Référentiel</span>
                    <span className="font-mono font-semibold text-zinc-900 dark:text-white">IATF 16949</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-zinc-500 dark:text-zinc-400">Échantillonnage</span>
                    <span className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">AQL 0.65 / 1.0</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-zinc-500 dark:text-zinc-400">Traçabilité</span>
                    <span className="font-mono font-semibold text-zinc-900 dark:text-white">Scan code-barres hors ligne</span>
                  </div>
                </div>
              </div>
              <Link
                to="/services"
                className="mt-6 inline-block text-sm font-semibold text-orange-600 dark:text-orange-400 hover:underline underline-offset-4"
              >
                Consulter nos protocoles qualité
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: PRO & DYNAMIQUE — METHODE EN 4 ETAPES INTERACTIVE */}
      <section className="py-16 lg:py-24 bg-[#0B111A] text-white border-b border-zinc-800 ab-grid-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
            <div>
              <div className="text-xs font-semibold text-orange-400 mb-2">
                03. Méthode opérationnelle
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white [text-wrap:balance]">
                {processAudience === 'client'
                  ? t('section.processTitle')
                  : 'Votre parcours d’intégration en 4 étapes'}
              </h2>
              <p className="text-sm text-zinc-400 mt-2 max-w-2xl">
                {processAudience === 'client'
                  ? 'Sélectionnez une phase pour inspecter nos engagements de délai et les livrables remis à votre direction d’usine.'
                  : 'Sélectionnez une étape pour découvrir comment nous vous accompagnons de la candidature jusqu’à l’embauche déclarée.'}
              </p>
            </div>

            {/* Interactive audience switcher */}
            <div className="inline-flex items-center p-1 rounded-lg bg-[#111824] border border-zinc-800 self-start">
              <button
                type="button"
                onClick={() => {
                  setProcessAudience('client');
                  setActiveStepIndex(0);
                }}
                className={`px-4 py-2 rounded-md text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 ${
                  processAudience === 'client'
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Parcours Entreprise
              </button>
              <button
                type="button"
                onClick={() => {
                  setProcessAudience('candidate');
                  setActiveStepIndex(0);
                }}
                className={`px-4 py-2 rounded-md text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 ${
                  processAudience === 'candidate'
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Parcours Candidat
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={processAudience}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {activeSteps.map((step, idx) => {
                  const isActive = idx === activeStepIndex;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      onClick={() => setActiveStepIndex(idx)}
                      onMouseEnter={() => setActiveStepIndex(idx)}
                      className={`text-start rounded-lg border transition-all duration-200 overflow-hidden flex flex-col justify-between p-6 ${
                        isActive
                          ? 'bg-[#141D2B] border-orange-500/80 -translate-y-0.5 shadow-lg shadow-black/30'
                          : 'bg-[#101722] border-zinc-800/90 hover:border-zinc-700'
                      }`}
                    >
                      <div>
                        {/* Precision top progression bar */}
                        <div
                          className={`h-0.5 w-full rounded-full mb-5 transition-colors duration-200 ${
                            isActive ? 'bg-orange-500' : 'bg-zinc-800'
                          }`}
                        />
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span
                            className={`font-mono text-sm font-bold tabular-nums ${
                              isActive ? 'text-orange-400' : 'text-zinc-500'
                            }`}
                          >
                            {step.num}
                          </span>
                          <span className="font-mono text-xs text-zinc-400 tabular-nums">
                            {step.timing}
                          </span>
                        </div>
                        <h3 className="font-display text-base sm:text-lg font-bold text-white mb-2">
                          {step.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                          {step.desc}
                        </p>
                      </div>

                      <div className="mt-5 pt-3 border-t border-zinc-800/80 text-xs font-semibold text-zinc-300">
                        {isActive ? 'Étape sélectionnée' : 'Voir le livrable'}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Stage Detail Bar */}
              <div className="bg-[#111824] border border-zinc-800 rounded-lg p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-e border-zinc-800 pb-4 lg:pb-0 lg:pe-6">
                  <div className="font-mono text-xs text-orange-400 font-semibold tabular-nums mb-1">
                    Étape {activeStep.num} / {activeStep.timing}
                  </div>
                  <div className="font-display text-lg font-bold text-white">
                    {activeStep.title}
                  </div>
                </div>
                <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="text-zinc-500 mb-1">Livrable concret</div>
                    <div className="font-medium text-zinc-200 leading-relaxed">
                      {activeStep.deliverable}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500 mb-1">Engagement AutoBarrière</div>
                    <div className="font-medium text-zinc-200 leading-relaxed">
                      {activeStep.guarantee}
                    </div>
                  </div>
                </div>
                <div className="lg:col-span-3 flex lg:justify-end">
                  <Link
                    to={processAudience === 'client' ? '/entreprises' : '/postuler'}
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    {processAudience === 'client'
                      ? 'Lancer un audit de poste'
                      : 'Déposer ma candidature'}
                  </Link>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* SECTION 4: PRO & DYNAMIQUE — POLES INDUSTRIELS, PARTENAIRES & TEMOIGNAGES */}
      <section className="py-16 lg:py-24 bg-white dark:bg-[#111824]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20">
          {/* Interactive Sector & Zone Matrix */}
          <div>
            <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                <div className="text-xs font-semibold text-orange-600 dark:text-orange-400 mb-2">
                  04. Présence nationale et ancrage industriel
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white [text-wrap:balance]">
                  {t('section.sectorsTitle')}
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2">
                  Sélectionnez un pôle industriel pour consulter les capacités mobilisées, les cadences actives et les spécialités terrain.
                </p>
              </div>
              <Link
                to="/secteurs"
                className="text-sm font-semibold text-orange-600 dark:text-orange-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Explorer tous nos secteurs
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left 7 cols: Interactive 2x2 Pole Selector with capacity progress bars */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {INDUSTRIAL_POLES.map((pole) => {
                  const isSelected = pole.id === selectedPoleId;
                  return (
                    <button
                      key={pole.id}
                      type="button"
                      onClick={() => setSelectedPoleId(pole.id)}
                      className={`text-start p-6 rounded-lg border transition-all duration-200 flex flex-col justify-between ${
                        isSelected
                          ? 'bg-[#0B111A] text-white border-[#0B111A] dark:border-orange-500 shadow-lg -translate-y-0.5'
                          : 'bg-[#F2F4F7] dark:bg-[#090D14] text-zinc-900 dark:text-zinc-100 border-zinc-200 dark:border-zinc-800 hover:border-orange-500/60 hover:-translate-y-0.5'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              isSelected
                                ? 'text-orange-400'
                                : 'text-orange-600 dark:text-orange-400'
                            }`}
                          >
                            {pole.code}
                          </span>
                          <span
                            className={`font-mono text-xs tabular-nums ${
                              isSelected ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {pole.sharePercent}% des effectifs
                          </span>
                        </div>
                        <h3
                          className={`font-display text-lg font-bold mb-1 ${
                            isSelected ? 'text-white' : 'text-zinc-950 dark:text-white'
                          }`}
                        >
                          {pole.name}
                        </h3>
                        <div
                          className={`text-xs mb-5 ${
                            isSelected ? 'text-zinc-300' : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {pole.zone}
                        </div>
                      </div>

                      <div>
                        <div
                          className={`h-1.5 w-full rounded-full overflow-hidden mb-3 ${
                            isSelected ? 'bg-zinc-800' : 'bg-zinc-200 dark:bg-zinc-800'
                          }`}
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isSelected ? 'bg-orange-500' : 'bg-zinc-900 dark:bg-orange-600'
                            }`}
                            style={{ width: `${Math.max(22, pole.sharePercent * 2)}%` }}
                          />
                        </div>
                        <div
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            isSelected ? 'text-zinc-200' : 'text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {pole.countLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right 5 cols: Live Dynamic Briefing Panel for Selected Pole */}
              <div className="lg:col-span-5 bg-[#0B111A] text-white rounded-lg border border-zinc-800 p-7 sm:p-8 flex flex-col justify-between">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={selectedPole.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-6"
                  >
                    <div>
                      <div className="font-mono text-xs text-orange-400 font-semibold mb-2">
                        {selectedPole.code} — Fiche opérationnelle
                      </div>
                      <h3 className="font-display text-2xl font-bold text-white mb-2">
                        {selectedPole.name}
                      </h3>
                      <p className="text-sm text-zinc-300 leading-relaxed">
                        {selectedPole.summary}
                      </p>
                    </div>

                    <div className="divide-y divide-zinc-800 border-y border-zinc-800 text-xs">
                      <div className="py-3 flex items-center justify-between gap-3">
                        <span className="text-zinc-400">Zone desservie</span>
                        <span className="font-semibold text-white text-end">{selectedPole.zone}</span>
                      </div>
                      <div className="py-3 flex items-center justify-between gap-3">
                        <span className="text-zinc-400">Cadence active</span>
                        <span className="font-mono font-semibold text-white tabular-nums text-end">
                          {selectedPole.cadence}
                        </span>
                      </div>
                      <div className="py-3 flex items-center justify-between gap-3">
                        <span className="text-zinc-400">Référentiel qualité</span>
                        <span className="font-mono font-semibold text-orange-400 text-end">
                          {selectedPole.standard}
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-zinc-400 mb-2.5">
                        Interventions courantes sur ce pôle
                      </div>
                      <div className="space-y-2 text-xs text-zinc-200">
                        {selectedPole.specialties.map((spec) => (
                          <div
                            key={spec}
                            className="py-2 px-3 rounded-md bg-[#111824] border border-zinc-800"
                          >
                            {spec}
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="pt-6 mt-6 border-t border-zinc-800 flex flex-wrap items-center gap-4">
                  <Link
                    to="/entreprises"
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    Demander des effectifs
                  </Link>
                  <Link
                    to="/offres"
                    className="text-xs font-semibold text-zinc-200 hover:text-orange-400 underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    Postuler dans cette zone
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Partner Factories Precision Directory */}
          <div className="pt-12 border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
              <div>
                <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Réseau usines partenaires au Maroc
                </div>
                <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-white">
                  {t('section.partnersTitle')}
                </h3>
              </div>
              <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {(data?.partners || []).length} groupes exportateurs référencés
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {(data?.partners || []).map((p, idx) => {
                const matchesPole = p.city
                  .toLowerCase()
                  .includes(selectedPole.cityKey.toLowerCase());
                return (
                  <div
                    key={p.id}
                    className={`group rounded-lg border p-5 transition-all duration-200 flex flex-col justify-between ${
                      matchesPole
                        ? 'bg-[#0B111A] text-white border-zinc-800 hover:border-orange-500'
                        : 'bg-[#F2F4F7] dark:bg-[#090D14] text-zinc-900 dark:text-zinc-100 border-zinc-200 dark:border-zinc-800 hover:border-orange-500/60 hover:-translate-y-0.5'
                    }`}
                  >
                    <div>
                      <div
                        className={`h-0.5 w-8 mb-4 transition-all duration-200 group-hover:w-full ${
                          matchesPole
                            ? 'bg-orange-500'
                            : 'bg-zinc-300 dark:bg-zinc-700 group-hover:bg-orange-500'
                        }`}
                      />
                      <div
                        className={`font-mono text-xs mb-2 tabular-nums ${
                          matchesPole ? 'text-orange-400' : 'text-zinc-400'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </div>
                      <div
                        className={`font-display font-bold text-sm leading-snug ${
                          matchesPole ? 'text-white' : 'text-zinc-950 dark:text-white'
                        }`}
                      >
                        {p.name}
                      </div>
                    </div>

                    <div
                      className={`mt-4 pt-3 border-t text-xs ${
                        matchesPole
                          ? 'border-zinc-800 text-zinc-300'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {p.sector} / {p.city}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Attributable Testimonials */}
          <div className="pt-12 border-t border-zinc-200 dark:border-zinc-800">
            <h2 className="font-display text-2xl font-bold text-zinc-900 dark:text-white mb-8">
              {t('section.testimonialsTitle')}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(data?.testimonials || []).map((item) => (
                <blockquote
                  key={item.id}
                  className="bg-[#F2F4F7] dark:bg-[#090D14] p-7 rounded-lg border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between"
                >
                  <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed mb-6">
                    "{lang === 'ar' ? item.quoteAr : lang === 'en' ? item.quoteEn : item.quoteFr}"
                  </p>
                  <footer className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                    <div>
                      <div className="font-semibold text-sm text-zinc-900 dark:text-white">
                        {item.authorName}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {item.role}, {item.company} ({item.city})
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-orange-600 dark:text-orange-400 tabular-nums">
                      {item.metric}
                    </span>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CONVERSION BAND FOR CLIENTS, CANDIDATES & EMPLOYEES */}
      <section className="py-16 lg:py-20 bg-[#0B111A] text-white border-t border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold [text-wrap:balance]">
              {t('section.finalCtaTitle')}
            </h2>
            <p className="text-zinc-300 mt-3 leading-relaxed">
              {t('section.finalCtaSub')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <Link
              to="/entreprises"
              className="inline-flex items-center justify-center px-6 py-3.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
            >
              {t('hero.ctaStaff')}
            </Link>
            <Link
              to="/offres"
              className="inline-flex items-center justify-center px-6 py-3.5 rounded-lg border border-zinc-700 hover:border-zinc-500 bg-zinc-900/60 hover:bg-zinc-900 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
            >
              Voir les offres d’emploi
            </Link>
            <Link
              to="/connexion"
              className="text-sm font-semibold text-zinc-300 hover:text-white underline underline-offset-4 px-2 py-2 whitespace-nowrap shrink-0"
            >
              Espace Employé
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Check, Factory, ShieldCheck, Users } from 'lucide-react';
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
    const duration = 700;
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

export function HomePage() {
  const { t, lang, setLang } = useI18n();
  const [data, setData] = useState<BootstrapData | null>(null);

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

  return (
    <div>
      {/* HERO SPLIT */}
      <section className="bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          {/* Subtle top metadata + inline language switch */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-8 mb-8 border-b border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <span>{t('hero.kicker')}</span>
            <div className="flex items-center gap-2">
              {(['fr', 'ar', 'en'] as const).map((code, idx) => (
                <span key={code} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <button
                    type="button"
                    onClick={() => setLang(code)}
                    className={`font-medium transition-colors ${
                      lang === code
                        ? 'text-[#0F2A44] dark:text-orange-400 underline underline-offset-4'
                        : 'hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {code === 'fr' ? 'Français' : code === 'ar' ? 'العربية' : 'English'}
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <h1 className="font-display text-[clamp(2.1rem,3.8vw,3.4rem)] font-bold leading-[1.1] tracking-tight text-[#0F2A44] dark:text-white [text-wrap:balance] mb-6">
                {heroTitle ||
                  'La main-d’œuvre industrielle qualifiée, opérationnelle sur vos lignes dès le premier jour.'}
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
                {heroSub ||
                  'AutoBarrière recrute, forme et supervise vos opérateurs machine et contrôleurs qualité dans les pôles industriels du Maroc : Tanger, Kénitra et Casablanca.'}
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to="/entreprises"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t('hero.ctaStaff')}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </Link>
                <Link
                  to="/postuler"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F2A44] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t('hero.ctaApply')}</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-72 sm:h-96 lg:h-full min-h-[360px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                <SafeImage
                  src="/src/assets/images/hero_industrial_plant_1796882999822.jpg"
                  alt="Ligne de production industrielle automobile au Maroc avec opérateurs AutoBarrière"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-column KPI strip below hero split */}
          <div className="mt-12 pt-10 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-[#0F2A44] dark:text-white">
                <AnimatedNumber target={stats.employeesPlaced} suffix="+" />
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('kpi.placed')}</div>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-[#0F2A44] dark:text-white">
                <AnimatedNumber target={stats.partnerFactories} />
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('kpi.factories')}</div>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-[#0F2A44] dark:text-white">
                <AnimatedNumber target={stats.yearsExperience} suffix=" ans" />
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('kpi.years')}</div>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-orange-600 dark:text-orange-400">
                <AnimatedNumber target={stats.retentionRate} suffix="%" />
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('kpi.attendance')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* ASYMMETRIC SERVICES BENTO */}
      <section className="py-16 lg:py-24 bg-slate-50 dark:bg-slate-900/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2A44] dark:text-white [text-wrap:balance]">
              {t('section.servicesTitle')}
            </h2>
            <p className="text-slate-600 dark:text-slate-300 mt-3 leading-relaxed">
              {t('section.servicesSub')}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.25 }}
              className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden grid grid-cols-1 md:grid-cols-2"
            >
              <div className="h-64 md:h-full">
                <SafeImage
                  src="/src/assets/images/service_machine_operators_1796883001577.jpg"
                  alt="Opérateur CNC AutoBarrière sur centre d’usinage"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-7 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                    01. Production & Usinage
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0F2A44] dark:text-white mb-3">
                    Opérateurs Machine Qualifiés
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
                    Conduite de centres CNC, presses d’injection plastique, lignes d’assemblage et sertissage câblage en cycles 2x8 et 3x8.
                  </p>
                  <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-orange-500 shrink-0" />
                      <span>Habilitation sécurité & port EPI vérifiés</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-orange-500 shrink-0" />
                      <span>Remplacement garanti sous 24h en cas d’absence</span>
                    </li>
                  </ul>
                </div>
                <Link
                  to="/services"
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2A44] dark:text-orange-400 hover:underline"
                >
                  <span>Découvrir le détail</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.25, delay: 0.05 }}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
            >
              <div className="h-48">
                <SafeImage
                  src="/src/assets/images/service_quality_control_1796883000073.jpg"
                  alt="Contrôleur qualité AutoBarrière avec pied à coulisse"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                    02. Assurance Qualité
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0F2A44] dark:text-white mb-2">
                    Contrôleurs Qualité AQL & Métrologie
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Contrôle dimensionnel, tri de lots, inspection finale faisceaux et gestion des non-conformités selon normes IATF 16949.
                  </p>
                </div>
                <Link
                  to="/services"
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2A44] dark:text-orange-400 hover:underline"
                >
                  <span>Voir nos habilitations</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </Link>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 4-STEP OPERATIONAL PROCESS */}
      <section className="py-16 lg:py-20 bg-white dark:bg-slate-950 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2A44] dark:text-white mb-10">
            {t('section.processTitle')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                num: '01',
                title: 'Audit de poste & quotas',
                desc: 'Définition des fiches techniques, habilitations machines, tarifs horaires et volumes par shift (Matin / Après-midi / Nuit).',
              },
              {
                num: '02',
                title: 'Sélection & tests pratiques',
                desc: 'Vérification CIN, aptitude médicale, tests dextérité/métrologie et validation sécuritaire avant l’entrée sur site.',
              },
              {
                num: '03',
                title: 'Affectation & supervision',
                desc: 'Nos chefs d’équipe AutoBarrière encadrent la prise de poste, le pointage quotidien et les rotations sur vos lignes.',
              },
              {
                num: '04',
                title: 'Reporting & facturation claire',
                desc: 'Accès temps réel via votre portail usine aux présences, évaluations et relevés mensuels d’heures certifiés.',
              },
            ].map((step) => (
              <div key={step.num} className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <span className="font-mono text-xs font-semibold text-orange-600 dark:text-orange-400 tabular-nums">
                  {step.num}
                </span>
                <h3 className="font-display text-lg font-bold text-[#0F2A44] dark:text-white mt-2 mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTORS & PARTNERS + TESTIMONIALS */}
      <section className="py-16 lg:py-20 bg-slate-50 dark:bg-slate-900/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2A44] dark:text-white">
                {t('section.sectorsTitle')}
              </h2>
              <Link to="/secteurs" className="text-sm font-semibold text-orange-600 dark:text-orange-400 hover:underline">
                Tous nos secteurs →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { name: 'Automobile & Équipementiers', zone: 'Tanger Free Zone · Tanger Med', count: '32 opérateurs & CQ' },
                { name: 'Câblage & Faisceaux', zone: 'Kénitra Atlantic Free Zone', count: '24 opérateurs & CQ' },
                { name: 'Plasturgie Technique', zone: 'Casablanca · Ain Sebaa', count: '14 opérateurs injection' },
                { name: 'Métallurgie & Usinage CNC', zone: 'Tanger Automotive City', count: '10 usineurs & métrologues' },
              ].map((sec) => (
                <div
                  key={sec.name}
                  className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <Factory className="w-5 h-5 text-[#0F2A44] dark:text-orange-400 mb-4" />
                  <h3 className="font-display font-bold text-slate-900 dark:text-white mb-1">{sec.name}</h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mb-3">{sec.zone}</div>
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">{sec.count}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Partner Logos Row */}
          <div className="pt-10 border-t border-slate-200 dark:border-slate-800">
            <div className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-6">
              {t('section.partnersTitle')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {(data?.partners || []).map((p) => (
                <div
                  key={p.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-4"
                >
                  <div className="font-display font-bold text-sm text-[#0F2A44] dark:text-white">{p.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {p.sector} · {p.city}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Attributable Testimonials */}
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white mb-8">
              {t('section.testimonialsTitle')}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(data?.testimonials || []).map((item) => (
                <blockquote
                  key={item.id}
                  className="bg-white dark:bg-slate-900 p-7 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between"
                >
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed mb-6">
                    « {lang === 'ar' ? item.quoteAr : lang === 'en' ? item.quoteEn : item.quoteFr} »
                  </p>
                  <footer className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="font-semibold text-sm text-[#0F2A44] dark:text-white">{item.authorName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.role} · {item.company} ({item.city})
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-orange-600 dark:text-orange-400 tabular-nums">
                      {item.metric}
                    </span>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CONVERSION CTA */}
      <section className="py-16 bg-[#0F2A44] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold [text-wrap:balance]">
              {t('section.finalCtaTitle')}
            </h2>
            <p className="text-slate-300 mt-3 leading-relaxed">
              {t('section.finalCtaSub')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <Link
              to="/entreprises"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm transition-colors whitespace-nowrap"
            >
              <Users className="w-4 h-4" />
              <span>{t('hero.ctaStaff')}</span>
            </Link>
            <Link
              to="/offres"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Voir les offres d’emploi</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

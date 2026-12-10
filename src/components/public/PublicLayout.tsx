import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Globe, Menu, Moon, Sun, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { CompanySettings } from '../../shared/types.ts';
import { useI18n } from '../../i18n/I18nContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { BrandLogo } from '../ui/BrandLogo.tsx';

const DEFAULT_PUBLIC_SETTINGS: CompanySettings = {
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
  primaryColor: '#0F2A44',
  accentColor: '#F97316',
  defaultLeaveDaysPerYear: 18,
};

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_PUBLIC_SETTINGS);
  const location = useLocation();

  useEffect(() => {
    apiFetch<{ settings: CompanySettings }>('/public/bootstrap')
      .then((res) => {
        if (res.settings) setSettings(res.settings);
      })
      .catch(() => null);
  }, []);

  const portalHref = user
    ? user.role === 'employee'
      ? '/employee'
      : '/app'
    : '/connexion';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single brand logo lockup */}
          <Link to="/" className="shrink-0 flex items-center" aria-label="AutoBarrier Accueil">
            <BrandLogo className="h-9 sm:h-10 w-auto" />
          </Link>

          {/* Zone 2: 5 concise single-line text links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 pb-0.5 transition-colors hover:text-[#0F2A44] dark:hover:text-white ${
                  isActive ? 'text-[#0F2A44] dark:text-white border-b-2 border-orange-500' : ''
                }`
              }
            >
              {t('nav.home')}
            </NavLink>
            <NavLink
              to="/services"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 pb-0.5 transition-colors hover:text-[#0F2A44] dark:hover:text-white ${
                  isActive ? 'text-[#0F2A44] dark:text-white border-b-2 border-orange-500' : ''
                }`
              }
            >
              {t('nav.services')}
            </NavLink>
            <NavLink
              to="/secteurs"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 pb-0.5 transition-colors hover:text-[#0F2A44] dark:hover:text-white ${
                  isActive ? 'text-[#0F2A44] dark:text-white border-b-2 border-orange-500' : ''
                }`
              }
            >
              {t('nav.sectors')}
            </NavLink>
            <NavLink
              to="/offres"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 pb-0.5 transition-colors hover:text-[#0F2A44] dark:hover:text-white ${
                  isActive ? 'text-[#0F2A44] dark:text-white border-b-2 border-orange-500' : ''
                }`
              }
            >
              {t('nav.jobs')}
            </NavLink>
            <NavLink
              to="/contact"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 pb-0.5 transition-colors hover:text-[#0F2A44] dark:hover:text-white ${
                  isActive ? 'text-[#0F2A44] dark:text-white border-b-2 border-orange-500' : ''
                }`
              }
            >
              {t('nav.contact')}
            </NavLink>
          </nav>

          {/* Zone 3: 1 primary action (+ mobile menu trigger on small screens) */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={portalHref}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F2A44] text-white hover:bg-[#163a5c] dark:bg-orange-500 dark:hover:bg-orange-600 transition-colors whitespace-nowrap shrink-0"
            >
              {user ? user.name.split(' ')[0] : t('nav.login')}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              aria-label="Menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 space-y-2">
            {[
              { to: '/', label: t('nav.home') },
              { to: '/a-propos', label: t('nav.about') },
              { to: '/services', label: t('nav.services') },
              { to: '/secteurs', label: t('nav.sectors') },
              { to: '/offres', label: t('nav.jobs') },
              { to: '/postuler', label: t('hero.ctaApply') },
              { to: '/entreprises', label: t('hero.ctaStaff') },
              { to: '/contact', label: t('nav.contact') },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`block px-3 py-2.5 rounded-lg text-sm font-medium ${
                  location.pathname === item.to
                    ? 'bg-slate-100 dark:bg-slate-900 text-[#0F2A44] dark:text-white font-semibold'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-lg">
                {(['fr', 'ar', 'en'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                      lang === code
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    {code.toUpperCase()}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{theme === 'dark' ? t('common.lightMode') : t('common.darkMode')}</span>
              </button>
            </div>
            <Link
              to={portalHref}
              onClick={() => setMobileOpen(false)}
              className="block w-full text-center px-4 py-2.5 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white text-sm font-semibold"
            >
              {t('nav.login')}
            </Link>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Quiet Industrial Footer */}
      <footer className="bg-[#0F2A44] text-slate-200 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
            <div>
              <div className="mb-4">
                <BrandLogo className="h-9 w-auto" onDark />
              </div>
              <p className="text-sm text-slate-300 leading-relaxed mb-5">
                Partenaire marocain spécialisé dans le recrutement, la formation et le pilotage d’opérateurs machine et contrôleurs qualité en usine.
              </p>
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center gap-1 bg-slate-900/60 border border-slate-700 p-1 rounded-lg">
                  <Globe className="w-3.5 h-3.5 text-slate-400 ms-1.5" />
                  {(['fr', 'ar', 'en'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLang(code)}
                      className={`px-2 py-1 text-xs font-semibold rounded transition-colors ${
                        lang === code
                          ? 'bg-orange-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {code.toUpperCase()}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="p-2 rounded-lg bg-slate-900/60 border border-slate-700 text-slate-200 hover:text-white transition-colors"
                  aria-label="Basculer le thème"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Entreprise</h3>
              <ul className="space-y-2 text-sm text-slate-300">
                <li><Link to="/a-propos" className="hover:text-white">{t('nav.about')}</Link></li>
                <li><Link to="/services" className="hover:text-white">{t('nav.services')}</Link></li>
                <li><Link to="/secteurs" className="hover:text-white">{t('nav.sectors')}</Link></li>
                <li><Link to="/entreprises" className="hover:text-white">{t('hero.ctaStaff')}</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Candidats & Support</h3>
              <ul className="space-y-2 text-sm text-slate-300">
                <li><Link to="/offres" className="hover:text-white">{t('nav.jobs')}</Link></li>
                <li><Link to="/postuler" className="hover:text-white">{t('hero.ctaApply')}</Link></li>
                <li><Link to="/faq" className="hover:text-white">FAQ</Link></li>
                <li><Link to="/contact" className="hover:text-white">{t('nav.contact')}</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Siège & Bureaux</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                {settings.address}
                <br />
                <span className="tabular-nums">{settings.phone}</span>
                <br />
                {settings.email}
                <br />
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  RC {settings.rc}
                  {settings.capital ? ` · Capital ${settings.capital}` : ''}
                </span>
              </p>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <span>
              © 2026 {settings.companyName} {settings.legalForm || 'SARL'} · Tous droits réservés.
            </span>
            <div className="flex flex-wrap items-center gap-6">
              {settings.charikaUrl && (
                <a
                  href={settings.charikaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-white"
                >
                  Registre Charika.ma
                </a>
              )}
              <Link to="/mentions-legales" className="hover:text-white">Mentions légales</Link>
              <Link to="/confidentialite" className="hover:text-white">Politique de confidentialité (Loi 09-08)</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

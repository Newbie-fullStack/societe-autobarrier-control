import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Lock,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  ScanBarcode,
  ShieldCheck,
  Sun,
  Unlock,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useI18n } from '../../i18n/I18nContext.tsx';
import {
  checkNetworkReachability,
  syncPendingAttendances,
  useNetworkSync,
} from '../../lib/attendanceSync.ts';
import { BrandLogo } from '../../components/ui/BrandLogo.tsx';
import { InspectionScannerPage } from './InspectionScannerPage.tsx';

const AUTHORIZED_SCAN_PRESETS = [
  { label: 'Opérateur / Contrôleur Terrain', email: 'emp001@autobarriere.ma' },
  { label: 'Superviseur Tanger', email: 'sup.tanger@autobarriere.ma' },
  { label: 'Responsable Usine (TFZ)', email: 'usine.tfz@client.ma' },
  { label: 'Super Admin', email: 'admin@autobarriere.ma' },
];

export function PrivateScannerPortalPage() {
  const { user, loading, login, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { t, lang, setLang } = useI18n();
  const syncState = useNetworkSync();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showPresets, setShowPresets] = useState(false);

  const [screenLocked, setScreenLocked] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);

  const totalPending =
    syncState.pendingBatches.length + syncState.pendingInspections.length;

  const handlePrivateSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const signed = await login(email.trim(), password);
      setPassword('');
      setScreenLocked(false);
      showToast(`Poste Scan ouvert pour ${signed.name}.`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Identifiants invalides.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePresetSignIn = async (presetEmail: string) => {
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const signed = await login(presetEmail, 'AutoBarriere2026!');
      setEmail(presetEmail);
      setPassword('');
      setScreenLocked(false);
      showToast(`Poste Scan ouvert pour ${signed.name}.`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Connexion impossible.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLockWorkspace = () => {
    if (!syncState.online) {
      showToast(
        'Attention : vous êtes hors ligne. Le déverrouillage nécessitera une connexion réseau.',
        'info',
      );
    }
    setUnlockPassword('');
    setUnlockError('');
    setScreenLocked(true);
  };

  const handleUnlockWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setUnlockError('');
    setUnlocking(true);
    try {
      await login(user.email, unlockPassword);
      setUnlockPassword('');
      setScreenLocked(false);
      showToast('Poste Scan déverrouillé.');
    } catch (err) {
      setUnlockError(
        err instanceof Error
          ? err.message
          : 'Mot de passe incorrect ou réseau indisponible.',
      );
    } finally {
      setUnlocking(false);
    }
  };

  const handleLogoutPrivate = async () => {
    setScreenLocked(false);
    setPassword('');
    setUnlockPassword('');
    await logout();
  };

  const handleManualSync = async () => {
    const ok = await checkNetworkReachability();
    if (!ok) {
      showToast(
        `Hors ligne. Fiches conservées dans ${syncState.storageEngine}.`,
        'info',
      );
      return;
    }
    const res = await syncPendingAttendances();
    if (res.syncedBatches > 0 || res.syncedSheets > 0) {
      setSyncOpen(false);
      showToast('Synchronisation terminée.');
    } else if (res.remainingBatches === 0 && res.remainingSheets === 0) {
      showToast('Connexion active · Aucune fiche en attente.');
    } else {
      showToast('Certains éléments restent en attente.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500 dark:text-slate-400">
        Vérification de la session privée Scan…
      </div>
    );
  }

  // Private Authentication Gate when unauthenticated
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo className="h-8 w-auto shrink-0" />
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              /
            </span>
            <span className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap truncate">
              Interface Privée Scan FOR-INS-004
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Basculer le thème"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Accueil</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-12">
          <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Left Zone: Private Operational Overview */}
            <div className="lg:col-span-6 flex flex-col justify-between bg-[#0F2A44] text-white rounded-xl p-8 sm:p-10 border border-slate-800">
              <div className="space-y-6">
                <div className="flex items-center gap-2 text-xs font-medium text-orange-300">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Accès restreint · Opérations de tri & contrôle qualité</span>
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-balance">
                  Poste privé de scan code-barres & traçabilité FOR-INS-004
                </h1>

                <p className="text-sm text-slate-300 leading-relaxed">
                  Interface dédiée exclusivement aux inspecteurs, contrôleurs qualité et superviseurs d’atelier pour la lecture GALIA / Odette hors ligne et l’édition des fiches de mission.
                </p>

                <div className="pt-4 border-t border-white/15 space-y-3 text-xs text-slate-200">
                  <div className="flex items-start gap-2.5">
                    <ScanBarcode className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                    <span>
                      Extraction automatique et variable de l’ID client (P), quantité (Q), N° de lot (H) et fournisseur (30S).
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <WifiOff className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                    <span>
                      Continuité hors ligne garantie dans IndexedDB avec synchronisation chiffrée dès le retour réseau.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                    <span>
                      Cloisonnement strict par usine et verrouillage rapide du poste entre équipes.
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-white/15 text-[11px] text-slate-400 font-mono">
                AUTOBARRIER CONTROL · FOR-INS-004 · DIFFUSION RESTREINTE
              </div>
            </div>

            {/* Right Zone: Dedicated Private Sign-In Form */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-7 sm:p-9 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-xs font-semibold text-orange-600 dark:text-orange-400 mb-2">
                <Lock className="w-3.5 h-3.5" />
                <span>Authentification poste Scan</span>
              </div>
              <h2 className="font-display text-xl font-bold text-[#0F2A44] dark:text-white mb-1.5">
                Ouvrir une session privée
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
                Connectez-vous avec vos identifiants AutoBarrière pour accéder directement au scanner hors ligne sans passer par l’administration RH.
              </p>

              {authError && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                  {authError}
                </div>
              )}

              <form onSubmit={handlePrivateSignIn} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Email inspecteur / superviseur
                  </label>
                  <input
                    required
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="prenom.nom@autobarrier.ma"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">Mot de passe</label>
                  <input
                    required
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#0F2A44] hover:bg-[#163a5c] dark:bg-orange-500 dark:hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{authSubmitting ? 'Ouverture du poste…' : 'Accéder au poste Scan'}</span>
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowPresets((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  <span>Comptes d’accès rapide (prévisualisation)</span>
                  {showPresets ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {showPresets && (
                  <div className="mt-3 space-y-2">
                    {AUTHORIZED_SCAN_PRESETS.map((preset) => (
                      <button
                        key={preset.email}
                        type="button"
                        disabled={authSubmitting}
                        onClick={() => void handlePresetSignIn(preset.email)}
                        className="w-full text-start px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-orange-500 dark:hover:border-orange-500 flex items-center justify-between gap-3 text-xs transition-colors"
                      >
                        <div>
                          <div className="font-semibold text-[#0F2A44] dark:text-white">
                            {preset.label}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400">{preset.email}</div>
                        </div>
                        <span className="text-orange-600 dark:text-orange-400 font-semibold whitespace-nowrap">
                          Ouvrir
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const returnPath = user.role === 'employee' ? '/employee' : '/app';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Minimal Dedicated 3-Zone Private Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Brand + Private Workspace Identifier */}
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo className="h-8 w-auto shrink-0" />
          <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
            /
          </span>
          <span className="text-xs sm:text-sm font-semibold text-[#0F2A44] dark:text-white whitespace-nowrap truncate">
            Poste Privé Scan FOR-INS-004
          </span>
        </div>

        {/* Zone 2: Clean Unboxed Operator Metadata */}
        <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
          <span className="font-semibold text-slate-800 dark:text-slate-200">{user.name}</span>
          <span aria-hidden="true">·</span>
          <span>{t(`role.${user.role}`)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{syncState.storageEngine}</span>
        </div>

        {/* Zone 3: Functional Workstation Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Network & Auto-Sync Status */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSyncOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                !syncState.online
                  ? 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : syncState.syncing || totalPending > 0
                    ? 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-400'
              }`}
              aria-label="Statut réseau et synchronisation"
            >
              {syncState.syncing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : !syncState.online ? (
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Wifi className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {syncState.syncing
                  ? 'Synchro…'
                  : !syncState.online
                    ? 'Hors ligne'
                    : totalPending > 0
                      ? `En attente (${totalPending})`
                      : 'En ligne'}
              </span>
            </button>

            {syncOpen && (
              <div className="absolute end-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-50 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-bold text-[#0F2A44] dark:text-white">
                    Stockage {syncState.storageEngine}
                  </span>
                  <span className={syncState.online ? 'text-emerald-600' : 'text-red-600'}>
                    {syncState.online ? 'Connecté' : 'Hors ligne'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Fiches FOR-INS-004 en attente</span>
                  <span className="font-mono font-bold tabular-nums">
                    {syncState.pendingInspections.length}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={syncState.syncing}
                  onClick={() => void handleManualSync()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncState.syncing ? 'animate-spin' : ''}`} />
                  <span>Synchroniser maintenant</span>
                </button>
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
            {(['fr', 'ar', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-2 py-1 text-xs font-semibold rounded ${
                  lang === code
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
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
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-label="Basculer le thème"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <Link
            to={returnPath}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{user.role === 'employee' ? 'Portail' : 'Back-office'}</span>
          </Link>

          <button
            type="button"
            onClick={handleLockWorkspace}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            title="Verrouiller le poste de scan"
          >
            <Lock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Verrouiller</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLogoutPrivate()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0"
            aria-label="Fermer la session Scan"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Quitter</span>
          </button>
        </div>
      </header>

      {/* Main Isolated Scanner & FOR-INS-004 Workspace OR Lock Overlay */}
      {screenLocked ? (
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-base text-[#0F2A44] dark:text-white">
                  Poste Scan verrouillé
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {user.name} · {user.email}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Les fiches FOR-INS-004 restent sauvegardées dans {syncState.storageEngine}. Saisissez votre mot de passe pour reprendre la session.
            </p>

            {!syncState.online && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                Mode hors ligne détecté : la vérification du mot de passe requiert une connexion serveur.
              </div>
            )}

            {unlockError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {unlockError}
              </div>
            )}

            <form onSubmit={handleUnlockWorkspace} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Mot de passe</label>
                <input
                  required
                  type="password"
                  autoFocus
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={unlocking}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{unlocking ? 'Vérification…' : 'Déverrouiller'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogoutPrivate()}
                  className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  Changer d’opérateur
                </button>
              </div>
            </form>
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 sm:p-6 lg:p-8">
          <InspectionScannerPage privateMode />
        </main>
      )}
    </div>
  );
}

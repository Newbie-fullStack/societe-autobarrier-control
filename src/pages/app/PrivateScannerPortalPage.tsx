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
import { InstallScanAppButton } from '../../components/ui/InstallScanAppButton.tsx';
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
      <div className="min-h-screen flex items-center justify-center bg-[#F2F4F7] dark:bg-[#090D14] text-sm font-mono text-zinc-500 dark:text-zinc-400">
        Vérification de la session privée Scan…
      </div>
    );
  }

  // Private Authentication Gate when unauthenticated
  if (!user) {
    return (
      <div className="min-h-screen bg-[#F2F4F7] dark:bg-[#090D14] text-zinc-900 dark:text-zinc-100 flex flex-col">
        <header className="h-16 border-b border-zinc-800 bg-[#0B111A] text-white px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-white rounded px-2 py-1 shrink-0">
              <BrandLogo className="h-7 w-auto" />
            </div>
            <span className="text-zinc-600 hidden sm:inline" aria-hidden="true">
              /
            </span>
            <span className="text-xs sm:text-sm font-mono font-medium text-zinc-300 whitespace-nowrap truncate">
              Poste Privé Scan · FOR-INS-004
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <InstallScanAppButton
              variant="primary"
              label="Télécharger App Scan"
              className="min-h-[40px]"
            />
            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md border border-zinc-700 bg-[#111824] text-zinc-200 hover:bg-zinc-800"
              aria-label="Basculer le thème"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md border border-zinc-700 bg-[#111824] text-zinc-200 text-xs font-medium hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Accueil</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-10">
          <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Zone: Private Operational Overview */}
            <div className="lg:col-span-6 flex flex-col justify-between bg-[#0B111A] text-white rounded-lg p-7 sm:p-10 border border-zinc-800">
              <div className="space-y-6">
                <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-orange-400">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Accès restreint · Tri & Contrôle Qualité</span>
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-balance">
                  Poste privé de scan code-barres & traçabilité FOR-INS-004
                </h1>

                <p className="text-sm text-zinc-400 leading-relaxed">
                  Interface atelier dédiée aux inspecteurs, contrôleurs qualité et superviseurs pour la lecture GALIA / Odette hors ligne et l’édition des fiches journalières.
                </p>

                <div className="pt-5 border-t border-zinc-800 space-y-3.5 text-xs text-zinc-300">
                  <div className="flex items-start gap-2.5">
                    <ScanBarcode className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                    <span>
                      Extraction dynamique et variable de l’ID client (P), quantité (Q), N° de lot (H) et fournisseur (30S).
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <WifiOff className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                    <span>
                      Continuité hors ligne complète dans IndexedDB avec synchronisation chiffrée dès le retour réseau.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                    <span>
                      Cloisonnement strict par usine et verrouillage rapide du terminal entre équipes.
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-5 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-zinc-500 font-mono">
                  AUTOBARRIER · FOR-INS-004
                </span>
                <InstallScanAppButton
                  variant="secondary"
                  label="Installer sur téléphone"
                />
              </div>
            </div>

            {/* Right Zone: Dedicated Private Sign-In Form */}
            <div className="lg:col-span-6 bg-white dark:bg-[#111824] rounded-lg border border-zinc-200 dark:border-zinc-800 p-7 sm:p-9 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-orange-600 dark:text-orange-400 mb-2">
                <Lock className="w-3.5 h-3.5" />
                <span>Authentification poste Scan</span>
              </div>
              <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white mb-1.5">
                Ouvrir une session privée
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-6">
                Connectez-vous avec vos identifiants AutoBarrière pour accéder directement au scanner hors ligne sans passer par l’administration RH.
              </p>

              {authError && (
                <div className="mb-4 p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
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
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] focus:outline-none focus:border-orange-500"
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
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] focus:outline-none focus:border-orange-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{authSubmitting ? 'Ouverture du poste…' : 'Accéder au poste Scan'}</span>
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowPresets((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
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
                        className="w-full text-start px-3 py-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 hover:border-orange-500 dark:hover:border-orange-500 flex items-center justify-between gap-3 text-xs transition-colors"
                      >
                        <div>
                          <div className="font-semibold text-zinc-950 dark:text-white">
                            {preset.label}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-400">{preset.email}</div>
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
    <div className="min-h-screen bg-[#F2F4F7] dark:bg-[#090D14] text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Minimal Dedicated 3-Zone Private Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-[#0B111A] text-white border-b border-zinc-800 px-3 sm:px-6 flex items-center justify-between gap-3">
        {/* Zone 1: Brand + Private Workspace Identifier */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-white rounded px-2 py-1 shrink-0">
            <BrandLogo className="h-6 w-auto" />
          </div>
          <span className="text-zinc-600 hidden sm:inline" aria-hidden="true">
            /
          </span>
          <span className="text-xs sm:text-sm font-mono font-semibold text-zinc-100 whitespace-nowrap truncate">
            Poste Privé Scan FOR-INS-004
          </span>
        </div>

        {/* Zone 2: Clean Unboxed Operator Metadata */}
        <div className="hidden xl:flex items-center gap-2 text-xs text-zinc-400 whitespace-nowrap truncate">
          <span className="font-semibold text-zinc-100">{user.name}</span>
          <span aria-hidden="true">·</span>
          <span>{t(`role.${user.role}`)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-orange-400">{syncState.storageEngine}</span>
        </div>

        {/* Zone 3: Functional Workstation Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <InstallScanAppButton
            variant="primary"
            label="App Mobile"
            className="min-h-[40px]"
          />

          {/* Network & Auto-Sync Status */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSyncOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                !syncState.online
                  ? 'border-red-800 bg-red-950/60 text-red-300'
                  : syncState.syncing || totalPending > 0
                    ? 'border-amber-800 bg-amber-950/60 text-amber-300'
                    : 'border-zinc-700 bg-[#111824] hover:bg-zinc-800 text-emerald-400'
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
              <span className="hidden sm:inline font-mono">
                {syncState.syncing
                  ? 'Synchro…'
                  : !syncState.online
                    ? 'Hors ligne'
                    : totalPending > 0
                      ? `Attente (${totalPending})`
                      : 'En ligne'}
              </span>
            </button>

            {syncOpen && (
              <div className="absolute end-0 mt-2 w-72 bg-white dark:bg-[#111824] text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl z-50 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
                  <span className="font-bold">Stockage {syncState.storageEngine}</span>
                  <span className={syncState.online ? 'text-emerald-600' : 'text-red-600'}>
                    {syncState.online ? 'Connecté' : 'Hors ligne'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                  <span>Fiches FOR-INS-004 en attente</span>
                  <span className="font-mono font-bold tabular-nums">
                    {syncState.pendingInspections.length}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={syncState.syncing}
                  onClick={() => void handleManualSync()}
                  className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white font-semibold disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncState.syncing ? 'animate-spin' : ''}`} />
                  <span>Synchroniser maintenant</span>
                </button>
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center gap-1 bg-[#111824] border border-zinc-800 p-1 rounded-md">
            {(['fr', 'ar', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-2 py-1 text-xs font-mono font-semibold rounded ${
                  lang === code
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md border border-zinc-700 bg-[#111824] text-zinc-200 hover:bg-zinc-800"
            aria-label="Basculer le thème"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <Link
            to={returnPath}
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md border border-zinc-700 bg-[#111824] text-zinc-200 text-xs font-medium hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{user.role === 'employee' ? 'Portail' : 'Back-office'}</span>
          </Link>

          <button
            type="button"
            onClick={handleLockWorkspace}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md border border-zinc-700 bg-[#111824] text-zinc-200 text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap shrink-0"
            title="Verrouiller le poste de scan"
          >
            <Lock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Verrouiller</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLogoutPrivate()}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md text-xs font-semibold text-red-400 hover:bg-red-950/60 whitespace-nowrap shrink-0"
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
          <div className="max-w-md w-full bg-white dark:bg-[#111824] border border-zinc-200 dark:border-zinc-800 rounded-lg p-7 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-md bg-orange-600 text-white flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-base text-zinc-950 dark:text-white">
                  Poste Scan verrouillé
                </h2>
                <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                  {user.name} · {user.email}
                </p>
              </div>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Les fiches FOR-INS-004 restent sauvegardées dans {syncState.storageEngine}. Saisissez votre mot de passe pour reprendre la session.
            </p>

            {!syncState.online && (
              <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                Mode hors ligne détecté : la vérification du mot de passe requiert une connexion serveur.
              </div>
            )}

            {unlockError && (
              <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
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
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={unlocking}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{unlocking ? 'Vérification…' : 'Déverrouiller'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogoutPrivate()}
                  className="min-h-[44px] px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                >
                  Changer d’opérateur
                </button>
              </div>
            </form>
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-6 lg:p-8">
          <InspectionScannerPage privateMode />
        </main>
      )}
    </div>
  );
}

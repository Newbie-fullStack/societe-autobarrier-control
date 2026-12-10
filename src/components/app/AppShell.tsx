import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  Briefcase,
  CalendarClock,
  CalendarOff,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Factory,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ScanBarcode,
  Settings,
  Sun,
  Trash2,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFactoryFilter } from '../../context/FactoryFilterContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useI18n } from '../../i18n/I18nContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  checkNetworkReachability,
  removePendingAttendanceBatch,
  syncPendingAttendances,
  useNetworkSync,
} from '../../lib/attendanceSync.ts';
import { BrandLogo } from '../ui/BrandLogo.tsx';
import type { Role } from '../../shared/types.ts';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  read: boolean;
  linkTo: string;
  createdAt: string;
}

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/app', labelKey: 'app.dashboard', icon: LayoutDashboard, roles: ['super_admin', 'hr_manager', 'supervisor', 'factory_manager'], end: true },
  { to: '/app/factories', labelKey: 'app.factories', icon: Factory, roles: ['super_admin', 'hr_manager', 'supervisor', 'factory_manager'] },
  { to: '/app/employees', labelKey: 'app.employees', icon: Users, roles: ['super_admin', 'hr_manager', 'supervisor', 'factory_manager'] },
  { to: '/app/assignments', labelKey: 'app.assignments', icon: UserCheck, roles: ['super_admin', 'hr_manager', 'supervisor', 'factory_manager'] },
  { to: '/app/schedules', labelKey: 'app.schedules', icon: CalendarClock, roles: ['super_admin', 'hr_manager', 'supervisor', 'factory_manager'] },
  { to: '/app/attendances', labelKey: 'app.attendances', icon: CheckSquare, roles: ['super_admin', 'hr_manager', 'supervisor', 'factory_manager'] },
  { to: '/app/inspections', labelKey: 'app.inspections', icon: ScanBarcode, roles: ['super_admin', 'hr_manager', 'supervisor', 'factory_manager'] },
  { to: '/app/leaves', labelKey: 'app.leaves', icon: CalendarOff, roles: ['super_admin', 'hr_manager', 'supervisor'] },
  { to: '/app/evaluations', labelKey: 'app.evaluations', icon: Award, roles: ['super_admin', 'hr_manager', 'supervisor', 'factory_manager'] },
  { to: '/app/incidents', labelKey: 'app.incidents', icon: AlertTriangle, roles: ['super_admin', 'hr_manager', 'supervisor', 'factory_manager'] },
  { to: '/app/recruitment', labelKey: 'app.recruitment', icon: Briefcase, roles: ['super_admin', 'hr_manager'] },
  { to: '/app/staff-requests', labelKey: 'app.staffRequests', icon: ClipboardList, roles: ['super_admin', 'hr_manager', 'factory_manager'] },
  { to: '/app/billing', labelKey: 'app.billing', icon: FileSpreadsheet, roles: ['super_admin', 'hr_manager', 'factory_manager'] },
  { to: '/app/reports', labelKey: 'app.reports', icon: BarChart3, roles: ['super_admin', 'hr_manager'] },
  { to: '/app/audit-logs', labelKey: 'app.auditLogs', icon: History, roles: ['super_admin', 'hr_manager'] },
  { to: '/app/settings', labelKey: 'app.settings', icon: Settings, roles: ['super_admin', 'hr_manager'] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const syncState = useNetworkSync();
  const { factories, selectedFactoryId, setSelectedFactoryId } = useFactoryFilter();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    apiFetch<{ data: NotificationItem[] }>('/notifications')
      .then((res) => setNotifications(res.data))
      .catch(() => null);
  }, [location.pathname]);

  useEffect(() => {
    const onSynced = (ev: Event) => {
      const detail = (ev as CustomEvent<{ syncedBatches?: number }>).detail;
      const count = detail?.syncedBatches ?? 1;
      showToast(`Synchronisation automatique effectuée (${count} lot(s) de pointage transmis).`);
    };
    const onInspSynced = (ev: Event) => {
      const detail = (ev as CustomEvent<{ syncedSheets?: number }>).detail;
      const count = detail?.syncedSheets ?? 1;
      showToast(`Synchronisation effectuée (${count} fiche(s) FOR-INS-004 transmise(s)).`);
    };
    window.addEventListener('ab:attendance-synced', onSynced);
    window.addEventListener('ab:inspections-synced', onInspSynced);
    return () => {
      window.removeEventListener('ab:attendance-synced', onSynced);
      window.removeEventListener('ab:inspections-synced', onInspSynced);
    };
  }, [showToast]);

  const totalPendingItems =
    syncState.pendingBatches.length + syncState.pendingInspections.length;

  const handleManualSync = async () => {
    const ok = await checkNetworkReachability();
    if (!ok) {
      showToast(
        `Réseau toujours indisponible. Données conservées dans ${syncState.storageEngine}.`,
        'info',
      );
      return;
    }
    const res = await syncPendingAttendances();
    if (res.syncedBatches > 0 || res.syncedSheets > 0) {
      setSyncOpen(false);
    } else if (res.remainingBatches === 0 && res.remainingSheets === 0) {
      showToast('Connexion active · Pointages et fiches FOR-INS-004 synchronisés.');
    } else {
      showToast('Certains éléments restent en attente de synchronisation.', 'error');
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markRead = async (id: string, linkTo: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: 'POST' }).catch(() => null);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setNotifOpen(false);
    navigate(linkTo);
  };

  const allowedNav = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));
  const currentNav = allowedNav.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );

  const handleLogout = async () => {
    await logout();
    navigate('/connexion');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col border-e border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          {!collapsed && (
            <Link to="/" className="flex items-center min-w-0" aria-label="AutoBarrier Accueil">
              <BrandLogo className="h-8 w-auto" />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Réduire la barre latérale"
          >
            {collapsed ? <ChevronRight className="w-4 h-4 rtl:rotate-180" /> : <ChevronLeft className="w-4 h-4 rtl:rotate-180" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {allowedNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={t(item.labelKey)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0F2A44] text-white dark:bg-orange-500'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`
              }
            >
              <item.icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {!collapsed && user && (
            <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-bold truncate">{user.name}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {t(`role.${user.role}`)}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{t('common.logout')}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-72 bg-white dark:bg-slate-900 h-full border-e border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <BrandLogo className="h-8 w-auto" />
              <button type="button" onClick={() => setMobileOpen(false)} className="p-2">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {allowedNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      isActive
                        ? 'bg-[#0F2A44] text-white dark:bg-orange-500'
                        : 'text-slate-600 dark:text-slate-300'
                    }`
                  }
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span>{t(item.labelKey)}</span>
                </NavLink>
              ))}
            </nav>
            <div className="p-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('common.logout')}</span>
              </button>
            </div>
          </div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 dark:text-slate-400 truncate hidden md:block">
              <span>AutoBarrière</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {currentNav ? t(currentNav.labelKey) : t('app.dashboard')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Global Factory Selector */}
            {factories.length > 0 && (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 shrink-0">
                <Factory className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                <select
                  aria-label="Sélecteur d'usine globale"
                  value={selectedFactoryId}
                  disabled={factories.length === 1}
                  onChange={(e) => setSelectedFactoryId(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-900 dark:text-white focus:outline-none max-w-[140px] sm:max-w-[200px] truncate cursor-pointer disabled:cursor-default"
                >
                  {factories.length > 1 && (
                    <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                      Toutes les usines ({factories.length})
                    </option>
                  )}
                  {factories.map((f) => (
                    <option
                      key={f.id}
                      value={f.id}
                      className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    >
                      {f.name} ({f.city})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Network Status & Auto-Sync Indicator */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setSyncOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  !syncState.online
                    ? 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    : syncState.syncing || totalPendingItems > 0
                      ? 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-400'
                }`}
                aria-label="Statut réseau et synchronisation hors ligne"
              >
                {syncState.syncing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : !syncState.online ? (
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                ) : totalPendingItems > 0 ? (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Wifi className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {syncState.syncing
                    ? 'Synchro…'
                    : !syncState.online
                      ? 'Hors ligne'
                      : totalPendingItems > 0
                        ? 'En attente'
                        : 'En ligne'}
                </span>
                {(syncState.pendingRecordsCount + syncState.pendingInspections.length) > 0 && (
                  <span className="font-mono tabular-nums">
                    ({syncState.pendingRecordsCount + syncState.pendingInspections.length})
                  </span>
                )}
              </button>

              {syncOpen && (
                <div className="absolute end-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-50 p-4 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-bold text-[#0F2A44] dark:text-white">
                      Réseau & Stockage {syncState.storageEngine}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        syncState.online
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {syncState.online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                      <span>{syncState.online ? 'Connecté' : 'Hors ligne'}</span>
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {syncState.online
                      ? `Stockage local ${syncState.storageEngine} actif avec synchronisation automatique des pointages et fiches FOR-INS-004.`
                      : `Connexion interrompue. Pointages et fiches FOR-INS-004 sont persistés dans ${syncState.storageEngine} et seront synchronisés automatiquement au retour du réseau.`}
                  </p>

                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Stockage local</span>
                      <span className="font-mono font-bold text-[#0F2A44] dark:text-orange-400">
                        {syncState.storageEngine} ({syncState.cachedFactoriesCount} usine(s))
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Pointages en file</span>
                      <span className="font-mono font-bold tabular-nums">
                        {syncState.pendingRecordsCount} agent(s) · {syncState.pendingBatches.length} lot(s)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Fiches FOR-INS-004</span>
                      <span className="font-mono font-bold tabular-nums">
                        {syncState.pendingInspections.length} en attente
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Dernière synchro</span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
                        {syncState.lastSyncedAt
                          ? new Date(syncState.lastSyncedAt).toLocaleTimeString('fr-FR')
                          : 'Aucune récente'}
                      </span>
                    </div>
                  </div>

                  {syncState.pendingBatches.length > 0 && (
                    <div className="max-h-28 overflow-y-auto space-y-1 text-[11px]">
                      {syncState.pendingBatches.map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200"
                        >
                          <span className="truncate">{b.factoryName}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono tabular-nums">
                              {b.date} ({b.records.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => void removePendingAttendanceBatch(b.id)}
                              className="p-0.5 hover:text-red-600"
                              aria-label={`Supprimer lot ${b.factoryName} ${b.date}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {syncState.lastError && (
                    <div className="text-[11px] text-red-600 dark:text-red-400">{syncState.lastError}</div>
                  )}

                  <button
                    type="button"
                    disabled={syncState.syncing}
                    onClick={handleManualSync}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncState.syncing ? 'animate-spin' : ''}`} />
                    <span>
                      {syncState.syncing
                        ? 'Synchronisation…'
                        : totalPendingItems > 0
                          ? 'Synchroniser maintenant'
                          : 'Vérifier la connexion'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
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
              aria-label="Thème"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -end-1 w-4 h-4 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute end-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-50 p-3 space-y-2">
                  <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-bold">Notifications</span>
                    <span className="text-xs text-slate-500 tabular-nums">{unreadCount} non lue(s)</span>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="text-xs text-slate-500 py-4 text-center">Aucune notification</div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto space-y-1.5">
                      {notifications.slice(0, 6).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => markRead(n.id, n.linkTo)}
                          className={`w-full text-start p-2.5 rounded-lg text-xs transition-colors ${
                            n.read
                              ? 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                              : 'bg-orange-50/70 dark:bg-orange-950/30 text-slate-900 dark:text-white font-medium'
                          }`}
                        >
                          <div className="font-semibold mb-0.5">{n.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{n.message}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Link
              to="/"
              className="hidden md:inline-flex px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {t('common.backToSite')}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

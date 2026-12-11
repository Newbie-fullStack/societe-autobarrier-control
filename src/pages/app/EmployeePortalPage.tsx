import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  CalendarClock,
  CalendarOff,
  CheckSquare,
  FileText,
  LogOut,
  Moon,
  Plus,
  ScanBarcode,
  Sun,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useI18n } from '../../i18n/I18nContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { useNetworkSync } from '../../lib/attendanceSync.ts';
import { idbGetCache, idbSetCache } from '../../lib/offlineDb.ts';
import { StatusText } from '../../components/ui/StatusText.tsx';
import { BrandLogo } from '../../components/ui/BrandLogo.tsx';
import { InstallScanAppButton } from '../../components/ui/InstallScanAppButton.tsx';
import { InspectionScannerPage } from './InspectionScannerPage.tsx';
import type { Employee, Evaluation, LeaveRequest } from '../../shared/types.ts';

interface EnrichedEmployee extends Employee {
  currentFactoryName: string | null;
  currentFactoryCity: string | null;
  currentShiftName: string | null;
  positionTitle: string;
}

interface EmployeeAssignment {
  id: string;
  factoryName: string;
  factoryCity: string;
  lineName: string;
  positionTitle: string;
  shiftName: string;
  startDate: string;
  status: string;
}

interface EmployeeAttendance {
  id: string;
  date: string;
  status: string;
  checkIn: string | null;
  checkOut: string | null;
  normalHours: number;
  overtimeHours: number;
  factoryName: string;
  shiftName: string;
}

export function EmployeePortalPage() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();

  const syncState = useNetworkSync();
  const [tab, setTab] = useState<'profile' | 'scanner' | 'attendances' | 'leaves' | 'documents'>('profile');
  const [profile, setProfile] = useState<EnrichedEmployee | null>(null);
  const [assignments, setAssignments] = useState<EmployeeAssignment[]>([]);
  const [attendances, setAttendances] = useState<EmployeeAttendance[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [loading, setLoading] = useState(true);

  const [leaveForm, setLeaveForm] = useState({
    type: 'Congé annuel' as LeaveRequest['type'],
    startDate: '2026-12-21',
    endDate: '2026-12-23',
    daysCount: 3,
    reason: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [empRes, asgRes, attRes, lrRes, evRes] = await Promise.all([
        apiFetch<{ data: EnrichedEmployee[] }>('/employees'),
        apiFetch<{ data: EmployeeAssignment[] }>('/assignments'),
        apiFetch<{ data: EmployeeAttendance[] }>('/attendances'),
        apiFetch<{ data: LeaveRequest[] }>('/leave-requests'),
        apiFetch<{ data: Evaluation[] }>('/evaluations'),
      ]);
      const p = empRes.data[0] || null;
      setProfile(p);
      setAssignments(asgRes.data);
      setAttendances(attRes.data);
      setLeaves(lrRes.data);
      setEvaluations(evRes.data);
      void idbSetCache('employee_portal_snapshot', {
        profile: p,
        assignments: asgRes.data,
        attendances: attRes.data,
        leaves: lrRes.data,
        evaluations: evRes.data,
      });
    } catch {
      const cached = await idbGetCache<{
        profile: EnrichedEmployee | null;
        assignments: EmployeeAssignment[];
        attendances: EmployeeAttendance[];
        leaves: LeaveRequest[];
        evaluations: Evaluation[];
      }>('employee_portal_snapshot');
      if (cached) {
        setProfile(cached.profile);
        setAssignments(cached.assignments || []);
        setAttendances(cached.attendances || []);
        setLeaves(cached.leaves || []);
        setEvaluations(cached.evaluations || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/connexion');
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/leave-requests', {
        method: 'POST',
        body: JSON.stringify(leaveForm),
      });
      showToast('Demande de congé transmise au service RH.');
      setLeaveForm((f) => ({ ...f, reason: '' }));
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur envoi demande', 'error');
    }
  };

  const activeAssignment = assignments.find((a) => a.status === 'active') || assignments[0];
  const totalNormal = attendances.reduce((s, a) => s + a.normalHours, 0);
  const totalOvertime = attendances.reduce((s, a) => s + a.overtimeHours, 0);

  return (
    <div className="min-h-screen bg-[#F2F4F7] dark:bg-[#070B12] text-zinc-900 dark:text-zinc-100 flex flex-col">
      <header className="sticky top-0 z-30 h-16 bg-[#0B111A] ab-grid-subtle text-white border-b border-zinc-800/90 px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="flex items-center shrink-0" aria-label="AutoBarrier Accueil">
            <div className="bg-white rounded-md px-2 py-1">
              <BrandLogo className="h-6 w-auto" />
            </div>
          </Link>
          <span className="text-zinc-600" aria-hidden="true">/</span>
          <span className="text-xs sm:text-sm font-medium text-zinc-200 truncate">
            Espace Salarié
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <InstallScanAppButton variant="secondary" label="Télécharger App Scan" />
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap ${
              syncState.online
                ? 'border-emerald-800 bg-emerald-950/50 text-emerald-300'
                : 'border-amber-800 bg-amber-950/50 text-amber-300'
            }`}
          >
            {syncState.online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {syncState.online ? 'En ligne' : `Hors ligne · ${syncState.storageEngine}`}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-1 rounded-md">
            {(['fr', 'ar', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-2 py-1 text-xs font-semibold rounded ${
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
            className="p-2 rounded-md border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500"
            aria-label="Thème"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold text-red-400 hover:bg-red-950/40"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">{t('common.logout')}</span>
          </button>
        </div>
      </header>

      <main className="ab-animate-in flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Employee Header Card */}
        <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-[#0B111A] dark:bg-orange-600 text-white font-display font-bold flex items-center justify-center text-base">
              {user?.avatarInitials || 'AB'}
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                {profile ? `${profile.firstName} ${profile.lastName}` : user?.name}
              </h1>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                <span className="font-mono">{profile?.matricule || '—'}</span>
                <span className="mx-1.5">·</span>
                <span>{profile?.positionTitle || 'Opérateur Industriel'}</span>
                <span className="mx-1.5">·</span>
                <span>Contrat {profile?.contractType || 'CDI'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div>
              <div className="text-[11px] text-zinc-500">Solde congés</div>
              <div className="font-mono font-bold text-lg text-zinc-950 dark:text-white tabular-nums">
                {profile?.leaveBalanceDays ?? 0} j
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Heures cumulées</div>
              <div className="font-mono font-bold text-lg text-orange-600 dark:text-orange-400 tabular-nums">
                {totalNormal + totalOvertime} h
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 bg-zinc-200/80 dark:bg-[#0F1722] border border-zinc-300 dark:border-zinc-800/90 rounded-lg overflow-x-auto">
          {[
            { id: 'profile', label: t('emp.myProfile'), icon: User },
            { id: 'scanner', label: t('emp.scanner'), icon: ScanBarcode },
            { id: 'attendances', label: t('emp.myAttendances'), icon: CheckSquare },
            { id: 'leaves', label: t('emp.myLeaves'), icon: CalendarOff },
            { id: 'documents', label: t('emp.myDocuments'), icon: FileText },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`flex-1 min-w-[130px] inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#0B111A] dark:bg-orange-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="ab-cockpit-panel h-64 rounded-lg bg-white dark:bg-[#0F1722] border border-zinc-200 dark:border-zinc-800/90 flex items-center justify-center text-xs font-mono text-zinc-500">
            Chargement de votre espace salarié…
          </div>
        ) : (
          <>
            {tab === 'scanner' && <InspectionScannerPage embedded />}

            {tab === 'profile' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 space-y-4">
                  <div className="flex items-center gap-2 font-display font-bold text-base">
                    <CalendarClock className="w-4 h-4 text-orange-600" />
                    <span>Mission & Planning Actuel</span>
                  </div>
                  {activeAssignment ? (
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between py-2 border-b border-zinc-200 dark:border-zinc-800">
                        <span className="text-zinc-500">Usine d’affectation</span>
                        <span className="font-semibold">{activeAssignment.factoryName}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-zinc-200 dark:border-zinc-800">
                        <span className="text-zinc-500">Ville</span>
                        <span>{activeAssignment.factoryCity}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-zinc-200 dark:border-zinc-800">
                        <span className="text-zinc-500">Ligne</span>
                        <span>{activeAssignment.lineName}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-zinc-200 dark:border-zinc-800">
                        <span className="text-zinc-500">Équipe / Shift</span>
                        <span className="font-semibold text-orange-600 dark:text-orange-400">
                          {activeAssignment.shiftName}
                        </span>
                      </div>
                      <div className="flex justify-between py-2">
                        <span className="text-zinc-500">Date de début</span>
                        <span className="font-mono text-xs">{activeAssignment.startDate}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-500">Aucune mission active actuellement.</p>
                  )}
                </div>

                <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 space-y-4">
                  <div className="flex items-center gap-2 font-display font-bold text-base">
                    <User className="w-4 h-4 text-zinc-900 dark:text-zinc-300" />
                    <span>Informations Collaborateur</span>
                  </div>
                  {profile && (
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between py-2 border-b border-zinc-200 dark:border-zinc-800">
                        <span className="text-zinc-500">CIN</span>
                        <span className="font-mono">{profile.cin}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-zinc-200 dark:border-zinc-800">
                        <span className="text-zinc-500">Téléphone</span>
                        <span className="font-mono">{profile.phone}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-zinc-200 dark:border-zinc-800">
                        <span className="text-zinc-500">Ville</span>
                        <span>{profile.city}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-zinc-200 dark:border-zinc-800">
                        <span className="text-zinc-500">Date d’embauche</span>
                        <span className="font-mono text-xs">{profile.hireDate}</span>
                      </div>
                      <div className="pt-1">
                        <div className="text-xs text-zinc-500 mb-1">Compétences & Machines</div>
                        <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          {[...profile.skills, ...profile.machines].join(' · ') || 'Polyvalent'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'attendances' && (
              <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-hidden">
                <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
                  <h2 className="font-display font-bold text-base">Historique des pointages</h2>
                  <div className="text-xs text-zinc-500 font-mono tabular-nums">
                    Normales : <strong>{totalNormal} h</strong> · Heures sup. : <strong>{totalOvertime} h</strong>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-zinc-900 dark:bg-[#080C14] text-zinc-100 text-[11px] uppercase tracking-wider font-mono border-b border-zinc-800">
                      <tr>
                        <th className="text-start px-4 py-3 font-semibold">Date</th>
                        <th className="text-start px-4 py-3 font-semibold">Site</th>
                        <th className="text-start px-4 py-3 font-semibold">Équipe</th>
                        <th className="text-start px-4 py-3 font-semibold">Statut</th>
                        <th className="text-end px-4 py-3 font-semibold">H. Norm</th>
                        <th className="text-end px-4 py-3 font-semibold">H. Sup</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {attendances.slice(0, 30).map((att) => (
                        <tr key={att.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                          <td className="px-4 py-3 font-mono text-xs tabular-nums">{att.date}</td>
                          <td className="px-4 py-3 text-xs">{att.factoryName}</td>
                          <td className="px-4 py-3 text-xs text-zinc-500">{att.shiftName}</td>
                          <td className="px-4 py-3">
                            <StatusText status={att.status} label={t(`status.${att.status}`)} />
                          </td>
                          <td className="px-4 py-3 text-end font-mono tabular-nums">{att.normalHours} h</td>
                          <td className="px-4 py-3 text-end font-mono tabular-nums text-orange-600 dark:text-orange-400">
                            {att.overtimeHours} h
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'leaves' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleSubmitLeave}
                  className="lg:col-span-5 ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 space-y-4 h-fit"
                >
                  <h2 className="font-display font-bold text-base">Demander un congé</h2>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Type de congé</label>
                    <select
                      value={leaveForm.type}
                      onChange={(e) => setLeaveForm({ ...leaveForm, type: e.target.value as LeaveRequest['type'] })}
                      className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]"
                    >
                      <option value="Congé annuel">Congé annuel</option>
                      <option value="Événement familial">Événement familial</option>
                      <option value="Maladie">Maladie</option>
                      <option value="Sans solde">Sans solde</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Date début</label>
                      <input
                        type="date"
                        required
                        value={leaveForm.startDate}
                        onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Date fin</label>
                      <input
                        type="date"
                        required
                        value={leaveForm.endDate}
                        onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nombre de jours</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      required
                      value={leaveForm.daysCount}
                      onChange={(e) => setLeaveForm({ ...leaveForm, daysCount: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Motif</label>
                    <textarea
                      rows={3}
                      required
                      value={leaveForm.reason}
                      onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                      placeholder="Précisez la raison de votre demande…"
                      className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Envoyer la demande</span>
                  </button>
                </form>

                <div className="lg:col-span-7 ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-hidden">
                  <div className="p-5 border-b border-zinc-200 dark:border-zinc-800">
                    <h2 className="font-display font-bold text-base">Mes demandes de congés</h2>
                  </div>
                  {leaves.length === 0 ? (
                    <div className="p-8 text-center text-sm text-zinc-500">Aucune demande soumise.</div>
                  ) : (
                    <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {leaves.map((l) => (
                        <div key={l.id} className="p-4 flex items-center justify-between gap-4">
                          <div>
                            <div className="font-semibold text-sm">{l.type}</div>
                            <div className="text-xs text-zinc-500 font-mono mt-0.5 tabular-nums">
                              Du {l.startDate} au {l.endDate} ({l.daysCount} jour(s))
                            </div>
                            {l.reason && <div className="text-xs text-zinc-400 mt-1">{l.reason}</div>}
                          </div>
                          <StatusText status={l.status} label={t(`status.${l.status}`)} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'documents' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 space-y-4">
                  <div className="flex items-center gap-2 font-display font-bold text-base">
                    <FileText className="w-4 h-4 text-zinc-900 dark:text-orange-400" />
                    <span>Dossier Administratif</span>
                  </div>
                  <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {(profile?.documents || []).map((doc) => (
                      <div key={doc.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-medium">{doc.label}</div>
                          <div className="text-xs text-zinc-500 font-mono">
                            {doc.type} · {doc.fileName}
                          </div>
                        </div>
                        {doc.expiresAt && (
                          <span className="text-xs font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                            Exp. {doc.expiresAt}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 space-y-4">
                  <div className="flex items-center gap-2 font-display font-bold text-base">
                    <Award className="w-4 h-4 text-orange-600" />
                    <span>Mes Évaluations Terrain</span>
                  </div>
                  {evaluations.length === 0 ? (
                    <p className="text-sm text-zinc-500">Aucune évaluation publiée pour le moment.</p>
                  ) : (
                    <div className="space-y-3">
                      {evaluations.map((ev) => (
                        <div key={ev.id} className="p-4 rounded-md border border-zinc-200 dark:border-zinc-800">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-mono text-zinc-500">Période {ev.period}</span>
                            <span className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {ev.averageScore} / 5
                            </span>
                          </div>
                          <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-2">{ev.comments}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

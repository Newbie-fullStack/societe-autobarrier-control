import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CalendarOff,
  FileWarning,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFactoryFilter } from '../../context/FactoryFilterContext.tsx';
import { AdvancedFiltersPanel } from '../../components/app/AdvancedFiltersPanel.tsx';

interface FactorySeriesMeta {
  id: string;
  name: string;
  shortName: string;
  city: string;
  avgRate: number;
}

interface WorkshopQuotaAlert {
  lineId: string;
  lineCode: string;
  lineName: string;
  factoryId: string;
  factoryName: string;
  factoryCity: string;
  assignedTotal: number;
  totalQuota: number;
  totalExcess: number;
  maxExcess: number;
  severity: 'critical' | 'warning';
  exceededShifts: Array<{
    shiftId: string;
    shiftLabel: string;
    assigned: number;
    quota: number;
    excess: number;
  }>;
}

interface DashboardStats {
  kpis: {
    totalEmployees: number;
    onMissionCount: number;
    availableCount: number;
    attendanceRate: number;
    absentToday: number;
    unfilledPositions: number;
    pendingApplications: number;
    expiringDocsCount: number;
    pendingLeaves: number;
    latestDate: string;
  };
  quotaAlerts?: WorkshopQuotaAlert[];
  attendanceTrend: Array<{ date: string; rate: number; present: number; absent: number }>;
  attendanceByFactory: {
    factories: FactorySeriesMeta[];
    series: Array<Record<string, string | number | null>>;
  };
  headcountByFactory: Array<{
    factoryId: string;
    name: string;
    fullName: string;
    assigned: number;
    quota: number;
    unfilled: number;
  }>;
  categorySplit: Array<{ name: string; value: number }>;
}

const PIE_COLORS = ['#0F2A44', '#F97316'];
const FACTORY_COLORS = ['#0F2A44', '#F97316', '#0284C7', '#16A34A', '#7C3AED', '#DC2626'];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    name?: string;
    value?: number;
    color?: string;
    payload?: Record<string, string | number | null>;
  }>;
  factories: FactorySeriesMeta[];
}

function FactoryAttendanceTooltip({ active, payload, factories }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const fullDate = String(row?.fullDate || payload[0]?.payload?.date || '');

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg p-3 text-xs min-w-[220px]">
      <div className="font-mono font-semibold text-slate-900 dark:text-white pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
        {fullDate}
      </div>
      <div className="space-y-1.5">
        {payload.map((entry) => {
          const key = String(entry.dataKey || '');
          const fac = factories.find((f) => f.id === key);
          const countStr = key !== 'overall' ? String(row?.[`${key}_counts`] || '') : '';
          return (
            <div key={key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: entry.color }}
                />
                <span className="truncate text-slate-700 dark:text-slate-200">
                  {fac ? fac.shortName : entry.name}
                </span>
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                {entry.value}%{countStr ? ` (${countStr})` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const {
    selectedFactoryId,
    selectedFactory,
    setSelectedFactoryId,
    shiftId,
    selectedShift,
    periodPreset,
    dateFrom,
    dateTo,
  } = useFactoryFilter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [alertsExpanded, setAlertsExpanded] = useState(true);

  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(30);
  const [chartMode, setChartMode] = useState<'line' | 'bar'>('line');
  const [hiddenFactories, setHiddenFactories] = useState<Record<string, boolean>>({});
  const [showGlobalAvg, setShowGlobalAvg] = useState(true);

  useEffect(() => {
    if (periodPreset === '7d') setWindowDays(7);
    else if (periodPreset === '14d') setWindowDays(14);
    else if (periodPreset === '30d' || periodPreset === 'all') setWindowDays(30);
  }, [periodPreset]);

  useEffect(() => {
    setLoading(true);
    setHiddenFactories({});
    const params = new URLSearchParams();
    params.set('factoryId', selectedFactoryId);
    if (shiftId !== 'all') params.set('shiftId', shiftId);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    apiFetch<DashboardStats>(`/dashboard/stats?${params.toString()}`)
      .then(setStats)
      .finally(() => setLoading(false));
  }, [selectedFactoryId, shiftId, dateFrom, dateTo]);

  const factoryList = stats?.attendanceByFactory?.factories || [];

  const slicedSeries = useMemo(() => {
    const raw = stats?.attendanceByFactory?.series || [];
    if (periodPreset === 'custom' || periodPreset === 'this_month') return raw;
    if (windowDays === 30) return raw;
    return raw.slice(-windowDays);
  }, [stats, windowDays, periodPreset]);

  const toggleFactory = (id: string) => {
    setHiddenFactories((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      const allHidden = factoryList.length > 0 && factoryList.every((f) => next[f.id]);
      if (allHidden) return {};
      return next;
    });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
        <div className="h-80 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (!stats) return null;
  const { kpis } = stats;
  const quotaAlerts = stats.quotaAlerts || [];
  const hasCriticalQuotaAlert = quotaAlerts.some((a) => a.severity === 'critical');
  const isHR = user?.role === 'super_admin' || user?.role === 'hr_manager';
  const visibleFactories = factoryList.filter((f) => !hiddenFactories[f.id]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">
            Tableau de bord opérationnel
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {selectedFactory
              ? `Site filtré : ${selectedFactory.name} (${selectedFactory.city})`
              : 'Synthèse des présences et affectations'}
            {selectedShift ? ` · ${selectedShift.name}` : ''}
            {dateFrom && dateTo ? ` · ${dateFrom} → ${dateTo}` : ''}
            {` · Dernier pointage : ${kpis.latestDate}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/app/attendances"
            className="px-4 py-2 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            Saisir le pointage du jour
          </Link>
        </div>
      </div>

      <AdvancedFiltersPanel periodLabel="Présences & missions" />

      {/* Workshop Quota Exceedance Visual Alert */}
      {quotaAlerts.length > 0 && (
        <section
          role="alert"
          aria-live="polite"
          className={`rounded-xl border p-5 transition-colors ${
            hasCriticalQuotaAlert
              ? 'border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/25'
              : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  hasCriticalQuotaAlert
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <div>
                <h2
                  className={`font-display text-sm font-bold ${
                    hasCriticalQuotaAlert
                      ? 'text-red-900 dark:text-red-200'
                      : 'text-amber-900 dark:text-amber-200'
                  }`}
                >
                  Alerte dépassement de quota atelier ({quotaAlerts.length} atelier{quotaAlerts.length > 1 ? 's' : ''} en surcharge)
                </h2>
                <p
                  className={`text-xs mt-0.5 ${
                    hasCriticalQuotaAlert
                      ? 'text-red-700 dark:text-red-300'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  Le nombre de collaborateurs affectés dépasse la capacité contractuelle prévue sur les lignes ci-dessous.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAlertsExpanded((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  hasCriticalQuotaAlert
                    ? 'border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 hover:bg-red-100/70 dark:hover:bg-red-900/40'
                    : 'border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40'
                }`}
              >
                {alertsExpanded ? 'Réduire' : `Afficher (${quotaAlerts.length})`}
              </button>
              <Link
                to="/app/assignments"
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 ${
                  hasCriticalQuotaAlert
                    ? 'bg-red-600 dark:bg-red-500'
                    : 'bg-amber-600 dark:bg-amber-500'
                }`}
              >
                Gérer les affectations
              </Link>
            </div>
          </div>

          {alertsExpanded && (
            <div
              className={`mt-4 pt-3 border-t divide-y ${
                hasCriticalQuotaAlert
                  ? 'border-red-200/70 dark:border-red-900/50 divide-red-200/60 dark:divide-red-900/40'
                  : 'border-amber-200/70 dark:border-amber-900/50 divide-amber-200/60 dark:divide-amber-900/40'
              }`}
            >
              {quotaAlerts.map((alert) => {
                const isCritical = alert.severity === 'critical';
                const fillRatio = alert.totalQuota > 0
                  ? Math.min(100, Math.round((alert.assignedTotal / alert.totalQuota) * 100))
                  : 100;
                return (
                  <div
                    key={alert.lineId}
                    className="py-3 first:pt-1 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-display font-bold text-slate-900 dark:text-white">
                          {alert.lineName}
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          {alert.lineCode}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {alert.factoryName} ({alert.factoryCity})
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            isCritical
                              ? 'text-red-700 dark:text-red-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {alert.assignedTotal} / {alert.totalQuota} affectés
                          {alert.totalExcess > 0 ? ` (+${alert.totalExcess} hors quota global)` : ''}
                        </span>
                        {alert.exceededShifts.length > 0 && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span className="text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                              {alert.exceededShifts
                                .map((s) => `Équipe ${s.shiftLabel} : ${s.assigned}/${s.quota} (+${s.excess})`)
                                .join(' · ')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="hidden sm:block w-28">
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isCritical ? 'bg-red-600 dark:bg-red-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${fillRatio}%` }}
                          />
                        </div>
                      </div>

                      {selectedFactoryId === 'all' && (
                        <button
                          type="button"
                          onClick={() => setSelectedFactoryId(alert.factoryId)}
                          className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline whitespace-nowrap shrink-0"
                        >
                          Filtrer ce site
                        </button>
                      )}

                      <Link
                        to="/app/schedules"
                        onClick={() => setSelectedFactoryId(alert.factoryId)}
                        className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline whitespace-nowrap shrink-0 ${
                          isCritical
                            ? 'text-red-700 dark:text-red-300'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <span>Rééquilibrer planning</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Effectif suivi</span>
            <Users className="w-4 h-4 text-[#0F2A44] dark:text-slate-300" />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums">{kpis.totalEmployees}</div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {kpis.onMissionCount} en mission · {isHR ? `${kpis.availableCount} disponibles` : 'Affectés actifs'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Présence du jour</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {kpis.attendanceRate}%
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">{kpis.absentToday} absence(s) signalée(s)</div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Postes non pourvus</span>
            <AlertCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="font-display text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {kpis.unfilledPositions}
          </div>
          <div className="text-xs text-slate-500 mt-1">Écart vs quotas équipes</div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>{isHR ? 'Alertes RH & Docs' : 'Demandes en cours'}</span>
            <FileWarning className="w-4 h-4 text-orange-500" />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums">
            {isHR ? kpis.expiringDocsCount + kpis.pendingApplications : kpis.pendingLeaves}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {isHR
              ? `${kpis.pendingApplications} candidatures · ${kpis.expiringDocsCount} docs < 30j`
              : 'Congés en attente'}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-[#0F2A44] dark:text-white">
                Taux de présence par usine sur les 30 derniers jours (%)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cliquez sur une usine pour filtrer ou comparer les sites en temps réel
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {([7, 14, 30] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setWindowDays(days)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors tabular-nums ${
                      windowDays === days
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {days}j
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setChartMode('line')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    chartMode === 'line'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Courbes
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('bar')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    chartMode === 'bar'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Barres
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Factory Toggle Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {factoryList.map((fac, idx) => {
              const color = FACTORY_COLORS[idx % FACTORY_COLORS.length];
              const isVisible = !hiddenFactories[fac.id];
              return (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => toggleFactory(fac.id)}
                  className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    isVisible
                      ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white'
                      : 'bg-transparent border-slate-200 dark:border-slate-800 text-slate-400 opacity-60'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span>{fac.shortName}</span>
                  <span className="font-mono font-bold tabular-nums text-slate-600 dark:text-slate-300">
                    {fac.avgRate}%
                  </span>
                </button>
              );
            })}

            {Object.values(hiddenFactories).some(Boolean) && (
              <button
                type="button"
                onClick={() => setHiddenFactories({})}
                className="px-2.5 py-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
              >
                Toutes
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGlobalAvg((v) => !v)}
              className={`ms-auto px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                showGlobalAvg
                  ? 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60'
                  : 'border-slate-200 dark:border-slate-800 text-slate-400'
              }`}
            >
              Moyenne globale
            </button>
          </div>

          {/* Interactive Recharts Viewport */}
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'line' ? (
                <LineChart data={slicedSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis domain={[70, 100]} unit="%" tick={{ fontSize: 11 }} />
                  <Tooltip content={<FactoryAttendanceTooltip factories={factoryList} />} />
                  <ReferenceLine y={90} stroke="#16A34A" strokeDasharray="4 4" strokeOpacity={0.5} />
                  {showGlobalAvg && (
                    <Line
                      type="monotone"
                      dataKey="overall"
                      name="Moyenne globale"
                      stroke="#64748b"
                      strokeWidth={1.75}
                      strokeDasharray="5 4"
                      dot={false}
                      activeDot={{ r: 4 }}
                    />
                  )}
                  {visibleFactories.map((fac) => {
                    const colorIdx = factoryList.findIndex((f) => f.id === fac.id);
                    const color = FACTORY_COLORS[colorIdx % FACTORY_COLORS.length];
                    return (
                      <Line
                        key={fac.id}
                        type="monotone"
                        dataKey={fac.id}
                        name={fac.shortName}
                        stroke={color}
                        strokeWidth={2.25}
                        dot={{ r: 2.5, strokeWidth: 0, fill: color }}
                        activeDot={{ r: 5 }}
                        connectNulls
                      />
                    );
                  })}
                </LineChart>
              ) : (
                <BarChart data={slicedSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis domain={[60, 100]} unit="%" tick={{ fontSize: 11 }} />
                  <Tooltip content={<FactoryAttendanceTooltip factories={factoryList} />} />
                  {visibleFactories.map((fac) => {
                    const colorIdx = factoryList.findIndex((f) => f.id === fac.id);
                    const color = FACTORY_COLORS[colorIdx % FACTORY_COLORS.length];
                    return (
                      <Bar
                        key={fac.id}
                        dataKey={fac.id}
                        name={fac.shortName}
                        fill={color}
                        radius={[3, 3, 0, 0]}
                      />
                    );
                  })}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col">
          <h2 className="font-display font-bold text-base mb-4">Répartition Métiers</h2>
          <div className="h-52 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.categorySplit}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {stats.categorySplit.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            {stats.categorySplit.map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-sm inline-block"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  <span>{item.name}</span>
                </span>
                <span className="font-bold tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Factory Headcount Bar Chart + Action Links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800">
          <h2 className="font-display font-bold text-base mb-4">Effectif affecté vs Quota par usine</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.headcountByFactory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="assigned" name="Affectés" fill="#0F2A44" radius={[4, 4, 0, 0]} />
                <Bar dataKey="quota" name="Quota requis" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="font-display font-bold text-base">Actions prioritaires</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {isHR && (
              <>
                <Link
                  to="/app/employees"
                  className="py-3 flex items-center justify-between hover:text-orange-600 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <FileWarning className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{kpis.expiringDocsCount} dossiers avec document expirant sous 30j</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </Link>
                <Link
                  to="/app/recruitment"
                  className="py-3 flex items-center justify-between hover:text-orange-600 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-orange-500 shrink-0" />
                    <span>{kpis.pendingApplications} candidatures à qualifier dans le pipeline</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </Link>
                <Link
                  to="/app/leaves"
                  className="py-3 flex items-center justify-between hover:text-orange-600 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <CalendarOff className="w-4 h-4 text-[#0F2A44] dark:text-slate-300 shrink-0" />
                    <span>{kpis.pendingLeaves} demandes de congé à valider</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </Link>
              </>
            )}
            <Link
              to="/app/billing"
              className="py-3 flex items-center justify-between hover:text-orange-600 transition-colors"
            >
              <span>Générer le relevé d’heures mensuel (PDF / Excel)</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

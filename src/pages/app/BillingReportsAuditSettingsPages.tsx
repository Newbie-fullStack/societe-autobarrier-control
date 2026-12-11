import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Plus,
  Save,
  Search,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { exportRowsToExcel, exportTableToPdf } from '../../lib/exportUtils.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFactoryFilter } from '../../context/FactoryFilterContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useI18n } from '../../i18n/I18nContext.tsx';
import { AdvancedFiltersPanel } from '../../components/app/AdvancedFiltersPanel.tsx';
import type {
  ActivityLog,
  CmsPage,
  CompanySettings,
  Employee,
  Factory,
  Role,
  SafeUser,
} from '../../shared/types.ts';

interface BillingLine {
  employeeId: string;
  matricule: string;
  employeeName: string;
  positionTitle: string;
  positionId: string;
  daysPresent: number;
  normalHours: number;
  overtimeHours: number;
  hourlyRateMad: number;
  overtimeMultiplier: number;
  totalMad: number;
}

interface BillingFactorySummary {
  factoryId: string;
  factoryName: string;
  ice: string;
  city: string;
  contractRef: string;
  month: string;
  headcount: number;
  totalNormalHours: number;
  totalOvertimeHours: number;
  totalAmountMad: number;
  lines: BillingLine[];
}

export function BillingPage() {
  const { selectedFactoryId, setSelectedFactoryId, shiftId, selectedShift, dateFrom, dateTo } =
    useFactoryFilter();
  const { showToast } = useToast();
  const [month, setMonth] = useState('2026-12');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [summaries, setSummaries] = useState<BillingFactorySummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        month,
        factoryId: selectedFactoryId,
        shiftId,
      });
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const [metaRes, billRes] = await Promise.all([
        apiFetch<{ factories: Factory[] }>('/meta'),
        apiFetch<{ data: BillingFactorySummary[] }>(`/billing/summary?${params.toString()}`),
      ]);
      setFactories(metaRes.factories);
      setSummaries(billRes.data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur chargement facturation', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [month, selectedFactoryId, shiftId, dateFrom, dateTo]);

  const totals = summaries.reduce(
    (acc, s) => ({
      headcount: acc.headcount + s.headcount,
      normalHours: acc.normalHours + s.totalNormalHours,
      overtimeHours: acc.overtimeHours + s.totalOvertimeHours,
      amountMad: acc.amountMad + s.totalAmountMad,
    }),
    { headcount: 0, normalHours: 0, overtimeHours: 0, amountMad: 0 },
  );

  const handleExportExcel = (fac: BillingFactorySummary) => {
    const rows = fac.lines.map((l) => ({
      Matricule: l.matricule,
      Employé: l.employeeName,
      Poste: l.positionTitle,
      'Jours Présents': l.daysPresent,
      'Heures Normales': l.normalHours,
      'Heures Sup.': l.overtimeHours,
      'Taux Horaire (MAD)': l.hourlyRateMad,
      'Majoration HS': `${l.overtimeMultiplier}x`,
      'Montant Total (MAD)': l.totalMad,
    }));
    exportRowsToExcel(`Releve_Heures_${fac.city}_${month}`, fac.factoryName, rows);
    showToast(`Export Excel généré pour ${fac.factoryName}.`);
  };

  const handleExportPdf = (fac: BillingFactorySummary) => {
    exportTableToPdf({
      title: `Relevé d'Heures & Valorisation — ${fac.factoryName}`,
      subtitle: `Période : ${month} · ICE : ${fac.ice} · Contrat : ${fac.contractRef}`,
      fileName: `Facturation_${fac.city}_${month}`,
      columns: ['Matricule', 'Employé', 'Poste', 'Jours', 'H. Norm', 'H. Sup', 'Taux MAD', 'Total MAD'],
      rows: fac.lines.map((l) => [
        l.matricule,
        l.employeeName,
        l.positionTitle,
        l.daysPresent,
        l.normalHours,
        l.overtimeHours,
        l.hourlyRateMad,
        l.totalMad.toFixed(2),
      ]),
      summaryLines: [
        { label: 'Effectif facturé', value: `${fac.headcount} collaborateur(s)` },
        { label: 'Total Heures Normales', value: `${fac.totalNormalHours} h` },
        { label: 'Total Heures Supplémentaires', value: `${fac.totalOvertimeHours} h` },
        { label: 'Montant Total HT (MAD)', value: `${fac.totalAmountMad.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} MAD` },
      ],
    });
    showToast(`Relevé PDF téléchargé pour ${fac.factoryName}.`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Valorisation Contractuelle · MAD HT
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5">
            Heures & Facturation Client
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Consolidation des heures pointées et valorisation contractuelle par usine (MAD HT)
            {dateFrom && dateTo ? ` · Plage ${dateFrom} → ${dateTo}` : ` · Mois ${month}`}
            {selectedShift ? ` · Équipe ${selectedShift.name}` : ''}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 text-xs font-mono rounded-md border border-zinc-700 bg-[#070B12] text-zinc-100 focus:outline-none focus:border-orange-500"
          />
          <select
            value={selectedFactoryId}
            disabled={factories.length === 1}
            onChange={(e) => setSelectedFactoryId(e.target.value)}
            className="px-3 py-2 text-xs rounded-md border border-zinc-700 bg-[#070B12] text-zinc-100 disabled:opacity-70 focus:outline-none focus:border-orange-500"
          >
            {factories.length > 1 && <option value="all">Toutes les usines</option>}
            {factories.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <AdvancedFiltersPanel periodLabel="Période facturée" />

      {/* Aggregate Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-zinc-200 dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="bg-white dark:bg-[#0F1722] p-5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Collaborateurs actifs
          </div>
          <div className="font-display text-2xl font-bold mt-1.5 tabular-nums text-zinc-950 dark:text-white">
            {totals.headcount}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F1722] p-5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Heures normales
          </div>
          <div className="font-display text-2xl font-bold mt-1.5 tabular-nums text-zinc-950 dark:text-white">
            {totals.normalHours} h
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F1722] p-5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Heures supplémentaires
          </div>
          <div className="font-display text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1.5 tabular-nums">
            {totals.overtimeHours} h
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F1722] p-5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Montant consolidé (HT)
          </div>
          <div className="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
            {totals.amountMad.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} MAD
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="ab-cockpit-panel h-52 rounded-lg bg-white dark:bg-[#0F1722] border border-zinc-200 dark:border-zinc-800/90 flex items-center justify-center text-xs font-mono text-zinc-500">
              Consolidation des relevés…
            </div>
          ))}
        </div>
      ) : summaries.length === 0 ? (
        <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-10 rounded-lg border border-zinc-200 dark:border-zinc-800/90 text-center text-sm text-zinc-500">
          Aucune donnée de facturation disponible pour cette sélection.
        </div>
      ) : (
        <div className="space-y-6">
          {summaries.map((fac) => (
            <div
              key={fac.factoryId}
              className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-hidden"
            >
              <div className="p-5 border-b border-zinc-200 dark:border-zinc-800/90 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-base text-zinc-950 dark:text-white">
                    {fac.factoryName}
                  </h2>
                  <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                    {fac.city} · Contrat {fac.contractRef} · ICE {fac.ice}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-end me-2">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                      Total Période HT
                    </div>
                    <div className="font-display font-bold text-base text-zinc-950 dark:text-white tabular-nums">
                      {fac.totalAmountMad.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} MAD
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={fac.lines.length === 0}
                    onClick={() => handleExportExcel(fac)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    disabled={fac.lines.length === 0}
                    onClick={() => handleExportPdf(fac)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              {fac.lines.length === 0 ? (
                <div className="p-6 text-xs text-zinc-500">
                  Aucun pointage validé sur {month} pour cette usine.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-zinc-900 dark:bg-[#080C14] text-zinc-100 text-[11px] uppercase tracking-wider font-mono border-b border-zinc-800">
                      <tr>
                        <th className="text-start px-4 py-3 font-semibold">Matricule</th>
                        <th className="text-start px-4 py-3 font-semibold">Collaborateur</th>
                        <th className="text-start px-4 py-3 font-semibold">Poste</th>
                        <th className="text-end px-4 py-3 font-semibold">Jours</th>
                        <th className="text-end px-4 py-3 font-semibold">H. Norm</th>
                        <th className="text-end px-4 py-3 font-semibold">H. Sup</th>
                        <th className="text-end px-4 py-3 font-semibold">Taux (MAD/h)</th>
                        <th className="text-end px-4 py-3 font-semibold">Montant (MAD)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {fac.lines.map((line) => (
                        <tr key={line.employeeId} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                          <td className="px-4 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300">
                            {line.matricule}
                          </td>
                          <td className="px-4 py-3 font-medium text-zinc-900 dark:text-white">
                            {line.employeeName}
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-500">{line.positionTitle}</td>
                          <td className="px-4 py-3 text-end font-mono tabular-nums">{line.daysPresent}</td>
                          <td className="px-4 py-3 text-end font-mono tabular-nums">{line.normalHours} h</td>
                          <td className="px-4 py-3 text-end font-mono tabular-nums text-orange-600 dark:text-orange-400">
                            {line.overtimeHours} h
                          </td>
                          <td className="px-4 py-3 text-end font-mono tabular-nums">{line.hourlyRateMad} MAD</td>
                          <td className="px-4 py-3 text-end font-mono font-semibold tabular-nums text-zinc-950 dark:text-white">
                            {line.totalMad.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReportsPage() {
  const { selectedFactoryId, selectedFactory, shiftId, selectedShift, dateFrom, dateTo } =
    useFactoryFilter();
  const { showToast } = useToast();
  const [month, setMonth] = useState('2026-12');
  const [billing, setBilling] = useState<BillingFactorySummary[]>([]);
  const [employees, setEmployees] = useState<Array<Employee & { currentFactoryName?: string; positionTitle?: string }>>([]);
  const [attendances, setAttendances] = useState<
    Array<{
      date: string;
      employeeMatricule: string;
      employeeName: string;
      factoryName: string;
      shiftName: string;
      status: string;
      normalHours: number;
      overtimeHours: number;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const commonParams = new URLSearchParams({
      factoryId: selectedFactoryId,
      shiftId,
    });
    if (dateFrom) commonParams.set('dateFrom', dateFrom);
    if (dateTo) commonParams.set('dateTo', dateTo);

    const billingParams = new URLSearchParams(commonParams);
    billingParams.set('month', month);

    const attParams = new URLSearchParams(commonParams);
    if (!dateFrom && !dateTo) attParams.set('month', month);

    Promise.all([
      apiFetch<{ data: BillingFactorySummary[] }>(`/billing/summary?${billingParams.toString()}`),
      apiFetch<{ data: Array<Employee & { currentFactoryName?: string; positionTitle?: string }> }>(
        `/employees?${commonParams.toString()}`,
      ),
      apiFetch<{
        data: Array<{
          date: string;
          employeeMatricule: string;
          employeeName: string;
          factoryName: string;
          shiftName: string;
          status: string;
          normalHours: number;
          overtimeHours: number;
        }>;
      }>(`/attendances?${attParams.toString()}`),
    ])
      .then(([b, e, a]) => {
        setBilling(b.data);
        setEmployees(e.data);
        setAttendances(a.data);
      })
      .finally(() => setLoading(false));
  }, [month, selectedFactoryId, shiftId, dateFrom, dateTo]);

  const chartData = billing.map((b) => ({
    name: b.city,
    normal: b.totalNormalHours,
    overtime: b.totalOvertimeHours,
  }));

  const exportEmployeesExcel = () => {
    exportRowsToExcel(
      `Annuaire_Employes_${month}`,
      'Employes',
      employees.map((e) => ({
        Matricule: e.matricule,
        Prénom: e.firstName,
        Nom: e.lastName,
        Ville: e.city,
        Contrat: e.contractType,
        Poste: e.positionTitle || '',
        Statut: e.status,
        Usine: e.currentFactoryName || 'Disponible',
        'Solde Congés (j)': e.leaveBalanceDays,
      })),
    );
    showToast('Annuaire employés exporté en Excel.');
  };

  const exportEmployeesPdf = () => {
    exportTableToPdf({
      title: 'Annuaire Opérationnel du Personnel',
      subtitle: `AUTOBARRIER CONTROL · ${employees.length} collaborateurs suivis`,
      fileName: `Annuaire_Employes_${month}`,
      columns: ['Matricule', 'Nom complet', 'Contrat', 'Poste', 'Statut', 'Affectation'],
      rows: employees.map((e) => [
        e.matricule,
        `${e.firstName} ${e.lastName}`,
        e.contractType,
        e.positionTitle || '-',
        e.status,
        e.currentFactoryName || 'Disponible',
      ]),
    });
    showToast('Annuaire employés exporté en PDF.');
  };

  const exportAttendancesExcel = () => {
    exportRowsToExcel(
      `Pointages_${month}`,
      'Pointages',
      attendances.map((a) => ({
        Date: a.date,
        Matricule: a.employeeMatricule,
        Employé: a.employeeName,
        Usine: a.factoryName,
        Équipe: a.shiftName,
        Statut: a.status,
        'Heures Normales': a.normalHours,
        'Heures Sup.': a.overtimeHours,
      })),
    );
    showToast('Journal des pointages exporté en Excel.');
  };

  const exportBillingGlobalPdf = () => {
    exportTableToPdf({
      title: `Synthèse Facturation Multi-Usines (${month})`,
      subtitle: 'AUTOBARRIER CONTROL SARL · Consolidation mensuelle',
      fileName: `Synthese_Facturation_${month}`,
      columns: ['Usine', 'Ville', 'Effectif', 'H. Normales', 'H. Sup.', 'Total MAD HT'],
      rows: billing.map((b) => [
        b.factoryName,
        b.city,
        b.headcount,
        b.totalNormalHours,
        b.totalOvertimeHours,
        b.totalAmountMad.toFixed(2),
      ]),
    });
    showToast('Synthèse facturation PDF générée.');
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Consolidation & Reporting
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5">
            Rapports & Exports RH / Direction
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {selectedFactory
              ? `Périmètre : ${selectedFactory.name} (${selectedFactory.city})${selectedShift ? ` · Équipe ${selectedShift.name}` : ''} · Exports Excel (.xlsx) et PDF.`
              : `${selectedShift ? `Équipe ${selectedShift.name} · ` : ''}Générez vos états consolidés au format Excel (.xlsx) et PDF.`}
          </p>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="px-3 py-2 text-xs font-mono rounded-md border border-zinc-700 bg-[#070B12] text-zinc-100 focus:outline-none focus:border-orange-500"
        />
      </div>

      <AdvancedFiltersPanel periodLabel="Période d'export" />

      {loading ? (
        <div className="ab-cockpit-panel h-64 rounded-lg bg-white dark:bg-[#0F1722] border border-zinc-200 dark:border-zinc-800/90 flex items-center justify-center text-xs font-mono text-zinc-500">
          Chargement des indicateurs d’export…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 flex flex-col justify-between gap-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-orange-500 mb-1">
                  Export Effectifs
                </div>
                <h2 className="font-display font-bold text-base text-zinc-950 dark:text-white">
                  Annuaire & Affectations
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Liste complète des {employees.length} opérateurs et contrôleurs qualité avec contrats et soldes de congés.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exportEmployeesExcel}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={exportEmployeesPdf}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 flex flex-col justify-between gap-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-sky-500 mb-1">
                  Export Terrain
                </div>
                <h2 className="font-display font-bold text-base text-zinc-950 dark:text-white">
                  Relevé des Pointages
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  {attendances.length} pointages enregistrés sur la période {month} (présences, retards, heures sup.).
                </p>
              </div>
              <button
                type="button"
                onClick={exportAttendancesExcel}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                <span>Télécharger Journal Pointages (.xlsx)</span>
              </button>
            </div>

            <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 flex flex-col justify-between gap-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-500 mb-1">
                  Export Direction
                </div>
                <h2 className="font-display font-bold text-base text-zinc-950 dark:text-white">
                  Synthèse Facturation
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Comparatif multi-usines des volumes horaires normaux et supplémentaires valorisés en MAD.
                </p>
              </div>
              <button
                type="button"
                onClick={exportBillingGlobalPdf}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Exporter Synthèse PDF</span>
              </button>
            </div>
          </div>

          <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90">
            <h2 className="font-display font-bold text-base text-zinc-950 dark:text-white mb-4">
              Volume horaire mensuel par site ({month})
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#64748b" opacity={0.18} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={{ stroke: '#334155' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={{ stroke: '#334155' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B111A',
                      borderColor: '#27272A',
                      borderRadius: '6px',
                      color: '#F4F4F5',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="normal" name="Heures normales" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="overtime" name="Heures sup." fill="#EA580C" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AuditLogsPage() {
  const { showToast } = useToast();
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    apiFetch<{ data: ActivityLog[] }>('/activity-logs')
      .then((res) => setLogs(res.data))
      .finally(() => setLoading(false));
  }, []);

  const filtered = logs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.userName.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q) ||
      l.entityType.toLowerCase().includes(q)
    );
  });

  const handleExport = () => {
    exportRowsToExcel(
      'Journal_Audit_AutoBarriere',
      'Audit',
      filtered.map((l) => ({
        Date: new Date(l.createdAt).toLocaleString('fr-FR'),
        Utilisateur: l.userName,
        Rôle: l.userRole,
        Action: l.action,
        Entité: l.entityType,
        Détails: l.details,
      })),
    );
    showToast('Journal d’activité exporté en Excel.');
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Traçabilité & Sécurité
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5">
            Journal d’activité & Traçabilité
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Historique immuable des connexions, affectations, pointages, validations de congés et modifications.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-zinc-700 bg-[#070B12] text-zinc-100 text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap transition-colors"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
          <span>Exporter Excel</span>
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrer par action, utilisateur ou détail…"
          className="w-full ps-9 pe-3 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1722] focus:outline-none focus:border-orange-500"
        />
      </div>

      <div className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-zinc-500">Chargement du journal…</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">Aucun événement enregistré.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900 dark:bg-[#080C14] text-zinc-100 text-[11px] uppercase tracking-wider font-mono border-b border-zinc-800">
                <tr>
                  <th className="text-start px-4 py-3 font-semibold">Horodatage</th>
                  <th className="text-start px-4 py-3 font-semibold">Utilisateur</th>
                  <th className="text-start px-4 py-3 font-semibold">Action</th>
                  <th className="text-start px-4 py-3 font-semibold">Module</th>
                  <th className="text-start px-4 py-3 font-semibold">Détails</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                    <td className="px-4 py-3 font-mono text-xs text-zinc-500 whitespace-nowrap tabular-nums">
                      {new Date(log.createdAt).toLocaleString('fr-FR')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-xs text-zinc-900 dark:text-white">{log.userName}</div>
                      <div className="text-[11px] font-mono text-zinc-400">{log.userRole}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-orange-600 dark:text-orange-400 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-zinc-500">{log.entityType}</td>
                    <td className="px-4 py-3 text-xs text-zinc-700 dark:text-zinc-300">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { t } = useI18n();
  const isSuperAdmin = user?.role === 'super_admin';

  const [tab, setTab] = useState<'company' | 'users' | 'cms'>(isSuperAdmin ? 'company' : 'cms');
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [cmsPages, setCmsPages] = useState<CmsPage[]>([]);
  const [selectedSlug, setSelectedSlug] = useState('home');
  const [loading, setLoading] = useState(true);

  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    role: 'supervisor' as Role,
    factoryId: '',
    password: 'AutoBarriere2026!',
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [bootRes, metaRes] = await Promise.all([
        apiFetch<{ settings: CompanySettings; cmsPages: CmsPage[] }>('/public/bootstrap'),
        apiFetch<{ factories: Factory[] }>('/meta'),
      ]);
      setSettings(bootRes.settings);
      setCmsPages(bootRes.cmsPages);
      setFactories(metaRes.factories);
      if (isSuperAdmin) {
        const usersRes = await apiFetch<{ data: SafeUser[] }>('/users');
        setUsers(usersRes.data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      await apiFetch('/settings', { method: 'PUT', body: JSON.stringify(settings) });
      showToast('Paramètres généraux mis à jour.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur sauvegarde', 'error');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          ...newUser,
          assignedFactoryIds: newUser.role === 'supervisor' && newUser.factoryId ? [newUser.factoryId] : undefined,
        }),
      });
      showToast('Compte utilisateur créé.');
      setNewUser({ name: '', email: '', role: 'supervisor', factoryId: '', password: 'AutoBarriere2026!' });
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur création compte', 'error');
    }
  };

  const activeCms = cmsPages.find((p) => p.slug === selectedSlug);

  const handleSaveCms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCms) return;
    try {
      await apiFetch(`/cms/${activeCms.slug}`, {
        method: 'PUT',
        body: JSON.stringify(activeCms),
      });
      showToast(`Page "${activeCms.slug}" publiée sur le site public.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur publication CMS', 'error');
    }
  };

  if (loading) {
    return (
      <div className="ab-cockpit-panel h-64 rounded-lg bg-white dark:bg-[#0F1722] border border-zinc-200 dark:border-zinc-800/90 flex items-center justify-center text-xs font-mono text-zinc-500">
        Chargement de la configuration système…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-[#0B111A] ab-grid-subtle text-white rounded-lg border border-zinc-800/90 px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
            Administration Système
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5">
            Paramètres, Accès & CMS Public
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Configuration légale AutoBarrière, gestion des rôles RBAC et édition multilingue du site vitrine.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#070B12] border border-zinc-800 rounded-md">
          {isSuperAdmin && (
            <>
              <button
                type="button"
                onClick={() => setTab('company')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                  tab === 'company'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Entreprise</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('users')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                  tab === 'users'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Utilisateurs ({users.length})</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setTab('cms')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
              tab === 'cms'
                ? 'bg-orange-600 text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>CMS Site Public</span>
          </button>
        </div>
      </div>

      {tab === 'company' && settings && isSuperAdmin && (
        <form
          onSubmit={handleSaveSettings}
          className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 space-y-5 max-w-3xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Raison sociale</label>
              <input
                value={settings.companyName}
                onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Forme juridique</label>
                <input
                  value={settings.legalForm || ''}
                  onChange={(e) => setSettings({ ...settings, legalForm: e.target.value })}
                  placeholder="SARL"
                  className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Capital social</label>
                <input
                  value={settings.capital || ''}
                  onChange={(e) => setSettings({ ...settings, capital: e.target.value })}
                  placeholder="100 000 DHS"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Registre du Commerce (RC)</label>
              <input
                value={settings.rc}
                onChange={(e) => setSettings({ ...settings, rc: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Identifiant Commun (ICE)</label>
              <input
                value={settings.ice}
                onChange={(e) => setSettings({ ...settings, ice: e.target.value })}
                placeholder="15 chiffres (ex: 003...)"
                className="w-full px-3 py-2 text-sm font-mono rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Ville siège</label>
              <input
                value={settings.city}
                onChange={(e) => setSettings({ ...settings, city: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Téléphone / WhatsApp</label>
              <input
                value={settings.phone}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value, whatsapp: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email de contact</label>
              <input
                type="email"
                value={settings.email}
                onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Site officiel</label>
              <input
                type="url"
                value={settings.website || ''}
                onChange={(e) => setSettings({ ...settings, website: e.target.value })}
                placeholder="https://autobarrier-ma.com"
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Adresse complète du siège social</label>
              <input
                value={settings.address}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Activité principale</label>
              <textarea
                rows={2}
                value={settings.activity || ''}
                onChange={(e) => setSettings({ ...settings, activity: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Fiche registre Charika.ma</label>
              <input
                type="url"
                value={settings.charikaUrl || ''}
                onChange={(e) => setSettings({ ...settings, charikaUrl: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Dotation congés annuels (jours)</label>
              <input
                type="number"
                value={settings.defaultLeaveDaysPerYear}
                onChange={(e) =>
                  setSettings({ ...settings, defaultLeaveDaysPerYear: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
          >
            <Save className="w-4 h-4" />
            <span>Enregistrer la configuration</span>
          </button>
        </form>
      )}

      {tab === 'users' && isSuperAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 overflow-hidden">
            <div className="bg-zinc-900 dark:bg-[#080C14] text-white px-5 py-3.5 border-b border-zinc-800 flex items-center gap-2">
              <Shield className="w-4 h-4 text-orange-400" />
              <h2 className="font-display font-bold text-sm">Comptes Administratifs & Clients</h2>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {users.map((u) => (
                <div key={u.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm text-zinc-900 dark:text-white">{u.name}</div>
                    <div className="text-xs text-zinc-500 font-mono">{u.email}</div>
                  </div>
                  <div className="text-end">
                    <div className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                      {t(`role.${u.role}`)}
                    </div>
                    {u.factoryId && (
                      <div className="text-[11px] font-mono text-zinc-400">
                        {factories.find((f) => f.id === u.factoryId)?.name || u.factoryId}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleCreateUser}
            className="lg:col-span-5 ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 space-y-4 h-fit"
          >
            <h2 className="font-display font-bold text-base text-zinc-950 dark:text-white">
              Créer un accès RBAC
            </h2>
            <div>
              <label className="block text-xs font-semibold mb-1">Nom complet</label>
              <input
                required
                value={newUser.name}
                onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email professionnel</label>
              <input
                required
                type="email"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Rôle</label>
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value as Role })}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              >
                <option value="hr_manager">Gestionnaire RH</option>
                <option value="supervisor">Superviseur Terrain</option>
                <option value="factory_manager">Responsable Usine Client</option>
                <option value="super_admin">Super Administrateur</option>
              </select>
            </div>
            {(newUser.role === 'factory_manager' || newUser.role === 'supervisor') && (
              <div>
                <label className="block text-xs font-semibold mb-1">Usine rattachée</label>
                <select
                  value={newUser.factoryId}
                  onChange={(e) => setNewUser({ ...newUser, factoryId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
                >
                  <option value="">Sélectionner une usine</option>
                  {factories.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Mot de passe initial</label>
              <input
                required
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>Provisionner le compte</span>
            </button>
          </form>
        </div>
      )}

      {tab === 'cms' && activeCms && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {cmsPages.map((p) => (
              <button
                key={p.slug}
                type="button"
                onClick={() => setSelectedSlug(p.slug)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                  selectedSlug === p.slug
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white dark:bg-[#0F1722] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                }`}
              >
                {p.titleFr}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSaveCms}
            className="ab-cockpit-panel bg-white dark:bg-[#0F1722] p-6 rounded-lg border border-zinc-200 dark:border-zinc-800/90 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Titre Hero (FR)</label>
                <input
                  value={activeCms.heroTitleFr}
                  onChange={(e) =>
                    setCmsPages((prev) =>
                      prev.map((p) =>
                        p.slug === activeCms.slug ? { ...p, heroTitleFr: e.target.value } : p,
                      ),
                    )
                  }
                  className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Titre Hero (AR)</label>
                <input
                  dir="rtl"
                  value={activeCms.heroTitleAr}
                  onChange={(e) =>
                    setCmsPages((prev) =>
                      prev.map((p) =>
                        p.slug === activeCms.slug ? { ...p, heroTitleAr: e.target.value } : p,
                      ),
                    )
                  }
                  className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Titre Hero (EN)</label>
                <input
                  value={activeCms.heroTitleEn}
                  onChange={(e) =>
                    setCmsPages((prev) =>
                      prev.map((p) =>
                        p.slug === activeCms.slug ? { ...p, heroTitleEn: e.target.value } : p,
                      ),
                    )
                  }
                  className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Sous-titre (FR)</label>
                <textarea
                  rows={3}
                  value={activeCms.heroSubtitleFr}
                  onChange={(e) =>
                    setCmsPages((prev) =>
                      prev.map((p) =>
                        p.slug === activeCms.slug ? { ...p, heroSubtitleFr: e.target.value } : p,
                      ),
                    )
                  }
                  className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Sous-titre (AR)</label>
                <textarea
                  dir="rtl"
                  rows={3}
                  value={activeCms.heroSubtitleAr}
                  onChange={(e) =>
                    setCmsPages((prev) =>
                      prev.map((p) =>
                        p.slug === activeCms.slug ? { ...p, heroSubtitleAr: e.target.value } : p,
                      ),
                    )
                  }
                  className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Sous-titre (EN)</label>
                <textarea
                  rows={3}
                  value={activeCms.heroSubtitleEn}
                  onChange={(e) =>
                    setCmsPages((prev) =>
                      prev.map((p) =>
                        p.slug === activeCms.slug ? { ...p, heroSubtitleEn: e.target.value } : p,
                      ),
                    )
                  }
                  className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#070B12] focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
            >
              <Save className="w-4 h-4" />
              <span>Publier la page</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

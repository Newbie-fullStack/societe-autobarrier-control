import React, { useState } from 'react';
import { CalendarRange, ChevronDown, ChevronUp, Clock, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useFactoryFilter, type PeriodPreset } from '../../context/FactoryFilterContext.tsx';

const PERIOD_OPTIONS: Array<{ id: PeriodPreset; label: string }> = [
  { id: 'all', label: 'Toutes périodes' },
  { id: '7d', label: '7j' },
  { id: '14d', label: '14j' },
  { id: '30d', label: '30j' },
  { id: 'this_month', label: 'Mois en cours' },
  { id: 'custom', label: 'Plage' },
];

interface AdvancedFiltersPanelProps {
  children?: React.ReactNode;
  defaultOpen?: boolean;
  onResetExtra?: () => void;
  hasExtraActive?: boolean;
  hideShiftFilter?: boolean;
  periodLabel?: string;
}

export function AdvancedFiltersPanel({
  children,
  defaultOpen = false,
  onResetExtra,
  hasExtraActive = false,
  hideShiftFilter = false,
  periodLabel = 'Période',
}: AdvancedFiltersPanelProps) {
  const {
    shifts,
    shiftId,
    setShiftId,
    selectedShift,
    periodPreset,
    dateFrom,
    dateTo,
    applyPeriodPreset,
    setCustomDates,
    resetAdvancedFilters,
    activeAdvancedCount,
  } = useFactoryFilter();

  const [expanded, setExpanded] = useState(defaultOpen || periodPreset === 'custom');

  const isAnyActive = activeAdvancedCount > 0 || hasExtraActive;

  const handleReset = () => {
    resetAdvancedFilters();
    if (onResetExtra) onResetExtra();
  };

  return (
    <section
      aria-label="Panneau de filtres avancés"
      className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <span>Filtres avancés</span>
            {activeAdvancedCount > 0 && (
              <span className="font-mono tabular-nums text-orange-600 dark:text-orange-400">
                ({activeAdvancedCount})
              </span>
            )}
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
          </button>

          {/* Quick Period Presets */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  applyPeriodPreset(opt.id);
                  if (opt.id === 'custom') setExpanded(true);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  periodPreset === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Quick Shift Selector */}
          {!hideShiftFilter && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 shrink-0">
              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                aria-label="Filtrer par type d'équipe"
                value={shiftId}
                onChange={(e) => setShiftId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-white dark:bg-slate-900">
                  Toutes équipes (3×8)
                </option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id} className="bg-white dark:bg-slate-900">
                    {s.name} ({s.startTime}–{s.endTime})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {(periodPreset !== 'all' || selectedShift) && (
            <span className="hidden xl:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
              {dateFrom && dateTo ? `${dateFrom} → ${dateTo}` : 'Toutes dates'}
              {selectedShift ? ` · ${selectedShift.name}` : ''}
            </span>
          )}
          {isAnyActive && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Réinitialiser</span>
            </button>
          )}
        </div>
      </div>

      {/* Expanded Drawer Row: Custom Dates + Shift Segmented Buttons + View-Specific Controls */}
      {expanded && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 grid grid-cols-2 gap-2">
              <div>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  <CalendarRange className="w-3 h-3 shrink-0" />
                  <span>{periodLabel} · Du</span>
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setCustomDates(e.target.value, dateTo)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Au
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setCustomDates(dateFrom, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {!hideShiftFilter && (
              <div className="md:col-span-7">
                <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Type d’équipe (Shift)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShiftId('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      shiftId === 'all'
                        ? 'bg-[#0F2A44] dark:bg-orange-500 text-white border-[#0F2A44] dark:border-orange-500'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Toutes équipes
                  </button>
                  {shifts.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setShiftId(s.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        shiftId === s.id
                          ? 'bg-[#0F2A44] dark:bg-orange-500 text-white border-[#0F2A44] dark:border-orange-500'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {s.name} ({s.startTime}–{s.endTime})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {children && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              {children}
            </div>
          )}
        </div>
      )}

      {!expanded && children && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          {children}
        </div>
      )}
    </section>
  );
}

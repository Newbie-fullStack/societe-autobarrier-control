import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
      className="ab-cockpit-panel bg-white dark:bg-[#0F1722] rounded-lg border border-zinc-200 dark:border-zinc-800/90 p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#070B12] text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:border-orange-500/50 transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
            <span>Filtres avancés</span>
            {activeAdvancedCount > 0 && (
              <span className="font-mono tabular-nums text-orange-600 dark:text-orange-400">
                ({activeAdvancedCount})
              </span>
            )}
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            )}
          </button>

          {/* Quick Period Presets */}
          <div className="flex flex-wrap items-center gap-1 p-0.5 bg-zinc-100 dark:bg-[#070B12] border border-zinc-200 dark:border-zinc-800 rounded-md">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  applyPeriodPreset(opt.id);
                  if (opt.id === 'custom') setExpanded(true);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  periodPreset === opt.id
                    ? 'bg-zinc-900 dark:bg-orange-600 text-white font-semibold'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Quick Shift Selector */}
          {!hideShiftFilter && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] shrink-0">
              <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <select
                aria-label="Filtrer par type d'équipe"
                value={shiftId}
                onChange={(e) => setShiftId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-zinc-800 dark:text-zinc-100 focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-white dark:bg-zinc-900">
                  Toutes équipes (3×8)
                </option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id} className="bg-white dark:bg-zinc-900">
                    {s.name} ({s.startTime}–{s.endTime})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {(periodPreset !== 'all' || selectedShift) && (
            <span className="hidden xl:inline text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums whitespace-nowrap">
              {dateFrom && dateTo ? `${dateFrom} → ${dateTo}` : 'Toutes dates'}
              {selectedShift ? ` · ${selectedShift.name}` : ''}
            </span>
          )}
          {isAnyActive && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Réinitialiser</span>
            </button>
          )}
        </div>
      </div>

      {/* Expanded Drawer Row */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-3"
          >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 grid grid-cols-2 gap-2">
              <div>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  <CalendarRange className="w-3 h-3 shrink-0" />
                  <span>{periodLabel} · Du</span>
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setCustomDates(e.target.value, dateTo)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Au
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setCustomDates(dateFrom, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            {!hideShiftFilter && (
              <div className="md:col-span-7">
                <span className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Type d’équipe (Shift)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShiftId('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      shiftId === 'all'
                        ? 'bg-zinc-900 dark:bg-orange-600 text-white border-zinc-900 dark:border-orange-600'
                        : 'bg-zinc-50 dark:bg-[#090D14] border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Toutes équipes
                  </button>
                  {shifts.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setShiftId(s.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        shiftId === s.id
                          ? 'bg-zinc-900 dark:bg-orange-600 text-white border-zinc-900 dark:border-orange-600'
                          : 'bg-zinc-50 dark:bg-[#090D14] border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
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
            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
              {children}
            </div>
          )}
          </motion.div>
        )}
      </AnimatePresence>

      {!expanded && children && (
        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
          {children}
        </div>
      )}
    </section>
  );
}

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import { prefetchOfflineAttendanceData } from '../lib/attendanceSync.ts';
import { idbGetCache, idbSetCache } from '../lib/offlineDb.ts';
import type { Factory, Shift } from '../shared/types.ts';
import { useAuth } from './AuthContext.tsx';

export type PeriodPreset = 'all' | '7d' | '14d' | '30d' | 'this_month' | 'custom';

export const REFERENCE_TODAY = '2026-12-09';

export function computePresetDates(preset: PeriodPreset): { dateFrom: string; dateTo: string } {
  if (preset === 'all') return { dateFrom: '', dateTo: '' };
  if (preset === 'this_month') return { dateFrom: '2026-12-01', dateTo: '2026-12-31' };
  const daysBack = preset === '7d' ? 6 : preset === '14d' ? 13 : 29;
  const end = new Date(`${REFERENCE_TODAY}T12:00:00Z`);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - daysBack);
  return {
    dateFrom: start.toISOString().slice(0, 10),
    dateTo: REFERENCE_TODAY,
  };
}

interface FactoryFilterContextValue {
  factories: Factory[];
  shifts: Shift[];
  selectedFactoryId: string;
  setSelectedFactoryId: (id: string) => void;
  selectedFactory: Factory | null;
  shiftId: string;
  setShiftId: (id: string) => void;
  selectedShift: Shift | null;
  periodPreset: PeriodPreset;
  dateFrom: string;
  dateTo: string;
  applyPeriodPreset: (preset: PeriodPreset) => void;
  setCustomDates: (dateFrom: string, dateTo: string) => void;
  resetAdvancedFilters: () => void;
  activeAdvancedCount: number;
  loading: boolean;
  refreshFactories: () => Promise<void>;
}

const FactoryFilterContext = createContext<FactoryFilterContextValue | null>(null);
const META_CACHE_KEY = 'meta_factories_shifts';

export function FactoryFilterProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [factories, setFactories] = useState<Factory[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [selectedFactoryId, setSelectedFactoryIdState] = useState<string>('all');
  const [shiftId, setShiftId] = useState<string>('all');
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const refreshFactories = useCallback(async () => {
    if (!user || user.role === 'employee') {
      setFactories([]);
      setShifts([]);
      setSelectedFactoryIdState('all');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ factories: Factory[]; shifts: Shift[] }>('/meta');
      const list = res.factories || [];
      const shiftsList = res.shifts || [];
      setFactories(list);
      setShifts(shiftsList);
      void idbSetCache(META_CACHE_KEY, { factories: list, shifts: shiftsList });
      void idbSetCache('meta_factories_only', list);
      void prefetchOfflineAttendanceData(list);
      setSelectedFactoryIdState((prev) => {
        if (list.length === 1) return list[0].id;
        if (prev !== 'all' && !list.some((f) => f.id === prev)) return 'all';
        return prev;
      });
    } catch {
      const cached = await idbGetCache<{ factories: Factory[]; shifts: Shift[] }>(META_CACHE_KEY);
      if (cached) {
        const list = cached.factories || [];
        setFactories(list);
        setShifts(cached.shifts || []);
        setSelectedFactoryIdState((prev) => {
          if (list.length === 1) return list[0].id;
          if (prev !== 'all' && !list.some((f) => f.id === prev)) return 'all';
          return prev;
        });
      } else {
        setFactories([]);
        setShifts([]);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshFactories();
  }, [refreshFactories]);

  const setSelectedFactoryId = useCallback(
    (id: string) => {
      if (factories.length === 1 && factories[0]) {
        setSelectedFactoryIdState(factories[0].id);
        return;
      }
      setSelectedFactoryIdState(id);
    },
    [factories],
  );

  const applyPeriodPreset = useCallback(
    (preset: PeriodPreset) => {
      setPeriodPreset(preset);
      if (preset !== 'custom') {
        const range = computePresetDates(preset);
        setDateFrom(range.dateFrom);
        setDateTo(range.dateTo);
      } else if (!dateFrom && !dateTo) {
        const fallback = computePresetDates('30d');
        setDateFrom(fallback.dateFrom);
        setDateTo(fallback.dateTo);
      }
    },
    [dateFrom, dateTo],
  );

  const setCustomDates = useCallback((nextFrom: string, nextTo: string) => {
    setPeriodPreset('custom');
    setDateFrom(nextFrom);
    setDateTo(nextTo);
  }, []);

  const resetAdvancedFilters = useCallback(() => {
    setShiftId('all');
    setPeriodPreset('all');
    setDateFrom('');
    setDateTo('');
  }, []);

  const selectedFactory =
    selectedFactoryId === 'all'
      ? null
      : factories.find((f) => f.id === selectedFactoryId) || null;

  const selectedShift =
    shiftId === 'all' ? null : shifts.find((s) => s.id === shiftId) || null;

  const activeAdvancedCount =
    (shiftId !== 'all' ? 1 : 0) + (periodPreset !== 'all' ? 1 : 0);

  return (
    <FactoryFilterContext.Provider
      value={{
        factories,
        shifts,
        selectedFactoryId,
        setSelectedFactoryId,
        selectedFactory,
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
        loading,
        refreshFactories,
      }}
    >
      {children}
    </FactoryFilterContext.Provider>
  );
}

export function useFactoryFilter() {
  const ctx = useContext(FactoryFilterContext);
  if (!ctx) {
    throw new Error('useFactoryFilter must be used inside FactoryFilterProvider');
  }
  return ctx;
}

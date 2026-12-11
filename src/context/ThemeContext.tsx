import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface ThemeContextValue {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setRouteScope: (isCockpit: boolean) => void;
  isCockpitScope: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [publicTheme, setPublicTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('ab_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  // Back-office (/app) defaults to dark manufacturing cockpit theme
  const [cockpitTheme, setCockpitTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('ab_cockpit_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [isCockpitScope, setIsCockpitScope] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname.startsWith('/app');
  });

  const activeTheme = isCockpitScope ? cockpitTheme : publicTheme;

  useEffect(() => {
    const root = document.documentElement;
    if (activeTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [activeTheme]);

  useEffect(() => {
    localStorage.setItem('ab_theme', publicTheme);
  }, [publicTheme]);

  useEffect(() => {
    localStorage.setItem('ab_cockpit_theme', cockpitTheme);
  }, [cockpitTheme]);

  const setRouteScope = useCallback((isCockpit: boolean) => {
    setIsCockpitScope(isCockpit);
  }, []);

  const toggleTheme = useCallback(() => {
    if (isCockpitScope) {
      setCockpitTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
    } else {
      setPublicTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
    }
  }, [isCockpitScope]);

  return (
    <ThemeContext.Provider
      value={{
        theme: activeTheme,
        toggleTheme,
        setRouteScope,
        isCockpitScope,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}

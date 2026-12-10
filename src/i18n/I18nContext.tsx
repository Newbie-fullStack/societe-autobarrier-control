import React, { createContext, useContext, useEffect, useState } from 'react';
import { type Language, TRANSLATIONS } from './translations.ts';

interface I18nContextValue {
  lang: Language;
  dir: 'ltr' | 'rtl';
  setLang: (l: Language) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('ab_lang');
    return saved === 'ar' || saved === 'en' ? saved : 'fr';
  });

  const dir: 'ltr' | 'rtl' = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    localStorage.setItem('ab_lang', lang);
  }, [lang, dir]);

  const setLang = (l: Language) => setLangState(l);

  const t = (key: string): string => {
    return TRANSLATIONS[lang][key] ?? TRANSLATIONS.fr[key] ?? key;
  };

  return (
    <I18nContext.Provider value={{ lang, dir, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}

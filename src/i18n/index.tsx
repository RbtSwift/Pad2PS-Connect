import {createContext, useCallback, useContext, useEffect, useState, type ReactNode} from 'react';
import type {LocaleCode} from '../types/connect';
import {en} from './en';
import {pt, type TranslationDictionary} from './pt';

const LOCALE_STORAGE_KEY = 'pad2ps_connect_locale';

const DICTIONARIES: Record<LocaleCode, TranslationDictionary> = {
  'pt-BR': pt,
  'en-US': en,
};

export function detectInitialLocale(): LocaleCode {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'pt-BR' || saved === 'en-US') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }

  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en-US';
  }
  return 'pt-BR';
}

export function formatMessage(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : ''
  );
}

interface I18nContextValue {
  locale: LocaleCode;
  setLocale: (next: LocaleCode) => void;
  t: TranslationDictionary;
  fmt: (template: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({children}: {children: ReactNode}) {
  const [locale, setLocaleState] = useState<LocaleCode>(() => detectInitialLocale());

  const setLocale = useCallback((next: LocaleCode) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const t = DICTIONARIES[locale];

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = locale;
    document.title = t.meta.title;
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) {
      descMeta.setAttribute('content', t.meta.description);
    }
  }, [locale, t.meta.title, t.meta.description]);

  return (
    <I18nContext.Provider value={{locale, setLocale, t, fmt: formatMessage}}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  type LocaleCode,
  type TranslationDict,
  type TranslationKey,
} from '../lib/i18n';

const LANG_STORAGE_KEY = 'klive-vault-lang';

interface I18nContextValue {
  locale: LocaleCode;
  setLocale: (code: LocaleCode) => void;
  t: (key: TranslationKey) => string;
  dict: TranslationDict;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function getInitialLocale(): LocaleCode {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      return saved as LocaleCode;
    }
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<LocaleCode>(getInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, locale);
    } catch {
      // ignore storage errors
    }
  }, [locale]);

  const setLocale = useCallback((code: LocaleCode) => {
    setLocaleState(code);
  }, []);

  const dict = TRANSLATIONS[locale] ?? TRANSLATIONS.en;

  const t = useCallback(
    (key: TranslationKey) => {
      return dict[key] ?? TRANSLATIONS.en[key];
    },
    [dict]
  );

  return (
    <I18nContext.Provider value={{ locale, setLocale, t, dict }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

"use client";

import React, { createContext, useContext, useState, useEffect } from 'react';
import { Locale, translations, TranslationKeys } from './translations';
import { setActiveLocale } from '@/lib/utils';

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: TranslationKeys;
  dir: 'ltr' | 'rtl';
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

const LOCALE_STORAGE_KEY = 'preferred-locale';

function isLocale(value: string | null | undefined): value is Locale {
  return value === 'ar' || value === 'en';
}

function readLocaleCookie(): Locale | null {
  const match = document.cookie.match(/(?:^|;\s*)preferred-locale=(ar|en)(?:;|$)/);
  return match ? (match[1] as Locale) : null;
}

function writeLocaleCookie(locale: Locale) {
  document.cookie = `${LOCALE_STORAGE_KEY}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('ar'); // Default to Arabic
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Load saved locale: prefer localStorage, fall back to the cookie
    const savedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);
    // Inside the Montra app's WebView (the Cabin Studio) the page speaks the app's
    // language, so the native header and the page never disagree.
    const appLocale = (window as { __MONTRA_APP__?: { locale?: string } }).__MONTRA_APP__?.locale;
    const resolved = isLocale(appLocale) ? appLocale : isLocale(savedLocale) ? savedLocale : readLocaleCookie();
    if (resolved) {
      setLocaleState(resolved);
      // Keep cookie in sync so SSR renders the right lang/dir next time
      writeLocaleCookie(resolved);
    }
    setMounted(true);
  }, []);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem(LOCALE_STORAGE_KEY, newLocale);
    writeLocaleCookie(newLocale);

    // Update document direction and lang
    document.documentElement.dir = newLocale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = newLocale;
  };

  useEffect(() => {
    if (mounted) {
      // Set initial direction and lang
      document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.lang = locale;
    }
  }, [locale, mounted]);

  // Keep the money/number formatters in sync with the chosen language so
  // components that format inline (no locale prop) don't drift to English.
  setActiveLocale(locale);

  const value: I18nContextType = {
    locale,
    setLocale,
    t: translations[locale] as TranslationKeys,
    dir: locale === 'ar' ? 'rtl' : 'ltr',
  };

  // Always render children, including on the server. This used to return null
  // until mounted, which blanked the ENTIRE site's server HTML: crawlers got an
  // empty <body>, pages only painted after hydration, and notFound()/redirect()
  // could not set their status codes (every missing product answered 200).
  // There is no mismatch to guard against — server and first client render
  // both use the 'ar' default; a saved English preference switches after mount.

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (context === undefined) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return context;
}

/**
 * Same as useI18n but tolerates being rendered outside the provider, for UI
 * primitives (dialogs, menus) that must never crash a page just because they
 * want a translated label. Falls back to the Arabic-first default.
 */
export function useI18nOptional(): I18nContextType {
  const context = useContext(I18nContext);
  return (
    context ?? {
      locale: 'ar',
      setLocale: () => {},
      t: translations.ar as TranslationKeys,
      dir: 'rtl',
    }
  );
}

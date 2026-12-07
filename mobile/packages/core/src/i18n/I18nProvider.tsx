/**
 * React side of i18n: holds the current locale, persists it, keeps the API's
 * Accept-Language in sync, tells the backend (so push/WhatsApp messages
 * follow), and restarts the app when the text direction flips.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { configureApi } from '../api/http';
import * as authApi from '../api/auth';
import { useSession } from '../auth/session';
import { getItem, setItem, StorageKeys } from '../storage';
import { common as commonAr } from './common/ar';
import { common as commonEn } from './common/en';
import { DEFAULT_LOCALE, directionOf, nativeName, pickLocale, type Direction, type Locale } from './locales';
import { applyDirection, ensureDirectionOnStartup, isLayoutRTL, needsDirectionChange, reloadApp } from './rtl';
import { createI18n, mergeCatalogs, type Catalogs, type TFunction, type TranslateVars } from './translate';

export interface I18nContextValue {
  t: TFunction;
  locale: Locale;
  /** Direction of the selected language. */
  dir: Direction;
  /** Direction the UI is actually laid out in right now (I18nManager.isRTL). */
  isRTL: boolean;
  /** Languages the app has catalogs for, with native names for a picker. */
  locales: Array<{ code: Locale; name: string; dir: Direction }>;
  /** Persists the choice; restarts the app if the direction changes. */
  setLocale: (locale: Locale) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const CORE_CATALOGS: Catalogs = { ar: { common: commonAr }, en: { common: commonEn } };

/** Module-level mirror so code outside React (push handlers, toasts) can translate. */
let activeT: TFunction = (key) => key;
let activeLocale: Locale = 'ar';

export function getT(): TFunction {
  return activeT;
}
export function getLocale(): Locale {
  return activeLocale;
}

configureApi({ getLocale: () => activeLocale });

export interface I18nProviderProps {
  /** The app's namespaces per locale (see apps/<app>/i18n/index.ts). */
  catalogs: Catalogs;
  children: ReactNode;
  /** Rendered while the saved locale loads (keep the splash screen up instead). */
  fallback?: ReactNode;
}

export function I18nProvider({ catalogs, children, fallback = null }: I18nProviderProps) {
  // Core `common` first so an app can deliberately override a common string.
  const translator = useMemo(() => createI18n(mergeCatalogs(CORE_CATALOGS, catalogs)), [catalogs]);
  const [locale, setLocaleState] = useState<Locale | null>(null);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const syncedFor = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await getItem(StorageKeys.locale);
      // Arabic until the user picks a language in settings (owner decision
      // 2026-12-07): the phone's language is not followed, so a phone set to
      // English still opens Montra in Arabic.
      const initial = pickLocale([saved, DEFAULT_LOCALE], translator.supported);
      activeLocale = initial;
      if (await ensureDirectionOnStartup(initial)) return; // reloading
      if (!cancelled) setLocaleState(initial);
    })();
    return () => {
      cancelled = true;
    };
  }, [translator]);

  // Tell the backend once per sign-in so notifications arrive in this language.
  useEffect(() => {
    if (!signedIn || !locale) return;
    const userId = useSession.getState().user?.id ?? '';
    const key = `${userId}:${locale}`;
    if (syncedFor.current === key) return;
    syncedFor.current = key;
    if (useSession.getState().user?.locale !== locale) authApi.setLocale(locale).catch(() => undefined);
  }, [signedIn, locale]);

  const setLocale = useCallback(
    async (next: Locale) => {
      if (!translator.supported.includes(next)) return;
      await setItem(StorageKeys.locale, next);
      activeLocale = next;
      if (useSession.getState().status === 'signedIn') await authApi.setLocale(next).catch(() => undefined);
      if (needsDirectionChange(next)) {
        applyDirection(next);
        await setItem(StorageKeys.rtlReloadFor, next);
        await reloadApp();
        return;
      }
      setLocaleState(next);
    },
    [translator],
  );

  const value = useMemo<I18nContextValue | null>(() => {
    if (!locale) return null;
    const t: TFunction = (key: string, vars?: TranslateVars) => translator.translate(locale, key, vars);
    activeT = t;
    return {
      t,
      locale,
      dir: directionOf(locale),
      isRTL: isLayoutRTL(),
      locales: translator.supported.map((code) => ({ code, name: nativeName(code), dir: directionOf(code) })),
      setLocale,
    };
  }, [locale, translator, setLocale]);

  if (!value) return <>{fallback}</>;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}

"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { messages } from "./messages";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  dirFor,
  isLocale,
  type Locale,
  type Messages,
} from "./types";

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** Fully typed message tree: `t.orders.title`. Use interpolate() for `{vars}`. */
  t: Messages;
  dir: "ltr" | "rtl";
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

function readCookieLocale(): Locale | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`),
  );
  const value = match ? decodeURIComponent(match[1]) : null;
  return isLocale(value) ? value : null;
}

function persistLocale(locale: Locale) {
  try {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* storage unavailable — the in-memory choice still applies */
  }
}

/**
 * Renders children immediately with `initialLocale` (read from the cookie by
 * the server layout, so SSR markup, <html lang/dir> and the first client render
 * agree — no hydration mismatch and no blank page). A visitor who only has the
 * legacy localStorage preference is migrated to the cookie after mount.
 */
export function I18nProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    if (readCookieLocale()) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    if (isLocale(saved) && saved !== locale) {
      persistLocale(saved);
      setLocaleState(saved);
    }
    // Only on mount: later changes go through setLocale().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.documentElement.dir = dirFor(locale);
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    persistLocale(next);
    setLocaleState(next);
  }, []);

  const value = useMemo<I18nContextType>(
    () => ({ locale, setLocale, t: messages[locale], dir: dirFor(locale) }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/**
 * Like useI18n() but returns undefined outside the provider instead of
 * throwing. For low-level primitives (dialog close label) that may render in
 * isolation.
 */
export function useOptionalI18n() {
  return useContext(I18nContext);
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (context === undefined) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return context;
}

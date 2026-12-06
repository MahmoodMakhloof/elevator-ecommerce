/**
 * IBM Plex Sans Arabic (v2 identity) — 400/500/600/700, for Arabic and Latin.
 *
 * The TTFs are NOT bundled yet (the build machine had no network): `loadMontraFonts()`
 * fetches the Google Fonts static files with expo-font `loadAsync` on first launch
 * (cached by the OS afterwards) and falls back silently to the system font when
 * offline or if a URL changes. FOLLOW-UP: bundle the four TTFs under
 * packages/core/assets/fonts and pass `require(...)` sources here instead of URLs.
 *
 * Each weight is its own family: on Android a custom family + `fontWeight` picks a
 * synthesized bold, so `fontFamilyFor(weight)` returns the family for that weight
 * and callers drop `fontWeight` once the fonts are in.
 */

import * as Font from 'expo-font';
import { create } from 'zustand';

export type FontWeightKey = '400' | '500' | '600' | '700';

export const FONT_FAMILIES: Record<FontWeightKey, string> = {
  '400': 'IBMPlexSansArabic-Regular',
  '500': 'IBMPlexSansArabic-Medium',
  '600': 'IBMPlexSansArabic-SemiBold',
  '700': 'IBMPlexSansArabic-Bold',
};

/**
 * Google Fonts static TTFs (fonts.gstatic.com, family "IBM Plex Sans Arabic").
 * Written without network access: verify once online (curl -I each URL); a wrong
 * URL only means the system font is used.
 */
const BASE = 'https://fonts.gstatic.com/s/ibmplexsansarabic/v12/';
export const FONT_URLS: Record<FontWeightKey, string> = {
  '400': `${BASE}Qw3CZRtWPQCuHme67tEYUIx3Kh0PHR9N6bs61vSbfdlA.ttf`,
  '500': `${BASE}Qw3NZRtWPQCuHme67tEYUIx3Kh0PHR9N6YNe3PC5eMlAMg0.ttf`,
  '600': `${BASE}Qw3NZRtWPQCuHme67tEYUIx3Kh0PHR9N6YPy2_C5eMlAMg0.ttf`,
  '700': `${BASE}Qw3NZRtWPQCuHme67tEYUIx3Kh0PHR9N6YOW2vC5eMlAMg0.ttf`,
};

interface FontState {
  /** Weights that finished loading (a family is used only once loaded). */
  loaded: Partial<Record<FontWeightKey, true>>;
}

export const useFontStore = create<FontState>()(() => ({ loaded: {} }));

let started: Promise<void> | null = null;

/** Starts loading once per app run; never throws, never blocks rendering. */
export function loadMontraFonts(): Promise<void> {
  if (started) return started;
  started = Promise.all(
    (Object.keys(FONT_URLS) as FontWeightKey[]).map(async (w) => {
      try {
        await Font.loadAsync({ [FONT_FAMILIES[w]]: FONT_URLS[w] });
        useFontStore.setState((s) => ({ loaded: { ...s.loaded, [w]: true } }));
      } catch {
        // Offline / URL changed: the system font stays. Nothing to tell the user.
      }
    }),
  ).then(() => undefined);
  return started;
}

/** Normalizes RN fontWeight values ('bold', 'normal', 800…) to the four loaded weights. */
export function weightKey(weight: string | number | undefined | null): FontWeightKey {
  if (weight === 'bold') return '700';
  const n = typeof weight === 'number' ? weight : Number(weight);
  if (!Number.isFinite(n) || n < 450) return '400';
  if (n < 550) return '500';
  if (n < 650) return '600';
  return '700';
}

/** The family for a weight, or undefined (system font) while it is not loaded. */
export function fontFamilyFor(weight: string | number | undefined | null, loaded = useFontStore.getState().loaded): string | undefined {
  const k = weightKey(weight);
  return loaded[k] ? FONT_FAMILIES[k] : undefined;
}

/** Re-renders when fonts arrive; returns the resolver bound to the loaded set. */
export function useFontFamily(): (weight: string | number | undefined | null) => string | undefined {
  const loaded = useFontStore((s) => s.loaded);
  return (weight) => fontFamilyFor(weight, loaded);
}

/** Navigation header titles: 17/700 in Plex once loaded (doc: screen header 17). */
export function useHeaderTitleStyle(): { fontFamily?: string; fontWeight?: '700'; fontSize: number } {
  const family = useFontFamily()('700');
  return family ? { fontFamily: family, fontSize: 17 } : { fontWeight: '700', fontSize: 17 };
}

/** Tab-bar labels: 11 px, 600 active look (doc nav). */
export function useTabLabelStyle(): { fontFamily?: string; fontWeight?: '600'; fontSize: number } {
  const family = useFontFamily()('600');
  return family ? { fontFamily: family, fontSize: 11 } : { fontWeight: '600', fontSize: 11 };
}

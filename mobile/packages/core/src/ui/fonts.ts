/**
 * Tajawal (owner's choice, same as the website) — 400/500/700/800, for Arabic and Latin.
 *
 * Bundled, never downloaded: the TTFs live in packages/core/assets/fonts (OFL, see
 * OFL.txt) and reach the app two ways —
 *  1. embedded natively by the `expo-font` config plugin in each app.config.ts (new
 *     native build needed), so they are there from the first frame;
 *  2. `loadMontraFonts()` registers the same files with `Font.loadAsync(require(…))`,
 *     which covers dev clients / Expo Go built before the plugin, and web. It is
 *     local (bundled asset), so it settles in milliseconds; the root layouts keep the
 *     splash up until it settles (`useFontsReady`), so there is no system-font flash.
 *
 * Family names = the files' PostScript names (iOS registers embedded fonts by
 * PostScript name, Android by file name — both are `Tajawal-<Style>`).
 *
 * Tajawal has no 600: a literal '600' renders Medium, like `font-semibold` on the web
 * (docs/DESIGN_PREMIUM.md rule 5 keeps 700 for titles and prices).
 * On Android a custom family ignores `fontWeight` (or fakes bold), so each weight is
 * its own family: `fontFamilyFor(weight)` picks it and callers set fontWeight 'normal'.
 */

import * as Font from 'expo-font';
import { create } from 'zustand';

export type FontWeightKey = '400' | '500' | '600' | '700' | '800';

export const FONT_FAMILIES: Record<FontWeightKey, string> = {
  '400': 'Tajawal-Regular',
  '500': 'Tajawal-Medium',
  '600': 'Tajawal-Medium',
  '700': 'Tajawal-Bold',
  '800': 'Tajawal-ExtraBold',
};

/** One source per family (600 shares Medium). Paths are relative to this file. */
const FONT_SOURCES: Record<string, number> = {
  'Tajawal-Regular': require('../../assets/fonts/Tajawal-Regular.ttf'),
  'Tajawal-Medium': require('../../assets/fonts/Tajawal-Medium.ttf'),
  'Tajawal-Bold': require('../../assets/fonts/Tajawal-Bold.ttf'),
  'Tajawal-ExtraBold': require('../../assets/fonts/Tajawal-ExtraBold.ttf'),
};

interface FontState {
  /** Families that are usable (embedded or registered). */
  loaded: Partial<Record<string, true>>;
  /** Loading finished (with or without success): the splash may hide. */
  settled: boolean;
}

/** Embedded by the config plugin → usable before any async work. */
function initiallyLoaded(): Partial<Record<string, true>> {
  const out: Partial<Record<string, true>> = {};
  for (const family of Object.keys(FONT_SOURCES)) {
    try {
      if (Font.isLoaded(family)) out[family] = true;
    } catch {
      // older expo-font / web: loadAsync decides
    }
  }
  return out;
}

export const useFontStore = create<FontState>()(() => ({ loaded: initiallyLoaded(), settled: false }));

/** Never keep the splash longer than this for fonts (a broken asset must not block the app). */
const SETTLE_TIMEOUT_MS = 2500;

let started: Promise<void> | null = null;

/** Registers the bundled families once per app run; never throws, never blocks forever. */
export function loadMontraFonts(): Promise<void> {
  if (started) return started;
  const all = Promise.all(
    Object.entries(FONT_SOURCES).map(async ([family, source]) => {
      try {
        await Font.loadAsync({ [family]: source });
        useFontStore.setState((s) => ({ loaded: { ...s.loaded, [family]: true } }));
      } catch {
        // Missing asset (should not happen): that weight stays on the system font.
      }
    }),
  ).then(() => undefined);
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, SETTLE_TIMEOUT_MS));
  started = Promise.race([all, timeout]).then(() => useFontStore.setState({ settled: true }));
  return started;
}

/** True once the fonts are usable or loading gave up — gate SplashScreen.hideAsync on it. */
export function useFontsReady(): boolean {
  return useFontStore((s) => s.settled || Object.keys(s.loaded).length === Object.keys(FONT_SOURCES).length);
}

/** Normalizes RN fontWeight values ('bold', 'normal', 800…) to the five keys. */
export function weightKey(weight: string | number | undefined | null): FontWeightKey {
  if (weight === 'bold') return '700';
  const n = typeof weight === 'number' ? weight : Number(weight);
  if (!Number.isFinite(n) || n < 450) return '400';
  if (n < 550) return '500';
  if (n < 650) return '600';
  if (n < 750) return '700';
  return '800';
}

/** The family for a weight, or undefined (system font) while it is not usable. */
export function fontFamilyFor(weight: string | number | undefined | null, loaded = useFontStore.getState().loaded): string | undefined {
  const family = FONT_FAMILIES[weightKey(weight)];
  return loaded[family] ? family : undefined;
}

/** Re-renders when fonts arrive; returns the resolver bound to the loaded set. */
export function useFontFamily(): (weight: string | number | undefined | null) => string | undefined {
  const loaded = useFontStore((s) => s.loaded);
  return (weight) => fontFamilyFor(weight, loaded);
}

/**
 * Style for a raw <TextInput>/<RNText> outside core Text: the weight's family with
 * fontWeight 'normal' (Android), or the plain weight while the font is missing.
 */
export function useFontStyle(): (weight: '400' | '500' | '600' | '700' | '800') => { fontFamily?: string; fontWeight: 'normal' | '400' | '500' | '600' | '700' | '800' } {
  const familyFor = useFontFamily();
  return (weight) => {
    const fontFamily = familyFor(weight);
    return fontFamily ? { fontFamily, fontWeight: 'normal' } : { fontWeight: weight };
  };
}

/** Navigation header titles: 17/700 (doc: screen header 17). */
export function useHeaderTitleStyle(): { fontFamily?: string; fontWeight?: '700'; fontSize: number; lineHeight: number } {
  const family = useFontFamily()('700');
  // The line height gives the hamza over «أ» its room in the tabs' header (Tajawal's own line box cuts it on iOS).
  return family ? { fontFamily: family, fontSize: 17, lineHeight: 26 } : { fontWeight: '700', fontSize: 17, lineHeight: 26 };
}

/**
 * Tab-bar labels: 11 px Medium. (600 would render Tajawal Bold, too heavy at 11 px
 * under 24 px line icons; focus is shown by colour, as on the web nav.)
 */
export function useTabLabelStyle(): { fontFamily?: string; fontWeight?: '500'; fontSize: number; lineHeight: number } {
  const family = useFontFamily()('500');
  return family ? { fontFamily: family, fontSize: 11, lineHeight: 16 } : { fontWeight: '500', fontSize: 11, lineHeight: 16 };
}

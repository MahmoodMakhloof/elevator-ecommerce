/**
 * Appearance override: light / dark / follow the system, kept on this device.
 *
 * `useTheme()` reads React Native's `useColorScheme()`, and the apps declare
 * `userInterfaceStyle: 'automatic'`. `Appearance.setColorScheme` overrides the
 * scheme for the whole app (our theme, native headers, alerts, the status
 * bar), so no theme code changes: 'system' hands control back to the OS
 * ('unspecified' since RN 0.82; older versions took null).
 *
 * Call `restoreThemePreference()` once at startup (root layout); screens read
 * and change it with `useThemePreference()`.
 */

import * as ReactNative from 'react-native';
import { create } from 'zustand';
import { getItem, setItem } from './storage';

export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

const STORAGE_KEY = 'montra.appearance';

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

function apply(pref: ThemePreference): void {
  try {
    // Read loosely: older RN typings (and the lite typecheck shim) lack setColorScheme.
    const appearance = (ReactNative as unknown as { Appearance?: { setColorScheme?: (scheme: string | null) => void } }).Appearance;
    if (!appearance || typeof appearance.setColorScheme !== 'function') return;
    appearance.setColorScheme(pref === 'system' ? 'unspecified' : pref);
  } catch {
    // Unsupported platform (web) or an older RN: the system scheme stays in charge.
  }
}

interface ThemePreferenceState {
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
}

export const useThemePreferenceStore = create<ThemePreferenceState>()((set) => ({
  preference: 'system',
  setPreference: (pref) => {
    set({ preference: pref });
    apply(pref);
    void setItem(STORAGE_KEY, pref === 'system' ? null : pref);
  },
}));

let restoring: Promise<void> | null = null;

/** Applies the stored choice. Safe to call more than once. */
export function restoreThemePreference(): Promise<void> {
  if (!restoring) {
    restoring = getItem(STORAGE_KEY).then((raw) => {
      const pref = isThemePreference(raw) ? raw : 'system';
      useThemePreferenceStore.setState({ preference: pref });
      if (pref !== 'system') apply(pref);
    });
  }
  return restoring;
}

export function useThemePreference(): [ThemePreference, (pref: ThemePreference) => void] {
  const preference = useThemePreferenceStore((s) => s.preference);
  const setPreference = useThemePreferenceStore((s) => s.setPreference);
  return [preference, setPreference];
}

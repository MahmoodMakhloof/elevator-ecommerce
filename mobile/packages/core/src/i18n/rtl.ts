/**
 * Layout direction. React Native only applies I18nManager.forceRTL after a
 * full JS reload, so a language switch that flips direction must restart the
 * bundle. Startup also re-checks, because the device language (which RN
 * follows by default) may differ from the language the user picked.
 */

import { DevSettings, I18nManager } from 'react-native';
import * as Updates from 'expo-updates';
import { getItem, setItem, StorageKeys } from '../storage';
import { directionOf, type Locale } from './locales';

export function isLayoutRTL(): boolean {
  return I18nManager.isRTL;
}

/** True when the running layout direction does not match `locale`. */
export function needsDirectionChange(locale: Locale): boolean {
  return (directionOf(locale) === 'rtl') !== I18nManager.isRTL;
}

/** Sets the direction for the next launch. Takes effect only after reloadApp(). */
export function applyDirection(locale: Locale): void {
  const rtl = directionOf(locale) === 'rtl';
  // allowRTL(false) matters too: otherwise an Arabic-language phone keeps
  // flipping an English UI back to RTL.
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
}

export async function reloadApp(): Promise<void> {
  try {
    if (__DEV__) {
      // expo-updates cannot reload in development builds / Expo Go.
      DevSettings.reload();
      return;
    }
    await Updates.reloadAsync();
  } catch {
    DevSettings.reload();
  }
}

/**
 * Called once at startup. Reloads at most once per locale: if the platform
 * ignores forceRTL (e.g. supportsRTL missing in the native config), we would
 * otherwise loop forever. Returns true when a reload was started.
 */
export async function ensureDirectionOnStartup(locale: Locale): Promise<boolean> {
  if (!needsDirectionChange(locale)) {
    await setItem(StorageKeys.rtlReloadFor, null);
    return false;
  }
  applyDirection(locale);
  const attempted = await getItem(StorageKeys.rtlReloadFor);
  if (attempted === locale) return false;
  await setItem(StorageKeys.rtlReloadFor, locale);
  await reloadApp();
  return true;
}

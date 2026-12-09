/**
 * Small key/value persistence on top of expo-secure-store.
 *
 * SecureStore (Keychain / Keystore) is used for everything — token, cached
 * user, locale — so the apps need no AsyncStorage dependency. Values must stay
 * small (iOS historically warns above ~2 KB), hence only trimmed objects are
 * cached here.
 */

import * as SecureStore from 'expo-secure-store';

export const StorageKeys = {
  token: 'montra.session.token',
  user: 'montra.session.user',
  traderProfile: 'montra.session.trader',
  locale: 'montra.locale',
  rtlReloadFor: 'montra.rtlReloadFor',
  pushToken: 'montra.push.token',
  firstTouch: 'montra.attribution.first_touch',
  /** Random install id, sent only with a friend's invite code (referral review of look-alike sign-ups). */
  installId: 'montra.attribution.install_id',
} as const;

export async function getItem(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    // A corrupted keystore entry (seen after Android backup/restore) must not crash startup.
    return null;
  }
}

export async function setItem(key: string, value: string | null): Promise<void> {
  try {
    if (value === null) await SecureStore.deleteItemAsync(key);
    else await SecureStore.setItemAsync(key, value);
  } catch {
    // Persistence is best-effort; the in-memory state still works this session.
  }
}

export async function getJson<T>(key: string): Promise<T | null> {
  const raw = await getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setJson(key: string, value: unknown): Promise<void> {
  return setItem(key, value === null || value === undefined ? null : JSON.stringify(value));
}

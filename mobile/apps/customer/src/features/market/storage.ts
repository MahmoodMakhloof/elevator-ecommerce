/**
 * Local persistence for the market feature on top of core's SecureStore
 * helpers (the app has no AsyncStorage). SecureStore values should stay
 * around 2 KB, so larger JSON (the request draft) is split into chunks.
 */

import { getItem, setItem } from '@montra/core';

export const MarketKeys = {
  /** Last delivery country used (also the "default country" setting). */
  country: 'montra.market.country',
  draft: 'montra.market.draft',
} as const;

const CHUNK = 1000; // characters; Arabic is 2 bytes each in UTF-8 → ≤ 2 KB
const MAX_CHUNKS = 12;

export async function getChunkedJson<T>(key: string): Promise<T | null> {
  const countRaw = await getItem(`${key}.n`);
  const count = Number(countRaw);
  if (!count || count > MAX_CHUNKS) return null;
  const parts = await Promise.all(Array.from({ length: count }, (_, i) => getItem(`${key}.${i}`)));
  if (parts.some((p) => p === null)) return null;
  try {
    return JSON.parse(parts.join('')) as T;
  } catch {
    return null;
  }
}

export async function setChunkedJson(key: string, value: unknown | null): Promise<void> {
  const prev = Number(await getItem(`${key}.n`)) || 0;
  if (value === null || value === undefined) {
    await setItem(`${key}.n`, null);
    await Promise.all(Array.from({ length: prev }, (_, i) => setItem(`${key}.${i}`, null)));
    return;
  }
  const json = JSON.stringify(value);
  const parts: string[] = [];
  for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
  if (parts.length > MAX_CHUNKS) return; // too large to persist; the in-memory draft still works
  // Clear the count first so a crash mid-write never yields a half-old draft.
  await setItem(`${key}.n`, null);
  await Promise.all(parts.map((p, i) => setItem(`${key}.${i}`, p)));
  await Promise.all(
    Array.from({ length: Math.max(0, prev - parts.length) }, (_, i) => setItem(`${key}.${parts.length + i}`, null)),
  );
  await setItem(`${key}.n`, String(parts.length));
}

export function getLastCountry(): Promise<string | null> {
  return getItem(MarketKeys.country);
}

export function setLastCountry(code: string | null): Promise<void> {
  return setItem(MarketKeys.country, code);
}

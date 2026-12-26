/**
 * Build-time configuration. Expo inlines `process.env.EXPO_PUBLIC_*` at bundle
 * time, so these must be read with the literal member expression (no
 * destructuring, no dynamic keys) or the value silently stays undefined.
 */

const DEFAULT_API_URL = 'https://api.montralift.com/api/v1';
const DEFAULT_WEB_URL = 'https://montralift.com';
const DEFAULT_TRADER_WEB_URL = 'https://trader.montralift.com';

function withoutTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

/** Keeps digits only ("+20 100-123" → "20100123"); empty → null. */
export function normalizePhoneDigits(value: string | undefined): string | null {
  const digits = (value || '').replace(/\D+/g, '');
  return digits.length >= 8 ? digits : null;
}

export const config = {
  /** REST API root, including the global `/api/v1` prefix. */
  apiUrl: withoutTrailingSlash(process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL),
  /** Customer storefront, used by WebViews (Cabin Studio) and share links. */
  webUrl: withoutTrailingSlash(process.env.EXPO_PUBLIC_WEB_URL || DEFAULT_WEB_URL),
  /** Trader portal, used for flows the business app links out to. */
  traderWebUrl: withoutTrailingSlash(process.env.EXPO_PUBLIC_TRADER_WEB_URL || DEFAULT_TRADER_WEB_URL),
  /**
   * Montra support WhatsApp number as E.164 digits without "+" (e.g. "201001234567"), or null.
   * Only the answer while the admin's own setting is not known: screens use `useSupportWhatsapp()`.
   */
  supportWhatsapp: normalizePhoneDigits(process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP),
  /** Ordinary JSON calls give up after this; the screen then offers a retry. */
  requestTimeoutMs: 30_000,
  /** Uploads get longer: a few photos over a weak 3G link easily exceed 30s. */
  uploadTimeoutMs: 120_000,
} as const;

/** Turns a relative upload path from the API ("/uploads/x.webp") into a full URL. */
export function assetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:|file:|data:|content:)/i.test(path)) return path;
  const origin = config.apiUrl.replace(/\/api\/v\d+$/, '');
  return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** A shelf's picture at the size of a tile: the site keeps a small twin (-s) beside each of its own; any other picture as it is. */
export function shelfPicture(path: string | null | undefined): string | null {
  return assetUrl(path)?.replace(/(\/images\/categories\/[a-z0-9-]+?)(?:-s)?\.webp(?=$|\?)/, '$1-s.webp') ?? null;
}

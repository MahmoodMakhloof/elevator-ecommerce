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

export const config = {
  /** REST API root, including the global `/api/v1` prefix. */
  apiUrl: withoutTrailingSlash(process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL),
  /** Customer storefront, used by WebViews (Cabin Studio) and share links. */
  webUrl: withoutTrailingSlash(process.env.EXPO_PUBLIC_WEB_URL || DEFAULT_WEB_URL),
  /** Trader portal, used for flows the business app links out to. */
  traderWebUrl: withoutTrailingSlash(process.env.EXPO_PUBLIC_TRADER_WEB_URL || DEFAULT_TRADER_WEB_URL),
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

/**
 * OWNER: foundation. Rewrites incoming system URLs before expo-router matches
 * them. Universal links / Android app links for the storefront (see
 * app.config.ts `associatedDomains` / `intentFilters` and README "App links")
 * arrive with the WEB path, which differs from the app's routes:
 *
 *   https://montralift.com/items/<slug>          → /shop/item/<slug>   (the item screen accepts a slug as id)
 *   https://montralift.com/market/requests/<id>  → /request/<id>
 *   https://montralift.com/market/requests       → /requests
 *   https://montralift.com/market/rate/<offerId> → /request/offer/<offerId>  (WhatsApp template montra_rate_trader)
 *   https://montralift.com/market/r/<id>         → /request/<id>       (only if one arrives: not claimed as an app link, the web teaser serves non-owners)
 *   https://montralift.com/cart/share/<token>    → /shop/cart-share/<token>  (ready cart link)
 *
 * Anything else passes through unchanged (montra:// links already use app routes).
 * Parsed with a regex: React Native's URL polyfill does not implement pathname/hostname everywhere.
 */

const WEB_URL = /^https?:\/\/(?:www\.)?[^/?#]+(\/[^?#]*)?(?:[?#].*)?$/i;
const SEGMENT = /^[A-Za-z0-9._~%-]{1,200}$/;

/** Exported for tests: maps a web path ("/items/x") to an app path, or null when it is not a storefront link we handle. */
export function appPathForWebPath(webPath: string): string | null {
  const parts = webPath.split('/').filter(Boolean);
  if (parts[0] === 'items' && parts.length === 2 && SEGMENT.test(parts[1])) return `/shop/item/${parts[1]}`;
  if (parts[0] === 'market' && parts[1] === 'rate' && parts.length === 3 && SEGMENT.test(parts[2])) return `/request/offer/${parts[2]}`;
  if (parts[0] === 'market' && parts[1] === 'r' && parts.length === 3 && SEGMENT.test(parts[2])) return `/request/${parts[2]}`;
  if (parts[0] === 'cart' && parts[1] === 'share' && parts.length === 3 && SEGMENT.test(parts[2])) return `/shop/cart-share/${parts[2]}`;
  if (parts[0] === 'market' && parts[1] === 'requests') {
    if (parts.length === 2) return '/requests';
    if (parts.length === 3 && SEGMENT.test(parts[2])) return `/request/${parts[2]}`;
  }
  return null;
}

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const m = WEB_URL.exec(path);
    if (!m) return path;
    return appPathForWebPath(m[1] ?? '/') ?? path;
  } catch {
    return path;
  }
}

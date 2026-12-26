/**
 * OWNER: foundation. Rewrites incoming system URLs before expo-router matches
 * them. Universal links / Android app links for the storefront (see
 * app.config.ts `associatedDomains` / `intentFilters` and README "App links")
 * arrive with the WEB path, which differs from the app's routes:
 *
 *   https://montralift.com/items/<slug>          → /shop/item/<slug>   (the item screen accepts a slug as id)
 *   https://montralift.com/market/requests/<id>  → /request/<id>
 *   https://montralift.com/market/requests       → /requests
 *   https://montralift.com/requests              → /requests           (the site's «كل طلباتي»; not claimed as an app link yet)
 *   https://montralift.com/market/rate/<offerId> → /request/offer/<offerId>  (WhatsApp template montra_rate_trader)
 *   https://montralift.com/market/r/<id>         → /request/<id>       (only if one arrives: not claimed as an app link, the web teaser serves non-owners)
 *   https://montralift.com/cart/share/<token>    → /shop/cart-share/<token>  (ready cart link)
 *   https://montralift.com/technicians/jobs/<id> → /technicians/jobs/<id>     (deeper paths: the same job)
 *   https://montralift.com/tenders/<id|new>      → /tender/<id|new>
 *   https://montralift.com/orders/<id>[/invoice|/review] → /shop/orders/<id>
 *   https://montralift.com/cabin-orders/<id>     → /project/cabin-orders/<id>
 *   https://montralift.com/used/<id|new|mine…>   → /used/<…>  (same routes in the app, incl. seller/<id>, wanted/<id>)
 *   https://montralift.com/support/<id|new>      → /support/<id|new>
 *   https://montralift.com/categories[/<slug>]    → /shop/categories, /shop/category/<slug>  (the screen accepts a slug as id; not claimed as an app link yet)
 *   https://montralift.com/categories/<slug>/<choice> → /shop/category/<slug>?facet=<choice>  (the shelf, already narrowed: «10-hp»)
 *   https://montralift.com/guides[/<slug>]        → /guides[/<slug>]  (native maintenance guide; Arabic slug, encoded or not)
 *   https://montralift.com/fault-codes[/<brand>/<model>/<code>] → the same path  (native code page; not claimed as an app link yet)
 *   https://montralift.com/invite/<code>         → /invite  (a friend's invite; _layout keeps the code via captureAppAttribution)
 *   https://montralift.com/elevator-price-calculator#floors=6&cabin=450… → /project/calculator?floors=6&cabin=450…  (a price someone sent; not claimed as an app link yet)
 *
 * Anything else passes through unchanged (montra:// links already use app routes).
 * Parsed with a regex: React Native's URL polyfill does not implement pathname/hostname everywhere.
 */

const WEB_URL = /^https?:\/\/(?:www\.)?[^/?#]+(\/[^?#]*)?(?:[?#].*)?$/i;
const SEGMENT = /^[A-Za-z0-9._~%-]{1,200}$/;
/** Guide slugs are Arabic words joined by hyphens: percent-encoded in a URL, sometimes already decoded. */
const GUIDE_SLUG = /^[^/?#\s]{1,300}$/;

/** Exported for tests: maps a web path ("/items/x") to an app path, or null when it is not a storefront link we handle. */
export function appPathForWebPath(webPath: string): string | null {
  const parts = webPath.split('/').filter(Boolean);
  if (parts[0] === 'items' && parts.length === 2 && SEGMENT.test(parts[1])) return `/shop/item/${parts[1]}`;
  if (parts[0] === 'market' && parts[1] === 'rate' && parts.length === 3 && SEGMENT.test(parts[2])) return `/request/offer/${parts[2]}`;
  if (parts[0] === 'market' && parts[1] === 'r' && parts.length === 3 && SEGMENT.test(parts[2])) return `/request/${parts[2]}`;
  if (parts[0] === 'cart' && parts[1] === 'share' && parts.length === 3 && SEGMENT.test(parts[2])) return `/shop/cart-share/${parts[2]}`;
  // Customer pages shared or sent by WhatsApp/push: the first id segment wins, deeper web tabs land on it.
  const id = (i: number) => (parts.length > i && SEGMENT.test(parts[i]) ? parts[i] : null);
  if (parts[0] === 'technicians' && parts[1] === 'jobs' && id(2)) return `/technicians/jobs/${parts[2]}`;
  if (parts[0] === 'tenders' && id(1)) return `/tender/${parts[1]}`;
  if (parts[0] === 'orders' && id(1)) return `/shop/orders/${parts[1]}`;
  if (parts[0] === 'cabin-orders' && id(1)) return `/project/cabin-orders/${parts[1]}`;
  if (parts[0] === 'support' && id(1) && parts.length === 2) return `/support/${parts[1]}`;
  if (parts[0] === 'used' && (parts.length === 2 || parts.length === 3) && parts.slice(1).every((x) => SEGMENT.test(x))) {
    return `/${parts.join('/')}`;
  }
  if (parts[0] === 'invite' && parts.length === 2 && /^[A-Za-z0-9]{4,12}$/.test(parts[1])) return '/invite';
  if (parts[0] === 'categories' && parts.length === 3 && SEGMENT.test(parts[1]) && /^[a-z0-9-]{1,60}$/.test(parts[2])) return `/shop/category/${parts[1]}?facet=${parts[2]}`;
  if (parts[0] === 'categories') return parts.length === 2 && SEGMENT.test(parts[1]) ? `/shop/category/${parts[1]}` : '/shop/categories';
  if (parts[0] === 'guides') {
    if (parts.length === 1) return '/guides';
    if (parts.length === 2 && GUIDE_SLUG.test(parts[1])) return `/guides/${parts[1]}`;
  }
  if (parts[0] === 'fault-codes') return parts.length === 4 && parts.every((x) => SEGMENT.test(x)) ? `/${parts.join('/')}` : '/fault-codes';
  if (parts[0] === 'requests' && parts.length === 1) return '/requests';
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
    if ((m[1] ?? '').replace(/\/$/, '') === '/elevator-price-calculator') return `/project/calculator${/#[\w=&]{1,200}$/.test(path) ? path.slice(path.indexOf('#')).replace('#', '?') : ''}`;
    return appPathForWebPath(m[1] ?? '/') ?? path;
  } catch {
    return path;
  }
}

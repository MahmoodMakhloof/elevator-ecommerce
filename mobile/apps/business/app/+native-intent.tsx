/**
 * Rewrites incoming trader-portal links before expo-router matches them.
 * Universal links / Android app links for trader.montralift.com (see
 * app.config.ts TRADER_LINK_* and README "App links (business app)") arrive
 * with the WEB path; this maps them to app routes:
 *
 *   /market/<id>                    → /trader/request/<id>   (WhatsApp template montra_part_request)
 *   /dashboard/market               → /(trader)/market
 *   /dashboard/market/settings      → /trader/market-settings
 *   /dashboard/market/<id>          → /trader/request/<id>
 *   /dashboard/orders               → /(trader)/orders
 *   /dashboard/orders/<subOrderId>  → /trader/orders/<subOrderId>   (the web page takes a sub-order id too)
 *   /dashboard/sub-orders/<id>      → /trader/orders/<id>
 *   /dashboard/returns[/<id>]       → /trader/returns[/<id>]
 *   /dashboard/listings             → /(trader)/products
 *   /dashboard/listings/quick-edit  → /trader/products/bulk
 *   /dashboard/listings/<id>        → /trader/products/<id>
 *   /dashboard/projects[/<id>]      → /trader/projects[/<id>]
 *   /dashboard/tenders[/<id>]       → /tenders[/<id>]
 *   /dashboard/used[/<id>]          → /used[/<id>]
 *   /dashboard/notifications        → /account/notifications
 *   /dashboard/support              → /account/support
 *   /dashboard                      → /
 *   /provider/jobs/<id>             → /provider/job/<id>   (PROVIDERS «خدمات»)
 *   /provider                       → /(provider)/jobs
 *
 * Other portal URLs open the home screen; montra-business:// links pass
 * through unchanged (they already use app routes). A route of the other mode (e.g. a factory opening a trader
 * link) is handled by the group layouts' guards.
 * Parsed with a regex: React Native's URL polyfill does not implement pathname/hostname everywhere.
 */

const WEB_URL = /^https?:\/\/(?:www\.)?[^/?#]+(\/[^?#]*)?(?:[?#].*)?$/i;
const SEGMENT = /^[A-Za-z0-9._~%-]{1,200}$/;

/** Exported for tests: maps a trader-portal path to an app path, or null when we do not handle it. */
export function appPathForTraderPath(webPath: string): string | null {
  const p = webPath.split('/').filter(Boolean);
  const id = (i: number) => (p.length === i + 1 && SEGMENT.test(p[i]) ? p[i] : null);
  if (p[0] === 'market' && id(1)) return `/trader/request/${p[1]}`;
  // PROVIDERS: provider-dashboard links (/provider/jobs/<id>, as in notifications and WhatsApp buttons).
  if (p[0] === 'provider' && p[1] === 'jobs' && id(2)) return `/provider/job/${p[2]}`;
  if (p[0] === 'provider' && p.length === 1) return '/(provider)/jobs';
  if (p[0] !== 'dashboard') return null;
  if (p.length === 1) return '/';
  switch (p[1]) {
    case 'market':
      if (p.length === 2) return '/(trader)/market';
      if (p[2] === 'settings' && p.length === 3) return '/trader/market-settings';
      return id(2) ? `/trader/request/${p[2]}` : null;
    case 'orders':
      if (p.length === 2) return '/(trader)/orders';
      return id(2) ? `/trader/orders/${p[2]}` : null;
    case 'sub-orders':
      return id(2) ? `/trader/orders/${p[2]}` : null;
    case 'returns':
      if (p.length === 2) return '/trader/returns';
      return id(2) ? `/trader/returns/${p[2]}` : null;
    case 'listings':
      if (p.length === 2) return '/(trader)/products';
      if (p[2] === 'quick-edit' && p.length === 3) return '/trader/products/bulk';
      if (p[2] === 'new' && p.length === 3) return '/trader/products/new';
      return id(2) ? `/trader/products/${p[2]}` : null;
    case 'projects':
      if (p.length === 2) return '/trader/projects';
      return id(2) ? `/trader/projects/${p[2]}` : null;
    case 'tenders':
      // Supply tenders (trader portal /dashboard/tenders[/<id>]).
      if (p.length === 2) return '/tenders';
      return id(2) ? `/tenders/${p[2]}` : null;
    case 'used':
      if (p.length === 2) return '/used';
      return id(2) ? `/used/${p[2]}` : null;
    case 'notifications':
      return p.length === 2 ? '/account/notifications' : null;
    case 'support':
      return p.length === 2 ? '/account/support' : null;
    default:
      return null;
  }
}

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const m = WEB_URL.exec(path);
    if (!m) return path;
    // The app claims every /dashboard… and /market/… link (app.config.ts), so an
    // unmapped portal page (settings, analytics…) opens the home screen instead of +not-found.
    return appPathForTraderPath(m[1] ?? '/') ?? '/';
  } catch {
    return path;
  }
}

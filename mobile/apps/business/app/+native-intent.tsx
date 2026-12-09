/**
 * Rewrites incoming trader-portal links before expo-router matches them.
 * Universal links / Android app links for trader.montralift.com (see
 * app.config.ts TRADER_LINK_* and README "App links (business app)") arrive
 * with the WEB path; this maps them to app routes:
 *
 *   /market/<id>                    → /trader/request/<id>   (WhatsApp template montra_part_request)
 *   /r/<token>                      → /trader/reply-link/<token>   (signed reply link, storefront host: the screen resolves it to the request, or opens the web page)
 *   /dashboard/market               → /trader/market         (full quote-request list)
 *   /dashboard/market/settings      → /trader/market-settings
 *   /dashboard/market/<id>          → /trader/request/<id>
 *   /dashboard/orders               → /trader/orders         (full shop-order list)
 *   /dashboard/orders/<subOrderId>  → /trader/orders/<subOrderId>   (the web page takes a sub-order id too)
 *   /dashboard/sub-orders/<id>      → /trader/orders/<id>
 *   /dashboard/returns[/<id>]       → /trader/returns[/<id>]
 *   /dashboard/listings             → /(trader)/products
 *   /dashboard/listings/quick-edit  → /trader/products/bulk
 *   /dashboard/listings/<id>        → /trader/products/<id>
 *   /dashboard/tenders[/<id>]       → /tenders[/<id>]
 *   /dashboard/used[/<id>]          → /used[/<id>]
 *   /dashboard/notifications        → /account/notifications
 *   /dashboard/support[/new|/<id>]  → /account/support[/new|/<id>]
 *   /dashboard/cabin-orders[/<id>]  → /factory/cabin-orders[/<id>]   (factory mode)
 *   /dashboard/cabin-catalog        → the factory «الكتالوج» tab
 *   /dashboard/balance              → «الفلوس» tab of the account's mode
 *   /dashboard/team                 → «الفريق» tab of the account's mode
 *   /dashboard/item-requests        → /trader/item-requests
 *   /dashboard/market/plan          → /trader/market-plan
 *   /dashboard/market/featured      → /trader/market-featured
 *   /dashboard/trust                → /account/trust
 *   /dashboard/settings             → /account/company      (the portal's Settings opens on the company profile)
 * Tabs go through /account/open/<tab>, which picks the mode's group once the session is known.
 *   /dashboard/inbox                → /   (home = «الصندوق» of the account's mode)
 *   /dashboard                      → /
 * (/provider/… links are not handled: the «خدمات» mode moved to the customer app, so they open the
 *  home screen, which shows providers where their account lives now.)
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
  if (p[0] === 'r' && id(1)) return `/trader/reply-link/${p[1]}`;
  if (p[0] !== 'dashboard') return null;
  if (p.length === 1) return '/';
  switch (p[1]) {
    case 'market':
      if (p.length === 2) return '/trader/market';
      if (p[2] === 'settings' && p.length === 3) return '/trader/market-settings';
      if (p[2] === 'plan' && p.length === 3) return '/trader/market-plan';
      if (p[2] === 'featured' && p.length === 3) return '/trader/market-featured';
      return id(2) ? `/trader/request/${p[2]}` : null;
    case 'orders':
      if (p.length === 2) return '/trader/orders';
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
    case 'tenders':
      // Supply tenders (trader portal /dashboard/tenders[/<id>]).
      if (p.length === 2) return '/tenders';
      return id(2) ? `/tenders/${p[2]}` : null;
    case 'used':
      if (p.length === 2) return '/used';
      return id(2) ? `/used/${p[2]}` : null;
    case 'inbox':
      return p.length === 2 ? '/' : null;
    case 'notifications':
      return p.length === 2 ? '/account/notifications' : null;
    case 'support':
      if (p.length === 2) return '/account/support';
      if (p[2] === 'new' && p.length === 3) return '/account/support/new';
      return id(2) ? `/account/support/${p[2]}` : null;
    case 'cabin-orders':
      if (p.length === 2) return '/factory/cabin-orders';
      return id(2) ? `/factory/cabin-orders/${p[2]}` : null;
    case 'cabin-catalog':
      return p.length === 2 ? '/account/open/catalog' : null;
    case 'balance':
      return p.length === 2 ? '/account/open/finance' : null;
    case 'team':
      return p.length === 2 ? '/account/open/team' : null;
    case 'item-requests':
      return p.length === 2 ? '/trader/item-requests' : null;
    case 'trust':
      return p.length === 2 ? '/account/trust' : null;
    case 'settings':
      return p.length === 2 ? '/account/company' : null;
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

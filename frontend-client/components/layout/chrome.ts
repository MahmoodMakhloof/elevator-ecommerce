/**
 * Which pages are «focused journeys» on phones: they draw their own screen
 * header (back + title) and their own bottom action, as the v2 references do
 * (A-*, T-Request, T-Offers…). There the site header, the footer and the
 * bottom bar step aside below lg; on desktop the site chrome stays.
 */
export function isFocusRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  if (["/login", "/register", "/forgot-password", "/reset-password", "/market", "/l/request", "/profile/verification"].includes(pathname)) return true;
  return /^\/market\/requests\/[^/]+\/?$/.test(pathname);
}

/**
 * Transactional / form routes (W-01, W-03): the user is paying, filling a form
 * or reading a product with its own sticky buy bar. The bottom tab bar and its
 * raised «اطلب» button step aside there (below lg), so nothing fixed competes
 * with the one primary action. The site header stays.
 */
export function isTransactionalRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    /^\/(cart|checkout)(\/|$)/.test(pathname) ||
    /^\/items\/[^/]+\/?$/.test(pathname) ||
    /^\/(support\/new|technicians\/request|tenders\/new|design-cabin\/review|returns\/new)(\/|$)/.test(pathname) ||
    /^\/orders\/[^/]+\/review\/?$/.test(pathname)
  );
}

/**
 * Pages where the customer is deciding something (comparing the offers on a
 * request): one row of links instead of the full site footer (FooterCompact).
 */
export function usesCompactFooter(pathname: string | null): boolean {
  return !!pathname && /^\/market\/requests\/[^/]+\/?$/.test(pathname);
}

/** Bottom bar hidden: the focused journeys and the transactional routes. */
export function hidesBottomNav(pathname: string | null): boolean {
  return isFocusRoute(pathname) || isTransactionalRoute(pathname);
}

/**
 * Where the floating «مساعدة» button may show.
 *  - "none": never (cart and checkout: nothing may cover «المتابعة للدفع»).
 *  - "all": desktop and phones (browse pages UX_IA §3 names: home, categories).
 *  - "desktop": lg and up only: on phones it would sit over cards and CTAs.
 */
export function helpFabMode(pathname: string | null): "none" | "all" | "desktop" {
  if (!pathname) return "desktop";
  if (/^\/(cart|checkout)(\/|$)/.test(pathname)) return "none";
  if (isFocusRoute(pathname) || isTransactionalRoute(pathname)) return "desktop";
  if (["/", "/categories", "/how-it-works", "/about"].includes(pathname)) return "all";
  return "desktop";
}

/** Tabs of the customer site (docs/UX_IA.md §3): the same five as the app. */
export const ORDERS_PREFIXES = [
  "/market/requests",
  "/orders",
  "/returns",
  "/technicians/jobs",
  "/technicians/contracts",
  "/tenders",
  "/projects",
  "/cabin-orders",
  "/service-requests",
  "/maintenance",
  "/used/mine",
];
export const INBOX_PREFIXES = ["/notifications", "/support"];
export const ACCOUNT_PREFIXES = ["/profile", "/wallet", "/favorites", "/rewards", "/provider", "/account"];

export type TabKey = "home" | "need" | "orders" | "inbox" | "account";

export function activeTab(pathname: string | null): TabKey | null {
  if (!pathname) return null;
  const starts = (list: string[]) => list.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (pathname === "/") return "home";
  // The store and its product pages belong to «الرئيسية» (W-35): no tab was lit there.
  if (starts(["/items", "/categories", "/brands"])) return "home";
  if (pathname === "/need") return "need";
  if (starts(ORDERS_PREFIXES)) return "orders";
  if (starts(INBOX_PREFIXES)) return "inbox";
  if (starts(ACCOUNT_PREFIXES)) return "account";
  return null;
}

/** The eight sections (docs/UX_IA.md §1 «الأقسام الثمانية»), in that order. */
export const SECTIONS = [
  { key: "market", href: "/market" },
  { key: "store", href: "/items" },
  { key: "technicians", href: "/technicians" },
  { key: "tenders", href: "/tenders" },
  { key: "used", href: "/used" },
  { key: "projects", href: "/projects/tool" },
  { key: "studio", href: "/studio" },
  { key: "pro", href: "/profile/verification" },
] as const;

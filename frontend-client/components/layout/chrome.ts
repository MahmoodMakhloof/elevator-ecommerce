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

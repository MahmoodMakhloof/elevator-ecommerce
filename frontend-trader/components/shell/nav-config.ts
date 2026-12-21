import {
  Bell,
  Boxes,
  ClipboardList,
  FilePlus2,
  Inbox,
  Gavel,
  LayoutDashboard,
  LifeBuoy,
  Package,
  Recycle,
  ReceiptText,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

import type { Messages } from "@/lib/i18n";
import { isNavKeyOpen, type PilotScope } from "@/lib/pilot";
import { canSeeNav, isOwnerOnlyPath } from "@/lib/team-access";
import type { MemberRole } from "@/lib/types/business";
import type { UserRole } from "@/lib/types";

export type NavGroupKey = "today" | "catalog" | "money" | "account";

export interface NavItem {
  key: string;
  /** Drawer / sidebar section. Home sits above the groups (no group). */
  group?: NavGroupKey;
  href: string;
  label: string;
  icon: LucideIcon;
  /** "/dashboard" must match exactly or it lights up on every page. */
  exact?: boolean;
  /** Extra path prefixes that belong to this item (legacy routes, details). */
  alsoMatches?: string[];
}

/**
 * Sidebar per audience and team role. Gate the portal itself with canUsePortal(); this
 * picks which pages each audience sees, then hides what the team role may not use
 * (lib/team-access.ts, same rules as the business app's teamRole.ts: SALES no money and
 * no team, ACCOUNTS no work and no team). `teamRole` defaults to OWNER: a portal account
 * is the owner of its own business.
 */
export function getNavigation(
  role: UserRole | undefined,
  t: Messages,
  teamRole: MemberRole | null = "OWNER",
  isMember = false,
  pilot: PilotScope | null = null,
): NavItem[] {
  return withGroups(audienceNavigation(role, t)).filter((item) => canSeeNav(teamRole, item.key, isMember) && isNavKeyOpen(pilot, item.key));
}

/**
 * True when `pathname` belongs to a section of this audience that the team role
 * (or membership) hides, or to an owner-only page: the layout shows a "not for
 * your role" screen there instead of a page whose calls would all answer 403.
 */
export function isBlockedForRole(
  pathname: string | null,
  role: UserRole | undefined,
  t: Messages,
  teamRole: MemberRole | null,
  isMember: boolean,
  pilot: PilotScope | null = null,
): boolean {
  if (!pathname) return false;
  if (teamRole !== "OWNER" && isOwnerOnlyPath(pathname)) return true;
  const all = audienceNavigation(role, t);
  const visible = getNavigation(role, t, teamRole, isMember, pilot);
  // The most specific section the path falls in (home is exact, so it never swallows the rest).
  const section = all
    .filter((item) => isNavItemActive(item, pathname))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return !!section && !visible.some((item) => item.key === section.key);
}

function audienceNavigation(role: UserRole | undefined, t: Messages): NavItem[] {
  const home: NavItem = { key: "home", href: "/dashboard", label: t.shell.home, icon: LayoutDashboard, exact: true };
  // Unified inbox and the team, for both audiences; the team role trims the list (getNavigation).
  const inbox: NavItem = { key: "inbox", href: "/dashboard/inbox", label: t.shell.inbox, icon: Inbox };
  const shared: NavItem[] = [
    { key: "team", href: "/dashboard/team", label: t.shell.team, icon: Users },
    { key: "trust", href: "/dashboard/trust", label: t.shell.trustProfile, icon: ShieldCheck },
    { key: "balance", href: "/dashboard/balance", label: t.shell.balance, icon: Wallet },
    { key: "charges", href: "/dashboard/charges", label: t.shell.charges, icon: ReceiptText },
    { key: "support", href: "/dashboard/support", label: t.shell.support, icon: LifeBuoy },
    { key: "settings", href: "/dashboard/settings", label: t.shell.settings, icon: Settings },
  ];

  if (role === "CABIN_MANUFACTURER") {
    return [
      home,
      inbox,
      { key: "cabin-orders", href: "/dashboard/cabin-orders", label: t.shell.cabinOrders, icon: ClipboardList },
      { key: "cabin-catalog", href: "/dashboard/cabin-catalog", label: t.shell.cabinPrices, icon: Boxes },
      // Cabin design requests for quotes: free for factories (owner 2026-12-21).
      { key: "tenders", href: "/dashboard/tenders", label: t.shell.cabinQuotes, icon: Gavel },
      { key: "used", href: "/dashboard/used", label: t.shell.usedMarket, icon: Recycle },
      ...shared,
    ];
  }

  return [
    home,
    inbox,
    { key: "market", href: "/dashboard/market", label: t.shell.market, icon: Zap },
    { key: "used", href: "/dashboard/used", label: t.shell.usedMarket, icon: Recycle },
    // Supply tenders: approved parts traders may join and bid (docs/TENDERS.md "Who may bid").
    { key: "tenders", href: "/dashboard/tenders", label: t.shell.tenders, icon: Gavel },
    {
      key: "orders",
      href: "/dashboard/orders",
      label: t.shell.myOrders,
      icon: ShoppingBag,
      alsoMatches: ["/dashboard/sub-orders", "/dashboard/supplier-orders", "/dashboard/pending-assignments"],
    },
    { key: "listings", href: "/dashboard/listings", label: t.shell.listings, icon: Package },
    { key: "item-requests", href: "/dashboard/item-requests", label: t.shell.itemRequests, icon: FilePlus2 },
    { key: "returns", href: "/dashboard/returns", label: t.shell.returns, icon: RotateCcw },
    ...shared,
  ];
}

/** Which drawer section each page belongs to; keys not listed here (home) stay above the groups. */
const GROUP_OF: Record<string, NavGroupKey> = {
  inbox: "today",
  market: "today",
  orders: "today",
  "cabin-orders": "today",
  tenders: "today",
  returns: "today",
  listings: "catalog",
  "cabin-catalog": "catalog",
  "item-requests": "catalog",
  used: "catalog",
  balance: "money",
  charges: "money",
  trust: "account",
  team: "account",
  support: "account",
  settings: "account",
};

export const NAV_GROUP_ORDER: NavGroupKey[] = ["today", "catalog", "money", "account"];

/** Items with their group set, in menu order. */
function withGroups(items: NavItem[]): NavItem[] {
  return items.map((i) => ({ ...i, group: GROUP_OF[i.key] }));
}

/**
 * Pages that carry their own sticky action bar (send quote, mark delivered, save prices, save the cabin catalog basics, save all company settings) or a
 * chat composer: the phone tab bar and the assistant button step aside there so neither covers
 * the primary action.
 */
export function hasStickyBar(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    /^\/dashboard\/(orders|sub-orders|cabin-orders)\/[^/]+/.test(pathname) ||
    /^\/dashboard\/market\/(?!plan|report|featured|settings|chat$)[^/]+/.test(pathname) ||
    /^\/dashboard\/market\/chat\/[^/]+/.test(pathname) ||
    /^\/dashboard\/listings\/(quick-edit|new|[^/]+\/edit)/.test(pathname) ||
    /^\/dashboard\/cabin-catalog\/?$/.test(pathname) ||
    /^\/dashboard\/settings\/?$/.test(pathname)
  );
}

export const NOTIFICATIONS_HREF = "/dashboard/notifications";
export const NotificationsIcon = Bell;

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isNavItemActive(item: NavItem, pathname: string | null): boolean {
  if (!pathname) return false;
  if (item.exact) return pathname === item.href;
  return [item.href, ...(item.alsoMatches ?? [])].some((p) => matchesPrefix(pathname, p));
}

import {
  Bell,
  Boxes,
  ClipboardList,
  FilePlus2,
  FolderKanban,
  Gavel,
  LayoutDashboard,
  LifeBuoy,
  Package,
  Recycle,
  RotateCcw,
  Settings,
  ShoppingBag,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

import type { Messages } from "@/lib/i18n";
import type { UserRole } from "@/lib/types";

export interface NavItem {
  key: string;
  href: string;
  label: string;
  icon: LucideIcon;
  /** "/dashboard" must match exactly or it lights up on every page. */
  exact?: boolean;
  /** Extra path prefixes that belong to this item (legacy routes, details). */
  alsoMatches?: string[];
}

/**
 * Sidebar per audience. Gate the portal itself with canUsePortal(); this only
 * picks which pages each audience sees.
 */
export function getNavigation(role: UserRole | undefined, t: Messages): NavItem[] {
  const home: NavItem = { key: "home", href: "/dashboard", label: t.shell.home, icon: LayoutDashboard, exact: true };
  const shared: NavItem[] = [
    { key: "balance", href: "/dashboard/balance", label: t.shell.balance, icon: Wallet },
    { key: "support", href: "/dashboard/support", label: t.shell.support, icon: LifeBuoy },
    { key: "settings", href: "/dashboard/settings", label: t.shell.settings, icon: Settings },
  ];

  if (role === "CABIN_MANUFACTURER") {
    return [
      home,
      { key: "cabin-orders", href: "/dashboard/cabin-orders", label: t.shell.cabinOrders, icon: ClipboardList },
      { key: "cabin-catalog", href: "/dashboard/cabin-catalog", label: t.shell.cabinPrices, icon: Boxes },
      { key: "used", href: "/dashboard/used", label: t.shell.usedMarket, icon: Recycle },
      ...shared,
    ];
  }

  return [
    home,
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
    {
      key: "projects",
      href: "/dashboard/projects",
      label: t.shell.projects,
      icon: FolderKanban,
      alsoMatches: ["/dashboard/project-orders"],
    },
    { key: "returns", href: "/dashboard/returns", label: t.shell.returns, icon: RotateCcw },
    ...shared,
  ];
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

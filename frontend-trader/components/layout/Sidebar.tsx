"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Package,
  FileText,
  ShoppingBag,
  TrendingUp,
  Wallet,
  Settings,
  HelpCircle,
  RotateCcw,
  ClipboardList,
  PackagePlus,
} from "lucide-react";

const navigationItems = [
  {
    key: 'dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    key: 'listings',
    href: '/dashboard/listings',
    icon: Package,
  },
  {
    key: 'itemRequests',
    href: '/dashboard/item-requests',
    icon: PackagePlus,
  },
  {
    key: 'projects',
    href: '/dashboard/projects',
    icon: FileText,
  },
  {
    key: 'pendingAssignments',
    href: '/dashboard/pending-assignments',
    icon: ClipboardList,
  },
  {
    key: 'orders',
    href: '/dashboard/sub-orders',
    icon: ShoppingBag,
  },
  {
    key: 'balance',
    href: '/dashboard/balance',
    icon: Wallet,
  },
  {
    key: 'returns',
    href: '/dashboard/returns',
    icon: RotateCcw,
  },
  {
    key: 'support',
    href: '/dashboard/support',
    icon: HelpCircle,
  },
  {
    key: 'settings',
    href: '/dashboard/settings',
    icon: Settings,
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <aside className="w-64 border-r bg-card h-[calc(100vh-4rem)] sticky top-16 overflow-y-auto">
      <nav className="p-4 space-y-1">
        {navigationItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
          
          return (
            <Link
              key={item.key}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-5 w-5 flex-shrink-0" />
              <span>{t.nav[item.key as keyof typeof t.nav]}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

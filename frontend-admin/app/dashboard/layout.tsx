"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/store/auth.store";
import { MontraMark } from "@/components/brand/MontraLogo";
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingBag,
  Boxes,
  Factory,
  FolderTree,
  LogOut,
  Menu,
  X,
  BarChart3,
  MessageSquare,
  Bell,
  Activity,
  Image,
  Settings,
  CreditCard,
  FileText,
  TrendingUp,
  BookOpen,
  Building2,
  RotateCcw,
  Warehouse,
  Wallet,
  CheckCircle,
  XCircle,
  Clock,
  Receipt,
  MapPin,
  FolderKanban,
  PackagePlus,
  ShieldAlert,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api/client";
import { Badge } from "@/components/ui/badge";

const navigation = [
  {
    name: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    key: "overview",
  },
  {
    name: "Analytics",
    href: "/dashboard/analytics",
    icon: BarChart3,
    key: "analytics",
  },
  { name: "Traders", href: "/dashboard/traders", icon: Users, key: "traders" },
  { name: "Items", href: "/dashboard/items", icon: Package, key: "items" },
  {
    name: "Item Requests",
    href: "/dashboard/item-requests",
    icon: PackagePlus,
    key: "item-requests",
  },
  {
    name: "Price Reviews",
    href: "/dashboard/listings/pending-review",
    icon: ShieldAlert,
    key: "price-reviews",
  },
  {
    name: "Stock",
    href: "/dashboard/stock",
    icon: Warehouse,
    key: "stock",
  },
  {
    name: "Orders",
    href: "/dashboard/orders",
    icon: ShoppingBag,
    key: "orders",
  },
  {
    name: "Cabin Orders",
    href: "/dashboard/cabin-orders",
    icon: Boxes,
    key: "cabin-orders",
    submenu: [
      {
        name: "All Orders",
        href: "/dashboard/cabin-orders",
        icon: Boxes,
        key: "cabin-orders-all",
      },
      {
        name: "Deposits",
        href: "/dashboard/cabin-orders/deposits",
        icon: Wallet,
        key: "cabin-orders-deposits",
      },
    ],
  },
  {
    name: "Cabin Catalog",
    href: "/dashboard/cabin-catalog",
    icon: Boxes,
    key: "cabin-catalog",
  },
  {
    name: "Cabin Factories",
    href: "/dashboard/cabin-manufacturers",
    icon: Factory,
    key: "cabin-manufacturers",
  },
  {
    name: "Projects",
    href: "/dashboard/projects",
    icon: FolderKanban,
    key: "projects",
    submenu: [
      {
        name: "All Projects",
        href: "/dashboard/projects",
        icon: FolderKanban,
        key: "projects-all",
      },
      {
        name: "Risk Signals",
        href: "/dashboard/projects/signals",
        icon: ShieldAlert,
        key: "projects-signals",
      },
    ],
  },
  {
    name: "Returns",
    href: "/dashboard/returns",
    icon: RotateCcw,
    key: "returns",
  },
  {
    name: "محافظ العملاء",
    href: "/dashboard/wallet",
    icon: Wallet,
    key: "wallet",
  },
  {
    name: "Commissions",
    href: "/dashboard/commissions",
    icon: TrendingUp,
    key: "commissions",
    submenu: [
      {
        name: "Records",
        href: "/dashboard/commissions",
        icon: Receipt,
        key: "commission-records",
      },
      {
        name: "Invoices",
        href: "/dashboard/invoices",
        icon: FileText,
        key: "commission-invoices",
      },
      {
        name: "Ledger",
        href: "/dashboard/commissions/ledger",
        icon: BookOpen,
        key: "commission-ledger",
      },
    ],
  },
  {
    name: "Financial",
    href: "/dashboard/financial/traders",
    icon: CreditCard,
    key: "financial",
  },
  {
    name: "Categories",
    href: "/dashboard/categories",
    icon: FolderTree,
    key: "categories",
  },
  {
    name: "Brands",
    href: "/dashboard/brands",
    icon: Tag,
    key: "brands",
  },
  {
    name: "Sections",
    href: "/dashboard/sections",
    icon: MapPin,
    key: "sections",
  },
  { name: "Banners", href: "/dashboard/banners", icon: Image, key: "banners" },
  { name: "Blog", href: "/dashboard/blogs", icon: BookOpen, key: "blogs" },
  {
    name: "Blog Categories",
    href: "/dashboard/blog-categories",
    icon: FolderTree,
    key: "blog-categories",
  },
  {
    name: "BOM Patterns",
    href: "/dashboard/bom-patterns",
    icon: BarChart3,
    key: "bom-patterns",
  },
  { name: "Users", href: "/dashboard/users", icon: Users, key: "users" },
  {
    name: "Support",
    href: "/dashboard/support",
    icon: MessageSquare,
    key: "support",
  },
  {
    name: "Notifications",
    href: "/dashboard/notifications",
    icon: Bell,
    key: "notifications",
  },
  {
    name: "Activity",
    href: "/dashboard/activity",
    icon: Activity,
    key: "activity",
  },
  {
    name: "System Settings",
    href: "/dashboard/settings/system",
    icon: Settings,
    key: "system-settings",
  },
  {
    name: "Company Info",
    href: "/dashboard/settings/company",
    icon: Building2,
    key: "company-settings",
  },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isAdmin, logout, user } = useAuthStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [expandedMenu, setExpandedMenu] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated && isAdmin()) {
      loadUnreadCount();
      const interval = setInterval(loadUnreadCount, 44220); // Refresh every 30 seconds
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, isAdmin]);

  const loadUnreadCount = async () => {
    try {
      const data = await apiClient.getUnreadNotificationsCount();
      setUnreadCount(data.count || 0);
    } catch (error) {
      console.error("Error loading unread count:", error);
    }
  };

  if (!isAuthenticated || !isAdmin()) {
    return null;
  }

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="hidden w-64 border-r bg-muted/40 md:block">
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center border-b px-6">
            <div className="flex items-center gap-2">
              <MontraMark className="h-8 w-8" />
              <div>
                <h2 className="text-base font-bold uppercase leading-none tracking-[0.14em]">Montra</h2>
                <p className="text-xs text-muted-foreground">Admin Panel</p>
              </div>
            </div>
          </div>
          <nav className="flex-1 space-y-1 p-4">
            {navigation.map((item: any) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(item.href + "/");
              const isSubmenuOpen = expandedMenu === item.key;
              const hasSubmenu = item.submenu && item.submenu.length > 0;

              if (hasSubmenu) {
                return (
                  <div key={item.name}>
                    <button
                      onClick={() =>
                        setExpandedMenu(isSubmenuOpen ? null : item.key)
                      }
                      className={cn(
                        "w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      {item.name}
                      <span className="ml-auto text-xs">
                        {isSubmenuOpen ? "▼" : "▶"}
                      </span>
                    </button>
                    {isSubmenuOpen && (
                      <div className="ml-4 space-y-1 mt-1 pl-2 border-l">
                        {item.submenu.map((subitem: any) => {
                          const SubIcon = subitem.icon;
                          const isSubActive =
                            pathname === subitem.href ||
                            pathname.startsWith(subitem.href + "/");
                          return (
                            <Link
                              key={subitem.name}
                              href={subitem.href}
                              className={cn(
                                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                                isSubActive
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
                              )}
                            >
                              <SubIcon className="h-4 w-4" />
                              {subitem.name}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {item.name}
                </Link>
              );
            })}
          </nav>
          <div className="border-t p-4">
            <div className="mb-2 px-3 py-2 text-sm text-muted-foreground">
              {user?.name || "Admin"}
            </div>
            <Button
              variant="ghost"
              className="w-full justify-start"
              onClick={handleLogout}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile menu */}
      <div className="md:hidden">
        <div className="flex h-16 items-center justify-between border-b px-4">
          <div className="flex items-center gap-2">
            <MontraMark className="h-7 w-7" />
            <h2 className="text-base font-bold uppercase tracking-[0.14em]">Montra</h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>
        </div>
        {mobileMenuOpen && (
          <div className="border-b bg-muted/40">
            <nav className="space-y-1 p-4">
              {navigation.map((item: any) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  pathname.startsWith(item.href + "/");
                const isSubmenuOpen = expandedMenu === item.key;
                const hasSubmenu = item.submenu && item.submenu.length > 0;

                if (hasSubmenu) {
                  return (
                    <div key={item.name}>
                      <button
                        onClick={() =>
                          setExpandedMenu(isSubmenuOpen ? null : item.key)
                        }
                        className={cn(
                          "w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <Icon className="h-5 w-5" />
                        {item.name}
                        <span className="ml-auto text-xs">
                          {isSubmenuOpen ? "▼" : "▶"}
                        </span>
                      </button>
                      {isSubmenuOpen && (
                        <div className="ml-4 space-y-1 mt-1 pl-2 border-l">
                          {item.submenu.map((subitem: any) => {
                            const SubIcon = subitem.icon;
                            const isSubActive =
                              pathname === subitem.href ||
                              pathname.startsWith(subitem.href + "/");
                            return (
                              <Link
                                key={subitem.name}
                                href={subitem.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className={cn(
                                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                                  isSubActive
                                    ? "bg-primary text-primary-foreground"
                                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                )}
                              >
                                <SubIcon className="h-4 w-4" />
                                {subitem.name}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {item.name}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        <div className="container mx-auto p-4 md:p-8">
          <div className="flex justify-end mb-4">
            <Button variant="outline" size="icon" asChild className="relative">
              <Link href="/dashboard/notifications">
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </Badge>
                )}
              </Link>
            </Button>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

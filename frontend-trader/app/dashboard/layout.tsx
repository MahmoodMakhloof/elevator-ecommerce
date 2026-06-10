"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Package,
  Settings,
  LogOut,
  Menu,
  X,
  MessageSquare,
  RotateCcw,
  Wallet,
  FolderKanban,
  ShoppingBag,
  Boxes,
  ClipboardList,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { cn } from "@/lib/utils";
import { toast } from "react-hot-toast";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, canAccessDashboard, logout, user } = useAuthStore();
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const role = user?.role;
  const allNavigation = [
    { name: t.nav.dashboard, href: "/dashboard", icon: LayoutDashboard, key: "dashboard" },
    { name: t.nav.listings, href: "/dashboard/listings", icon: Package, key: "listings", roles: ["TRADER"] },
    { name: L("كتالوج الكابينة", "Cabin Catalog"), href: "/dashboard/cabin-catalog", icon: Boxes, key: "cabin-catalog", roles: ["CABIN_MANUFACTURER"] },
    { name: t.nav.projects, href: "/dashboard/projects", icon: FolderKanban, key: "projects", roles: ["TRADER"] },
    { name: t.nav.orders, href: "/dashboard/sub-orders", icon: ShoppingBag, key: "orders", roles: ["TRADER"] },
    { name: L("طلبات الكابينة", "Cabin Orders"), href: "/dashboard/cabin-orders", icon: ClipboardList, key: "cabin-orders", roles: ["CABIN_MANUFACTURER"] },
    { name: t.nav.balance, href: "/dashboard/balance", icon: Wallet, key: "balance" },
    { name: t.nav.returns, href: "/dashboard/returns", icon: RotateCcw, key: "returns", roles: ["TRADER"] },
    { name: t.nav.support, href: "/dashboard/support", icon: MessageSquare, key: "support" },
    { name: t.nav.settings, href: "/dashboard/settings", icon: Settings, key: "settings" },
  ];
  const navigation = allNavigation.filter(
    (item) => !("roles" in item) || (item.roles as string[]).includes(role ?? ""),
  );

  useEffect(() => {
    if (!isAuthenticated || !canAccessDashboard()) {
      router.push("/login");
    }
  }, [isAuthenticated, canAccessDashboard, router]);

  if (!isAuthenticated || !canAccessDashboard()) {
    return null;
  }

  const handleLogout = () => {
    logout();
    toast.success(t.nav.logout);
    router.push("/login");
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-background via-background to-muted/20">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 border-r bg-gradient-to-b from-background to-muted/30 backdrop-blur-sm shadow-lg md:block">
        <div className="flex h-full flex-col">
          {/* Logo Section */}
          <div className="flex h-20 items-center border-b bg-background/80 backdrop-blur-sm px-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary/70 shadow-md">
                <Package className="h-6 w-6 text-primary-foreground" />
              </div>
              <div>
                <h2 className="text-lg font-bold">ElevateX</h2>
                <p className="text-xs text-muted-foreground">
                  {t.nav.dashboard}
                </p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 space-y-1 p-4 overflow-y-auto">
            {navigation.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname?.startsWith(item.href + "/");
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                      : "text-muted-foreground hover:bg-muted/80 hover:text-foreground hover:shadow-sm"
                  )}
                >
                  <Icon className="h-5 w-5 flex-shrink-0" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>

          {/* User Section */}
          <div className="border-t bg-background/80 backdrop-blur-sm p-4">
            <div className="mb-3 px-4 py-2 text-sm rounded-lg bg-muted/50">
              <p className="font-medium truncate">{user?.name}</p>
              <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
            </div>
            <div className="flex gap-2">
              <LanguageSwitcher />
              <Button
                variant="ghost"
                className="flex-1 justify-start hover:bg-destructive/10 hover:text-destructive"
                onClick={handleLogout}
              >
                <LogOut className="mr-2 h-4 w-4" />
                {t.nav.logout}
              </Button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 border-b bg-background/95 backdrop-blur-sm shadow-sm">
        <div className="flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary/70">
              <Package className="h-5 w-5 text-primary-foreground" />
            </div>
            <h2 className="text-lg font-bold">ElevateX</h2>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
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
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="border-t bg-background/95 backdrop-blur-sm p-4 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <div className="mb-4 p-3 rounded-lg bg-muted/50">
              <p className="font-medium text-sm">{user?.name}</p>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <nav className="space-y-1">
              {navigation.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  pathname?.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200",
                      isActive
                        ? "bg-primary text-primary-foreground shadow-md"
                        : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
              <Button
                variant="ghost"
                className="w-full justify-start hover:bg-destructive/10 hover:text-destructive mt-2"
                onClick={handleLogout}
              >
                <LogOut className="mr-2 h-4 w-4" />
                {t.nav.logout}
              </Button>
            </nav>
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex flex-1 flex-col md:ml-0">
        <main className="flex-1 p-4 md:p-8 mt-16 md:mt-0">{children}</main>
      </div>
    </div>
  );
}

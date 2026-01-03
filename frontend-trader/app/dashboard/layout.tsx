"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/store/auth.store";
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Settings,
  LogOut,
  Menu,
  X,
  BarChart3,
  MessageSquare,
  RotateCcw,
  DollarSign,
  Wallet,
  ArrowRightLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useState } from "react";

const navigation = [
  {
    name: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    key: "overview",
  },
  {
    name: "Pending Assignments",
    href: "/dashboard/pending-assignments",
    icon: ShoppingBag,
    key: "pending-assignments",
  },
  {
    name: "Accepted SubOrders",
    href: "/dashboard/supplier-orders/accepted",
    icon: Package,
    key: "accepted-suborders",
  },
  {
    name: "Returns",
    href: "/dashboard/returns",
    icon: RotateCcw,
    key: "returns",
  },
  {
    name: "Listings",
    href: "/dashboard/listings",
    icon: Package,
    key: "listings",
  },
  {
    name: "Balance",
    href: "/dashboard/balance",
    icon: DollarSign,
    key: "balance",
  },
  {
    name: "Payouts",
    href: "/dashboard/payouts",
    icon: Wallet,
    key: "payouts",
  },
  {
    name: "Financial Transfers",
    href: "/dashboard/financial-transfers",
    icon: ArrowRightLeft,
    key: "financial-transfers",
  },
  {
    name: "Support",
    href: "/dashboard/support",
    icon: MessageSquare,
    key: "support",
  },
  {
    name: "Settings",
    href: "/dashboard/settings",
    icon: Settings,
    key: "settings",
  },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isTrader, logout, user } = useAuthStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !isTrader()) {
      router.push("/login");
    }
  }, [isAuthenticated, isTrader, router]);

  if (!isAuthenticated || !isTrader()) {
    return null;
  }

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-background via-background to-muted/20">
      {/* Sidebar */}
      <aside className="hidden w-72 border-r bg-gradient-to-b from-background to-muted/30 backdrop-blur-sm shadow-lg md:block">
        <div className="flex h-full flex-col">
          <div className="flex h-20 items-center border-b bg-background/80 backdrop-blur-sm px-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <Package className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-bold">Trader Dashboard</h2>
                <p className="text-xs text-muted-foreground">
                  Manage your business
                </p>
              </div>
            </div>
          </div>
          <nav className="flex-1 space-y-2 p-4">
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
                  <Icon className="h-5 w-5" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
          <div className="border-t bg-background/80 backdrop-blur-sm p-4">
            <div className="mb-3 px-4 py-2 text-sm">
              <p className="font-medium">{user?.name}</p>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <Button
              variant="ghost"
              className="w-full justify-start hover:bg-destructive/10 hover:text-destructive"
              onClick={handleLogout}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 border-b bg-background/80 backdrop-blur-sm">
        <div className="flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Package className="h-6 w-6 text-primary" />
            <h2 className="text-lg font-bold">Trader Dashboard</h2>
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
          <div className="border-t bg-background p-4">
            <nav className="space-y-2">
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
                        ? "bg-primary text-primary-foreground"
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
                className="w-full justify-start hover:bg-destructive/10 hover:text-destructive"
                onClick={handleLogout}
              >
                <LogOut className="mr-2 h-4 w-4" />
                Logout
              </Button>
            </nav>
          </div>
        )}
      </div>

      {/* Main content */}
      <div className="flex flex-1 flex-col md:ml-0">
        <main className="flex-1 p-4 md:p-8 mt-16 md:mt-0">{children}</main>
      </div>
    </div>
  );
}

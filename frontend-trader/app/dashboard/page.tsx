"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { Package, ShoppingBag, TrendingUp, DollarSign } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "react-hot-toast";
import { ErrorFallback } from "@/components/ui/error-boundary";
import Image from "next/image";

interface DashboardStats {
  totalListings: number;
  activeListings: number;
  acceptedSubOrders: number;
  pendingAssignments: number;
  totalRevenue: number;
  recentSubOrders: any[]; // SubOrders instead of Orders
}

export default function DashboardPage() {
  const router = useRouter();
  const { isTrader } = useAuthStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [traderLogo, setTraderLogo] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState<string>("");
  const [balance, setBalance] = useState<{ payable: number; receivable: number; netBalance: number } | null>(null);

  // Debug: Log component mount
  useEffect(() => {
    console.log("DashboardPage mounted");
  }, []);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Get trader profile
      const trader = await apiClient.getMyTraderProfile();
      // Handle logo URL
      let logoUrl = trader.logo || null;
      if (logoUrl && logoUrl.startsWith("/uploads/")) {
        const apiBaseUrl =
          process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
        logoUrl = apiBaseUrl.replace("/api/v1", "") + logoUrl;
      }
      setTraderLogo(logoUrl);
      setCompanyName(trader.companyName || "");

      // Get supplier listings
      const listings = await apiClient.getListings();

      // Get accepted SubOrders (assigned and accepted by this trader)
      let acceptedSubOrders = [];
      try {
        acceptedSubOrders = await apiClient.getAcceptedSubOrders();
      } catch (error: any) {
        // If endpoint fails, default to empty array
        console.warn("Failed to load accepted SubOrders, using empty array:", error);
        acceptedSubOrders = [];
      }

      // Get pending assignments (handle errors gracefully)
      let pendingAssignments = [];
      try {
        pendingAssignments = await apiClient.getPendingAssignments();
      } catch (assignError: any) {
        // If SubOrders endpoint fails (e.g., Prisma not regenerated), default to empty array
        console.warn("Failed to load pending assignments, using empty array:", assignError);
        pendingAssignments = [];
      }

      // Calculate revenue from accepted SubOrders
      const totalRevenue = acceptedSubOrders.reduce(
        (sum: number, subOrder: any) => sum + (subOrder.total || 0),
        0
      );

      // Get balance
      try {
        const balanceData = await apiClient.getMyBalance();
        setBalance(balanceData);
      } catch (error: any) {
        console.warn("Failed to load balance:", error);
        // Set default balance if error
        setBalance({ payable: 0, receivable: 0, netBalance: 0 });
      }

      setStats({
        totalListings: listings.length,
        activeListings: listings.filter(
          (l: { isActive: boolean }) => l.isActive
        ).length,
        acceptedSubOrders: acceptedSubOrders.length,
        pendingAssignments: pendingAssignments.length,
        totalRevenue,
        recentSubOrders: acceptedSubOrders.slice(0, 5).map((so: any) => ({
          id: so.id,
          total: so.total,
          createdAt: so.createdAt,
          acceptedAt: so.acceptedAt,
          status: so.status,
          orderNumber: so.order?.orderNumber,
        })),
      });
    } catch (err) {
      const error = err as Error;
      console.error("Error loading dashboard data:", error);
      setError(error);
      toast.error("Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isTrader()) {
      router.push("/login");
      return;
    }
    loadDashboardData();
  }, [isTrader, loadDashboardData, router]);

  if (loading) {
    return (
      <div className="space-y-8">
        <div>
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-6 w-96 mt-2" />
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="border-2">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-9 w-9 rounded-lg" />
                </div>
              </CardHeader>
              <CardContent>
                <Skeleton className="h-9 w-16" />
                <Skeleton className="h-3 w-20 mt-1" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return <ErrorFallback error={error} reset={loadDashboardData} />;
  }

  if (!stats) {
    return (
      <div className="text-center py-12">
        <Package className="h-16 w-16 mx-auto text-muted-foreground/50 mb-4" />
        <p className="text-muted-foreground text-lg">
          Unable to load dashboard data
        </p>
        <Button onClick={loadDashboardData} className="mt-4">
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        {traderLogo && (
          <div className="relative h-16 w-16 rounded-lg overflow-hidden border-2 border-primary/20 flex-shrink-0 bg-muted">
            {traderLogo.startsWith("http") || traderLogo.startsWith("/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={traderLogo}
                alt={companyName || "Company logo"}
                className="w-full h-full object-cover"
                onError={(e) => {
                  console.error("Failed to load logo:", traderLogo);
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <Image
                src={traderLogo}
                alt={companyName || "Company logo"}
                fill
                className="object-cover"
                unoptimized
                onError={() => {
                  console.error("Failed to load logo:", traderLogo);
                }}
              />
            )}
          </div>
        )}
        <div>
          <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            Dashboard
          </h1>
          <p className="mt-2 text-lg text-muted-foreground">
            {companyName
              ? `Welcome back, ${companyName}!`
              : "Welcome back! Here's an overview of your business"}
          </p>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {/* Balance Card */}
        <Card className="border-2 hover:border-red-500/50 transition-colors shadow-md hover:shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">الرصيد المالي</CardTitle>
            <div className="p-2 rounded-lg bg-red-500/10">
              <DollarSign className="h-5 w-5 text-red-600" />
            </div>
          </CardHeader>
          <CardContent>
            {balance ? (
              <>
                <div className="text-2xl font-bold text-red-600">
                  {new Intl.NumberFormat("ar-EG", {
                    style: "currency",
                    currency: "EGP",
                  }).format(balance.receivable)}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  مستحقات للمنصة (عليه)
                </p>
                <Link href="/dashboard/balance">
                  <Button variant="link" className="p-0 h-auto mt-2 text-xs">
                    عرض التفاصيل →
                  </Button>
                </Link>
              </>
            ) : (
              <div className="text-lg text-muted-foreground">جارٍ التحميل...</div>
            )}
          </CardContent>
        </Card>
        <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02]">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Listings
            </CardTitle>
            <div className="p-2 rounded-lg bg-primary/10">
              <Package className="h-5 w-5 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-primary">
              {stats.totalListings}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.activeListings} active
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-colors shadow-md hover:shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Accepted SubOrders
            </CardTitle>
            <div className="p-2 rounded-lg bg-blue-500/10">
              <ShoppingBag className="h-5 w-5 text-blue-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-600">
              {stats.acceptedSubOrders}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              SubOrders you accepted
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-colors shadow-md hover:shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <div className="p-2 rounded-lg bg-green-500/10">
              <DollarSign className="h-5 w-5 text-green-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">
              {new Intl.NumberFormat("ar-EG", {
                style: "currency",
                currency: "EGP",
              }).format(stats.totalRevenue)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              From accepted SubOrders
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-colors shadow-md hover:shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Pending Assignments
            </CardTitle>
            <div className="p-2 rounded-lg bg-orange-500/10">
              <ShoppingBag className="h-5 w-5 text-orange-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-orange-600">
              {stats.pendingAssignments}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Awaiting your response
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Recent Orders */}
      <Card className="shadow-lg border-2">
        <CardHeader className="pb-4 border-b">
          <div className="flex items-center justify-between">
            <CardTitle className="text-2xl">Recent Accepted SubOrders</CardTitle>
            <Button
              variant="outline"
              size="sm"
              asChild
              className="shadow-md hover:shadow-lg transition-shadow"
            >
              <Link href="/dashboard/supplier-orders/accepted">View All</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {stats.recentSubOrders.length === 0 ? (
            <p className="text-center text-muted-foreground py-12 text-lg">
              No accepted SubOrders yet
            </p>
          ) : (
            <div className="space-y-4">
              {stats.recentSubOrders.map((subOrder: any) => (
                <div
                  key={subOrder.id}
                  className="flex items-center justify-between border-b pb-4 last:border-0 hover:bg-muted/50 p-3 rounded-lg transition-colors"
                >
                  <div>
                    <p className="font-semibold text-base">
                      SubOrder #{subOrder.id.slice(0, 8)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Order: {subOrder.orderNumber || "N/A"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-lg text-primary">
                      {new Intl.NumberFormat("ar-EG", {
                        style: "currency",
                        currency: "EGP",
                      }).format(subOrder.total)}
                    </p>
                    <span className="inline-flex items-center rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-semibold mt-1">
                      {subOrder.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="shadow-lg border-2 hover:border-primary/50 transition-all duration-300 hover:shadow-xl">
          <CardHeader>
            <CardTitle className="text-xl">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              className="w-full justify-start shadow-md hover:shadow-lg transition-shadow"
              size="lg"
              asChild
            >
              <Link href="/dashboard/listings/new">
                <Package className="mr-3 h-5 w-5" />
                Add New Listing
              </Link>
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start shadow-md hover:shadow-lg transition-shadow"
              size="lg"
              asChild
            >
              <Link href="/dashboard/pending-assignments">
                <ShoppingBag className="mr-3 h-5 w-5" />
                View Pending Assignments
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

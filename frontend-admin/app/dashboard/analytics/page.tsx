"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import {
  Loader2,
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Package,
  Users,
  Store,
  CreditCard,
  Target,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";

interface AnalyticsData {
  salesByDay: Record<string, number>;
  topItems: Array<{
    itemId: string;
    revenue: number;
    item: {
      id: string;
      name: string;
      category?: { name: string };
    } | null;
  }>;
  topTraders: Array<{
    traderId: string;
    trader: {
      id: string;
      companyName: string;
      user: { name: string; email: string };
    } | null;
    ordersCount: number;
    revenue: number;
    commission: number;
  }>;
  platformSummary: {
    totalOrders: number;
    paidOrders: number;
    totalRevenue: number;
    totalCommission: number;
    averageOrderValue: number;
  };
  ordersByStatus: Record<string, number>;
  paymentMethods: Array<{
    method: string;
    count: number;
    revenue: number;
  }>;
  topCustomers: Array<{
    userId: string;
    user: {
      id: string;
      name: string;
      email: string;
    } | null;
    ordersCount: number;
    totalSpent: number;
  }>;
}

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAnalytics();
  }, []);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getAdminAnalytics();
      setAnalytics(data);
    } catch (error) {
      console.error("Error loading analytics:", error);
      toast.error("Failed to load analytics");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <div>
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-6 w-96 mt-2" />
        </div>
        <div className="grid gap-6 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="border-2">
              <CardHeader>
                <Skeleton className="h-6 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-16 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="border-2">
              <CardHeader>
                <Skeleton className="h-6 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-64 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="text-center py-12">
        <TrendingUp className="h-16 w-16 mx-auto text-muted-foreground/50 mb-4" />
        <p className="text-muted-foreground text-lg">
          Unable to load analytics
        </p>
      </div>
    );
  }

  const salesEntries = Object.entries(analytics.salesByDay || {}).sort();
  const totalRevenue = Object.values(analytics.salesByDay || {}).reduce(
    (sum, val) => sum + val,
    0
  );
  const maxRevenue = Math.max(...Object.values(analytics.salesByDay || {}), 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
          Analytics & Insights
        </h1>
        <p className="text-muted-foreground text-base md:text-lg mt-2">
          Platform performance, trader metrics, and revenue insights
        </p>
      </div>

      {/* Platform Summary Cards */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-blue-600" />
              Total Orders
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-600">
              {analytics.platformSummary.totalOrders}
            </div>
            <p className="text-xs text-green-600 font-medium mt-1">
              {analytics.platformSummary.paidOrders} paid
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-green-600" />
              Total Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">
              {new Intl.NumberFormat("ar-EG", {
                style: "currency",
                currency: "EGP",
                maximumFractionDigits: 0,
              }).format(analytics.platformSummary.totalRevenue)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              From paid orders only
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow bg-gradient-to-br from-purple-50 to-purple-100/50 dark:from-purple-950/30 dark:to-purple-900/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Target className="h-4 w-4 text-purple-600" />
              Platform Commission
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-purple-600">
              {new Intl.NumberFormat("ar-EG", {
                style: "currency",
                currency: "EGP",
                maximumFractionDigits: 0,
              }).format(analytics.platformSummary.totalCommission)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Your earnings</p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-orange-600" />
              Avg Order Value
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-orange-600">
              {new Intl.NumberFormat("ar-EG", {
                style: "currency",
                currency: "EGP",
                maximumFractionDigits: 0,
              }).format(analytics.platformSummary.averageOrderValue)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Per order</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Sales Chart */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Daily Revenue (Last 30 Days)</CardTitle>
          </CardHeader>
          <CardContent>
            {salesEntries.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No sales data available
              </p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {salesEntries.map(([day, revenue]) => {
                  const percentage =
                    maxRevenue > 0 ? (revenue / maxRevenue) * 100 : 0;
                  return (
                    <div key={day} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span>{new Date(day).toLocaleDateString("ar-EG")}</span>
                        <span className="font-medium">
                          {new Intl.NumberFormat("ar-EG", {
                            style: "currency",
                            currency: "EGP",
                            maximumFractionDigits: 0,
                          }).format(revenue)}
                        </span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-green-500 to-green-600 transition-all duration-300"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Order Status Breakdown */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-blue-600" />
              Orders by Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(analytics.ordersByStatus).map(
                ([status, count]) => {
                  const total = Object.values(analytics.ordersByStatus).reduce(
                    (a, b) => a + b,
                    0
                  );
                  const percentage = total > 0 ? (count / total) * 100 : 0;
                  const statusColors: Record<string, string> = {
                    PENDING: "bg-yellow-500",
                    CONFIRMED: "bg-blue-500",
                    SHIPPED: "bg-purple-500",
                    DELIVERED: "bg-green-500",
                    CANCELLED: "bg-red-500",
                  };
                  return (
                    <div key={status} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="font-medium">{status}</span>
                        <span className="text-muted-foreground">
                          {count} ({percentage.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full ${
                            statusColors[status] || "bg-gray-500"
                          } transition-all duration-300`}
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </CardContent>
        </Card>

        {/* Top Traders */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Store className="h-5 w-5 text-indigo-600" />
              Top Traders by Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!analytics.topTraders || analytics.topTraders.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No trader data yet
              </p>
            ) : (
              <div className="space-y-4 max-h-96 overflow-y-auto">
                {analytics.topTraders.map((trader, index) => (
                  <div
                    key={trader.traderId}
                    className="flex items-start justify-between border-b pb-4 last:border-0"
                  >
                    <div className="flex items-start gap-3 flex-1">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-600 font-bold flex-shrink-0">
                        {index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">
                          {trader.trader?.companyName || "Unknown Trader"}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {trader.trader?.user?.email}
                        </p>
                        <div className="flex gap-2 mt-1">
                          <Badge variant="outline" className="text-xs">
                            {trader.ordersCount} orders
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0 ml-2">
                      <p className="font-bold text-indigo-600 text-sm">
                        {new Intl.NumberFormat("ar-EG", {
                          style: "currency",
                          currency: "EGP",
                          maximumFractionDigits: 0,
                        }).format(trader.revenue)}
                      </p>
                      <p className="text-xs text-green-600 font-medium">
                        +
                        {new Intl.NumberFormat("ar-EG", {
                          style: "currency",
                          currency: "EGP",
                          maximumFractionDigits: 0,
                        }).format(trader.commission)}{" "}
                        commission
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Payment Methods */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-emerald-600" />
              Payment Methods
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!analytics.paymentMethods ||
            analytics.paymentMethods.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No payment data yet
              </p>
            ) : (
              <div className="space-y-4">
                {analytics.paymentMethods.map((pm) => (
                  <div
                    key={pm.method}
                    className="flex items-center justify-between border-b pb-3 last:border-0"
                  >
                    <div>
                      <p className="font-medium capitalize">
                        {pm.method?.toLowerCase() || "Unknown"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {pm.count} transactions
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-emerald-600">
                        {new Intl.NumberFormat("ar-EG", {
                          style: "currency",
                          currency: "EGP",
                          maximumFractionDigits: 0,
                        }).format(pm.revenue)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Top Items */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-purple-600" />
              Top Items by Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!analytics.topItems || analytics.topItems.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No item sales data yet
              </p>
            ) : (
              <div className="space-y-4 max-h-96 overflow-y-auto">
                {analytics.topItems.map((item, index) => (
                  <div
                    key={item.itemId}
                    className="flex items-center justify-between border-b pb-4 last:border-0"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-500/10 text-purple-600 font-bold flex-shrink-0">
                        {index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">
                          {item.item?.name || `Item ${item.itemId}`}
                        </p>
                        {item.item?.category && (
                          <p className="text-xs text-muted-foreground">
                            {item.item.category.name}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0 ml-2">
                      <p className="font-bold text-purple-600">
                        {new Intl.NumberFormat("ar-EG", {
                          style: "currency",
                          currency: "EGP",
                          maximumFractionDigits: 0,
                        }).format(item.revenue || 0)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top Customers */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-pink-600" />
              Top Customers
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!analytics.topCustomers || analytics.topCustomers.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No customer data yet
              </p>
            ) : (
              <div className="space-y-4 max-h-96 overflow-y-auto">
                {analytics.topCustomers.map((customer, index) => (
                  <div
                    key={customer.userId}
                    className="flex items-start justify-between border-b pb-4 last:border-0"
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-pink-500/10 text-pink-600 font-bold flex-shrink-0">
                        {index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">
                          {customer.user?.name || "Unknown Customer"}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {customer.user?.email}
                        </p>
                        <Badge variant="outline" className="text-xs mt-1">
                          {customer.ordersCount} orders
                        </Badge>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0 ml-2">
                      <p className="font-bold text-pink-600">
                        {new Intl.NumberFormat("ar-EG", {
                          style: "currency",
                          currency: "EGP",
                          maximumFractionDigits: 0,
                        }).format(customer.totalSpent)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import {
  Package,
  ShoppingBag,
  TrendingUp,
  DollarSign,
  Users,
  Star,
  FileText,
  ArrowUp,
  ArrowDown,
  Target,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface EnhancedAnalytics {
  period: {
    start: string;
    end: string;
    days: number;
  };
  financialSummary: {
    totalRevenue: number;
    revenueGrowth: number;
    averageOrderValue: number;
    commissionOwed: {
      accrued: number;
      invoiced: number;
      paid: number;
      total: number;
    };
    balance: {
      payable: number;
      receivable: number;
      netBalance: number;
    };
  };
  salesPerformance: {
    totalOrders: number;
    deliveredOrders: number;
    fulfillmentRate: number;
    ordersGrowth: number;
    byStatus: Record<string, number>;
    trends: {
      dailyRevenue: Array<{ date: string; revenue: number; orders: number }>;
    };
  };
  productPerformance: {
    topItems: Array<{
      itemId: string;
      name: string;
      category: string;
      revenue: number;
      quantity: number;
      orders: number;
    }>;
    topCategories: Array<{
      categoryId: string;
      name: string;
      revenue: number;
      quantity: number;
    }>;
    lowStockItems: Array<{
      itemId: string;
      name: string;
      currentStock: number;
      minStock: number;
    }>;
  };
  projectOrders: {
    total: number;
    delivered: number;
    revenue: number;
    averageValue: number;
    byStatus: Record<string, number>;
  };
  customers: {
    totalCustomers: number;
    repeatCustomers: number;
    repeatRate: number;
    topCustomers: Array<{
      userId: string;
      name: string;
      email: string;
      ordersCount: number;
      totalSpent: number;
    }>;
  };
  reviews: {
    total: number;
    averageRating: number;
    byRating: Record<number, number>;
    recent: Array<{
      id: string;
      rating: number;
      comment: string;
      createdAt: string;
      user: { name: string };
    }>;
  };
  recentOrders: Array<{
    id: string;
    type: "SUBORDER" | "PROJECT_ORDER";
    orderNumber: string;
    total: number;
    status: string;
    createdAt: string;
  }>;
}

const COLORS = {
  primary: "#3b82f6",
  success: "#10b981",
  warning: "#f59e0b",
  danger: "#ef4444",
  purple: "#8b5cf6",
  indigo: "#6366f1",
};

const STATUS_COLORS: Record<string, string> = {
  PENDING: COLORS.warning,
  CONFIRMED: COLORS.primary,
  PROCESSING: "#06b6d4",
  SHIPPED: COLORS.purple,
  DELIVERED: COLORS.success,
  CANCELLED: COLORS.danger,
};

export default function EnhancedDashboardPage() {
  const router = useRouter();
  const { isTrader } = useAuthStore();
  const { t } = useI18n();
  const [analytics, setAnalytics] = useState<EnhancedAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState("30");
  const [traderLogo, setTraderLogo] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState<string>("");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      // Get trader profile
      const trader = await apiClient.getMyTraderProfile();
      let logoUrl = trader.logo || null;
      if (logoUrl && logoUrl.startsWith("/uploads/")) {
        const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
        logoUrl = apiBaseUrl.replace("/api/v1", "") + logoUrl;
      }
      setTraderLogo(logoUrl);
      setCompanyName(trader.companyName || "");

      // Get analytics
      const data = await apiClient.getMyAnalytics(parseInt(period));
      setAnalytics(data);
    } catch (error) {
      console.error("Error loading analytics:", error);
      toast.error(t.common.error);
    } finally {
      setLoading(false);
    }
  }, [period, t]);

  useEffect(() => {
    if (!isTrader()) {
      router.push("/login");
      return;
    }
    loadAnalytics();
  }, [isTrader, loadAnalytics, router]);

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      maximumFractionDigits: 0,
    }).format(amount);

  const formatPercent = (value: number) => {
    const sign = value >= 0 ? "+" : "";
    return `${sign}${value.toFixed(1)}%`;
  };

  if (loading) {
    return (
      <div className="space-y-8 p-6">
        <Skeleton className="h-12 w-96" />
        <div className="grid gap-6 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="text-center py-12">
        <TrendingUp className="h-16 w-16 mx-auto text-muted-foreground/50 mb-4" />
        <p className="text-muted-foreground text-lg">{t.common.error}</p>
        <Button onClick={loadAnalytics} className="mt-4">
          {t.common.loading}
        </Button>
      </div>
    );
  }

  // Prepare chart data
  const dailyRevenueData = analytics.salesPerformance.trends.dailyRevenue.map((d) => ({
    date: new Date(d.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    revenue: d.revenue,
    orders: d.orders,
  }));

  const orderStatusData = Object.entries(analytics.salesPerformance.byStatus).map(
    ([status, count]) => ({
      name: status,
      value: count,
      color: STATUS_COLORS[status] || COLORS.primary,
    })
  );

  return (
    <div className="space-y-8 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          {traderLogo && (
            <div className="relative h-16 w-16 rounded-lg overflow-hidden border-2 border-primary/20 flex-shrink-0 bg-muted">
              <img
                src={traderLogo}
                alt={companyName || t.dashboard.title}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-4xl font-bold tracking-tight">{t.dashboard.title}</h1>
              <Sparkles className="h-6 w-6 text-primary animate-pulse" />
            </div>
            <p className="text-muted-foreground text-lg mt-1">
              {companyName ? t.dashboard.welcomeBack.replace('{name}', companyName) : t.dashboard.welcome}
            </p>
          </div>
        </div>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder={t.dashboard.selectPeriod} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">{t.dashboard.last7Days}</SelectItem>
            <SelectItem value="30">{t.dashboard.last30Days}</SelectItem>
            <SelectItem value="90">{t.dashboard.last90Days}</SelectItem>
            <SelectItem value="365">{t.dashboard.lastYear}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Financial Overview Cards */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-2 shadow-lg hover:shadow-xl transition-all bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-green-600" />
              {t.dashboard.totalRevenue}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">
              {formatCurrency(analytics.financialSummary.totalRevenue)}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-muted-foreground">
                {t.dashboard.averageOrderValue}: {formatCurrency(analytics.financialSummary.averageOrderValue)}
              </span>
              {analytics.financialSummary.revenueGrowth !== 0 && (
                <Badge
                  variant={analytics.financialSummary.revenueGrowth >= 0 ? "default" : "destructive"}
                  className="text-xs"
                >
                  {analytics.financialSummary.revenueGrowth >= 0 ? (
                    <ArrowUp className="h-3 w-3 mr-1" />
                  ) : (
                    <ArrowDown className="h-3 w-3 mr-1" />
                  )}
                  {formatPercent(analytics.financialSummary.revenueGrowth)}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-all bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Target className="h-4 w-4 text-purple-600" />
              {t.dashboard.commissionOwed}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-purple-600">
              {formatCurrency(analytics.financialSummary.commissionOwed.total)}
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs">
              <span className="text-orange-600 font-medium">
                {formatCurrency(analytics.financialSummary.commissionOwed.accrued)} {t.dashboard.accruedCommission}
              </span>
              <span className="text-blue-600 font-medium">
                {formatCurrency(analytics.financialSummary.commissionOwed.invoiced)} {t.dashboard.invoicedCommission}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-all">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-blue-600" />
              {t.dashboard.totalOrders}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-600">
              {analytics.salesPerformance.deliveredOrders}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-muted-foreground">
                {analytics.salesPerformance.fulfillmentRate.toFixed(1)}% {t.dashboard.fulfillmentRate}
              </span>
              {analytics.salesPerformance.ordersGrowth !== 0 && (
                <Badge
                  variant={analytics.salesPerformance.ordersGrowth >= 0 ? "default" : "destructive"}
                  className="text-xs"
                >
                  {formatPercent(analytics.salesPerformance.ordersGrowth)}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-all bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-600" />
              {t.dashboard.projectOrders}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-indigo-600">
              {analytics.projectOrders.delivered}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t.analytics.revenue}: {formatCurrency(analytics.projectOrders.revenue)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Trend Chart */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-green-600" />
            {t.dashboard.revenueTrend}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={dailyRevenueData}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={COLORS.success} stopOpacity={0.8} />
                  <stop offset="95%" stopColor={COLORS.success} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip
                formatter={(value) => (value ? formatCurrency(value as number) : '')}
                contentStyle={{ backgroundColor: "rgba(255, 255, 255, 0.95)", borderRadius: "8px" }}
              />
              <Legend />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke={COLORS.success}
                fillOpacity={1}
                fill="url(#colorRevenue)"
                name={`${t.analytics.revenue} (${t.common.egp})`}
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Orders & Products */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-blue-600" />
              {t.dashboard.ordersByStatus}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={orderStatusData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name} ${percent ? (percent * 100).toFixed(0) : 0}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {orderStatusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-purple-600" />
              {t.dashboard.topProducts}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={analytics.productPerformance.topItems.slice(0, 5)} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" width={120} />
                <Tooltip
                  formatter={(value) => (value ? formatCurrency(value as number) : '')}
                  contentStyle={{ backgroundColor: "rgba(255, 255, 255, 0.95)", borderRadius: "8px" }}
                />
                <Bar dataKey="revenue" fill={COLORS.purple} name={`${t.analytics.revenue} (${t.common.egp})`} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Customers & Reviews */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-pink-600" />
              {t.dashboard.topCustomers}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {analytics.customers.topCustomers.slice(0, 5).map((customer, index) => (
                <div
                  key={customer.userId}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-pink-500/10 text-pink-600 font-bold">
                      {index + 1}
                    </div>
                    <div>
                      <p className="font-medium">{customer.name}</p>
                      <p className="text-xs text-muted-foreground">{customer.ordersCount} {t.common.orders}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-pink-600">{formatCurrency(customer.totalSpent)}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 p-3 rounded-lg bg-muted/30">
              <p className="text-sm text-muted-foreground">
                {t.dashboard.repeatRate}: <span className="font-bold text-foreground">{analytics.customers.repeatRate.toFixed(1)}%</span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="h-5 w-5 text-yellow-600" />
              {t.dashboard.reviewsRatings}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center mb-6">
              <div className="text-5xl font-bold text-yellow-600">
                {analytics.reviews.averageRating.toFixed(1)}
              </div>
              <div className="flex items-center justify-center gap-1 mt-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`h-5 w-5 ${
                      star <= Math.round(analytics.reviews.averageRating)
                        ? "fill-yellow-600 text-yellow-600"
                        : "text-gray-300"
                    }`}
                  />
                ))}
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                {t.dashboard.basedOnReviews.replace('{count}', analytics.reviews.total.toString())}
              </p>
            </div>
            {analytics.productPerformance.lowStockItems.length > 0 && (
              <div className="mt-4 p-3 rounded-lg bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="h-4 w-4 text-orange-600" />
                  <p className="text-sm font-medium text-orange-900 dark:text-orange-100">
                    {t.dashboard.lowStockAlert}
                  </p>
                </div>
                <p className="text-xs text-orange-700 dark:text-orange-300">
                  {t.dashboard.itemsBelowMinStock.replace('{count}', analytics.productPerformance.lowStockItems.length.toString())}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Orders */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>{t.dashboard.recentOrders}</CardTitle>
        </CardHeader>
        <CardContent>
          {analytics.recentOrders.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">{t.dashboard.noRecentOrders}</p>
          ) : (
            <div className="space-y-3">
              {analytics.recentOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                >
                  <div>
                    <p className="font-medium">
                      {order.type === "SUBORDER" ? t.orders.title : t.projects.title} #{order.orderNumber}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-primary">{formatCurrency(order.total)}</p>
                    <Badge variant="outline" className="text-xs">
                      {order.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>{t.dashboard.quickActions}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button className="w-full justify-start" size="lg" asChild>
            <Link href="/dashboard/listings/new">
              <Package className="mr-3 h-5 w-5" />
              {t.dashboard.addNewListing}
            </Link>
          </Button>
          <Button variant="outline" className="w-full justify-start" size="lg" asChild>
            <Link href="/dashboard/pending-assignments">
              <ShoppingBag className="mr-3 h-5 w-5" />
              {t.dashboard.viewPendingAssignments}
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

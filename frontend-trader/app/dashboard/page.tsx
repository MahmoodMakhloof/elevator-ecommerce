"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
  BarChart3,
  Activity,
  Clock,
  ShieldCheck,
  Boxes,
  ClipboardList,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CreditStatusBanner } from "@/components/dashboard/CreditStatusBanner";
import { VerificationStatusBanner } from "@/components/dashboard/VerificationStatusBanner";
import type { TraderProfile } from "@/lib/types";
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
  // canAccessDashboard, not isTrader: this portal serves suppliers AND cabin
  // manufacturers, and isTrader() is TRADER-only — it bounced every signed-in
  // manufacturer straight back to /login.
  const { canAccessDashboard, isCabinManufacturer } = useAuthStore();
  const isManufacturer = isCabinManufacturer();
  const { t, locale } = useI18n();
  const [analytics, setAnalytics] = useState<EnhancedAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState("30");
  const [traderLogo, setTraderLogo] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState<string>("");
  const [traderProfile, setTraderProfile] = useState<TraderProfile | null>(null);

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
      setTraderProfile(trader);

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
    if (!canAccessDashboard()) {
      router.push("/login");
      return;
    }
    loadAnalytics();
  }, [canAccessDashboard, loadAnalytics, router]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat(locale === 'ar' ? "ar-EG" : "en-EG", {
      style: "currency",
      currency: "EGP",
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatPercent = (value: number) => {
    const sign = value >= 0 ? "+" : "";
    return `${sign}${value.toFixed(1)}%`;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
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
    date: new Date(d.date).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', { 
      month: "short", 
      day: "numeric" 
    }),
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

  const reliabilityScore = traderProfile?.reliabilityScore ?? null;
  const reliabilityColor =
    reliabilityScore === null
      ? ""
      : reliabilityScore >= 80
        ? "text-green-600 dark:text-green-400"
        : reliabilityScore >= 50
          ? "text-amber-600 dark:text-amber-400"
          : "text-red-600 dark:text-red-400";

  return (
    <div className="space-y-6 p-4 md:p-6 lg:p-8">
      {/* Pending verification hides every listing from the storefront — say so
          before anything else on the page. */}
      <VerificationStatusBanner trader={traderProfile} />

      {/* Credit usage / block status. Credit limits govern suppliers taking
          orders on account; a cabin manufacturer quotes per project and has no
          such line, so the banner would only ever read as a meaningless zero. */}
      {!isManufacturer && <CreditStatusBanner trader={traderProfile} />}

      {/* Enhanced Header with Gradient Background */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-primary/5 to-background border-2 border-primary/20 p-6 md:p-8 shadow-lg">
        <div className="absolute inset-0 bg-grid-white/10 [mask-image:linear-gradient(0deg,white,rgba(255,255,255,0.6))]" />
        <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {traderLogo && (
              <div className="relative h-16 w-16 md:h-20 md:w-20 rounded-xl overflow-hidden border-2 border-primary/30 flex-shrink-0 bg-white shadow-lg">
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
              <div className="flex items-center gap-2 mb-1">
                <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                  {t.dashboard.title}
                </h1>
                <Sparkles className="h-5 w-5 md:h-6 md:w-6 text-primary animate-pulse" />
              </div>
              <p className="text-muted-foreground text-base md:text-lg">
                {companyName ? t.dashboard.welcomeBack.replace('{name}', companyName) : t.dashboard.welcome}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="w-[160px] md:w-[180px] bg-background/80 backdrop-blur-sm border-primary/20">
                <SelectValue placeholder={t.dashboard.selectPeriod} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">{t.dashboard.last7Days}</SelectItem>
                <SelectItem value="30">{t.dashboard.last30Days}</SelectItem>
                <SelectItem value="90">{t.dashboard.last90Days}</SelectItem>
                <SelectItem value="365">{t.dashboard.lastYear}</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              onClick={loadAnalytics}
              className="bg-background/80 backdrop-blur-sm border-primary/20"
            >
              <Activity className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Enhanced Financial Overview Cards */}
      <div className="grid gap-4 md:gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-2 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-green-50 via-emerald-50 to-green-50 dark:from-green-950/30 dark:via-emerald-950/20 hover:scale-[1.02] group">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30 group-hover:bg-green-200 dark:group-hover:bg-green-900/50 transition-colors">
                <DollarSign className="h-4 w-4 text-green-600 dark:text-green-400" />
              </div>
              <span className="text-muted-foreground">{t.dashboard.totalRevenue}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-bold text-green-600 dark:text-green-400 mb-2">
              {formatCurrency(analytics.financialSummary.totalRevenue)}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">
                {t.dashboard.averageOrderValue}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">
                  {formatCurrency(analytics.financialSummary.averageOrderValue)}
                </span>
                {analytics.financialSummary.revenueGrowth !== 0 && (
                  <Badge
                    variant={analytics.financialSummary.revenueGrowth >= 0 ? "default" : "destructive"}
                    className="text-xs"
                  >
                    {analytics.financialSummary.revenueGrowth >= 0 ? (
                      <ArrowUp className="h-3 w-3 ltr:mr-1 rtl:ml-1" />
                    ) : (
                      <ArrowDown className="h-3 w-3 ltr:mr-1 rtl:ml-1" />
                    )}
                    {formatPercent(analytics.financialSummary.revenueGrowth)}
                  </Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-purple-50 via-pink-50 to-purple-50 dark:from-purple-950/30 dark:via-pink-950/20 hover:scale-[1.02] group">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30 group-hover:bg-purple-200 dark:group-hover:bg-purple-900/50 transition-colors">
                <Target className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              </div>
              <span className="text-muted-foreground">{t.dashboard.commissionOwed}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-bold text-purple-600 dark:text-purple-400 mb-2">
              {formatCurrency(analytics.financialSummary.commissionOwed.total)}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="outline" className="bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800">
                <span className="text-orange-600 dark:text-orange-400 font-medium">
                  {formatCurrency(analytics.financialSummary.commissionOwed.accrued)} {t.dashboard.accruedCommission}
                </span>
              </Badge>
              <Badge variant="outline" className="bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800">
                <span className="text-blue-600 dark:text-blue-400 font-medium">
                  {formatCurrency(analytics.financialSummary.commissionOwed.invoiced)} {t.dashboard.invoicedCommission}
                </span>
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-blue-50 via-cyan-50 to-blue-50 dark:from-blue-950/30 dark:via-cyan-950/20 hover:scale-[1.02] group">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30 group-hover:bg-blue-200 dark:group-hover:bg-blue-900/50 transition-colors">
                <ShoppingBag className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
              <span className="text-muted-foreground">{t.dashboard.deliveredOrders}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-bold text-blue-600 dark:text-blue-400 mb-2">
              {analytics.salesPerformance.deliveredOrders}
            </div>
            <div className="flex items-center gap-2">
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

        <Card className="border-2 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-indigo-50 via-violet-50 to-indigo-50 dark:from-indigo-950/30 dark:via-violet-950/20 hover:scale-[1.02] group">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900/30 group-hover:bg-indigo-200 dark:group-hover:bg-indigo-900/50 transition-colors">
                <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <span className="text-muted-foreground">{t.dashboard.projectOrders}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-bold text-indigo-600 dark:text-indigo-400 mb-2">
              {analytics.projectOrders.delivered}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{t.analytics.revenue}</span>
              <span className="text-sm font-semibold">{formatCurrency(analytics.projectOrders.revenue)}</span>
            </div>
          </CardContent>
        </Card>

        {/* Reliability is driven by supplier fulfilment (rejections, failed
            deliveries) — nothing a manufacturer's cabin quotes feed into. */}
        {!isManufacturer && reliabilityScore !== null && (
          <Card className="border-2 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-teal-50 via-emerald-50 to-teal-50 dark:from-teal-950/30 dark:via-emerald-950/20 hover:scale-[1.02] group">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <div className="p-2 rounded-lg bg-teal-100 dark:bg-teal-900/30 group-hover:bg-teal-200 dark:group-hover:bg-teal-900/50 transition-colors">
                  <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                </div>
                <span className="text-muted-foreground">{t.dashboard.reliabilityTitle}</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl md:text-3xl font-bold mb-2 ${reliabilityColor}`} dir="ltr" title={t.dashboard.reliabilityHint}>
                {Math.round(reliabilityScore)}/100
              </div>
              <p className="text-xs text-muted-foreground mb-2">{t.dashboard.reliabilityHint}</p>
              <p className="text-xs text-muted-foreground">
                {t.dashboard.reliabilityRejections}:{" "}
                <span className="font-semibold text-foreground">{traderProfile?.totalRejections ?? 0}</span>
                {" · "}
                {t.dashboard.reliabilityDeliveryFailures}:{" "}
                <span className="font-semibold text-foreground">{traderProfile?.totalDeliveryFailures ?? 0}</span>
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Enhanced Revenue Trend Chart */}
      <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
                <TrendingUp className="h-5 w-5 text-green-600 dark:text-green-400" />
              </div>
              {t.dashboard.revenueTrend}
            </CardTitle>
            <Badge variant="outline" className="gap-1">
              <BarChart3 className="h-3 w-3" />
              {period} {t.dashboard.last7Days.includes('7') ? t.common.date : ''}
            </Badge>
          </div>
          <CardDescription className="mt-2">
            {t.analytics.revenue} {t.common.total}: {formatCurrency(analytics.financialSummary.totalRevenue)}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-2">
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

      {/* Enhanced Orders & Products Section */}
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                <ShoppingBag className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              {t.dashboard.ordersByStatus}
            </CardTitle>
            <CardDescription>
              {t.common.total}: {analytics.salesPerformance.totalOrders} {t.common.orders}
            </CardDescription>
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

        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30">
                <Package className="h-5 w-5 text-purple-600 dark:text-purple-400" />
              </div>
              {t.dashboard.topProducts}
            </CardTitle>
            <CardDescription>
              {t.analytics.revenue} {t.common.total}
            </CardDescription>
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

      {/* Enhanced Customers & Reviews Section */}
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-pink-100 dark:bg-pink-900/30">
                <Users className="h-5 w-5 text-pink-600 dark:text-pink-400" />
              </div>
              {t.dashboard.topCustomers}
            </CardTitle>
            <CardDescription>
              {t.dashboard.totalCustomers}: {analytics.customers.totalCustomers}
            </CardDescription>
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

        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-900/30">
                <Star className="h-5 w-5 text-yellow-600 dark:text-yellow-400" />
              </div>
              {t.dashboard.reviewsRatings}
            </CardTitle>
            <CardDescription>
              {analytics.reviews.total} {t.common.total}
            </CardDescription>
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

      {/* Enhanced Recent Orders & Quick Actions */}
      <div className="grid gap-4 md:gap-6 lg:grid-cols-3">
        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                  <Clock className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                </div>
                {t.dashboard.recentOrders}
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard/sub-orders">
                  {t.common.viewAll}
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {analytics.recentOrders.length === 0 ? (
              <div className="text-center py-12">
                <ShoppingBag className="h-12 w-12 mx-auto text-muted-foreground/30 mb-3" />
                <p className="text-muted-foreground">{t.dashboard.noRecentOrders}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {analytics.recentOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between p-4 rounded-lg bg-muted/50 hover:bg-muted transition-all hover:shadow-md group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors">
                        {order.type === "SUBORDER" ? (
                          <ShoppingBag className="h-4 w-4 text-primary" />
                        ) : (
                          <FileText className="h-4 w-4 text-primary" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium">
                          {order.type === "SUBORDER" ? t.orders.title : t.projects.title} #{order.orderNumber}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(order.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="text-end">
                      <p className="font-bold text-primary">{formatCurrency(order.total)}</p>
                      <Badge variant="outline" className="text-xs mt-1">
                        {order.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Enhanced Quick Actions */}
        <Card className="border-2 shadow-lg hover:shadow-xl transition-shadow bg-gradient-to-br from-primary/5 to-primary/10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              {t.dashboard.quickActions}
            </CardTitle>
          </CardHeader>
          {/* Quick actions have to match the role: listings, assignments and
              projects are supplier work, and none of those pages are even in a
              manufacturer's nav — linking them would dead-end on a RoleGate. */}
          <CardContent className="space-y-3">
            {isManufacturer ? (
              <>
                <Button className="w-full justify-start h-auto py-4" size="lg" asChild>
                  <Link href="/dashboard/cabin-orders">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-white/20">
                        <ClipboardList className="h-5 w-5" />
                      </div>
                      <div className="text-start">
                        <div className="font-semibold">{t.dashboard.viewCabinOrders}</div>
                        <div className="text-xs opacity-90">{t.dashboard.viewCabinOrdersHint}</div>
                      </div>
                    </div>
                  </Link>
                </Button>
                <Button variant="outline" className="w-full justify-start h-auto py-4 hover:bg-primary/5" size="lg" asChild>
                  <Link href="/dashboard/cabin-catalog">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-primary/10">
                        <Boxes className="h-5 w-5 text-primary" />
                      </div>
                      <div className="text-start">
                        <div className="font-semibold">{t.dashboard.manageCabinCatalog}</div>
                        <div className="text-xs text-muted-foreground">{t.dashboard.manageCabinCatalogHint}</div>
                      </div>
                    </div>
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <Button className="w-full justify-start h-auto py-4" size="lg" asChild>
                  <Link href="/dashboard/listings/new">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-white/20">
                        <Package className="h-5 w-5" />
                      </div>
                      <div className="text-start">
                        <div className="font-semibold">{t.dashboard.addNewListing}</div>
                        <div className="text-xs opacity-90">{t.listings.createListingDescription}</div>
                      </div>
                    </div>
                  </Link>
                </Button>
                <Button variant="outline" className="w-full justify-start h-auto py-4 hover:bg-primary/5" size="lg" asChild>
                  <Link href="/dashboard/pending-assignments">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-primary/10">
                        <ShoppingBag className="h-5 w-5 text-primary" />
                      </div>
                      <div className="text-start">
                        <div className="font-semibold">{t.dashboard.viewPendingAssignments}</div>
                        <div className="text-xs text-muted-foreground">{t.orders.pendingOrders}</div>
                      </div>
                    </div>
                  </Link>
                </Button>
                <Button variant="outline" className="w-full justify-start h-auto py-4 hover:bg-primary/5" size="lg" asChild>
                  <Link href="/dashboard/projects">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-primary/10">
                        <FileText className="h-5 w-5 text-primary" />
                      </div>
                      <div className="text-start">
                        <div className="font-semibold">{t.dashboard.viewProjects}</div>
                        <div className="text-xs text-muted-foreground">{t.projects.availableProjects}</div>
                      </div>
                    </div>
                  </Link>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

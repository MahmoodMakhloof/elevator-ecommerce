"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import {
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Package,
  Users,
  Store,
  Target,
  ArrowUp,
  ArrowDown,
  FileText,
  Star,
  MapPin,
  AlertTriangle,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  AreaChart,
} from "recharts";

interface AnalyticsData {
  period: {
    start: string;
    end: string;
    days: number;
  };
  platformSummary: {
    totalOrders: number;
    paidOrders: number;
    deliveredOrders: number;
    totalRevenue: number;
    totalCommissionAccrued: number;
    totalCommissionPaid: number;
    totalCommissionPending: number;
    averageOrderValue: number;
    ordersGrowth: number;
    revenueGrowth: number;
  };
  trends: {
    salesByDay: Record<string, number>;
    ordersByDay: Record<string, number>;
    commissionByDay: Record<string, number>;
  };
  orders: {
    byStatus: Record<string, number>;
    paymentMethods: Array<{ method: string; count: number; revenue: number }>;
    total: number;
    paid: number;
    delivered: number;
  };
  projectOrders: {
    total: number;
    paid: number;
    delivered: number;
    revenue: number;
    byStatus: Record<string, number>;
  };
  commission: {
    totalAccrued: number;
    totalPaid: number;
    totalPending: number;
    byStatus: Record<string, number>;
    recordsCount: number;
  };
  traders: {
    total: number;
    topPerformers: Array<{
      traderId: string;
      trader: { companyName: string; user: { email: string } };
      totalRevenue: number;
      totalCommission: number;
      ordersCount: number;
    }>;
  };
  products: {
    topItems: Array<{
      itemId: string;
      revenue: number;
      quantity: number;
      item: { name: string; category?: { name: string } };
    }>;
    topCategories: Array<{
      categoryId: string;
      name: string;
      revenue: number;
      quantity: number;
    }>;
  };
  customers: {
    topSpenders: Array<{
      userId: string;
      user: { name: string; email: string };
      ordersCount: number;
      totalSpent: number;
    }>;
  };
  stock: {
    summary: {
      outOfStock: number;
      lowStock: number;
      ok: number;
    };
    lowStockItems: Array<{
      itemId: string;
      name: string;
      category: string;
      totalStock: number;
      minStock: number;
      status: string;
      suppliers: number;
    }>;
  };
  reviews: {
    total: number;
    averageRating: number;
    byRating: Record<number, number>;
  };
  sections: {
    total: number;
    stats: Array<{
      sectionId: string;
      name: string;
      nameAr: string;
      tradersCount: number;
    }>;
  };
}

const COLORS = {
  primary: "#3b82f6",
  success: "#10b981",
  warning: "#f59e0b",
  danger: "#ef4444",
  purple: "#8b5cf6",
  pink: "#ec4899",
  cyan: "#06b6d4",
  indigo: "#6366f1",
};

const STATUS_COLORS: Record<string, string> = {
  PENDING: COLORS.warning,
  CONFIRMED: COLORS.primary,
  PROCESSING: COLORS.cyan,
  SHIPPED: COLORS.purple,
  DELIVERED: COLORS.success,
  CANCELLED: COLORS.danger,
};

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
        <p className="text-muted-foreground text-lg">Unable to load analytics</p>
      </div>
    );
  }

  // Prepare chart data with safe defaults
  const dailyRevenueData = Object.entries(analytics.trends?.salesByDay || {})
    .sort()
    .map(([date, revenue]) => ({
      date: new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      revenue,
      orders: analytics.trends?.ordersByDay?.[date] || 0,
      commission: analytics.trends?.commissionByDay?.[date] || 0,
    }));

  const orderStatusData = Object.entries(analytics.orders?.byStatus || {}).map(([status, count]) => ({
    name: status,
    value: count,
    color: STATUS_COLORS[status] || COLORS.primary,
  }));

  const commissionStatusData = Object.entries(analytics.commission?.byStatus || {}).map(
    ([status, amount]) => ({
      name: status,
      value: amount,
    })
  );

  const ratingData = [5, 4, 3, 2, 1].map((rating) => ({
    rating: `${rating} ★`,
    count: analytics.reviews?.byRating?.[rating] || 0,
  }));

  return (
    <div className="space-y-8 p-6">
      {/* Header */}
      <div>
        <h1 className="text-4xl font-bold tracking-tight">Analytics Dashboard</h1>
        <p className="text-muted-foreground text-lg mt-2">
          Comprehensive platform insights (Last 30 days)
        </p>
      </div>

      {/* Key Metrics Summary */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-2 shadow-lg hover:shadow-xl transition-all">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-blue-600" />
              Total Orders
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-600">
              {analytics.platformSummary?.totalOrders || 0}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-green-600 font-medium">
                {analytics.platformSummary?.paidOrders || 0} paid
              </span>
              {(analytics.platformSummary?.ordersGrowth || 0) !== 0 && (
                <Badge
                  variant={(analytics.platformSummary?.ordersGrowth || 0) >= 0 ? "default" : "destructive"}
                  className="text-xs"
                >
                  {(analytics.platformSummary?.ordersGrowth || 0) >= 0 ? (
                    <ArrowUp className="h-3 w-3 mr-1" />
                  ) : (
                    <ArrowDown className="h-3 w-3 mr-1" />
                  )}
                  {formatPercent(analytics.platformSummary?.ordersGrowth || 0)}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-all bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-green-600" />
              Total Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">
              {formatCurrency(analytics.platformSummary?.totalRevenue || 0)}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-muted-foreground">
                Avg: {formatCurrency(analytics.platformSummary?.averageOrderValue || 0)}
              </span>
              {(analytics.platformSummary?.revenueGrowth || 0) !== 0 && (
                <Badge
                  variant={(analytics.platformSummary?.revenueGrowth || 0) >= 0 ? "default" : "destructive"}
                  className="text-xs"
                >
                  {(analytics.platformSummary?.revenueGrowth || 0) >= 0 ? (
                    <ArrowUp className="h-3 w-3 mr-1" />
                  ) : (
                    <ArrowDown className="h-3 w-3 mr-1" />
                  )}
                  {formatPercent(analytics.platformSummary?.revenueGrowth || 0)}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-all bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Target className="h-4 w-4 text-purple-600" />
              Commission
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-purple-600">
              {formatCurrency(analytics.platformSummary?.totalCommissionAccrued || 0)}
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs">
              <span className="text-green-600 font-medium">
                {formatCurrency(analytics.platformSummary?.totalCommissionPaid || 0)} paid
              </span>
              <span className="text-orange-600 font-medium">
                {formatCurrency(analytics.platformSummary?.totalCommissionPending || 0)} pending
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg hover:shadow-xl transition-all">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-600" />
              Project Orders
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-indigo-600">
              {analytics.projectOrders?.total || 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Revenue: {formatCurrency(analytics.projectOrders?.revenue || 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Revenue & Commission Trends */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-green-600" />
              Revenue & Orders Trend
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
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{ backgroundColor: "rgba(255, 255, 255, 0.95)", borderRadius: "8px" }}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke={COLORS.success}
                  fillOpacity={1}
                  fill="url(#colorRevenue)"
                  name="Revenue (EGP)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-5 w-5 text-purple-600" />
              Commission Trend
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={dailyRevenueData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{ backgroundColor: "rgba(255, 255, 255, 0.95)", borderRadius: "8px" }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="commission"
                  stroke={COLORS.purple}
                  strokeWidth={2}
                  name="Commission (EGP)"
                  dot={{ fill: COLORS.purple }}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Orders Analytics */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-blue-600" />
              Orders by Status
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
                  label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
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
              <Target className="h-5 w-5 text-purple-600" />
              Commission by Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={commissionStatusData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" width={80} />
                <Tooltip
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{ backgroundColor: "rgba(255, 255, 255, 0.95)", borderRadius: "8px" }}
                />
                <Bar dataKey="value" fill={COLORS.purple} name="Amount (EGP)" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Traders & Products */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Store className="h-5 w-5 text-indigo-600" />
              Top Traders by Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {(analytics.traders?.topPerformers || []).slice(0, 5).map((trader, index) => (
                <div
                  key={trader.traderId}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-600 font-bold">
                      {index + 1}
                    </div>
                    <div>
                      <p className="font-medium">{trader.trader.companyName}</p>
                      <p className="text-xs text-muted-foreground">{trader.ordersCount} orders</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-indigo-600">
                      {formatCurrency(trader.totalRevenue)}
                    </p>
                    <p className="text-xs text-green-600">
                      +{formatCurrency(trader.totalCommission)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-purple-600" />
              Top Products by Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={(analytics.products?.topItems || []).slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="item.name"
                  angle={-45}
                  textAnchor="end"
                  height={100}
                  interval={0}
                />
                <YAxis />
                <Tooltip
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{ backgroundColor: "rgba(255, 255, 255, 0.95)", borderRadius: "8px" }}
                />
                <Bar dataKey="revenue" fill={COLORS.purple} name="Revenue (EGP)" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Categories & Customers */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-cyan-600" />
              Top Categories
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={(analytics.products?.topCategories || []).slice(0, 8)} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" width={120} />
                <Tooltip
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{ backgroundColor: "rgba(255, 255, 255, 0.95)", borderRadius: "8px" }}
                />
                <Bar dataKey="revenue" fill={COLORS.cyan} name="Revenue (EGP)" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-pink-600" />
              Top Customers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {(analytics.customers?.topSpenders || []).slice(0, 5).map((customer, index) => (
                <div
                  key={customer.userId}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-pink-500/10 text-pink-600 font-bold">
                      {index + 1}
                    </div>
                    <div>
                      <p className="font-medium">{customer.user.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {customer.ordersCount} orders
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-pink-600">
                      {formatCurrency(customer.totalSpent)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Avg: {formatCurrency(customer.totalSpent / customer.ordersCount)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Stock & Reviews */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-600" />
              Stock Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="text-center p-4 rounded-lg bg-red-50 dark:bg-red-950/20">
                <div className="text-3xl font-bold text-red-600">
                  {analytics.stock?.summary?.outOfStock || 0}
                </div>
                <p className="text-sm text-muted-foreground mt-1">Out of Stock</p>
              </div>
              <div className="text-center p-4 rounded-lg bg-orange-50 dark:bg-orange-950/20">
                <div className="text-3xl font-bold text-orange-600">
                  {analytics.stock?.summary?.lowStock || 0}
                </div>
                <p className="text-sm text-muted-foreground mt-1">Low Stock</p>
              </div>
              <div className="text-center p-4 rounded-lg bg-green-50 dark:bg-green-950/20">
                <div className="text-3xl font-bold text-green-600">
                  {analytics.stock?.summary?.ok || 0}
                </div>
                <p className="text-sm text-muted-foreground mt-1">OK</p>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium mb-2">Low Stock Items:</p>
              {(analytics.stock?.lowStockItems || []).slice(0, 5).map((item) => (
                <div
                  key={item.itemId}
                  className="flex items-center justify-between p-2 rounded bg-muted/50"
                >
                  <div>
                    <p className="text-sm font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{item.category}</p>
                  </div>
                  <Badge variant={item.status === "OUT_OF_STOCK" ? "destructive" : "secondary"}>
                    {item.totalStock} / {item.minStock}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="h-5 w-5 text-yellow-600" />
              Reviews & Ratings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center mb-6">
              <div className="text-5xl font-bold text-yellow-600">
                {(analytics.reviews?.averageRating || 0).toFixed(1)}
              </div>
              <div className="flex items-center justify-center gap-1 mt-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`h-5 w-5 ${
                      star <= Math.round(analytics.reviews?.averageRating || 0)
                        ? "fill-yellow-600 text-yellow-600"
                        : "text-gray-300"
                    }`}
                  />
                ))}
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                Based on {analytics.reviews?.total || 0} reviews
              </p>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={ratingData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="rating" type="category" width={50} />
                <Tooltip
                  contentStyle={{ backgroundColor: "rgba(255, 255, 255, 0.95)", borderRadius: "8px" }}
                />
                <Bar dataKey="count" fill={COLORS.warning} name="Reviews" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Sections & Project Orders */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-blue-600" />
              Sections & Coverage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mb-4">
              <div className="text-3xl font-bold text-blue-600">
                {analytics.sections?.total || 0}
              </div>
              <p className="text-sm text-muted-foreground">Active Sections</p>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {(analytics.sections?.stats || []).map((section) => (
                <div
                  key={section.sectionId}
                  className="flex items-center justify-between p-2 rounded bg-muted/50"
                >
                  <div>
                    <p className="text-sm font-medium">{section.name}</p>
                    <p className="text-xs text-muted-foreground">{section.nameAr}</p>
                  </div>
                  <Badge variant="outline">{section.tradersCount} traders</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-600" />
              Project Orders Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="text-center p-4 rounded-lg bg-indigo-50 dark:bg-indigo-950/20">
                <div className="text-3xl font-bold text-indigo-600">
                  {analytics.projectOrders?.total || 0}
                </div>
                <p className="text-sm text-muted-foreground mt-1">Total</p>
              </div>
              <div className="text-center p-4 rounded-lg bg-green-50 dark:bg-green-950/20">
                <div className="text-3xl font-bold text-green-600">
                  {analytics.projectOrders?.delivered || 0}
                </div>
                <p className="text-sm text-muted-foreground mt-1">Delivered</p>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart
                data={Object.entries(analytics.projectOrders?.byStatus || {}).map(([status, count]) => ({
                  status,
                  count,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="status" angle={-45} textAnchor="end" height={80} />
                <YAxis />
                <Tooltip
                  contentStyle={{ backgroundColor: "rgba(255, 255, 255, 0.95)", borderRadius: "8px" }}
                />
                <Bar dataKey="count" fill={COLORS.indigo} name="Orders" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Financial Summary */}
      <Card className="border-2 shadow-lg bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950/50">
        <CardHeader>
          <CardTitle className="text-xl">Financial Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 md:grid-cols-4">
            <div>
              <p className="text-sm text-muted-foreground">Total Revenue</p>
              <p className="text-2xl font-bold text-green-600">
                {formatCurrency(analytics.platformSummary?.totalRevenue || 0)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                From {analytics.platformSummary?.paidOrders || 0} paid orders
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Commission Earned</p>
              <p className="text-2xl font-bold text-purple-600">
                {formatCurrency(analytics.platformSummary?.totalCommissionAccrued || 0)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {analytics.commission?.recordsCount || 0} records
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Average Order Value</p>
              <p className="text-2xl font-bold text-blue-600">
                {formatCurrency(analytics.platformSummary?.averageOrderValue || 0)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Per order</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Active Traders</p>
              <p className="text-2xl font-bold text-indigo-600">{analytics.traders?.total || 0}</p>
              <p className="text-xs text-muted-foreground mt-1">Suppliers</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

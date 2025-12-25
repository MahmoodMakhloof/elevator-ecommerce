"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  AlertCircle,
  CheckCircle,
  Clock,
  RefreshCw,
  Calendar,
} from "lucide-react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface PaymentAnalytics {
  overview: {
    totalPayments: number;
    successfulPayments: number;
    failedPayments: number;
    pendingPayments: number;
    totalRevenue: number;
    successRate: number;
  };
  deposits: {
    totalDepositsRequired: number;
    depositsPaid: number;
    depositsExpired: number;
    depositsPending: number;
    depositConversionRate: number;
    averageDepositAmount: number;
    totalDepositRevenue: number;
  };
  retries: {
    totalRetries: number;
    successfulRetries: number;
    failedRetries: number;
    retrySuccessRate: number;
    averageRetriesPerOrder: number;
    ordersRequiringRetry: number;
  };
  trends: {
    date: string;
    payments: number;
    successfulPayments: number;
    failedPayments: number;
    revenue: number;
  }[];
  paymentMethods: {
    method: string;
    count: number;
    successRate: number;
    totalAmount: number;
  }[];
  recentFailures: {
    id: string;
    orderId: string;
    amount: number;
    errorMessage: string;
    createdAt: string;
    orderNumber: string;
    customerEmail: string;
  }[];
}

const COLORS = ["#10b981", "#f59e0b", "#ef4444", "#3b82f6", "#8b5cf6"];

export default function PaymentAnalyticsPage() {
  const [analytics, setAnalytics] = useState<PaymentAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState("30");

  useEffect(() => {
    loadAnalytics();
  }, [timeRange]);

  const loadAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiClient.getPaymentAnalytics(parseInt(timeRange));
      console.log("Payment analytics raw response:", response);
      console.log("Response type:", typeof response);
      console.log("Is array?", Array.isArray(response));
      
      // Handle response - API client already extracts response.data
      // Response should be the analytics object directly
      let data: any = response;
      
      // If response doesn't have expected structure, try to extract it
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        console.warn("Unexpected response format, using empty object");
        data = {};
      }
      
      // Validate that data has at least one expected key
      if (!data.overview && !data.deposits && !data.trends) {
        console.warn("Response missing expected keys, using defaults");
        data = {};
      }
      
      console.log("Payment analytics extracted data:", data);
      
      // Build analytics data with safe defaults
      const analyticsData: PaymentAnalytics = {
        overview: (data as any)?.overview || {
          totalPayments: 0,
          successfulPayments: 0,
          failedPayments: 0,
          pendingPayments: 0,
          totalRevenue: 0,
          successRate: 0,
        },
        deposits: (data as any)?.deposits || {
          totalDepositsRequired: 0,
          depositsPaid: 0,
          depositsExpired: 0,
          depositsPending: 0,
          depositConversionRate: 0,
          averageDepositAmount: 0,
          totalDepositRevenue: 0,
        },
        retries: (data as any)?.retries || {
          totalRetries: 0,
          successfulRetries: 0,
          failedRetries: 0,
          retrySuccessRate: 0,
          averageRetriesPerOrder: 0,
          ordersRequiringRetry: 0,
        },
        trends: Array.isArray((data as any)?.trends) ? (data as any).trends : [],
        paymentMethods: Array.isArray((data as any)?.paymentMethods) ? (data as any).paymentMethods : [],
        recentFailures: Array.isArray((data as any)?.recentFailures) ? (data as any).recentFailures : [],
      };
      
      console.log("Payment analytics processed data:", analyticsData);
      setAnalytics(analyticsData);
    } catch (error: any) {
      const errorMsg =
        error?.response?.data?.message || error?.message || "Failed to load payment analytics";
      console.error("Failed to load analytics - Full error:", error);
      console.error("Error details:", {
        message: error?.message,
        response: error?.response?.data,
        status: error?.response?.status,
      });
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Payment Analytics</h1>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(8)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div className="h-4 w-24 bg-muted rounded"></div>
              </CardHeader>
              <CardContent>
                <div className="h-8 w-32 bg-muted rounded"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Payment Analytics</h1>
        </div>
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <AlertCircle className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium mb-2">
              {error || "Unable to load payment analytics"}
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              {!error && "No data available or failed to fetch analytics"}
            </p>
            <button
              onClick={loadAnalytics}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
            >
              Retry
            </button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
    }).format(amount);
  };

  const formatPercent = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            Payment Analytics
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Monitor payment performance and trends
          </p>
        </div>
        <Select value={timeRange} onValueChange={setTimeRange}>
          <SelectTrigger className="w-[180px]">
            <Calendar className="mr-2 h-4 w-4" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="14">Last 14 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="60">Last 60 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Overview Cards */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-2 shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(analytics.overview.totalRevenue)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              From {analytics.overview.successfulPayments} successful payments
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Success Rate</CardTitle>
            {analytics.overview.successRate >= 80 ? (
              <TrendingUp className="h-4 w-4 text-green-600" />
            ) : (
              <TrendingDown className="h-4 w-4 text-red-600" />
            )}
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatPercent(analytics.overview.successRate)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {analytics.overview.successfulPayments} of{" "}
              {analytics.overview.totalPayments} payments
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Deposit Conversion
            </CardTitle>
            <CheckCircle className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatPercent(analytics.deposits.depositConversionRate)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {analytics.deposits.depositsPaid} of{" "}
              {analytics.deposits.totalDepositsRequired} deposits paid
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Retry Success Rate
            </CardTitle>
            <RefreshCw className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatPercent(analytics.retries.retrySuccessRate)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {analytics.retries.successfulRetries} of{" "}
              {analytics.retries.ordersRequiringRetry} retries successful
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Status Breakdown */}
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="border-2 shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Successful</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {analytics.overview.successfulPayments}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Failed</CardTitle>
            <AlertCircle className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {analytics.overview.failedPayments}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Pending</CardTitle>
            <Clock className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">
              {analytics.overview.pendingPayments}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Revenue Trend Chart */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Revenue Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={analytics.trends}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) =>
                    new Date(value).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })
                  }
                />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(value: any) =>
                    typeof value === "number" && value > 100
                      ? formatCurrency(value)
                      : value
                  }
                  labelFormatter={(label) =>
                    new Date(label).toLocaleDateString()
                  }
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#10b981"
                  strokeWidth={2}
                  name="Revenue (EGP)"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Payment Status Trend */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Payment Status Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={analytics.trends}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) =>
                    new Date(value).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })
                  }
                />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  labelFormatter={(label) =>
                    new Date(label).toLocaleDateString()
                  }
                />
                <Legend />
                <Bar
                  dataKey="successfulPayments"
                  fill="#10b981"
                  name="Successful"
                />
                <Bar dataKey="failedPayments" fill="#ef4444" name="Failed" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Deposit & Retry Stats */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Deposit Metrics */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Deposit Metrics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Total Deposit Revenue
              </span>
              <span className="font-semibold">
                {formatCurrency(analytics.deposits.totalDepositRevenue)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Average Deposit Amount
              </span>
              <span className="font-semibold">
                {formatCurrency(analytics.deposits.averageDepositAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Deposits Paid
              </span>
              <Badge variant="default" className="bg-green-600">
                {analytics.deposits.depositsPaid}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Deposits Pending
              </span>
              <Badge variant="secondary">
                {analytics.deposits.depositsPending}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Deposits Expired
              </span>
              <Badge variant="destructive">
                {analytics.deposits.depositsExpired}
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Retry Metrics */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Retry Metrics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Total Retries
              </span>
              <span className="font-semibold">
                {analytics.retries.totalRetries}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Average Retries per Order
              </span>
              <span className="font-semibold">
                {analytics.retries.averageRetriesPerOrder.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Orders Requiring Retry
              </span>
              <Badge variant="secondary">
                {analytics.retries.ordersRequiringRetry}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Successful Retries
              </span>
              <Badge variant="default" className="bg-green-600">
                {analytics.retries.successfulRetries}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Failed Retries
              </span>
              <Badge variant="destructive">
                {analytics.retries.failedRetries}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Payment Methods */}
      {analytics.paymentMethods.length > 0 && (
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Payment Methods Performance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {analytics.paymentMethods.map((method, index) => (
                <div
                  key={method.method}
                  className="flex items-center justify-between p-4 rounded-lg border"
                >
                  <div className="flex items-center gap-4">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: COLORS[index % COLORS.length] }}
                    />
                    <div>
                      <p className="font-medium">{method.method}</p>
                      <p className="text-sm text-muted-foreground">
                        {method.count} payments
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">
                      {formatCurrency(method.totalAmount)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatPercent(method.successRate)} success rate
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Failures */}
      {analytics.recentFailures.length > 0 && (
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Recent Payment Failures</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {analytics.recentFailures.map((failure) => (
                <div
                  key={failure.id}
                  className="flex items-start justify-between p-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/10"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <AlertCircle className="h-4 w-4 text-red-600" />
                      <p className="font-medium">
                        Order #{failure.orderNumber}
                      </p>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {failure.customerEmail}
                    </p>
                    <p className="text-sm text-red-600 mt-1">
                      {failure.errorMessage}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(failure.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">
                      {formatCurrency(failure.amount)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

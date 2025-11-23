"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import { Loader2, TrendingUp, DollarSign, ShoppingBag, Package, BarChart3 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "react-hot-toast";

interface AnalyticsData {
  totalRevenue: number;
  totalOrders: number;
  completedOrders: number;
  totalProducts: number;
  activeProducts: number;
  recentOrders: Array<{ id: string; total: number; createdAt: string }>;
  topProducts: Array<{ productId: string; product: { name: string }; quantity: number; revenue: number }>;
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
      const trader = await apiClient.getMyTraderProfile();
      
      // Get products
      const productsResponse = await apiClient.getProducts({
        traderId: trader.id,
        limit: 1000,
      });
      const products = productsResponse.data || [];

      // Get orders
      const ordersResponse = await apiClient.getOrders();
      const orders = ordersResponse || [];
      const traderOrders = orders.filter(
        (order: any) =>
          order.items?.some((item: any) => item.product?.traderId === trader.id)
      );

      const deliveredOrders = traderOrders.filter(
        (o: any) => o.status === "DELIVERED"
      );

      const totalRevenue = deliveredOrders.reduce(
        (sum: number, o: any) => sum + (o.total || 0),
        0
      );

      // Calculate top products
      const productSales: Record<string, { name: string; quantity: number; revenue: number }> = {};
      
      deliveredOrders.forEach((order: any) => {
        order.items?.forEach((item: any) => {
          if (item.product?.traderId === trader.id) {
            const productId = item.product.id;
            if (!productSales[productId]) {
              productSales[productId] = {
                name: item.product.name,
                quantity: 0,
                revenue: 0,
              };
            }
            productSales[productId].quantity += item.quantity;
            productSales[productId].revenue += item.price * item.quantity;
          }
        });
      });

      const topProducts = Object.entries(productSales)
        .map(([productId, data]) => ({
          productId,
          product: { name: data.name },
          quantity: data.quantity,
          revenue: data.revenue,
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);

      setAnalytics({
        totalRevenue,
        totalOrders: traderOrders.length,
        completedOrders: deliveredOrders.length,
        totalProducts: products.length,
        activeProducts: products.filter((p: any) => p.isActive).length,
        recentOrders: deliveredOrders.slice(0, 10).map((o: any) => ({
          id: o.id,
          total: o.total,
          createdAt: o.createdAt,
        })),
        topProducts,
      });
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
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="border-2">
              <CardHeader className="pb-2">
                <Skeleton className="h-4 w-24" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-9 w-16" />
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
        <BarChart3 className="h-16 w-16 mx-auto text-muted-foreground/50 mb-4" />
        <p className="text-muted-foreground text-lg">Unable to load analytics</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
          Analytics
        </h1>
        <p className="text-muted-foreground mt-2">View your business performance and insights</p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02]">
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
              }).format(analytics.totalRevenue)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              From {analytics.completedOrders} completed orders
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-colors shadow-md hover:shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <div className="p-2 rounded-lg bg-blue-500/10">
              <ShoppingBag className="h-5 w-5 text-blue-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-600">
              {analytics.totalOrders}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {analytics.completedOrders} completed
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-colors shadow-md hover:shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Products</CardTitle>
            <div className="p-2 rounded-lg bg-primary/10">
              <Package className="h-5 w-5 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-primary">
              {analytics.totalProducts}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {analytics.activeProducts} active
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-colors shadow-md hover:shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Growth Rate</CardTitle>
            <div className="p-2 rounded-lg bg-purple-500/10">
              <TrendingUp className="h-5 w-5 text-purple-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-purple-600">
              {analytics.totalOrders > 0
                ? ((analytics.completedOrders / analytics.totalOrders) * 100).toFixed(1)
                : 0}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">Completion rate</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Top Products */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Top Selling Products</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.topProducts.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No sales data yet
              </p>
            ) : (
              <div className="space-y-4">
                {analytics.topProducts.map((item, index) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between border-b pb-4 last:border-0"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary font-bold">
                        {index + 1}
                      </div>
                      <div>
                        <p className="font-medium">{item.product.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {item.quantity} sold
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-primary">
                        {new Intl.NumberFormat("ar-EG", {
                          style: "currency",
                          currency: "EGP",
                        }).format(item.revenue)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Orders */}
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Recent Completed Orders</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.recentOrders.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No completed orders yet
              </p>
            ) : (
              <div className="space-y-4">
                {analytics.recentOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between border-b pb-4 last:border-0"
                  >
                    <div>
                      <p className="font-medium">Order #{order.id.slice(0, 8)}</p>
                      <p className="text-sm text-muted-foreground">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <p className="font-bold text-primary">
                      {new Intl.NumberFormat("ar-EG", {
                        style: "currency",
                        currency: "EGP",
                      }).format(order.total)}
                    </p>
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


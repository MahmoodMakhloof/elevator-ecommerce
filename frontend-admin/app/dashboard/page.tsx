"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import {
  Users,
  Package,
  ShoppingBag,
  Loader2,
  TrendingUp,
  FolderTree,
  Target,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "react-hot-toast";
import Link from "next/link";
import { Button } from "@/components/ui/button";

type AdminStats = {
  users: number;
  traders: number;
  items: number;
  listings: number;
  orders: number;
  paidOrders: number;
  deliveredOrders: number;
  projectOrders: number;
  totalRevenue: number;
  commission: {
    total: number;
    paid: number;
    pending: number;
  };
};

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getAdminStats();
      setStats(data);
    } catch (error) {
      console.error("Error loading admin stats:", error);
      toast.error("تعذر تحميل بيانات لوحة التحكم");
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

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
          لوحة تحكم الإدارة
        </h1>
        <p className="text-muted-foreground text-base md:text-lg mt-2">
          نظرة عامة وإحصاءات المنصة
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02]">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي المستخدمين</CardTitle>
            <div className="p-2 rounded-lg bg-blue-500/10">
              <Users className="h-5 w-5 text-blue-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-600">
              {stats?.users || 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              المستخدمون المسجلون
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02]">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">التجار النشطون</CardTitle>
            <div className="p-2 rounded-lg bg-green-500/10">
              <Users className="h-5 w-5 text-green-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">
              {stats?.traders || 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              الموردون النشطون
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02]">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">أصناف الكتالوج</CardTitle>
            <div className="p-2 rounded-lg bg-purple-500/10">
              <Package className="h-5 w-5 text-purple-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-purple-600">
              {stats?.items || 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats?.listings || 0} عروض نشطة
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02]">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي الطلبات</CardTitle>
            <div className="p-2 rounded-lg bg-rose-500/10">
              <ShoppingBag className="h-5 w-5 text-rose-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-rose-600">
              {stats?.orders || 0}
            </div>
            <p className="text-xs text-green-600 font-medium mt-1">
              {stats?.paidOrders || 0} مدفوعة · {stats?.deliveredOrders || 0} تم تسليمها
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02]">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">طلبات المشاريع</CardTitle>
            <div className="p-2 rounded-lg bg-indigo-500/10">
              <FolderTree className="h-5 w-5 text-indigo-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-indigo-600">
              {stats?.projectOrders || 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              طلبات عروض الأسعار وقوائم المواد
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Revenue & Commission Cards */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-2 shadow-lg bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-900/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-green-600" />
              إجمالي الإيرادات
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold text-green-600">
              {new Intl.NumberFormat("ar-EG", {
                style: "currency",
                currency: "EGP",
                maximumFractionDigits: 0,
              }).format(stats?.totalRevenue || 0)}
            </div>
            <p className="text-sm text-muted-foreground mt-2">
              من {stats?.paidOrders || 0} طلبات مدفوعة
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-950/30 dark:to-pink-900/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-5 w-5 text-purple-600" />
              عمولة المنصة
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold text-purple-600">
              {new Intl.NumberFormat("ar-EG", {
                style: "currency",
                currency: "EGP",
                maximumFractionDigits: 0,
              }).format(stats?.commission.total || 0)}
            </div>
            <div className="flex gap-4 mt-2 text-sm">
              <p className="text-green-600 font-medium">
                المدفوعة: {new Intl.NumberFormat("ar-EG", {
                  style: "currency",
                  currency: "EGP",
                  maximumFractionDigits: 0,
                }).format(stats?.commission.paid || 0)}
              </p>
              <p className="text-orange-600 font-medium">
                المعلقة: {new Intl.NumberFormat("ar-EG", {
                  style: "currency",
                  currency: "EGP",
                  maximumFractionDigits: 0,
                }).format(stats?.commission.pending || 0)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg">إجراءات سريعة</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button asChild variant="outline" className="w-full justify-start">
              <Link href="/dashboard/traders">
                <Users className="me-2 h-4 w-4" />
                إدارة التجار
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start">
              <Link href="/dashboard/items">
                <Package className="me-2 h-4 w-4" />
                إدارة الأصناف
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start">
              <Link href="/dashboard/categories">
                <FolderTree className="me-2 h-4 w-4" />
                إدارة التصنيفات
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start">
              <Link href="/dashboard/analytics">
                <TrendingUp className="me-2 h-4 w-4" />
                عرض التحليلات
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

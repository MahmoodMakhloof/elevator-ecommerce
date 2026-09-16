"use client";

import { arabicLabel } from "@/lib/i18n";
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import { Loader2, TrendingUp, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { toast } from "react-hot-toast";

export default function ReturnsAnalyticsPage() {
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        setLoading(true);
        const data = await apiClient.getReturnsAnalytics({ days: 30 });
        setAnalytics(data);
      } catch (error) {
        console.error("Error fetching analytics:", error);
        toast.error("فشل تحميل الإحصائيات");
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!analytics) return null;

  const { overview, byStatus, byTrader, commonReasons } = analytics;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">إحصائيات المرتجعات</h1>
          <p className="text-muted-foreground mt-2">تحليل شامل لطلبات المرتجعات</p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/dashboard/returns">
            <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" />
            العودة للمرتجعات
          </Link>
        </Button>
      </div>

      {/* Overview Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              إجمالي المرتجعات
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overview.totalReturns}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              قيد المراجعة
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-500">{overview.underReview}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              موافق عليها
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-500">{overview.approved}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              معدل الموافقة
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overview.approvalRate}%</div>
          </CardContent>
        </Card>
      </div>

      {/* By Status */}
      <Card>
        <CardHeader>
          <CardTitle>توزيع المرتجعات حسب الحالة</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {Object.entries(byStatus).map(([status, count]: [string, any]) => (
              <div key={arabicLabel(status)} className="flex items-center justify-between">
                <span className="text-sm">{arabicLabel(status)}</span>
                <span className="font-medium">{count}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* By Trader */}
      {byTrader && byTrader.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>المرتجعات حسب المورد</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {byTrader.slice(0, 10).map((trader: any) => (
                <div key={trader.traderId} className="flex items-center justify-between">
                  <span className="text-sm">{trader.traderName}</span>
                  <span className="font-medium">{trader.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Common Reasons */}
      {commonReasons && commonReasons.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>أسباب المرتجعات الأكثر شيوعاً</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {commonReasons.map((reason: any, index: number) => (
                <div key={index} className="flex items-center justify-between">
                  <span className="text-sm line-clamp-1">{reason.reason}</span>
                  <span className="font-medium">{reason.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}


"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowRight, DollarSign } from "lucide-react";
import { toast } from "react-hot-toast";

interface SubOrderBreakdown {
  subOrderId: string;
  orderId: string;
  orderNumber: string;
  subOrderTotal: number;
  adminMargin: number;
  depositAmount: number;
  depositShare?: number;
  status: string;
  cashReceivedAt: Date | null;
}

interface TraderBalance {
  payable: number;
  receivable: number;
  netBalance: number;
}

export default function TraderBalanceDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const traderId = params.id as string;

  const [balance, setBalance] = useState<TraderBalance | null>(null);
  const [breakdown, setBreakdown] = useState<SubOrderBreakdown[]>([]);
  const [trader, setTrader] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (traderId) {
      loadData();
    }
  }, [traderId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [balanceData, breakdownData, traderData] = await Promise.all([
        apiClient.getTraderBalanceDetails(traderId),
        apiClient.getTraderBalanceBreakdown(traderId),
        apiClient.getTrader(traderId),
      ]);

      setBalance(balanceData);
      setBreakdown(breakdownData);
      setTrader(traderData);
    } catch (error: any) {
      console.error("Error loading trader balance details:", error);
      toast.error(error?.response?.data?.message || "فشل تحميل البيانات");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const formatDate = (date: Date | null) => {
    if (!date) return "-";
    return new Date(date).toLocaleDateString("ar-EG", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!balance) {
    return (
      <div className="container mx-auto py-6">
        <Card>
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">لم يتم العثور على المورد</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.back()}
            className="flex items-center gap-2"
          >
            <ArrowRight className="h-4 w-4" />
            رجوع
          </Button>
          <h1 className="text-3xl font-bold">تفاصيل الرصيد المالي</h1>
        </div>
      </div>

      {/* Trader Info */}
      {trader && (
        <Card>
          <CardHeader>
            <CardTitle>معلومات المورد</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">اسم المورد</p>
                <p className="text-lg font-semibold">
                  {trader.companyName || trader.user?.name || "غير محدد"}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">البريد الإلكتروني</p>
                <p className="text-lg">{trader.user?.email || "-"}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Balance Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">مستحقات (ليه)</CardTitle>
            <DollarSign className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {formatCurrency(balance.payable)}
            </div>
            <p className="text-xs text-muted-foreground">ما يجب على المنصة للمورد</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">مستحقات (عليه)</CardTitle>
            <DollarSign className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {formatCurrency(balance.receivable)}
            </div>
            <p className="text-xs text-muted-foreground">ما يجب على المورد للمنصة</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">الرصيد الصافي</CardTitle>
            <DollarSign className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold ${
                balance.netBalance >= 0 ? "text-green-600" : "text-red-600"
              }`}
            >
              {formatCurrency(balance.netBalance)}
            </div>
            <p className="text-xs text-muted-foreground">
              {balance.netBalance >= 0 ? "لصالح المورد" : "لصالح المنصة"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* SubOrders Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>تفاصيل SubOrders</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="text-right p-3 font-semibold">رقم الطلب</th>
                  <th className="text-right p-3 font-semibold">إجمالي SubOrder</th>
                  <th className="text-right p-3 font-semibold">العربون الموزع (ليه)</th>
                  <th className="text-right p-3 font-semibold">عمولة المنصة</th>
                  <th className="text-right p-3 font-semibold">تاريخ الاستلام</th>
                  <th className="text-right p-3 font-semibold">الحالة</th>
                  <th className="text-right p-3 font-semibold">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {breakdown.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center p-8 text-muted-foreground">
                      لا توجد SubOrders مكتملة
                    </td>
                  </tr>
                ) : (
                  breakdown.map((item) => (
                    <tr key={item.subOrderId} className="border-b hover:bg-muted/50">
                      <td className="p-3">{item.orderNumber}</td>
                      <td className="p-3">{formatCurrency(item.subOrderTotal)}</td>
                      <td className="p-3">
                        {(item.depositShare ?? item.depositAmount) > 0 ? (
                          <Badge variant="outline" className="bg-green-50 text-green-700">
                            {formatCurrency(item.depositShare ?? item.depositAmount)}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className="bg-red-50 text-red-700">
                          {formatCurrency(item.adminMargin)}
                        </Badge>
                      </td>
                      <td className="p-3">{formatDate(item.cashReceivedAt)}</td>
                      <td className="p-3">
                        <Badge variant="outline">{item.status}</Badge>
                      </td>
                      <td className="p-3">
                        <Link href={`/dashboard/orders/${item.orderId}`}>
                          <Button variant="outline" size="sm">
                            عرض الطلب
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


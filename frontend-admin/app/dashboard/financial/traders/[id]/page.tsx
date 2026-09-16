"use client";

import { arabicLabel } from "@/lib/i18n";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowRight, DollarSign, Package, FileText } from "lucide-react";
import { toast } from "react-hot-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface SubOrderItem {
  id: string;
  type: "SUBORDER";
  orderId: string;
  orderNumber: string;
  total: number;
  commission: number;
  status: string;
  deliveredAt: Date | null;
}

interface ProjectOrderItem {
  id: string;
  type: "PROJECT_ORDER";
  orderNumber: string;
  total: number;
  commission: number;
  status: string;
  deliveredAt: Date | null;
}

interface BreakdownData {
  subOrders: SubOrderItem[];
  projectOrders: ProjectOrderItem[];
  summary: {
    totalSubOrders: number;
    totalProjectOrders: number;
    totalCommission: number;
    subOrdersCommission: number;
    projectOrdersCommission: number;
  };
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
  const [breakdown, setBreakdown] = useState<BreakdownData | null>(null);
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
        apiClient.getTraderBalanceBreakdownUnified(traderId),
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
      minimumFractionDigits: 0, maximumFractionDigits: 0,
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

  if (!balance || !breakdown) {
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
            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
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
              {formatCurrency(breakdown.summary.totalCommission)}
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

      {/* Commission Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">عدد الطلبات الفرعية</CardTitle>
            <Package className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{breakdown.summary.totalSubOrders}</div>
            <p className="text-xs text-muted-foreground">
              عمولة: {formatCurrency(breakdown.summary.subOrdersCommission)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">عدد طلبات المشاريع</CardTitle>
            <FileText className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{breakdown.summary.totalProjectOrders}</div>
            <p className="text-xs text-muted-foreground">
              عمولة: {formatCurrency(breakdown.summary.projectOrdersCommission)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي العمولة</CardTitle>
            <DollarSign className="h-4 w-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {formatCurrency(breakdown.summary.totalCommission)}
            </div>
            <p className="text-xs text-muted-foreground">من جميع الطلبات</p>
          </CardContent>
        </Card>
      </div>

      {/* Orders Breakdown with Tabs */}
      <Card>
        <CardHeader>
          <CardTitle>تفاصيل الطلبات والعمولات</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="all" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="all">
                الكل ({breakdown.summary.totalSubOrders + breakdown.summary.totalProjectOrders})
              </TabsTrigger>
              <TabsTrigger value="suborders">
                الطلبات الفرعية ({breakdown.summary.totalSubOrders})
              </TabsTrigger>
              <TabsTrigger value="projectorders">
                طلبات المشاريع ({breakdown.summary.totalProjectOrders})
              </TabsTrigger>
            </TabsList>

            {/* All Orders Tab */}
            <TabsContent value="all">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b">
                      <th className="text-end p-3 font-semibold">النوع</th>
                      <th className="text-end p-3 font-semibold">رقم الطلب</th>
                      <th className="text-end p-3 font-semibold">الإجمالي</th>
                      <th className="text-end p-3 font-semibold">عمولة المنصة</th>
                      <th className="text-end p-3 font-semibold">تاريخ التسليم</th>
                      <th className="text-end p-3 font-semibold">الحالة</th>
                      <th className="text-end p-3 font-semibold">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...breakdown.subOrders, ...breakdown.projectOrders]
                      .sort((a, b) => {
                        const dateA = a.deliveredAt ? new Date(a.deliveredAt).getTime() : 0;
                        const dateB = b.deliveredAt ? new Date(b.deliveredAt).getTime() : 0;
                        return dateB - dateA;
                      })
                      .map((item) => (
                        <tr key={item.id} className="border-b hover:bg-muted/50">
                          <td className="p-3">
                            <Badge
                              variant="outline"
                              className={
                                item.type === "SUBORDER"
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-purple-50 text-purple-700"
                              }
                            >
                              {item.type === "SUBORDER" ? "الطلب الفرعي" : "طلب مشروع"}
                            </Badge>
                          </td>
                          <td className="p-3">{item.orderNumber}</td>
                          <td className="p-3">{formatCurrency(item.total)}</td>
                          <td className="p-3">
                            <Badge variant="outline" className="bg-red-50 text-red-700">
                              {formatCurrency(item.commission)}
                            </Badge>
                          </td>
                          <td className="p-3">{formatDate(item.deliveredAt)}</td>
                          <td className="p-3">
                            <Badge variant="outline">{arabicLabel(item.status)}</Badge>
                          </td>
                          <td className="p-3">
                            {item.type === "SUBORDER" ? (
                              <Link href={`/dashboard/orders/${(item as SubOrderItem).orderId}`}>
                                <Button variant="outline" size="sm">
                                  عرض الطلب
                                </Button>
                              </Link>
                            ) : (
                              <Link href={`/dashboard/projects/orders/${item.id}`}>
                                <Button variant="outline" size="sm">
                                  عرض الطلب
                                </Button>
                              </Link>
                            )}
                          </td>
                        </tr>
                      ))}
                    {breakdown.subOrders.length === 0 && breakdown.projectOrders.length === 0 && (
                      <tr>
                        <td colSpan={7} className="text-center p-8 text-muted-foreground">
                          لا توجد طلبات مكتملة
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            {/* SubOrders Tab */}
            <TabsContent value="suborders">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b">
                      <th className="text-end p-3 font-semibold">رقم الطلب</th>
                      <th className="text-end p-3 font-semibold">الإجمالي</th>
                      <th className="text-end p-3 font-semibold">عمولة المنصة</th>
                      <th className="text-end p-3 font-semibold">تاريخ التسليم</th>
                      <th className="text-end p-3 font-semibold">الحالة</th>
                      <th className="text-end p-3 font-semibold">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {breakdown.subOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center p-8 text-muted-foreground">
                          لا توجد طلبات فرعية مكتملة
                        </td>
                      </tr>
                    ) : (
                      breakdown.subOrders.map((item) => (
                        <tr key={item.id} className="border-b hover:bg-muted/50">
                          <td className="p-3">{item.orderNumber}</td>
                          <td className="p-3">{formatCurrency(item.total)}</td>
                          <td className="p-3">
                            <Badge variant="outline" className="bg-red-50 text-red-700">
                              {formatCurrency(item.commission)}
                            </Badge>
                          </td>
                          <td className="p-3">{formatDate(item.deliveredAt)}</td>
                          <td className="p-3">
                            <Badge variant="outline">{arabicLabel(item.status)}</Badge>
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
            </TabsContent>

            {/* ProjectOrders Tab */}
            <TabsContent value="projectorders">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b">
                      <th className="text-end p-3 font-semibold">رقم الطلب</th>
                      <th className="text-end p-3 font-semibold">الإجمالي</th>
                      <th className="text-end p-3 font-semibold">عمولة المنصة</th>
                      <th className="text-end p-3 font-semibold">تاريخ التسليم</th>
                      <th className="text-end p-3 font-semibold">الحالة</th>
                      <th className="text-end p-3 font-semibold">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {breakdown.projectOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center p-8 text-muted-foreground">
                          لا توجد طلبات مشاريع مكتملة
                        </td>
                      </tr>
                    ) : (
                      breakdown.projectOrders.map((item) => (
                        <tr key={item.id} className="border-b hover:bg-muted/50">
                          <td className="p-3">{item.orderNumber}</td>
                          <td className="p-3">{formatCurrency(item.total)}</td>
                          <td className="p-3">
                            <Badge variant="outline" className="bg-red-50 text-red-700">
                              {formatCurrency(item.commission)}
                            </Badge>
                          </td>
                          <td className="p-3">{formatDate(item.deliveredAt)}</td>
                          <td className="p-3">
                            <Badge variant="outline">{arabicLabel(item.status)}</Badge>
                          </td>
                          <td className="p-3">
                            <Link href={`/dashboard/projects/orders/${item.id}`}>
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
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}


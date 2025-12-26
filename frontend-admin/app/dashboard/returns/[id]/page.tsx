"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Loader2, ArrowLeft, PackageX, User, Calendar, CheckCircle, XCircle } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";

const statusColors: Record<string, string> = {
  REQUESTED: "bg-orange-500",
  UNDER_REVIEW: "bg-blue-500",
  APPROVED: "bg-green-500",
  REJECTED: "bg-red-500",
  PROCESSING: "bg-purple-500",
  COMPLETED: "bg-green-600",
  CANCELLED: "bg-gray-500",
};

const statusLabels: Record<string, string> = {
  REQUESTED: "مطلوب",
  UNDER_REVIEW: "قيد المراجعة",
  APPROVED: "موافق عليه",
  REJECTED: "مرفوض",
  PROCESSING: "قيد المعالجة",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغي",
};

export default function ReturnDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const [returnRequest, setReturnRequest] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchReturn = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getReturn(params.id as string);
      setReturnRequest(data);
    } catch (error) {
      console.error("Error fetching return:", error);
      toast.error("فشل تحميل المرتجع");
      router.push("/dashboard/returns");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReturn();
  }, [params.id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!returnRequest) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">تفاصيل المرتجع</h1>
          <p className="text-muted-foreground mt-2">{returnRequest.returnNumber}</p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/dashboard/returns">
            <ArrowLeft className="mr-2 h-4 w-4" />
            العودة للمرتجعات
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>حالة المرتجع</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Badge className={statusColors[returnRequest.status]}>
              {statusLabels[returnRequest.status] || returnRequest.status}
            </Badge>
            <div className="space-y-2 text-sm">
              <p>
                <span className="text-muted-foreground">تاريخ الطلب:</span>{" "}
                {formatDate(returnRequest.requestedAt)}
              </p>
              {returnRequest.reviewedAt && (
                <p>
                  <span className="text-muted-foreground">تاريخ المراجعة:</span>{" "}
                  {formatDate(returnRequest.reviewedAt)}
                </p>
              )}
              {returnRequest.completedAt && (
                <p>
                  <span className="text-muted-foreground">تاريخ الإكمال:</span>{" "}
                  {formatDate(returnRequest.completedAt)}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>معلومات العميل</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="font-medium">{returnRequest.user?.name || "عميل"}</p>
                <p className="text-muted-foreground">{returnRequest.user?.email}</p>
                <p className="text-muted-foreground">{returnRequest.user?.phone}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>معلومات المورد</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="font-medium">
              {returnRequest.trader?.user?.name || returnRequest.trader?.companyName || "غير معروف"}
            </p>
            <Link
              href={`/dashboard/traders/${returnRequest.traderId}`}
              className="text-primary hover:underline text-xs"
            >
              عرض المورد
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>معلومات الطلب</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">رقم الطلب:</span>{" "}
            <Link
              href={`/dashboard/orders/${returnRequest.orderId}`}
              className="text-primary hover:underline"
            >
              {returnRequest.order?.orderNumber || returnRequest.orderId.slice(-6)}
            </Link>
          </p>
          <p>
            <span className="text-muted-foreground">نوع المرتجع:</span>{" "}
            {returnRequest.returnType === "EXCHANGE" ? "استبدال" : "إرجاع"}
          </p>
          {returnRequest.isShippingError && (
            <Badge variant="destructive" className="mt-2">
              شحن خاطئ
            </Badge>
          )}
          {returnRequest.exchangeOrderId && (
            <p>
              <span className="text-muted-foreground">طلب الاستبدال:</span>{" "}
              <Link
                href={`/dashboard/orders/${returnRequest.exchangeOrderId}`}
                className="text-primary hover:underline"
              >
                {returnRequest.exchangeOrder?.orderNumber || returnRequest.exchangeOrderId.slice(-6)}
              </Link>
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>سبب المرتجع</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">{returnRequest.reason}</p>
        </CardContent>
      </Card>

      {returnRequest.notes && (
        <Card>
          <CardHeader>
            <CardTitle>ملاحظات المورد</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">{returnRequest.notes}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>المنتجات المراد إرجاعها</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {returnRequest.returnItems?.map((item: any) => (
              <div
                key={item.id}
                className="flex items-center justify-between border-b pb-4 last:border-0"
              >
                <div className="flex-1">
                  <p className="font-medium">
                    {item.orderItem?.item?.name || item.orderItem?.item?.nameAr || "منتج"}
                  </p>
                  <p className="text-sm text-muted-foreground">الكمية: {item.quantity}</p>
                  {item.exchangeItem && (
                    <div className="mt-2 p-2 bg-muted rounded">
                      <p className="text-xs font-medium">المنتج البديل:</p>
                      <p className="text-sm">
                        {item.exchangeItem.name || item.exchangeItem.nameAr} × {item.exchangeQuantity}
                      </p>
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium">
                    {formatCurrency(item.orderItem?.price || 0)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


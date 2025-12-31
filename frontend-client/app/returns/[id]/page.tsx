"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/lib/store/auth.store";
import { ArrowLeft, Package, CheckCircle, XCircle, Clock } from "lucide-react";

const getStatusBadge = (status: string) => {
  const statusConfig: Record<string, { label: string; className: string; icon: any }> = {
    REQUESTED: { label: "مطلوب", className: "bg-orange-500 text-white", icon: Clock },
    UNDER_REVIEW: { label: "قيد المراجعة", className: "bg-blue-500 text-white", icon: Clock },
    APPROVED: { label: "موافق عليه", className: "bg-green-500 text-white", icon: CheckCircle },
    REJECTED: { label: "مرفوض", className: "bg-red-500 text-white", icon: XCircle },
    PROCESSING: { label: "قيد المعالجة", className: "bg-purple-500 text-white", icon: Clock },
    COMPLETED: { label: "مكتمل", className: "bg-green-600 text-white", icon: CheckCircle },
    CANCELLED: { label: "ملغي", className: "bg-gray-500 text-white", icon: XCircle },
    // Aggregate statuses
    PARTIALLY_APPROVED: { label: "موافق عليه جزئياً", className: "bg-green-400 text-white", icon: CheckCircle },
    PARTIALLY_REJECTED: { label: "مرفوض جزئياً", className: "bg-red-400 text-white", icon: XCircle },
    PARTIALLY_COMPLETED: { label: "مكتمل جزئياً", className: "bg-green-500 text-white", icon: CheckCircle },
  };
  return statusConfig[status] || { label: status, className: "bg-gray-500 text-white", icon: Package };
};

export default function ReturnDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [returnRequest, setReturnRequest] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    const loadReturn = async () => {
      setLoading(true);
      try {
        const data = await apiClient.getReturn(params.id);
        setReturnRequest(data);
      } catch (error) {
        console.error("Error loading return:", error);
        router.push("/returns");
      } finally {
        setLoading(false);
      }
    };
    loadReturn();
  }, [params.id, router]);

  if (loading) {
    return <Skeleton className="h-64 rounded-3xl" />;
  }

  if (!returnRequest) return null;

  // Use aggregateStatus if available, otherwise use status
  const displayStatus = returnRequest.aggregateStatus || returnRequest.status;
  const statusBadge = getStatusBadge(displayStatus);
  const StatusIcon = statusBadge.icon;
  const isSplit = returnRequest.splitCount && returnRequest.splitCount > 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-primary">
            Return Details
          </p>
          <h1 className="text-3xl font-semibold">تفاصيل المرتجع</h1>
        </div>
        <Button variant="outline" asChild>
          <Link href="/returns">
            <ArrowLeft className="mr-2 h-4 w-4" />
            العودة للمرتجعات
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <StatusIcon className="h-5 w-5" />
              حالة المرتجع
              {isSplit && (
                <Badge variant="outline" className="ml-2 text-xs">
                  {returnRequest.splitCount} طلب فرعي
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Badge className={statusBadge.className}>
              {statusBadge.label}
            </Badge>
            <div className="space-y-2 text-sm">
              <p>
                <span className="text-muted-foreground">رقم المرتجع:</span>{" "}
                {returnRequest.returnNumber}
              </p>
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
            <CardTitle>معلومات الطلب</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">رقم الطلب:</span>{" "}
              <Link
                href={`/orders/${returnRequest.orderId}`}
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
          </CardContent>
        </Card>
      </div>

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
            <CardTitle>ملاحظات</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">{returnRequest.notes}</p>
          </CardContent>
        </Card>
      )}

      {isSplit && returnRequest.splitReturns && (
        <Card>
          <CardHeader>
            <CardTitle>تفاصيل الطلبات الفرعية</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {returnRequest.splitReturns.map((split: any, index: number) => {
                const splitStatusBadge = getStatusBadge(split.status);
                return (
                  <div
                    key={split.id}
                    className="border rounded-lg p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">طلب فرعي #{index + 1}</p>
                        <p className="text-xs text-muted-foreground">
                          رقم المرتجع: {split.returnNumber}
                        </p>
                      </div>
                      <Badge className={splitStatusBadge.className}>
                        {splitStatusBadge.label}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-medium">المنتجات:</p>
                      {split.returnItems?.map((item: any) => (
                        <div key={item.id} className="text-sm text-muted-foreground">
                          • {item.orderItem?.item?.name || item.orderItem?.item?.nameAr || "منتج"} × {item.quantity}
                        </div>
                      ))}
                    </div>
                    {split.notes && (
                      <p className="text-sm text-muted-foreground">
                        ملاحظات: {split.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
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
                  <p className="text-sm text-muted-foreground">
                    الكمية: {item.quantity}
                  </p>
                  {item.reason && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {item.reason}
                    </p>
                  )}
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


"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import {
  Loader2,
  PackageX,
  User,
  Calendar,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from "lucide-react";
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
  const [updating, setUpdating] = useState(false);
  const [notes, setNotes] = useState("");

  const fetchReturn = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getReturn(params.id as string);
      setReturnRequest(data);
      setNotes(data.notes || "");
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

  const handleUpdateStatus = async (status: string) => {
    if (!returnRequest) return;

    if (
      returnRequest.status === "COMPLETED" ||
      returnRequest.status === "CANCELLED"
    ) {
      toast.error("لا يمكن تحديث حالة المرتجع المكتمل أو الملغي");
      return;
    }

    setUpdating(true);
    try {
      await apiClient.updateReturnStatus(returnRequest.id, {
        status,
        notes: notes || undefined,
      });
      toast.success(`تم تحديث حالة المرتجع إلى ${statusLabels[status]}`);
      await fetchReturn();
    } catch (error: any) {
      console.error("Error updating return:", error);
      toast.error(error?.response?.data?.message || "فشل تحديث حالة المرتجع");
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!returnRequest) return null;

  const canUpdate =
    returnRequest.status !== "COMPLETED" &&
    returnRequest.status !== "CANCELLED";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">تفاصيل المرتجع</h1>
          <div className="flex items-center gap-2 mt-2">
            <p className="text-muted-foreground">
              {returnRequest.returnNumber}
            </p>
            {returnRequest.returnGroupId && (
              <Badge variant="outline" className="text-xs">
                جزء من طلب مقسّم
              </Badge>
            )}
          </div>
        </div>
        <Button variant="outline" asChild>
          <Link href="/dashboard/returns">
            <ArrowLeft className="mr-2 h-4 w-4" />
            العودة للمرتجعات
          </Link>
        </Button>
      </div>

      {returnRequest.returnGroupId && (
        <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm text-blue-900 dark:text-blue-100 font-medium mb-1">
                  طلب إرجاع مقسّم
                </p>
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  هذا المرتجع جزء من طلب إرجاع أكبر تم تقسيمه حسب الموردين. أنت ترى فقط الجزء المتعلق بمنتجاتك.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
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
                <p className="text-muted-foreground">
                  {returnRequest.user?.email || returnRequest.user?.phone}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 mt-4">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="font-medium">
                  {returnRequest.subOrder 
                    ? `طلب فرعي: ${returnRequest.subOrder.subOrderNumber || returnRequest.subOrder.id.slice(-6)}`
                    : `طلب: ${returnRequest.order?.orderNumber || returnRequest.orderId.slice(-6)}`}
                </p>
                <Link
                  href={returnRequest.subOrder 
                    ? `/dashboard/sub-orders/${returnRequest.subOrder.id}`
                    : `/dashboard/orders/${returnRequest.orderId}`}
                  className="text-primary hover:underline text-xs"
                >
                  {returnRequest.subOrder ? "عرض الطلب الفرعي" : "عرض الطلب"}
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>سبب المرتجع</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">{returnRequest.reason}</p>
          {returnRequest.isShippingError && (
            <Badge variant="destructive" className="mt-2">
              شحن خاطئ
            </Badge>
          )}
          <p className="text-sm text-muted-foreground mt-2">
            نوع المرتجع: {returnRequest.returnType === "EXCHANGE" ? "استبدال" : "إرجاع"}
          </p>
        </CardContent>
      </Card>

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

      {canUpdate && (
        <Card>
          <CardHeader>
            <CardTitle>إدارة المرتجع</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="notes">ملاحظات (اختياري)</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أضف ملاحظات للمرتجع..."
                className="mt-1"
                rows={3}
              />
            </div>
            {/* Only show approve/reject buttons if status is REQUESTED or UNDER_REVIEW */}
            {(returnRequest.status === "REQUESTED" || returnRequest.status === "UNDER_REVIEW") && (
              <div className="flex gap-4">
                <Button
                  onClick={() => handleUpdateStatus("APPROVED")}
                  disabled={updating}
                  className="flex-1 bg-green-600 hover:bg-green-700"
                >
                  {updating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      جاري المعالجة...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      الموافقة
                    </>
                  )}
                </Button>
                <Button
                  onClick={() => handleUpdateStatus("REJECTED")}
                  disabled={updating}
                  variant="destructive"
                  className="flex-1"
                >
                  {updating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      جاري المعالجة...
                    </>
                  ) : (
                    <>
                      <XCircle className="mr-2 h-4 w-4" />
                      الرفض
                    </>
                  )}
                </Button>
              </div>
            )}
            {returnRequest.status === "APPROVED" && (
              <Button
                onClick={() => handleUpdateStatus("PROCESSING")}
                disabled={updating}
                variant="outline"
                className="w-full"
              >
                {updating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    جاري المعالجة...
                  </>
                ) : (
                  "بدء المعالجة"
                )}
              </Button>
            )}
            {returnRequest.status === "PROCESSING" && (
              <Button
                onClick={() => handleUpdateStatus("COMPLETED")}
                disabled={updating}
                className="w-full bg-green-600 hover:bg-green-700"
              >
                {updating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    جاري المعالجة...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    إكمال المرتجع
                  </>
                )}
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}


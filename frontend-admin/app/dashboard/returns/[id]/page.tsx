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
  PARTIALLY_APPROVED: "bg-green-400",
  PARTIALLY_REJECTED: "bg-red-400",
  PARTIALLY_COMPLETED: "bg-green-500",
};

const statusLabels: Record<string, string> = {
  REQUESTED: "مطلوب",
  UNDER_REVIEW: "قيد المراجعة",
  APPROVED: "موافق عليه",
  REJECTED: "مرفوض",
  PROCESSING: "قيد المعالجة",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغي",
  PARTIALLY_APPROVED: "موافق عليه جزئياً",
  PARTIALLY_REJECTED: "مرفوض جزئياً",
  PARTIALLY_COMPLETED: "مكتمل جزئياً",
};

export default function ReturnDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const [returnRequest, setReturnRequest] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);

  // What an admin may move this return to next. Mirrors RETURN_TRANSITIONS on
  // the server (returns.service.ts) — the server re-validates, this only keeps
  // the UI from offering a move that is going to 400.
  const nextStatuses: Record<string, string[]> = {
    REQUESTED: ["UNDER_REVIEW", "APPROVED", "REJECTED", "CANCELLED"],
    UNDER_REVIEW: ["APPROVED", "REJECTED", "CANCELLED"],
    APPROVED: ["PROCESSING", "CANCELLED"],
    PROCESSING: ["COMPLETED", "CANCELLED"],
    REJECTED: [],
    COMPLETED: [],
    CANCELLED: [],
  };

  const handleUpdateStatus = async (status: string) => {
    if (
      status === "COMPLETED" &&
      !window.confirm(
        "إكمال المرتجع هو خطوة الفلوس: هيتم عكس عمولة المنصة، رجوع المخزون للمورد، ورد قيمة المرتجع لمحفظة العميل. الخطوة دي مالهاش رجوع. تأكيد؟",
      )
    ) {
      return;
    }

    try {
      setUpdating(status);
      await apiClient.updateReturnStatusAsAdmin(params.id as string, status);
      toast.success("تم تحديث حالة المرتجع");
      await fetchReturn();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || "فشل تحديث حالة المرتجع",
      );
    } finally {
      setUpdating(null);
    }
  };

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

  // Use aggregateStatus if available, otherwise use status
  const displayStatus = returnRequest.aggregateStatus || returnRequest.status;
  const isSplit = returnRequest.splitCount && returnRequest.splitCount > 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">تفاصيل المرتجع</h1>
          <p className="text-muted-foreground mt-2">{returnRequest.returnNumber}</p>
          {isSplit && (
            <Badge variant="outline" className="mt-2">
              {returnRequest.splitCount} مورد
            </Badge>
          )}
        </div>
        <Button variant="outline" asChild>
          <Link href="/dashboard/returns">
            <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" />
            العودة للمرتجعات
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>حالة المرتجع</CardTitle>
            {isSplit && (
              <p className="text-xs text-muted-foreground mt-1">
                حالة إجمالية لـ {returnRequest.splitCount} مورد
              </p>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge className={`${statusColors[displayStatus] || statusColors[returnRequest.status]} text-base px-3 py-1`}>
                {statusLabels[displayStatus] || statusLabels[returnRequest.status] || displayStatus || returnRequest.status}
              </Badge>
              {isSplit && returnRequest.status !== displayStatus && (
                <Badge variant="outline" className="text-xs">
                  الحالة الفردية: {statusLabels[returnRequest.status] || returnRequest.status}
                </Badge>
              )}
            </div>
            {(nextStatuses[returnRequest.status] ?? []).length > 0 && (
              <div className="flex flex-wrap gap-2 border-t pt-3">
                {(nextStatuses[returnRequest.status] ?? []).map((next) => (
                  <Button
                    key={next}
                    size="sm"
                    variant={next === "COMPLETED" ? "default" : "outline"}
                    disabled={updating !== null}
                    onClick={() => handleUpdateStatus(next)}
                  >
                    {updating === next && (
                      <Loader2 className="me-2 h-3 w-3 animate-spin" />
                    )}
                    {statusLabels[next] || next}
                  </Button>
                ))}
              </div>
            )}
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
            {isSplit ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <PackageX className="h-4 w-4 text-muted-foreground" />
                  <p className="font-medium">
                    طلب مقسّم على {returnRequest.splitCount} مورد
                  </p>
                </div>
                {returnRequest.splitReturns && returnRequest.splitReturns.length > 0 && (
                  <div className="space-y-2 pt-2 border-t">
                    <p className="text-xs font-semibold text-muted-foreground mb-2">الموردين:</p>
                    {returnRequest.splitReturns.map((split: any, idx: number) => (
                      <div key={split.id || idx} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-bold">
                            {idx + 1}
                          </span>
                          <span className="font-medium">
                            {split.traderName || "مورد غير معروف"}
                          </span>
                        </div>
                        <Badge 
                          variant="outline" 
                          className={`text-[10px] ${statusColors[split.status] || "bg-gray-500"}`}
                        >
                          {statusLabels[split.status] || split.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <p className="font-medium">
                  {returnRequest.trader?.user?.name || returnRequest.trader?.companyName || "غير معروف"}
                </p>
                {returnRequest.traderId && (
                  <Link
                    href={`/dashboard/traders/${returnRequest.traderId}`}
                    className="text-primary hover:underline text-xs flex items-center gap-1"
                  >
                    <User className="h-3 w-3" />
                    عرض المورد
                  </Link>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Split Returns Section - Enhanced */}
      {isSplit && returnRequest.splitReturns && returnRequest.splitReturns.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>تفاصيل الموردين ({returnRequest.splitCount} مورد)</CardTitle>
              <Badge variant="outline" className="text-sm">
                الحالة الإجمالية: {statusLabels[displayStatus] || displayStatus}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {returnRequest.splitReturns.map((split: any, idx: number) => (
                <div
                  key={split.id || idx}
                  className="border rounded-lg p-5 space-y-4 bg-card"
                >
                  {/* Header with Trader Info and Status */}
                  <div className="flex items-start justify-between border-b pb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10 text-primary font-bold">
                          {idx + 1}
                        </div>
                        <div>
                          <p className="font-semibold text-lg">
                            {split.traderName || split.trader?.user?.name || split.trader?.companyName || `مورد ${idx + 1}`}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            رقم المرتجع: <span className="font-mono">{split.returnNumber}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <Badge className={statusColors[split.status] || "bg-gray-500"} variant="default">
                        {statusLabels[split.status] || split.status}
                      </Badge>
                      {split.traderId && (
                        <Link
                          href={`/dashboard/traders/${split.traderId}`}
                          className="text-primary hover:underline text-xs flex items-center gap-1"
                        >
                          <User className="h-3 w-3" />
                          عرض المورد
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Products for this trader */}
                  {split.returnItems && split.returnItems.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-muted-foreground mb-2">المنتجات المراد إرجاعها:</p>
                      <div className="space-y-2">
                        {split.returnItems.map((item: any) => (
                          <div 
                            key={item.id} 
                            className="flex items-center justify-between text-sm bg-muted/50 p-3 rounded-lg border"
                          >
                            <div className="flex-1">
                              <p className="font-medium">
                                {item.orderItem?.item?.name || item.orderItem?.item?.nameAr || "منتج"}
                              </p>
                              <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                                <span>الكمية: {item.quantity}</span>
                                {item.reason && (
                                  <span className="text-xs">• السبب: {item.reason}</span>
                                )}
                              </div>
                              {/* Exchange item if exists */}
                              {item.exchangeItem && (
                                <div className="mt-2 p-2 bg-primary/5 rounded border-e-2 border-primary">
                                  <p className="text-xs font-medium text-primary mb-1">المنتج البديل:</p>
                                  <p className="text-sm">
                                    {item.exchangeItem.name || item.exchangeItem.nameAr} × {item.exchangeQuantity || 1}
                                  </p>
                                </div>
                              )}
                            </div>
                            <div className="text-end ms-4">
                              <p className="font-semibold">
                                {formatCurrency(item.orderItem?.price || 0)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                المجموع: {formatCurrency((item.orderItem?.price || 0) * item.quantity)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Trader notes */}
                  {split.notes && (
                    <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-800">
                      <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-1">ملاحظات المورد:</p>
                      <p className="text-sm text-blue-900 dark:text-blue-200">{split.notes}</p>
                    </div>
                  )}

                  {/* Timestamps - Enhanced */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t">
                    {split.requestedAt && (
                      <div className="text-xs">
                        <p className="text-muted-foreground">تاريخ الطلب:</p>
                        <p className="font-medium">{formatDate(split.requestedAt)}</p>
                      </div>
                    )}
                    {split.reviewedAt && (
                      <div className="text-xs">
                        <p className="text-muted-foreground">تاريخ المراجعة:</p>
                        <p className="font-medium">{formatDate(split.reviewedAt)}</p>
                      </div>
                    )}
                    {split.approvedAt && (
                      <div className="text-xs">
                        <p className="text-muted-foreground flex items-center gap-1">
                          <CheckCircle className="h-3 w-3 text-green-500" />
                          موافق عليه:
                        </p>
                        <p className="font-medium">{formatDate(split.approvedAt)}</p>
                      </div>
                    )}
                    {split.completedAt && (
                      <div className="text-xs">
                        <p className="text-muted-foreground flex items-center gap-1">
                          <CheckCircle className="h-3 w-3 text-green-600" />
                          مكتمل:
                        </p>
                        <p className="font-medium">{formatDate(split.completedAt)}</p>
                      </div>
                    )}
                    {split.rejectedAt && (
                      <div className="text-xs">
                        <p className="text-muted-foreground flex items-center gap-1">
                          <XCircle className="h-3 w-3 text-red-500" />
                          مرفوض:
                        </p>
                        <p className="font-medium">{formatDate(split.rejectedAt)}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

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
          {isSplit && (
            <p className="text-xs text-muted-foreground mt-1">
              ملاحظة: المنتجات موزعة على {returnRequest.splitCount} مورد. راجع قسم "تفاصيل الموردين" أدناه للتفاصيل الكاملة.
            </p>
          )}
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
                <div className="text-end">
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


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
import { useI18n } from "@/lib/i18n";

const statusColors: Record<string, string> = {
  REQUESTED: "bg-orange-500",
  UNDER_REVIEW: "bg-blue-500",
  APPROVED: "bg-green-500",
  REJECTED: "bg-red-500",
  PROCESSING: "bg-purple-500",
  COMPLETED: "bg-green-600",
  CANCELLED: "bg-gray-500",
};

export default function ReturnDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { t, locale } = useI18n();
  const [returnRequest, setReturnRequest] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [notes, setNotes] = useState("");

  const getStatusLabel = (status: string) => {
    const statusMap: Record<string, string> = {
      'REQUESTED': t.returns.status.pending,
      'UNDER_REVIEW': t.returns.status.pending,
      'APPROVED': t.returns.status.approved,
      'REJECTED': t.returns.status.rejected,
      'PROCESSING': t.returns.status.received,
      'COMPLETED': t.returns.status.refunded,
      'CANCELLED': t.common.cancel,
    };
    return statusMap[status] || status;
  };

  const fetchReturn = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getReturn(params.id as string);
      setReturnRequest(data);
      setNotes(data.notes || "");
    } catch (error) {
      console.error("Error fetching return:", error);
      toast.error(t.returns.loadError || t.common.error);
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
      toast.error(t.returns.cannotUpdate);
      return;
    }

    setUpdating(true);
    try {
      await apiClient.updateReturnStatus(returnRequest.id, {
        status,
        notes: notes || undefined,
      });
      toast.success(t.returns.statusUpdated.replace('{status}', getStatusLabel(status)));
      await fetchReturn();
    } catch (error: any) {
      console.error("Error updating return:", error);
      toast.error(error?.response?.data?.message || t.returns.updateError);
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
          <h1 className="text-3xl font-bold tracking-tight">{t.returns.returnDetails}</h1>
          <div className="flex items-center gap-2 mt-2">
            <p className="text-muted-foreground">
              {returnRequest.returnNumber}
            </p>
            {returnRequest.returnGroupId && (
              <Badge variant="outline" className="text-xs">
                {t.returns.splitOrder}
              </Badge>
            )}
          </div>
        </div>
        <Button variant="outline" asChild>
          <Link href="/dashboard/returns">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t.returns.backToReturns}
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
                  {t.returns.splitOrderTitle}
                </p>
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  {t.returns.splitOrderInfo}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.returns.returnStatus}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Badge className={statusColors[returnRequest.status]}>
              {getStatusLabel(returnRequest.status)}
            </Badge>
            <div className="space-y-2 text-sm">
              <p>
                <span className="text-muted-foreground">{t.returns.requestedAt}:</span>{" "}
                {formatDate(returnRequest.requestedAt)}
              </p>
              {returnRequest.reviewedAt && (
                <p>
                  <span className="text-muted-foreground">{t.returns.reviewedAt}:</span>{" "}
                  {formatDate(returnRequest.reviewedAt)}
                </p>
              )}
              {returnRequest.completedAt && (
                <p>
                  <span className="text-muted-foreground">{t.returns.completedAt}:</span>{" "}
                  {formatDate(returnRequest.completedAt)}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.returns.customerInfo}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="font-medium">{returnRequest.user?.name || (locale === 'ar' ? 'عميل' : 'Customer')}</p>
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
                    ? `${t.orders.subOrder || (locale === 'ar' ? 'طلب فرعي' : 'Sub Order')}: ${returnRequest.subOrder.subOrderNumber || returnRequest.subOrder.id.slice(-6)}`
                    : `${t.orders.order || (locale === 'ar' ? 'طلب' : 'Order')}: ${returnRequest.order?.orderNumber || returnRequest.orderId.slice(-6)}`}
                </p>
                <Link
                  href={returnRequest.subOrder 
                    ? `/dashboard/sub-orders/${returnRequest.subOrder.id}`
                    : `/dashboard/orders/${returnRequest.orderId}`}
                  className="text-primary hover:underline text-xs"
                >
                  {returnRequest.subOrder ? t.returns.viewSubOrder : t.returns.viewOrder}
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.returns.returnReason}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">{returnRequest.reason}</p>
          {returnRequest.isShippingError && (
            <Badge variant="destructive" className="mt-2">
              {t.returns.shippingError}
            </Badge>
          )}
          <p className="text-sm text-muted-foreground mt-2">
            {t.returns.returnType}: {returnRequest.returnType === "EXCHANGE" ? t.returns.exchange : t.returns.return}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.returns.returnItems}</CardTitle>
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
                    {locale === 'ar' && item.orderItem?.item?.nameAr 
                      ? item.orderItem.item.nameAr 
                      : item.orderItem?.item?.name || (locale === 'ar' ? 'منتج' : 'Product')}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t.returns.quantity}: {item.quantity}
                  </p>
                  {item.reason && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {item.reason}
                    </p>
                  )}
                  {item.exchangeItem && (
                    <div className="mt-2 p-2 bg-muted rounded">
                      <p className="text-xs font-medium">{t.returns.exchangeItem}:</p>
                      <p className="text-sm">
                        {locale === 'ar' && item.exchangeItem.nameAr 
                          ? item.exchangeItem.nameAr 
                          : item.exchangeItem.name} × {item.exchangeQuantity}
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
            <CardTitle>{t.returns.manageReturn}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="notes">{t.returns.notes}</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.returns.addNotes}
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
                      {t.returns.processing}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      {t.returns.approve}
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
                      {t.returns.processing}
                    </>
                  ) : (
                    <>
                      <XCircle className="mr-2 h-4 w-4" />
                      {t.returns.reject}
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
                    {t.returns.processing}
                  </>
                ) : (
                  t.returns.startProcessing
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
                    {t.returns.processing}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    {t.returns.completeReturn}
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
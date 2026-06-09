"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/PageContainer";
import { useI18n } from "@/lib/i18n";
import {
  ChevronRight,
  Package,
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Boxes,
  RotateCcw,
} from "lucide-react";

type StatusVariant = NonNullable<BadgeProps["variant"]>;

const statusMeta = (status: string) => {
  switch (status?.toUpperCase()) {
    case "APPROVED":
    case "COMPLETED":
    case "PARTIALLY_APPROVED":
    case "PARTIALLY_COMPLETED":
      return { variant: "success" as StatusVariant, icon: CheckCircle2 };
    case "UNDER_REVIEW":
    case "PROCESSING":
      return { variant: "warning" as StatusVariant, icon: Clock };
    case "REQUESTED":
      return { variant: "info" as StatusVariant, icon: Clock };
    case "REJECTED":
    case "CANCELLED":
    case "PARTIALLY_REJECTED":
      return { variant: "destructive" as StatusVariant, icon: XCircle };
    default:
      return { variant: "info" as StatusVariant, icon: Package };
  }
};

const statusLabel = (status: string, locale: string) => {
  const ar: Record<string, string> = {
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
  const en: Record<string, string> = {
    REQUESTED: "Requested",
    UNDER_REVIEW: "Under review",
    APPROVED: "Approved",
    REJECTED: "Rejected",
    PROCESSING: "Processing",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    PARTIALLY_APPROVED: "Partially approved",
    PARTIALLY_REJECTED: "Partially rejected",
    PARTIALLY_COMPLETED: "Partially completed",
  };
  const map = locale === "ar" ? ar : en;
  return map[status?.toUpperCase()] || status;
};

export default function ReturnDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { locale } = useI18n();
  const [returnRequest, setReturnRequest] = useState<any>(null);
  const [loading, setLoading] = useState(true);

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
    return (
      <PageContainer>
        <div className="space-y-6">
          <Skeleton className="h-8 w-56" />
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-56 rounded-xl" />
            <Skeleton className="h-56 rounded-xl" />
          </div>
          <Skeleton className="h-40 rounded-xl" />
        </div>
      </PageContainer>
    );
  }

  if (!returnRequest) return null;

  const displayStatus = returnRequest.aggregateStatus || returnRequest.status;
  const meta = statusMeta(displayStatus);
  const StatusIcon = meta.icon;
  const isSplit = returnRequest.splitCount && returnRequest.splitCount > 1;

  const timeline = [
    {
      label: locale === "ar" ? "تاريخ الطلب" : "Requested",
      date: returnRequest.requestedAt,
    },
    {
      label: locale === "ar" ? "تاريخ المراجعة" : "Reviewed",
      date: returnRequest.reviewedAt,
    },
    {
      label: locale === "ar" ? "تاريخ الإكمال" : "Completed",
      date: returnRequest.completedAt,
    },
  ].filter((s) => s.date);

  return (
    <PageContainer>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="space-y-6"
      >
        {/* Header */}
        <div className="space-y-4">
          <Link
            href="/returns"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronRight className="size-4 ltr:rotate-180 rtl:rotate-0" />
            {locale === "ar" ? "العودة للمرتجعات" : "Back to returns"}
          </Link>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {locale === "ar" ? "مرتجع" : "Return"} #{returnRequest.returnNumber}
              </h1>
              <Badge variant={meta.variant}>
                <StatusIcon className="size-3" />
                {statusLabel(displayStatus, locale)}
              </Badge>
              {isSplit && (
                <Badge variant="outline" className="text-xs">
                  {returnRequest.splitCount}{" "}
                  {locale === "ar" ? "طلب فرعي" : "sub-requests"}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Info cards */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Status & timeline */}
          <Card>
            <CardHeader className="flex flex-row items-center gap-2 space-y-0">
              <StatusIcon className="size-5 text-muted-foreground" />
              <CardTitle>{locale === "ar" ? "حالة المرتجع" : "Return status"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {timeline.length > 0 ? (
                <ol className="relative space-y-4">
                  {timeline.map((step, idx) => (
                    <li key={step.label} className="flex items-start gap-3">
                      <div className="flex flex-col items-center">
                        <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <CheckCircle2 className="size-3.5" />
                        </span>
                        {idx < timeline.length - 1 && (
                          <span className="mt-1 h-6 w-px bg-border" />
                        )}
                      </div>
                      <div className="-mt-0.5">
                        <p className="text-sm font-medium">{step.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(step.date)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {locale === "ar" ? "لا توجد تحديثات بعد" : "No updates yet"}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Order info */}
          <Card>
            <CardHeader className="flex flex-row items-center gap-2 space-y-0">
              <MapPin className="size-5 text-muted-foreground" />
              <CardTitle>{locale === "ar" ? "معلومات الطلب" : "Order details"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {locale === "ar" ? "رقم الطلب" : "Order number"}
                </span>
                <Link
                  href={`/orders/${returnRequest.orderId}`}
                  className="font-medium text-primary hover:underline"
                >
                  {returnRequest.order?.orderNumber ||
                    `#${String(returnRequest.orderId).slice(-6).toUpperCase()}`}
                </Link>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {locale === "ar" ? "نوع المرتجع" : "Return type"}
                </span>
                <span className="font-medium">
                  {returnRequest.returnType === "EXCHANGE"
                    ? locale === "ar"
                      ? "استبدال"
                      : "Exchange"
                    : locale === "ar"
                      ? "إرجاع"
                      : "Return"}
                </span>
              </div>
              {returnRequest.isShippingError && (
                <Badge variant="destructive">
                  {locale === "ar" ? "شحن خاطئ" : "Shipping error"}
                </Badge>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Reason */}
        <Card>
          <CardHeader>
            <CardTitle>{locale === "ar" ? "سبب المرتجع" : "Reason"}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {returnRequest.reason}
            </p>
          </CardContent>
        </Card>

        {/* Notes */}
        {returnRequest.notes && (
          <Card>
            <CardHeader>
              <CardTitle>{locale === "ar" ? "ملاحظات" : "Notes"}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {returnRequest.notes}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Split returns */}
        {isSplit && returnRequest.splitReturns && (
          <Card>
            <CardHeader className="flex flex-row items-center gap-2 space-y-0">
              <Boxes className="size-5 text-muted-foreground" />
              <CardTitle>
                {locale === "ar" ? "تفاصيل الطلبات الفرعية" : "Sub-request details"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {returnRequest.splitReturns.map((split: any, index: number) => {
                const splitMeta = statusMeta(split.status);
                return (
                  <div key={split.id} className="space-y-3 rounded-lg border border-border p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium">
                          {locale === "ar" ? "طلب فرعي" : "Sub-request"} #{index + 1}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {locale === "ar" ? "رقم المرتجع: " : "Return number: "}
                          {split.returnNumber}
                        </p>
                      </div>
                      <Badge variant={splitMeta.variant}>
                        {statusLabel(split.status, locale)}
                      </Badge>
                    </div>
                    <div className="space-y-1.5 border-t border-border pt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {locale === "ar" ? "المنتجات" : "Products"}
                      </p>
                      {split.returnItems?.map((item: any) => (
                        <p key={item.id} className="text-sm text-muted-foreground">
                          •{" "}
                          {item.orderItem?.item?.name ||
                            item.orderItem?.item?.nameAr ||
                            (locale === "ar" ? "منتج" : "Item")}{" "}
                          × {item.quantity}
                        </p>
                      ))}
                    </div>
                    {split.notes && (
                      <p className="text-sm text-muted-foreground">
                        {locale === "ar" ? "ملاحظات: " : "Notes: "}
                        {split.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Return items */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-2 space-y-0">
            <RotateCcw className="size-5 text-muted-foreground" />
            <CardTitle>
              {locale === "ar" ? "المنتجات المراد إرجاعها" : "Items to return"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {returnRequest.returnItems?.map((item: any) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-4 rounded-lg border border-border bg-surface/50 p-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <Package className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium">
                      {item.orderItem?.item?.name ||
                        item.orderItem?.item?.nameAr ||
                        (locale === "ar" ? "منتج" : "Item")}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {locale === "ar" ? "الكمية: " : "Quantity: "}
                      {item.quantity}
                    </p>
                    {item.reason && (
                      <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>
                    )}
                    {item.exchangeItem && (
                      <div className="mt-2 rounded-md bg-accent/50 p-2">
                        <p className="text-xs font-medium">
                          {locale === "ar" ? "المنتج البديل:" : "Replacement:"}
                        </p>
                        <p className="text-sm">
                          {item.exchangeItem.name || item.exchangeItem.nameAr} ×{" "}
                          {item.exchangeQuantity}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums">
                  {formatCurrency(item.orderItem?.price || 0)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </motion.div>
    </PageContainer>
  );
}

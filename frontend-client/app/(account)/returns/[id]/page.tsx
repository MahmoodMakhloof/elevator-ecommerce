"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState } from "@/components/ui/error-state";
import { formatCurrency, formatDate, cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import {
  ArrowRight,
  ChevronRight,
  Package,
  CheckCircle2,
  XCircle,
  Clock,
  Hash,
  Boxes,
  RotateCcw,
  Repeat,
  FileText,
  StickyNote,
  Truck,
  Wallet,
} from "lucide-react";

// Status colours come from lib/status (via StatusBadge); this page keeps only
// its own wording for each status.

/** How the customer actually received the money back (set by admin on completion). */
const refundMethodLabel = (method: string | null | undefined, locale: string) => {
  const ar: Record<string, string> = {
    WALLET: "رصيد في محفظتك على المنصة",
    BANK_TRANSFER: "تحويل بنكي",
    INSTAPAY: "إنستاباي",
    CASH: "نقدًا",
  };
  const en: Record<string, string> = {
    WALLET: "Credited to your Montra wallet",
    BANK_TRANSFER: "Bank transfer",
    INSTAPAY: "InstaPay",
    CASH: "Cash",
  };
  if (!method) return locale === "ar" ? "لم تُحدد بعد" : "Not set yet";
  return (locale === "ar" ? ar : en)[method] || method;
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
  const [cancelling, setCancelling] = useState(false);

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

  useEffect(() => {
    loadReturn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id, router]);

  if (loading) {
    return (
      <PageContainer>
        <div className="space-y-6">
          <Skeleton className="h-4 w-40" />
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <Skeleton className="h-28 rounded-md" />
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-44 rounded-md" />
            <Skeleton className="h-44 rounded-md" />
          </div>
          <Skeleton className="h-40 rounded-md" />
        </div>
      </PageContainer>
    );
  }

  // A failed load still redirects to /returns (loadReturn, unchanged); this is
  // what shows while that navigation happens, with a retry in case it doesn't.
  if (!returnRequest) {
    return (
      <PageContainer>
        <ErrorState
          title={locale === "ar" ? "تعذّر تحميل المرتجع" : "We couldn't load this return"}
          description={
            locale === "ar"
              ? "حصلت مشكلة وإحنا بنجيب تفاصيل المرتجع. حاول تاني."
              : "Something went wrong while loading the return details. Please try again."
          }
          onRetry={loadReturn}
        />
      </PageContainer>
    );
  }

  const displayStatus = returnRequest.aggregateStatus || returnRequest.status;
  const isSplit = returnRequest.splitCount && returnRequest.splitCount > 1;
  const isExchange = returnRequest.returnType === "EXCHANGE";
  const isRejected = ["REJECTED", "CANCELLED", "PARTIALLY_REJECTED"].includes(
    String(displayStatus).toUpperCase()
  );

  // State model: requested -> reviewed -> completed (or rejected branch)
  const upperStatus = String(displayStatus).toUpperCase();
  const reviewed =
    !!returnRequest.reviewedAt ||
    [
      "APPROVED",
      "REJECTED",
      "PROCESSING",
      "COMPLETED",
      "PARTIALLY_APPROVED",
      "PARTIALLY_REJECTED",
      "PARTIALLY_COMPLETED",
    ].includes(upperStatus);
  const completed =
    !!returnRequest.completedAt ||
    ["COMPLETED", "PARTIALLY_COMPLETED"].includes(upperStatus);

  const steps = [
    {
      key: "requested",
      label: locale === "ar" ? "تم الطلب" : "Requested",
      date: returnRequest.requestedAt,
      done: true,
      current: !reviewed,
      icon: RotateCcw,
    },
    {
      key: "reviewed",
      label: isRejected
        ? locale === "ar"
          ? "تمت المراجعة"
          : "Reviewed"
        : locale === "ar"
          ? "تمت الموافقة"
          : "Approved",
      date: returnRequest.reviewedAt,
      done: reviewed,
      current: reviewed && !completed,
      icon: isRejected ? XCircle : CheckCircle2,
      rejected: isRejected && reviewed,
    },
    {
      key: "completed",
      label: isExchange
        ? locale === "ar"
          ? "تم الاستبدال"
          : "Exchanged"
        : locale === "ar"
          ? "تم رد المبلغ"
          : "Refunded",
      date: returnRequest.completedAt,
      done: completed,
      current: completed,
      icon: isExchange ? Repeat : CheckCircle2,
    },
  ];

  return (
    <PageContainer>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="space-y-6"
      >
        <PageHeader
          size="detail"
          className="mb-0 md:mb-0"
          breadcrumb={
            <Link
              href="/returns"
              className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowRight className="size-4 ltr:rotate-180" />
              {locale === "ar" ? "العودة للمرتجعات" : "Back to returns"}
            </Link>
          }
          title={
            <span className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground"
              >
                {isExchange ? (
                  <Repeat className="size-5" />
                ) : (
                  <RotateCcw className="size-5" />
                )}
              </span>
              <span>
                {locale === "ar" ? "مرتجع" : "Return"}{" "}
                <span className="tabular-nums">#{returnRequest.returnNumber}</span>
              </span>
            </span>
          }
          meta={
            <>
              <StatusBadge status={displayStatus} label={statusLabel(displayStatus, locale)} />
              {isSplit && (
                <Badge variant="secondary">
                  <Boxes className="size-3" />
                  {returnRequest.splitCount}{" "}
                  {locale === "ar" ? "طلب فرعي" : "sub-requests"}
                </Badge>
              )}
            </>
          }
          description={
            <span className="text-small">
              {locale === "ar" ? "تاريخ الطلب" : "Requested"}{" "}
              <span className="text-foreground">{formatDate(returnRequest.requestedAt, locale)}</span>
            </span>
          }
          actions={
            /*
              Withdrawing the request. Only offered while nobody has acted on it —
              the server refuses once the supplier is processing it, since work has
              already been done by then.
            */
            ["REQUESTED", "UNDER_REVIEW"].includes(upperStatus) ? (
              <Button
                variant="outline"
                size="lg"
                className="w-full sm:w-auto"
                disabled={cancelling}
                onClick={async () => {
                  const ok = window.confirm(
                    locale === "ar"
                      ? "هتلغي طلب المرتجع ده؟ مش هتقدر ترجع فيه، هتحتاج تفتح طلب جديد."
                      : "Withdraw this return request? You would have to open a new one.",
                  );
                  if (!ok) return;
                  try {
                    setCancelling(true);
                    await apiClient.cancelReturn(String(params.id));
                    toast.success(
                      locale === "ar" ? "تم إلغاء طلب المرتجع" : "Return request withdrawn",
                    );
                    const data = await apiClient.getReturn(String(params.id));
                    setReturnRequest(data);
                  } catch (error: any) {
                    toast.error(
                      error?.response?.data?.message ||
                        (locale === "ar" ? "تعذر إلغاء الطلب" : "Could not withdraw the request"),
                    );
                  } finally {
                    setCancelling(false);
                  }
                }}
              >
                {locale === "ar" ? "إلغاء طلب المرتجع" : "Withdraw request"}
              </Button>
            ) : undefined
          }
        />

        {/* State timeline */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-2 space-y-0 pb-4">
            <Clock className="size-5 text-muted-foreground" />
            <CardTitle>{locale === "ar" ? "حالة المرتجع" : "Return progress"}</CardTitle>
          </CardHeader>
          <CardContent>
            {/* Horizontal tracker (sm+), vertical on mobile */}
            <ol className="flex flex-col gap-0 sm:flex-row sm:items-start sm:gap-0">
              {steps.map((step, idx) => {
                const StepIcon = step.icon;
                const isLast = idx === steps.length - 1;
                const tone = step.rejected
                  ? "destructive"
                  : step.current
                    ? "primary"
                    : step.done
                      ? "success"
                      : "muted";
                return (
                  <li
                    key={step.key}
                    className="relative flex gap-3 sm:flex-1 sm:flex-col sm:gap-0"
                  >
                    {/* node + connectors */}
                    <div className="flex flex-col items-center sm:w-full sm:flex-row">
                      {/* leading connector (horizontal) */}
                      <span
                        className={cn(
                          "hidden h-0.5 flex-1 sm:block",
                          idx === 0
                            ? "bg-transparent"
                            : step.done
                              ? "bg-success"
                              : "bg-border"
                        )}
                      />
                      <span
                        className={cn(
                          "z-10 flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                          tone === "destructive" &&
                            "border-destructive bg-destructive-soft text-destructive",
                          tone === "primary" &&
                            "border-primary bg-primary text-primary-foreground",
                          tone === "success" &&
                            "border-success bg-success-soft text-success",
                          tone === "muted" &&
                            "border-border bg-muted text-muted-foreground"
                        )}
                      >
                        <StepIcon className="size-4" />
                      </span>
                      {/* trailing connector (horizontal) */}
                      <span
                        className={cn(
                          "hidden h-0.5 flex-1 sm:block",
                          isLast
                            ? "bg-transparent"
                            : steps[idx + 1]?.done
                              ? "bg-success"
                              : "bg-border"
                        )}
                      />
                      {/* vertical connector (mobile) */}
                      {!isLast && (
                        <span
                          className={cn(
                            "mt-1 w-0.5 flex-1 sm:hidden",
                            steps[idx + 1]?.done ? "bg-success" : "bg-border"
                          )}
                          style={{ minHeight: "1.75rem" }}
                        />
                      )}
                    </div>
                    {/* labels */}
                    <div className="pb-6 sm:pb-0 sm:pt-3 sm:text-center">
                      <p
                        className={cn(
                          "text-small font-semibold",
                          step.done ? "text-foreground" : "text-muted-foreground"
                        )}
                      >
                        {step.label}
                      </p>
                      <p className="mt-0.5 text-caption text-muted-foreground">
                        {step.date
                          ? formatDate(step.date, locale)
                          : locale === "ar"
                            ? "قيد الانتظار"
                            : "Pending"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>

        {/* Order info */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-2 space-y-0">
            <Hash className="size-5 text-muted-foreground" />
            <CardTitle>{locale === "ar" ? "معلومات الطلب" : "Order details"}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 bg-card p-4">
                <dt className="text-small text-muted-foreground">
                  {locale === "ar" ? "رقم الطلب" : "Order number"}
                </dt>
                <dd>
                  <Link
                    href={`/orders/${returnRequest.orderId}`}
                    className="font-medium text-primary transition-colors hover:text-primary-hover hover:underline"
                  >
                    {returnRequest.order?.orderNumber ||
                      `#${String(returnRequest.orderId).slice(-6).toUpperCase()}`}
                  </Link>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 bg-card p-4">
                <dt className="text-small text-muted-foreground">
                  {locale === "ar" ? "نوع المرتجع" : "Return type"}
                </dt>
                <dd className="inline-flex items-center gap-1.5 text-small font-medium">
                  {isExchange ? (
                    <Repeat className="size-3.5 text-muted-foreground" />
                  ) : (
                    <RotateCcw className="size-3.5 text-muted-foreground" />
                  )}
                  {isExchange
                    ? locale === "ar"
                      ? "استبدال بصنف تاني"
                      : "Exchange"
                    : locale === "ar"
                      ? "استرداد فلوسي"
                      : "Refund"}
                </dd>
              </div>
            </dl>
            {returnRequest.isShippingError && (
              <div className="mt-4 flex items-center gap-2 rounded-md bg-destructive-soft px-4 py-3 text-small text-destructive">
                <Truck className="size-4 shrink-0" />
                {locale === "ar"
                  ? "تم الإبلاغ عن خطأ في الشحن لهذا الطلب."
                  : "A shipping error was reported for this order."}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Money back — only for REFUND_ONLY requests */}
        {!isExchange && (
          <Card className={completed ? "border-success/30" : undefined}>
            <CardHeader className="flex flex-row items-center gap-2 space-y-0">
              <Wallet className="size-5 text-muted-foreground" />
              <CardTitle>{locale === "ar" ? "رد المبلغ" : "Your money back"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {returnRequest.refundedAt ? (
                <dl className="grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3 bg-card p-4">
                    <dt className="text-small text-muted-foreground">
                      {locale === "ar" ? "المبلغ المسترد" : "Amount refunded"}
                    </dt>
                    <dd className="text-h3 font-semibold tabular-nums text-success">
                      {formatCurrency(returnRequest.refundAmount ?? 0, locale)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 bg-card p-4">
                    <dt className="text-small text-muted-foreground">
                      {locale === "ar" ? "طريقة الرد" : "Refund method"}
                    </dt>
                    <dd className="text-small font-medium">
                      {refundMethodLabel(returnRequest.refundMethod, locale)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 bg-card p-4">
                    <dt className="text-small text-muted-foreground">
                      {locale === "ar" ? "تاريخ الرد" : "Refunded on"}
                    </dt>
                    <dd className="text-small font-medium">
                      {formatDate(returnRequest.refundedAt, locale)}
                    </dd>
                  </div>
                  {returnRequest.refundReference && (
                    <div className="flex items-center justify-between gap-3 bg-card p-4">
                      <dt className="text-small text-muted-foreground">
                        {locale === "ar" ? "رقم العملية" : "Reference"}
                      </dt>
                      <dd className="truncate text-small font-medium tabular-nums">
                        {returnRequest.refundReference}
                      </dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="text-small leading-relaxed text-muted-foreground">
                  {locale === "ar"
                    ? "لسه المبلغ مترجعش. أول ما مونترا تستلم المرتجع وتعتمده، بيتقيد المبلغ رصيد في محفظتك على المنصة على طول — أو تحويل بنكي/إنستاباي لو اتفقنا على كده — وهيظهر هنا المبلغ وطريقة الرد ورقم العملية."
                    : "No money has been returned yet. Once Montra receives the item and approves the return, the amount is credited to your Montra wallet straight away — or sent by bank transfer / InstaPay if we agree on that — and the amount, method and reference will appear here."}
                </p>
              )}
              {returnRequest.refundMethod === "WALLET" && returnRequest.refundedAt && (
                <Button variant="outline" size="lg" asChild className="w-full sm:w-auto">
                  <Link href="/wallet">
                    {locale === "ar" ? "افتح محفظتي" : "Open my wallet"}
                    <ChevronRight className="size-4 rtl:rotate-180" />
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* Reason & Notes */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center gap-2 space-y-0">
              <FileText className="size-5 text-muted-foreground" />
              <CardTitle>{locale === "ar" ? "سبب المرتجع" : "Reason"}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-small leading-relaxed text-muted-foreground">
                {returnRequest.reason ||
                  (locale === "ar" ? "لم يتم تقديم سبب." : "No reason provided.")}
              </p>
            </CardContent>
          </Card>

          {returnRequest.notes ? (
            <Card>
              <CardHeader className="flex flex-row items-center gap-2 space-y-0">
                <StickyNote className="size-5 text-muted-foreground" />
                <CardTitle>{locale === "ar" ? "ملاحظات" : "Notes"}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-small leading-relaxed text-muted-foreground">
                  {returnRequest.notes}
                </p>
              </CardContent>
            </Card>
          ) : null}
        </div>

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
              {returnRequest.splitReturns.map((split: any, index: number) => (
                <Card key={split.id} className="bg-surface shadow-none">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-body font-semibold text-foreground">
                          {locale === "ar" ? "طلب فرعي" : "Sub-request"} #{index + 1}
                        </p>
                        <p className="text-caption text-muted-foreground">
                          {locale === "ar" ? "رقم المرتجع: " : "Return number: "}
                          <span className="tabular-nums">{split.returnNumber}</span>
                        </p>
                      </div>
                      <StatusBadge
                        status={split.status}
                        label={statusLabel(split.status, locale)}
                        className="shrink-0"
                      />
                    </div>
                    <div className="space-y-1.5 border-t border-border pt-3">
                      <p className="text-caption font-semibold text-muted-foreground">
                        {locale === "ar" ? "المنتجات" : "Products"}
                      </p>
                      <ul className="space-y-1">
                        {split.returnItems?.map((item: any) => (
                          <li
                            key={item.id}
                            className="flex items-start justify-between gap-3 text-small text-foreground"
                          >
                            <span className="min-w-0">
                              {item.orderItem?.item?.name ||
                                item.orderItem?.item?.nameAr ||
                                (locale === "ar" ? "منتج" : "Item")}
                            </span>
                            <span className="shrink-0 tabular-nums text-muted-foreground">
                              × {item.quantity}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {split.notes && (
                      <p className="text-small text-muted-foreground">
                        {locale === "ar" ? "ملاحظات: " : "Notes: "}
                        {split.notes}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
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
                className="flex items-start justify-between gap-4 rounded-md border border-border bg-surface/50 p-4"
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
                    <p className="text-small text-muted-foreground">
                      {locale === "ar" ? "الكمية: " : "Quantity: "}
                      <span className="font-medium text-foreground tabular-nums">
                        {item.quantity}
                      </span>
                    </p>
                    {item.reason && (
                      <p className="mt-1 text-caption text-muted-foreground">{item.reason}</p>
                    )}
                    {item.exchangeItem && (
                      <div className="mt-2 inline-flex items-center gap-2 rounded-md bg-accent/60 px-3 py-1.5">
                        <Repeat className="size-3.5 text-accent-foreground" />
                        <span className="text-caption font-medium text-accent-foreground">
                          {locale === "ar" ? "بديل:" : "Replacement:"}{" "}
                          {item.exchangeItem.name || item.exchangeItem.nameAr} ×{" "}
                          {item.exchangeQuantity}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-end">
                  <p className="text-small font-semibold tabular-nums">
                    {formatCurrency(
                      Number(item.orderItem?.price || 0) * Number(item.quantity || 0),
                      locale
                    )}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {locale === "ar" ? "قيمة السطر" : "Line value"}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </motion.div>
    </PageContainer>
  );
}

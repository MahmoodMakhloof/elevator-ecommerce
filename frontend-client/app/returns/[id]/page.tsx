"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { formatCurrency, formatDate, cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import {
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
        <div className="space-y-4">
          <Skeleton className="h-4 w-40" />
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <Skeleton className="h-28 rounded-md" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Skeleton className="h-44 rounded-md" />
            <Skeleton className="h-44 rounded-md" />
          </div>
          <Skeleton className="h-40 rounded-md" />
        </div>
      </PageContainer>
    );
  }

  if (!returnRequest) return null;

  const displayStatus = returnRequest.aggregateStatus || returnRequest.status;
  const meta = statusMeta(displayStatus);
  const StatusIcon = meta.icon;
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
        className="space-y-4"
      >
        {/* Header */}
        <div className="space-y-4">
          <Link
            href="/returns"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronRight className="size-4 ltr:rotate-180" />
            {locale === "ar" ? "العودة للمرتجعات" : "Back to returns"}
          </Link>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                {isExchange ? (
                  <Repeat className="size-5" />
                ) : (
                  <RotateCcw className="size-5" />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                  {locale === "ar" ? "مرتجع" : "Return"} #{returnRequest.returnNumber}
                </h1>
                <Badge variant={meta.variant}>
                  <StatusIcon className="size-3" />
                  {statusLabel(displayStatus, locale)}
                </Badge>
                {isSplit && (
                  <Badge variant="secondary" className="text-xs">
                    <Boxes className="size-3" />
                    {returnRequest.splitCount}{" "}
                    {locale === "ar" ? "طلب فرعي" : "sub-requests"}
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        {/*
          Withdrawing the request. Only offered while nobody has acted on it —
          the server refuses once the supplier is processing it, since work has
          already been done by then.
        */}
        {["REQUESTED", "UNDER_REVIEW"].includes(upperStatus) && (
          <div className="flex justify-end">
            <Button
              variant="outline"
              disabled={cancelling}
              onClick={async () => {
                const ok = window.confirm(
                  locale === "ar"
                    ? "هل تريد إلغاء طلب المرتجع هذا؟ لا يمكن التراجع عنه، وستحتاج إلى فتح طلب جديد."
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
          </div>
        )}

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
                          "text-sm font-semibold",
                          step.done ? "text-foreground" : "text-muted-foreground"
                        )}
                      >
                        {step.label}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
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
            <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 bg-card p-4">
                <dt className="text-sm text-muted-foreground">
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
                <dt className="text-sm text-muted-foreground">
                  {locale === "ar" ? "نوع المرتجع" : "Return type"}
                </dt>
                <dd className="inline-flex items-center gap-1.5 text-sm font-medium">
                  {isExchange ? (
                    <Repeat className="size-3.5 text-muted-foreground" />
                  ) : (
                    <RotateCcw className="size-3.5 text-muted-foreground" />
                  )}
                  {isExchange
                    ? locale === "ar"
                      ? "استبدال بصنف آخر"
                      : "Exchange"
                    : locale === "ar"
                      ? "استرداد المبلغ"
                      : "Refund"}
                </dd>
              </div>
            </dl>
            {returnRequest.isShippingError && (
              <div className="mt-4 flex items-center gap-2 rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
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
                <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3 bg-card p-4">
                    <dt className="text-sm text-muted-foreground">
                      {locale === "ar" ? "المبلغ المسترد" : "Amount refunded"}
                    </dt>
                    <dd className="font-semibold tabular-nums text-success">
                      {formatCurrency(returnRequest.refundAmount ?? 0, locale)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 bg-card p-4">
                    <dt className="text-sm text-muted-foreground">
                      {locale === "ar" ? "طريقة الرد" : "Refund method"}
                    </dt>
                    <dd className="text-sm font-medium">
                      {refundMethodLabel(returnRequest.refundMethod, locale)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 bg-card p-4">
                    <dt className="text-sm text-muted-foreground">
                      {locale === "ar" ? "تاريخ الرد" : "Refunded on"}
                    </dt>
                    <dd className="text-sm font-medium">
                      {formatDate(returnRequest.refundedAt, locale)}
                    </dd>
                  </div>
                  {returnRequest.refundReference && (
                    <div className="flex items-center justify-between gap-3 bg-card p-4">
                      <dt className="text-sm text-muted-foreground">
                        {locale === "ar" ? "رقم العملية" : "Reference"}
                      </dt>
                      <dd className="truncate text-sm font-medium tabular-nums">
                        {returnRequest.refundReference}
                      </dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {locale === "ar"
                    ? "لم يُرد المبلغ بعد. بعد أن نستلم المرتجع وتعتمده الإدارة، يُقيَّد المبلغ رصيدًا في محفظتك على المنصة مباشرة — أو بتحويل بنكي/إنستاباي إن اختارت الإدارة ذلك — وسيظهر هنا المبلغ وطريقة الرد ورقم العملية."
                    : "No money has been returned yet. Once we receive the item and an admin approves it, the amount is credited to your Montra wallet straight away — or sent by bank transfer / InstaPay if an admin chooses that — and the amount, method and reference will appear here."}
                </p>
              )}
              {returnRequest.refundMethod === "WALLET" && returnRequest.refundedAt && (
                <Link
                  href="/wallet"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:text-primary-hover"
                >
                  {locale === "ar" ? "افتح محفظتي" : "Open my wallet"}
                  <ChevronRight className="size-4 rtl:rotate-180" />
                </Link>
              )}
            </CardContent>
          </Card>
        )}

        {/* Reason & Notes */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center gap-2 space-y-0">
              <FileText className="size-5 text-muted-foreground" />
              <CardTitle>{locale === "ar" ? "سبب المرتجع" : "Reason"}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-muted-foreground">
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
                <p className="text-sm leading-relaxed text-muted-foreground">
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
              {returnRequest.splitReturns.map((split: any, index: number) => {
                const splitMeta = statusMeta(split.status);
                const SplitIcon = splitMeta.icon;
                return (
                  <div
                    key={split.id}
                    className="space-y-3 rounded-md border border-border bg-surface/50 p-4"
                  >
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
                        <SplitIcon className="size-3" />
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
                    <p className="text-sm text-muted-foreground">
                      {locale === "ar" ? "الكمية: " : "Quantity: "}
                      <span className="font-medium text-foreground tabular-nums">
                        {item.quantity}
                      </span>
                    </p>
                    {item.reason && (
                      <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>
                    )}
                    {item.exchangeItem && (
                      <div className="mt-2 inline-flex items-center gap-2 rounded-md bg-accent/60 px-3 py-1.5">
                        <Repeat className="size-3.5 text-accent-foreground" />
                        <span className="text-xs font-medium text-accent-foreground">
                          {locale === "ar" ? "بديل:" : "Replacement:"}{" "}
                          {item.exchangeItem.name || item.exchangeItem.nameAr} ×{" "}
                          {item.exchangeQuantity}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-end">
                  <p className="text-sm font-semibold tabular-nums">
                    {formatCurrency(
                      Number(item.orderItem?.price || 0) * Number(item.quantity || 0),
                      locale
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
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

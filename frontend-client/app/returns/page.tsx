"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import {
  ChevronLeft,
  RotateCcw,
  ArrowLeft,
  Repeat,
  Layers,
  Wallet,
} from "lucide-react";

type StatusVariant = NonNullable<BadgeProps["variant"]>;

const statusVariant = (status: string): StatusVariant => {
  switch (status?.toUpperCase()) {
    case "APPROVED":
    case "COMPLETED":
    case "PARTIALLY_APPROVED":
    case "PARTIALLY_COMPLETED":
      return "success";
    case "UNDER_REVIEW":
    case "PROCESSING":
      return "warning";
    case "REQUESTED":
      return "info";
    case "REJECTED":
    case "CANCELLED":
    case "PARTIALLY_REJECTED":
      return "destructive";
    default:
      return "info";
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

export default function ReturnsPage() {
  const router = useRouter();
  const { locale } = useI18n();
  const { user, fetchUser, sessionState } = useAuthStore();
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadReturns = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getMyReturns();
      setReturns(Array.isArray(data) ? data : (data as any).data || []);
    } catch (err) {
      console.error("Error loading returns:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Wait for hydration
    if (!mounted) return;

    // If no user is loaded, try to fetch the current user from the cookie session
    if (!user) {
      // fetchUser never rejects; decide from the session state instead.
      if (sessionState === "anonymous") router.push("/login?redirect=/returns");
      else if (sessionState !== "authenticated") void fetchUser();
      return;
    }

    // User is logged in, load returns
    loadReturns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, user, router, fetchUser, sessionState]);

  if (!mounted) {
    return (
      <PageContainer>
        <ReturnsSkeleton />
      </PageContainer>
    );
  }

  if (!user) {
    // Redirect to login is in flight — show the skeleton instead of a blank page.
    return (
      <PageContainer>
        <ReturnsSkeleton />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="outline" className="uppercase tracking-wide">
            {locale === "ar" ? "حسابي" : "My account"}
          </Badge>
        }
        title={locale === "ar" ? "مرتجعاتي" : "My returns"}
        description={
          locale === "ar"
            ? "تابع حالة طلبات الإرجاع والاستبدال الخاصة بك."
            : "Track the status of your return and exchange requests."
        }
        actions={
          <Button variant="outline" asChild>
            <Link href="/orders">
              <ArrowLeft className="rtl:rotate-180" />
              {locale === "ar" ? "العودة للطلبات" : "Back to orders"}
            </Link>
          </Button>
        }
      />

      {/* Content states */}
      {loading ? (
        <ReturnsSkeleton headerless />
      ) : error ? (
        <ErrorState
          onRetry={loadReturns}
          title={locale === "ar" ? "تعذر تحميل المرتجعات" : "We couldn't load your returns"}
          description={
            locale === "ar"
              ? "حدث خطأ أثناء جلب مرتجعاتك. يرجى المحاولة مرة أخرى."
              : "An error occurred while fetching your returns. Please try again."
          }
        />
      ) : returns.length === 0 ? (
        <EmptyState
          icon={<RotateCcw />}
          title={locale === "ar" ? "لا توجد مرتجعات حتى الآن" : "No returns yet"}
          description={
            locale === "ar"
              ? "يمكنك طلب الإرجاع أو الاستبدال من أي طلب تم تسليمه."
              : "You can request a return or exchange from any delivered order."
          }
          action={
            <Button asChild>
              <Link href="/orders">{locale === "ar" ? "عرض الطلبات" : "View orders"}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {returns.map((returnRequest, idx) => {
            const displayStatus =
              returnRequest.aggregateStatus || returnRequest.status;
            const isSplit =
              returnRequest.splitCount && returnRequest.splitCount > 1;
            const isExchange = returnRequest.returnType === "EXCHANGE";

            return (
              <motion.div
                key={returnRequest.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut", delay: Math.min(idx * 0.04, 0.2) }}
              >
                <Link
                  href={`/returns/${returnRequest.id}`}
                  className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <Card className="hover-lift overflow-hidden">
                    {/* status accent rail */}
                    <CardContent className="space-y-4 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                            {isExchange ? (
                              <Repeat className="size-5" />
                            ) : (
                              <RotateCcw className="size-5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold tracking-tight">
                                {locale === "ar" ? "مرتجع" : "Return"} #
                                {returnRequest.returnNumber}
                              </p>
                              {isSplit && (
                                <Badge variant="secondary" className="text-xs">
                                  <Layers className="size-3" />
                                  {returnRequest.splitCount}{" "}
                                  {locale === "ar" ? "طلب فرعي" : "sub-requests"}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 text-sm text-muted-foreground">
                              {formatDate(returnRequest.requestedAt, locale)}
                              <span className="mx-1.5 text-border-strong">·</span>
                              {isExchange
                                ? locale === "ar"
                                  ? "استبدال بصنف آخر"
                                  : "Exchange"
                                : locale === "ar"
                                  ? "استرداد المبلغ"
                                  : "Refund"}
                            </p>
                          </div>
                        </div>
                        <Badge variant={statusVariant(displayStatus)}>
                          {statusLabel(displayStatus, locale)}
                        </Badge>
                      </div>

                      <div className="space-y-2 border-t border-border pt-4 text-sm text-muted-foreground">
                        <div>
                          {locale === "ar" ? "الطلب: " : "Order: "}
                          <span className="font-medium text-foreground">
                            {returnRequest.order?.orderNumber ||
                              `#${String(returnRequest.orderId).slice(-6).toUpperCase()}`}
                          </span>
                          {returnRequest.isShippingError && (
                            <Badge variant="destructive" className="ms-2 text-xs">
                              {locale === "ar" ? "شحن خاطئ" : "Shipping error"}
                            </Badge>
                          )}
                        </div>
                        {returnRequest.reason && (
                          <p className="line-clamp-2">{returnRequest.reason}</p>
                        )}
                        {!isExchange && returnRequest.refundedAt && (
                          <p className="inline-flex items-center gap-1.5 rounded-md bg-success-soft px-2.5 py-1 text-xs font-medium text-success">
                            <Wallet className="size-3.5" />
                            {locale === "ar" ? "تم رد " : "Refunded "}
                            <span className="tabular-nums">
                              {formatCurrency(returnRequest.refundAmount ?? 0, locale)}
                            </span>
                          </p>
                        )}
                        {isSplit && returnRequest.splitReturns && (
                          <div className="space-y-1.5 rounded-md bg-surface/60 p-3">
                            <p className="text-xs font-medium text-foreground">
                              {locale === "ar"
                                ? "حالة الطلبات الفرعية:"
                                : "Sub-request statuses:"}
                            </p>
                            {returnRequest.splitReturns.map((split: any, index: number) => (
                              <div
                                key={split.id}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <span>
                                  {locale === "ar" ? "طلب فرعي" : "Sub-request"} #{index + 1} (
                                  {split.returnNumber})
                                </span>
                                <Badge variant={statusVariant(split.status)} className="text-[11px]">
                                  {statusLabel(split.status, locale)}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        )}
                        <span className="inline-flex items-center gap-1 pt-1 font-medium text-primary transition-colors group-hover:text-primary-hover">
                          {locale === "ar" ? "عرض التفاصيل" : "View details"}
                          <ChevronLeft className="size-4 transition-transform rtl:rotate-180 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}

function ReturnsSkeleton({ headerless }: { headerless?: boolean }) {
  return (
    <div className="space-y-5">
      {!headerless && (
        <div className="space-y-3 border-b border-border pb-6">
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
      )}
      <div className="grid grid-cols-1 gap-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx} className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <Skeleton className="size-11 rounded-md" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-40" />
                </div>
              </div>
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <div className="mt-4 space-y-2 border-t border-border pt-4">
              <Skeleton className="h-3 w-48" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

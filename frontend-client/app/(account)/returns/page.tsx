"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { CardGridSkeleton } from "@/components/ui/card-grid-skeleton";
import { ListPageSkeleton } from "@/components/ui/list-page-skeleton";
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

// Status colours come from lib/status (via StatusBadge); this page keeps only
// its own wording for each status.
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
        <ListPageSkeleton />
      </PageContainer>
    );
  }

  if (!user) {
    // Redirect to login is in flight — show the skeleton instead of a blank page.
    return (
      <PageContainer>
        <ListPageSkeleton />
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
        <CardGridSkeleton
          count={3}
          media={false}
          className="grid-cols-1 md:grid-cols-1 lg:grid-cols-1"
        />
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
        <div className="grid gap-4">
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
                    <CardContent className="space-y-4 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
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
                              <p className="text-body font-semibold text-foreground">
                                {locale === "ar" ? "مرتجع" : "Return"}{" "}
                                <span className="tabular-nums">#{returnRequest.returnNumber}</span>
                              </p>
                              {isSplit && (
                                <Badge variant="secondary">
                                  <Layers className="size-3" />
                                  {returnRequest.splitCount}{" "}
                                  {locale === "ar" ? "طلب فرعي" : "sub-requests"}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 text-small text-muted-foreground">
                              {formatDate(returnRequest.requestedAt, locale)}
                              <span className="mx-1.5 text-border-strong">·</span>
                              {isExchange
                                ? locale === "ar"
                                  ? "استبدال بصنف تاني"
                                  : "Exchange"
                                : locale === "ar"
                                  ? "استرداد فلوسي"
                                  : "Refund"}
                            </p>
                          </div>
                        </div>
                        <StatusBadge
                          status={displayStatus}
                          label={statusLabel(displayStatus, locale)}
                          className="shrink-0"
                        />
                      </div>

                      <div className="space-y-3 border-t border-border pt-4 text-small text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>
                            {locale === "ar" ? "الطلب: " : "Order: "}
                            <span className="font-medium tabular-nums text-foreground">
                              {returnRequest.order?.orderNumber ||
                                `#${String(returnRequest.orderId).slice(-6).toUpperCase()}`}
                            </span>
                          </span>
                          {returnRequest.isShippingError && (
                            <Badge variant="destructive">
                              {locale === "ar" ? "شحن خاطئ" : "Shipping error"}
                            </Badge>
                          )}
                        </div>
                        {returnRequest.reason && (
                          <p className="line-clamp-2">{returnRequest.reason}</p>
                        )}
                        {!isExchange && returnRequest.refundedAt && (
                          <p className="inline-flex items-center gap-1.5 rounded-md bg-success-soft px-3 py-1.5 font-medium text-success">
                            <Wallet className="size-4" />
                            {locale === "ar" ? "تم رد " : "Refunded "}
                            <span className="tabular-nums">
                              {formatCurrency(returnRequest.refundAmount ?? 0, locale)}
                            </span>
                          </p>
                        )}
                        {isSplit && returnRequest.splitReturns && (
                          <Card className="bg-surface shadow-none">
                            <CardContent className="space-y-2 p-3">
                              <p className="text-caption font-semibold text-foreground">
                                {locale === "ar"
                                  ? "حالة الطلبات الفرعية:"
                                  : "Sub-request statuses:"}
                              </p>
                              <ul className="divide-y divide-border">
                                {returnRequest.splitReturns.map((split: any, index: number) => (
                                  <li
                                    key={split.id}
                                    className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                                  >
                                    <span className="min-w-0">
                                      {locale === "ar" ? "طلب فرعي" : "Sub-request"} #{index + 1}{" "}
                                      <span className="tabular-nums">({split.returnNumber})</span>
                                    </span>
                                    <StatusBadge
                                      status={split.status}
                                      label={statusLabel(split.status, locale)}
                                      className="shrink-0"
                                    />
                                  </li>
                                ))}
                              </ul>
                            </CardContent>
                          </Card>
                        )}
                        <span className="inline-flex min-h-6 items-center gap-1 font-medium text-primary transition-colors group-hover:text-primary-hover">
                          {locale === "ar" ? "عرض التفاصيل" : "View details"}
                          <ChevronLeft className="size-4 transition-transform ltr:rotate-180 group-hover:-translate-x-0.5 ltr:group-hover:translate-x-0.5" />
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

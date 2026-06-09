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
import { PageContainer } from "@/components/layout/PageContainer";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import {
  PackageX,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  AlertCircle,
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
  const { user, token, fetchUser } = useAuthStore();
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
    // Wait for hydration from localStorage
    if (!mounted) return;

    // If no token, user is definitely not logged in
    if (!token) {
      router.push("/login?redirect=/returns");
      return;
    }

    // If token exists but no user, try to fetch user
    if (token && !user) {
      fetchUser().catch(() => {
        // If fetch fails, token is invalid, redirect to login
        router.push("/login?redirect=/returns");
      });
      return;
    }

    // User is logged in, load returns
    if (user) {
      loadReturns();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, user, token, router, fetchUser]);

  if (!mounted) {
    return (
      <PageContainer>
        <ReturnsSkeleton />
      </PageContainer>
    );
  }

  if (!token) {
    return null; // Will redirect to login
  }

  if (!user) {
    return (
      <PageContainer>
        <ReturnsSkeleton />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Badge variant="outline" className="mb-3">
              {locale === "ar" ? "حسابي" : "My account"}
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
              {locale === "ar" ? "مرتجعاتي" : "My returns"}
            </h1>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              {locale === "ar"
                ? "تابع حالة طلبات الإرجاع والاستبدال الخاصة بك."
                : "Track the status of your return and exchange requests."}
            </p>
          </div>
          <Button variant="outline" asChild>
            <Link href="/orders">
              <ChevronRight className="size-4 ltr:rotate-180 rtl:rotate-0" />
              {locale === "ar" ? "العودة للطلبات" : "Back to orders"}
            </Link>
          </Button>
        </div>

        {/* Content states */}
        {loading ? (
          <ReturnsSkeleton headerless />
        ) : error ? (
          <div className="rounded-xl border border-border bg-destructive-soft p-8 text-center">
            <AlertCircle className="mx-auto mb-3 size-8 text-destructive" />
            <p className="font-medium text-foreground">
              {locale === "ar" ? "تعذر تحميل المرتجعات" : "We couldn't load your returns"}
            </p>
            <Button onClick={loadReturns} variant="outline" className="mt-5">
              {locale === "ar" ? "إعادة المحاولة" : "Try again"}
            </Button>
          </div>
        ) : returns.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center shadow-sm">
            <div className="mb-5 flex size-16 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <RotateCcw className="size-7" />
            </div>
            <h2 className="text-lg font-semibold tracking-tight">
              {locale === "ar" ? "لا توجد مرتجعات حتى الآن" : "No returns yet"}
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {locale === "ar"
                ? "يمكنك طلب الإرجاع أو الاستبدال من صفحة الطلبات المسلّمة."
                : "You can request a return or exchange from any delivered order."}
            </p>
            <Button asChild className="mt-6">
              <Link href="/orders">{locale === "ar" ? "عرض الطلبات" : "View orders"}</Link>
            </Button>
          </div>
        ) : (
          <div className="grid gap-4">
            {returns.map((returnRequest, idx) => {
              const displayStatus =
                returnRequest.aggregateStatus || returnRequest.status;
              const isSplit =
                returnRequest.splitCount && returnRequest.splitCount > 1;

              return (
                <motion.div
                  key={returnRequest.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: "easeOut", delay: Math.min(idx * 0.04, 0.2) }}
                >
                  <Link href={`/returns/${returnRequest.id}`} className="block">
                    <Card className="hover-lift">
                      <CardContent className="space-y-4 p-5">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                              <RotateCcw className="size-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold tracking-tight">
                                  {locale === "ar" ? "مرتجع" : "Return"} #
                                  {returnRequest.returnNumber}
                                </p>
                                {isSplit && (
                                  <Badge variant="outline" className="text-xs">
                                    {returnRequest.splitCount}{" "}
                                    {locale === "ar" ? "طلب فرعي" : "sub-requests"}
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-0.5 text-sm text-muted-foreground">
                                {formatDate(returnRequest.requestedAt)}
                                <span className="mx-1.5 text-border-strong">·</span>
                                {returnRequest.returnType === "EXCHANGE"
                                  ? locale === "ar"
                                    ? "استبدال"
                                    : "Exchange"
                                  : locale === "ar"
                                    ? "إرجاع"
                                    : "Return"}
                              </p>
                            </div>
                          </div>
                          <Badge variant={statusVariant(displayStatus)}>
                            {statusLabel(displayStatus, locale)}
                          </Badge>
                        </div>

                        <div className="space-y-2 border-t border-border pt-4 text-sm text-muted-foreground">
                          <p>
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
                          </p>
                          {returnRequest.reason && (
                            <p className="line-clamp-2">{returnRequest.reason}</p>
                          )}
                          {isSplit && returnRequest.splitReturns && (
                            <div className="space-y-1 pt-1">
                              <p className="text-xs font-medium text-foreground">
                                {locale === "ar"
                                  ? "حالة الطلبات الفرعية:"
                                  : "Sub-request statuses:"}
                              </p>
                              {returnRequest.splitReturns.map((split: any, index: number) => (
                                <p key={split.id} className="text-xs">
                                  • {locale === "ar" ? "طلب فرعي" : "Sub-request"} #{index + 1} (
                                  {split.returnNumber}): {statusLabel(split.status, locale)}
                                </p>
                              ))}
                            </div>
                          )}
                          <span className="inline-flex items-center gap-1 pt-1 font-medium text-primary">
                            {locale === "ar" ? "عرض التفاصيل" : "View details"}
                            <ChevronLeft className="size-4 ltr:rotate-180 rtl:rotate-0" />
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
      </div>
    </PageContainer>
  );
}

function ReturnsSkeleton({ headerless }: { headerless?: boolean }) {
  return (
    <div className="space-y-8">
      {!headerless && (
        <div className="space-y-3">
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
      )}
      <div className="grid gap-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Skeleton key={idx} className="h-36 rounded-xl" />
        ))}
      </div>
    </div>
  );
}

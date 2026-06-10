"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import type { CabinOrder } from "@/lib/cabin/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { Boxes, ChevronLeft, Package } from "lucide-react";

type StatusVariant = NonNullable<BadgeProps["variant"]>;

const statusVariant = (status: string): StatusVariant => {
  switch (status?.toUpperCase()) {
    case "DELIVERED":
    case "COMPLETED":
      return "success";
    case "PENDING":
    case "CONFIRMED":
    case "SHIPPED":
      return "warning";
    case "CANCELLED":
    case "REJECTED":
      return "destructive";
    default:
      return "info";
  }
};

const statusLabel = (status: string, locale: string) => {
  const ar: Record<string, string> = {
    PENDING: "قيد الانتظار",
    CONFIRMED: "مؤكد",
    SHIPPED: "تم الشحن",
    DELIVERED: "تم التسليم",
    CANCELLED: "ملغي",
  };
  const en: Record<string, string> = {
    PENDING: "Pending",
    CONFIRMED: "Confirmed",
    SHIPPED: "Shipped",
    DELIVERED: "Delivered",
    CANCELLED: "Cancelled",
  };
  const map = locale === "ar" ? ar : en;
  return map[status?.toUpperCase()] || status;
};

export default function CabinOrdersPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { user, token, fetchUser } = useAuthStore();
  const [orders, setOrders] = useState<CabinOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadOrders = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getCabinOrders();
      setOrders(data ?? []);
    } catch {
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
      router.push("/login?redirect=/cabin-orders");
      return;
    }

    // If token exists but no user, try to fetch user
    if (token && !user) {
      fetchUser().catch(() => {
        router.push("/login?redirect=/cabin-orders");
      });
      return;
    }

    // User is logged in, load orders
    if (user) {
      loadOrders();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, user, token, router, fetchUser]);

  if (!mounted) {
    return (
      <PageContainer>
        <CabinOrdersSkeleton />
      </PageContainer>
    );
  }

  if (!token) {
    return null; // Will redirect to login
  }

  if (!user) {
    return (
      <PageContainer>
        <CabinOrdersSkeleton />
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
        title={t.cabinOrders.title}
        description={t.cabinOrders.description}
        actions={
          <Button variant="outline" asChild>
            <Link href="/orders">
              <Package className="size-4" />
              {t.orders.myOrders}
            </Link>
          </Button>
        }
      />

      {loading ? (
        <CabinOrdersSkeleton />
      ) : error ? (
        <ErrorState
          title={t.cabinOrders.loadFailed}
          description={
            locale === "ar"
              ? "حدث خطأ غير متوقع. حاول مرة أخرى."
              : "Something went wrong. Please try again."
          }
          onRetry={loadOrders}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<Boxes />}
          title={t.cabinOrders.empty}
          description={t.cabinOrders.emptyDescription}
          action={
            <Button variant="electric" asChild>
              <Link href="/design-cabin">{t.cabinOrders.designCabin}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4">
          {orders.map((order, idx) => (
            <motion.div
              key={order.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut", delay: Math.min(idx * 0.04, 0.2) }}
            >
              <Link href={`/cabin-orders/${order.id}`} className="group block">
                <Card className="hover-lift overflow-hidden">
                  <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
                    {/* Identity + meta */}
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                        <Boxes className="size-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-mono font-semibold tracking-tight" dir="ltr">
                            {order.orderNumber}
                          </p>
                          <Badge variant={statusVariant(order.status)}>
                            {statusLabel(order.status, locale)}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {formatDate(order.createdAt)}
                          {order.manufacturer && (
                            <>
                              <span className="mx-1.5 text-border-strong">·</span>
                              {order.manufacturer.companyName}
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Total + action */}
                    <div className="flex items-center justify-between gap-5 sm:justify-end">
                      <div className="text-start sm:text-end">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          {t.orders.orderTotal}
                        </p>
                        <p className="text-lg font-semibold tabular-nums text-foreground" dir="ltr">
                          {order.total.toLocaleString()} {order.currency}
                        </p>
                      </div>
                      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:text-foreground">
                        <ChevronLeft className="size-4 ltr:rotate-180" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}

function CabinOrdersSkeleton() {
  return (
    <div className="space-y-8">
      <div className="space-y-3 border-b border-border pb-6">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Skeleton key={idx} className="h-24 rounded-md" />
        ))}
      </div>
    </div>
  );
}

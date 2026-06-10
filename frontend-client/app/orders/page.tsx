"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import type { Order } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Stat } from "@/components/ui/stat";
import { PageContainer } from "@/components/layout/PageContainer";
import { formatCurrency, formatDate, cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import {
  PackageX,
  Package,
  ShoppingBag,
  ChevronLeft,
  Search,
  Wallet,
  Truck,
  Receipt,
  Boxes,
  FileText,
} from "lucide-react";

type StatusVariant = NonNullable<BadgeProps["variant"]>;

const statusVariant = (status: string): StatusVariant => {
  switch (status?.toUpperCase()) {
    case "DELIVERED":
    case "COMPLETED":
    case "PAID":
      return "success";
    case "PENDING":
    case "PROCESSING":
    case "CONFIRMED":
    case "SHIPPED":
    case "ASSIGNED":
      return "warning";
    case "CANCELLED":
    case "REJECTED":
    case "FAILED":
      return "destructive";
    default:
      return "info";
  }
};

const statusLabel = (status: string, locale: string) => {
  const ar: Record<string, string> = {
    PENDING: "قيد الانتظار",
    CONFIRMED: "مؤكد",
    PROCESSING: "قيد المعالجة",
    SHIPPED: "تم الشحن",
    DELIVERED: "تم التسليم",
    COMPLETED: "مكتمل",
    CANCELLED: "ملغي",
  };
  const en: Record<string, string> = {
    PENDING: "Pending",
    CONFIRMED: "Confirmed",
    PROCESSING: "Processing",
    SHIPPED: "Shipped",
    DELIVERED: "Delivered",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
  };
  const map = locale === "ar" ? ar : en;
  return map[status?.toUpperCase()] || status;
};

const getItems = (order: any) => order.items ?? order.orderItems ?? [];

export default function OrdersPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { user, token, fetchUser } = useAuthStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("ALL");
  const [query, setQuery] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadOrders = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getOrders();
      setOrders((data as any).data ?? data);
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
      router.push("/login?redirect=/orders");
      return;
    }

    // If token exists but no user, try to fetch user
    if (token && !user) {
      fetchUser().catch(() => {
        // If fetch fails, token is invalid, redirect to login
        router.push("/login?redirect=/orders");
      });
      return;
    }

    // User is logged in, load orders
    if (user) {
      loadOrders();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, user, token, router, fetchUser]);

  // Build status filter tabs from data (client-side display only)
  const tabs = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const key = (o.status || "").toUpperCase();
      counts[key] = (counts[key] || 0) + 1;
    });
    const order = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"];
    const present = order.filter((s) => counts[s]);
    return [
      { key: "ALL", count: orders.length },
      ...present.map((s) => ({ key: s, count: counts[s] })),
    ];
  }, [orders]);

  // Headline metrics (client-side display only)
  const metrics = useMemo(() => {
    const totalSpend = orders.reduce((sum, o) => sum + (o.total || 0), 0);
    const inTransit = orders.filter((o) =>
      ["CONFIRMED", "PROCESSING", "SHIPPED", "ASSIGNED"].includes(
        (o.status || "").toUpperCase()
      )
    ).length;
    const delivered = orders.filter((o) =>
      ["DELIVERED", "COMPLETED"].includes((o.status || "").toUpperCase())
    ).length;
    return { totalSpend, inTransit, delivered };
  }, [orders]);

  const orderRef = (order: Order) =>
    (order as any).orderNumber
      ? String((order as any).orderNumber)
      : order.id.slice(-6).toUpperCase();

  const filteredOrders = useMemo(() => {
    let list = orders;
    if (activeTab !== "ALL") {
      list = list.filter((o) => (o.status || "").toUpperCase() === activeTab);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((o) => {
        const ref = orderRef(o).toLowerCase();
        const items = getItems(o);
        const itemMatch = items.some((it: any) =>
          (it.item?.name || it.product?.name || "").toLowerCase().includes(q)
        );
        return ref.includes(q) || `#${ref}`.includes(q) || itemMatch;
      });
    }
    return list;
  }, [orders, activeTab, query]);

  if (!mounted) {
    return (
      <PageContainer>
        <OrdersSkeleton />
      </PageContainer>
    );
  }

  if (!token) {
    return null; // Will redirect to login
  }

  if (!user) {
    return (
      <PageContainer>
        <OrdersSkeleton />
      </PageContainer>
    );
  }

  const ready = !loading && !error && orders.length > 0;

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="outline" className="uppercase tracking-wide">
            {locale === "ar" ? "حسابي" : "My account"}
          </Badge>
        }
        title={t.orders.title}
        description={
          locale === "ar"
            ? "تابع حالة طلباتك ومدفوعاتك وعمليات التسليم في مكان واحد."
            : "Track the status of your orders, payments and deliveries in one place."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link href="/cabin-orders">
                <Boxes className="size-4" />
                {t.cabinOrders.title}
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/project-orders">
                <FileText className="size-4" />
                {t.projectOrders.title}
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/returns">
                <PackageX className="size-4" />
                {locale === "ar" ? "مرتجعاتي" : "My returns"}
              </Link>
            </Button>
          </div>
        }
      />

      {/* Headline metrics */}
      {ready && (
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <Stat
            label={locale === "ar" ? "إجمالي الإنفاق" : "Total spend"}
            value={formatCurrency(metrics.totalSpend)}
            icon={<Wallet />}
          />
          <Stat
            label={locale === "ar" ? "قيد التنفيذ" : "In progress"}
            value={metrics.inTransit}
            icon={<Truck />}
          />
          <Stat
            label={locale === "ar" ? "تم تسليمها" : "Delivered"}
            value={metrics.delivered}
            icon={<Receipt />}
          />
        </div>
      )}

      {/* Search + status segments */}
      {ready && (
        <div className="mb-6 space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted-foreground start-3.5" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                locale === "ar"
                  ? "ابحث برقم الطلب أو اسم المنتج"
                  : "Search by order number or product"
              }
              className="ps-10"
              aria-label={locale === "ar" ? "بحث في الطلبات" : "Search orders"}
            />
          </div>

          {tabs.length > 1 && (
            <div className="-mx-1 flex flex-wrap items-center gap-2 overflow-x-auto px-1 pb-1">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground"
                    )}
                  >
                    <span>
                      {tab.key === "ALL"
                        ? locale === "ar"
                          ? "الكل"
                          : "All"
                        : statusLabel(tab.key, locale)}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-xs tabular-nums",
                        isActive
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Content states */}
      {loading ? (
        <OrdersSkeleton />
      ) : error ? (
        <ErrorState
          title={locale === "ar" ? "تعذر تحميل الطلبات" : "We couldn't load your orders"}
          description={
            locale === "ar"
              ? "حدث خطأ غير متوقع. حاول مرة أخرى."
              : "Something went wrong. Please try again."
          }
          onRetry={loadOrders}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag />}
          title={t.orders.noOrders}
          description={t.orders.noOrdersDescription}
          action={
            <Button variant="electric" asChild>
              <Link href="/items">{t.orders.startShopping}</Link>
            </Button>
          }
        />
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          icon={<Search />}
          title={
            query
              ? locale === "ar"
                ? "لا توجد نتائج مطابقة"
                : "No matching orders"
              : locale === "ar"
                ? "لا توجد طلبات بهذه الحالة"
                : "No orders with this status"
          }
          description={
            query
              ? locale === "ar"
                ? "جرّب تعديل كلمات البحث أو تغيير عامل التصفية."
                : "Try adjusting your search or changing the filter."
              : locale === "ar"
                ? "اختر حالة أخرى لعرض الطلبات."
                : "Pick another status to view orders."
          }
          action={
            (query || activeTab !== "ALL") && (
              <Button
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setActiveTab("ALL");
                }}
              >
                {locale === "ar" ? "مسح عوامل التصفية" : "Clear filters"}
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-4">
          {filteredOrders.map((order, idx) => {
            const items = getItems(order);
            return (
              <motion.div
                key={order.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut", delay: Math.min(idx * 0.04, 0.2) }}
              >
                <Link href={`/orders/${order.id}`} className="group block">
                  <Card className="hover-lift overflow-hidden">
                    <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
                      {/* Identity + meta */}
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                          <Package className="size-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold tracking-tight">
                              #{orderRef(order)}
                            </p>
                            <Badge variant={statusVariant(order.status)}>
                              {statusLabel(order.status, locale)}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {formatDate(order.createdAt)}
                            <span className="mx-1.5 text-border-strong">·</span>
                            {items.length}{" "}
                            {locale === "ar" ? "منتج" : items.length === 1 ? "item" : "items"}
                          </p>
                        </div>
                      </div>

                      {/* Total + action */}
                      <div className="flex items-center justify-between gap-5 sm:justify-end">
                        <div className="text-start sm:text-end">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">
                            {t.orders.orderTotal}
                          </p>
                          <p className="text-lg font-semibold tabular-nums text-foreground">
                            {formatCurrency(order.total)}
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
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}

function OrdersSkeleton() {
  return (
    <div className="space-y-8">
      <div className="space-y-3 border-b border-border pb-6">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Skeleton key={idx} className="h-24 rounded-md" />
        ))}
      </div>
      <Skeleton className="h-11 w-full max-w-md rounded-md" />
      <div className="grid gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-24 rounded-md" />
        ))}
      </div>
    </div>
  );
}

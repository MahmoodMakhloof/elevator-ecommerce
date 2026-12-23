"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ShoppingBag, Search } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import type { Order } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { OrdersSwitch } from "@/components/layout/OrdersSwitch";
import { OrderRow, orderLines, orderRef, orderStatusLabel } from "@/components/orders/OrderRow";
import { Price } from "@/components/v2/Price";
import { cn } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";

/** The search helps once the list is longer than a screen. */
const SEARCH_FROM = 6;

export default function OrdersPage() {
  const { t, locale } = useI18n();
  const ar = locale === "ar";
  const { ready: authReady } = useRequireAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("ALL");
  const [query, setQuery] = useState("");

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
    if (authReady) {
      loadOrders();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady]);

  // Build status filter tabs from data (client-side display only)
  const tabs = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const key = (o.status || "").toUpperCase();
      counts[key] = (counts[key] || 0) + 1;
    });
    const order = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERY_FAILED", "DELIVERED", "CANCELLED"];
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

  const filteredOrders = useMemo(() => {
    let list = orders;
    if (activeTab !== "ALL") {
      list = list.filter((o) => (o.status || "").toUpperCase() === activeTab);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((o) => {
        const ref = orderRef(o).toLowerCase();
        const itemMatch = orderLines(o).some((it) => `${it.item?.name ?? ""} ${it.item?.nameAr ?? ""}`.toLowerCase().includes(q));
        return ref.includes(q) || `#${ref}`.includes(q) || itemMatch;
      });
    }
    return list;
  }, [orders, activeTab, query]);

  if (!authReady) {
    return (
      <PageContainer>
        <OrdersSkeleton />
      </PageContainer>
    );
  }

  const ready = !loading && !error && orders.length > 0;

  return (
    <PageContainer>
      <OrdersSwitch active="orders" />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-2xl font-bold leading-[1.35]">{t.orders.title}</h1>
        <Button variant="outline" asChild>
          <Link href="/returns">{ar ? "مرتجعاتي" : "My returns"}</Link>
        </Button>
      </div>

      {/* Three numbers in one strip: they used to fill a phone's first screen. */}
      {ready && (
        <dl className="mb-4 grid grid-cols-3 divide-x divide-divider rounded-lg bg-card py-3 shadow-1">
          <Figure label={ar ? "إجمالي الإنفاق" : "Total spend"}>
            <Price amount={metrics.totalSpend} currency="EGP" size="md" />
          </Figure>
          <Figure label={ar ? "قيد التنفيذ" : "In progress"}>{metrics.inTransit}</Figure>
          <Figure label={ar ? "تم تسليمها" : "Delivered"}>{metrics.delivered}</Figure>
        </dl>
      )}

      {ready && (tabs.length > 2 || orders.length >= SEARCH_FROM) && (
        <div className="mb-4 flex flex-col gap-3 md:flex-row-reverse md:items-center md:justify-between">
          {orders.length >= SEARCH_FROM && (
            <div className="relative md:w-72">
              <Search className="pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted-foreground start-4" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={ar ? "ابحث برقم الطلب أو اسم المنتج" : "Search by order number or product"}
                className="ps-10"
                aria-label={ar ? "بحث في الطلبات" : "Search orders"}
              />
            </div>
          )}
          {tabs.length > 2 && (
            <div className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
              {tabs.map((tab) => {
                const on = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setActiveTab(tab.key)}
                    className={cn(
                      "focus-ring inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border-[1.5px] px-4 text-sm transition-colors",
                      on ? "border-ink! bg-ink font-bold text-ink-foreground" : "border-border-strong! bg-card font-medium text-foreground hover:bg-muted",
                    )}
                  >
                    {tab.key === "ALL" ? (ar ? "الكل" : "All") : orderStatusLabel(tab.key, ar)}
                    <span className="tabular-nums">{tab.count}</span>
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
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {filteredOrders.map((order) => (
            <li key={order.id}>
              <OrderRow order={order} locale={ar ? "ar" : "en"} />
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}

function Figure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 px-2 text-center">
      <dt className="order-2 text-xs text-muted-foreground">{label}</dt>
      <dd className="m-0 text-lg font-bold leading-7 tabular-nums">{children}</dd>
    </div>
  );
}

function OrdersSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-20 rounded-lg" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-24 rounded-lg" />
      ))}
    </div>
  );
}

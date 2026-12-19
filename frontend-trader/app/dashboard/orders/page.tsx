"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Clock, ShoppingBag } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  SearchInput,
  StatusBadge,
  type FilterOption,
  type ResponsiveColumn,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import {
  ORDER_TABS,
  shortOrderRef,
  countOrdersByTab,
  filterOrders,
  isOrderTab,
  isShippingOverdue,
  paginate,
  summarizeItems,
  type OrderTab,
} from "@/lib/orders";
import type { TraderSubOrder } from "@/lib/types";

export default function OrdersPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <React.Suspense fallback={<LoadingState variant="page" count={0} />}>
        <OrdersList />
      </React.Suspense>
    </RoleGate>
  );
}

function OrdersList() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab");
  const query = searchParams.get("q") ?? "";
  const pageParam = Number(searchParams.get("page") ?? "1");

  const [orders, setOrders] = React.useState<TraderSubOrder[] | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  // "Late to ship" is judged against the moment the list was loaded.
  const [now, setNow] = React.useState(() => new Date());

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOrders(await apiClient.getTraderSubOrders());
      setNow(new Date());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const updateParams = React.useCallback(
    (next: { tab?: OrderTab; q?: string; page?: number }) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next.tab !== undefined) params.set("tab", next.tab);
      if (next.q !== undefined) {
        if (next.q) params.set("q", next.q);
        else params.delete("q");
      }
      if (next.page !== undefined && next.page > 1) params.set("page", String(next.page));
      else params.delete("page");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const all = React.useMemo(() => orders ?? [], [orders]);
  const counts = React.useMemo(() => countOrdersByTab(all), [all]);
  // Land on the work queue; if nothing needs shipping, show everything.
  const tab: OrderTab = isOrderTab(tabParam)
    ? tabParam
    : orders && counts.needsShipping === 0
      ? "all"
      : "needsShipping";
  const filtered = React.useMemo(() => filterOrders(all, tab, query), [all, tab, query]);
  const { page, totalPages, items: pageItems } = paginate(filtered, pageParam);

  const tabOptions: FilterOption<OrderTab>[] = ORDER_TABS.map((value) => ({
    value,
    label: t.orders.tabs[value],
    count: orders ? counts[value] : undefined,
  }));

  const columns: ResponsiveColumn<TraderSubOrder>[] = [
    {
      key: "order",
      header: t.orders.columns.order,
      mobile: "title",
      cell: (o) => (
        <bdi dir="ltr" className="numeric">
          {shortOrderRef(o.order?.orderNumber) || o.orderId.slice(0, 8)}
        </bdi>
      ),
    },
    {
      key: "customer",
      header: t.orders.columns.customer,
      mobile: "subtitle",
      cell: (o) => o.order?.user?.name || t.common.notAvailable,
    },
    {
      key: "date",
      header: t.orders.columns.date,
      cell: (o) => <DateText value={o.assignedAt ?? o.createdAt} className="text-muted-foreground" />,
    },
    {
      key: "items",
      header: t.orders.columns.items,
      className: "max-w-[16rem]",
      cell: (o) => {
        const { first, others } = summarizeItems(o.subOrderItems, locale);
        if (!first) return <span className="text-muted-foreground">{t.orders.noItems}</span>;
        return (
          <span className="flex min-w-0 flex-col md:block">
            <span className="line-clamp-1 md:inline">{first}</span>
            {others > 0 ? (
              <span className="text-xs text-muted-foreground md:ms-1">
                {others === 1 ? t.orders.oneMoreItem : interpolate(t.orders.moreItems, { n: others })}
              </span>
            ) : null}
          </span>
        );
      },
    },
    {
      key: "owed",
      header: t.orders.columns.owed,
      className: "text-end",
      cell: (o) => <Money amount={o.supplierView?.amountOwedToSupplier} className="font-semibold" />,
    },
    {
      key: "collect",
      header: t.orders.columns.collect,
      className: "text-end",
      cell: (o) => {
        const amount = o.supplierView?.amountToCollectFromCustomer ?? 0;
        return amount > 0 ? <Money amount={amount} /> : <span className="text-muted-foreground">{t.common.notAvailable}</span>;
      },
    },
    {
      key: "status",
      header: t.orders.columns.status,
      mobile: "badge",
      cell: (o) => (
        <span className="flex flex-col items-end gap-1 md:items-start">
          <StatusBadge kind="subOrder" status={o.status} />
          {isShippingOverdue(o, now) ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
              <Clock className="size-3" aria-hidden="true" />
              {t.orders.lateShipping}
            </span>
          ) : null}
        </span>
      ),
    },
  ];

  let content: React.ReactNode;
  if (loading && !orders) {
    content = <LoadingState variant="table" count={6} />;
  } else if (error) {
    content = <ErrorState error={error} description={t.orders.loadError} onRetry={() => void load()} />;
  } else if (all.length === 0) {
    content = (
      <EmptyState icon={<ShoppingBag />} title={t.orders.emptyTitle} description={t.orders.emptyDescription} />
    );
  } else if (filtered.length === 0) {
    content = query ? (
      <EmptyState
        icon={<ShoppingBag />}
        title={t.orders.noMatchTitle}
        description={t.orders.noMatchDescription}
        action={
          <Button variant="outline" size="sm" onClick={() => updateParams({ q: "", page: 1 })}>
            {t.ui.clearSearch}
          </Button>
        }
      />
    ) : (
      <EmptyState compact icon={<ShoppingBag />} title={t.orders.emptyTabTitle} description={t.orders.emptyTabDescription} />
    );
  } else {
    content = (
      <div className="flex flex-col gap-4">
        <ResponsiveTable
          data={pageItems}
          columns={columns}
          getRowKey={(o) => o.id}
          rowHref={(o) => `/dashboard/orders/${o.id}`}
        />
        {totalPages > 1 ? (
          <nav className="flex items-center justify-between gap-3" aria-label={t.orders.title}>
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => updateParams({ page: page - 1 })}
              aria-label={t.orders.previousPage}
            >
              <ChevronLeft className="rtl:rotate-180" aria-hidden="true" />
              {t.common.previous}
            </Button>
            <span className="numeric text-sm text-muted-foreground">
              {interpolate(t.common.page, { page, total: totalPages })}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => updateParams({ page: page + 1 })}
              aria-label={t.orders.nextPage}
            >
              {t.common.next}
              <ChevronLeft className="ltr:rotate-180" aria-hidden="true" />
            </Button>
          </nav>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <PageHeader title={t.orders.title} description={t.orders.description} />

      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={tab}
          onChange={(value) => updateParams({ tab: value, page: 1 })}
          options={tabOptions}
          ariaLabel={t.orders.filterLabel}
        />
        <SearchInput
          value={query}
          onChange={(value) => updateParams({ q: value, page: 1 })}
          debounceMs={250}
          placeholder={t.orders.searchPlaceholder}
          aria-label={t.orders.searchPlaceholder}
        />
      </div>

      {content}
    </div>
  );
}

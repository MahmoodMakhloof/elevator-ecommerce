"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Inbox,
  PackageCheck,
  PackagePlus,
  PackageX,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react";

import {
  DateText,
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  ResponsiveTable,
  Section,
  StatCard,
  StatusBadge,
  TONE_SOFT_CLASSES,
  type Tone,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient } from "@/lib/api/client";
import {
  buildSalesSeries,
  lowStockListings,
  summarizeSupplierOrders,
  supplierAmount,
  topProducts,
  type HomeListing,
  type HomeSubOrder,
  type PeriodDays,
} from "@/lib/dashboard-metrics";
import { inboxAction, orderPreviewTitle } from "@/lib/inbox";
import type { InboxItem } from "@/lib/types/business";
import { interpolate, useI18n } from "@/lib/i18n";
import { cn, formatNumber, formatRelativeTime } from "@/lib/utils";

import { SalesChart } from "./SalesChart";
import { useLoad, type LoadState } from "./use-load";

interface HomeReturn {
  id: string;
  returnNumber?: string | null;
  status: string;
  requestedAt?: string | null;
  createdAt?: string | null;
}

/**
 * /sub-orders/trader leaves DELIVERY_FAILED out of its default status set, so
 * those are fetched explicitly and merged (deduplicated by id).
 */
async function loadSubOrders(): Promise<HomeSubOrder[]> {
  const [all, failed] = await Promise.all([
    apiClient.getTraderSubOrders() as Promise<HomeSubOrder[]>,
    apiClient.getTraderSubOrders("DELIVERY_FAILED") as Promise<HomeSubOrder[]>,
  ]);
  const byId = new Map<string, HomeSubOrder>();
  for (const row of [...(all ?? []), ...(failed ?? [])]) byId.set(row.id, row);
  return [...byId.values()];
}
/**
 * Same source as «الصندوق»: everything waiting for a reply (NEW) plus the active work that
 * asks for something (e.g. «أكّد التسليم»), so the dashboard can never say «nothing waiting»
 * while the inbox shows quotes to price. Only items with a real action are kept.
 */
async function loadInboxActions(): Promise<InboxItem[]> {
  const [fresh, active] = await Promise.all([
    apiClient.getBusinessInbox({ status: "NEW", limit: 50 }),
    apiClient.getBusinessInbox({ status: "ACTIVE", limit: 50 }),
  ]);
  const byId = new Map<string, InboxItem>();
  for (const item of [...(fresh.items ?? []), ...(active.items ?? [])]) {
    if (inboxAction(item)) byId.set(item.id, item);
  }
  return [...byId.values()];
}
const loadReturns = () => apiClient.getTraderReturns() as Promise<HomeReturn[]>;
const loadListings = () => apiClient.getListings() as Promise<HomeListing[]>;

const RETURN_WAITING = ["REQUESTED", "UNDER_REVIEW"];
const ACTION_LIMIT = 6;
const RECENT_LIMIT = 5;
const SIDE_LIST_LIMIT = 5;

function time(value: string | null | undefined): number {
  const t = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t;
}

function useItemName() {
  const { locale } = useI18n();
  return (item: { name?: string | null; nameAr?: string | null } | null | undefined) =>
    (locale === "ar" ? item?.nameAr || item?.name : item?.name || item?.nameAr) ?? "";
}

/** Retry every failed source at once. */
function retryAll(...states: LoadState<unknown>[]) {
  return () => states.filter((s) => s.error).forEach((s) => s.reload());
}

/**
 * What waits for the trader first, on every width; then the numbers with their own period
 * control, and the lists. (Phones: the numbers come before the quick actions.)
 */
export function SupplierHome({ period, periodControl }: { period: PeriodDays; periodControl: React.ReactNode }) {
  const { t, locale } = useI18n();
  const orders = useLoad(loadSubOrders);
  const returns = useLoad(loadReturns);
  const inbox = useLoad(loadInboxActions);
  const listings = useLoad(loadListings);
  const itemName = useItemName();

  const periodLabel = {
    7: t.dashboard.period7,
    30: t.dashboard.period30,
    90: t.dashboard.period90,
    365: t.dashboard.period365,
  }[period];

  const summary = useMemo(
    () => (orders.data ? summarizeSupplierOrders(orders.data, period) : null),
    [orders.data, period],
  );
  const series = useMemo(
    () => (summary ? buildSalesSeries(summary.delivered, period) : null),
    [summary, period],
  );
  const best = useMemo(() => (summary ? topProducts(summary.delivered, SIDE_LIST_LIMIT) : []), [summary]);
  const lowStock = useMemo(() => (listings.data ? lowStockListings(listings.data) : []), [listings.data]);
  const underReview = listings.data?.filter((l) => l.status === "PENDING_REVIEW").length ?? 0;

  const count = (n: number) => formatNumber(n, locale);
  const na = t.common.notAvailable;

  // ── Needs your action ─────────────────────────────────────────────
  type ActionRow = {
    key: string;
    href: string;
    title: string;
    subtitle: string;
    at: string | null | undefined;
    /** `at` is when it closes, not when it came («ينتهي بعد غد»). */
    closes?: boolean;
    tone: Tone;
    icon: React.ReactNode;
  };
  const actions: ActionRow[] = [];
  if (orders.data && returns.data && inbox.data) {
    for (const so of summary?.toShip ?? []) {
      actions.push({
        key: `ship-${so.id}`,
        href: `/dashboard/orders/${so.id}`,
        title: t.dashboard.actionShip,
        subtitle: interpolate(t.dashboard.actionOrderNumber, { number: so.order?.orderNumber ?? na }),
        at: so.assignedAt ?? so.createdAt,
        tone: "warning",
        icon: <PackageCheck />,
      });
    }
    orders.data
      .filter((so) => so.status === "DELIVERY_FAILED")
      .sort((a, b) => time(a.deliveryFailedAt ?? a.updatedAt) - time(b.deliveryFailedAt ?? b.updatedAt))
      .forEach((so) =>
        actions.push({
          key: `failed-${so.id}`,
          href: `/dashboard/orders/${so.id}`,
          title: t.dashboard.actionDeliveryFailed,
          subtitle: interpolate(t.dashboard.actionOrderNumber, { number: so.order?.orderNumber ?? na }),
          at: so.deliveryFailedAt ?? so.updatedAt,
          tone: "danger",
          icon: <PackageX />,
        }),
      );
    returns.data
      .filter((r) => RETURN_WAITING.includes(r.status))
      .sort((a, b) => time(a.requestedAt ?? a.createdAt) - time(b.requestedAt ?? b.createdAt))
      .forEach((r) =>
        actions.push({
          key: `return-${r.id}`,
          href: `/dashboard/returns/${r.id}`,
          title: t.dashboard.actionReturn,
          subtitle: interpolate(t.dashboard.actionReturnNumber, { number: r.returnNumber ?? na }),
          at: r.requestedAt ?? r.createdAt,
          tone: "warning",
          icon: <RotateCcw />,
        }),
      );
  }

  // Quotes to price, tender bids, cabin jobs and deliveries to confirm come from the
  // inbox; the order/return rows above already cover the rest (skipped by link).
  if (orders.data && returns.data && inbox.data) {
    const shown = new Set(actions.map((a) => a.href));
    for (const item of [...inbox.data].sort((a, b) => time(a.deadline ?? a.createdAt) - time(b.deadline ?? b.createdAt))) {
      if (shown.has(item.link)) continue;
      const action = inboxAction(item);
      if (!action || (item.kind === "PART_ORDER" && action === "ship")) continue;
      actions.push({
        key: `inbox-${item.id}`,
        href: item.link,
        title: t.business.inbox.v2.tags[action],
        subtitle: orderPreviewTitle(item, locale === "ar") ?? item.title,
        at: item.deadline ?? item.createdAt,
        closes: !!item.deadline,
        tone: action === "price" || action === "accept" ? "warning" : "info",
        icon: action === "confirmDelivery" ? <Truck /> : <Inbox />,
      });
    }
  }

  const recent = useMemo(
    () => [...(orders.data ?? [])].sort((a, b) => time(b.createdAt) - time(a.createdAt)).slice(0, RECENT_LIMIT),
    [orders.data],
  );

  const oldestToShip = summary?.toShip[0];
  // The two listing tiles show only when they say something; four tiles then share one line.
  const extraKpis = !listings.data || lowStock.length > 0 || underReview > 0;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* KPIs */}
      <section aria-labelledby="home-numbers" className="order-2 flex flex-col gap-3 lg:order-3 lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="home-numbers" className="text-base font-bold leading-snug">{t.dashboard.numbersTitle}</h2>
          {periodControl}
        </div>
        <div className={cn("grid grid-cols-2 gap-3", extraKpis ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
          <StatCard
            label={t.dashboard.kpiToShip}
            value={summary ? count(summary.toShip.length) : na}
            loading={orders.loading}
            icon={<PackageCheck />}
            tone={summary && summary.toShip.length > 0 ? "warning" : "neutral"}
            emphasis={Boolean(summary && summary.toShip.length > 0)}
            href="/dashboard/orders"
            hint={
              oldestToShip ? (
                interpolate(t.dashboard.kpiToShipHint, {
                  time: formatRelativeTime(oldestToShip.assignedAt ?? oldestToShip.createdAt, locale),
                })
              ) : summary ? (
                t.dashboard.kpiToShipNone
              ) : undefined
            }
          />
          <StatCard
            label={t.dashboard.kpiInDelivery}
            value={summary ? count(summary.inDeliveryCount) : na}
            loading={orders.loading}
            icon={<Truck />}
            tone="info"
            href="/dashboard/orders"
            hint={t.dashboard.kpiInDeliveryHint}
          />
          <StatCard
            label={t.dashboard.kpiDelivered}
            value={summary ? count(summary.delivered.length) : na}
            loading={orders.loading}
            icon={<CheckCircle2 />}
            tone="success"
            hint={periodLabel}
          />
          <StatCard
            label={t.dashboard.kpiSales}
            value={summary ? <Money amount={summary.sales} /> : na}
            loading={orders.loading}
            icon={<Wallet />}
            tone="primary"
            hint={t.dashboard.kpiSalesHint}
          />
          {listings.data && lowStock.length === 0 ? null : (
          <StatCard
            label={t.dashboard.kpiLowStock}
            value={listings.data ? count(lowStock.length) : na}
            loading={listings.loading}
            icon={<Boxes />}
            tone={lowStock.length > 0 ? "danger" : "neutral"}
            emphasis={lowStock.length > 0}
            href="/dashboard/listings"
            hint={t.dashboard.kpiLowStockHint}
          />
          )}
          {listings.data && underReview === 0 ? null : (
          <StatCard
            label={t.dashboard.kpiUnderReview}
            value={listings.data ? count(underReview) : na}
            loading={listings.loading}
            icon={<ClipboardCheck />}
            tone={underReview > 0 ? "info" : "neutral"}
            href="/dashboard/listings"
            hint={t.dashboard.kpiUnderReviewHint}
          />
          )}
        </div>
      </section>

      {/* Needs your action */}
        <Section
          className="order-1 lg:col-span-2"
          title={t.dashboard.actionTitle}
          description={
            actions.length > 0
              ? interpolate(t.dashboard.actionCount, { count: count(actions.length) })
              : t.dashboard.actionDescription
          }
          icon={<AlertTriangle />}
          flush
          actions={
            actions.length > 0 ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard/inbox">
                  {actions.length > ACTION_LIMIT
                    ? interpolate(t.dashboard.viewAllCount, { count: count(actions.length) })
                    : t.dashboard.actionOpenInbox}
                </Link>
              </Button>
            ) : undefined
          }
        >
          {orders.error || returns.error || inbox.error ? (
            <ErrorState
              compact
              className="m-4 sm:m-5"
              error={orders.error ?? returns.error ?? inbox.error}
              onRetry={retryAll(orders, returns, inbox)}
            />
          ) : orders.loading || returns.loading || inbox.loading ? (
            <LoadingState variant="list" count={3} className="p-4 sm:p-5" />
          ) : actions.length === 0 ? (
            <EmptyState
              compact
              className="m-4 border-0 sm:m-5"
              icon={<CheckCircle2 />}
              title={t.dashboard.actionEmptyTitle}
              description={t.dashboard.actionEmptyDescription}
            />
          ) : (
            <ul className="divide-y divide-border">
              {actions.slice(0, ACTION_LIMIT).map((row) => (
                <li key={row.key}>
                  <Link
                    href={row.href}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface focus-visible:bg-surface focus-visible:outline-none sm:px-5"
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded [&_svg]:size-4",
                        TONE_SOFT_CLASSES[row.tone],
                      )}
                      aria-hidden="true"
                    >
                      {row.icon}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-medium text-foreground">{row.title}</span>
                      <span className="truncate text-xs text-muted-foreground">{row.subtitle}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {row.closes ? `${t.dashboard.closes} ` : ""}
                      <DateText value={row.at} relative />
                    </span>
                    <ArrowLeft className="size-4 shrink-0 text-muted-foreground ltr:rotate-180" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* Quick actions */}
        <Section className="order-3 lg:order-2" title={t.dashboard.quickActions}>
          <div className="flex flex-col gap-2">
            <Button asChild className="justify-start">
              <Link href="/dashboard/listings/new">
                <PackagePlus aria-hidden="true" />
                {t.dashboard.addNewListing}
              </Link>
            </Button>
            <Button variant="outline" asChild className="justify-start">
              <Link href="/dashboard/item-requests">
                <FilePlus2 aria-hidden="true" />
                {t.dashboard.requestItem}
              </Link>
            </Button>
            <Button variant="outline" asChild className="justify-start">
              <Link href="/dashboard/orders">
                <ShoppingBag aria-hidden="true" />
                {t.dashboard.viewOrders}
              </Link>
            </Button>
          </div>
        </Section>

        {/* Sales chart */}
        <Section
          className="order-4 lg:col-span-2"
          title={t.dashboard.salesChartTitle}
          description={`${t.dashboard.salesChartDescription} · ${periodLabel}`}
          icon={<TrendingUp />}
        >
          {orders.error ? (
            <ErrorState compact error={orders.error} onRetry={orders.reload} />
          ) : orders.loading || !series ? (
            <Skeleton className="h-64 w-full sm:h-72" />
          ) : (
            <SalesChart points={series.points} granularity={series.granularity} />
          )}
        </Section>

        {/* Top products */}
        <Section className="order-4" title={t.dashboard.topProducts} description={t.dashboard.topProductsDescription} flush>
          {orders.error ? (
            <ErrorState compact className="m-4 sm:m-5" error={orders.error} onRetry={orders.reload} />
          ) : orders.loading ? (
            <LoadingState variant="list" count={3} className="p-4 sm:p-5" />
          ) : best.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-5">
              {t.dashboard.topProductsEmpty}
            </p>
          ) : (
            <ol className="flex flex-col gap-3 p-4 sm:p-5">
              {best.map((product, index) => {
                const share = best[0].amount > 0 ? (product.amount / best[0].amount) * 100 : 0;
                return (
                  <li key={product.itemId} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-baseline gap-2">
                        <span className="numeric text-xs text-muted-foreground">{count(index + 1)}</span>
                        <span className="truncate font-medium text-foreground">{itemName(product)}</span>
                      </span>
                      <Money amount={product.amount} className="shrink-0 font-semibold" />
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {interpolate(t.dashboard.unitsSold, { count: count(product.quantity) })}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </Section>

        {/* Recent orders */}
        <Section
          className="order-4 lg:col-span-2"
          title={t.dashboard.recentOrders}
          icon={<ShoppingBag />}
          actions={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/orders">
                {t.common.viewAll}
                <ArrowLeft className="ltr:rotate-180" aria-hidden="true" />
              </Link>
            </Button>
          }
        >
          {orders.error ? (
            <ErrorState compact error={orders.error} onRetry={orders.reload} />
          ) : orders.loading ? (
            <LoadingState variant="list" count={3} />
          ) : (
            <ResponsiveTable
              data={recent}
              getRowKey={(so) => so.id}
              rowHref={(so) => `/dashboard/orders/${so.id}`}
              empty={
                <EmptyState
                  compact
                  className="border-0"
                  icon={<ShoppingBag />}
                  title={t.dashboard.recentOrdersEmptyTitle}
                  description={t.dashboard.recentOrdersEmptyDescription}
                />
              }
              columns={[
                {
                  key: "order",
                  header: t.dashboard.colOrder,
                  cell: (so) => <bdi dir="ltr">{so.order?.orderNumber ?? na}</bdi>,
                  mobile: "title",
                },
                {
                  key: "date",
                  header: t.dashboard.colDate,
                  cell: (so) => <DateText value={so.createdAt} />,
                  mobile: "subtitle",
                },
                {
                  key: "items",
                  header: t.dashboard.colItems,
                  cell: (so) =>
                    interpolate(t.dashboard.itemsCount, { count: count(so.subOrderItems?.length ?? 0) }),
                },
                {
                  key: "amount",
                  header: t.dashboard.colYourAmount,
                  cell: (so) => <Money amount={supplierAmount(so)} />,
                  className: "text-end",
                },
                {
                  key: "status",
                  header: t.dashboard.colStatus,
                  cell: (so) => <StatusBadge kind="subOrder" status={so.status} />,
                  mobile: "badge",
                },
              ]}
            />
          )}
        </Section>

        {/* Low stock */}
        <Section className="order-4" title={t.dashboard.lowStockTitle} description={t.dashboard.lowStockDescription} flush>
          {listings.error ? (
            <ErrorState compact className="m-4 sm:m-5" error={listings.error} onRetry={listings.reload} />
          ) : listings.loading ? (
            <LoadingState variant="list" count={3} className="p-4 sm:p-5" />
          ) : lowStock.length === 0 ? (
            <EmptyState
              compact
              className="m-4 border-0 sm:m-5"
              icon={<Boxes />}
              title={t.dashboard.lowStockEmptyTitle}
              description={t.dashboard.lowStockEmptyDescription}
            />
          ) : (
            <ul className="divide-y divide-border">
              {lowStock.slice(0, SIDE_LIST_LIMIT).map((listing) => {
                const stock = listing.stock ?? 0;
                const min = listing.item?.minStock ?? 0;
                return (
                  <li key={listing.id}>
                    <Link
                      href={`/dashboard/listings/${listing.id}/edit`}
                      aria-label={`${t.dashboard.updateStock}: ${itemName(listing.item)}`}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface focus-visible:bg-surface focus-visible:outline-none sm:px-5"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-sm font-medium text-foreground">
                          {itemName(listing.item)}
                        </span>
                        {min > 0 ? (
                          <span className="text-xs text-muted-foreground">
                            {interpolate(t.dashboard.minStock, { count: count(min) })}
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          stock <= 0 ? TONE_SOFT_CLASSES.danger : TONE_SOFT_CLASSES.warning,
                        )}
                      >
                        {stock <= 0
                          ? t.dashboard.outOfStock
                          : interpolate(t.dashboard.stockLeft, { count: count(stock) })}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
    </div>
  );
}

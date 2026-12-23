"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Factory,
  Inbox,
  Tags,
  Truck,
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
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import {
  nearestDeadline,
  periodStart,
  priceBookCompleteness,
  type PeriodDays,
  type PriceBookLike,
} from "@/lib/dashboard-metrics";
import { interpolate, useI18n } from "@/lib/i18n";
import { formatNumber, formatRelativeTime } from "@/lib/utils";

import { useLoad } from "./use-load";

interface HomeOffer {
  offerId: string;
  offeredAt?: string | null;
  respondBy?: string | null;
  /** What the factory is paid for the job (never the customer total). */
  yourPrice?: number | string | null;
  order?: { id: string; orderNumber?: string | null } | null;
}

interface HomeCabinOrder {
  id: string;
  orderNumber?: string | null;
  status: string;
  /** The factory's own price, set on acceptance. */
  manufacturerPrice?: number | string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  deliveredAt?: string | null;
}

const loadOffers = () => apiClient.getOfferedCabinOrders() as Promise<HomeOffer[]>;
const loadOrders = () => apiClient.getCabinOrders() as unknown as Promise<HomeCabinOrder[]>;
const loadPriceBook = () => apiClient.getCabinPriceBook() as Promise<PriceBookLike>;

const IN_PRODUCTION = ["CONFIRMED", "PROCESSING"];
const LIST_LIMIT = 5;

function time(value: string | null | undefined): number {
  const t = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t;
}

/** The offers waiting for an answer first, then the numbers with their own period control. */
export function FactoryHome({ period, periodControl }: { period: PeriodDays; periodControl: React.ReactNode }) {
  const { t, locale } = useI18n();
  const offers = useLoad(loadOffers);
  const orders = useLoad(loadOrders);
  const priceBook = useLoad(loadPriceBook);

  const periodLabel = {
    7: t.dashboard.period7,
    30: t.dashboard.period30,
    90: t.dashboard.period90,
    365: t.dashboard.period365,
  }[period];
  const count = (n: number) => formatNumber(n, locale);
  const na = t.common.notAvailable;

  const openOffers = useMemo(
    () => [...(offers.data ?? [])].sort((a, b) => time(a.respondBy) - time(b.respondBy)),
    [offers.data],
  );
  const deadline = nearestDeadline(openOffers);

  const stats = useMemo(() => {
    if (!orders.data) return null;
    const since = periodStart(period).getTime();
    return {
      inProduction: orders.data.filter((o) => IN_PRODUCTION.includes(o.status)).length,
      shipped: orders.data.filter((o) => o.status === "SHIPPED").length,
      delivered: orders.data.filter(
        (o) => o.status === "DELIVERED" && time(o.deliveredAt ?? o.updatedAt ?? o.createdAt) >= since,
      ).length,
      recent: [...orders.data].sort((a, b) => time(b.createdAt) - time(a.createdAt)).slice(0, LIST_LIMIT),
    };
  }, [orders.data, period]);

  const pricing = priceBook.data ? priceBookCompleteness(priceBook.data) : null;
  const pricingKnown = pricing !== null && pricing.total > 0;
  const pricingRatio = pricingKnown ? pricing.priced / pricing.total : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-labelledby="home-numbers" className="order-2 flex flex-col gap-3 lg:order-3 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="home-numbers" className="text-base font-bold leading-snug">{t.dashboard.numbersTitle}</h2>
            {periodControl}
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard
              label={t.dashboard.kpiOpenOffers}
              value={offers.data ? count(openOffers.length) : na}
              loading={offers.loading}
              icon={<Inbox />}
              tone={openOffers.length > 0 ? "warning" : "neutral"}
              emphasis={openOffers.length > 0}
              href="/dashboard/cabin-orders"
              hint={
                deadline
                  ? interpolate(t.dashboard.kpiOpenOffersHint, { time: formatRelativeTime(deadline, locale) })
                  : offers.data
                    ? t.dashboard.kpiOpenOffersNone
                    : undefined
              }
            />
            <StatCard
              label={t.dashboard.kpiInProduction}
              value={stats ? count(stats.inProduction) : na}
              loading={orders.loading}
              icon={<Factory />}
              tone="info"
              href="/dashboard/cabin-orders"
              hint={t.dashboard.kpiInProductionHint}
            />
            <StatCard
              label={t.dashboard.kpiShipped}
              value={stats ? count(stats.shipped) : na}
              loading={orders.loading}
              icon={<Truck />}
              tone="info"
              href="/dashboard/cabin-orders"
              hint={t.dashboard.kpiShippedHint}
            />
            <StatCard
              label={t.dashboard.kpiDelivered}
              value={stats ? count(stats.delivered) : na}
              loading={orders.loading}
              icon={<CheckCircle2 />}
              tone="success"
              hint={periodLabel}
            />
            <StatCard
              label={pricingKnown ? t.dashboard.kpiPricing : t.dashboard.kpiPricingReview}
              value={
                pricingKnown
                  ? formatNumber(pricingRatio, locale, { style: "percent", maximumFractionDigits: 0 })
                  : na
              }
              loading={priceBook.loading}
              icon={<Tags />}
              tone={pricingKnown && pricingRatio >= 1 ? "success" : "warning"}
              href="/dashboard/cabin-catalog"
              hint={
                pricingKnown
                  ? interpolate(t.dashboard.kpiPricingHint, {
                      priced: count(pricing.priced),
                      total: count(pricing.total),
                    })
                  : priceBook.error
                    ? t.dashboard.kpiPricingReviewHint
                    : undefined
              }
            />
          </div>
        </section>
        <Section
          className="order-1 lg:col-span-2"
          title={t.dashboard.offersTitle}
          description={t.dashboard.offersDescription}
          icon={<Inbox />}
          flush
          actions={
            openOffers.length > 0 ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard/cabin-orders">
                  {t.dashboard.viewOffers}
                  <ArrowLeft className="ltr:rotate-180" aria-hidden="true" />
                </Link>
              </Button>
            ) : undefined
          }
        >
          {offers.error ? (
            <ErrorState compact className="m-4 sm:m-5" error={offers.error} onRetry={offers.reload} />
          ) : offers.loading ? (
            <LoadingState variant="list" count={3} className="p-4 sm:p-5" />
          ) : openOffers.length === 0 ? (
            <EmptyState
              compact
              className="m-4 border-0 sm:m-5"
              icon={<Inbox />}
              title={t.dashboard.offersEmptyTitle}
              description={t.dashboard.offersEmptyDescription}
            />
          ) : (
            <ul className="divide-y divide-border">
              {openOffers.slice(0, LIST_LIMIT).map((offer) => (
                <li key={offer.offerId}>
                  <Link
                    href="/dashboard/cabin-orders"
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface focus-visible:bg-surface focus-visible:outline-none sm:px-5"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-medium text-foreground">
                        {interpolate(t.dashboard.cabinOrderNumber, { number: offer.order?.orderNumber ?? na })}
                      </span>
                      {offer.respondBy ? (
                        <span className="truncate text-xs text-warning">
                          {interpolate(t.dashboard.offerRespondBy, {
                            time: formatRelativeTime(offer.respondBy, locale),
                          })}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="text-xs text-muted-foreground">{t.dashboard.colYourPrice}</span>
                      <Money amount={offer.yourPrice} className="text-sm font-semibold" />
                    </span>
                    <ArrowLeft className="size-4 shrink-0 text-muted-foreground ltr:rotate-180" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section className="order-3 lg:order-2" title={t.dashboard.quickActions}>
          <div className="flex flex-col gap-2">
            <Button asChild className="justify-start">
              <Link href="/dashboard/cabin-orders">
                <ClipboardList aria-hidden="true" />
                {t.dashboard.viewCabinOrders}
              </Link>
            </Button>
            <Button variant="outline" asChild className="justify-start">
              <Link href="/dashboard/cabin-catalog">
                <Boxes aria-hidden="true" />
                {t.dashboard.manageCabinCatalog}
              </Link>
            </Button>
          </div>
        </Section>

        <Section
          className="order-4 lg:col-span-3"
          title={t.dashboard.recentCabinOrders}
          icon={<ClipboardList />}
          actions={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/cabin-orders">
                {t.common.viewAll}
                <ArrowLeft className="ltr:rotate-180" aria-hidden="true" />
              </Link>
            </Button>
          }
        >
          {orders.error ? (
            <ErrorState compact error={orders.error} onRetry={orders.reload} />
          ) : orders.loading || !stats ? (
            <LoadingState variant="list" count={3} />
          ) : (
            <ResponsiveTable
              data={stats.recent}
              getRowKey={(o) => o.id}
              rowHref={(o) => `/dashboard/cabin-orders/${o.id}`}
              empty={
                <EmptyState
                  compact
                  className="border-0"
                  icon={<ClipboardList />}
                  title={t.dashboard.recentCabinOrdersEmptyTitle}
                  description={t.dashboard.recentCabinOrdersEmptyDescription}
                />
              }
              columns={[
                {
                  key: "order",
                  header: t.dashboard.colOrder,
                  cell: (o) => <bdi dir="ltr">{o.orderNumber ?? na}</bdi>,
                  mobile: "title",
                },
                {
                  key: "date",
                  header: t.dashboard.colDate,
                  cell: (o) => <DateText value={o.createdAt} />,
                  mobile: "subtitle",
                },
                {
                  key: "price",
                  header: t.dashboard.colYourPrice,
                  cell: (o) => <Money amount={o.manufacturerPrice} />,
                  className: "text-end",
                },
                {
                  key: "status",
                  header: t.dashboard.colStatus,
                  cell: (o) => <StatusBadge kind="cabinOrder" status={o.status} />,
                  mobile: "badge",
                },
              ]}
            />
          )}
        </Section>
      </div>
    </div>
  );
}

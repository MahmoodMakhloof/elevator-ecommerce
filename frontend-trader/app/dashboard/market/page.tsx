"use client";

import * as React from "react";
import Link from "next/link";
import { BarChart3, ImageOff, Loader2, MessageCircle, Settings2, Star, Zap } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { DataTable, DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader } from "@/components/portal";
import { useFlip } from "@/components/portal/use-flip";
import { Button } from "@/components/ui/button";
import { UsageMeter } from "@/components/market/UsageMeter";
import { useBusinessRole } from "@/lib/business-role";
import { apiClient } from "@/lib/api/client";
import { pluralize } from "@/lib/catalog";
import { interpolate, useI18n } from "@/lib/i18n";
import { appendPage, mergeFirstPage } from "@/lib/inbox";
import { formatMoney, placeLabel, type InboxItem, type InboxTab, type MarketStats } from "@/lib/market";
import { useV11 } from "@/lib/i18n/v11";
import { useManagedMarket } from "@/lib/use-managed-market";
import { useTraderReportCopy } from "@/lib/i18n/trader-report";

const POLL_MS = 30_000;
/** Same page size as the business app's full list (trader/market.tsx). */
const PAGE_SIZE = 20;

/**
 * Part requests sent to this trader, newest first, paged like the app: page n of 20 on
 * «عرض المزيد»; the live refresh re-reads page 1 only and merges it over what is shown.
 */
export default function MarketInboxPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <MarketInbox />
    </RoleGate>
  );
}

function MarketInbox() {
  const isOwner = useBusinessRole() === "OWNER";
  const { t, locale } = useI18n();
  const managed = useManagedMarket();
  const m = t.market;
  const v11 = useV11();
  const reportCopy = useTraderReportCopy();
  const statusLabel = (s: NonNullable<InboxItem["status"]>) =>
    ({ OPEN: m.statusOpen, CLOSED: m.statusClosed, EXPIRED: m.statusExpired, CANCELLED: m.statusCancelled })[s];
  const [tab, setTab] = React.useState<InboxTab>("new");
  const [stats, setStats] = React.useState<MarketStats | null>(null);
  const [items, setItems] = React.useState<InboxItem[] | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [hasCategories, setHasCategories] = React.useState(true);
  // Per-tab totals when the backend sends them (optional `counts`).
  const [counts, setCounts] = React.useState<Partial<Record<InboxTab, number>> | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  useFlip(listRef, (items ?? []).map((r) => r.id).join(","));
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [moreError, setMoreError] = React.useState<unknown>(null);
  // Answers for a previous tab are dropped.
  const generation = React.useRef(0);

  /** Page 1: replaces the list on the first load, merges over it on a poll. */
  const load = React.useCallback(
    async (initial = false) => {
      const gen = generation.current;
      try {
        const r = await apiClient.getMarketInbox(tab, 1, PAGE_SIZE);
        if (gen !== generation.current) return;
        const fresh: InboxItem[] = r.items ?? [];
        setItems((prev) => (initial ? fresh : mergeFirstPage(prev, fresh, PAGE_SIZE)));
        setTotal(typeof r.total === "number" ? r.total : fresh.length);
        if (r.counts) setCounts(r.counts);
        setError(null);
      } catch (err) {
        if (gen === generation.current && initial) setError(err);
      }
    },
    [tab],
  );

  const loadMore = async () => {
    if (loadingMore) return;
    const gen = generation.current;
    const next = page + 1;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const r = await apiClient.getMarketInbox(tab, next, PAGE_SIZE);
      if (gen !== generation.current) return;
      setItems((prev) => appendPage(prev ?? [], r.items ?? []));
      if (typeof r.total === "number") setTotal(r.total);
      setPage(next);
    } catch (err) {
      if (gen === generation.current) setMoreError(err);
    } finally {
      if (gen === generation.current) setLoadingMore(false);
    }
  };

  const hasMore = items !== null && items.length < total;

  React.useEffect(() => {
    generation.current += 1;
    setItems(null);
    setTotal(0);
    setPage(1);
    setMoreError(null);
    setLoadingMore(false);
    void load(true);
    // Ended requests and past offers do not change: no live refresh there.
    if (tab === "closed" || tab === "history") return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  React.useEffect(() => {
    apiClient
      .getMarketStats()
      .then(setStats)
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    apiClient
      .getMarketCategories()
      .then((c) => setHasCategories(c.length > 0))
      .catch(() => undefined);
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader
        title={m.title}
        description={managed ? m.managed.subtitle : m.subtitle}
        actions={
          // The plan page is reached from the usage meter below, which only
          // shows when the profit switch is on (phase ≠ OPEN). Categories and
          // countries are the owner's (team members only answer requests).
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/dashboard/market/chat">
                <MessageCircle className="size-4" />
                المحادثات
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/market/report">
                <BarChart3 className="size-4" />
                {reportCopy.link}
              </Link>
            </Button>
            {isOwner ? (
              <Button asChild variant="outline">
                <Link href="/dashboard/market/settings">
                  <Settings2 className="size-4" />
                  {m.settings}
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Profit switch (phase ≠ OPEN): «استخدمت ٧ من ٢٠ عرضًا هذا الشهر». */}
      <UsageMeter />

      {!hasCategories && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950">
          <div>
            <p className="font-semibold">{m.noCategoriesTitle}</p>
            <p className="text-muted-foreground">{m.noCategoriesBody}</p>
          </div>
          {isOwner ? (
            <Button asChild>
              <Link href="/dashboard/market/settings">{m.chooseCategories}</Link>
            </Button>
          ) : null}
        </div>
      )}

      {stats && <StatsRow stats={stats} managed={managed} />}

      <FilterTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "new", label: m.tabNew, count: counts?.new },
          { value: "offered", label: m.tabOffered, count: counts?.offered },
          { value: "closed", label: m.tabClosed, count: counts?.closed },
          { value: "history", label: m.tabHistory, count: counts?.history },
        ]}
      />

      {error ? (
        <ErrorState error={error} onRetry={() => void load(true)} />
      ) : !items ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Zap className="size-6" />}
          title={tab === "new" ? m.emptyNew : tab === "offered" ? m.emptyOffered : tab === "closed" ? m.emptyClosed : m.emptyHistory}
          description={tab === "new" ? m.emptyNewHint : undefined}
        />
      ) : (
        // v7 motion: requests brought by polling drop in, re-ordered rows glide (useFlip; visual only).
        <div ref={listRef}>
        <DataTable
          caption={m.title}
          data={items}
          getRowKey={(r) => r.id}
          rowHref={(r) => `/dashboard/market/${r.id}`}
          rowAccent={(r) => !r.seen && (!r.status || r.status === "OPEN") && !r.myOffer}
          columns={[
            {
              key: "request",
              header: m.requestColumn,
              mobile: "title",
              cell: (r) => (
                <span className="flex items-center gap-3">
                  {r.images?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.images[0]} alt="" className="size-10 shrink-0 rounded-lg bg-muted object-cover" loading="lazy" />
                  ) : (
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <ImageOff className="size-5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-semibold">{r.title}</span>
                    {(r.batchSize ?? 1) > 1 ? (
                      <span className="w-fit rounded-xs bg-action-soft px-2 py-0.5 text-xs font-semibold text-action-text">
                        {v11.inBatch(r.batchSize ?? 2)}
                      </span>
                    ) : null}
                    <span className="truncate text-xs font-normal text-muted-foreground">
                      {placeLabel(r, locale)}
                      {(r.lineCount ?? 1) > 1
                        ? ` · ${pluralize(r.lineCount ?? 1, t.business.inbox.v2.lines, locale)}`
                        : r.quantity > 1
                          ? ` · ${pluralize(r.quantity, t.business.inbox.v2.pieces, locale)}`
                          : ""}
                    </span>
                  </span>
                </span>
              ),
            },
            {
              key: "needed",
              header: m.neededColumn,
              mobile: "badge",
              cell: (r) => {
                const ended = r.status && r.status !== "OPEN";
                const deal = r.myOffer?.deal;
                const [label, tone] = deal?.status === "CONFIRMED"
                  ? [m.dealConfirmed, "bg-success-soft text-success"]
                  : deal?.status === "LOST"
                    ? [m.dealLost, "bg-muted text-muted-foreground"]
                    : ended
                      ? [statusLabel(r.status!), "bg-muted text-muted-foreground"]
                      : r.myOffer?.status === "ACTIVE"
                        ? [r.myOffer.contacted && !managed ? m.contactedBadge : m.offerSent, r.myOffer.contacted && !managed ? "bg-success-soft text-success" : "bg-action-soft text-action-text"]
                        : r.myOffer
                          ? [r.myOffer.status === "WITHDRAWN" ? m.offerStatusWithdrawn : m.offerStatusExpired, "bg-muted text-muted-foreground"]
                          : [m.priceNow, "bg-ink text-ink-foreground"];
                return <span className={`inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${tone}`}>{label}</span>;
              },
            },
            {
              key: "who",
              header: m.whoTitle,
              cell: (r) => (
                <span className="inline-flex flex-col gap-0.5">
                  <span className="inline-flex w-fit whitespace-nowrap rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {r.requester?.proType === "TECHNICIAN" ? m.who.TECHNICIAN : r.requester?.proType === "COMPANY" ? m.who.COMPANY : m.who.CUSTOMER}
                  </span>
                </span>
              ),
            },
            {
              key: "received",
              header: m.receivedColumn,
              cell: (r) => <DateText value={r.createdAt} relative className="text-muted-foreground tabular" />,
            },
            {
              key: "offers",
              header: m.offersColumn,
              mobile: "hidden",
              className: "text-end",
              cell: (r) => <span className="tabular text-muted-foreground">{r.offersCount}</span>,
            },
            {
              key: "price",
              header: m.priceColumn,
              className: "text-end",
              cell: (r) => {
                const deal = r.myOffer?.deal;
                if (deal?.status === "CONFIRMED" && deal.amount != null)
                  return <span className="price-ltr font-bold text-success">{formatMoney(deal.amount, deal.currency ?? r.myOffer!.currency, r.country.currencyDecimals, locale)}</span>;
                if (!r.myOffer) return <span className="text-muted-foreground">—</span>;
                return (
                  <span className={`price-ltr font-bold ${r.myOffer.status === "ACTIVE" ? "" : "text-muted-foreground line-through"}`}>
                    {formatMoney(r.myOffer.minPrice, r.myOffer.currency, r.country.currencyDecimals, locale)}
                  </span>
                );
              },
            },
          ]}
        />
        </div>
      )}

      {items && items.length > 0 ? (
        moreError ? (
          <ErrorState compact error={moreError} onRetry={() => void loadMore()} />
        ) : hasMore ? (
          <div className="flex justify-center">
            <Button variant="ghost" onClick={() => void loadMore()} disabled={loadingMore} aria-busy={loadingMore}>
              {loadingMore ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {t.common.showMore}
            </Button>
          </div>
        ) : null
      ) : null}
    </div>
  );
}

/** Offers sent, requests received, response rate, customers who made contact, rating (N). */
function StatsRow({ stats, managed }: { stats: MarketStats; managed: boolean }) {
  const { t } = useI18n();
  const m = t.market;
  const cells: Array<{ label: string; value: React.ReactNode; hint?: string }> = [
    { label: m.statsOffers, value: stats.offersSent, hint: interpolate(m.last30, { count: stats.offersSent30d }) },
    { label: m.statsReceived, value: stats.requestsReceived, hint: interpolate(m.last30, { count: stats.requestsReceived30d }) },
    { label: m.statsResponse, value: stats.responseRate == null ? "—" : `${stats.responseRate}%` },
    // Managed market: customers never contact the supplier, so the figure would always read 0.
    ...(managed ? [] : [{ label: m.statsContacted, value: stats.contacted, hint: stats.contactRate == null ? undefined : `${stats.contactRate}%` }]),
    ...(stats.confirmedDeals ? [{ label: m.statsDeals, value: stats.confirmedDeals }] : []),
    {
      label: m.statsRating,
      value: (
        <span className="inline-flex items-center gap-1">
          <Star className="size-4 fill-amber-400 text-amber-400" />
          {stats.ratingCount ? stats.rating.toFixed(1) : "—"}
          <span className="text-xs font-normal text-muted-foreground">{interpolate(m.ratingCount, { count: stats.ratingCount })}</span>
        </span>
      ),
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      {cells.map((c) => (
        <div key={c.label} className="rounded-2xl bg-card p-4 shadow-1">
          <p className="text-xs text-muted-foreground">{c.label}</p>
          <p className="text-lg font-bold tabular">{c.value}</p>
          {c.hint && <p className="text-xs text-muted-foreground">{c.hint}</p>}
        </div>
      ))}
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { ImageOff, Settings2, Star, Zap } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { UsageMeter } from "@/components/market/UsageMeter";
import { RequesterBadge } from "@/components/market/RequesterBadge";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import { flag, formatMoney, placeLabel, type InboxItem, type InboxTab, type MarketStats } from "@/lib/market";

const POLL_MS = 30_000;

/** Part requests sent to this trader, newest first; refreshes while open. */
export default function MarketInboxPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <MarketInbox />
    </RoleGate>
  );
}

function MarketInbox() {
  const { t, locale } = useI18n();
  const m = t.market;
  const statusLabel = (s: NonNullable<InboxItem["status"]>) =>
    ({ OPEN: m.statusOpen, CLOSED: m.statusClosed, EXPIRED: m.statusExpired, CANCELLED: m.statusCancelled })[s];
  const [tab, setTab] = React.useState<InboxTab>("new");
  const [stats, setStats] = React.useState<MarketStats | null>(null);
  const [items, setItems] = React.useState<InboxItem[] | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [hasCategories, setHasCategories] = React.useState(true);

  const load = React.useCallback(async () => {
    try {
      const r = await apiClient.getMarketInbox(tab);
      setItems(r.items);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [tab]);

  React.useEffect(() => {
    setItems(null);
    void load();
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
        description={m.subtitle}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/dashboard/market/plan">{m.plan}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/market/settings">
                <Settings2 className="size-4" />
                {m.settings}
              </Link>
            </Button>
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
          <Button asChild>
            <Link href="/dashboard/market/settings">{m.chooseCategories}</Link>
          </Button>
        </div>
      )}

      {stats && <StatsRow stats={stats} />}

      <FilterTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "new", label: m.tabNew },
          { value: "offered", label: m.tabOffered },
          { value: "closed", label: m.tabClosed },
          { value: "history", label: m.tabHistory },
        ]}
      />

      {error ? (
        <ErrorState error={error} onRetry={() => void load()} />
      ) : !items ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Zap className="size-6" />}
          title={tab === "new" ? m.emptyNew : tab === "offered" ? m.emptyOffered : tab === "closed" ? m.emptyClosed : m.emptyHistory}
          description={tab === "new" ? m.emptyNewHint : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {items.map((r) => (
            <li key={r.id}>
              <Link
                href={`/dashboard/market/${r.id}`}
                className={`flex gap-4 rounded-lg border bg-card p-4 transition-colors hover:bg-muted/40 ${!r.seen ? "border-primary/50" : ""}`}
              >
                {r.images?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.images[0]} alt="" className="size-16 shrink-0 rounded-md object-cover" />
                ) : (
                  <span className="flex size-16 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <ImageOff className="size-5" />
                  </span>
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{r.title}</p>
                    {r.status && r.status !== "OPEN" ? (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{statusLabel(r.status)}</span>
                    ) : (
                      !r.seen && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{m.newBadge}</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {flag(r.countryCode)} {placeLabel(r, locale)} · <DateText value={r.createdAt} relative />
                    {(r.lineCount ?? 1) > 1 ? (
                      <> · {interpolate(m.linesTitle, { count: r.lineCount ?? 1 })}</>
                    ) : (
                      r.quantity > 1 && <> · {interpolate(m.quantity, { count: r.quantity })}</>
                    )}
                  </p>
                  <RequesterBadge requester={r.requester} />
                  <p className="text-sm">
                    {r.myOffer?.contacted && (
                      <span className="me-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                        {m.contactedBadge}
                      </span>
                    )}
                    {/* Deal confirmation: the customer said they bought from me / elsewhere. */}
                    {r.myOffer?.deal?.status === "CONFIRMED" && (
                      <span className="me-2 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">
                        {r.myOffer.deal.amount != null
                          ? interpolate(m.dealConfirmedAmount, { amount: formatMoney(r.myOffer.deal.amount, r.myOffer.deal.currency ?? r.myOffer.currency, r.country.currencyDecimals, locale) })
                          : m.dealConfirmed}
                      </span>
                    )}
                    {r.myOffer?.deal?.status === "LOST" && <span className="me-2 text-xs text-muted-foreground">{m.dealLost}</span>}
                    {r.myOffer && r.myOffer.status !== "ACTIVE" && (tab === "history" || tab === "closed") ? (
                      <span className="text-muted-foreground">
                        {interpolate(m.yourOffer, {
                          price: formatMoney(r.myOffer.minPrice, r.myOffer.currency, r.country.currencyDecimals, locale),
                        })}{" "}
                        · {r.myOffer.status === "WITHDRAWN" ? m.offerStatusWithdrawn : m.offerStatusExpired}
                      </span>
                    ) : r.myOffer && r.myOffer.status === "ACTIVE" ? (
                      <span className="font-semibold text-primary">
                        {interpolate(m.yourOffer, {
                          price: formatMoney(r.myOffer.minPrice, r.myOffer.currency, r.country.currencyDecimals, locale),
                        })}
                      </span>
                    ) : r.offersCount > 0 ? (
                      <span className="text-muted-foreground">{interpolate(m.offers, { count: r.offersCount })}</span>
                    ) : (
                      <span className="font-medium text-emerald-600">{m.noOffersYet}</span>
                    )}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Offers sent, requests received, response rate, customers who made contact, rating (N). */
function StatsRow({ stats }: { stats: MarketStats }) {
  const { t } = useI18n();
  const m = t.market;
  const cells: Array<{ label: string; value: React.ReactNode; hint?: string }> = [
    { label: m.statsOffers, value: stats.offersSent, hint: interpolate(m.last30, { count: stats.offersSent30d }) },
    { label: m.statsReceived, value: stats.requestsReceived, hint: interpolate(m.last30, { count: stats.requestsReceived30d }) },
    { label: m.statsResponse, value: stats.responseRate == null ? "—" : `${stats.responseRate}%` },
    { label: m.statsContacted, value: stats.contacted, hint: stats.contactRate == null ? undefined : `${stats.contactRate}%` },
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
        <div key={c.label} className="rounded-lg border bg-card p-3">
          <p className="text-xs text-muted-foreground">{c.label}</p>
          <p className="text-lg font-bold">{c.value}</p>
          {c.hint && <p className="text-xs text-muted-foreground">{c.hint}</p>}
        </div>
      ))}
    </div>
  );
}

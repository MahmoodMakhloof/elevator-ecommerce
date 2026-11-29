"use client";

import * as React from "react";
import Link from "next/link";
import { ImageOff, Settings2, Zap } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { RequesterBadge } from "@/components/market/RequesterBadge";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import { flag, formatMoney, placeLabel, type InboxItem } from "@/lib/market";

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
  const [tab, setTab] = React.useState<"new" | "offered">("new");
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
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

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
          <Button asChild variant="outline">
            <Link href="/dashboard/market/settings">
              <Settings2 className="size-4" />
              {m.settings}
            </Link>
          </Button>
        }
      />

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

      <FilterTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "new", label: m.tabNew },
          { value: "offered", label: m.tabOffered },
        ]}
      />

      {error ? (
        <ErrorState error={error} onRetry={() => void load()} />
      ) : !items ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Zap className="size-6" />}
          title={tab === "new" ? m.emptyNew : m.emptyOffered}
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
                    {!r.seen && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{m.newBadge}</span>}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {flag(r.countryCode)} {placeLabel(r, locale)} · <DateText value={r.createdAt} relative />
                    {r.quantity > 1 && <> · {interpolate(m.quantity, { count: r.quantity })}</>}
                  </p>
                  <RequesterBadge requester={r.requester} />
                  <p className="text-sm">
                    {r.myOffer && r.myOffer.status === "ACTIVE" ? (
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

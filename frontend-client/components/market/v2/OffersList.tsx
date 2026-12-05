"use client";

/**
 * T-Offers: «4 عروض · مرتبة بالسعر» + sort, then one row per offer — trader
 * name (+ «سعر PRO»), the price on one vertical line (LTR, tabular), rating ·
 * confirmed deals · distance, and availability (green when today). The
 * cheapest active offer carries the 2px action border. Under the list, the
 * high–low spread in a calm amber notice.
 */
import { ArrowUpDown, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Price, formatAmount, currencyLabel } from "@/components/v2/Price";
import { Rating } from "@/components/v2/Rating";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import { bestOfferId, eta, offerIsPro, offerKm, offerPrice, priceSpread, sortOffers, type OfferSort } from "@/lib/market/offers";
import type { PartOffer } from "@/lib/market/types";
import { cn } from "@/lib/utils";

export function OffersList({
  offers,
  decimals,
  currency,
  onOpen,
  sort,
  onSort,
}: {
  offers: PartOffer[];
  decimals: number;
  currency: string;
  onOpen: (offer: PartOffer) => void;
  sort: OfferSort;
  onSort: (s: OfferSort) => void;
}) {
  const c = useV2();
  const [sortOpen, setSortOpen] = useState(false);
  const active = offers.filter((o) => o.status === "ACTIVE");
  const best = bestOfferId(offers);
  const sorted = sortOffers(offers, sort);
  const spread = priceSpread(offers);
  const hasKm = offers.some((o) => offerKm(o) !== null);
  const sorts: OfferSort[] = hasKm ? ["price", "rating", "distance"] : ["price", "rating"];
  const Chevron = c.ar ? ChevronLeft : ChevronRight;

  return (
    <section aria-labelledby="offers-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="offers-heading" className="m-0 text-sm font-semibold">
          <span className="tabular">{c.market.offersCount(active.length)}</span>
          {active.length > 1 ? ` · ${c.market.sortedBy[sort]}` : ""}
        </h2>
        {active.length > 1 && (
          <div className="relative">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              onClick={() => setSortOpen((v) => !v)}
              className="focus-ring press flex h-11 items-center gap-2 rounded-md border-[1.5px] border-border-strong bg-card px-3 text-[13px] font-semibold"
            >
              <ArrowUpDown aria-hidden className="size-4" strokeWidth={1.75} />
              {c.market.sort}
            </button>
            {sortOpen && (
              <ul
                role="listbox"
                aria-label={c.market.sortBy}
                className="v2-pop absolute end-0 top-12 z-20 m-0 flex w-48 list-none flex-col rounded-lg bg-card p-1 shadow-3"
              >
                {sorts.map((s) => (
                  <li key={s} role="option" aria-selected={sort === s}>
                    <button
                      type="button"
                      onClick={() => {
                        onSort(s);
                        setSortOpen(false);
                      }}
                      className="focus-ring flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 text-start text-sm hover:bg-muted"
                    >
                      {c.market.sortedBy[s]}
                      {sort === s ? <Check aria-hidden className="size-4 text-action-text" strokeWidth={2} /> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {sorted.map((o, i) => {
          const isBest = o.id === best;
          const expired = o.status !== "ACTIVE";
          const km = offerKm(o);
          const e = eta(o.deliveryDays);
          const meta = [
            o.trader.confirmedDeals ? c.market.deals(o.trader.confirmedDeals) : null,
            km !== null ? c.market.km(km) : null,
          ].filter(Boolean);
          return (
            <li key={o.id} className="v2-rise" style={{ ["--i" as string]: i }}>
              <button
                type="button"
                data-testid="offer-row"
                onClick={() => onOpen(o)}
                className={cn(
                  "focus-ring press grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 rounded-lg border-2 bg-card px-4 py-3 text-start shadow-1",
                  isBest ? "border-action" : "border-transparent",
                  expired && "opacity-60",
                )}
              >
                <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                  <span className="truncate">{o.trader.companyName}</span>
                  {offerIsPro(o) ? (
                    <StatusBadge tone="pro" size="sm">
                      {c.market.proPrice}
                    </StatusBadge>
                  ) : null}
                </span>
                <Price amount={offerPrice(o)} currency={o.currency || currency} decimals={decimals} size="md" className="justify-self-end" />
                <Chevron aria-hidden className="row-span-2 size-5 text-text-faint" strokeWidth={1.75} />
                <span className="flex min-w-0 flex-wrap items-center gap-x-1 text-[13px] text-muted-foreground">
                  <Rating value={o.trader.rating} />
                  {o.trader.rating > 0 && meta.length ? <span aria-hidden>·</span> : null}
                  <span className="tabular">{meta.join(" · ")}</span>
                </span>
                <span className={cn("justify-self-end text-[13px] font-medium", expired ? "text-muted-foreground" : e?.fast ? "text-success" : "text-muted-foreground")}>
                  {expired ? c.market.expiredOffer : e ? (e.fast ? c.market.availableToday : c.market.withinDays(e.days)) : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {spread !== null && (
        <p className="m-0 mt-1 rounded-md bg-signal-soft px-3 py-3 text-[13px] leading-relaxed text-signal-soft-foreground">
          {c.market.spread(`${formatAmount(spread, decimals)} ${currencyLabel(currency, c.ar)}`)}
        </p>
      )}
    </section>
  );
}

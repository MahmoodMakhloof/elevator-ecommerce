"use client";

/**
 * T-Offers: «4 عروض · مرتبة بالسعر» + sort, then one row per offer — trader
 * name (+ «سعر PRO»), the price on one vertical line (LTR, tabular), rating ·
 * confirmed deals · distance, and availability (green when today). The
 * cheapest active offer carries a 2px action ring. Under the list, the
 * high–low spread in a calm neutral notice (amber stays for what needs action).
 * v7 motion (visual only): a new offer brought by polling drops in, a re-sort
 * glides the rows (FLIP), and «أقل سعر» pops on the cheapest whenever it changes.
 */
import { useRef } from "react";
import { ArrowUpDown, BadgeCheck, Check, ChevronLeft, ChevronRight } from "lucide-react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Price, formatAmount, currencyLabel } from "@/components/v2/Price";
import { Rating } from "@/components/v2/Rating";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import { bestOfferId, eta, offerIsPro, offerKm, offerPrice, priceSpread, sortOffers, type OfferSort } from "@/lib/market/offers";
import type { PartOffer } from "@/lib/market/types";
import { cn } from "@/lib/utils";
import { useFlip } from "@/components/motion/useFlip";
import { useMotionCopy } from "@/lib/i18n/motion";

export function OffersList({
  offers,
  decimals,
  currency,
  onOpen,
  sort,
  onSort,
  compact = false,
}: {
  /** The page already says how many offers and the price spread: only the sort stays here. */
  compact?: boolean;
  offers: PartOffer[];
  decimals: number;
  currency: string;
  onOpen: (offer: PartOffer) => void;
  sort: OfferSort;
  onSort: (s: OfferSort) => void;
}) {
  const c = useV2();
  const active = offers.filter((o) => o.status === "ACTIVE");
  const best = bestOfferId(offers);
  const sorted = sortOffers(offers, sort);
  const spread = priceSpread(offers);
  const hasKm = offers.some((o) => offerKm(o) !== null);
  const sorts: OfferSort[] = ["price", "delivery", "rating", ...(hasKm ? (["distance"] as const) : [])];
  const Chevron = c.ar ? ChevronLeft : ChevronRight;
  const m = useMotionCopy();
  const listRef = useRef<HTMLUListElement>(null);
  useFlip(listRef, sorted.map((o) => o.id).join(","));

  return (
    <section aria-labelledby="offers-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="offers-heading" className="m-0 text-sm font-semibold">
          <span className={compact ? "sr-only" : "tabular"}>{c.market.offersCount(active.length)}</span>
          {active.length > 1 ? (compact ? c.market.sortedBy[sort] : ` · ${c.market.sortedBy[sort]}`) : ""}
        </h2>
        {active.length > 1 && (
          // Radix menu: focus moves into it, arrows/typeahead/Escape work, and the
          // choices are a menuitemradio group (aria-checked).
          <DropdownMenuPrimitive.Root dir={c.ar ? "rtl" : "ltr"}>
            <DropdownMenuPrimitive.Trigger
              aria-label={c.market.sortBy}
              className="focus-ring press flex h-11 items-center gap-2 rounded-md border-[1.5px] border-border-strong bg-card px-3 text-[13px] font-semibold"
            >
              <ArrowUpDown aria-hidden className="size-4" strokeWidth={1.75} />
              {c.market.sort}
            </DropdownMenuPrimitive.Trigger>
            <DropdownMenuPrimitive.Portal>
              <DropdownMenuPrimitive.Content
                data-v2
                align="end"
                sideOffset={4}
                className="v2-pop z-50 flex w-48 flex-col rounded-lg bg-card p-1 text-card-foreground shadow-3 outline-none"
              >
                <DropdownMenuPrimitive.RadioGroup value={sort} onValueChange={(v) => onSort(v as OfferSort)}>
                  {sorts.map((s) => (
                    <DropdownMenuPrimitive.RadioItem
                      key={s}
                      value={s}
                      className="flex min-h-11 cursor-pointer select-none items-center justify-between gap-2 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-muted"
                    >
                      {c.market.sortedBy[s]}
                      <DropdownMenuPrimitive.ItemIndicator>
                        <Check aria-hidden className="size-4 text-action-text" strokeWidth={2} />
                      </DropdownMenuPrimitive.ItemIndicator>
                    </DropdownMenuPrimitive.RadioItem>
                  ))}
                </DropdownMenuPrimitive.RadioGroup>
              </DropdownMenuPrimitive.Content>
            </DropdownMenuPrimitive.Portal>
          </DropdownMenuPrimitive.Root>
        )}
      </div>

      <ul ref={listRef} className="m-0 flex list-none flex-col gap-2 p-0">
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
            <li key={o.id} data-flip={o.id} className="v2-rise" style={{ ["--i" as string]: i }}>
              <button
                type="button"
                data-testid="offer-row"
                onClick={() => onOpen(o)}
                className={cn(
                  "focus-ring press grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 rounded-lg bg-card px-4 py-3 text-start",
                  // The best offer: a 2px action ring instead of the shadow (one treatment, not both).
                  isBest ? "ring-2 ring-inset ring-action" : "shadow-1",
                  expired && "opacity-60",
                )}
              >
                <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                  <span dir="auto" className="truncate">{o.trader.companyName}</span>
                  {o.trader.isVerified ? (
                    <BadgeCheck role="img" aria-label={c.market.verifiedTrader} className="size-4 shrink-0 text-action-text" strokeWidth={2} />
                  ) : null}
                  {o.trader.isFoundingTrader ? (
                    <StatusBadge tone="signal-soft" size="sm">
                      {c.market.foundingTrader}
                    </StatusBadge>
                  ) : null}
                  {o.featured ? (
                    <StatusBadge tone="signal-soft" size="sm">
                      {c.market.featuredTrader}
                    </StatusBadge>
                  ) : null}
                  {isBest && active.length > 1 ? (
                    // keyed by the cheapest offer: the pill pops again when a cheaper one takes over
                    <span key={best ?? ""} className="mx-pop shrink-0 rounded-xs bg-success-soft px-2 py-1 text-xs font-medium text-success">
                      {m.live.lowest}
                    </span>
                  ) : null}
                  {offerIsPro(o) ? (
                    <StatusBadge tone="verified" size="sm">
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
                  {o.myReview ? (
                    <span className="flex items-center gap-1">
                      <span aria-hidden>·</span>
                      {c.market.yourRating}
                      <Rating value={o.myReview.rating} className="text-foreground" />
                    </span>
                  ) : null}
                  {o.confirmedDeal ? (
                    <StatusBadge tone="success" size="sm" className="ms-1">
                      {c.market.confirmedDeal}
                    </StatusBadge>
                  ) : null}
                </span>
                <span className={cn("justify-self-end text-[13px] font-medium", expired ? "text-muted-foreground" : e?.fast ? "text-success" : "text-muted-foreground")}>
                  {expired ? c.market.expiredOffer : e ? (e.fast ? c.market.availableToday : c.market.withinDays(e.days)) : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {spread !== null && !compact && (
        <p className="m-0 mt-1 rounded-md bg-divider px-3 py-3 text-[13px] leading-relaxed text-muted-foreground">
          {c.market.spread(`${formatAmount(spread, decimals)} ${currencyLabel(currency, c.ar)}`)}
        </p>
      )}
    </section>
  );
}

"use client";

/**
 * T-Offer: the navy hero (trader, rating · confirmed deals · city, the price
 * at 34/700 with «سعر PRO»), a 2×2 facts grid, the trader's note and files,
 * the line table for multi-item requests, then the one primary action —
 * «تواصل مع التاجر» — with the off-platform line under it.
 */
import { BadgeCheck, Loader2, Phone } from "lucide-react";
import { MarketFileList } from "@/components/market/MarketFiles";
import { OfferLinesTable, useCoverageLabel } from "@/components/market/QuoteLines";
import { ReportButton } from "@/components/market/ReportButton";
import { Avatar } from "@/components/v2/Avatar";
import { Price } from "@/components/v2/Price";
import { Rating } from "@/components/v2/Rating";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import { eta, offerIsPro, offerKm, offerPrice } from "@/lib/market/offers";
import type { PartOffer, RequestLine } from "@/lib/market/types";
import { cn } from "@/lib/utils";

export function OfferDetail({
  offer,
  lines,
  decimals,
  revealing,
  onContact,
  fmtDate,
  sticky = false,
}: {
  offer: PartOffer;
  lines: RequestLine[];
  decimals: number;
  revealing: boolean;
  onContact: () => void;
  fmtDate: (iso: string) => string;
  sticky?: boolean;
}) {
  const c = useV2();
  const coverageLabel = useCoverageLabel();
  const t = offer.trader;
  const e = eta(offer.deliveryDays);
  const km = offerKm(offer);
  const expired = offer.status !== "ACTIVE";
  const sub = [t.confirmedDeals ? c.market.confirmedDeals(t.confirmedDeals) : null, t.city, km !== null ? c.market.km(km) : null].filter(Boolean);

  const facts: Array<[string, string]> = [];
  if (offer.isAgent != null) facts.push([c.market.condition, offer.isAgent ? c.market.agent : c.market.notAgent]);
  if (offer.origin) facts.push([c.market.origin, offer.origin]);
  if (e) facts.push([c.market.availability, e.fast ? c.market.availableToday : c.market.withinDays(e.days)]);
  facts.push([c.market.warranty, offer.warrantyMonths ? c.market.months(offer.warrantyMonths) : c.market.noWarranty]);
  facts.push([c.market.validity, expired ? c.market.expiredOffer : c.market.validUntil(fmtDate(offer.validUntil))]);
  const shown = facts.slice(0, 4);
  const multi = lines.length > 1;
  const coverage = coverageLabel(offer);

  return (
    <div className="flex flex-1 flex-col gap-3">
      <section className="v2-rise flex flex-col gap-4 rounded-xl bg-ink p-5 text-white">
        <div className="flex items-center gap-3">
          <Avatar name={t.companyName} src={t.logo} tone="dark" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex min-w-0 items-center gap-2">
              <span dir="auto" className="truncate text-base font-semibold">{t.companyName}</span>
              {t.isVerified ? <BadgeCheck role="img" aria-label={c.market.verifiedTrader} className="size-5 shrink-0 text-white" strokeWidth={1.75} /> : null}
              {t.isFoundingTrader ? <StatusBadge tone="signal" size="sm">{c.market.foundingTrader}</StatusBadge> : null}
              {offer.featured ? <StatusBadge tone="signal" size="sm">{c.market.featuredTrader}</StatusBadge> : null}
            </span>
            <span className="flex flex-wrap items-center gap-x-1 text-xs text-on-ink-muted">
              <Rating value={t.rating} count={t.ratingCount} />
              {sub.length ? (
                <>
                  {t.rating > 0 ? <span aria-hidden>·</span> : null}
                  <span className="tabular">{sub.join(" · ")}</span>
                </>
              ) : null}
            </span>
          </span>
        </div>
        <div className="flex items-end justify-between gap-3">
          <span className="flex flex-col gap-1">
            <span className="text-xs font-medium text-on-ink-muted">{c.market.price}</span>
            {offerIsPro(offer) ? (
              <StatusBadge tone="signal" size="sm" className="self-start">
                {c.market.proPrice}
              </StatusBadge>
            ) : null}
          </span>
          <Price amount={offerPrice(offer)} currency={offer.currency} decimals={decimals} size="xl" currencyClassName="text-on-ink-muted" />
        </div>
        {offer.priceUpdatedAt ? (
          <p className="m-0 text-xs text-on-ink-muted">
            {c.market.priceUpdated}
            {offer.previousMinPrice != null ? (
              <>
                {" · "}
                {c.market.was}{" "}
                <s>
                  <Price amount={offer.previousMinPrice} currency={offer.currency} decimals={decimals} size="sm" className="font-medium" currencyClassName="text-on-ink-muted" />
                </s>
              </>
            ) : null}
          </p>
        ) : null}
      </section>

      <section className="v2-rise grid grid-cols-2 rounded-lg bg-card shadow-1" style={{ ["--i" as string]: 1 }}>
        {shown.map(([k, v], i) => (
          <div
            key={k}
            className={cn(
              "flex flex-col gap-1 px-4 py-3",
              i < shown.length - 2 + (shown.length % 2) && "border-b border-divider",
              i % 2 === 0 && "border-e border-divider",
            )}
          >
            <span className="text-xs text-muted-foreground">{k}</span>
            <span className="text-sm font-semibold">{v}</span>
          </div>
        ))}
      </section>

      {(offer.subscriber || offer.marketHints?.length || coverage || offer.myReview || offer.confirmedDeal) && (
        <div className="flex flex-wrap items-center gap-2">
          {offer.myReview ? (
            <span className="flex items-center gap-1 text-[13px] text-muted-foreground">
              {c.market.yourRating}
              <Rating value={offer.myReview.rating} className="font-semibold text-foreground" />
            </span>
          ) : null}
          {offer.confirmedDeal ? <StatusBadge tone="success">{c.market.confirmedDeal}</StatusBadge> : null}
          {offer.marketHints?.length ? <StatusBadge tone="success">{c.market.nearMarket}</StatusBadge> : null}
          {coverage ? <StatusBadge tone={offer.coverage?.full ? "success" : "signal-soft"}>{coverage}</StatusBadge> : null}
          {offer.subscriber ? <StatusBadge tone="verified">{c.market.subscriber}</StatusBadge> : null}
        </div>
      )}

      {multi && offer.lineItems ? (
        <section className="v2-rise overflow-x-auto rounded-lg bg-card p-4 shadow-1" style={{ ["--i" as string]: 2 }}>
          <OfferLinesTable offer={offer} lines={lines} decimals={decimals} />
        </section>
      ) : null}

      {(offer.note || offer.attachment || offer.contactMasked) && (
        <section className="v2-rise flex flex-col gap-3 rounded-lg bg-card px-4 py-3 shadow-1" style={{ ["--i" as string]: 2 }}>
          {offer.note ? <p className="m-0 whitespace-pre-line text-[13px] leading-[1.7] text-muted-foreground">{offer.note}</p> : null}
          {offer.attachment ? <MarketFileList files={[offer.attachment]} /> : null}
          {offer.contactMasked ? <p className="m-0 text-xs text-muted-foreground">{c.market.masked}</p> : null}
        </section>
      )}

      <div className="flex justify-end">
        <ReportButton offerId={offer.id} traderName={t.companyName} />
      </div>

      <div
        className={cn(
          "mt-auto flex flex-col gap-2 pt-1",
          sticky && "max-lg:sticky max-lg:bottom-0 max-lg:-mx-4 max-lg:border-t max-lg:border-border max-lg:bg-card max-lg:px-4 max-lg:pb-[max(16px,env(safe-area-inset-bottom))] max-lg:pt-3",
        )}
      >
        <button
          type="button"
          onClick={onContact}
          disabled={revealing}
          aria-busy={revealing}
          className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60"
        >
          {revealing ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Phone aria-hidden className="size-5" strokeWidth={1.75} />}
          {offer.contacted ? c.market.contactDetails : offer.montra ? c.market.contactMontra : c.market.contact}
        </button>
        <p className="m-0 text-center text-xs text-muted-foreground">{offer.montra ? c.market.montraFulfils : c.market.offPlatform}</p>
      </div>
    </div>
  );
}

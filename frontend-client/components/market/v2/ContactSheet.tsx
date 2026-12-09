"use client";

/**
 * T-Contact, as a sheet over the offer: the floors (data-driven: after the
 * reveal the journey waits on «الصفقة»), the trader card with the number at
 * 24/700 LTR, address · opening hours, three actions (اتصال primary,
 * واتساب, الموقع), and one info line — say you came from Montra and the
 * price; when we will ask «هل اشتريت؟». Rating opens later (anti-abuse
 * window); when it is open the form is here.
 */
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { Info } from "lucide-react";
import { RateTrader } from "@/components/market/RateTrader";
import { Avatar } from "@/components/v2/Avatar";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { formatAmount, currencyLabel } from "@/components/v2/Price";
import { Sheet } from "@/components/v2/Sheet";
import { useV2 } from "@/lib/i18n/v2";
import { dealAskHours, formatClock, offerPrice } from "@/lib/market/offers";
import type { PartOffer, TraderContact } from "@/lib/market/types";
import { cn } from "@/lib/utils";

/** Ratings open a while after the contact reveal (server: MARKET_RATING_MIN_DELAY_HOURS). */
export function rateLater(o: PartOffer): boolean {
  if (!o.contactedAt) return true; // contacted just now
  return !!o.rateableAt && new Date(o.rateableAt).getTime() > Date.now();
}

export function ContactSheet({
  open,
  onOpenChange,
  offer,
  data,
  floor,
  decimals,
  requestTitle,
  reference,
  fmtDateTime,
  onRated,
  dealAskDelayMs,
  dealAnswered = false,
}: {
  /** The deal question already has a final answer: do not promise to ask it. */
  dealAnswered?: boolean;
  /** From the request payload, used when the reveal response lacks it. */
  dealAskDelayMs?: number | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  offer: PartOffer;
  data: TraderContact;
  floor: number;
  decimals: number;
  requestTitle: string;
  reference: string;
  fmtDateTime: (iso: string) => string;
  onRated: (rating: number) => void;
}) {
  const c = useV2();
  const t = data.trader;
  // docs/API_V2.md §4: «مفتوح حتى 9 م» / «يفتح السبت 9 ص». openingStatus null =
  // unknown: no open/closed line; absent (older API) → the trader's note.
  const st = t.openingStatus;
  const hoursLine = st === null ? null : st
    ? st.openNow
      ? st.closesAt
        ? c.market.openUntil(formatClock(st.closesAt, c.ar))
        : c.market.openNow
      : st.opensAt
        ? c.market.opensOn(c.market.weekdays[st.opensAt.day] ?? "", formatClock(st.opensAt.time, c.ar))
        : c.market.closedNow
    : t.openingHours?.note || null;
  const placeLine = [t.address, hoursLine].filter(Boolean).join(" · ");
  const price = `${formatAmount(offerPrice(offer), decimals)} ${currencyLabel(offer.currency, c.ar)}`;
  const askIn = dealAskHours({ dealAskDelayMs: data.dealAskDelayMs ?? dealAskDelayMs ?? null });
  const wa = data.whatsappUrl ? `${data.whatsappUrl}?text=${encodeURIComponent(c.market.waText(requestTitle, reference))}` : null;
  const maps = (t.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.address)}` : null);

  const action = (href: string | null, label: string, Icon: typeof Phone, primary = false, external = false) => {
    const cls = cn(
      "focus-ring press flex h-20 flex-col items-center justify-center gap-2 rounded-md text-[13px] font-semibold",
      primary ? "bg-action text-action-foreground hover:bg-action-hover" : "border border-border bg-card text-foreground hover:bg-muted",
      !href && "pointer-events-none opacity-40",
    );
    const inner = (
      <>
        <Icon aria-hidden className="size-6" strokeWidth={1.75} />
        {label}
      </>
    );
    return href ? (
      <a href={href} className={cls} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {inner}
      </a>
    ) : (
      <span aria-disabled className={cls}>
        {inner}
      </span>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={c.market.contact} closeLabel={c.nav.close}>
      <div className="flex flex-col gap-4">
        <FloorIndicator current={floor} label={c.market.summary} className="px-2" />

        <section className="flex flex-col items-center gap-3 rounded-lg bg-background p-5 text-center">
          <Avatar name={t.companyName} src={t.logo} tone="ink" size="lg" />
          <span className="text-[17px] font-bold">{t.companyName}</span>
          {data.phone ? (
            <span dir="ltr" className="text-2xl font-bold tracking-[.5px] tabular">
              {data.phone}
            </span>
          ) : null}
          {placeLine ? <span className="text-xs text-muted-foreground">{placeLine}</span> : null}
        </section>

        <div className="grid grid-cols-3 gap-2">
          {action(data.phone ? `tel:${data.phone}` : null, c.market.call, Phone, true)}
          {action(wa, c.market.whatsapp, MessageCircle, false, true)}
          {action(maps, c.market.location, MapPin, false, true)}
        </div>

        <div className="flex items-start gap-3 rounded-md bg-action-soft px-4 py-3 text-[13px] leading-[1.7]">
          <Info aria-hidden className="mt-1 size-5 shrink-0 text-action-text" strokeWidth={1.75} />
          <span>
            {offer.montra ? c.market.montraFulfils : c.market.mentionMontra(price)}
            {dealAnswered || offer.montra ? null : <> {askIn ? c.market.askLater(c.market.afterHours(askIn)) : c.market.askLaterGeneric}</>}
          </span>
        </div>

        {data.note ? <p className="m-0 whitespace-pre-line rounded-md bg-background p-3 text-[13px] leading-relaxed text-muted-foreground">{data.note}</p> : null}

        {!offer.myReview && !offer.montra && rateLater(offer) ? (
          <p className="m-0 border-t border-divider pt-3 text-xs text-muted-foreground">
            {offer.rateableAt ? c.market.rateFrom(fmtDateTime(offer.rateableAt)) : c.market.rateLater}
          </p>
        ) : null}
        {!offer.myReview && !offer.montra && !rateLater(offer) ? (
          <div className="border-t border-divider pt-3">
            <RateTrader offerId={offer.id} traderName={t.companyName} onDone={onRated} />
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}

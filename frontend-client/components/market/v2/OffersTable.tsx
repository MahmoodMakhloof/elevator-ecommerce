"use client";

/**
 * T-Offers on a wide screen: the active offers side by side. One column per trader, cheapest
 * first; one row per fact (price, delivery, warranty, part, distance), then each line's unit
 * price for a multi-line request; the contact buttons close every column. The best price's
 * column is tinted with an action line on top; the best value of each other row is bold.
 * A trader's name opens the whole offer (note, files, validity: OfferDetail).
 * More traders than fit: the table scrolls sideways and the facts' names stay in place.
 * Border colours carry `!`: globals.css sets `* { border-color }` outside a layer, which
 * otherwise wins over every border-<colour> utility.
 */
import type { ReactNode } from "react";
import { BadgeCheck, Loader2 } from "lucide-react";
import { Price, currencyLabel, formatAmount } from "@/components/v2/Price";
import { Rating } from "@/components/v2/Rating";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useMotionCopy } from "@/lib/i18n/motion";
import { useV2 } from "@/lib/i18n/v2";
import { bestOfferId, isPartial, offerIsPro, offerKm, offerPrice, sortOffers } from "@/lib/market/offers";
import type { PartOffer, RequestLine } from "@/lib/market/types";
import { cn } from "@/lib/utils";

interface Row {
  key: string;
  name: ReactNode;
  /** The best value of the row, only when the offers differ on it. */
  best?: (o: PartOffer) => boolean;
  cell: (o: PartOffer) => ReactNode;
}

export function OffersTable({
  offers,
  lines,
  decimals,
  currency,
  revealing,
  primary,
  onOpen,
  onContact,
}: {
  offers: PartOffer[];
  lines: RequestLine[];
  decimals: number;
  currency: string;
  /** The offer whose contact is being fetched. */
  revealing: string | null;
  /** The best offer's «تواصل» is the page's primary button (nobody contacted yet). */
  primary: boolean;
  onOpen: (offer: PartOffer) => void;
  onContact: (offer: PartOffer) => void;
}) {
  const c = useV2();
  const m = useMotionCopy();
  const money = (n: number, cur: string) => `${formatAmount(n, decimals)} ${currencyLabel(cur, c.ar)}`;
  const cols = sortOffers(offers.filter((o) => o.status === "ACTIVE"), "price");
  const best = cols.length > 1 ? bestOfferId(cols) : null;

  const pick = (value: (o: PartOffer) => number | null | undefined, dir: "low" | "high") => {
    const known = cols.map(value).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const top = known.length ? (dir === "low" ? Math.min(...known) : Math.max(...known)) : null;
    const differs = known.length < cols.length || new Set(known).size > 1;
    return (o: PartOffer) => top !== null && differs && value(o) === top;
  };
  const none = <span className="text-muted-foreground">{c.market.notGiven}</span>;

  const rows: Row[] = [
    {
      key: "price",
      name: c.market.price,
      cell: (o) => (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Price amount={offerPrice(o)} currency={o.currency || currency} decimals={decimals} size={o.id === best ? "lg" : "md"} className={o.id === best ? undefined : "text-xl"} />
          {o.id === best ? (
            <span key={best} className="mx-pop rounded-xs bg-success-soft px-2 py-1 text-xs font-bold leading-4 text-success">
              {m.live.lowest}
            </span>
          ) : null}
        </span>
      ),
    },
    ...(cols.some(isPartial)
      ? [
          {
            key: "coverage",
            name: c.market.rowLines,
            cell: (o: PartOffer) => (o.coverage && isPartial(o) ? <StatusBadge tone="signal-soft">{c.market.pricedLines(o.coverage.priced, o.coverage.of)}</StatusBadge> : c.market.pricedLines(lines.length, lines.length)),
          },
        ]
      : []),
    {
      key: "delivery",
      name: c.market.rowDelivery,
      best: pick((o) => o.deliveryDays, "low"),
      cell: (o) => (o.deliveryDays == null ? none : o.deliveryDays === 0 ? c.market.availableToday : c.market.withinDays(o.deliveryDays)),
    },
    {
      key: "warranty",
      name: c.market.warranty,
      best: pick((o) => o.warrantyMonths, "high"),
      cell: (o) => (o.warrantyMonths ? c.market.months(o.warrantyMonths) : none),
    },
    { key: "part", name: c.market.rowPart, cell: (o) => (o.isAgent ? c.market.fromAgent : o.origin ? c.market.originIs(o.origin) : none) },
    ...(cols.some((o) => offerKm(o) !== null)
      ? [
          {
            key: "distance",
            name: c.market.rowDistance,
            best: pick(offerKm, "low"),
            cell: (o: PartOffer) => {
              const km = offerKm(o);
              const parts = [o.trader.city, km === null ? null : c.market.km(km)].filter(Boolean);
              return parts.length ? parts.join(c.ar ? "، " : ", ") : none;
            },
          },
        ]
      : []),
    ...(lines.length > 1
      ? lines.map((l): Row => {
          const item = (o: PartOffer) => o.lineItems?.find((i) => i.line === l.no);
          return {
            key: `line-${l.no}`,
            name: (
              <>
                {l.name} <span className="whitespace-nowrap text-[13px] tabular">×{l.quantity}</span>
              </>
            ),
            best: pick((o) => item(o)?.unitPrice, "low"),
            cell: (o) => {
              const it = item(o);
              if (!it) return none;
              return (
                <>
                  <span className="whitespace-nowrap">{money(it.unitPrice, o.currency || currency)}</span>
                  {it.alternative ? <span className="ms-1 text-[13px] text-muted-foreground">({c.market.alternative})</span> : null}
                </>
              );
            },
          };
        })
      : []),
  ];

  const col = (o: PartOffer) => (o.id === best ? "bg-action-soft border-t-action/15!" : "border-t-divider!");
  // The facts' names stay in place while the traders scroll sideways.
  const nameCell = "sticky start-0 z-[1] bg-card px-4 text-start align-middle xl:px-5 font-medium text-muted-foreground";

  return (
    <div className="overflow-x-auto rounded-lg bg-card shadow-1" data-testid="offers-table">
      <table className="w-full border-separate border-spacing-0 text-start text-[15px] leading-6">
        <caption className="sr-only">{c.market.sideBySide(cols.length)}</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(nameCell, "w-[132px] min-w-[104px] border-t-[3px] border-t-transparent! pb-4 pt-5 align-bottom")}>
              {c.market.colTrader}
            </th>
            {cols.map((o) => {
              const meta = [o.trader.confirmedDeals ? c.market.deals(o.trader.confirmedDeals) : null].filter(Boolean);
              return (
                <th
                  key={o.id}
                  scope="col"
                  className={cn("min-w-[168px] border-t-[3px] px-4 pb-4 pt-5 text-start align-top font-normal xl:px-5", o.id === best ? "border-t-action! bg-action-soft" : "border-t-transparent!")}
                >
                  <button
                    type="button"
                    data-testid="offer-row"
                    onClick={() => onOpen(o)}
                    aria-label={c.market.openOfferOf(o.trader.companyName)}
                    // 44px to press, without the row growing with it.
                    className="focus-ring relative flex items-center gap-1.5 rounded-xs text-start text-[17px] font-bold leading-snug text-foreground after:absolute after:-inset-x-2 after:-inset-y-2.5 after:content-[''] hover:text-action-text"
                  >
                    <span>{o.trader.companyName}</span>
                    {o.trader.isVerified ? <BadgeCheck role="img" aria-label={c.market.verifiedTrader} className="size-[18px] shrink-0 text-action-text" strokeWidth={2} /> : null}
                  </button>
                  <span className="mt-1 flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
                    <Rating value={o.trader.rating} count={o.trader.ratingCount} />
                    {o.trader.rating > 0 && meta.length ? <span aria-hidden>·</span> : null}
                    <span className="tabular">{meta.join(" · ")}</span>
                  </span>
                  {offerIsPro(o) || o.trader.isFoundingTrader || o.featured ? (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {offerIsPro(o) ? <StatusBadge tone="verified" size="sm">{c.market.proPrice}</StatusBadge> : null}
                      {o.trader.isFoundingTrader ? <StatusBadge tone="signal-soft" size="sm">{c.market.foundingTrader}</StatusBadge> : null}
                      {o.featured ? <StatusBadge tone="signal-soft" size="sm">{c.market.featuredTrader}</StatusBadge> : null}
                    </span>
                  ) : null}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row" className={cn(nameCell, "border-t border-t-divider! py-3")}>
                {r.name}
              </th>
              {cols.map((o) => (
                <td key={o.id} className={cn("border-t px-4 py-3 align-middle tabular xl:px-5", col(o), r.best?.(o) && "font-bold")}>
                  {r.cell(o)}
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <td className={cn(nameCell, "border-t border-t-divider!")} />
            {cols.map((o) => {
              const main = primary && o.id === best;
              return (
                <td key={o.id} className={cn("border-t px-4 pb-5 pt-4 xl:px-5", col(o))}>
                  <button
                    type="button"
                    data-testid="offer-contact"
                    disabled={revealing !== null}
                    aria-label={c.market.contactName(o.trader.companyName)}
                    onClick={() => onContact(o)}
                    className={cn(
                      "focus-ring press flex h-12 w-full items-center justify-center gap-2 rounded-md text-[15px] font-bold disabled:opacity-60",
                      main ? "bg-action text-action-foreground hover:bg-action-hover" : "border border-action! bg-card text-action-text hover:bg-muted",
                    )}
                  >
                    {revealing === o.id ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
                    {o.contacted ? c.market.contactDetails : o.montra ? c.market.contactMontra : main ? c.market.contact : c.market.contactShort}
                  </button>
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

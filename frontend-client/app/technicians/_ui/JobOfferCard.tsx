"use client";

/**
 * One technician's or company's offer on a job, comparable without opening it (the app's
 * JobOfferCard): who, the expected cost (or a maintenance contract's monthly price), the visit
 * fee, when they can come, and «تواصل». «التفاصيل» opens the sheet (past work, note, rating,
 * report). `lead` frames the first offer when there is something to compare; `primary` makes
 * its «تواصل» the page's one primary button (nobody contacted yet).
 */

import { CalendarClock, Clock, Loader2, Search } from "lucide-react";
import { Avatar } from "@/components/v2/Avatar";
import { Price } from "@/components/v2/Price";
import { Rating } from "@/components/v2/Rating";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useMarket } from "@/components/market/shared";
import { cn } from "@/lib/utils";
import type { JobOffer } from "../_lib/api";
import { KIND_LABEL } from "../_lib/labels";
import { arMonths } from "@/lib/i18n/plural";

export function JobOfferCard({
  offer: o,
  decimals,
  lead,
  primary,
  marked,
  busy,
  onOpen,
  onContact,
}: {
  offer: JobOffer;
  decimals: number;
  lead: boolean;
  primary: boolean;
  marked?: boolean;
  busy?: boolean;
  onOpen: () => void;
  onContact: () => void;
}) {
  const { L } = useMarket();
  const contract = o.monthlyPrice != null && o.visitsPerMonth != null && o.months != null;
  const range = o.estimateMin != null && o.estimateMax != null && Number(o.estimateMax) > Number(o.estimateMin);
  const contact = o.contacted ? L("بيانات التواصل", "Contact details") : L("تواصل", "Contact");

  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-lg border-2 bg-card p-4",
        lead || marked ? "border-action!" : "border-transparent! shadow-1",
      )}
    >
      <div className="flex items-center gap-3">
        <Avatar name={o.provider.displayName} src={o.provider.logo} shape={o.provider.kind === "COMPANY" ? "square" : "round"} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 dir="auto" className="m-0 w-fit max-w-full truncate text-base font-bold leading-7">{o.provider.displayName}</h3>
          <p className="m-0 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
            {o.provider.ratingCount > 0 && <Rating value={o.provider.rating} count={o.provider.ratingCount} />}
            <span>{L(...KIND_LABEL[o.provider.kind])}</span>
          </p>
        </div>
        {o.contacted && <StatusBadge tone="verified">{L("تواصلت", "Contacted")}</StatusBadge>}
      </div>

      {contract ? (
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[13px] text-muted-foreground">{L("السعر الشهري", "Monthly price")}</span>
          <Price amount={o.monthlyPrice} currency={o.currency} decimals={decimals} size="md" />
        </div>
      ) : o.estimateMin != null ? (
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[13px] text-muted-foreground">{L("التكلفة التقديرية", "Estimate")}</span>
          <span className="flex items-baseline gap-1" dir="ltr">
            <Price amount={o.estimateMin} currency={o.currency} decimals={decimals} size="md" currencyClassName={range ? "sr-only" : undefined} />
            {range && (
              <>
                <span aria-hidden className="text-lg font-bold">
                  –
                </span>
                <Price amount={o.estimateMax} currency={o.currency} decimals={decimals} size="md" />
              </>
            )}
          </span>
        </div>
      ) : null}

      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-2 border-t border-divider p-0 pt-3 text-[13px]">
        {contract && (
          <li className="flex items-center gap-2">
            <CalendarClock aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            {L(`زيارات الشهر: ${o.visitsPerMonth} · مدة العقد: ${arMonths(o.months ?? 0)}`, `${o.visitsPerMonth} visits a month · ${o.months} months`)}
          </li>
        )}
        {o.visitFee != null && (
          <li className="flex items-center gap-2">
            <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            {Number(o.visitFee) > 0 ? (
              <>
                {L("المعاينة", "Visit")}
                <Price amount={o.visitFee} currency={o.currency} decimals={decimals} size="sm" />
              </>
            ) : (
              L("معاينة مجانية", "Free visit")
            )}
          </li>
        )}
        {o.availability && (
          <li className="flex items-center gap-2">
            <Clock aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            {o.availability}
          </li>
        )}
      </ul>
      {o.note && <p className="m-0 line-clamp-2 text-[13px] text-muted-foreground">{o.note}</p>}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onContact}
          disabled={busy}
          aria-label={`${contact}: ${o.provider.displayName}`}
          className={cn(
            "focus-ring press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-md text-[15px] font-semibold disabled:opacity-60",
            primary ? "bg-action text-action-foreground hover:bg-action-hover" : "border-[1.5px] border-action! bg-card text-action-text hover:bg-action-soft",
          )}
        >
          {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
          {contact}
        </button>
        <button
          type="button"
          data-testid="job-offer-row"
          onClick={onOpen}
          aria-label={`${L("التفاصيل", "Details")}: ${o.provider.displayName}`}
          className="focus-ring press inline-flex h-12 items-center justify-center rounded-md border border-border-strong bg-card px-5 text-[15px] font-medium hover:bg-muted"
        >
          {L("التفاصيل", "Details")}
        </button>
      </div>
    </article>
  );
}

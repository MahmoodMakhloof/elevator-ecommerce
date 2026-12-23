"use client";

/**
 * Tender screens, premium pass (docs/DESIGN_PREMIUM.md, audit «Flows»):
 *   TenderHero  — the navy band: title, status, the five floors
 *                 (draft → published → bids → award → rating), the live
 *                 countdown and the bid count. ≤ 1/3 of the screen.
 *   BidRows     — revealed bids as compact rows (name, rating, total, «أقل
 *                 سعر»); a row opens BidSheet, which holds the ONE «ترسية».
 *   TenderSkeleton / TenderListSkeleton — the shapes while loading.
 * The sealed-envelope motion (TenderMotion.tsx) is untouched; callers keep it.
 */
import type { ReactNode } from "react";
import { BadgeCheck, ChevronLeft, ChevronRight, Clock, Lock } from "lucide-react";
import { BackButton } from "@/components/v2/AppBar";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { Price } from "@/components/v2/Price";
import { Rating } from "@/components/v2/Rating";
import { Sheet } from "@/components/v2/Sheet";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useCountdown, WinnerStamp } from "@/components/tenders/TenderMotion";
import { FileList } from "@/components/tenders/shared";
import { useI18n } from "@/lib/i18n";
import { useFlows } from "@/lib/i18n/flows";
import { tenderCounts } from "@/lib/tenders/counts";
import type { OwnerBid, TenderService, TenderStatus } from "@/lib/tenders/types";
import { cn } from "@/lib/utils";

/** Index of the floor waiting now (5 = all done); null when the tender ended without a deal. */
export function tenderFloor(status: TenderStatus, reviewed: boolean): number | null {
  switch (status) {
    case "DRAFT":
    case "PENDING_PAYMENT":
      return 1;
    case "OPEN":
      return 2;
    case "CLOSED":
      return 3;
    case "AWARDED":
      return reviewed ? 5 : 4;
    default:
      return null;
  }
}

/** Live «closes in» line for an open tender; Latin digits, LTR clock. */
export function Countdown({ deadline, tone = "dark" }: { deadline: string; tone?: "dark" | "light" }) {
  const f = useFlows();
  const { locale } = useI18n();
  const cd = useCountdown(deadline);
  if (cd.done) return <span className={tone === "dark" ? "text-on-ink-muted" : "text-muted-foreground"}>{f.tender.closed}</span>;
  return (
    <span className="inline-flex items-baseline gap-1">
      <span className={tone === "dark" ? "text-on-ink-muted" : "text-muted-foreground"}>{f.tender.closesIn}</span>
      {cd.days > 0 && <span className="font-medium">{tenderCounts(locale === "ar").daysAnd(cd.days)}</span>}
      <bdi dir="ltr" className="font-bold tabular">
        {cd.text}
      </bdi>
    </span>
  );
}

export function TenderHero({
  title,
  back,
  badge,
  meta,
  floor,
  deadline,
  bidsCount,
  extra,
}: {
  title: string;
  back: { href: string; label: string };
  badge: ReactNode;
  meta: string;
  floor: number | null;
  /** Shown (as a live countdown) while the tender is open. */
  deadline?: string | null;
  bidsCount?: number | null;
  extra?: ReactNode;
}) {
  const f = useFlows();
  const { locale } = useI18n();
  return (
    <header className="bg-ink text-white">
      <div className="mx-auto w-full max-w-5xl px-2 pb-6 pt-2 lg:px-8 lg:pb-8 lg:pt-6">
        <div className="flex min-h-[52px] items-start gap-1">
          <BackButton href={back.href} label={back.label} tone="ink" />
          <div className="flex min-w-0 flex-1 flex-col gap-1 pe-2 pt-2">
            <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{title}</h1>
            <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-on-ink-muted">
              {badge}
              <span>{meta}</span>
            </p>
          </div>
        </div>
        {floor !== null && (
          <FloorIndicator current={floor} floors={f.tender.floors} tone="dark" label={f.tender.floorsLabel} className="mt-4 px-2 lg:max-w-xl lg:px-0" />
        )}
        {(deadline || bidsCount != null) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 px-3 text-sm lg:px-0">
            {deadline && (
              <span className="inline-flex items-center gap-2">
                <Clock aria-hidden className="size-5 text-on-ink-muted" strokeWidth={1.75} />
                <Countdown deadline={deadline} />
              </span>
            )}
            {bidsCount != null && (
              <span className="inline-flex items-center gap-1 font-medium">
                <Lock aria-hidden className="size-4 text-on-ink-muted" strokeWidth={1.75} />
                {tenderCounts(locale === "ar").bids(bidsCount)}
              </span>
            )}
            {extra}
          </div>
        )}
      </div>
    </header>
  );
}

export function BidRows({
  bids,
  currency,
  decimals,
  onOpen,
  justAwarded,
  L,
}: {
  bids: OwnerBid[];
  currency: string;
  decimals: number;
  onOpen: (b: OwnerBid) => void;
  justAwarded: boolean;
  L: (ar: string, en: string) => string;
}) {
  const f = useFlows();
  const Chevron = f.ar ? ChevronLeft : ChevronRight;
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-divider rounded-lg bg-card p-0 shadow-1">
      {bids.map((b, i) => (
        <li key={b.id} className="v2-rise" style={{ ["--i" as string]: i }}>
          <button
            type="button"
            data-testid="bid-row"
            onClick={() => onOpen(b)}
            className={cn(
              "focus-ring flex min-h-[72px] w-full items-center gap-3 rounded-lg px-4 py-3 text-start transition-colors duration-200 hover:bg-muted",
              b.isWinner && "bg-action-soft/60",
            )}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-center gap-1 text-[15px] font-medium">
                <span dir="auto" className="truncate">{b.bidder?.name ?? "—"}</span>
                {b.bidder?.verified && <BadgeCheck aria-label={f.provider.verified} className="size-4 shrink-0 text-action-text" strokeWidth={1.75} />}
                {b.isWinner && (
                  <span className="ms-1">
                    <WinnerStamp animate={justAwarded} L={L} />
                  </span>
                )}
              </span>
              <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                {b.bidder && b.bidder.rating > 0 ? <Rating value={b.bidder.rating} count={b.bidder.ratingCount} /> : null}
                {b.executionDays != null && <span>{f.common.days(b.executionDays)}</span>}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <Price amount={b.totalAmount} currency={currency} decimals={decimals} size="md" />
              {/* Cheapest first: a fact, not a recommendation. */}
              {i === 0 && bids.length > 1 && <StatusBadge tone="success">{f.common.lowest}</StatusBadge>}
            </span>
            <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function BidSheet({
  bid,
  onClose,
  currency,
  decimals,
  serviceLabel,
  canAward,
  busy,
  onAward,
  L,
}: {
  bid: OwnerBid | null;
  onClose: () => void;
  currency: string;
  decimals: number;
  serviceLabel: (s: TenderService) => string;
  canAward: boolean;
  busy: boolean;
  onAward: (b: OwnerBid) => void;
  L: (ar: string, en: string) => string;
}) {
  const f = useFlows();
  const b = bid;
  const facts: Array<[string, ReactNode]> = b
    ? ([
        b.executionDays != null ? [f.tender.delivery, f.common.days(b.executionDays)] : null,
        b.warranty ? [L("الضمان", "Warranty"), b.warranty] : null,
        b.paymentTerms ? [L("شروط الدفع", "Payment terms"), b.paymentTerms] : null,
      ].filter(Boolean) as Array<[string, ReactNode]>)
    : [];
  return (
    <Sheet
      open={!!b}
      onOpenChange={(v) => !v && onClose()}
      title={b?.bidder?.name ?? f.tender.bidSheet}
      description={b?.bidder ? (b.bidder.kind === "TRADER" ? L("تاجر", "Trader") : L("شركة", "Company")) : undefined}
      closeLabel={f.common.close}
      wide
      footer={
        b && canAward && !b.isWinner ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAward(b)}
            className="focus-ring press flex h-[54px] w-full items-center justify-center rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60"
          >
            {busy ? f.tender.awarding : f.tender.award}
          </button>
        ) : undefined
      }
    >
      {b && (
        <div className="flex flex-col gap-4">
          <div className="flex items-end justify-between gap-3">
            <span className="flex flex-col gap-1">
              <span className="text-[13px] text-muted-foreground">{f.tender.total}</span>
              <Price amount={b.totalAmount} currency={currency} decimals={decimals} size="lg" />
            </span>
            {b.bidder && b.bidder.rating > 0 && <Rating value={b.bidder.rating} count={b.bidder.ratingCount} className="text-sm" />}
          </div>
          {b.breakdown.length > 0 && (
            <ul className="m-0 flex list-none flex-col divide-y divide-divider p-0">
              {b.breakdown.map((x) => (
                <li key={x.service} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                  <span className="text-muted-foreground">{serviceLabel(x.service)}</span>
                  <Price amount={x.amount} currency={currency} decimals={decimals} size="sm" />
                </li>
              ))}
            </ul>
          )}
          {facts.length > 0 && (
            <dl className="m-0 flex flex-col divide-y divide-divider border-t border-divider">
              {facts.map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                  <dt className="shrink-0 text-muted-foreground">{k}</dt>
                  <dd className="m-0 text-end">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {b.notes && (
            <div className="flex flex-col gap-1">
              <p className="m-0 text-[13px] text-muted-foreground">{f.tender.bidNote}</p>
              <p className="m-0 whitespace-pre-line text-sm">{b.notes}</p>
            </div>
          )}
          <FileList files={b.files} />
        </div>
      )}
    </Sheet>
  );
}

/** Hero + rows while a tender loads (ق١٢). */
export function TenderSkeleton() {
  return (
    <div aria-busy className="min-h-[100dvh] bg-background lg:min-h-0">
      <div className="bg-ink">
        <div className="mx-auto max-w-5xl px-4 pb-6 pt-4 lg:px-8">
          <div className="h-[52px]" />
          <div className="mt-4 flex max-w-xl justify-between px-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="size-[30px] rounded-full bg-ink-2" />
            ))}
          </div>
          <div className="mt-4 h-5" />
        </div>
      </div>
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 pt-4 lg:px-8 lg:pt-8">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-[72px] rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export function TenderListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-[96px] rounded-lg" />
      ))}
    </div>
  );
}

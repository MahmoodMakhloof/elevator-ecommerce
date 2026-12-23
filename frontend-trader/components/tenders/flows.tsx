"use client";

/**
 * Tender screens on the trader portal, premium pass (docs/DESIGN_PREMIUM.md,
 * audit «Flows»; same storyboard as frontend-client components/tenders/flows):
 *   TenderHero — a navy band inside the dashboard: title, status, the five
 *   floors (draft → published → bids → award → rating), the live countdown.
 * The sealed-envelope motion (BidMotion.tsx) is untouched.
 */
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { FloorIndicator } from "@/components/portal/floor-indicator";
import { useI18n } from "@/lib/i18n";
import { tenderCounts } from "@/lib/tenders/counts";
import type { TenderStatus } from "@/lib/tenders/types";

export const TENDER_FLOORS: Array<[string, string]> = [
  ["المسودة", "Draft"],
  ["النشر", "Published"],
  ["العروض", "Bids"],
  ["الترسية", "Award"],
  ["التقييم", "Rating"],
];

/** Index of the floor waiting now (5 = all done); null when the tender ended without a deal. */
export function tenderFloor(status: TenderStatus, rated = false): number | null {
  switch (status) {
    case "DRAFT":
    case "PENDING_PAYMENT":
      return 1;
    case "OPEN":
      return 2;
    case "CLOSED":
      return 3;
    case "AWARDED":
      return rated ? 5 : 4;
    default:
      return null;
  }
}

function useCountdown(iso: string) {
  const target = useMemo(() => new Date(iso).getTime(), [iso]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((target - now) / 1000));
  const d = Math.floor(s / 86400);
  const r = s % 86400;
  return { done: s === 0, days: d, text: [Math.floor(r / 3600), Math.floor((r % 3600) / 60), r % 60].map((v) => String(v).padStart(2, "0")).join(":") };
}

function Countdown({ deadline, L }: { deadline: string; L: (a: string, e: string) => string }) {
  const { locale } = useI18n();
  const cd = useCountdown(deadline);
  if (cd.done) return <span className="text-on-ink-muted">{L("أُغلق باب العروض", "Bidding has closed")}</span>;
  return (
    <span className="inline-flex items-baseline gap-1">
      <span className="text-on-ink-muted">{L("يُغلق بعد", "Closes in")}</span>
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
  L,
  ar,
  extra,
}: {
  title: string;
  back: { href: string; label: string };
  badge: ReactNode;
  meta: string;
  floor: number | null;
  deadline?: string | null;
  L: (a: string, e: string) => string;
  ar: boolean;
  extra?: ReactNode;
}) {
  const Back = ar ? ChevronRight : ChevronLeft;
  const steps = TENDER_FLOORS.map(([a, e]) => L(a, e));
  const at = floor ?? 0;
  const summary =
    at >= steps.length
      ? L("مراحل المناقصة: اكتملت كل المراحل", "Tender progress: all steps done")
      : L(`مراحل المناقصة: المرحلة ${at + 1} من ${steps.length}، ${steps[at]}`, `Tender progress: step ${at + 1} of ${steps.length}, ${steps[at]}`);
  return (
    <header className="flex flex-col gap-4 rounded-xl bg-ink p-4 text-white sm:p-6">
      <Link href={back.href} className="focus-ring -ms-2 flex min-h-11 items-center gap-1 self-start rounded-md pe-3 text-sm font-medium text-on-ink-muted hover:text-white">
        <Back aria-hidden className="size-5" strokeWidth={1.75} />
        {back.label}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{title}</h1>
        <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-on-ink-muted">
          {badge}
          <span>{meta}</span>
        </p>
      </div>
      {floor !== null && <FloorIndicator steps={steps} current={floor} label={summary} tone="dark" className="max-w-xl" />}
      {(deadline || extra) && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          {deadline && (
            <span className="inline-flex items-center gap-2">
              <Clock aria-hidden className="size-5 text-on-ink-muted" strokeWidth={1.75} />
              <Countdown deadline={deadline} L={L} />
            </span>
          )}
          {extra}
        </div>
      )}
    </header>
  );
}

/** Hero + cards while a tender loads (ق١٢). */
export function TenderSkeleton() {
  return (
    <div aria-busy className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex h-[220px] flex-col justify-end gap-3 rounded-xl bg-ink p-6">
        <div className="flex max-w-xl justify-between">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="size-8 rounded-full bg-ink-2" />
          ))}
        </div>
      </div>
      <div className="skeleton h-40 rounded-lg" />
      <div className="skeleton h-64 rounded-lg" />
    </div>
  );
}

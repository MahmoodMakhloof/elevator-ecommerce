"use client";

import * as React from "react";
import Link from "next/link";
import {
  BadgePercent, CalendarX, ChevronDown, CircleCheckBig, ClipboardList, Factory, Flag, HandCoins, LifeBuoy, PackagePlus,
  PackageX, Receipt, RotateCcw, Scale, Search, ShieldCheck, ShoppingBag, Store, Truck, Users, Wallet,
} from "lucide-react";

import { ErrorState, Section } from "@/components/admin";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { isOverdue, splitNeedsAction, waitingLabel, type NeedsActionKey, type NeedsActionRow } from "@/lib/dashboard/needs-action";

const ICONS: Record<NeedsActionKey, React.ReactNode> = {
  orderDeposits: <Wallet />,
  cabinDeposits: <Receipt />,
  commissionPayments: <HandCoins />,
  tenderPayments: <Receipt />,
  providerSubscriptions: <Receipt />,
  walletTopups: <Wallet />,
  marketSubscriptions: <Receipt />,
  marketFeatured: <Receipt />,
  platformCharges: <Receipt />,
  marketPayments: <Receipt />,
  jobPayments: <Receipt />,
  walletWithdrawals: <HandCoins />,
  walletAdjustments: <Wallet />,
  referralReview: <Users />,
  dealRewards: <HandCoins />,
  dealRewardDisputes: <Scale />,
  supplierTasks: <Search />,
  pilotWaitlist: <Store />,
  cabinDisputes: <Scale />,
  contractVisitDisputes: <CalendarX />,
  instantJobDisputes: <Scale />,
  cabinEscalated: <Factory />,
  subOrdersNeedSourcing: <PackageX />,
  subOrdersDeliveryFailed: <Truck />,
  customerVerifications: <ShieldCheck />,
  partnerApplications: <Store />,
  marketReports: <Flag />,
  serviceReports: <Flag />,
  usedReports: <Flag />,
  usedListings: <ShoppingBag />,
  pendingReview: <BadgePercent />,
  itemRequests: <PackagePlus />,
  returns: <RotateCcw />,
  supportTickets: <LifeBuoy />,
};

const GRID = "grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6";

/**
 * «تحتاج إجراء» — first thing on the home page, every queue in view without
 * scrolling: what waits as cards (overdue first), then the clear ones as one
 * quiet block. On a phone the clear ones fold behind a line.
 */
export function NeedsActionPanel({
  rows, loading, onRetry,
}: { rows: NeedsActionRow[] | null | undefined; loading: boolean; onRetry: () => void }) {
  const [showClear, setShowClear] = React.useState(false);
  const { waiting, clear, total } = splitNeedsAction(rows ?? []);
  const clearId = React.useId();

  return (
    <Section title="تحتاج إجراء" icon={<ClipboardList />} description={total > 0 ? `${formatNumber(total)} في انتظار قرارك` : undefined}>
      {loading && !rows ? (
        <PanelSkeleton />
      ) : !rows?.length ? (
        <ErrorState compact onRetry={onRetry} />
      ) : (
        <div className="flex flex-col gap-3">
          {waiting.length ? (
            <ul className={GRID}>{waiting.map((r) => <WaitingCard key={r.key} row={r} />)}</ul>
          ) : (
            <p className="flex items-center gap-2 rounded-md bg-success-soft px-4 py-3 text-sm font-medium text-success">
              <CircleCheckBig className="size-4 shrink-0" aria-hidden="true" />
              لا يوجد ما ينتظر قرارك الآن
            </p>
          )}

          {clear.length ? (
            <>
              <button
                type="button"
                onClick={() => setShowClear((v) => !v)}
                aria-expanded={showClear}
                aria-controls={clearId}
                className="flex min-h-11 w-full items-center justify-between rounded-md px-1 text-sm font-medium text-muted-foreground lg:hidden"
              >
                {`قوائم فارغة (${formatNumber(clear.length)})`}
                <ChevronDown className={cn("size-4 transition-transform", showClear && "rotate-180")} aria-hidden="true" />
              </button>
              <ul id={clearId} className={cn(GRID, "gap-x-2 gap-y-1", !showClear && "hidden lg:grid")}>
                {clear.map((r) => (
                  <li key={r.key}>
                    <Link
                      href={r.href}
                      className="flex min-h-9 items-center gap-2 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0"
                    >
                      <span aria-hidden="true">{ICONS[r.key]}</span>
                      <span className="min-w-0 flex-1 truncate">{r.label}</span>
                      <span className="numeric text-xs">{formatNumber(0)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      )}
    </Section>
  );
}

function WaitingCard({ row }: { row: NeedsActionRow }) {
  const age = waitingLabel(row.oldestAgeHours);
  const late = isOverdue(row.oldestAgeHours);
  return (
    <li>
      <Link
        href={row.href}
        className={cn(
          "flex h-full items-start gap-3 rounded-md border bg-card p-3 transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          late ? "border-warning" : "border-border",
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded bg-warning-soft text-warning-text [&_svg]:size-4" aria-hidden="true">
          {ICONS[row.key]}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="numeric text-xl font-bold leading-6 text-foreground">{formatNumber(row.count)}</span>
          <span className="text-sm font-medium leading-snug text-foreground">{row.label}</span>
          {age ? <span className={cn("text-xs", late ? "text-warning-text" : "text-muted-foreground")}>{age}</span> : null}
        </span>
      </Link>
    </li>
  );
}

function PanelSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">جاري التحميل…</span>
      <div className={GRID}>
        {Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-12 rounded-md" />)}
      </div>
    </div>
  );
}

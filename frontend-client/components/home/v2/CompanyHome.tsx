"use client";

/**
 * S-Company: organised. White band (company, team line, «موثّقة») with three
 * KPIs, then «طلبات المشروعات» (multi-line requests with a priced-lines
 * progress bar) and the tender closing soonest on the navy card.
 * Data: GET /home/company (docs/API_V2.md §5). Team activity is a data gap
 * (no team model for installation companies yet): not shown.
 */
import Link from "next/link";
import { Gavel, Plus } from "lucide-react";
import { Avatar } from "@/components/v2/Avatar";
import { Price } from "@/components/v2/Price";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import type { CompanyHome as CompanyHomeData } from "@/lib/home/types";
import { cn } from "@/lib/utils";
import { HomeSection, VerifyBanner } from "./parts";

export function CompanyHome({
  name,
  verified,
  data,
  error,
  onRetry,
  fmtDate,
}: {
  name: string;
  verified: boolean;
  data: CompanyHomeData | null;
  error: boolean;
  onRetry: () => void;
  fmtDate: (iso: string) => string;
}) {
  const c = useV2();
  const k = data?.kpis;
  const kpis: Array<[number | undefined, string]> = [
    [k?.openRequests, c.home.kpiOpen],
    [k?.offers, c.home.kpiOffers],
    [k?.openTenders, c.home.kpiTenders],
  ];
  const tender = data?.openTender;

  return (
    <div data-v2 className="bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:gap-8 lg:px-8 lg:py-6">
          <div className="flex items-center gap-3 lg:flex-1">
            <Avatar name={name} tone="ink" size="md" />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <h1 className="m-0 truncate text-base font-semibold lg:text-xl">{name}</h1>
              <span className="text-xs text-muted-foreground">{c.home.company}</span>
            </span>
            {verified ? <StatusBadge tone="verified">{c.home.verified}</StatusBadge> : null}
          </div>
          <dl className="m-0 grid grid-cols-3 gap-2 lg:w-[440px]">
            {kpis.map(([n, label]) => (
              <div key={label} className="flex flex-col gap-1 rounded-md bg-background p-3">
                <dt className="order-2 text-xs font-medium text-muted-foreground">{label}</dt>
                <dd className="order-1 m-0 text-xl font-bold tabular">{n ?? (error ? "—" : <span className="skeleton inline-block h-6 w-8 rounded-xs align-middle" />)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-8 lg:px-8 lg:py-8">
        {!verified ? <VerifyBanner className="lg:col-span-2" /> : null}
        <HomeSection
          title={c.home.projectRequests}
          action={{ href: "/market", label: c.home.newMulti }}
          loading={!data && !error}
          error={error}
          onRetry={onRetry}
        >
          {data && data.projectRequests.length === 0 ? (
            <Link href="/market" className="focus-ring press flex items-center gap-3 rounded-lg bg-card p-4 text-[13px] text-muted-foreground shadow-1">
              <Plus aria-hidden className="size-5 text-action-text" strokeWidth={1.75} />
              {c.home.newMulti}
            </Link>
          ) : (
            <ul className="m-0 list-none overflow-hidden rounded-lg bg-card p-0 shadow-1">
              {data?.projectRequests.map((r, i, all) => (
                <li key={r.id} className={cn(i < all.length - 1 && "border-b border-divider")}>
                  <Link href={`/market/requests/${r.id}`} className="focus-ring flex flex-col gap-2 px-4 py-3">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">
                        {r.title} <span className="font-normal text-muted-foreground tabular">· {c.market.items(r.lineCount)}</span>
                      </span>
                      {r.newOffersCount > 0 ? (
                        <StatusBadge tone="verified">{c.home.newOffers(r.newOffersCount)}</StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral">{c.market.offersCount(r.offersCount)}</StatusBadge>
                      )}
                    </span>
                    <span className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={r.progressPct}
                        aria-label={`${r.pricedLines}/${r.lineCount}`}
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-divider"
                      >
                        <span className="block h-full rounded-full bg-action transition-[width] duration-300" style={{ width: `${r.progressPct}%` }} />
                      </span>
                      <span className="tabular" dir="ltr">
                        {r.pricedLines}/{r.lineCount}
                      </span>
                      {r.bestTotal != null ? (
                        <span className="flex items-baseline gap-1">
                          <Price amount={r.bestTotal} currency={r.bestTotalCurrency || r.currency} size="sm" className="text-foreground" />
                          {r.bestCoverage ? (
                            <span className="tabular" aria-label={c.home.coverageLabel(r.bestCoverage.pricedLines, r.bestCoverage.lineCount)}>
                              ({c.home.coverage(r.bestCoverage.pricedLines, r.bestCoverage.lineCount)})
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </HomeSection>

        <HomeSection title={c.home.tenders} action={{ href: "/tenders", label: c.home.all }} loading={!data && !error} error={error} onRetry={onRetry}>
          {tender ? (
            <Link href={`/tenders/${tender.id}`} className="focus-ring press flex flex-col gap-2 rounded-lg bg-ink p-4 text-white">
              <span className="text-xs font-medium text-on-ink-muted">{tender.reference}</span>
              <span className="text-[15px] font-semibold leading-[1.4]">{tender.title}</span>
              <span className="text-xs text-white tabular">
                {c.home.tenderMeta(fmtDate(tender.deadline), tender.bidsCount, tender.participantsCount)}
              </span>
            </Link>
          ) : data ? (
            <Link href="/tenders/new" className="focus-ring press flex items-center gap-3 rounded-lg bg-card p-4 shadow-1">
              <Gavel aria-hidden className="size-5 text-action-text" strokeWidth={1.75} />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold">{c.home.newTender}</span>
                <span className="text-[13px] text-muted-foreground">{c.home.noTenders}</span>
              </span>
            </Link>
          ) : null}
        </HomeSection>
      </div>
    </div>
  );
}

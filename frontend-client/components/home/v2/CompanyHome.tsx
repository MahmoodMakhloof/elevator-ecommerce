"use client";

/**
 * S-Company: RoleHero (company, «موثّقة», three live numbers, «اطلب عروضًا
 * لمشروع كامل» as the main action, the assistant with a company's questions), then «طلبات المشروعات» (multi-line requests with a priced-lines
 * progress bar) and the tender closing soonest on the navy card.
 * Data: GET /home/company (docs/API_V2.md §5). Team activity is a data gap
 * (no team model for installation companies yet): not shown.
 */
import Link from "next/link";
import { BadgeCheck, Gavel, Layers, ListChecks, Plus, ShoppingBag } from "lucide-react";
import { Price } from "@/components/v2/Price";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import type { CompanyHome as CompanyHomeData } from "@/lib/home/types";
import { cn } from "@/lib/utils";
import { HomeSection, VerifyBanner } from "./parts";
import { RoleHero } from "./RoleHero";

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
  const h = c.home.roleHero;
  const tender = data?.openTender;

  return (
    <div data-v2 className="bg-background">
      <RoleHero
        id="company"
        title={name}
        badge={
          verified ? (
            <>
              <StatusBadge tone="verified" size="sm">
                {c.home.verifiedCompany}
              </StatusBadge>
              <span aria-hidden>·</span>
            </>
          ) : null
        }
        tagline={h.companyTag}
        error={error}
        stats={[
          { value: k?.openRequests, label: h.statOpen, href: "/market/requests" },
          { value: k?.newOffers, label: h.statNewOffers, href: "/market/requests", hot: true },
          { value: k?.openTenders, label: h.statTenders, href: "/tenders" },
        ]}
        primary={
          verified
            ? { href: "/market", label: h.projectCta, body: h.projectBody, icon: Layers }
            : { href: "/profile/verification", label: h.verifyCta, body: h.verifyBody, icon: BadgeCheck }
        }
        actions={[
          { href: "/tenders/new", label: c.home.newTender, icon: Gavel },
          { href: "/projects/tool", label: h.bom, icon: ListChecks },
          { href: "/items", label: c.home.store, icon: ShoppingBag },
        ]}
        askPlaceholder={h.askCompany}
        prompts={h.companyPrompts}
      />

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
              <span className="flex flex-col gap-1">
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

"use client";

/**
 * S-Company: RoleHero (company, «موثّقة», the assistant and four shortcuts),
 * then what moves money first: the offers on its requests (OfferRows; a
 * project request says how many of its items are priced), «شغل قريب منك» for a
 * company with a provider profile, the project requests still waiting, and the
 * tender closing soonest on the navy card.
 * Data: GET /home/company (docs/API_V2.md §5), plus my requests (single-item
 * ones are not in it) and the provider inbox. Team activity is a data gap (no
 * team model for installation companies yet): not shown.
 */
import Link from "next/link";
import { BadgeCheck, Gavel, Layers, ListChecks, Plus, Store } from "lucide-react";
import { RequestRows, type RequestEntry } from "@/components/market/RequestList";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import type { CompanyHome as CompanyHomeData } from "@/lib/home/types";
import type { PartRequestSummary } from "@/lib/market/types";
import { NearbyJobs, type JobEntry } from "./NearbyJobs";
import { OfferRows, entryOfProject, entryOfRequest, offersTitle } from "./OfferRows";
import { HomeSection, VerifyBanner } from "./parts";
import { RoleHero } from "./RoleHero";

export function CompanyHome({
  name,
  verified,
  data,
  requests,
  jobs,
  error,
  onRetry,
  fmtDate,
}: {
  name: string;
  verified: boolean;
  data: CompanyHomeData | null;
  requests: PartRequestSummary[];
  jobs: JobEntry[];
  error: boolean;
  onRetry: () => void;
  fmtDate: (iso: string) => string;
}) {
  const c = useV2();
  const h = c.home.roleHero;
  const tender = data?.openTender;
  const loading = !data && !error;
  // One request, one row: what has offers is on top, the project requests still waiting under it.
  const projects = data?.projectRequests ?? [];
  const isProject = new Set(projects.map((p) => p.id));
  const offers = [
    ...projects.filter((p) => p.offersCount > 0).map(entryOfProject),
    ...requests.filter((r) => r.status === "OPEN" && r.offersCount > 0 && !isProject.has(r.id)).map(entryOfRequest),
  ].sort((a, b) => b.fresh - a.fresh);
  const waiting: RequestEntry[] = projects
    .filter((p) => !p.offersCount)
    .map((p) => ({
      key: p.id,
      href: `/market/requests/${p.id}`,
      title: p.title,
      photo: null,
      batchId: null,
      group: "running",
      offers: 0,
      best: null,
      meta: "",
      status: `${c.market.items(p.lineCount)} · ${c.home.waiting}`,
    }));

  return (
    <div data-v2 className="bg-background">
      <RoleHero
        id="company"
        title={name}
        badge={
          <>
            {c.home.company}
            {verified ? (
              <StatusBadge tone="signal" size="sm">
                {c.home.verified}
              </StatusBadge>
            ) : null}
          </>
        }
        actions={[
          verified ? { href: "/market", label: h.multi, icon: Layers } : { href: "/profile/verification", label: h.verify, icon: BadgeCheck },
          { href: "/tenders/new", label: c.home.newTender, icon: Gavel },
          { href: "/projects/tool", label: h.bom, icon: ListChecks },
          { href: "/items", label: c.home.store, icon: Store },
        ]}
        askPlaceholder={h.askCompany}
      />

      <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 pb-4 pt-5 lg:grid-cols-2 lg:gap-8 lg:px-8 lg:py-8">
        {!verified ? <VerifyBanner className="lg:col-span-2" /> : null}

        <div className="flex flex-col gap-6 lg:gap-8">
          {loading || error || offers.length ? (
            <HomeSection title={offersTitle(c, offers)} action={{ href: "/market/requests", label: c.home.all }} loading={loading} error={error} onRetry={onRetry}>
              <OfferRows entries={offers} />
            </HomeSection>
          ) : null}
          {data && (waiting.length || !offers.length) ? (
            <HomeSection title={c.home.projectRequests} action={{ href: "/market", label: c.home.newMulti }} loading={false} error={false} onRetry={onRetry}>
              {waiting.length ? (
                <RequestRows entries={waiting} />
              ) : (
                <Link href="/market" className="focus-ring press flex items-center gap-3 rounded-lg bg-card p-4 text-[13px] text-muted-foreground shadow-1">
                  <Plus aria-hidden className="size-5 text-action-text" strokeWidth={1.75} />
                  {c.home.newMulti}
                </Link>
              )}
            </HomeSection>
          ) : null}
        </div>

        <div className="flex flex-col gap-6 lg:gap-8">
          {jobs.length ? (
            <HomeSection title={c.home.nearbyJobs} action={{ href: "/provider", label: c.home.all }} loading={false} error={false} onRetry={onRetry}>
              <NearbyJobs jobs={jobs} />
            </HomeSection>
          ) : null}
          <HomeSection title={c.home.tenders} action={{ href: "/tenders", label: c.home.all }} loading={loading} error={error} onRetry={onRetry}>
            {tender ? (
              <Link href={`/tenders/${tender.id}`} className="focus-ring press flex flex-col gap-2 rounded-lg bg-ink p-4 text-white">
                <span className="text-xs font-medium text-on-ink-muted">{tender.reference}</span>
                <span className="text-[15px] font-semibold leading-[1.4]">{tender.title}</span>
                <span className="text-xs text-white tabular">{c.home.tenderMeta(fmtDate(tender.deadline), tender.bidsCount, tender.participantsCount)}</span>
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
    </div>
  );
}

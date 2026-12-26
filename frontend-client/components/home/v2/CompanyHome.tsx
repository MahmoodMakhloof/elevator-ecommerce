"use client";

/**
 * S-Company: RoleHero (company, «موثّقة», the assistant and the same four
 * shortcuts before and after the verification), one VerifyCard while it is not
 * verified, then what moves money first: the offers on its requests (OfferRows;
 * a project request says how many of its items are priced), «شغل قريب منك» for
 * a company with a provider profile, the project requests still waiting, and
 * its own tender closing soonest on the navy card. Verified and with a service
 * profile, two tiles lead to the work only a company gets: tenders to bid on and
 * maintenance contracts; without the profile, the way to create it (ProviderSetup).
 * Data: GET /home/company (docs/API_V2.md §5), plus my requests (single-item
 * ones are not in it), what else I asked for (others) and the provider inbox.
 * Team activity is a data gap (no team model for installation companies yet):
 * not shown.
 */
import Link from "next/link";
import { Gavel, Layers, ListChecks, Store } from "lucide-react";
import { VerifyCard } from "@/components/account/VerifyCard";
import { RequestRows, type RequestEntry } from "@/components/market/RequestList";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import type { ProStatus } from "@/lib/hooks/useProStatus";
import type { CompanyHome as CompanyHomeData } from "@/lib/home/types";
import type { PartRequestSummary } from "@/lib/market/types";
import { NearbyJobs, ProviderSetup, type JobEntry } from "./NearbyJobs";
import { OfferRows, entryOfProject, entryOfRequest, offersTitle, type OfferEntry } from "./OfferRows";
import { HomeSection } from "./parts";
import { RoleHero } from "./RoleHero";
import { cn } from "@/lib/utils";

export function CompanyHome({
  name,
  pro,
  data,
  requests,
  others,
  hasProfile,
  jobs,
  openTenders,
  activeContracts,
  error,
  onRetry,
  fmtDate,
}: {
  name: string;
  pro: ProStatus;
  data: CompanyHomeData | null;
  requests: PartRequestSummary[];
  /** What waits for me besides my price requests. */
  others: OfferEntry[];
  /** The company's service profile exists: jobs, tenders and contracts reach it. */
  hasProfile: boolean;
  jobs: JobEntry[];
  /** Tenders this company may bid on, and its running maintenance contracts; null while unknown. */
  openTenders: number | null;
  activeContracts: number | null;
  error: boolean;
  onRetry: () => void;
  fmtDate: (iso: string) => string;
}) {
  const c = useV2();
  const h = c.home.roleHero;
  const tender = data?.openTender;
  const loading = !data && !error;
  const verified = pro.state === "verified";
  // One request, one row: what has offers is on top, the project requests still waiting under it.
  const projects = data?.projectRequests ?? [];
  const isProject = new Set(projects.map((p) => p.id));
  const offers = [
    ...projects.filter((p) => p.offersCount > 0).map(entryOfProject),
    ...requests.filter((r) => r.status === "OPEN" && r.offersCount > 0 && !isProject.has(r.id)).map(entryOfRequest),
    ...others,
  ].sort((a, b) => b.fresh - a.fresh);
  const waiting: RequestEntry[] = projects
    .filter((p) => !p.offersCount)
    .map((p) => ({
      key: p.id,
      kind: "request",
      at: p.expiresAt,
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

  /** The second column on desktop: only what this company has. */
  const side = jobs.length > 0 || (verified && hasProfile);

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
          { href: "/market", label: h.multi, icon: Layers },
          { href: "/tenders/new", label: c.home.newTender, icon: Gavel },
          { href: "/projects/tool", label: h.bom, icon: ListChecks },
          { href: "/items", label: c.home.store, icon: Store },
        ]}
        askPlaceholder={h.askCompany}
      />

      <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 pb-4 pt-5 lg:grid-cols-2 lg:gap-8 lg:px-8 lg:py-8">
        <VerifyCard pro={pro} quiet={offers.length > 0} compact className="lg:col-span-2" />
        {verified && !hasProfile ? <ProviderSetup company quiet={offers.length > 0} className="lg:col-span-2" /> : null}

        <div className={cn("flex min-w-0 flex-col gap-6 lg:gap-8", !side && "lg:col-span-2")}>
          {loading || error || offers.length ? (
            <HomeSection title={offersTitle(c, offers)} action={{ href: "/requests", label: c.home.all }} loading={loading} error={error} onRetry={onRetry}>
              <OfferRows entries={offers} />
            </HomeSection>
          ) : null}
          {data && (waiting.length || !offers.length) ? (
            <HomeSection title={c.home.projectRequests} action={{ href: "/market", label: c.home.newMulti }} loading={false} error={false} onRetry={onRetry}>
              {waiting.length ? (
                <RequestRows entries={waiting} />
              ) : (
                <p className="m-0 rounded-lg bg-card p-4 text-[13px] leading-relaxed text-muted-foreground shadow-1">{c.home.noProjects}</p>
              )}
            </HomeSection>
          ) : null}
          {tender ? (
            <Link href={`/tenders/${tender.id}`} className="focus-ring press flex flex-col gap-2 rounded-lg bg-ink p-4 text-white">
              <span className="text-xs font-medium text-on-ink-muted">{`${c.home.ownTender} · ${tender.reference}`}</span>
              <span className="text-[15px] font-semibold leading-[1.4]">{tender.title}</span>
              <span className="text-xs text-white tabular">{c.home.tenderMeta(fmtDate(tender.deadline), tender.bidsCount, tender.participantsCount)}</span>
            </Link>
          ) : null}
        </div>

        {side ? (
          <div className="flex min-w-0 flex-col gap-6 lg:gap-8">
            {jobs.length ? (
              <HomeSection title={c.home.nearbyJobs} action={{ href: "/provider", label: c.home.all }} loading={false} error={false} onRetry={onRetry}>
                <NearbyJobs jobs={jobs} />
              </HomeSection>
            ) : null}
            {verified && hasProfile ? (
              <div className="grid grid-cols-2 gap-3">
                <WorkTile
                  href="/provider/tenders"
                  label={c.home.tenders}
                  title={openTenders === null ? c.home.bidsAny : c.home.openBids(openTenders)}
                  cta={c.home.viewTenders}
                />
                <WorkTile
                  href="/provider/contracts"
                  label={c.home.contracts}
                  title={activeContracts === null ? c.home.contractsAny : c.home.activeContracts(activeContracts)}
                  cta={c.home.viewContracts}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** One of the two doors to the work only a verified company gets. */
function WorkTile({ href, label, title, cta }: { href: string; label: string; title: string; cta: string }) {
  return (
    <Link href={href} className="focus-ring press flex min-h-28 flex-col gap-2 rounded-lg bg-card p-4 shadow-1">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <span className="grow text-[15px] font-semibold leading-[1.4] tabular">{title}</span>
      <span className="text-[13px] font-semibold text-action-text">{cta}</span>
    </Link>
  );
}

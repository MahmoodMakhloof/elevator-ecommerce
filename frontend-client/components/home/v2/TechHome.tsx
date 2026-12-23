"use client";

/**
 * S-Tech: the technician's home, what earns first. RoleHero (greeting + PRO,
 * the assistant, the same four shortcuts before and after the verification,
 * with the number of waiting jobs on the first), then the offers on my requests
 * (OfferRows) and «شغل قريب منك» (NearbyJobs) side by side on desktop, one
 * after the other on phones. Not verified yet: one VerifyCard and no jobs section.
 * Data: GET /home/technician (docs/API_V2.md §5).
 */
import Link from "next/link";
import { Camera, Cpu, Store, Wrench } from "lucide-react";
import { VerifyCard } from "@/components/account/VerifyCard";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import type { ProStatus } from "@/lib/hooks/useProStatus";
import type { TechnicianHome } from "@/lib/home/types";
import { NearbyJobs } from "./NearbyJobs";
import { OfferRows, entryOfWaiting, offersTitle } from "./OfferRows";
import { HomeSection, greet } from "./parts";
import { RoleHero } from "./RoleHero";

export function TechHome({
  name,
  pro,
  data,
  error,
  onRetry,
}: {
  name: string;
  pro: ProStatus;
  data: TechnicianHome | null;
  error: boolean;
  onRetry: () => void;
}) {
  const c = useV2();
  const waiting = (data?.waitingForYou ?? []).map(entryOfWaiting);
  const jobs = data?.nearbyJobs;
  const h = c.home.roleHero;
  const loading = !data && !error;
  const verified = pro.state === "verified";
  // A technician verified under another role keeps the jobs their provider profile receives.
  const showJobs = verified || !!jobs;

  return (
    <div data-v2 className="bg-background">
      <RoleHero
        id="tech"
        title={greet(c, name)}
        badge={
          verified ? (
            <>
              {c.home.verifiedTech}
              <StatusBadge tone="signal" size="sm">
                PRO
              </StatusBadge>
            </>
          ) : pro.state === "pending" ? (
            c.home.pendingTech
          ) : (
            c.home.tech
          )
        }
        actions={[
          { href: "/provider", label: h.jobs, icon: Wrench, count: jobs?.items.filter((j) => !j.offered).length },
          { href: "/market", label: h.part, icon: Camera },
          { href: "/fault-codes", label: h.faults, icon: Cpu },
          { href: "/items", label: c.home.store, icon: Store },
        ]}
        askPlaceholder={h.askTech}
      />

      <div className="mx-auto grid max-w-6xl gap-6 px-4 pb-4 pt-5 lg:grid-cols-2 lg:gap-8 lg:px-8 lg:py-8">
        <VerifyCard pro={pro} quiet={waiting.length > 0} className="lg:col-span-2" />

        <HomeSection
          title={data && !waiting.length ? c.home.offersOnRequests : offersTitle(c, waiting)}
          action={{ href: "/market/requests", label: c.home.all }}
          loading={loading}
          error={error}
          onRetry={onRetry}
          className={showJobs ? undefined : "lg:col-span-2"}
        >
          {waiting.length === 0 ? (
            <p className="m-0 rounded-lg bg-card p-4 text-[13px] leading-relaxed text-muted-foreground shadow-1">{c.home.noReplyNeeded}</p>
          ) : (
            <OfferRows entries={waiting} />
          )}
        </HomeSection>

        {showJobs ? (
          <HomeSection title={c.home.nearbyJobs} action={jobs ? { href: "/provider", label: c.home.all } : undefined} loading={loading} error={error} onRetry={onRetry}>
            {data && !jobs ? (
              <div className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
                <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">{c.home.providerSetup}</p>
                <Link
                  href="/provider/profile"
                  className="focus-ring press flex h-11 items-center justify-center rounded-md border-[1.5px] border-action! text-[13px] font-semibold text-action-text"
                >
                  {c.home.providerSetupCta}
                </Link>
              </div>
            ) : jobs && jobs.items.length === 0 ? (
              <p className="m-0 rounded-lg bg-card p-4 text-[13px] text-muted-foreground shadow-1">{c.home.noJobs}</p>
            ) : jobs ? (
              <NearbyJobs jobs={jobs.items} />
            ) : null}
          </HomeSection>
        ) : null}
      </div>
    </div>
  );
}

"use client";

/**
 * S-Tech: the technician's home, what earns first. RoleHero (greeting + PRO,
 * the assistant, and what he opens every day: jobs with their number, the guide,
 * the fault codes, asking for a part), then the offers on my requests
 * (OfferRows) and «شغل قريب منك» (NearbyJobs) side by side on desktop, one
 * after the other on phones. Not verified yet, or without a service profile: one
 * line with that step (VerifyCard, ProviderSetup) and no jobs section. The guide
 * (GuideSection) follows in HomeContent.
 * Data: GET /home/technician (docs/API_V2.md §5), plus what else I asked for (others).
 */
import { BookOpen, Camera, Cpu, Wrench } from "lucide-react";
import { VerifyCard } from "@/components/account/VerifyCard";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import type { ProStatus } from "@/lib/hooks/useProStatus";
import type { TechnicianHome } from "@/lib/home/types";
import { NearbyJobs, ProviderSetup } from "./NearbyJobs";
import { OfferRows, entryOfWaiting, offersTitle, type OfferEntry } from "./OfferRows";
import { HomeSection, greet } from "./parts";
import { RoleHero } from "./RoleHero";

export function TechHome({
  name,
  pro,
  data,
  others,
  error,
  onRetry,
}: {
  name: string;
  pro: ProStatus;
  data: TechnicianHome | null;
  /** What waits for me besides my price requests. */
  others: OfferEntry[];
  error: boolean;
  onRetry: () => void;
}) {
  const c = useV2();
  const waiting = data ? [...data.waitingForYou.map(entryOfWaiting), ...others] : [];
  const jobs = data?.nearbyJobs;
  const h = c.home.roleHero;
  const loading = !data && !error;
  const verified = pro.state === "verified";
  // Verified, but no request can arrive before the service profile exists.
  const needsProfile = verified && !!data && !jobs;
  // A technician verified under another role keeps the jobs their provider profile receives.
  const showJobs = !needsProfile && (verified || !!jobs);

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
          { href: "/guides", label: h.guide, icon: BookOpen },
          { href: "/fault-codes", label: h.faults, icon: Cpu },
          { href: "/market", label: h.part, icon: Camera },
        ]}
        askPlaceholder={h.askTech}
      />

      <div className="mx-auto grid max-w-6xl gap-6 px-4 pb-4 pt-5 lg:grid-cols-2 lg:gap-8 lg:px-8 lg:py-8">
        <VerifyCard pro={pro} quiet={waiting.length > 0} compact className="lg:col-span-2" />
        {needsProfile ? <ProviderSetup quiet={waiting.length > 0} className="lg:col-span-2" /> : null}

        <HomeSection
          title={data && !waiting.length ? c.home.offersOnRequests : offersTitle(c, waiting)}
          action={{ href: "/requests", label: c.home.all }}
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
            {jobs && jobs.items.length === 0 ? (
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

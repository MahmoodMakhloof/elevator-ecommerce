"use client";

/**
 * S-Tech: the technician's home, what earns first. RoleHero (greeting + PRO,
 * the assistant, four shortcuts with the number of waiting jobs on the first),
 * then the offers on my requests (OfferRows) and «شغل قريب منك» (NearbyJobs)
 * side by side on desktop, one after the other on phones.
 * Data: GET /home/technician (docs/API_V2.md §5).
 */
import Link from "next/link";
import { BadgeCheck, Camera, Cpu, Store, Wrench } from "lucide-react";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import type { TechnicianHome } from "@/lib/home/types";
import { NearbyJobs } from "./NearbyJobs";
import { OfferRows, entryOfWaiting, offersTitle } from "./OfferRows";
import { HomeSection, VerifyBanner, greet } from "./parts";
import { RoleHero } from "./RoleHero";

export function TechHome({
  name,
  verified,
  data,
  error,
  onRetry,
}: {
  name: string;
  verified: boolean;
  data: TechnicianHome | null;
  error: boolean;
  onRetry: () => void;
}) {
  const c = useV2();
  const waiting = (data?.waitingForYou ?? []).map(entryOfWaiting);
  const jobs = data?.nearbyJobs;
  const h = c.home.roleHero;
  const loading = !data && !error;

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
          ) : null
        }
        actions={[
          verified
            ? { href: data && !jobs ? "/provider/profile" : "/provider", label: h.jobs, icon: Wrench, count: jobs?.items.filter((j) => !j.offered).length }
            : { href: "/profile/verification", label: h.verify, icon: BadgeCheck },
          { href: "/market", label: h.part, icon: Camera },
          { href: "/fault-codes", label: h.faults, icon: Cpu },
          { href: "/items", label: c.home.store, icon: Store },
        ]}
        askPlaceholder={h.askTech}
      />

      <div className="mx-auto grid max-w-6xl gap-6 px-4 pb-4 pt-5 lg:grid-cols-2 lg:gap-8 lg:px-8 lg:py-8">
        {!verified ? <VerifyBanner className="lg:col-span-2" /> : null}

        <HomeSection title={offersTitle(c, waiting)} action={{ href: "/market/requests", label: c.home.all }} loading={loading} error={error} onRetry={onRetry}>
          {waiting.length === 0 ? (
            <p className="m-0 rounded-lg bg-card p-4 text-[13px] leading-relaxed text-muted-foreground shadow-1">{c.home.noReplyNeeded}</p>
          ) : (
            <OfferRows entries={waiting} />
          )}
        </HomeSection>

        <HomeSection title={c.home.nearbyJobs} action={jobs ? { href: "/provider", label: c.home.all } : undefined} loading={loading} error={error} onRetry={onRetry}>
          {data && !jobs ? (
            <div className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
              <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">{c.home.providerSetup}</p>
              <Link
                href={verified ? "/provider/profile" : "/profile/verification"}
                className="focus-ring press flex h-11 items-center justify-center rounded-md border-[1.5px] border-action! text-[13px] font-semibold text-action-text"
              >
                {verified ? c.home.providerSetupCta : c.home.verifyBannerCta}
              </Link>
            </div>
          ) : jobs && jobs.items.length === 0 ? (
            <p className="m-0 rounded-lg bg-card p-4 text-[13px] text-muted-foreground shadow-1">{c.home.noJobs}</p>
          ) : jobs ? (
            <NearbyJobs jobs={jobs.items} />
          ) : null}
        </HomeSection>
      </div>
    </div>
  );
}

"use client";

/**
 * S-Tech: the technician's home. RoleHero (greeting + PRO, live numbers,
 * «قدّم عروضك على الشغل القريب» as the main action, the assistant with a
 * technician's questions), then «يحتاج ردك» (my requests with offers I have not acted on) and
 * «شغل قريب منك» (nearby «اطلب فني» jobs for my provider profile).
 * Data: GET /home/technician (docs/API_V2.md §5).
 */
import Link from "next/link";
import { BadgeCheck, Camera, ChevronLeft, ChevronRight, Cpu, ShoppingBag, Wrench } from "lucide-react";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { Price } from "@/components/v2/Price";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useMarket } from "@/components/market/shared";
import { useV2 } from "@/lib/i18n/v2";
import { FLOOR } from "@/lib/market/floors";
import type { TechnicianHome } from "@/lib/home/types";
import { cn } from "@/lib/utils";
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
  const { ago } = useMarket();
  const Chevron = c.ar ? ChevronLeft : ChevronRight;
  const waiting = data?.waitingForYou ?? [];
  const jobs = data?.nearbyJobs;
  const h = c.home.roleHero;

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
              <span aria-hidden>·</span>
            </>
          ) : null
        }
        tagline={h.techTag}
        error={error}
        stats={[
          { value: data ? (jobs?.items.length ?? 0) : undefined, label: h.statJobs, href: jobs ? "/provider" : "/provider/profile", hot: true },
          { value: data?.requests.newOffers, label: h.statNewOffers, href: "/market/requests", hot: true },
          { value: data?.requests.openRequests, label: h.statOpen, href: "/market/requests" },
        ]}
        primary={
          !verified
            ? { href: "/profile/verification", label: h.verifyCta, body: h.verifyBody, icon: BadgeCheck }
            : data && !jobs
              ? { href: "/provider/profile", label: h.setupCta, body: h.setupBody, icon: Wrench }
              : { href: "/provider", label: h.jobsCta, body: h.jobsBody(jobs?.items.length ?? 0), icon: Wrench }
        }
        actions={[
          { href: "/market", label: h.partPhoto, icon: Camera },
          { href: "/fault-codes", label: h.faults, icon: Cpu },
          { href: "/items", label: c.home.store, icon: ShoppingBag },
        ]}
        askPlaceholder={h.askTech}
        prompts={h.techPrompts}
      />

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-4 lg:grid-cols-2 lg:gap-8 lg:px-8 lg:py-8">
        {!verified ? <VerifyBanner className="lg:col-span-2" /> : null}

        <HomeSection title={c.home.needsReply} loading={!data && !error} error={error} onRetry={onRetry}>
          {waiting.length === 0 ? (
            <p className="m-0 rounded-lg bg-card p-4 text-[13px] leading-relaxed text-muted-foreground shadow-1">{c.home.noReplyNeeded}</p>
          ) : (
            waiting.map((r, i) => (
              <Link
                key={r.id}
                href={`/market/requests/${r.id}`}
                className="v2-rise focus-ring press flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1"
                style={{ ["--i" as string]: i }}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-[15px] font-semibold">{r.title}</span>
                  {r.newOffersCount > 0 ? (
                    <StatusBadge tone="verified">{c.home.newOffers(r.newOffersCount)}</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">{c.market.offersCount(r.offersCount)}</StatusBadge>
                  )}
                </span>
                <FloorIndicator current={FLOOR.offers} size="sm" offTone="divider" calm label={r.title} />
                <span className="flex items-center justify-between gap-2 text-[13px] font-medium">
                  {r.bestPrice != null ? (
                    <span className="flex items-baseline gap-1 text-muted-foreground">
                      {c.home.lowestOffer} <Price amount={r.bestPrice} currency={r.currency} size="sm" className="text-foreground" />
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="font-semibold text-action-text">{c.home.compare}</span>
                </span>
              </Link>
            ))
          )}
        </HomeSection>

        <HomeSection
          title={c.home.nearbyJobs}
          action={jobs ? { href: "/provider", label: c.home.all } : undefined}
          loading={!data && !error}
          error={error}
          onRetry={onRetry}
        >
          {data && !jobs ? (
            <div className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
              <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">{c.home.providerSetup}</p>
              <Link
                href={verified ? "/provider/profile" : "/profile/verification"}
                className="focus-ring press flex h-11 items-center justify-center rounded-md border-[1.5px] border-action text-[13px] font-semibold text-action-text"
              >
                {verified ? c.home.providerSetupCta : c.home.verifyBannerCta}
              </Link>
            </div>
          ) : jobs && jobs.items.length === 0 ? (
            <p className="m-0 rounded-lg bg-card p-4 text-[13px] text-muted-foreground shadow-1">{c.home.noJobs}</p>
          ) : jobs ? (
            <ul className="m-0 list-none overflow-hidden rounded-lg bg-card p-0 shadow-1">
              {jobs.items.map((j, i) => (
                <li key={j.id} className={cn("flex items-center gap-3 px-4 py-3", i < jobs.items.length - 1 && "border-b border-divider")}>
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-md bg-action-soft text-action-text">
                    <Wrench className="size-5" strokeWidth={1.75} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate text-sm font-semibold">{j.title}</span>
                    <span className="truncate text-xs text-muted-foreground tabular">
                      {[j.category ? (c.ar ? j.category.nameAr : j.category.nameEn) : null, j.distanceKm != null ? c.market.km(j.distanceKm) : null, ago(j.createdAt)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <Link
                    href={`/provider/jobs/${j.id}`}
                    className="focus-ring press flex h-11 shrink-0 items-center gap-1 rounded-md border-[1.5px] border-action px-3 text-[13px] font-semibold text-action-text"
                  >
                    {j.offered ? c.market.offer : c.home.sendOffer}
                    <Chevron aria-hidden className="size-4" strokeWidth={1.75} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </HomeSection>
      </div>
    </div>
  );
}

"use client";

/**
 * S-Tech: the technician's home. Navy band (greeting, «فني موثّق · المدينة»
 * + PRO, the bell) with the three quick actions — «صوّر واطلب سعرًا» is the
 * hero —, then «يحتاج ردك» (my requests with offers I have not acted on) and
 * «شغل قريب منك» (nearby «اطلب فني» jobs for my provider profile).
 * Data: GET /home/technician (docs/API_V2.md §5).
 */
import { AskAssistant } from "@/components/home/v11/AskAssistant";
import Link from "next/link";
import { Bell, Camera, ChevronLeft, ChevronRight, Mic, ShoppingBag, Wrench } from "lucide-react";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { Price } from "@/components/v2/Price";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useMarket } from "@/components/market/shared";
import { useV2 } from "@/lib/i18n/v2";
import { FLOOR } from "@/lib/market/floors";
import type { TechnicianHome } from "@/lib/home/types";
import { cn } from "@/lib/utils";
import { HomeSection, VerifyBanner, greet } from "./parts";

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

  return (
    <div data-v2 className="bg-background">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pb-5 pt-4 lg:flex-row lg:items-center lg:gap-8 lg:px-8 lg:py-8">
          <div className="flex items-center justify-between gap-3 lg:flex-1">
            <div className="flex flex-col gap-1">
              <h1 className="m-0 text-[17px] font-bold lg:text-2xl">{greet(c, name)}</h1>
              {verified ? (
                <span className="flex items-center gap-2 text-xs text-on-ink-muted">
                  {c.home.verifiedTech}
                  <StatusBadge tone="signal" size="sm">
                    PRO
                  </StatusBadge>
                </span>
              ) : null}
            </div>
            <Link href="/notifications" aria-label={c.home.notifications} className="focus-ring grid size-11 shrink-0 place-items-center rounded-md bg-ink-2 lg:hidden">
              <Bell aria-hidden className="size-5" strokeWidth={1.75} />
            </Link>
          </div>
          <div className="grid grid-cols-[2fr_1fr_1fr] gap-2 lg:w-[520px]">
            <Link href="/market" className="focus-ring press flex h-[76px] flex-col items-start justify-center gap-1 rounded-md bg-action px-4 text-white shadow-2">
              <Camera aria-hidden className="size-6" strokeWidth={1.75} />
              <span className="text-[15px] font-semibold">{c.home.photoRequest}</span>
            </Link>
            <Link href="/market" className="focus-ring press flex h-[76px] flex-col items-center justify-center gap-2 rounded-md bg-ink-2 text-[13px] font-semibold">
              <Mic aria-hidden className="size-[22px]" strokeWidth={1.75} />
              {c.home.voice}
            </Link>
            <Link href="/items" className="focus-ring press flex h-[76px] flex-col items-center justify-center gap-2 rounded-md bg-ink-2 text-[13px] font-semibold">
              <ShoppingBag aria-hidden className="size-[22px]" strokeWidth={1.75} />
              {c.home.store}
            </Link>
          </div>
          <AskAssistant id="tech-ask" size="md" className="lg:hidden" />
        </div>
        <div className="mx-auto hidden max-w-6xl px-8 pb-8 lg:block">
          <AskAssistant id="tech-ask-desktop" size="md" className="max-w-[36rem]" />
        </div>
      </header>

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

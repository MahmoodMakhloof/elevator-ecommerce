"use client";

/**
 * Home hero (v11): one promise for both audiences, the page's only h1.
 * Customers: the best price on elevator parts from verified traders, and the
 * request is free («اطلب عروض أسعار», the single filled button). Traders:
 * «انضم كتاجر» (secondary). The live board (HeroOffers) is the one navy
 * surface of the page and the hero's visual.
 *
 * The h1, the body and both CTAs are plain server-rendered HTML (no motion,
 * no data), so they are the LCP and paint at once; the board animates after.
 * Admin banners no longer feed the hero: one promise, not a slider of them.
 */
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { useHomeCopy } from "@/lib/i18n/home";
import { HeroOffers } from "./HeroOffers";

export function HomeHero() {
  const c = useHomeCopy();
  return (
    <section aria-labelledby="home-title" className="bg-background">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-12 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-12 lg:px-8 lg:py-12">
        <div className="flex flex-col items-start gap-4">
          <h1 id="home-title" className="m-0 max-w-[16ch] text-balance text-[30px] font-bold leading-[1.35] lg:text-[44px] lg:leading-[1.3]">
            {c.hero.title}
          </h1>
          <p className="m-0 max-w-[34rem] text-base leading-[1.7] text-muted-foreground lg:text-lg">{c.hero.body}</p>
          <div className="flex w-full flex-col gap-3 pt-2 sm:w-auto sm:flex-row">
            <Link
              href="/market"
              data-testid="home-quote-cta"
              className="focus-ring press inline-flex h-12 items-center justify-center rounded-md bg-action px-6 text-[15px] font-semibold text-action-foreground hover:bg-action-hover"
            >
              {c.hero.primary}
            </Link>
            <Link
              href="/join"
              data-testid="home-join-cta"
              className="focus-ring press inline-flex h-12 items-center justify-center rounded-md border border-border-strong bg-card px-6 text-[15px] font-semibold text-foreground hover:border-action hover:text-action-text"
            >
              {c.hero.secondary}
            </Link>
          </div>
          <p className="m-0 flex items-center gap-2 text-[13px] text-muted-foreground">
            <CheckCircle2 aria-hidden className="size-4 shrink-0 text-success" strokeWidth={1.75} />
            {c.hero.free}
          </p>
          <Link
            href="/need"
            data-testid="home-need-cta"
            className="focus-ring -my-2 inline-flex min-h-11 items-center rounded-xs text-sm font-semibold text-action-text underline-offset-4 hover:underline"
          >
            {c.hero.need}
          </Link>
        </div>
        <HeroOffers />
      </div>
    </section>
  );
}

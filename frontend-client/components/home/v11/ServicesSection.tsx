"use client";

/**
 * «ماذا تحتاج اليوم؟» (v12): the four services as four doors, one tap each.
 * Desktop: a card per service with its approved motion scene (lazy, playing
 * only on screen; reduced motion draws the final frame), a short line and one
 * filled button. Phones: the design canvas's 2×2 grid, each card its
 * illustration, a short title and the action (one tap).
 *
 * Year-1 truth: Montra does not install or maintain; technicians and companies
 * send offers with their own fees; the factory makes a cabin and the
 * customer's technician installs it.
 */
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MotionScene } from "@/components/motion/MotionScene";
import { usePilot } from "@/components/providers/site-config-provider";
import { useHomeCopy } from "@/lib/i18n/home";
import { useMotionCopy } from "@/lib/i18n/motion";
import { isHrefOpen } from "@/lib/pilot";
import { offerRequestHref } from "@/lib/services/offer-request";
import { cn } from "@/lib/utils";
import { ServiceArt } from "./DesignArt";
import { SERVICE_LINKS } from "./HomeHero";
import { Band, SectionHead, goClass, liftClass } from "./parts";

export function ServicesSection() {
  const c = useHomeCopy();
  const m = useMotionCopy();
  const pilot = usePilot();
  const Arrow = c.ar ? ChevronLeft : ChevronRight;
  const services = SERVICE_LINKS.filter((s) => isHrefOpen(pilot, s.href));
  if (services.length === 0) return null;
  return (
    <Band id="services" labelledBy="services-title" className="bg-background">
      <SectionHead id="services-title" title={c.services.title} lead={c.services.lead} />
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 lg:grid-cols-4 lg:gap-4">
        {services.map(({ key, href }, i) => {
          const copy = c.services[key];
          const alt =
            key === "cabin"
              ? { href: offerRequestHref("installation"), label: c.services.cabin.alt }
              : key === "techs"
                ? { href: "/technicians", label: c.services.techs.alt }
                : null;
          return (
            <li key={key} id={key === "cabin" ? "cabin-studio" : undefined} data-reveal style={{ ["--i" as string]: i }} className="min-w-0 scroll-mt-24">
              {/* Phones: the canvas card (illustration, short title, action). */}
              <Link
                href={href}
                data-testid={`power-cta-${key}-phone`}
                className="focus-ring press flex h-full flex-col overflow-hidden rounded-lg bg-card text-foreground shadow-1 lg:hidden"
              >
                <ServiceArt kind={key} className="block h-auto w-full" />
                <span className="flex flex-col gap-1 px-3 pb-3 pt-2">
                  <span className="text-[15px] font-bold leading-normal">{copy.short}</span>
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-action-text">
                    {copy.cta}
                    <Arrow aria-hidden className="size-[14px]" strokeWidth={2} />
                  </span>
                </span>
              </Link>
              <article
                aria-labelledby={`service-${key}`}
                className={cn(liftClass, "relative hidden h-full flex-col overflow-hidden rounded-lg border border-divider bg-card text-foreground lg:flex")}
              >
                {/* One scene height for the four cards, so titles and buttons line up. */}
                <div className="flex h-[224px] items-center justify-center overflow-hidden border-b border-divider bg-background">
                  <MotionScene scene={key} label={m.features[key].alt} className="w-full" />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4 lg:p-5">
                  <h3 id={`service-${key}`} className="m-0 text-base font-bold leading-[1.45] lg:text-lg">
                    {copy.title}
                  </h3>
                  <p className="m-0 flex-1 text-[15px] leading-[1.7] text-muted-foreground">{copy.body}</p>
                  {/* The action stretches over the whole card (one tap), the extra link sits above it. */}
                  <Link
                    href={href}
                    data-testid={`power-cta-${key}`}
                    className="focus-ring mt-3 inline-flex h-12 items-center justify-center gap-1 rounded-md bg-action text-[15px] font-semibold text-action-foreground after:absolute after:inset-0 after:content-[''] hover:bg-action-hover"
                  >
                    {copy.cta}
                    <Arrow aria-hidden className={cn(goClass, "size-[18px]")} strokeWidth={2} />
                  </Link>
                  {alt && isHrefOpen(pilot, alt.href) ? (
                    <Link
                      href={alt.href}
                      className="focus-ring relative z-10 inline-flex min-h-11 items-center justify-center rounded-xs text-sm font-semibold text-action-text underline-offset-4 hover:underline max-lg:hidden"
                    >
                      {alt.label}
                    </Link>
                  ) : (
                    // Keeps the main buttons on one line across the four cards.
                    <span aria-hidden className="hidden min-h-11 lg:block" />
                  )}
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </Band>
  );
}

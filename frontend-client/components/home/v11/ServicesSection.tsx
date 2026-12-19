"use client";

/**
 * «ماذا تحتاج اليوم؟» (v12): the four services as four doors, one tap each.
 * Desktop: a card per service with its approved motion scene (lazy, playing
 * only on screen; reduced motion draws the final frame), a short line and one
 * filled button. Phones: a compact 2×2 of icon, title and action, so all four
 * fit on one screen.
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
        {services.map(({ key, href, icon: Icon }, i) => {
          const copy = c.services[key];
          const alt =
            key === "cabin"
              ? { href: offerRequestHref("installation"), label: c.services.cabin.alt }
              : key === "techs"
                ? { href: "/technicians", label: c.services.techs.alt }
                : null;
          return (
            <li key={key} id={key === "cabin" ? "cabin-studio" : undefined} data-reveal style={{ ["--i" as string]: i }} className="min-w-0 scroll-mt-24">
              <article
                aria-labelledby={`service-${key}`}
                className={cn(liftClass, "relative flex h-full flex-col overflow-hidden rounded-lg border border-divider bg-card text-foreground")}
              >
                {/* One scene height for the four cards, so titles and buttons line up. */}
                <div className="flex h-[224px] items-center justify-center overflow-hidden border-b border-divider bg-background max-lg:hidden">
                  <MotionScene scene={key} label={m.features[key].alt} className="w-full" />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4 lg:p-5">
                  <span aria-hidden className="grid size-11 place-items-center rounded-md bg-action-soft text-action-text lg:hidden">
                    <Icon className="size-6" strokeWidth={1.75} />
                  </span>
                  <h3 id={`service-${key}`} className="m-0 text-base font-bold leading-[1.45] lg:text-lg">
                    {copy.title}
                  </h3>
                  <p className="m-0 flex-1 text-[15px] leading-[1.7] text-muted-foreground max-lg:hidden">{copy.body}</p>
                  {/* The action stretches over the whole card (one tap), the extra link sits above it. */}
                  <Link
                    href={href}
                    data-testid={`power-cta-${key}`}
                    className="focus-ring mt-1 inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold text-action-text after:absolute after:inset-0 after:content-[''] lg:mt-3 lg:h-12 lg:justify-center lg:bg-action lg:text-[15px] lg:text-action-foreground lg:hover:bg-action-hover"
                  >
                    {copy.cta}
                    <Arrow aria-hidden className={cn(goClass, "size-4 lg:size-[18px]")} strokeWidth={2} />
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

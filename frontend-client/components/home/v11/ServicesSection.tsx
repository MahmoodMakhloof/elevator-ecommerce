"use client";

/**
 * «ماذا تحتاج اليوم؟»: the four services as four doors, one tap each, then the
 * other ways in as a row of chips (whole-elevator price, installation,
 * maintenance, inspection, free tools, «لا تعرف ما تحتاجه؟»), so every need has
 * its own words on the first screens. Desktop: a card per service with its
 * approved motion scene (lazy, playing only on screen; reduced motion draws the
 * final frame). Phones: the 2×2 grid, each card its illustration, a short title
 * and the action.
 *
 * For a guest the cards overlap the hero's navy band and the heading is for
 * screen readers only; signed in, they follow the visitor's own requests under
 * the heading.
 *
 * Year-1 truth: Montra does not install or maintain; technicians and companies
 * send offers with their own fees; the factory makes a cabin and the
 * customer's technician installs it.
 */
import Link from "next/link";
import { ChevronLeft, ChevronRight, CircleCheck, CircleHelp } from "lucide-react";
import { MotionScene } from "@/components/motion/MotionScene";
import { usePilot } from "@/components/providers/site-config-provider";
import { homeNeeds, type NeedKey } from "@/lib/home/needs";
import { useHomeCopy } from "@/lib/i18n/home";
import { useMotionCopy } from "@/lib/i18n/motion";
import { isHrefOpen } from "@/lib/pilot";
import { offerRequestHref } from "@/lib/services/offer-request";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn } from "@/lib/utils";
import { ServiceArt } from "./DesignArt";
import { SERVICE_LINKS } from "./HomeHero";
import { goClass, liftClass } from "./parts";

/** Already a card above; the rest are chips. */
const IN_CARDS = new Set<NeedKey>(["part", "tender", "cabin"]);

export function ServicesSection() {
  const c = useHomeCopy();
  const m = useMotionCopy();
  const pilot = usePilot();
  const guest = useAuthStore((s) => s.sessionState !== "authenticated");
  const Arrow = c.ar ? ChevronLeft : ChevronRight;
  const services = SERVICE_LINKS.filter((s) => isHrefOpen(pilot, s.href));
  const more = homeNeeds(c.needs.inspectTitle).filter((n) => !IN_CARDS.has(n.key) && isHrefOpen(pilot, n.href));
  if (services.length === 0) return null;
  const chip = "focus-ring press inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full bg-card px-4 text-sm font-semibold text-foreground shadow-1 hover:text-action-text";
  return (
    // No ground of its own: over the hero's lower edge it would hide the navy the cards overlap.
    <section id="services" aria-labelledby="services-title" className="relative scroll-mt-24">
      <div
        className={cn(
          "relative mx-auto flex max-w-6xl flex-col gap-5 px-5 lg:gap-6 lg:px-8",
          // Signed in last time (session hint): the hero is hidden while the session loads, so nothing to overlap.
          guest ? "-mt-[68px] lg:-mt-20 [html[data-session=in]_&]:mt-0 [html[data-session=in]_&]:pt-8" : "pt-8 lg:pt-12",
        )}
      >
        <h2 id="services-title" className={guest ? "sr-only" : "m-0 text-[22px] font-bold leading-[1.45] lg:text-[28px]"}>
          {c.services.title}
        </h2>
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
                {/* Phones: illustration, short title, action. */}
                <Link
                  href={href}
                  data-testid={`power-cta-${key}-phone`}
                  className="focus-ring press flex h-full flex-col overflow-hidden rounded-lg bg-card text-foreground shadow-2 lg:hidden"
                >
                  <ServiceArt kind={key} className="block h-auto w-full" />
                  <span className="flex flex-col px-3 pb-3 pt-2">
                    <span className="text-base font-bold leading-[1.6]">{copy.title}</span>
                    <span className="text-sm leading-[1.6] text-action-text">{"ctaPhone" in copy ? copy.ctaPhone : copy.cta}</span>
                  </span>
                </Link>
                <article
                  aria-labelledby={`service-${key}`}
                  className={cn(liftClass, "relative hidden h-full flex-col overflow-hidden rounded-lg bg-card text-foreground shadow-2 lg:flex")}
                >
                  {/* One scene height for the four cards, so titles and actions line up. */}
                  <div className="flex h-[164px] items-start justify-center overflow-hidden bg-background">
                    <MotionScene scene={key} label={m.features[key].alt} className="w-full" />
                  </div>
                  <div className="flex flex-1 flex-col px-4 pb-2 pt-4">
                    <h3 id={`service-${key}`} className="m-0 text-lg font-bold leading-[1.55]">
                      {copy.title}
                    </h3>
                    <p className="m-0 flex-1 text-balance text-[15px] leading-[1.6] text-muted-foreground">{copy.body}</p>
                    <div className="flex items-center justify-between gap-2">
                      {/* The action stretches over the whole card (one tap); the second link sits above it. */}
                      <Link
                        href={href}
                        data-testid={`power-cta-${key}`}
                        className="focus-ring inline-flex min-h-12 items-center gap-1 rounded-xs text-[15px] font-bold text-action-text after:absolute after:inset-0 after:content-['']"
                      >
                        {copy.cta}
                        <Arrow aria-hidden className={cn(goClass, "size-[18px]")} strokeWidth={2} />
                      </Link>
                      {alt && isHrefOpen(pilot, alt.href) ? (
                        <Link
                          href={alt.href}
                          className="focus-ring relative z-10 inline-flex min-h-12 items-center rounded-xs text-sm font-medium text-muted-foreground underline-offset-4 hover:text-action-text hover:underline"
                        >
                          {alt.label}
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>

        <nav aria-label={c.needs.title} className="-mx-5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
          <ul className="m-0 flex w-max list-none gap-2 p-0 lg:w-auto lg:flex-wrap lg:justify-center">
            {more.map(({ key, href, icon: Icon }) => (
              <li key={key}>
                <Link href={href} data-testid={`home-shortcut-${key}`} className={chip}>
                  <Icon aria-hidden className="size-[18px] text-action-text" strokeWidth={1.75} />
                  {c.needs[key]}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/need" data-testid="home-need-cta" className={chip}>
                <CircleHelp aria-hidden className="size-[18px] text-action-text" strokeWidth={1.75} />
                {c.hero.need}
              </Link>
            </li>
          </ul>
        </nav>

        <div className="flex flex-col items-center gap-x-6 text-sm lg:flex-row lg:justify-center">
          <p className="m-0 flex min-h-8 items-center gap-1.5 text-muted-foreground">
            <CircleCheck aria-hidden className="size-[18px] shrink-0 text-success" strokeWidth={1.75} />
            {c.hero.free}
          </p>
          {guest ? (
            <Link
              href="#partners"
              data-testid="home-join-cta"
              className="focus-ring inline-flex min-h-11 items-center rounded-xs font-semibold text-action-text underline-offset-4 hover:underline"
            >
              {c.hero.join}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}

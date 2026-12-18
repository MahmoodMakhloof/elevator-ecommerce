"use client";

/**
 * «كل ما يحتاجه مصعدك في منصة واحدة»: each tool of the platform shown once, as
 * a card with its short motion scene (the approved v8/v9 scenes, lazy, playing
 * only on screen; reduced motion draws the final frame) and one or two text
 * links into the real pages. Tenders, the flagship, spans two columns on
 * desktop. The guides card has no scene: a small page-and-check loop instead,
 * plus three real guides as links.
 *
 * Year-1 truth: Montra does not install or maintain; technicians and companies
 * send offers with their own fees; the factory makes a cabin and the
 * customer's technician installs it.
 */
import Link from "next/link";
import { MotionScene } from "@/components/motion/MotionScene";
import { useHomeCopy } from "@/lib/i18n/home";
import { useMotionCopy } from "@/lib/i18n/motion";
import type { SceneName } from "@/lib/motion/registry";
import { offerRequestHref } from "@/lib/services/offer-request";
import { cn } from "@/lib/utils";
import { Band, SectionHead, TextLink, guideLineClass, guideTickClass } from "./parts";
import { usePilot } from "@/components/providers/site-config-provider";
import { isHrefOpen } from "@/lib/pilot";

export interface HomeGuideLink {
  slug: string;
  title: string;
}

type Key = "market" | "tenders" | "cabin" | "techs" | "used";
const CARDS: Array<{ key: Key; scene: Exclude<SceneName, "hero">; href: string; alt?: string; wide?: boolean; id?: string }> = [
  { key: "market", scene: "market", href: "/market" },
  { key: "tenders", scene: "tenders", href: "/tenders/new", wide: true },
  { key: "cabin", scene: "cabin", href: "/studio", alt: offerRequestHref("installation"), id: "cabin-studio" },
  { key: "techs", scene: "techs", href: offerRequestHref(), alt: "/technicians" },
  { key: "used", scene: "used", href: "/used" },
];

export function PlatformSection({ guides }: { guides: HomeGuideLink[] }) {
  const c = useHomeCopy();
  const m = useMotionCopy();
  const pilot = usePilot();
  const cards = CARDS.filter((card) => isHrefOpen(pilot, card.href));
  return (
    <Band labelledBy="power-title" className="bg-card">
      <SectionHead id="power-title" title={c.power.title} lead={c.power.lead} />
      <div className="grid gap-4 lg:grid-cols-3">
        {cards.map(({ key, scene, href, alt, wide, id }, i) => {
          const copy = c.power[key] as { title: string; body: string; cta: string; alt?: string };
          return (
            <article
              key={key}
              id={id}
              aria-labelledby={`power-${key}`}
              data-reveal
              style={{ ["--i" as string]: i }}
              className={cn("flex scroll-mt-24 flex-col overflow-hidden rounded-lg bg-background", wide && "lg:col-span-2")}
            >
              <MotionScene
                scene={scene}
                label={m.features[scene].alt}
                // Phones keep the three strongest scenes (market, tenders, studio); the rest stay as text + link.
                className={cn("border-b border-divider bg-card", i >= 3 && "max-lg:hidden")}
              />
              <div className="flex flex-1 flex-col gap-2 p-5">
                <h3 id={`power-${key}`} className="m-0 text-lg font-bold leading-[1.35]">
                  {copy.title}
                </h3>
                <p className="m-0 flex-1 text-[15px] leading-[1.7] text-muted-foreground">{copy.body}</p>
                <div className="flex flex-wrap gap-x-6 pt-2">
                  <TextLink href={href} testId={`power-cta-${key}`}>
                    {copy.cta}
                  </TextLink>
                  {alt && copy.alt && isHrefOpen(pilot, alt) ? <TextLink href={alt}>{copy.alt}</TextLink> : null}
                </div>
              </div>
            </article>
          );
        })}

        <article
          aria-labelledby="power-guides"
          data-reveal
          style={{ ["--i" as string]: CARDS.length }}
          className="grid overflow-hidden rounded-lg bg-background lg:col-span-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        >
          <div className="flex flex-col gap-2 p-5 lg:p-8">
            <h3 id="power-guides" className="m-0 text-lg font-bold leading-[1.35]">
              {c.power.guides.title}
            </h3>
            <p className="m-0 text-[15px] leading-[1.7] text-muted-foreground">{c.power.guides.body}</p>
            <GuidePage className="mt-2 h-24 w-auto self-start" />
          </div>
          <div className="flex flex-col gap-2 border-t border-divider p-5 lg:border-s lg:border-t-0 lg:p-8">
            {guides.length > 0 ? (
              <ul className="m-0 flex list-none flex-col p-0">
                {guides.map((g) => (
                  <li key={g.slug} className="border-b border-divider last:border-b-0">
                    <Link
                      href={`/guides/${encodeURIComponent(g.slug)}`}
                      className="focus-ring flex min-h-12 items-center rounded-xs py-2 text-[15px] font-medium hover:text-action-text"
                    >
                      {g.title}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            <TextLink href="/guides" testId="power-cta-guides">
              {c.power.guides.cta}
            </TextLink>
          </div>
        </article>
      </div>
    </Band>
  );
}

/** A guide page whose lines fill in, then a check lands (identity colours, stroke 1.5). */
function GuidePage({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" aria-hidden className={className}>
      <rect x="20" y="6" width="72" height="84" rx="8" fill="hsl(var(--card))" stroke="hsl(var(--ink))" strokeWidth="1.5" />
      <rect x="32" y="20" width="36" height="6" rx="3" fill="hsl(var(--ink))" />
      {[38, 52, 66].map((y, i) => (
        <rect key={y} className={guideLineClass} style={{ animationDelay: `${i * 0.25}s` }} x="32" y={y} width="48" height="4" rx="2" fill="hsl(var(--border-strong))" />
      ))}
      <g className={guideTickClass}>
        <circle cx="92" cy="72" r="14" fill="hsl(var(--action))" />
        <path d="M85 72l5 5 9-10" fill="none" stroke="hsl(var(--action-foreground))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

"use client";

/**
 * S-Customer: the calm home for building owners and guests. One question
 * («كيف نساعدك في مصعدك؟»), the navy illustration card, three paths with
 * drawings, and the three trust lines. Signed in, the latest requests follow.
 * Signed-in customers only: guests get the v11 hero (components/home/v11).
 */
import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { useV2 } from "@/lib/i18n/v2";
import { BrokenArt, BuildArt, CabinArt, PartArt } from "./art";

const PATHS: Array<{ key: "broken" | "part" | "build"; href: string; bg: string; Art: () => ReactNode }> = [
  { key: "broken", href: "/technicians/request", bg: "bg-signal-soft", Art: BrokenArt },
  { key: "part", href: "/market", bg: "bg-action-soft", Art: PartArt },
  { key: "build", href: "/need", bg: "bg-divider", Art: BuildArt },
];

export function CustomerHome({ greeting, children }: { greeting?: string; children?: ReactNode }) {
  const c = useV2();
  const Chevron = c.ar ? ChevronLeft : ChevronRight;
  return (
    <section data-v2 aria-labelledby="home-ask" className="bg-background">
      <div className="mx-auto grid max-w-6xl gap-4 px-5 pb-8 pt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-12 lg:px-8 lg:py-12">
        <div className="flex flex-col gap-2 lg:col-start-1">
          {greeting ? <p className="m-0 text-sm font-semibold text-muted-foreground">{greeting}</p> : null}
          {/* The page's h1 for a signed-in customer (the guest hero, with its own h1, is hidden then). */}
          <h1 id="home-ask" className="m-0 text-[26px] font-bold leading-[1.35] lg:text-[32px]">
            {c.home.guestTitle}
          </h1>
          <p className="m-0 text-sm leading-[1.7] text-muted-foreground">{c.home.guestBody}</p>
        </div>

        <div className="relative flex h-[136px] items-center overflow-hidden rounded-xl bg-ink lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:h-full lg:min-h-[320px] lg:flex-col lg:items-stretch lg:justify-center lg:gap-6 lg:p-8">
          <CabinArt className="absolute bottom-0 end-2 h-[136px] w-[136px] lg:hidden" />
          <div className="relative flex max-w-[190px] flex-col gap-2 px-5 text-white lg:max-w-none lg:p-0">
            <span className="text-[17px] font-bold leading-[1.4] lg:text-[22px]">{c.home.heroTitle}</span>
            <span className="text-[13px] leading-relaxed text-on-ink-muted">{c.home.heroBody}</span>
          </div>
          {/* Desktop: the three intents fill the navy panel as large tiles (W-34); phones keep the list below. */}
          <ul className="m-0 hidden list-none flex-col gap-3 p-0 lg:flex">
            {PATHS.map(({ key, href, bg, Art }) => {
              const [title, body] = c.home.paths[key];
              return (
                <li key={key}>
                  <Link href={href} className="focus-ring press flex items-center gap-4 rounded-lg bg-ink-2 px-5 py-4 text-white hover:bg-ink-3">
                    <span className={`grid size-[72px] shrink-0 place-items-center overflow-hidden rounded-md ${bg}`}>
                      <Art />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="text-lg font-semibold">{title}</span>
                      <span className="text-[13px] leading-relaxed text-on-ink-muted">{body}</span>
                    </span>
                    <Chevron aria-hidden className="size-5 shrink-0 text-on-ink-muted" strokeWidth={1.75} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <ul className="m-0 flex list-none flex-col gap-3 p-0 lg:hidden">
          {PATHS.map(({ key, href, bg, Art }, i) => {
            const [title, body] = c.home.paths[key];
            return (
              <li key={key} className="v2-rise" style={{ ["--i" as string]: i }}>
                <Link href={href} className="focus-ring press flex items-center gap-4 rounded-lg bg-card px-4 py-3 shadow-1">
                  <span className={`grid size-[68px] shrink-0 place-items-center overflow-hidden rounded-md ${bg}`}>
                    <Art />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-base font-semibold">{title}</span>
                    <span className="text-[13px] leading-relaxed text-muted-foreground">{body}</span>
                  </span>
                  <Chevron aria-hidden className="size-5 shrink-0 text-radio-ring" strokeWidth={1.75} />
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex flex-col gap-3 lg:col-start-1">
          <ul className="m-0 flex list-none flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
            {c.home.trust.map((t) => (
              <li key={t} className="flex items-center gap-3 text-[13px] font-medium">
                <CheckCircle2 aria-hidden className="size-[18px] shrink-0 fill-success-soft text-success" strokeWidth={1.75} />
                {t}
              </li>
            ))}
          </ul>
          <Link href="/need" data-testid="home-need-cta" className="focus-ring flex min-h-11 items-center justify-center rounded-md text-sm font-semibold text-action-text">
            {c.home.needCta}
          </Link>
        </div>
        {children ? <div className="lg:col-span-2">{children}</div> : null}
      </div>
    </section>
  );
}

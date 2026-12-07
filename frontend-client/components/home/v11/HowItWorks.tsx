"use client";

/**
 * «كيف تحصل على أفضل سعر؟»: the three steps of a quote request as floors on
 * one shaft (the v2 floor language; Latin digits). A real sequence, so the
 * numbers carry meaning. Phones: a vertical shaft; desktop: a horizontal one.
 */
import { useHomeCopy } from "@/lib/i18n/home";
import { Band, SectionHead } from "./parts";

export function HowItWorks() {
  const c = useHomeCopy();
  return (
    <Band labelledBy="how-title" className="bg-card">
      <SectionHead id="how-title" title={c.how.title} />
      <ol aria-label={c.how.floors} className="relative m-0 grid list-none gap-8 p-0 lg:grid-cols-3 lg:gap-12">
        {/* the shaft: vertical on phones, horizontal on desktop */}
        <span aria-hidden className="absolute bottom-6 start-[18px] top-6 w-px bg-border lg:bottom-auto lg:end-[calc((100%_-_96px)/3_-_19px)] lg:start-[18px] lg:top-[18px] lg:h-px lg:w-auto" />
        {c.how.steps.map(([title, body], i) => (
          <li key={title} data-reveal style={{ ["--i" as string]: i }} className="relative flex gap-4 lg:flex-col">
            <span className="relative grid size-[38px] shrink-0 place-items-center rounded-full bg-action text-[15px] font-bold text-action-foreground tabular-nums shadow-call">
              {i + 1}
            </span>
            <span className="flex flex-col gap-1">
              <h3 className="m-0 text-lg font-bold leading-[1.35]">{title}</h3>
              <p className="m-0 text-[15px] leading-[1.7] text-muted-foreground">{body}</p>
            </span>
          </li>
        ))}
      </ol>
    </Band>
  );
}

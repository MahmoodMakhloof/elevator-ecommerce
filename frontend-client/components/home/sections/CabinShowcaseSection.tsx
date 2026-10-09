"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CABIN_SHOTS } from "@/lib/home/cabin-shots";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Montra Cabin Studio on the home page, kept to one idea: a finished cabin in
 * a dark showroom panel, a one-line promise, and a way in. Style chips swap
 * the photo with a short crossfade.
 *
 * The live three.js cabin that used to sit here was replaced with photos on
 * 2026-10-08 at the owner's request. The photos are listed in
 * `lib/home/cabin-shots.ts`; the home page no longer loads three.js at all.
 *
 * The panel stays dark in both themes (it is a showroom, not a surface), so
 * it uses fixed navy values rather than the theme tokens.
 *
 * Layout: copy on the start side and the stage on the end side on desktop;
 * on a phone the headline comes first, then the stage, then the actions.
 */
export function CabinShowcaseSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const lang = locale === "ar" ? "ar" : "en";
  const [activeId, setActiveId] = useState(CABIN_SHOTS[0].id);

  const points = [
    L("خامات حقيقية تشوفها قبل ما تطلب", "Real finishes you see before you order"),
    L("السعر بيتحدّث مع كل اختيار", "The price updates as you choose"),
    L("رسومات PDF وDXF للمهندس", "PDF and DXF drawings for your engineer"),
  ];

  return (
    <section
      id="cabin-studio"
      aria-labelledby="cabin-studio-title"
      className="py-12 md:py-20"
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-[#0B1226] text-white shadow-xl">
          {/* Showroom light: a soft pool behind the stage, a faint drawing grid. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_70%_45%,rgba(26,143,255,0.28),transparent_70%)] rtl:bg-[radial-gradient(60%_70%_at_30%_45%,rgba(26,143,255,0.28),transparent_70%)]"
          />
          <div
            aria-hidden
            className="blueprint-grid pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
          />

          <div className="grid lg:grid-cols-12">
            {/* Copy */}
            <div className="flex flex-col justify-center gap-6 p-6 pb-0 sm:p-10 sm:pb-0 lg:col-span-5 lg:p-12 lg:pe-0">
              <div>
                <p className="text-sm font-semibold text-[#6FB6FF]">
                  {L("استوديو مونترا", "Montra Studio")}
                </p>
                <h2
                  id="cabin-studio-title"
                  className="mt-2 text-balance text-3xl font-bold leading-tight tracking-tight md:text-[2.5rem]"
                >
                  {L("صمّم كابينة أسانسيرك بنفسك", "Design your elevator cabin yourself")}
                </h2>
                <p className="mt-3 max-w-md text-base leading-relaxed text-white/70">
                  {L(
                    "اختار الستايل والخامات وشوف النتيجة قدامك — وبعدها مصانع مونترا بتنفّذها.",
                    "Pick the style and finishes and see the result live — then Montra's factories build it.",
                  )}
                </p>
              </div>

              <ul className="hidden flex-col gap-2.5 lg:flex">
                {points.map((point) => (
                  <li key={point} className="flex items-center gap-2.5 text-sm text-white/85">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#1A8FFF]/20 text-[#6FB6FF]">
                      <Check className="size-3.5" aria-hidden />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>

              <div className="hidden flex-wrap items-center gap-3 lg:flex">
                <StudioActions L={L} />
              </div>
            </div>

            {/* Stage: the photos, stacked; only the active one is visible */}
            <div className="relative p-6 pt-6 sm:p-10 sm:pt-8 lg:col-span-7 lg:p-12">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-white/10 bg-[#101a36] shadow-2xl lg:aspect-auto lg:h-[26rem]">
                {CABIN_SHOTS.map((shot, index) => {
                  const active = shot.id === activeId;
                  return (
                    <Image
                      key={shot.id}
                      src={shot.src}
                      alt={active ? shot.alt[lang] : ""}
                      fill
                      sizes="(min-width: 1024px) 60vw, 100vw"
                      priority={false}
                      loading={index === 0 ? "eager" : "lazy"}
                      aria-hidden={!active}
                      className={cn(
                        "object-cover transition-opacity duration-500 ease-out",
                        active ? "opacity-100" : "opacity-0",
                      )}
                    />
                  );
                })}
              </div>

              {/* Style chips: each one shows that style's cabin. */}
              <div
                className="mt-4 flex gap-1 overflow-x-auto rounded-full border border-white/10 bg-white/[0.06] p-1 backdrop-blur-md [scrollbar-width:none] sm:mx-auto sm:w-fit"
                role="group"
                aria-label={L("جرّب ستايل", "Try a style")}
              >
                {CABIN_SHOTS.map((shot) => {
                  const active = shot.id === activeId;
                  return (
                    <button
                      key={shot.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setActiveId(shot.id)}
                      className={cn(
                        "flex min-h-10 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6FB6FF] sm:px-5 sm:text-sm",
                        active ? "bg-white text-[#0B1226]" : "text-white/70 hover:text-white",
                      )}
                    >
                      {shot.label[lang]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Phone actions sit under the stage. */}
            <div className="flex flex-col gap-3 p-6 pt-0 sm:flex-row sm:px-10 sm:pb-10 lg:hidden">
              <StudioActions L={L} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function StudioActions({ L }: { L: (ar: string, en: string) => string }) {
  return (
    <>
      <Button size="lg" asChild className="bg-white text-[#0B1226] hover:bg-white/90">
        <Link href="/studio">
          {L("ابدأ التصميم", "Start designing")}
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </Link>
      </Button>
      <Button
        size="lg"
        variant="ghost"
        asChild
        className="text-white hover:bg-white/10 hover:text-white"
      >
        <Link href="/studio?tool=references">{L("تصميمات جاهزة", "Ready designs")}</Link>
      </Button>
    </>
  );
}

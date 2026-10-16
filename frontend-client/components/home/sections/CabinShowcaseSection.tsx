"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CABIN_SHOTS } from "@/lib/home/cabin-shots";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Montra Cabin Studio on the home page, kept to one idea: a finished cabin in
 * a dark showroom panel, a one-line promise, and a way in. Style chips sit on
 * the photo and swap it with a short crossfade.
 *
 * The live three.js cabin that used to sit here was replaced with photos on
 * 2026-10-08 at the owner's request. The photos are listed in
 * `lib/home/cabin-shots.ts`; the home page no longer loads three.js at all.
 *
 * The panel stays dark in both themes (it is a showroom, not a surface), so
 * it uses fixed navy values rather than the theme tokens.
 *
 * Layout: copy and actions on the start side, the photo on the end side on
 * desktop; on a phone the headline, then the photo, then the actions.
 */
export function CabinShowcaseSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const lang = locale === "ar" ? "ar" : "en";
  const [activeId, setActiveId] = useState(CABIN_SHOTS[0].id);

  return (
    <section
      id="cabin-studio"
      aria-labelledby="cabin-studio-title"
      className="py-9 md:py-20"
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative isolate overflow-hidden rounded-3xl bg-[#0B1226] text-white">
          {/* One soft pool of showroom light behind the photo. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_70%_50%,rgba(26,143,255,0.22),transparent_70%)] rtl:bg-[radial-gradient(60%_60%_at_30%_50%,rgba(26,143,255,0.22),transparent_70%)]"
          />

          <div className="grid grid-cols-1 items-center gap-5 p-5 sm:p-8 lg:grid-cols-12 lg:gap-10 lg:p-12">
            {/* Copy */}
            <div className="lg:col-span-5">
              <p className="text-sm font-semibold text-[#6FB6FF]">
                {L("استوديو الكبائن", "Cabin Studio")}
              </p>
              <h2
                id="cabin-studio-title"
                className="mt-1.5 text-[1.6rem] font-bold leading-snug tracking-tight sm:text-balance sm:text-3xl md:text-4xl"
              >
                {/* A phone gets the short form, so the headline fits one line. */}
                <span className="sm:hidden">{L("صمّم كابينتك بنفسك", "Design your cabin yourself")}</span>
                <span className="hidden sm:inline">
                  {L("صمّم كابينة أسانسيرك بنفسك", "Design your elevator cabin yourself")}
                </span>
              </h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-white/70 md:text-base">
                {L(
                  "اختار الستايل والخامات وشوف السعر قدامك.",
                  "Pick the style and finishes and see the price as you go.",
                )}
              </p>

              <div className="mt-8 hidden items-center gap-3 lg:flex">
                <StudioActions L={L} />
              </div>
            </div>

            {/* Photo; the style chips sit under it on a phone and over its foot from sm up. */}
            <div className="relative flex flex-col gap-3 lg:col-span-7">
              <div className="relative aspect-[16/11] overflow-hidden rounded-2xl bg-[#101a36] lg:aspect-[4/3]">
                {CABIN_SHOTS.map((shot, index) => {
                  const active = shot.id === activeId;
                  return (
                    <Image
                      key={shot.id}
                      src={shot.src}
                      alt={active ? shot.alt[lang] : ""}
                      fill
                      sizes="(min-width: 1024px) 55vw, 100vw"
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
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-1/3 bg-gradient-to-t from-black/50 to-transparent sm:block"
                />
              </div>

              <div
                className="flex gap-1 overflow-x-auto rounded-full bg-white/10 p-1 [scrollbar-width:none] sm:absolute sm:bottom-3 sm:start-1/2 sm:-translate-x-1/2 sm:bg-black/40 sm:backdrop-blur-md rtl:sm:translate-x-1/2"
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
                        "flex min-h-9 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6FB6FF] sm:px-4 sm:text-sm",
                        active ? "bg-white text-[#0B1226]" : "text-white/80 hover:text-white",
                      )}
                    >
                      {shot.label[lang]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Phone actions sit under the photo, side by side. */}
            <div className="grid grid-cols-2 gap-2 lg:hidden">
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
        className="border border-white/20 text-white hover:bg-white/10 hover:text-white"
      >
        <Link href="/studio?tool=references">{L("تصميمات جاهزة", "Ready designs")}</Link>
      </Button>
    </>
  );
}

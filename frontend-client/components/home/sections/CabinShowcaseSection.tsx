"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, Box, Check, Rotate3d } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CABIN_PRESETS } from "@/components/home/cabinPresets";
import { STYLE_META } from "@/lib/cabin/style-meta";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// three.js lives only in this chunk; it is requested once the stage nears the viewport.
const HomeCabinShowcase = dynamic(() => import("../HomeCabinShowcase"), {
  ssr: false,
  loading: () => <StageSkeleton />,
});

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const subscribeReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    // Server render never animates anything; the client value takes over on hydration.
    () => true,
  );
}

function StageSkeleton() {
  return (
    <div className="flex h-full w-full items-center justify-center" aria-hidden>
      <Box className="size-10 animate-pulse text-muted-foreground/40" />
    </div>
  );
}

const hex = (value: number) => `#${value.toString(16).padStart(6, "0")}`;

/**
 * Montra Cabin Studio on the home page, kept to one idea: a live cabin in a
 * dark showroom panel that the visitor can turn and restyle, a one-line
 * promise, and a way in. The cabin is one of the studio's reference designs
 * per style chip, rendered by a lazily loaded three.js view that is only
 * requested once the stage nears the viewport, so the home page's initial JS
 * never carries three.js or the studio itself.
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
  const [style, setStyle] = useState(CABIN_PRESETS[0].style);
  const preset =
    CABIN_PRESETS.find((p) => p.style === style) ?? CABIN_PRESETS[0];
  const reducedMotion = usePrefersReducedMotion();

  // Mount the 3D view only once the stage is within 200px of the viewport.
  const stage = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = stage.current;
    if (!el || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near]);

  const points = [
    L("خامات حقيقية تشوفها 3D", "Real materials, in 3D"),
    L("السعر بيتحدّث مع كل اختيار", "The price updates as you choose"),
    L("رسومات PDF وDXF للمهندس", "PDF and DXF drawings for your engineer"),
  ];

  return (
    <section
      id="cabin-studio"
      aria-labelledby="cabin-studio-title"
      className="py-16 md:py-24"
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-[#0B1226] text-white shadow-xl">
          {/* Showroom light: a soft pool behind the cabin, a faint drawing grid. */}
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
                  {L(
                    "صمّم كابينة أسانسيرك بنفسك",
                    "Design your elevator cabin yourself",
                  )}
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
                  <li
                    key={point}
                    className="flex items-center gap-2.5 text-sm text-white/85"
                  >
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

            {/* Stage */}
            <div className="relative lg:col-span-7">
              <div className="relative aspect-[4/5] sm:aspect-[5/4] lg:aspect-auto lg:h-[34rem]">
                <span className="absolute end-4 top-4 z-10 hidden items-center gap-1.5 text-xs text-white/55 sm:inline-flex">
                  <Rotate3d className="size-3.5" aria-hidden />
                  {L("اسحب للفّ الكابينة", "Drag to turn the cabin")}
                </span>

                <div
                  ref={stage}
                  className="absolute inset-x-0 bottom-20 top-6 mx-auto max-w-md"
                >
                  {near ? (
                    <HomeCabinShowcase
                      preset={preset}
                      autoRotate={!reducedMotion}
                    />
                  ) : (
                    <StageSkeleton />
                  )}
                </div>

                {/* Style chips: each one loads that style's reference design. */}
                <div className="absolute inset-x-4 bottom-4 z-10 sm:inset-x-auto sm:start-1/2 sm:-translate-x-1/2 rtl:sm:translate-x-1/2">
                  <div
                    className="flex gap-1 overflow-x-auto rounded-full [scrollbar-width:none] border border-white/10 bg-white/[0.06] p-1 backdrop-blur-md"
                    role="group"
                    aria-label={L("جرّب ستايل", "Try a style")}
                  >
                    {CABIN_PRESETS.map((p) => {
                      const active = p.style === preset.style;
                      const meta = STYLE_META[p.style];
                      return (
                        <button
                          key={p.style}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setStyle(p.style)}
                          className={cn(
                            "flex min-h-10 flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6FB6FF] sm:px-4 sm:text-sm",
                            active
                              ? "bg-white text-[#0B1226]"
                              : "text-white/70 hover:text-white",
                          )}
                        >
                          {/* The design's wall and floor finish (3D material colours, not UI tokens). */}
                          <span
                            className="hidden size-3.5 shrink-0 rounded-full ring-1 ring-black/20 sm:block"
                            style={{
                              background: `linear-gradient(135deg, ${hex(p.wall.color)} 0 50%, ${hex(p.floor.color)} 50% 100%)`,
                            }}
                            aria-hidden
                          />
                          <span className="truncate">
                            {meta ? L(meta.ar, meta.en) : L(p.ar, p.en)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Phone actions sit under the stage. */}
            <div className="flex flex-col gap-3 p-6 pt-2 sm:flex-row sm:px-10 sm:pb-10 lg:hidden">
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
      <Button
        size="lg"
        asChild
        className="bg-white text-[#0B1226] hover:bg-white/90"
      >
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
        <Link href="/studio?tool=references">
          {L("تصميمات جاهزة", "Ready designs")}
        </Link>
      </Button>
    </>
  );
}

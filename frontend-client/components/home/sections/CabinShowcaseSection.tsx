"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Box, Check, Rotate3d } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CABIN_PRESETS } from "@/components/home/cabinPresets";
import { STYLE_META } from "@/lib/cabin/style-meta";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/media";
import { cn } from "@/lib/utils";

// three.js lives only in this chunk. It is requested only from md up, once the
// stage nears the viewport, so phones never download it.
const HomeCabinShowcase = dynamic(() => import("../HomeCabinShowcase"), {
  ssr: false,
  loading: () => <StageSkeleton />,
});

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const MD_QUERY = "(min-width: 768px)";

function subscribeQuery(query: string) {
  return (onChange: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  };
}
const subscribeReducedMotion = subscribeQuery(REDUCED_MOTION);
const subscribeMd = subscribeQuery(MD_QUERY);

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    // Server render never animates anything; the client value takes over on hydration.
    () => true,
  );
}

/** true from md up; false on the server and on phones (same gate as the guides explorer). */
function useIsMdUp() {
  return useSyncExternalStore(subscribeMd, () => window.matchMedia(MD_QUERY).matches, () => false);
}

function StageSkeleton() {
  return (
    <div className="flex h-full w-full items-center justify-center" aria-hidden>
      <Box className="size-10 animate-pulse text-navy-foreground/40" />
    </div>
  );
}

const hex = (value: number) => `#${value.toString(16).padStart(6, "0")}`;
/** A preset's wall and floor finish as a split swatch (3D material colours, not UI tokens). */
const swatch = (p: (typeof CABIN_PRESETS)[number]) => ({
  background: `linear-gradient(135deg, ${hex(p.wall.color)} 0 50%, ${hex(p.floor.color)} 50% 100%)`,
});

/**
 * Montra Cabin Studio on the home page (spec §4.5). From md up: a live cabin
 * the visitor can turn and restyle, rendered by a lazily loaded three.js view
 * that is mounted only once the stage nears the viewport. On phones: a
 * cabin photo with the four styles as swatches and the way in — no
 * three.js request at all. Both stages sit in the same fixed-size frame, so
 * swapping one for the other never shifts the layout.
 *
 * The panel is navy in both themes (a showroom, not a surface).
 */
export function CabinShowcaseSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [style, setStyle] = useState(CABIN_PRESETS[0].style);
  const preset = CABIN_PRESETS.find((p) => p.style === style) ?? CABIN_PRESETS[0];
  const reducedMotion = usePrefersReducedMotion();
  const mdUp = useIsMdUp();
  const poster = media("cabin-luxury", locale);

  // Mount the 3D view only once the stage is within 200px of the viewport.
  // The stage is display:none on phones, so it never intersects there.
  const stage = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = stage.current;
    if (!el || near || !mdUp) return;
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
  }, [near, mdUp]);

  const points = [
    L("خامات حقيقية تشوفها 3D", "Real materials, in 3D"),
    L("السعر بيتحدّث مع كل اختيار", "The price updates as you choose"),
    L("رسومات PDF وDXF للمهندس", "PDF and DXF drawings for your engineer"),
  ];

  return (
    <section id="cabin-studio" aria-labelledby="cabin-studio-title" className="py-14 md:py-24">
      <div className="container px-4 sm:px-6 lg:px-8">
        <div className="relative isolate overflow-hidden rounded-xl bg-navy text-navy-foreground shadow-lg">
          {/* Showroom light: a soft pool behind the cabin, a faint drawing grid. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_70%_45%,hsl(var(--primary)/0.28),transparent_70%)] rtl:bg-[radial-gradient(60%_70%_at_30%_45%,hsl(var(--primary)/0.28),transparent_70%)]"
          />
          <div
            aria-hidden
            className="blueprint-grid pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
          />

          <div className="grid lg:grid-cols-12">
            {/* Copy */}
            <div className="flex flex-col justify-center gap-6 p-5 pb-0 sm:p-10 sm:pb-0 lg:col-span-5 lg:p-12 lg:pe-0">
              <div>
                <p className="text-small font-semibold text-navy-foreground/80">{L("استوديو الكبائن", "Cabin Studio")}</p>
                <h2 id="cabin-studio-title" className="mt-2 text-h2 text-navy-foreground">
                  {L("صمّم كابينة أسانسيرك بنفسك", "Design your elevator cabin yourself")}
                </h2>
                <p className="mt-3 max-w-md text-body text-navy-foreground/75">
                  {L(
                    "اختار الستايل والخامات وشوف النتيجة قدامك — وبعدها مصانع مونترا بتنفّذها.",
                    "Pick the style and finishes and see the result live — then Montra's factories build it.",
                  )}
                </p>
              </div>

              <ul className="hidden flex-col gap-2.5 lg:flex">
                {points.map((point) => (
                  <li key={point} className="flex items-center gap-2.5 text-small text-navy-foreground/85">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-navy-foreground/10 text-navy-foreground">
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

            {/* Stage: one frame, two contents (phone poster / md+ 3D). */}
            <div className="relative lg:col-span-7">
              <div className="relative aspect-[4/3] sm:aspect-[5/4] lg:aspect-auto lg:h-[34rem]">
                {/* Phones: a cabin photo with the four styles as swatches, no three.js.
                    md:hidden + lazy, so tablets and desktops never download it. */}
                <div className="absolute inset-5 overflow-hidden rounded-lg border border-navy-foreground/15 sm:inset-10 md:hidden">
                  <Image src={poster.src} alt={poster.alt} fill sizes="(min-width: 640px) 80vw, 90vw" className="object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/30 to-transparent" aria-hidden />
                  <ul className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-4 p-4" aria-label={L("الستايلات المتاحة", "Available styles")}>
                    {CABIN_PRESETS.map((p) => {
                      const meta = STYLE_META[p.style];
                      return (
                        <li key={p.style} className="flex flex-col items-center gap-1.5">
                          <span className="size-8 rounded-full ring-2 ring-navy-foreground/30" style={swatch(p)} aria-hidden />
                          <span className="text-caption text-navy-foreground">{meta ? L(meta.ar, meta.en) : L(p.ar, p.en)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* md+: the live cabin. */}
                <div className="hidden md:block">
                  <span className="absolute end-4 top-4 z-10 inline-flex items-center gap-1.5 text-caption text-navy-foreground/60">
                    <Rotate3d className="size-3.5" aria-hidden />
                    {L("اسحب للفّ الكابينة", "Drag to turn the cabin")}
                  </span>

                  <div ref={stage} className="absolute inset-x-0 bottom-20 top-6 mx-auto max-w-md">
                    {mdUp && near ? <HomeCabinShowcase preset={preset} autoRotate={!reducedMotion} /> : <StageSkeleton />}
                  </div>

                  {/* Style chips: each one loads that style's reference design. */}
                  <div className="absolute bottom-4 start-1/2 z-10 -translate-x-1/2 rtl:translate-x-1/2">
                    <div
                      className="scrollbar-hide flex gap-1 overflow-x-auto rounded-full border border-navy-foreground/10 bg-navy-foreground/5 p-1 backdrop-blur-md"
                      role="group"
                      aria-label={L("جرّب ستايل", "Try a style")}
                    >
                      {CABIN_PRESETS.map((p) => {
                        const active = p.style === preset.style;
                        const meta = STYLE_META[p.style];
                        return (
                          <Button
                            key={p.style}
                            type="button"
                            variant="ghost"
                            aria-pressed={active}
                            onClick={() => setStyle(p.style)}
                            className={cn(
                              "h-11 shrink-0 rounded-full px-4 text-small",
                              active
                                ? "bg-navy-foreground text-navy hover:bg-navy-foreground hover:text-navy"
                                : "text-navy-foreground/75 hover:bg-navy-foreground/10 hover:text-navy-foreground",
                            )}
                          >
                            <span className="size-3.5 shrink-0 rounded-full ring-1 ring-navy/20" style={swatch(p)} aria-hidden />
                            <span className="truncate">{meta ? L(meta.ar, meta.en) : L(p.ar, p.en)}</span>
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Phone/tablet actions sit under the stage. */}
            <div className="flex flex-col gap-3 p-5 pt-0 sm:flex-row sm:px-10 sm:pb-10 lg:hidden">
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
      <Button size="touch" asChild>
        <Link href="/studio">
          {L("ابدأ التصميم", "Start designing")}
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </Link>
      </Button>
      <Button
        size="touch"
        variant="ghost"
        asChild
        className="text-navy-foreground hover:bg-navy-foreground/10 hover:text-navy-foreground"
      >
        <Link href="/studio?tool=references">{L("تصميمات جاهزة", "Ready designs")}</Link>
      </Button>
    </>
  );
}

"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, BadgeCheck, Box, Ruler, Rotate3d, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CABIN_PRESETS } from "@/components/home/cabinPresets";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// three.js lives only in this chunk; it is requested once the stage nears the viewport.
const HomeCabinShowcase = dynamic(() => import("../HomeCabinShowcase"), {
  ssr: false,
  loading: () => <StageSkeleton />,
});

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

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
      <Box className="h-10 w-10 animate-pulse text-scrim-foreground/25" />
    </div>
  );
}

const hex = (value: number) => `#${value.toString(16).padStart(6, "0")}`;

/**
 * 3D cabin showcase: the cabin studio's promise in one glance. A lazily
 * loaded three.js cabin (never in the initial home JS) on a dark "showroom"
 * stage, with a material dock to swap finishes, and a CTA into the full
 * configurator at `/design-cabin`.
 *
 * The stage is always deep navy (`scrim`, identical in light and dark mode)
 * so the metallic finishes read the same whatever the site theme.
 */
export function CabinShowcaseSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [presetId, setPresetId] = useState(CABIN_PRESETS[0].id);
  const preset = CABIN_PRESETS.find((p) => p.id === presetId) ?? CABIN_PRESETS[0];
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
    {
      icon: Ruler,
      title: L("جاهزة أو من الصفر", "Ready-made or from scratch"),
      text: L(
        "ابدأ من كابينة جاهزة وعدّل فيها، أو حدّد مقاساتك وخاماتك من الصفر.",
        "Start from a ready-made cabin or set your own dimensions and materials.",
      ),
    },
    {
      icon: Tag,
      title: L("سعر لحظي", "Live price"),
      text: L(
        "السعر بيتحدث تلقائيًا مع كل اختيار، من غير ما تستنى عرض سعر.",
        "The price updates with every choice — no waiting for a quote.",
      ),
    },
    {
      icon: BadgeCheck,
      title: L("سعر ومعاد ثابتين", "Fixed price and date"),
      text: L(
        "إحنا بنختار المصنع اللي هينفّذ، وسعرك ومعادك ثابتين.",
        "We pick the factory that builds it, and your price and date stay fixed.",
      ),
    },
  ];

  return (
    <section className="overflow-hidden py-16 md:py-24">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          {...fadeUp}
          className="grid overflow-hidden rounded-2xl border border-border bg-card shadow-lg lg:grid-cols-12"
        >
          {/* Copy — the start side on desktop, below the stage on mobile. */}
          <div className="flex flex-col gap-8 p-6 sm:p-10 lg:col-span-5 lg:p-12">
            <div className="flex flex-col items-start gap-4">
              <Badge variant="electric">{L("استوديو الكابينة 3D", "3D cabin studio")}</Badge>
              <h2 className="text-balance text-3xl font-bold leading-tight tracking-tight text-foreground md:text-4xl">
                {L("صمّم كابينة أسانسيرك بتقنية 3D", "Design your elevator cabin in 3D")}
              </h2>
              <p className="max-w-md text-base leading-relaxed text-muted-foreground">
                {L(
                  "اختار الخامات والألوان والإضاءة وشوف الكابينة قدامك قبل التنفيذ.",
                  "Pick the materials, colours and lighting and see the cabin before it's built.",
                )}
              </p>
            </div>

            <ul className="flex flex-col divide-y divide-border border-y border-border">
              {points.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex items-start gap-4 py-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-electric/20 bg-electric/10 text-electric">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-foreground">{title}</span>
                    <span className="text-sm leading-relaxed text-muted-foreground">{text}</span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-auto">
              <Button size="lg" variant="electric" asChild className="w-full sm:w-auto">
                <Link href="/design-cabin">
                  {L("ابدأ التصميم", "Start designing")}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          </div>

          {/* Stage — on top on mobile, the end side on desktop. */}
          <div className="relative order-first flex min-h-[32rem] flex-col bg-scrim text-scrim-foreground lg:order-none lg:col-span-7 lg:min-h-[36rem]">
            <div className="pointer-events-none absolute inset-0 blueprint-grid" aria-hidden />
            {/* Overhead spotlight and the pool of light it throws on the floor. */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-2/3 bg-[radial-gradient(ellipse_55%_70%_at_50%_0%,hsl(var(--electric)/0.28),transparent_70%)]"
              aria-hidden
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-20 h-40 bg-[radial-gradient(ellipse_40%_45%_at_50%_60%,hsl(0_0%_100%/0.14),transparent_70%)]"
              aria-hidden
            />

            {/* Current finish and the drag hint. */}
            <div className="relative z-10 flex items-center justify-between gap-3 p-4 sm:p-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-scrim-foreground/15 bg-scrim-foreground/5 px-3 py-1.5 text-xs font-medium backdrop-blur">
                <span
                  className="size-2.5 rounded-full ring-1 ring-scrim-foreground/30"
                  style={{ background: hex(preset.wall.color) }}
                  aria-hidden
                />
                <span aria-live="polite">{L(preset.ar, preset.en)}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-scrim-foreground/60">
                <Rotate3d className="h-3.5 w-3.5" aria-hidden />
                {L("اسحب للف الكابينة", "Drag to rotate the cabin")}
              </span>
            </div>

            <div ref={stage} className="relative z-0 mx-auto w-full max-w-md flex-1">
              <div className="absolute inset-0">
                {near ? <HomeCabinShowcase preset={preset} autoRotate={!reducedMotion} /> : <StageSkeleton />}
              </div>
            </div>

            {/* Material dock. */}
            <div className="relative z-10 p-4 sm:p-5">
              <div
                className="mx-auto flex w-full max-w-lg items-stretch gap-1.5 rounded-xl border border-scrim-foreground/10 bg-scrim-foreground/5 p-1.5 backdrop-blur"
                role="group"
                aria-label={L("جرّب تشطيب", "Try a finish")}
              >
                {CABIN_PRESETS.map((p) => {
                  const active = p.id === preset.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPresetId(p.id)}
                      className={cn(
                        "flex flex-1 flex-col items-center gap-2 whitespace-nowrap rounded-lg px-2 py-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric sm:flex-row sm:justify-center sm:text-sm",
                        active
                          ? "bg-scrim-foreground text-scrim shadow-md"
                          : "text-scrim-foreground/75 hover:bg-scrim-foreground/10 hover:text-scrim-foreground",
                      )}
                    >
                      {/* Swatch of the preset's wall and floor finish (3D material colours, not UI tokens). */}
                      <span
                        className="size-6 shrink-0 rounded-md ring-1 ring-black/15"
                        style={{
                          background: `linear-gradient(135deg, ${hex(p.wall.color)} 0 55%, ${hex(p.floor.color)} 55% 100%)`,
                        }}
                        aria-hidden
                      />
                      {L(p.ar, p.en)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

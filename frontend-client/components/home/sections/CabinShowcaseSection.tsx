"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, BadgeCheck, Ruler, Rotate3d, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { CABIN_PRESETS } from "@/components/home/cabinPresets";
import { useI18n } from "@/lib/i18n";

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
  return <div className="h-full w-full animate-pulse bg-muted/60" aria-hidden />;
}

const hex = (value: number) => `#${value.toString(16).padStart(6, "0")}`;

/**
 * 3D cabin showcase: the cabin studio's promise in one glance. A lazily
 * loaded three.js cabin (never in the initial home JS) with finish presets,
 * and a CTA into the full configurator at `/design-cabin`.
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

  return (
    <section className="overflow-hidden py-16 md:py-20">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          {/* Copy — the start side on desktop, below the stage on mobile. */}
          <motion.div {...fadeUp} className="flex flex-col gap-6">
            <SectionHeader
              eyebrow={L("استوديو الكابينة 3D", "3D cabin studio")}
              eyebrowVariant="electric"
              title={L("صمّم كابينة أسانسيرك بتقنية 3D", "Design your elevator cabin in 3D")}
              description={L(
                "اختار الخامات والألوان والإضاءة وشوف الكابينة قدامك قبل التنفيذ.",
                "Pick the materials, colours and lighting and see the cabin before it's built.",
              )}
            />

            <ul className="flex flex-col gap-3">
              {[
                {
                  icon: Ruler,
                  text: L(
                    "ابدأ من كابينة جاهزة وعدّل فيها، أو حدّد مقاساتك وخاماتك من الصفر.",
                    "Start from a ready-made cabin or set your own dimensions and materials.",
                  ),
                },
                {
                  icon: Tag,
                  text: L(
                    "السعر بيتحدث تلقائيًا مع كل اختيار، من غير ما تستنى عرض سعر.",
                    "The price updates with every choice — no waiting for a quote.",
                  ),
                },
                {
                  icon: BadgeCheck,
                  text: L(
                    "إحنا بنختار المصنع اللي هينفّذ، وسعرك ومعادك ثابتين.",
                    "We pick the factory that builds it, and your price and date stay fixed.",
                  ),
                },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-3 text-sm text-foreground">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="leading-relaxed">{text}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-3">
              <span className="text-sm font-medium text-muted-foreground">
                {L("جرّب تشطيب:", "Try a finish:")}
              </span>
              <div className="flex flex-wrap gap-2" role="group" aria-label={L("التشطيبات", "Finishes")}>
                {CABIN_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={p.id === preset.id}
                    onClick={() => setPresetId(p.id)}
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-xs transition-colors hover:border-primary/40 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/5 aria-pressed:text-primary aria-pressed:ring-2 aria-pressed:ring-primary/30"
                  >
                    {/* Swatch of the preset's wall finish (a 3D material colour, not a UI token). */}
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-border-strong/40"
                      style={{ background: `linear-gradient(135deg, ${hex(p.wall.color)}, ${hex(p.floor.color)})` }}
                      aria-hidden
                    />
                    {L(p.ar, p.en)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Button size="lg" variant="electric" asChild>
                <Link href="/design-cabin">
                  {L("ابدأ التصميم", "Start designing")}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          </motion.div>

          {/* Stage — on top on mobile, the end side on desktop. */}
          <div className="order-first mx-auto w-full max-w-sm lg:order-none lg:max-w-md">
            <div
              ref={stage}
              className="relative aspect-square w-full overflow-hidden rounded-xl border border-border bg-gradient-to-b from-surface via-background to-surface"
            >
              {near ? <HomeCabinShowcase preset={preset} autoRotate={!reducedMotion} /> : <StageSkeleton />}
              <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs backdrop-blur">
                  <Rotate3d className="h-3.5 w-3.5" aria-hidden />
                  {L("اسحب للف الكابينة", "Drag to rotate the cabin")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

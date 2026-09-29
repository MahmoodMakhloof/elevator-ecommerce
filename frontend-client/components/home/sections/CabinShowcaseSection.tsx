"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MotionConfig, motion } from "framer-motion";
import { ArrowRight, Box, Factory, FileDown, LayoutTemplate, Layers3, Rotate3d } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
      <Box className="size-10 animate-pulse text-muted-foreground/40" />
    </div>
  );
}

const hex = (value: number) => `#${value.toString(16).padStart(6, "0")}`;

/**
 * Montra Cabin Studio on the home page: what the studio does (three
 * features), a way in (start designing, or browse the ready-made designs),
 * and a live cabin to prove it. The cabin is one of the studio's reference
 * designs per style chip, rendered by a lazily loaded three.js view that is
 * only requested once the stage nears the viewport, so the home page's
 * initial JS never carries three.js or the studio itself.
 *
 * Layout: on desktop the copy sits on the start side and the stage card on
 * the end side; on a phone the order is headline, stage, features, actions,
 * so the cabin shows up before the reading does.
 */
export function CabinShowcaseSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [style, setStyle] = useState(CABIN_PRESETS[0].style);
  const preset = CABIN_PRESETS.find((p) => p.style === style) ?? CABIN_PRESETS[0];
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

  const features = [
    {
      icon: Layers3,
      title: L("خامات حقيقية بتقنية 3D", "Real materials in 3D"),
      text: L(
        "ستانلس وخشب ورخام بملمسهم الحقيقي، ولفّ حوالين الكابينة من كل زاوية.",
        "Stainless, wood and marble as they really look — turn the cabin to see every angle.",
      ),
    },
    {
      icon: FileDown,
      title: L("رسومات هندسية PDF وDXF", "Engineering drawings, PDF and DXF"),
      text: L(
        "مسقط وواجهات بالمقاسات مع جدول مواصفات مونترا، جاهزة للمهندس أو المقاول.",
        "Plan and elevations to scale with the Montra spec sheet, ready for your engineer or contractor.",
      ),
    },
    {
      icon: Factory,
      title: L("سعر فوري وتصنيع في مصانع مونترا", "Instant price, built by Montra's factories"),
      text: L(
        "السعر بيظهر مع كل اختيار، والكابينة بتتنفّذ في مصانع مونترا بسعر ومعاد ثابتين.",
        "The price updates with every choice, and Montra's factories build it at a fixed price and date.",
      ),
    },
  ];

  const stats = [
    { value: "4", label: L("أنواع مصاعد", "lift types") },
    { value: "15+", label: L("تصميم جاهز", "ready designs") },
    { value: "CAD", label: L("تصدير PDF وDXF", "PDF and DXF export") },
  ];

  return (
    // Reduced-motion visitors get the fade without the slide.
    <MotionConfig reducedMotion="user">
      <section id="cabin-studio" aria-labelledby="cabin-studio-title" className="py-16 md:py-24">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid gap-x-12 gap-y-8 lg:grid-cols-12 xl:gap-x-16">
            {/* Headline — first on every screen. */}
            <div className="flex flex-col items-start gap-4 lg:col-span-5 lg:row-start-1 lg:self-end">
              <Badge variant="electric">{L("جديد على مونترا", "New on Montra")}</Badge>
              <h2
                id="cabin-studio-title"
                className="text-balance text-3xl font-bold leading-tight tracking-tight text-foreground md:text-4xl"
              >
                {L("استوديو مونترا للكبائن", "Montra Cabin Studio")}
              </h2>
              <p className="max-w-md text-base leading-relaxed text-muted-foreground">
                {L(
                  "صمّم كابينة أسانسيرك بدقة المهندس في دقايق — سواء بتصمّم لبيتك أو لمشروع شركتك.",
                  "Design your elevator cabin with an engineer's precision in minutes — for your home or your company's project.",
                )}
              </p>
            </div>

            {/* Stage card — the end column on desktop, right under the headline on a phone. */}
            <motion.div {...fadeUp} className="lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1">
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                <div className="relative aspect-[4/5] bg-surface sm:aspect-[5/4] lg:aspect-auto lg:h-[30rem]">
                  <div
                    className="pointer-events-none absolute inset-0 bg-engineered-grid [mask-image:radial-gradient(ellipse_75%_70%_at_50%_45%,black,transparent)]"
                    aria-hidden
                  />

                  {/* A drawing-style title block naming the reference design on show. */}
                  <div className="absolute start-3 top-3 z-10 rounded-md border border-border bg-card/90 px-3 py-2 shadow-xs sm:start-4 sm:top-4">
                    <p className="text-[11px] text-muted-foreground">{L("تصميم جاهز", "Ready design")}</p>
                    <p className="text-sm font-semibold text-foreground" aria-live="polite">
                      {L(preset.ar, preset.en)}
                    </p>
                  </div>
                  <span className="absolute end-3 top-3 z-10 hidden items-center gap-1.5 text-xs text-muted-foreground sm:end-4 sm:top-4 sm:inline-flex">
                    <Rotate3d className="size-3.5" aria-hidden />
                    {L("اسحب للفّ الكابينة", "Drag to turn the cabin")}
                  </span>

                  <div ref={stage} className="absolute inset-x-0 bottom-0 top-12 mx-auto max-w-md">
                    {near ? <HomeCabinShowcase preset={preset} autoRotate={!reducedMotion} /> : <StageSkeleton />}
                  </div>
                </div>

                {/* Style chips: each one loads that style's reference design. */}
                <div className="border-t border-border p-3 sm:p-4">
                  <div
                    className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1"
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
                            "flex min-h-11 flex-col items-center justify-center gap-1.5 rounded-md px-1.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:gap-2 sm:text-sm",
                            active
                              ? "bg-card text-foreground shadow-sm"
                              : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
                          )}
                        >
                          {/* The design's wall and floor finish (3D material colours, not UI tokens). */}
                          <span
                            className="size-4 shrink-0 rounded-full ring-1 ring-border-strong"
                            style={{
                              background: `linear-gradient(135deg, ${hex(p.wall.color)} 0 50%, ${hex(p.floor.color)} 50% 100%)`,
                            }}
                            aria-hidden
                          />
                          <span className="truncate">{meta ? L(meta.ar, meta.en) : L(p.ar, p.en)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* What the studio covers, in three figures. */}
                <dl className="grid grid-cols-3 divide-x divide-border border-t border-border">
                  {stats.map((s) => (
                    <div key={s.value} className="flex flex-col items-center gap-0.5 px-2 py-4 text-center">
                      <dt className="order-2 text-xs text-muted-foreground">{s.label}</dt>
                      <dd dir="ltr" className="order-1 text-lg font-bold tabular-nums text-foreground">
                        {s.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </motion.div>

            {/* Features and actions. */}
            <div className="flex flex-col gap-8 lg:col-span-5 lg:row-start-2 lg:self-start">
              <ul className="flex flex-col divide-y divide-border border-y border-border">
                {features.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="flex items-start gap-4 py-5">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-electric/20 bg-electric/10 text-electric">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="flex flex-col gap-1">
                      <h3 className="text-base font-bold text-foreground">{title}</h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button size="lg" variant="electric" asChild>
                  <Link href="/studio">
                    {L("ابدأ التصميم", "Start designing")}
                    <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/studio?tool=references">
                    <LayoutTemplate className="size-4" aria-hidden />
                    {L("تصفّح التصميمات الجاهزة", "Browse ready designs")}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}

"use client";

/**
 * «الشبكة الحية»: what Montra is, in one picture — a request leaves a buyer,
 * passes through Montra and fans out to traders, technicians, companies and
 * factories; offers come back (approved motion prototype, 2026-12-06).
 *
 * The numbers are the catalogue's real counts (same source as the old numbers
 * row: GET /client/items total, categories, brands; governorates is the fixed
 * delivery promise). A count that failed to load is not shown, never faked.
 * They count up once when the row is visible; with reduced motion they show
 * the final value. The page's h1 stays in the role home above (this is h2).
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MotionScene } from "@/components/motion/MotionScene";
import type { HomeStats } from "@/lib/home/home-data";
import { useMotionCopy } from "@/lib/i18n/motion";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

function useCountUp(values: number[]) {
  const ref = useRef<HTMLDListElement>(null);
  const [shown, setShown] = useState<number[] | null>(null);
  const key = values.join(",");
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const target = key ? key.split(",").map(Number) : [];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof IntersectionObserver === "undefined") {
      setShown(target);
      return;
    }
    // Already on screen at mount: keep the real values (no flash to zero).
    if (node.getBoundingClientRect().top < window.innerHeight) {
      setShown(target);
      return;
    }
    setShown(target.map(() => 0));
    let raf = 0;
    const io = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const t0 = performance.now(), D = 1600;
        const step = (t: number) => {
          const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
          setShown(target.map((v) => v * e));
          if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { threshold: 0.4 },
    );
    io.observe(node);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [key]);
  return { ref, shown };
}

export function PowerNetworkSection({ stats }: { stats: HomeStats }) {
  const m = useMotionCopy();
  type Key = keyof typeof m.power.stats;
  const all: Array<[Key, number | undefined, boolean]> = [
    ["products", stats.products, true],
    ["categories", stats.categories, false],
    ["brands", stats.brands, true],
    ["governorates", stats.governorates, false],
  ];
  const items: Array<[Key, number, boolean]> = [];
  for (const [k, v, plus] of all) if (typeof v === "number" && v > 0) items.push([k, v, plus]);
  const { ref, shown } = useCountUp(items.map((x) => x[1]));

  return (
    <section aria-labelledby="power-title" className="bg-background">
      <div className="mx-auto grid max-w-6xl items-center gap-6 px-5 py-8 lg:grid-cols-[5fr_7fr] lg:gap-12 lg:px-8 lg:py-12">
        <div className="flex flex-col gap-4">
          <h2 id="power-title" className="m-0 text-balance text-[26px] font-bold leading-[1.35] lg:text-[36px]">
            {m.power.title}
          </h2>
          <p className="m-0 text-base leading-[1.7] text-muted-foreground lg:text-lg">{m.power.lead}</p>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Link
              href="/market"
              className="focus-ring press inline-flex h-12 items-center justify-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover"
            >
              {m.power.primary}
            </Link>
            <Link
              href="/tenders/new"
              className="focus-ring inline-flex h-12 items-center justify-center rounded-md px-3 text-[15px] font-semibold text-action-text hover:bg-action-soft"
            >
              {m.power.secondary}
            </Link>
          </div>
        </div>
        <div className="overflow-hidden rounded-xl bg-ink shadow-3">
          <MotionScene scene="hero" tone="ink" label={m.power.alt} />
        </div>
      </div>

      {items.length > 0 ? (
        <div className="mx-auto max-w-6xl px-5 pb-8 lg:px-8 lg:pb-12">
          <h3 className="sr-only">{m.power.statsLabel}</h3>
          <dl ref={ref} className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {items.map(([k, v, plus], i) => (
              <div key={k} className="flex flex-col-reverse gap-1 rounded-lg bg-card p-5 shadow-1">
                <dt className="text-[13px] text-muted-foreground">{m.power.stats[k]}</dt>
                <dd className="m-0 text-[28px] font-bold leading-tight lg:text-[32px]">
                  <bdi dir="ltr" className="tabular-nums">
                    {fmt(shown ? shown[i] : v)}
                    {plus ? <span className="text-action-text">+</span> : null}
                  </bdi>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </section>
  );
}

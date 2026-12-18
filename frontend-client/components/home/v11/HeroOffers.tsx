"use client";

/**
 * The hero's live picture of the real flow, in the approved tender motion
 * language (components/tenders/TenderMotion: Envelope, tm-drop / tm-seal /
 * tm-flap / tm-rise / tm-stamp) and the list FLIP of v7 (useFlip):
 *
 *   sealed  → three offers have arrived, each in a sealed envelope
 *   open    → the envelopes open together and the prices rise in
 *   best    → the rows re-sort by price and the lowest gets «أفضل سعر»
 *   clear   → fade out, then a new round drops in (the loop)
 *
 * The server HTML is the "sealed" frame, and the envelopes drop in with CSS
 * alone, so the picture is alive before hydration and never blocks the LCP
 * (the h1 and the CTAs beside it). The loop runs only while the board is on
 * screen and the tab is visible. prefers-reduced-motion: the final frame
 * (offers open, best marked), drawn once, no loop. The names and prices are
 * an illustrative example and say so.
 */
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Lock, Package } from "lucide-react";
import { Envelope, TenderMotionStyles } from "@/components/tenders/TenderMotion";
import { useFlip } from "@/components/motion/useFlip";
import { useHomeCopy } from "@/lib/i18n/home";
import { cn } from "@/lib/utils";

type Phase = "sealed" | "open" | "best" | "clear";
const HOLD: Record<Phase, number> = { sealed: 2400, open: 1300, best: 3200, clear: 420 };
const NEXT: Record<Phase, Phase> = { sealed: "open", open: "best", best: "clear", clear: "sealed" };
const PRICES = [4150, 3980, 4420];
const BEST = PRICES.indexOf(Math.min(...PRICES));
const fmt = (n: number) => n.toLocaleString("en-US");

export function HeroOffers() {
  const c = useHomeCopy();
  const b = c.hero.board;
  const [phase, setPhase] = useState<Phase>("sealed");
  const [round, setRound] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const rmq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (rmq.matches) {
      setPhase("best");
      return;
    }
    let timer = 0;
    let visible = true;
    let current: Phase = "sealed";
    const schedule = () => {
      window.clearTimeout(timer);
      if (!visible || document.hidden) return;
      timer = window.setTimeout(() => {
        current = NEXT[current];
        if (current === "sealed") setRound((r) => r + 1);
        setPhase(current);
        schedule();
      }, HOLD[current]);
    };
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((es) => {
            visible = es[es.length - 1].isIntersecting;
            schedule();
          });
    io?.observe(node);
    const onVis = () => schedule();
    document.addEventListener("visibilitychange", onVis);
    schedule();
    return () => {
      window.clearTimeout(timer);
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const opened = phase === "open" || phase === "best";
  const sorted = phase === "best";
  const order = PRICES.map((_, i) => i);
  if (sorted) order.sort((x, y) => PRICES[x] - PRICES[y]);
  useFlip(list, `${round}:${order.join(",")}`);

  const status = phase === "best" ? b.sorted : phase === "open" ? b.opening : b.sealed;

  return (
    <div ref={root} className="rounded-xl bg-ink p-5 text-ink-foreground lg:p-6">
      <TenderMotionStyles />
      <figure className="m-0 flex flex-col gap-4" aria-label={b.label}>
        {/* The «مثال توضيحي» tag sits first, so names and prices are read as a sample before anything else. */}
        <span aria-hidden className="self-start rounded-full bg-ink-2 px-3 py-1 text-xs font-semibold text-on-ink-muted">
          {b.example}
        </span>
        <div className="flex items-center gap-3" aria-hidden>
          <span className="grid size-11 shrink-0 place-items-center rounded-md bg-ink-2 text-action-on-ink">
            <Package className="size-5" strokeWidth={1.75} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-semibold">{b.part}</span>
            <span className="text-[13px] text-on-ink-muted">{b.city}</span>
          </span>
        </div>

        <ul
          ref={list}
          aria-hidden
          className={cn(
            "m-0 flex list-none flex-col gap-2 p-0 transition-opacity duration-300",
            opened && "tm-open",
            phase === "clear" && "opacity-0",
          )}
        >
          {order.map((i, pos) => {
            const best = sorted && i === BEST;
            return (
              <li
                key={`${round}-${i}`}
                data-flip
                className={cn(
                  "tm-drop flex min-h-[64px] items-center gap-3 rounded-lg bg-card px-3 py-2 text-card-foreground",
                  best && "ring-2 ring-signal",
                )}
                style={{ animationDelay: `${(sorted ? i : pos) * 160}ms` }}
              >
                <span className="w-14 shrink-0">
                  <Envelope />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{b.traders[i]}</span>
                  <span className="flex items-center gap-1 text-xs text-action-text">
                    <BadgeCheck className="size-3.5" strokeWidth={1.75} />
                    {b.verified}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {opened ? (
                    <bdi dir="ltr" className="tm-bid inline-flex items-baseline gap-1 whitespace-nowrap">
                      <span className="text-base font-bold tabular-nums">{fmt(PRICES[i])}</span>
                      <span className="text-xs text-muted-foreground">{b.currency}</span>
                    </bdi>
                  ) : (
                    <span className="flex items-center gap-1 text-[13px] text-muted-foreground">
                      <Lock className="size-3.5" strokeWidth={1.75} />
                      {b.seal}
                    </span>
                  )}
                  {best ? (
                    <span className="tm-stamp rounded-xs bg-signal px-2 py-px text-xs font-semibold text-signal-foreground">{b.best}</span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-3" aria-hidden>
          <span className="flex items-center gap-1 rounded-full bg-ink-2 px-3 py-1 text-xs font-medium text-on-ink-muted">
            {phase === "sealed" || phase === "clear" ? <Lock className="size-3.5" strokeWidth={1.75} /> : null}
            {status}
          </span>
        </div>
      </figure>
    </div>
  );
}

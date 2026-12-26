"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";

interface TourStep {
  target: string;
  title: StudioKey;
  body: StudioKey;
  /** Gets the target on screen (opens its panel). */
  prepare?: () => void;
}

const STEPS: TourStep[] = [
  { target: "[data-studio-canvas]", title: "tour.canvas.title", body: "tour.canvas.body" },
  { target: "[data-studio-rail]", title: "tour.rail.title", body: "tour.rail.body" },
  {
    target: "[data-studio-themes]",
    title: "tour.themes.title",
    body: "tour.themes.body",
    prepare: () => useStudioUiStore.getState().setTool("references"),
  },
  {
    target: "[data-studio-next]",
    title: "tour.next.title",
    body: "tour.next.body",
    // Phones: the bar is part of the sheet, which has to be open.
    prepare: () => useStudioUiStore.getState().setTool("size"),
  },
  { target: "[data-studio-topbar], header", title: "tour.order.title", body: "tour.order.body" },
];

type Box = { top: number; left: number; width: number; height: number };
const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

/**
 * The coach marks, started from the shortcuts, the search or the phone's «المزيد»: five short steps, each outlining one part of
 * the studio. Unobtrusive by design — no backdrop, nothing blocked, focus left
 * where it is (the card is announced instead); Esc or × ends it for good.
 */
export function CoachTour({ onDone }: { onDone: () => void }) {
  const t = useStudioText();
  const [index, setIndex] = useState(0);
  const [steps] = useState(() => STEPS);
  const [ring, setRing] = useState<Box | null>(null);
  const [anchor, setAnchor] = useState<Box | null>(null);
  const [wide, setWide] = useState(true);
  const step = steps[index];
  // The latest onDone, so a parent re-render never re-runs the effects below.
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);
  const finish = useCallback(() => doneRef.current(), []);

  const measure = useCallback(() => {
    const el = document.querySelector(step.target);
    const canvas = document.querySelector("[data-studio-canvas]");
    setRing(el ? boxOf(el) : null);
    setAnchor(canvas ? boxOf(canvas) : null);
    setWide(window.matchMedia("(min-width: 1024px)").matches);
  }, [step]);

  useLayoutEffect(() => {
    step.prepare?.();
    // Wait a frame for the panel to render, then bring the target into view and measure.
    const id = requestAnimationFrame(() => {
      const el = document.querySelector(step.target);
      if (!el) {
        // Not on screen in this mode (e.g. the checklist in Pro): skip it.
        if (index < steps.length - 1) setIndex(index + 1);
        else finish();
        return;
      }
      // Scroll only when the target is not already on screen (phones: it may be below the canvas).
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
      }
      measure();
    });
    return () => cancelAnimationFrame(id);
  }, [index, step, steps.length, measure, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    let frame = 0;
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [measure, finish]);

  const last = index === steps.length - 1;
  // Desktop: the card floats at the bottom of the canvas (never over the rail,
  // the inspector or the top bar). Phones: pinned to the bottom of the screen.
  const cardStyle: React.CSSProperties =
    wide && anchor
      ? { position: "fixed", left: anchor.left + anchor.width / 2, top: anchor.top + anchor.height - 16, transform: "translate(-50%, -100%)", width: Math.min(360, anchor.width - 32) }
      : { position: "fixed", left: 12, right: 12, bottom: 12 };

  return createPortal(
    <>
      {ring && (
        <div
          aria-hidden
          data-tour-ring
          className="pointer-events-none fixed z-[60] rounded-lg ring-2 ring-electric ring-offset-2 ring-offset-background transition-all duration-200"
          style={{ top: ring.top + 2, left: ring.left + 2, width: Math.max(0, ring.width - 4), height: Math.max(0, ring.height - 4) }}
        />
      )}
      <section
        role="dialog"
        aria-modal="false"
        aria-labelledby="studio-tour-title"
        aria-describedby="studio-tour-body"
        data-studio-tour
        className={cn("z-[61] rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-lg")}
        style={cardStyle}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0" aria-live="polite">
            <p className="text-xs font-medium text-electric">
              {t("tour.label")} · {fill(t("tour.step"), { n: index + 1, total: steps.length })}
            </p>
            <h2 id="studio-tour-title" className="mt-0.5 text-sm font-semibold text-foreground">
              {t(step.title)}
            </h2>
            <p id="studio-tour-body" className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t(step.body)}
            </p>
          </div>
          <button
            type="button"
            onClick={finish}
            aria-label={t("tour.skip")}
            className="-m-1 rounded p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="flex gap-1" aria-hidden>
            {steps.map((_, i) => (
              <span key={i} className={cn("h-1.5 rounded-full transition-all", i === index ? "w-4 bg-electric" : "w-1.5 bg-border-strong")} />
            ))}
          </span>
          <span className="flex gap-1.5">
            {index > 0 && (
              <Button type="button" variant="ghost" size="sm" className="h-8 px-2.5 text-xs" onClick={() => setIndex(index - 1)}>
                {t("tour.back")}
              </Button>
            )}
            <Button type="button" size="sm" className="h-8 px-3 text-xs" onClick={() => (last ? finish() : setIndex(index + 1))}>
              {t(last ? "tour.done" : "tour.next")}
            </Button>
          </span>
        </div>
      </section>
    </>,
    document.body,
  );
}

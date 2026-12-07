"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export interface FloorIndicatorProps {
  /** Labels, first floor first (rendered start → end). */
  steps: string[];
  /** 0-based current floor; ≥ steps.length = all done. */
  current: number;
  /** Accessible summary, e.g. «المرحلة 3 من 5: التصنيع». */
  label: string;
  className?: string;
  /** `dark` on the navy (ink) hero: upcoming floors are a ring, labels white. */
  tone?: "light" | "dark";
}

/**
 * مؤشر الطوابق (docs/DESIGN_SYSTEM.md): done = action circle + white digit, current =
 * signal circle + ink digit with the amber glow, upcoming = grey. Latin digits.
 * The glow moves to a new floor in 300 ms; «reduce motion» keeps it static.
 * v7 motion: when the stage advances while on screen (polling or an action),
 * the new floor pops once.
 */
const POP = "@keyframes fi-pop{0%{transform:scale(.6)}70%{transform:scale(1.12)}100%{transform:none}}.fi-pop{animation:fi-pop .32s cubic-bezier(.34,1.56,.64,1) both}@media (prefers-reduced-motion:reduce){.fi-pop{animation:none}}";

export function FloorIndicator({ steps, current, label, className, tone = "light" }: FloorIndicatorProps) {
  const seen = useRef(current);
  const advanced = current > seen.current;
  useEffect(() => {
    seen.current = current;
  }, [current]);
  return (
    <div role="img" aria-label={label} className={cn("flex", className)}>
      {advanced ? <style dangerouslySetInnerHTML={{ __html: POP }} /> : null}
      {steps.map((step, i) => {
        const state = i < current ? "done" : i === current ? "on" : "off";
        return (
          <div key={step} className="flex flex-1 flex-col items-center gap-1.5" aria-hidden="true">
            <span
              key={state === "on" && advanced ? `on-${current}` : "dot"}
              className={cn(
                state === "on" && advanced && "fi-pop",
                "flex size-8 items-center justify-center rounded-full text-xs font-bold tabular transition-[background-color,box-shadow] duration-300 ease-[var(--ease-v2)] motion-reduce:transition-none",
                state === "done" && "bg-action text-action-foreground",
                state === "on" && "bg-signal text-signal-foreground shadow-signal",
                state === "off" &&
                  (tone === "dark"
                    ? "bg-transparent text-on-ink-faint shadow-[inset_0_0_0_1.5px_var(--color-on-ink-line)]"
                    : "bg-border text-muted-foreground"),
              )}
            >
              {i + 1}
            </span>
            <span
              className={cn(
                "text-xs",
                tone === "dark"
                  ? state === "off" ? "text-on-ink-faint" : "font-medium text-white"
                  : state === "off" ? "text-muted-foreground" : "font-medium text-foreground",
              )}
            >
              {step}
            </span>
          </div>
        );
      })}
    </div>
  );
}

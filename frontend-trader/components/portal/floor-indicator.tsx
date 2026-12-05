"use client";

import { cn } from "@/lib/utils";

export interface FloorIndicatorProps {
  /** Labels, first floor first (rendered start → end). */
  steps: string[];
  /** 0-based current floor; ≥ steps.length = all done. */
  current: number;
  /** Accessible summary, e.g. «المرحلة 3 من 5: التصنيع». */
  label: string;
  className?: string;
}

/**
 * مؤشر الطوابق (docs/DESIGN_SYSTEM.md): done = action circle + white digit, current =
 * signal circle + ink digit with the amber glow, upcoming = grey. Latin digits.
 * The glow moves to a new floor in 300 ms; «reduce motion» keeps it static.
 */
export function FloorIndicator({ steps, current, label, className }: FloorIndicatorProps) {
  return (
    <div role="img" aria-label={label} className={cn("flex", className)}>
      {steps.map((step, i) => {
        const state = i < current ? "done" : i === current ? "on" : "off";
        return (
          <div key={step} className="flex flex-1 flex-col items-center gap-1.5" aria-hidden="true">
            <span
              className={cn(
                "flex size-8 items-center justify-center rounded-full text-xs font-bold tabular transition-[background-color,box-shadow] duration-300 ease-[var(--ease-v2)] motion-reduce:transition-none",
                state === "done" && "bg-action text-action-foreground",
                state === "on" && "bg-signal text-signal-foreground shadow-signal",
                state === "off" && "bg-border text-muted-foreground",
              )}
            >
              {i + 1}
            </span>
            <span className={cn("text-xs", state === "off" ? "text-muted-foreground" : "font-medium text-foreground")}>{step}</span>
          </div>
        );
      })}
    </div>
  );
}

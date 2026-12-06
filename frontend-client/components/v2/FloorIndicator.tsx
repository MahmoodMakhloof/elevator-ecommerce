"use client";

/**
 * مؤشر الطوابق — the signature v2 component (docs/DESIGN_SYSTEM.md §مكونات
 * مميّزة 1). A request/deal/cabin status as numbered floors:
 *   done    → action circle, white digit
 *   current → signal circle, ink digit, amber glow (`calm`: an action ring,
 *             for repeated cards so amber stays rare)
 *   next    → grey (#E1E4EB on white, or a #3A5578 ring on navy)
 * Digits are Latin in every language (docs/DESIGN_PREMIUM.md ق٦). Screen
 * readers get one sentence ("المرحلة 3 من 5: التواصل") plus aria-current on
 * the current floor. When the stage changes the glow moves to the new floor
 * (300ms, ق١١); reduced motion makes it instant (globals.css).
 */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { MARKET_FLOORS } from "@/lib/market/floors";

export interface Floor {
  ar: string;
  en: string;
}

type Size = "sm" | "md" | "lg";

const DOT: Record<Size, string> = {
  sm: "size-7 text-xs",        // 28 — cards, sheets
  md: "size-[30px] text-[13px]", // 30 — page headers
  lg: "size-[38px] text-[15px]", // 38 — showcase
};

export function FloorIndicator({
  current,
  floors = MARKET_FLOORS as unknown as Floor[],
  tone = "light",
  size = "md",
  offTone = "border",
  calm = false,
  className,
  label,
}: {
  /** Index of the floor waiting now; floors.length = all done. */
  current: number;
  floors?: Floor[];
  /** dark = on the navy (ink) surface. */
  tone?: "light" | "dark";
  size?: Size;
  /** Upcoming floors on white: #E1E4EB (default) or the lighter #EEF0F4 used inside list cards. */
  offTone?: "border" | "divider";
  /** In lists of cards: the current floor is an action ring, not amber (amber stays ≤ 2 per screen, ق٤). */
  calm?: boolean;
  className?: string;
  /** Prefix for the accessible sentence, e.g. "مراحل الطلب". */
  label?: string;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const total = floors.length;
  const at = Math.max(0, Math.min(current, total));
  // v7 motion: when the stage advances while on screen (polling / an action), the new floor pops (mx-pop).
  const seen = useRef(at);
  const advanced = at > seen.current;
  useEffect(() => {
    seen.current = at;
  }, [at]);
  const name = (f: Floor) => (ar ? f.ar : f.en);
  const summary =
    at >= total
      ? ar
        ? `${label ?? "المراحل"}: اكتملت كل المراحل`
        : `${label ?? "Progress"}: all steps done`
      : ar
        ? `${label ?? "المراحل"}: المرحلة ${at + 1} من ${total}، ${name(floors[at])}`
        : `${label ?? "Progress"}: step ${at + 1} of ${total}, ${name(floors[at])}`;

  return (
    <ol role="list" aria-label={summary} className={cn("flex w-full", className)}>
      {floors.map((f, i) => {
        const state = i < at ? "done" : i === at ? "on" : "off";
        return (
          <li
            key={f.en}
            aria-current={state === "on" ? "step" : undefined}
            className="flex min-w-0 flex-1 flex-col items-center gap-[5px]"
          >
            <span
              aria-hidden
              key={state === "on" && advanced ? `on-${at}` : "dot"}
              className={cn(
                "flex items-center justify-center rounded-full font-bold tabular transition-[background-color,box-shadow] duration-300 ease-v2",
                state === "on" && advanced && "mx-pop [animation-delay:0ms]",
                DOT[size],
                state === "done" && "bg-action text-white",
                state === "on" &&
                  (calm ? "bg-card text-action-text shadow-[inset_0_0_0_2px_hsl(var(--action))]" : "bg-signal text-signal-foreground shadow-signal"),
                state === "off" &&
                  (tone === "dark"
                    ? "bg-transparent text-on-ink-faint shadow-[inset_0_0_0_1.5px_hsl(var(--on-ink-line))]"
                    : cn(offTone === "divider" ? "bg-divider" : "bg-border", "text-text-faint")),
              )}
            >
              {i + 1}
            </span>
            <span
              className={cn(
                "max-w-full truncate text-xs font-medium",
                tone === "dark"
                  ? state === "off" ? "text-on-ink-faint" : "text-white"
                  : state === "off" ? "text-text-faint" : "text-foreground",
              )}
            >
              {name(f)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

import { cn } from "@/lib/utils";
import {
  MARK_SHAFTS,
  MARK_VIEWBOX,
  MARK_WINGS,
  WORDMARK_PATH,
  WORDMARK_VIEWBOX,
} from "./montra-glyphs";

/**
 * Montra brand assets (v2) — rendered as inline SVG so they stay crisp at any
 * size and need no basePath-aware asset loading.
 *
 * Source of truth: branding/v2 (see montra-brand-sheet.html).
 * Mark grid 406 × 387 · panel 88 · gap 22 · bar 28 · gap 22 · stem 32 ·
 * all diagonals 3:4. Wordmark is outlined (no font dependency). The path data
 * lives in ./montra-glyphs so non-React code can draw the same glyphs.
 *
 *  - MontraMark        duotone mark (default) — electric wings, deep-blue shafts
 *  - MontraMarkMono    single colour, inherits `currentColor`
 *  - MontraWordmark    outlined "MONTRA", inherits `currentColor`
 *  - MontraLogo        horizontal lockup: mark + wordmark (+ optional descriptor)
 *
 * Keep this file identical in frontend-client, frontend-admin and frontend-trader.
 */

export type MontraMarkVariant = "duotone" | "mono";

interface MarkProps {
  className?: string;
  /** `duotone` (default) or `mono` (uses currentColor) */
  variant?: MontraMarkVariant;
}

export function MontraMark({ className, variant = "duotone" }: MarkProps) {
  const mono = variant === "mono";
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      aria-hidden="true"
      focusable="false"
      className={cn("inline-block h-9 w-auto shrink-0", className)}
    >
      <path
        d={MARK_WINGS}
        className={mono ? "fill-current" : "fill-[#0A7BE8] dark:fill-[#4FA8FF]"}
      />
      <path
        d={MARK_SHAFTS}
        className={mono ? "fill-current" : "fill-[#0A3F8F] dark:fill-[#1F74DB]"}
      />
    </svg>
  );
}

/** Single-colour mark — inherits `currentColor` for theming, print and dark bands. */
export function MontraMarkMono({ className }: { className?: string }) {
  return <MontraMark className={className} variant="mono" />;
}

/** Outlined "MONTRA" wordmark — inherits `currentColor`. */
export function MontraWordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox={WORDMARK_VIEWBOX}
      aria-hidden="true"
      focusable="false"
      className={cn("inline-block h-4 w-auto shrink-0 fill-current", className)}
    >
      <path d={WORDMARK_PATH} />
    </svg>
  );
}

type LogoSize = "sm" | "md" | "lg";

/* mark height : wordmark cap height : gap = 120 : 50 : 44 (horizontal lockup) */
const SIZES: Record<LogoSize, { mark: string; word: string; gap: string; desc: string }> = {
  sm: { mark: "h-7", word: "h-[13px]", gap: "gap-2.5", desc: "text-[10px]" },
  md: { mark: "h-9", word: "h-[17px]", gap: "gap-3", desc: "text-[11px]" },
  lg: { mark: "h-11", word: "h-[21px]", gap: "gap-4", desc: "text-xs" },
};

interface MontraLogoProps {
  /** small descriptor line under the wordmark (e.g. tagline, portal name) */
  descriptor?: string;
  size?: LogoSize;
  /** `duotone` (default) or `mono` — mono makes the whole lockup currentColor */
  variant?: MontraMarkVariant;
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
  descriptorClassName?: string;
}

/**
 * Horizontal lockup: duotone mark + outlined wordmark (+ optional descriptor).
 * The lockup is always laid out left-to-right, including on RTL pages.
 */
export function MontraLogo({
  descriptor,
  size = "md",
  variant = "duotone",
  className,
  markClassName,
  wordmarkClassName,
  descriptorClassName,
}: MontraLogoProps) {
  const s = SIZES[size];
  const mono = variant === "mono";
  return (
    <span dir="ltr" className={cn("inline-flex items-center", s.gap, className)}>
      <MontraMark variant={variant} className={cn(s.mark, markClassName)} />
      <span className="flex flex-col items-start gap-1.5">
        <MontraWordmark
          className={cn(s.word, mono ? "" : "text-foreground", wordmarkClassName)}
        />
        <span className="sr-only">Montra</span>
        {descriptor ? (
          <span
            dir="auto"
            className={cn(
              "leading-none font-medium tracking-[0.04em]",
              s.desc,
              mono ? "opacity-70" : "text-muted-foreground",
              descriptorClassName
            )}
          >
            {descriptor}
          </span>
        ) : null}
      </span>
    </span>
  );
}

import { cn } from "@/lib/utils";

/**
 * Montra brand assets (v2) — rendered as inline SVG so they stay crisp at any
 * size and need no basePath-aware asset loading.
 *
 * Source of truth: branding/v2 (see montra-brand-sheet.html).
 * Mark grid 406 × 387 · panel 88 · gap 22 · bar 28 · gap 22 · stem 32 ·
 * all diagonals 3:4. Wordmark is outlined (no font dependency).
 *
 *  - MontraMark        duotone mark (default) — electric wings, deep-blue shafts
 *  - MontraMarkMono    single colour, inherits `currentColor`
 *  - MontraWordmark    outlined "MONTRA", inherits `currentColor`
 *  - MontraLogo        horizontal lockup: mark + wordmark (+ optional descriptor)
 *
 * Keep this file identical in frontend-client, frontend-admin and frontend-trader.
 */

const MARK_VIEWBOX = "0 0 406 387";

/** the two chevron wings */
const MARK_WINGS =
  "M0 0 192 144 192 304.3 160 280.3 160 200 0 80ZM406 0 214 144 214 304.3 246 280.3 246 200 406 80Z";

/** the four elevator-shaft bars */
const MARK_SHAFTS =
  "M0 107.5 88 173.5 88 349.5 0 283.5ZM110 190 138 211 138 387 110 366ZM406 107.5 318 173.5 318 349.5 406 283.5ZM296 190 268 211 268 387 296 366Z";

const WORDMARK_VIEWBOX = "0 -6 763.2 112";

const WORDMARK_PATH =
  "M673.4 100 711.2 22.9 749 100 763.2 100 711.2 -6 659.2 100ZM96.7 0 56 55 15.3 0 0 0 0 100 12.5 100 12.5 18.3 56 77 99.5 18.3 99.5 100 112 100 112 0ZM253 44.9 252.2 39.9 251 35 249.3 30.3 247.1 25.7 244.5 21.3 241.5 17.3 238.1 13.5 234.3 10.1 230.3 7.1 225.9 4.5 221.3 2.3 216.6 0.6 211.7 -0.6 206.7 -1.4 201.6 -1.6 196.5 -1.4 191.5 -0.6 186.6 0.6 181.9 2.3 177.3 4.5 172.9 7.1 168.9 10.1 165.1 13.5 161.7 17.3 158.7 21.3 156.1 25.7 153.9 30.3 152.2 35 151 39.9 150.2 44.9 150 50 150.2 55.1 151 60.1 152.2 65 153.9 69.7 156.1 74.3 158.7 78.7 161.7 82.7 165.1 86.5 168.9 89.9 172.9 92.9 177.3 95.5 181.9 97.7 186.6 99.4 191.5 100.6 196.5 101.4 201.6 101.6 206.7 101.4 211.7 100.6 216.6 99.4 221.3 97.7 225.9 95.5 230.3 92.9 234.3 89.9 238.1 86.5 241.5 82.7 244.5 78.7 247.1 74.3 249.3 69.7 251 65 252.2 60.1 253 55.1 253.2 50ZM239.8 53.8 239.2 57.5 238.3 61.1 237 64.7 235.4 68.1 233.5 71.3 231.2 74.3 228.7 77.1 225.9 79.6 222.9 81.9 219.7 83.8 216.3 85.4 212.7 86.7 209.1 87.6 205.4 88.2 201.6 88.3 197.8 88.2 194.1 87.6 190.5 86.7 186.9 85.4 183.5 83.8 180.3 81.9 177.3 79.6 174.5 77.1 172 74.3 169.7 71.3 167.8 68.1 166.2 64.7 164.9 61.1 164 57.5 163.4 53.8 163.2 50 163.4 46.2 164 42.5 164.9 38.9 166.2 35.3 167.8 31.9 169.7 28.7 172 25.7 174.5 22.9 177.3 20.4 180.3 18.1 183.5 16.2 186.9 14.6 190.5 13.3 194.1 12.4 197.8 11.8 201.6 11.6 205.4 11.8 209.1 12.4 212.7 13.3 216.3 14.6 219.7 16.2 222.9 18.1 225.9 20.4 228.7 22.9 231.2 25.7 233.5 28.7 235.4 31.9 237 35.3 238.3 38.9 239.2 42.5 239.8 46.2 239.9 50ZM379.2 100 379.2 0 366.7 0 366.7 82.6 307.9 0 291.2 0 291.2 100 303.7 100 303.7 17.4 362.5 100ZM417.2 0 417.2 12 453.9 12 453.9 100 466.4 100 466.4 12 503.2 12 503.2 0ZM597.4 61.4 599.7 60.7 602 59.9 604.2 58.9 606.3 57.7 608.4 56.3 610.3 54.8 612.1 53.1 613.7 51.3 615.3 49.4 616.6 47.4 617.8 45.3 618.8 43 619.7 40.7 620.3 38.4 620.8 36 621.1 33.6 621.2 31 621.1 28.7 620.8 26.3 620.3 23.9 619.7 21.5 618.8 19.2 617.8 17 616.6 14.9 615.3 12.8 613.7 10.9 612.1 9.1 610.3 7.5 608.4 5.9 606.3 4.6 604.2 3.4 602 2.4 599.7 1.5 597.3 0.9 594.9 0.4 592.5 0.1 590.2 0 541.2 0 541.2 100 553.7 100 553.7 62.3 582.3 62.3 607 100 621.2 100 621.2 97.7ZM597.2 13.9 598.5 14.5 601 16.1 603.2 18 605.1 20.2 606.7 22.7 607.3 24 607.8 25.4 608.5 28.2 608.7 31.1 608.6 32.6 608.2 35.5 607.8 36.9 607.3 38.3 606 40.9 604.2 43.2 602.2 45.3 599.8 47 597.2 48.3 594.4 49.2 591.5 49.7 553.7 49.8 553.7 12.5 590 12.5 593 12.7 594.4 13Z";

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

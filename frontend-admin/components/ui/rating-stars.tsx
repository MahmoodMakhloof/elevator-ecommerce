import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Rating as Lucide stars (docs/DESIGN_PREMIUM.md rule 8: no «★» glyphs).
 * `compact` shows one star + the value ("4.8"), otherwise five stars filled
 * up to the rounded value. Digits are Latin and LTR.
 */
export function RatingStars({ value, count, compact, className }: { value: number; count?: number; compact?: boolean; className?: string }) {
  const v = Math.max(0, Math.min(5, Number(value) || 0));
  const label = `${v.toFixed(1)} / 5${count != null ? ` (${count})` : ""}`;
  if (compact) {
    return (
      <span className={cn("inline-flex items-center gap-1 align-middle", className)} aria-label={label}>
        <Star aria-hidden className="size-3.5 fill-signal text-signal" strokeWidth={1.75} />
        <span dir="ltr" className="tabular-nums">
          {v.toFixed(1)}
          {count != null ? ` (${count})` : ""}
        </span>
      </span>
    );
  }
  const full = Math.round(v);
  return (
    <span className={cn("inline-flex items-center gap-0.5 align-middle", className)} role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className={cn("size-3.5", n <= full ? "fill-signal text-signal" : "text-border-strong")} strokeWidth={1.75} />
      ))}
    </span>
  );
}

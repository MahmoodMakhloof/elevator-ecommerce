"use client";

import { useI18n } from "@/lib/i18n";
import { hasPublicRating, type ReviewSummary } from "@/lib/trust/types";
import { Stars } from "./Stars";

/**
 * Compact "Montra rating" line. It is the rating of Montra's service as a
 * whole (order reviews), not of this product — the copy says so. Renders
 * nothing below the minimum review count.
 */
export function MontraRatingLine({ summary }: { summary?: ReviewSummary | null }) {
  const { locale } = useI18n();
  if (!hasPublicRating(summary)) return null;
  const isAr = locale === "ar";
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Stars value={summary.average} />
      <span className="font-semibold tabular-nums text-foreground">{summary.average.toFixed(1)}</span>
      <span>
        {isAr
          ? `تقييم عملاء مونترا (${summary.count} تقييم)`
          : `Montra customer rating (${summary.count} reviews)`}
      </span>
    </p>
  );
}

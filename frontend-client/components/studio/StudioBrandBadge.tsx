"use client";

import { MontraMark, MontraWordmark } from "@/components/brand/MontraLogo";
import { BRAND_URL, brandCredit } from "@/lib/cabin/export/brand";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * The small Montra lockup in the canvas corner, so a screenshot of the studio
 * or of a shared design carries the name. Decorative: it never takes a click
 * (the canvas under it stays draggable) and screen readers skip it.
 * On phones the bottom edge belongs to the camera pill and the car fills the
 * middle, so a compact badge (no URL) tucks under the view tabs instead.
 */
export function StudioBrandBadge({ className }: { className?: string }) {
  const { locale } = useI18n();
  return (
    <div
      data-testid="montra-badge"
      aria-hidden
      title={brandCredit(locale === "ar" ? "ar" : "en")}
      // The corner follows the page (bottom-left in Arabic); the lockup itself is always LTR.
      className={cn(
        "pointer-events-none absolute end-3 top-14 z-10 sm:top-auto select-none rounded-md border border-border/70 bg-card/80 px-2 py-1 shadow-xs backdrop-blur sm:bottom-3",
        className,
      )}
    >
      <span dir="ltr" className="flex items-center gap-1.5">
        <MontraMark className="h-4" />
        <MontraWordmark className="h-[8px] text-foreground" />
        <span className="hidden h-3 w-px bg-border sm:block" />
        <span className="hidden sm:inline text-[10px] font-medium leading-none tracking-wide text-muted-foreground">{BRAND_URL}</span>
      </span>
    </div>
  );
}

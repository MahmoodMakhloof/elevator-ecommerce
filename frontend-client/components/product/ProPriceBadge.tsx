"use client";

import { useI18n } from "@/lib/i18n";
import { cn, formatCurrency } from "@/lib/utils";
import type { ProDiscountType } from "@/lib/catalog/pro-price";

/**
 * «سعر الفنيين» / «سعر الشركات» with the regular price struck through — the
 * one badge for the item page, product cards, the cart and checkout.
 */
export function ProPriceBadge({
  type,
  regularPrice,
  size = "md",
  className,
}: {
  type: ProDiscountType;
  /** What everyone else pays (unit or line total, as the caller shows). */
  regularPrice: number;
  size?: "sm" | "md";
  className?: string;
}) {
  const { t, locale } = useI18n();
  return (
    <span className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", size === "sm" ? "text-xs" : "text-sm", className)}>
      <span
        className={cn(
          "rounded-full bg-success/15 font-semibold text-success",
          size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs",
        )}
      >
        {type === "COMPANY" ? t.proPrice.company : t.proPrice.technician}
      </span>
      <span className="sr-only">{t.proPrice.regular}</span>
      <span className="text-muted-foreground line-through tabular-nums">{formatCurrency(regularPrice, locale)}</span>
    </span>
  );
}

"use client";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { currencyLabel, formatAmount } from "@/components/v2/Price";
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
    <span className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", size === "sm" ? "text-xs" : "text-[13px]", className)}>
      <span className="rounded-[6px] bg-success-soft px-2 py-0.5 text-xs font-medium text-success">
        {type === "COMPANY" ? t.proPrice.company : t.proPrice.technician}
      </span>
      <span className="sr-only">{t.proPrice.regular}</span>
      <span dir="ltr" className="text-muted-foreground line-through tabular-nums">
        {formatAmount(regularPrice)} {currencyLabel("EGP", locale === "ar")}
      </span>
    </span>
  );
}

"use client";

/**
 * A price inside a sentence («تبدأ من 4,150 ج.م»): the number bold, the
 * currency light after it, in the sentence's own reading order. A price that
 * stands alone is <Price>, which is always written left to right.
 */
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { currencyLabel, formatAmount } from "@/components/v2/Price";

/** The number and its currency never split over two lines. */
const NBSP = "\u00a0";

export function InlineMoney({
  amount,
  currency,
  decimals = 2,
  className,
}: {
  amount: number | string | null | undefined;
  currency: string;
  decimals?: number;
  /** The number's own classes (size, colour). */
  className?: string;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const number = <span className={cn("price-ltr font-bold text-foreground", className)}>{formatAmount(amount, decimals)}</span>;
  return ar ? (
    <>
      {number}
      {NBSP}
      {currencyLabel(currency, true)}
    </>
  ) : (
    <>
      {currencyLabel(currency, false)}
      {NBSP}
      {number}
    </>
  );
}

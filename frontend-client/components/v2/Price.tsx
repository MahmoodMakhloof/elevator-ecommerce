"use client";

/**
 * Price — v2 numbers: the same font with tabular figures, always written
 * left-to-right ("4,150 ج.م"), Western digits with thousands separators, the
 * currency as a smaller muted label. Decimals follow the currency's minor
 * units but trailing zeros are dropped.
 */
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

const CURRENCY_AR: Record<string, string> = {
  EGP: "ج.م",
  SAR: "ر.س",
  AED: "د.إ",
  KWD: "د.ك",
  QAR: "ر.ق",
  BHD: "د.ب",
  OMR: "ر.ع",
  JOD: "د.أ",
  IQD: "د.ع",
  LYD: "د.ل",
  MAD: "د.م",
  TND: "د.ت",
  DZD: "د.ج",
  SDG: "ج.س",
  USD: "$",
};

export function currencyLabel(currency: string, ar: boolean): string {
  const c = (currency || "").toUpperCase();
  return ar ? CURRENCY_AR[c] ?? c : c;
}

export function formatAmount(amount: number | string | null | undefined, decimals = 2): string {
  const n = typeof amount === "string" ? Number(amount) : amount ?? 0;
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: decimals }).format(
    Number.isFinite(n) ? (n as number) : 0,
  );
}

const SIZES = {
  sm: { num: "text-sm font-bold", cur: "text-[11px]" },
  md: { num: "text-lg font-bold", cur: "text-xs" },
  lg: { num: "text-[26px] font-bold", cur: "text-[13px]" },
  xl: { num: "text-[34px] font-bold leading-none", cur: "text-sm" },
} as const;

export function Price({
  amount,
  currency,
  decimals = 2,
  size = "md",
  className,
  currencyClassName,
}: {
  amount: number | string | null | undefined;
  currency: string;
  decimals?: number;
  size?: keyof typeof SIZES;
  className?: string;
  /** Override the label tone (e.g. text-on-ink-muted on navy). */
  currencyClassName?: string;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const s = SIZES[size];
  return (
    <span dir="ltr" className={cn("price-ltr inline-flex items-baseline gap-1 whitespace-nowrap", s.num, className)}>
      <span>{formatAmount(amount, decimals)}</span>
      <span className={cn("font-medium text-muted-foreground", s.cur, currencyClassName)}>{currencyLabel(currency, ar)}</span>
    </span>
  );
}

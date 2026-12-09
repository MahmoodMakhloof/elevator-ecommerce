"use client";

import * as React from "react";

import { useI18n } from "@/lib/i18n";
import { usePortalCurrency } from "@/lib/portal-currency";
import { cn, currencyParts } from "@/lib/utils";

export interface MoneyProps {
  /** Number or Prisma Decimal string. Rounded to whole pounds. */
  amount: number | string | null | undefined;
  /** Prefix + / − for ledger-style signed amounts. */
  signed?: boolean;
  /** Colour positive green / negative red (implies nothing about `signed`). */
  colored?: boolean;
  className?: string;
}

/**
 * Whole-unit amount in the business's currency (EGP until known), v2 layout (docs/DESIGN_PREMIUM.md rule 6): Latin
 * tabular digits in the surrounding weight, then the currency smaller and muted
 * — «4,150 ج.م» / «EGP 4,150» — always left-to-right in an isolated bdi so the
 * digits and the sign never reorder inside RTL sentences.
 */
export function Money({ amount, signed = false, colored = false, className }: MoneyProps) {
  const { locale } = useI18n();
  const currency = usePortalCurrency();
  const n = Number(amount ?? 0);
  const safe = Number.isFinite(n) ? n : 0;
  const parts = currencyParts(signed ? Math.abs(safe) : safe, locale, currency);
  const sign = signed ? (safe > 0 ? "+" : safe < 0 ? "−" : "") : "";
  const cur = <span className="text-[0.8em] font-medium text-muted-foreground">{parts.currency}</span>;
  return (
    <bdi
      dir="ltr"
      className={cn(
        "numeric inline-flex items-baseline gap-1 whitespace-nowrap",
        colored && (safe > 0 ? "text-success" : safe < 0 ? "text-destructive" : undefined),
        className
      )}
    >
      {locale === "ar" ? null : cur}
      <span>
        {sign}
        {parts.number}
      </span>
      {locale === "ar" ? cur : null}
    </bdi>
  );
}

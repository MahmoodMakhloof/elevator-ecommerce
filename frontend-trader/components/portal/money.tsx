"use client";

import * as React from "react";

import { useI18n } from "@/lib/i18n";
import { cn, formatCurrency } from "@/lib/utils";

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
 * Whole-pound EGP amount in the active locale ("1٬575 ج.م" / "EGP 1,575").
 * Wrapped in a bdi so digits and the currency sign never reorder inside RTL
 * sentences.
 */
export function Money({ amount, signed = false, colored = false, className }: MoneyProps) {
  const { locale } = useI18n();
  const n = Number(amount ?? 0);
  const safe = Number.isFinite(n) ? n : 0;
  const text = formatCurrency(signed ? Math.abs(safe) : safe, locale);
  const sign = signed ? (safe > 0 ? "+" : safe < 0 ? "−" : "") : "";
  return (
    <bdi
      className={cn(
        "numeric whitespace-nowrap",
        colored && (safe > 0 ? "text-success" : safe < 0 ? "text-destructive" : undefined),
        className
      )}
    >
      {sign}
      {text}
    </bdi>
  );
}

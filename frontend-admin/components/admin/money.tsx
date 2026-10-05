"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format/format";

export interface MoneyProps {
  /** Number or Prisma Decimal string. Rounded to whole pounds. */
  amount: number | string | null | undefined;
  /** Prefix + / − for ledger-style signed amounts. */
  signed?: boolean;
  /** Colour positive green / negative red (implies nothing about `signed`). */
  colored?: boolean;
  /**
   * Fraction digits. Default 0 (whole pounds, owner rule). Pass 2 ONLY for
   * reconciliation / exact-amount figures where rounding would hide a real
   * difference.
   */
  decimals?: number;
  className?: string;
}

/**
 * Whole-pound EGP amount ("١٬٥٧٥ ج.م.").
 * Wrapped in a bdi so digits and the currency sign never reorder inside RTL
 * sentences.
 */
export function Money({ amount, signed = false, colored = false, decimals = 0, className }: MoneyProps) {
  const n = Number(amount ?? 0);
  const safe = Number.isFinite(n) ? n : 0;
  const text = formatMoney(signed ? Math.abs(safe) : safe, { decimals });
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

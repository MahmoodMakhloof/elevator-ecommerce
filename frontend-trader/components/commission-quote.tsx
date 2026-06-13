"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";

interface Quote {
  supplierPrice: number;
  commission: number;
  netAmount: number;
  effectiveRate: number;
}

/**
 * Live payout breakdown shown under the supplier-price field:
 * supplier price → banded platform commission → supplier net.
 */
export function CommissionQuote({ price }: { price: string | number }) {
  const { t } = useI18n();
  const [quote, setQuote] = useState<Quote | null>(null);

  const parsed = typeof price === "number" ? price : parseFloat(price);

  useEffect(() => {
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    const handle = setTimeout(async () => {
      try {
        const data = await apiClient.getCommissionQuote(parsed);
        if (!cancelled) setQuote(data);
      } catch {
        if (!cancelled) setQuote(null);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [parsed]);

  if (!quote) return null;

  const fmt = (n: number) =>
    `${n.toLocaleString("en-EG", { maximumFractionDigits: 2 })} ${"ج.م"}`;

  return (
    <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-1">
      <p className="font-medium">{t.listings.commissionQuoteTitle}</p>
      <div className="flex justify-between text-muted-foreground">
        <span>{t.listings.supplierPrice}</span>
        <span>{fmt(quote.supplierPrice)}</span>
      </div>
      <div className="flex justify-between text-muted-foreground">
        <span>
          {t.listings.commissionQuoteCommission} (
          {(quote.effectiveRate * 100).toFixed(2)}%)
        </span>
        <span>− {fmt(quote.commission)}</span>
      </div>
      <div className="flex justify-between font-semibold border-t pt-1">
        <span>{t.listings.commissionQuoteNet}</span>
        <span>{fmt(quote.netAmount)}</span>
      </div>
    </div>
  );
}

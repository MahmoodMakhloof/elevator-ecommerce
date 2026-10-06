"use client";

import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";

/** Phones only: total + the electric checkout action, same handler and gate as the summary card. */
export function CartMobileBar({
  total,
  checkingStock,
  checkoutDisabled,
  onCheckout,
}: {
  total: number;
  checkingStock: boolean;
  checkoutDisabled: boolean;
  onCheckout: () => void;
}) {
  const { t, locale } = useI18n();

  return (
    <StickyActionBar>
      <div className="flex min-w-0 flex-col justify-center">
        <span className="text-caption text-muted-foreground">{t.cart.total}</span>
        <span className="truncate text-h3 font-bold tabular-nums text-foreground">
          {formatCurrency(total)}
        </span>
      </div>
      <Button
        size="touch"
        variant="electric"
        onClick={onCheckout}
        disabled={checkoutDisabled}
      >
        {checkingStock ? <Loader2 className="animate-spin" /> : <Lock />}
        {checkingStock
          ? locale === "ar"
            ? "بنتأكد من التوفر…"
            : "Checking…"
          : t.cart.checkout}
      </Button>
    </StickyActionBar>
  );
}

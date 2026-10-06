"use client";

import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";

/**
 * Phones only: total + the electric "place order". Must be rendered INSIDE the
 * checkout <form>: it is a plain submit button, so the form's native required
 * checks and the page's `handleSubmit` (with its `loading` guard) run exactly
 * as for the summary-card button on md+.
 */
export function CheckoutMobileBar({
  total,
  transferNow,
  isDeposit,
  loading,
}: {
  total: number;
  transferNow: number;
  isDeposit: boolean;
  loading: boolean;
}) {
  const { t, locale } = useI18n();
  const ar = locale === "ar";

  return (
    <StickyActionBar>
      <div className="flex min-w-0 flex-col justify-center">
        {/* Products-only total: the disclosure travels with the button, since
            the phone bar can submit before the summary's shipping note is seen. */}
        <span className="line-clamp-2 text-caption leading-snug text-muted-foreground">
          {isDeposit
            ? ar
              ? "عربون · الشحن لاحقًا"
              : "Deposit · shipping later"
            : ar
              ? `${t.cart.total} · الشحن لاحقًا`
              : `${t.cart.total} · shipping later`}
        </span>
        <span className="truncate text-h3 font-bold tabular-nums text-foreground">
          {formatCurrency(isDeposit ? transferNow : total)}
        </span>
      </div>
      <Button type="submit" size="touch" variant="electric" disabled={loading}>
        {loading ? <Loader2 className="animate-spin" /> : <Lock />}
        {loading
          ? ar
            ? "جارٍ المعالجة…"
            : "Processing…"
          : ar
            ? "تأكيد الطلب"
            : "Place order"}
      </Button>
    </StickyActionBar>
  );
}

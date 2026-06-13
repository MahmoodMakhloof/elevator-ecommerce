import { toast } from "react-hot-toast";
import type { PriceGuardVerdict } from "./api/client";

export interface PriceGuardResult {
  verdict: PriceGuardVerdict;
  deviationPct: number | null;
  basis: string;
  referencePrice: number | null;
}

/**
 * Surface the price-deviation guard verdict after a create/update.
 * REVIEW -> the backend held the listing as PENDING_REVIEW (warning toast).
 * WARN   -> the listing is live but priced far from market (caution toast).
 * OK / undefined -> ordinary success toast.
 *
 * `t` is the i18n translations object (loosely typed in this app).
 */
export function notifyPriceGuard(
  guard: PriceGuardResult | null | undefined,
  t: any,
  successMessage: string
) {
  if (guard?.verdict === "REVIEW") {
    toast.error(
      `${t.listings.priceGuardReviewTitle}: ${t.listings.priceGuardReviewMessage}`,
      { duration: 7000, icon: "⏳" }
    );
    return;
  }

  if (guard?.verdict === "WARN") {
    const pct =
      guard.deviationPct !== null ? Math.round(guard.deviationPct) : null;
    const msg =
      pct !== null
        ? t.listings.priceGuardWarnMessage.replace("{pct}", String(pct))
        : t.listings.priceGuardWarnMessage.replace("{pct}", "");
    toast(msg, { duration: 6000, icon: "⚠️" });
    return;
  }

  toast.success(successMessage);
}

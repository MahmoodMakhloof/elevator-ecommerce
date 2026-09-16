import { toast } from "react-hot-toast";
import { AlertTriangle, Clock } from "lucide-react";

import type { PriceGuardVerdict } from "./api/client";
import type { Messages } from "./i18n/types";
import { interpolate } from "./i18n/interpolate";
import { formatNumber } from "./utils";

export interface PriceGuardResult {
  verdict: PriceGuardVerdict;
  deviationPct: number | null;
  basis: string;
  referencePrice: number | null;
}

/**
 * Localized text for a price-guard verdict, or null for OK / no guard.
 * Pure so it can be unit-tested; notifyPriceGuard wraps it in toasts.
 */
export function priceGuardMessage(
  guard: PriceGuardResult | null | undefined,
  t: Pick<Messages, "listings">,
  locale: "ar" | "en",
): { tone: "review" | "warn"; text: string } | null {
  if (guard?.verdict === "REVIEW") {
    return {
      tone: "review",
      text: `${t.listings.priceGuardReviewTitle}. ${t.listings.priceGuardReviewMessage}`,
    };
  }
  if (guard?.verdict === "WARN") {
    const pct = guard.deviationPct;
    if (pct === null || pct === undefined || !Number.isFinite(pct) || Math.round(pct) === 0) {
      return { tone: "warn", text: t.listings.priceGuardWarnGeneric };
    }
    const template = pct > 0 ? t.listings.priceGuardWarnAbove : t.listings.priceGuardWarnBelow;
    return {
      tone: "warn",
      text: interpolate(template, { pct: formatNumber(Math.abs(Math.round(pct)), locale) }),
    };
  }
  return null;
}

/**
 * Surface the price-deviation guard verdict after a create/update.
 * REVIEW -> held as PENDING_REVIEW: informational toast (not an error).
 * WARN   -> live but far from market: caution toast.
 * OK / none -> ordinary success toast.
 */
export function notifyPriceGuard(
  guard: PriceGuardResult | null | undefined,
  t: Pick<Messages, "listings">,
  locale: "ar" | "en",
  successMessage: string,
) {
  const message = priceGuardMessage(guard, t, locale);
  if (!message) {
    toast.success(successMessage);
    return;
  }
  if (message.tone === "review") {
    toast(message.text, {
      duration: 8000,
      icon: <Clock className="size-5 shrink-0 text-info" aria-hidden="true" />,
    });
    return;
  }
  toast(message.text, {
    duration: 7000,
    icon: <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden="true" />,
  });
}

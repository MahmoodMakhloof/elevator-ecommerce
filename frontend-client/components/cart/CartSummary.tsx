"use client";

import { AlertTriangle, Loader2, Lock, PackageCheck, ShieldCheck, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { LoyaltyCard } from "@/components/loyalty/LoyaltyCard";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";

/**
 * Order summary. The totals and the checkout gate are computed by the cart
 * page and passed in unchanged. The electric checkout button shows from md up;
 * on phones the same handler lives in `CartMobileBar` (one electric CTA per screen).
 */
export function CartSummary({
  total,
  error,
  hasStockIssues,
  checkingStock,
  checkoutDisabled,
  onCheckout,
}: {
  total: number;
  error: string | null | undefined;
  hasStockIssues: boolean;
  checkingStock: boolean;
  checkoutDisabled: boolean;
  onCheckout: () => void;
}) {
  const { t, locale } = useI18n();

  return (
    <div className="lg:sticky lg:top-24">
      <Card className="overflow-hidden">
        <div className="bg-navy px-5 py-4 text-navy-foreground md:px-6 md:py-5">
          <h2 className="text-h3 font-semibold">
            {locale === "ar" ? "ملخص الطلب" : "Order summary"}
          </h2>
          <p className="mt-0.5 text-small text-navy-foreground/75">
            {locale === "ar" ? "راجِع قبل إتمام الطلب" : "Review before checkout"}
          </p>
        </div>

        <CardContent className="p-5 md:p-6">
          <dl className="space-y-3 text-small">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{t.cart.subtotal}</dt>
              <dd className="font-semibold tabular-nums">
                {formatCurrency(total)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{t.cart.shipping}</dt>
              <dd className="text-end text-muted-foreground">
                {t.checkout.shippingLater}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-border pt-4">
            <span className="text-small font-semibold">{t.cart.total}</span>
            <span className="text-h2 font-bold tabular-nums text-foreground">
              {formatCurrency(total)}
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded bg-destructive-soft px-3 py-2.5 text-small text-destructive"
            >
              {error}
            </div>
          )}

          {hasStockIssues && (
            <div className="mt-4 flex items-start gap-2 rounded bg-destructive-soft px-3 py-2.5 text-small text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{t.cart.checkoutBlocked}</span>
            </div>
          )}

          <Button
            size="xl"
            variant="electric"
            className="mt-6 hidden w-full md:inline-flex"
            onClick={onCheckout}
            disabled={checkoutDisabled}
          >
            {checkingStock ? <Loader2 className="animate-spin" /> : <Lock />}
            {checkingStock ? t.cart.checkingStock : t.cart.checkout}
          </Button>

          {/* Trust microcopy */}
          <ul className="mt-6 space-y-3 border-t border-border pt-6 text-caption text-muted-foreground">
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
              <span>
                {locale === "ar"
                  ? "قطع أصلية بضمان مونترا"
                  : "Genuine parts, backed by Montra"}
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 shrink-0 text-success" />
              <span>
                {locale === "ar"
                  ? "عملية دفع وإتمام طلب آمنة"
                  : "Secure checkout & order processing"}
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <Truck className="h-4 w-4 shrink-0 text-success" />
              <span>
                {locale === "ar"
                  ? "شحن مُتتبَّع إلى موقعك"
                  : "Tracked delivery to your site"}
              </span>
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Loyalty status / upsell strip (renders null for guests) */}
      <LoyaltyCard variant="strip" className="mt-4" />

      {/* Reassurance footnote */}
      <div className="mt-4 flex items-start gap-2 px-1 text-caption leading-relaxed text-muted-foreground">
        <PackageCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span>
          {locale === "ar"
            ? "تُراجَع الأسعار النهائية قبل تأكيد الطلب. الشحن يُحدَّد لاحقًا ويُدفع عند الاستلام."
            : "Final pricing is reviewed before you confirm the order. Shipping is set later and paid on delivery."}
        </span>
      </div>
    </div>
  );
}

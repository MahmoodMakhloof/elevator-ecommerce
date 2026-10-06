"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronDown, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { MontraGuarantee } from "@/components/shared/MontraGuarantee";
import { LoyaltyCard, type useLoyaltyTierName } from "@/components/loyalty/LoyaltyCard";
import type { CartItem } from "@/lib/store/cart.store";
import type { LoyaltyProfile } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { cn, formatCurrency, tFmt } from "@/lib/utils";
import type { TransferChoice } from "./types";

/**
 * Order summary + review (step 4). Every figure is computed by the checkout
 * page and passed in unchanged. The line list collapses on phones; the
 * electric submit shows from md up — on phones the same form submit lives in
 * `CheckoutMobileBar` (one electric CTA per screen).
 */
export function CheckoutSummary({
  items,
  itemName,
  subtotal,
  loyalty,
  tierName,
  estimatedLoyaltyDiscount,
  shippingEstimate,
  checkoutTotal,
  chosenAmount,
  amounts,
  loading,
}: {
  items: CartItem[];
  itemName: (ci: CartItem) => string;
  subtotal: number;
  loyalty: LoyaltyProfile | null;
  tierName: ReturnType<typeof useLoyaltyTierName>;
  estimatedLoyaltyDiscount: number;
  shippingEstimate: { cost: number; minCost?: number; maxCost?: number } | null;
  checkoutTotal: number;
  chosenAmount: TransferChoice;
  amounts: { full: number; deposit: number; balance: number };
  loading: boolean;
}) {
  const { t, locale } = useI18n();
  const ar = locale === "ar";
  // Phones: the line list starts collapsed so the totals and the form stay close.
  const [linesOpen, setLinesOpen] = useState(false);

  const countLabel = `${items.length} ${
    items.length === 1 ? (locale === "ar" ? "منتج" : "item") : t.cart.itemsInCart
  }`;

  return (
    <div id="checkout-summary" className="min-w-0 scroll-mt-24 space-y-4 lg:sticky lg:top-24">
      <Card className="overflow-hidden">
        <div className="bg-navy px-5 py-4 text-navy-foreground md:px-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-h3 font-semibold">
              {locale === "ar" ? "ملخص الطلب" : "Order summary"}
            </h2>
            <span className="text-small tabular-nums text-navy-foreground/75">{countLabel}</span>
          </div>
          <p className="mt-0.5 text-small text-navy-foreground/75">
            {ar ? "راجِع طلبك قبل التأكيد" : "Review before you confirm"}
          </p>
        </div>

        <CardContent className="p-5 md:p-6">
          {/* Lines — collapsible below lg */}
          <Button
            type="button"
            variant="secondary"
            aria-expanded={linesOpen}
            aria-controls="checkout-summary-lines"
            onClick={() => setLinesOpen((open) => !open)}
            className={cn("h-11 w-full justify-between px-3 text-small lg:hidden", linesOpen && "mb-3")}
          >
            <span>
              {linesOpen
                ? ar
                  ? "إخفاء المنتجات"
                  : "Hide items"
                : ar
                  ? `عرض المنتجات (${countLabel})`
                  : `Show items (${countLabel})`}
            </span>
            <ChevronDown
              className={cn("transition-transform", linesOpen && "rotate-180")}
              aria-hidden
            />
          </Button>

          <ul
            id="checkout-summary-lines"
            className={cn(
              "max-h-64 space-y-3 overflow-auto pe-1 lg:block",
              linesOpen ? "block" : "hidden"
            )}
          >
            {items.map((ci) => (
              <li key={ci.item.id} className="flex items-center gap-3">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded border border-border bg-surface">
                  {ci.item.images?.[0] ? (
                    <Image
                      src={ci.item.images[0]}
                      alt={itemName(ci) || ""}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  ) : (
                    <ProductImagePlaceholder iconClassName="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-small font-medium text-foreground">
                    {itemName(ci)}
                  </p>
                  <p className="text-caption text-muted-foreground tabular-nums">
                    {formatCurrency(ci.price || ci.item.finalPrice || 0)} ×{" "}
                    {ci.quantity}
                  </p>
                </div>
                <span className="shrink-0 text-small font-semibold tabular-nums text-foreground">
                  {formatCurrency(
                    (ci.price || ci.item.finalPrice || 0) * ci.quantity
                  )}
                </span>
              </li>
            ))}
          </ul>

          {/* Totals */}
          <dl className="mt-4 space-y-2.5 border-t border-border pt-4 text-small lg:mt-5 lg:pt-5">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{t.cart.subtotal}</dt>
              <dd className="tabular-nums">{formatCurrency(subtotal)}</dd>
            </div>
            {estimatedLoyaltyDiscount > 0 && loyalty && (
              <div className="flex items-center justify-between gap-3">
                <dt
                  className="text-success"
                  title={t.loyalty.finalizedAtOrderNote}
                >
                  {tFmt(t.loyalty.estimatedDiscount, {
                    tier: tierName(loyalty.tier),
                    percent: loyalty.discountPercent,
                  })}
                </dt>
                <dd className="tabular-nums text-success">
                  −{formatCurrency(estimatedLoyaltyDiscount)}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                {t.cart.shipping}
                {shippingEstimate && (
                  <span className="ms-1 text-caption">
                    ({locale === "ar" ? "تقديري" : "est."})
                  </span>
                )}
              </dt>
              <dd className="text-end tabular-nums">
                {shippingEstimate
                  ? (shippingEstimate.minCost != null && shippingEstimate.maxCost != null ? `${formatCurrency(shippingEstimate.minCost)} – ${formatCurrency(shippingEstimate.maxCost)}` : formatCurrency(shippingEstimate.cost))
                  : locale === "ar"
                  ? "يُحدّد بعد اختيار المحافظة"
                  : "After governorate"}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-border pt-4">
            <span className="text-small font-semibold">{t.cart.total}</span>
            <span className="text-h2 font-bold tabular-nums text-foreground">
              {formatCurrency(checkoutTotal)}
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3 rounded bg-accent/40 px-3 py-2 text-small">
            <span className="text-muted-foreground">{ar ? "هتحوّل دلوقتي" : "Transfer now"}</span>
            <span className="font-semibold tabular-nums text-foreground">
              {formatCurrency(chosenAmount === "DEPOSIT" ? amounts.deposit : amounts.full)}
            </span>
          </div>

          {/* One footnote instead of stacked notices */}
          <p className="mt-3 text-caption leading-relaxed text-muted-foreground">
            {locale === "ar"
              ? "غير شامل الضريبة. الشحن يُحسب نهائيًا بعد تجهيز الطلب."
              : "Excludes tax. Shipping is finalised once the order is prepared."}
            {estimatedLoyaltyDiscount > 0 && ` ${t.loyalty.finalizedAtOrderNote}`}
          </p>

          {/* md+ only — phones submit from CheckoutMobileBar (same form, same guard) */}
          <Button
            type="submit"
            size="xl"
            variant="electric"
            className="mt-5 hidden w-full md:inline-flex"
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="animate-spin" />
                {locale === "ar" ? "جارٍ المعالجة…" : "Processing…"}
              </>
            ) : (
              <>
                <Lock />
                {locale === "ar" ? "تأكيد الطلب" : "Place order"}
              </>
            )}
          </Button>

          <p className="mt-3 flex items-center justify-center gap-1.5 text-caption text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-success" />
            {locale === "ar"
              ? "قطع أصلية بضمان مونترا · بياناتك محمية"
              : "Genuine parts, backed by Montra · Your data is protected"}
          </p>
        </CardContent>
      </Card>

      {/* Montra Guarantee — slim row, links to the full terms */}
      <MontraGuarantee variant="compact" />

      {/* Loyalty upsell — BRONZE customers: "buy more, unlock 1%" */}
      {loyalty?.enabled && loyalty.tier === "BRONZE" && (
        <LoyaltyCard variant="strip" profile={loyalty} />
      )}
    </div>
  );
}

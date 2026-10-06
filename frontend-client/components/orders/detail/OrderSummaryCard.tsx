"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Order } from "@/lib/types";
import { formatCurrency, humanizeEnum } from "@/lib/utils";
import { orderPaymentLabel } from "@/lib/payments/payment-options";
import { useI18n } from "@/lib/i18n";

interface OrderSummaryCardProps {
  order: Order;
  itemsSubtotal: number;
  /** Some priced shipment still has its fee due at the door. */
  hasDueShipments: boolean;
  shippingDue: number;
  shippingPaid: number;
  loyaltyDiscount: number;
  /** Products only — shipping is billed per shipment and never added here. */
  grandTotal: number;
}

/** Totals + payment method. Markup moved verbatim from the order detail page (figures are computed there). */
export function OrderSummaryCard({
  order,
  itemsSubtotal,
  hasDueShipments,
  shippingDue,
  shippingPaid,
  loyaltyDiscount,
  grandTotal,
}: OrderSummaryCardProps) {
  const { t, locale } = useI18n();
  const isAr = locale === "ar";

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <CardTitle className="text-h3">{t.orders.orderSummary}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5 pt-4 text-small">
        <div className="flex justify-between text-muted-foreground">
          <span>{isAr ? "إجمالي المنتجات" : "Items subtotal"}</span>
          <span className="tabular-nums text-foreground">{formatCurrency(itemsSubtotal)}</span>
        </div>
        <div className="flex justify-between text-muted-foreground">
          <span>{isAr ? "الشحن" : "Shipping"}</span>
          <span className="tabular-nums text-foreground">
            {hasDueShipments
              ? `${formatCurrency(shippingDue)} — ${isAr ? "يُدفع عند الاستلام" : "paid on delivery"}`
              : shippingPaid > 0
              ? `${formatCurrency(shippingPaid)} — ${isAr ? "مدفوعة" : "Paid"}`
              : isAr
              ? "يُحدَّد لاحقًا"
              : "Set later"}
          </span>
        </div>
        {hasDueShipments && shippingPaid > 0 && (
          <div className="flex justify-between text-muted-foreground">
            <span>{isAr ? "شحن مدفوع" : "Shipping paid"}</span>
            <span className="tabular-nums text-foreground">{formatCurrency(shippingPaid)}</span>
          </div>
        )}
        {loyaltyDiscount > 0 && (
          <div className="flex justify-between text-success">
            <span>{t.loyalty.loyaltyDiscountLabel}</span>
            <span className="font-semibold tabular-nums">−{formatCurrency(loyaltyDiscount)}</span>
          </div>
        )}
        <div className="flex items-baseline justify-between border-t border-border pt-3">
          <span className="text-body font-semibold">
            {isAr ? "الإجمالي (المنتجات فقط)" : "Total (products only)"}
          </span>
          <span className="text-h3 font-bold tabular-nums text-foreground">
            {formatCurrency(grandTotal)}
          </span>
        </div>
        <p className="text-caption text-muted-foreground">
          {isAr ? "شامل ضريبة القيمة المضافة" : "VAT included"}
        </p>
        <div className="!mt-4 flex justify-between gap-4 border-t border-border pt-3">
          <span className="text-muted-foreground">{t.orders.paymentMethod}</span>
          <span className="text-end font-medium text-foreground">
            {orderPaymentLabel(order, locale) ??
              t.orders.paymentMethods[order.paymentMethod as keyof typeof t.orders.paymentMethods] ??
              humanizeEnum(order.paymentMethod)}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

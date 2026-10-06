"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Order } from "@/lib/types";
import { formatCurrency, humanizeEnum } from "@/lib/utils";
import { orderPaymentLabel } from "@/lib/payments/payment-options";
import { useI18n } from "@/lib/i18n";

interface OrderSummaryCardProps {
  order: Order;
  itemsSubtotal: number;
  shippingTotal: number;
  loyaltyDiscount: number;
  grandTotal: number;
  hasUnassigned: boolean;
}

/** Totals + payment method. Markup moved verbatim from the order detail page (figures are computed there). */
export function OrderSummaryCard({
  order,
  itemsSubtotal,
  shippingTotal,
  loyaltyDiscount,
  grandTotal,
  hasUnassigned,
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
            {shippingTotal > 0 ? (
              formatCurrency(shippingTotal)
            ) : hasUnassigned ? (
              <span className="text-muted-foreground">{isAr ? "قيد الحساب" : "Pending"}</span>
            ) : (
              formatCurrency(0)
            )}
          </span>
        </div>
        {loyaltyDiscount > 0 && (
          <div className="flex justify-between text-success">
            <span>{t.loyalty.loyaltyDiscountLabel}</span>
            <span className="font-semibold tabular-nums">−{formatCurrency(loyaltyDiscount)}</span>
          </div>
        )}
        <div className="flex items-baseline justify-between border-t border-border pt-3">
          <span className="text-body font-semibold">{isAr ? "الإجمالي" : "Total"}</span>
          <span className="text-h3 font-bold tabular-nums text-foreground">
            {formatCurrency(grandTotal)}
          </span>
        </div>
        <p className="text-caption text-muted-foreground">
          {isAr ? "شامل ضريبة القيمة المضافة" : "VAT included"}
        </p>
        {hasUnassigned && (
          <p className="rounded-md bg-warning-soft px-3 py-2 text-caption text-warning">
            {isAr
              ? "ملاحظة: المبلغ الإجمالي ممكن يتغير لما باقي الشحنات تتأكد"
              : "Note: the total may change once the remaining shipments are confirmed"}
          </p>
        )}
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

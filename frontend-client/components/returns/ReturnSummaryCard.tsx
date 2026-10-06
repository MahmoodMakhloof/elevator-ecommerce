"use client";

import { CheckCircle2, Wallet } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { ReturnKind, ReturnOrderSummary } from "./types";

/** Review block of the return form: the order, the request type and the counts. */
export function ReturnSummaryCard({
  order,
  returnKind,
  selectedCount,
  expectedRefund,
}: {
  order: ReturnOrderSummary;
  returnKind: ReturnKind | "";
  selectedCount: number;
  expectedRefund: number;
}) {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <div className="space-y-3 text-small">
      <div className="flex justify-between gap-3">
        <span className="text-muted-foreground">{t.orders.orderNumber}</span>
        <span className="font-medium tabular-nums">
          {order.orderNumber || `#${String(order.id).slice(-6).toUpperCase()}`}
        </span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-muted-foreground">{t.orders.orderDate}</span>
        <span className="font-medium">{formatDate(order.createdAt, locale)}</span>
      </div>
      <div className="flex justify-between gap-3 border-t border-border pt-3">
        <span className="text-muted-foreground">{t.orders.orderTotal}</span>
        <span className="font-semibold tabular-nums">{formatCurrency(order.total, locale)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-muted-foreground">{L("نوع الطلب", "Request type")}</span>
        <span className="font-medium">
          {returnKind === "REFUND_ONLY"
            ? L("استرداد فلوسي", "Refund")
            : returnKind === "EXCHANGE"
              ? L("استبدال", "Exchange")
              : L("لم يُحدد بعد", "Not chosen yet")}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-md bg-accent/50 px-3 py-2.5">
        <span className="inline-flex items-center gap-1.5 font-medium text-accent-foreground">
          <CheckCircle2 className="size-4" />
          {L("أصناف مختارة", "Items selected")}
        </span>
        <span className="font-semibold tabular-nums text-accent-foreground">{selectedCount}</span>
      </div>
      {returnKind === "REFUND_ONLY" && selectedCount > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-success/25 bg-success-soft px-3 py-2.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-success">
            <Wallet className="size-4" />
            {L("المبلغ المتوقع رده", "Expected refund")}
          </span>
          <span className="text-body font-semibold tabular-nums text-success">
            {formatCurrency(expectedRefund, locale)}
          </span>
        </div>
      )}
    </div>
  );
}

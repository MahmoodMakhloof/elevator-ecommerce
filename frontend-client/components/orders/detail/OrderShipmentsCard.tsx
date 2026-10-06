"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import type { SubOrder } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import Link from "next/link";
import { Truck } from "lucide-react";
import { localizedItemName } from "./item-name";

interface OrderShipmentsCardProps {
  visibleSubOrders: SubOrder[];
  shipmentNumberById: Map<string, number>;
  isSubOrderUnassigned: (status: string) => boolean;
  isSubOrderInactive: (status: string) => boolean;
  /** Fee state from the shipment's SHIPPING invoice (computed by the page). */
  shipFeeState: (subOrder: SubOrder) => ShipFeeState;
}

/** PAID once the courier collected it, CANCELLED with the shipment, else due at the door. */
export type ShipFeeState = "PAID" | "CANCELLED" | "DUE";

/** Shipments (sub-orders) of an order. Markup + labels moved verbatim from the order detail page. */
export function OrderShipmentsCard({
  visibleSubOrders,
  shipmentNumberById,
  isSubOrderUnassigned,
  isSubOrderInactive,
  shipFeeState,
}: OrderShipmentsCardProps) {
  const { t, locale } = useI18n();
  const isAr = locale === "ar";

  const getSubOrderStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      PENDING: locale === "ar" ? "في انتظار التعيين" : "Awaiting assignment",
      CONFIRMED: locale === "ar" ? "مؤكد" : "Confirmed",
      ASSIGNED: locale === "ar" ? "معين" : "Assigned",
      ACCEPTED: locale === "ar" ? "مقبول" : "Accepted",
      SHIPPED: locale === "ar" ? "تم الشحن" : "Shipped",
      DELIVERED: locale === "ar" ? "تم التسليم" : "Delivered",
      DELIVERY_FAILED: locale === "ar" ? "فشل التسليم" : "Delivery failed",
      RE_SCHEDULED: locale === "ar" ? "إعادة جدولة" : "Rescheduled",
      REJECTED: locale === "ar" ? "مرفوض" : "Rejected",
      CANCELLED: locale === "ar" ? "ملغي" : "Cancelled",
    };
    return labels[status] || status;
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-2 space-y-0 border-b border-border">
        <Truck className="size-5 text-muted-foreground" />
        <CardTitle className="text-h3">{isAr ? "الشحنات" : "Shipments"}</CardTitle>
      </CardHeader>
      {visibleSubOrders.length > 0 ? (
        <ul className="divide-y divide-border">
          {visibleSubOrders.map((subOrder) => {
            const isAssigned = !isSubOrderUnassigned(subOrder.status);
            const isInactive = isSubOrderInactive(subOrder.status);
            const shipmentNumber = shipmentNumberById.get(subOrder.id);
            const title =
              isAssigned && !isInactive && shipmentNumber
                ? t.orders.shipmentLabel.replace("{n}", String(shipmentNumber))
                : isAr
                ? "شحنة قيد التجهيز"
                : "Shipment in preparation";
            const lines = (subOrder.subOrderItems || [])
              // Untyped on purpose: older payloads put the line under `orderItemId`.
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              .map((subOrderItem: any) => {
                const orderItem = subOrderItem.orderItem || subOrderItem.orderItemId;
                if (!orderItem) return null;
                return {
                  key: subOrderItem.id || subOrderItem.orderItemId,
                  name: localizedItemName(orderItem.item || orderItem, isAr),
                  quantity: orderItem.quantity || 1,
                };
              })
              .filter(Boolean) as { key: string; name: string; quantity: number }[];

            return (
              <li key={subOrder.id} className="space-y-3 px-4 py-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-foreground">
                    {isInactive ? t.orders.shipmentNotFulfilled : title}
                  </p>
                  {/* RE_SCHEDULED is not in lib/status yet → neutral info tone. */}
                  <StatusBadge
                    status={subOrder.status}
                    label={getSubOrderStatusLabel(subOrder.status)}
                  />
                </div>
                {lines.length > 0 ? (
                  <ul className="space-y-1 text-small text-muted-foreground">
                    {lines.map((l) => (
                      <li key={l.key} className="flex justify-between gap-4">
                        <span className="min-w-0 truncate">{l.name}</span>
                        <span className="shrink-0 tabular-nums">× {l.quantity}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-small text-muted-foreground">
                    {isAr ? "لا توجد منتجات في هذه الشحنة" : "No products in this shipment"}
                  </p>
                )}
                <div className="flex justify-between border-t border-dashed border-border pt-2 text-small">
                  <span className="text-muted-foreground">{isAr ? "مصاريف الشحن" : "Shipping"}</span>
                  <span className="tabular-nums text-foreground">
                    {(() => {
                      // Deferred shipping: Montra prices each shipment later and
                      // bills it on its own SHIPPING invoice, paid to the courier.
                      const fee =
                        subOrder.deliveryFee != null ? Number(subOrder.deliveryFee) : null;
                      const shipInvoice = subOrder.invoices?.[0];
                      if (fee == null) {
                        return isAr ? "في انتظار التسعير" : "Awaiting pricing";
                      }
                      const state = shipFeeState(subOrder);
                      const stateLabel =
                        state === "PAID"
                          ? isAr ? "مدفوعة" : "Paid"
                          : state === "CANCELLED"
                          ? isAr ? "ملغاة" : "Cancelled"
                          : isAr ? "يُدفع عند الاستلام" : "paid on delivery";
                      return (
                        <span className="flex flex-wrap items-center justify-end gap-x-2">
                          <span className={state === "CANCELLED" ? "line-through" : undefined}>
                            {formatCurrency(fee)}
                          </span>
                          <span>· {stateLabel}</span>
                          {shipInvoice && (
                            <Link
                              href={`/invoice/${shipInvoice.id}`}
                              className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
                            >
                              {isAr ? "فاتورة الشحن" : "Shipping invoice"}
                            </Link>
                          )}
                        </span>
                      );
                    })()}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <CardContent className="py-8 text-center">
          <p className="font-medium text-foreground">{isAr ? "بنجهّز الشحنة" : "Preparing your shipment"}</p>
          <p className="mt-1 text-small text-muted-foreground">
            {isAr
              ? "هتظهر تفاصيل الشحن هنا أول ما الطلب يتأكد."
              : "Shipping details appear here once the order is confirmed."}
          </p>
        </CardContent>
      )}
    </Card>
  );
}

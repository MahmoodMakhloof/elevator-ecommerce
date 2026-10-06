"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import type { Order, SubOrder } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { OrderPaymentReceiptCard } from "@/components/orders/OrderPaymentReceiptCard";
import { OrderProgress } from "@/components/orders/detail/OrderProgress";
import { OrderItemsCard } from "@/components/orders/detail/OrderItemsCard";
import {
  OrderShipmentsCard,
  type ShipFeeState,
} from "@/components/orders/detail/OrderShipmentsCard";
import { OrderReturnsCard } from "@/components/orders/detail/OrderReturnsCard";
import { OrderSummaryCard } from "@/components/orders/detail/OrderSummaryCard";
import { OrderAddressCard } from "@/components/orders/detail/OrderAddressCard";
import { useI18n } from "@/lib/i18n";
import { ArrowRight, Star, Receipt, Headphones, XCircle } from "lucide-react";

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [returns, setReturns] = useState<any[]>([]);
  const [loadingReturns, setLoadingReturns] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadOrder = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getOrder(params.id);
      setOrder(data);
    } catch (error) {
      console.error("Error loading order:", error);
      router.push("/orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id, router]);

  useEffect(() => {
    const loadReturns = async () => {
      if (!order) return;
      setLoadingReturns(true);
      try {
        const data = await apiClient.getReturnsByOrder(order.id);
        setReturns(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Error loading returns:", error);
      } finally {
        setLoadingReturns(false);
      }
    };
    loadReturns();
  }, [order]);

  if (loading) {
    return (
      <PageContainer>
        <div className="space-y-6">
          <div className="space-y-4 border-b border-border pb-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-64 max-w-full" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-28 rounded-md" />
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-6">
              <Skeleton className="h-72 rounded-md" />
              <Skeleton className="h-72 rounded-md" />
            </div>
            <div className="space-y-6">
              <Skeleton className="h-56 rounded-md" />
              <Skeleton className="h-40 rounded-md" />
            </div>
          </div>
        </div>
      </PageContainer>
    );
  }

  // A failed load still redirects to /orders (loadOrder, unchanged); this is
  // what shows while that navigation happens, with a retry in case it doesn't.
  if (!order) {
    return (
      <PageContainer>
        <ErrorState
          title={locale === "ar" ? "تعذّر تحميل الطلب" : "We couldn't load this order"}
          description={
            locale === "ar"
              ? "حصلت مشكلة وإحنا بنجيب تفاصيل الطلب. حاول تاني."
              : "Something went wrong while loading the order details. Please try again."
          }
          onRetry={loadOrder}
        />
      </PageContainer>
    );
  }

  const orderItems: any[] =
    (order as any).items ?? (order as any).orderItems ?? [];

  // Try multiple possible property names for suborders
  const rawSubOrders =
    (order as any).subOrders ||
    (order as any).sub_orders ||
    (order as any).suborders ||
    order.subOrders;

  const subOrders: SubOrder[] = Array.isArray(rawSubOrders) ? rawSubOrders : [];

  // Calculate totals from suborders
  const itemsSubtotal = subOrders.reduce((sum, subOrder) => {
    const subOrderItemsTotal =
      subOrder.subOrderItems?.reduce((itemSum, subOrderItem) => {
        const orderItem = subOrderItem.orderItem;
        if (orderItem) {
          return itemSum + orderItem.price * orderItem.quantity;
        }
        return itemSum;
      }, 0) || 0;
    return sum + subOrderItemsTotal;
  }, 0);

  // The API total is products only (after loyalty adjustments): shipping is
  // billed per shipment on its own invoice and paid to the courier, so it
  // is summarised separately below and never added to the total.
  //
  // A shipment's fee state follows its shipping invoice: PAID once the
  // courier collected it, CANCELLED with the shipment, otherwise still due
  // at the door (ISSUED, or priced but not invoiced yet).
  const shipFeeState = (so: SubOrder): ShipFeeState => {
    const invoiceStatus = so.invoices?.[0]?.status;
    if (invoiceStatus === "PAID") return "PAID";
    if (invoiceStatus === "CANCELLED" || (so.status || "").toUpperCase() === "CANCELLED") {
      return "CANCELLED";
    }
    return "DUE";
  };
  const pricedShipments = subOrders.filter((so) => so.deliveryFee != null);
  const sumFees = (list: SubOrder[]) =>
    list.reduce((sum, so) => sum + Number(so.deliveryFee), 0);
  const dueShipments = pricedShipments.filter((so) => shipFeeState(so) === "DUE");
  const shippingDue = sumFees(dueShipments);
  const shippingPaid = sumFees(pricedShipments.filter((so) => shipFeeState(so) === "PAID"));
  const loyaltyDiscount = order.loyaltyDiscount ?? 0;
  const grandTotal = Number(order.total);
  // The customer payload strips traderId along with the trader relation
  // (stripSupplierIdentity), so assignment can no longer be read off
  // `traderId` — a sub-order is still unassigned while it sits at
  // PENDING/CONFIRMED (no supplier accepted it yet); every later status
  // implies one has.
  const isSubOrderUnassigned = (status: string) =>
    ["PENDING", "CONFIRMED"].includes((status || "").toUpperCase());
  // A rejected/cancelled sub-order is usually superseded by a reassignment
  // to another sub-order — it isn't an active shipment any more, so it must
  // not get a "Shipment N" number (numbering every row by array position
  // made a rejected row read "Shipment 1 · Rejected" immediately followed by
  // "Shipment 2" for what is really the only real shipment).
  const isSubOrderInactive = (status: string) =>
    ["REJECTED", "CANCELLED"].includes((status || "").toUpperCase());
  // Positional numbers assigned only to active, assigned sub-orders — the
  // ones a "Shipment N" label actually describes.
  const shipmentNumberById = new Map<string, number>();
  let shipmentCounter = 0;
  for (const so of subOrders) {
    if (!isSubOrderUnassigned(so.status) && !isSubOrderInactive(so.status)) {
      shipmentCounter += 1;
      shipmentNumberById.set(so.id, shipmentCounter);
    }
  }

  const orderStatusLabel = (status: string) => {
    const ar: Record<string, string> = {
      PENDING: "قيد الانتظار",
      CONFIRMED: "مؤكد",
      PROCESSING: "قيد المعالجة",
      SHIPPED: "تم الشحن",
      DELIVERED: "تم التسليم",
      DELIVERY_FAILED: "فشل التسليم",
      COMPLETED: "مكتمل",
      CANCELLED: "ملغي",
    };
    const en: Record<string, string> = {
      PENDING: "Pending",
      CONFIRMED: "Confirmed",
      PROCESSING: "Processing",
      SHIPPED: "Shipped",
      DELIVERED: "Delivered",
      DELIVERY_FAILED: "Delivery failed",
      COMPLETED: "Completed",
      CANCELLED: "Cancelled",
    };
    const map = locale === "ar" ? ar : en;
    return map[status?.toUpperCase()] || status;
  };

  const orderRef = (order as any).orderNumber
    ? String((order as any).orderNumber)
    : order.id.slice(-6).toUpperCase();

  const isAr = locale === "ar";
  const canCancel = ["PENDING", "CONFIRMED"].includes(
    (order.status || "").toUpperCase(),
  );
  const isDelivered = order.status === "DELIVERED";
  const totalUnits = orderItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0,
  );

  // A rejected/cancelled sub-order was superseded by a reassignment; the
  // customer only needs the shipments that are actually on their way. Fall
  // back to the full list if nothing else exists so the section never lies
  // about an order that has no live shipment.
  const liveSubOrders = subOrders.filter((so) => !isSubOrderInactive(so.status));
  const visibleSubOrders = liveSubOrders.length > 0 ? liveSubOrders : subOrders;

  // Cancelling while nobody has shipped. Without this the only way out was
  // refusing the courier, which is logged as a customer-fault failed delivery
  // and counts against the buyer's trust score.
  const handleCancel = async () => {
    const ok = window.confirm(
      isAr
        ? "هتلغي الطلب ده؟ الخطوة دي مالهاش رجوع."
        : "Cancel this order? This cannot be undone.",
    );
    if (!ok) return;
    try {
      setCancelling(true);
      await apiClient.cancelOrder(String(params.id));
      toast.success(isAr ? "تم إلغاء الطلب" : "Order cancelled");
      await loadOrder();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          (isAr ? "تعذر إلغاء الطلب" : "Could not cancel the order"),
      );
    } finally {
      setCancelling(false);
    }
  };

  return (
    <PageContainer>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      >
        <PageHeader
          size="detail"
          className="mb-6"
          breadcrumb={
            <Link
              href="/orders"
              className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowRight className="size-4 ltr:rotate-180" />
              {isAr ? "العودة للطلبات" : "Back to orders"}
            </Link>
          }
          title={
            <span className="flex flex-wrap items-center gap-3">
              <span>
                {isAr ? "طلب" : "Order"}{" "}
                <span dir="ltr" className="tabular-nums">
                  #{orderRef}
                </span>
              </span>
              <StatusBadge
                status={order.status}
                label={orderStatusLabel(order.status)}
                className="align-middle"
              />
            </span>
          }
          description={
            <span className="flex flex-wrap gap-x-5 gap-y-1 text-small">
              <span>
                {isAr ? "تاريخ الطلب" : "Placed"}{" "}
                <span className="text-foreground">{formatDate(order.createdAt, locale)}</span>
              </span>
              <span>
                {isAr ? "عدد القطع" : "Units"}{" "}
                <span className="tabular-nums text-foreground">{totalUnits}</span>
              </span>
              <span>
                {isAr ? "الإجمالي" : "Total"}{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {formatCurrency(grandTotal)}
                </span>
              </span>
            </span>
          }
          actions={
            <>
              <Button variant="outline" size="lg" asChild className="flex-1 sm:flex-none">
                <Link href={`/orders/${order.id}/invoice`}>
                  <Receipt className="size-4" />
                  {isAr ? "عرض الفاتورة" : "View invoice"}
                </Link>
              </Button>
              {canCancel && (
                <Button
                  variant="ghost"
                  size="lg"
                  disabled={cancelling}
                  onClick={handleCancel}
                  className="flex-1 text-destructive hover:bg-destructive-soft hover:text-destructive sm:flex-none"
                >
                  <XCircle className="size-4" />
                  {cancelling
                    ? isAr
                      ? "جاري الإلغاء…"
                      : "Cancelling…"
                    : isAr
                    ? "إلغاء الطلب"
                    : "Cancel order"}
                </Button>
              )}
            </>
          }
        />

        <div className="space-y-6">
          {/* Progress (or the cancelled notice) */}
          <OrderProgress status={order.status} />

          {/* Bank-transfer receipt: where to send the money and how to upload proof */}
          <OrderPaymentReceiptCard order={order} onDone={loadOrder} />

          <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
            {/* min-w-0 so the 1fr track can shrink on narrow screens */}
            <div className="min-w-0 space-y-6">
              <OrderItemsCard orderItems={orderItems} />

              <OrderShipmentsCard
                visibleSubOrders={visibleSubOrders}
                shipmentNumberById={shipmentNumberById}
                isSubOrderUnassigned={isSubOrderUnassigned}
                isSubOrderInactive={isSubOrderInactive}
                shipFeeState={shipFeeState}
              />

              {/* Returns — delivered orders only */}
              {isDelivered && (
                <OrderReturnsCard
                  orderId={order.id}
                  returns={returns}
                  loadingReturns={loadingReturns}
                />
              )}
            </div>

            {/* Sidebar */}
            <div className="space-y-6 lg:sticky lg:top-24">
              <OrderSummaryCard
                order={order}
                itemsSubtotal={itemsSubtotal}
                hasDueShipments={dueShipments.length > 0}
                shippingDue={shippingDue}
                shippingPaid={shippingPaid}
                loyaltyDiscount={loyaltyDiscount}
                grandTotal={grandTotal}
              />

              <OrderAddressCard order={order} />

              {/* Review */}
              {isDelivered && (
                <Card>
                  <CardContent className="flex items-start gap-3 p-5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                      <Star className="size-5" />
                    </span>
                    <div className="min-w-0 space-y-3">
                      <p className="text-small text-muted-foreground">
                        {isAr
                          ? "شارك تجربتك مع Montra في هذا الطلب"
                          : "Share your experience with Montra on this order"}
                      </p>
                      <Button variant="electric" size="lg" asChild>
                        <Link href={`/orders/${order.id}/review`}>{t.reviews.montraTitle}</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Help */}
              <Card className="flex items-center justify-between gap-3 border-dashed px-4 py-2 text-small shadow-none">
                <span className="text-muted-foreground">
                  {isAr ? "محتاج مساعدة في الطلب ده؟" : "Need help with this order?"}
                </span>
                <Button variant="ghost" size="lg" asChild>
                  <Link href="/support">
                    <Headphones className="size-4" />
                    {isAr ? "الدعم" : "Support"}
                  </Link>
                </Button>
              </Card>
            </div>
          </div>
        </div>
      </motion.div>
    </PageContainer>
  );
}

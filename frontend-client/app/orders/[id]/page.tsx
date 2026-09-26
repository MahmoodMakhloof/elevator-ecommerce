"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import type { Order, SubOrder } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { formatCurrency, formatDate, humanizeEnum, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { OrderPaymentReceiptCard } from "@/components/orders/OrderPaymentReceiptCard";
import { orderPaymentLabel } from "@/lib/payments/payment-options";
import { useI18n } from "@/lib/i18n";
import {
  PackageX,
  ArrowRight,
  ChevronRight,
  Package,
  MapPin,
  CreditCard,
  Star,
  Store,
  CheckCircle2,
  Clock,
  Truck,
  Boxes,
  Receipt,
  RotateCcw,
  Headphones,
  Check,
} from "lucide-react";

type StatusVariant = NonNullable<BadgeProps["variant"]>;

const statusVariant = (status: string): StatusVariant => {
  switch (status?.toUpperCase()) {
    case "DELIVERED":
    case "COMPLETED":
    case "ACCEPTED":
    case "PAID":
    case "APPROVED":
      return "success";
    case "PENDING":
    case "CONFIRMED":
    case "PROCESSING":
    case "SHIPPED":
    case "ASSIGNED":
    case "RE_SCHEDULED":
      return "warning";
    case "CANCELLED":
    case "REJECTED":
    case "FAILED":
    case "DELIVERY_FAILED":
      return "destructive";
    default:
      return "info";
  }
};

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
      <div className="container mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <div className="space-y-6">
          <div className="space-y-4 border-b border-border pb-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-64" />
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
      </div>
    );
  }

  if (!order) return null;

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

  // The API total includes the server shipping estimate, finalized shipment
  // costs and loyalty adjustments. Rebuilding it from sub-orders dropped the
  // fee while assignment was pending and could disagree with the invoice.
  const shippingTotal = Number(order.shippingCost ?? 0);
  const loyaltyDiscount = order.loyaltyDiscount ?? 0;
  const grandTotal = Number(order.total);
  // The customer payload strips traderId along with the trader relation
  // (stripSupplierIdentity), so assignment can no longer be read off
  // `traderId` — a sub-order is still unassigned while it sits at
  // PENDING/CONFIRMED (no supplier accepted it yet); every later status
  // implies one has.
  const isSubOrderUnassigned = (status: string) =>
    ["PENDING", "CONFIRMED"].includes((status || "").toUpperCase());
  const hasUnassigned = subOrders.some((so) => isSubOrderUnassigned(so.status));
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

  // Visual status timeline / stepper
  const timelineSteps = [
    { key: "PENDING", label: locale === "ar" ? "تم الطلب" : "Placed", icon: Clock },
    { key: "CONFIRMED", label: locale === "ar" ? "مؤكد" : "Confirmed", icon: CheckCircle2 },
    { key: "SHIPPED", label: locale === "ar" ? "تم الشحن" : "Shipped", icon: Truck },
    { key: "DELIVERED", label: locale === "ar" ? "تم التسليم" : "Delivered", icon: Package },
  ];
  const stepOrder = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];
  const isCancelled = (order.status || "").toUpperCase() === "CANCELLED";
  const isDeliveryFailed = (order.status || "").toUpperCase() === "DELIVERY_FAILED";
  const currentStepIndex = (() => {
    const s = (order.status || "").toUpperCase();
    if (s === "PROCESSING") return 1; // treat as confirmed stage
    // The goods left the warehouse; delivery is what failed. Keep the stepper at
    // "Shipped" and explain below, rather than resetting it to "Placed".
    if (s === "DELIVERY_FAILED") return 2;
    const idx = stepOrder.indexOf(s);
    if (idx === -1) return 0;
    // map PROCESSING-ish to confirmed position in the 4-step display
    if (idx >= 4) return 3;
    if (idx >= 3) return 2;
    if (idx >= 1) return 1;
    return 0;
  })();

  const orderRef = (order as any).orderNumber
    ? String((order as any).orderNumber)
    : order.id.slice(-6).toUpperCase();

  return (
    <div className="container mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      >
        <PageHeader
          breadcrumb={
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronRight className="size-4 ltr:rotate-180" />
              {locale === "ar" ? "العودة للطلبات" : "Back to orders"}
            </Link>
          }
          title={
            <span className="flex flex-wrap items-center gap-3">
              <span>
                {locale === "ar" ? "طلب" : "Order"} #{orderRef}
              </span>
              <Badge variant={statusVariant(order.status)} className="align-middle">
                {orderStatusLabel(order.status)}
              </Badge>
            </span>
          }
          description={
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" />
              {formatDate(order.createdAt, locale)}
            </span>
          }
        />

        {/*
          Cancelling while nobody has shipped. Without this the only way out
          was refusing the courier, which is logged as a customer-fault failed
          delivery and counts against the buyer's trust score.
        */}
        {["PENDING", "CONFIRMED"].includes(
          (order.status || "").toUpperCase(),
        ) && (
          <div className="mb-4 flex justify-end">
            <Button
              variant="outline"
              disabled={cancelling}
              onClick={async () => {
                const ok = window.confirm(
                  locale === "ar"
                    ? "هتلغي الطلب ده؟ الخطوة دي مالهاش رجوع."
                    : "Cancel this order? This cannot be undone.",
                );
                if (!ok) return;
                try {
                  setCancelling(true);
                  await apiClient.cancelOrder(String(params.id));
                  toast.success(
                    locale === "ar" ? "تم إلغاء الطلب" : "Order cancelled",
                  );
                  await loadOrder();
                } catch (error: any) {
                  toast.error(
                    error?.response?.data?.message ||
                      (locale === "ar"
                        ? "تعذر إلغاء الطلب"
                        : "Could not cancel the order"),
                  );
                } finally {
                  setCancelling(false);
                }
              }}
            >
              {locale === "ar" ? "إلغاء الطلب" : "Cancel order"}
            </Button>
          </div>
        )}

        <div className="space-y-6">
          {/* Status timeline */}
          {!isCancelled ? (
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center">
                  {timelineSteps.map((step, idx) => {
                    const completed = idx < currentStepIndex;
                    const current = idx === currentStepIndex;
                    const reached = idx <= currentStepIndex;
                    const Icon = completed ? Check : step.icon;
                    return (
                      <div key={step.key} className="flex flex-1 items-center last:flex-none">
                        <div className="flex flex-col items-center gap-2 text-center">
                          <div
                            className={cn(
                              "flex size-10 items-center justify-center rounded-full border-2 transition-colors",
                              completed &&
                                "border-success bg-success-soft text-success",
                              current &&
                                "border-primary bg-primary text-primary-foreground shadow-sm",
                              !reached &&
                                "border-border bg-surface text-muted-foreground"
                            )}
                          >
                            <Icon className="size-4" />
                          </div>
                          <span
                            className={cn(
                              "text-xs font-medium",
                              reached ? "text-foreground" : "text-muted-foreground"
                            )}
                          >
                            {step.label}
                          </span>
                        </div>
                        {idx < timelineSteps.length - 1 && (
                          <div
                            className={cn(
                              "mx-2 h-0.5 flex-1 rounded-full transition-colors",
                              idx < currentStepIndex ? "bg-success" : "bg-border"
                            )}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                {isDeliveryFailed && (
                  <div className="mt-4 flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive-soft p-3 text-sm">
                    <PackageX className="size-5 shrink-0 text-destructive" />
                    <span className="font-medium text-foreground">
                      {locale === "ar"
                        ? "لم نتمكن من تسليم طلبك. سنتواصل معك لتحديد موعد تسليم جديد."
                        : "We couldn't deliver your order. We'll contact you to arrange a new delivery."}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-destructive/30 bg-destructive-soft">
              <CardContent className="flex items-center gap-3 p-5 text-sm">
                <PackageX className="size-5 text-destructive" />
                <span className="font-medium text-foreground">
                  {locale === "ar" ? "تم إلغاء هذا الطلب" : "This order was cancelled"}
                </span>
              </CardContent>
            </Card>
          )}

          {/* Bank-transfer receipt: where to send the money and how to upload proof */}
          <OrderPaymentReceiptCard order={order} onDone={loadOrder} />

          {/* Main grid: content + sticky summary */}
          <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
            {/* Left column — min-w-0 so the 1fr track can shrink below the
                items table's min-content width (table scrolls internally) */}
            <div className="min-w-0 space-y-6">
              {/* Items — premium B2B line-item table */}
              <Card className="overflow-hidden">
                <CardHeader className="flex flex-row items-center gap-2 space-y-0">
                  <Package className="size-5 text-muted-foreground" />
                  <CardTitle>{t.orders.orderItems}</CardTitle>
                </CardHeader>
                <CardContent className="px-0 pb-0">
                  {orderItems.length === 0 ? (
                    <p className="px-6 py-6 text-center text-sm text-muted-foreground">
                      {locale === "ar" ? "لا توجد منتجات" : "No items"}
                    </p>
                  ) : (
                    <div className="overflow-x-auto border-t border-border">
                      <table className="w-full text-sm">
                        <thead className="bg-surface text-xs uppercase tracking-wide text-muted-foreground">
                          <tr>
                            <th className="px-6 py-3 text-start font-medium">
                              {locale === "ar" ? "المنتج" : "Product"}
                            </th>
                            <th className="px-4 py-3 text-end font-medium">
                              {locale === "ar" ? "السعر" : "Price"}
                            </th>
                            <th className="px-4 py-3 text-end font-medium">
                              {locale === "ar" ? "الكمية" : "Qty"}
                            </th>
                            <th className="px-6 py-3 text-end font-medium">
                              {locale === "ar" ? "الإجمالي" : "Total"}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {orderItems.map((item) => (
                            <tr key={item.id} className="transition-colors hover:bg-surface/60">
                              <td className="px-6 py-4">
                                <div className="flex min-w-0 items-center gap-3">
                                  <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                                    <Package className="size-4" />
                                  </div>
                                  <p className="truncate font-medium text-foreground">
                                    {item.item?.name ||
                                      (item as any).product?.name ||
                                      (locale === "ar" ? "منتج" : "Item")}
                                  </p>
                                </div>
                              </td>
                              <td className="px-4 py-4 text-end tabular-nums text-muted-foreground">
                                {formatCurrency(item.price)}
                              </td>
                              <td className="px-4 py-4 text-end tabular-nums text-muted-foreground">
                                {item.quantity}
                              </td>
                              <td className="px-6 py-4 text-end font-semibold tabular-nums text-foreground">
                                {formatCurrency(item.price * item.quantity)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* SubOrders */}
              <Card>
                <CardHeader className="flex flex-row items-center gap-2 space-y-0">
                  <Boxes className="size-5 text-muted-foreground" />
                  <CardTitle>
                    {locale === "ar" ? "الطلبات الفرعية" : "Sub-orders"}
                  </CardTitle>
                </CardHeader>
                {subOrders.length > 0 ? (
                  <CardContent className="space-y-4">
                    {subOrders.map((subOrder) => {
                      const subOrderItemsTotal =
                        subOrder.subOrderItems?.reduce((sum, subOrderItem) => {
                          const orderItem = subOrderItem.orderItem;
                          if (orderItem) {
                            return sum + orderItem.price * orderItem.quantity;
                          }
                          return sum;
                        }, 0) || 0;
                      const subOrderTotal = subOrderItemsTotal + (subOrder.shippingCost || 0);
                      const isAssigned = !isSubOrderUnassigned(subOrder.status);
                      const isInactive = isSubOrderInactive(subOrder.status);
                      const shipmentNumber = shipmentNumberById.get(subOrder.id);

                      return (
                        <div
                          key={subOrder.id}
                          className="space-y-3 rounded-md border border-border bg-surface/40 p-4"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                                <Store className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium">
                                  {locale === "ar" ? "طلب فرعي" : "Sub-order"} #
                                  {subOrder.id.slice(-6).toUpperCase()}
                                </p>
                                {isInactive ? (
                                  <p className="text-xs text-muted-foreground">
                                    {t.orders.shipmentNotFulfilled}
                                  </p>
                                ) : isAssigned ? (
                                  <p className="truncate text-xs text-muted-foreground">
                                    {t.orders.shipmentLabel.replace(
                                      "{n}",
                                      String(shipmentNumber),
                                    )}
                                  </p>
                                ) : (
                                  <p className="text-xs text-muted-foreground">
                                    {locale === "ar" ? "في انتظار التعيين" : "Awaiting assignment"}
                                  </p>
                                )}
                              </div>
                            </div>
                            <Badge variant={statusVariant(subOrder.status)}>
                              {getSubOrderStatusLabel(subOrder.status)}
                            </Badge>
                          </div>

                          <div className="space-y-2 border-t border-border pt-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              {locale === "ar" ? "المنتجات" : "Products"}
                            </p>
                            {subOrder.subOrderItems && subOrder.subOrderItems.length > 0 ? (
                              subOrder.subOrderItems.map((subOrderItem: any) => {
                                const orderItem =
                                  subOrderItem.orderItem || subOrderItem.orderItemId;
                                if (!orderItem) return null;
                                const item = orderItem.item || orderItem;
                                const quantity = orderItem.quantity || 1;
                                const price = orderItem.price || 0;
                                const itemName =
                                  item?.name || item?.nameAr || (locale === "ar" ? "منتج" : "Item");

                                return (
                                  <div
                                    key={subOrderItem.id || subOrderItem.orderItemId}
                                    className="flex items-center justify-between text-sm"
                                  >
                                    <span className="text-muted-foreground">
                                      {itemName} × {quantity}
                                    </span>
                                    <span className="tabular-nums">
                                      {formatCurrency(price * quantity)}
                                    </span>
                                  </div>
                                );
                              })
                            ) : (
                              <p className="text-sm text-muted-foreground">
                                {locale === "ar"
                                  ? "لا توجد منتجات في هذا الطلب الفرعي"
                                  : "No products in this sub-order"}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1.5 border-t border-border pt-3 text-sm">
                            <div className="flex justify-between text-muted-foreground">
                              <span>{locale === "ar" ? "إجمالي المنتجات" : "Items subtotal"}</span>
                              <span className="tabular-nums">{formatCurrency(subOrderItemsTotal)}</span>
                            </div>
                            <div className="flex justify-between text-muted-foreground">
                              <span>{locale === "ar" ? "مصاريف الشحن" : "Shipping"}</span>
                              <span className="tabular-nums">
                                {isAssigned && subOrder.shippingCost > 0 ? (
                                  formatCurrency(subOrder.shippingCost)
                                ) : (
                                  <span className="text-muted-foreground">
                                    {locale === "ar" ? "سيتم حسابها لاحقا" : "Calculated later"}
                                  </span>
                                )}
                              </span>
                            </div>
                            <div className="flex justify-between border-t border-border pt-2 font-semibold">
                              <span>{locale === "ar" ? "إجمالي الطلب الفرعي" : "Sub-order total"}</span>
                              <span className="tabular-nums">
                                {isAssigned
                                  ? formatCurrency(subOrderTotal)
                                  : formatCurrency(subOrderItemsTotal)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>
                ) : (
                  <CardContent>
                    <div className="py-8 text-center text-muted-foreground">
                      <Boxes className="mx-auto mb-3 size-10 opacity-40" />
                      <p className="font-medium text-foreground">
                        {locale === "ar" ? "لا توجد طلبات فرعية بعد" : "No sub-orders yet"}
                      </p>
                      <p className="mt-1 text-sm">
                        {locale === "ar"
                          ? "سيتم إنشاء الطلبات الفرعية قريباً"
                          : "Sub-orders will be created soon"}
                      </p>
                    </div>
                  </CardContent>
                )}
              </Card>

              {/* Returns Section - Show for delivered orders */}
              {order.status === "DELIVERED" && (
                <Card>
                  <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
                    <CardTitle className="flex items-center gap-2">
                      <PackageX className="size-5 text-muted-foreground" />
                      {locale === "ar" ? "المرتجعات والاستبدال" : "Returns & exchanges"}
                    </CardTitle>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/returns/new/${order.id}`}>
                        {locale === "ar" ? "طلب إرجاع أو استبدال" : "Request a return or exchange"}
                        <ArrowRight className="size-4 rtl:rotate-180" />
                      </Link>
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {loadingReturns ? (
                      <Skeleton className="h-24 rounded-md" />
                    ) : returns.length === 0 ? (
                      <div className="py-8 text-center text-muted-foreground">
                        <PackageX className="mx-auto mb-3 size-10 opacity-40" />
                        <p className="font-medium text-foreground">
                          {locale === "ar"
                            ? "لا توجد طلبات إرجاع لهذا الطلب"
                            : "No return requests for this order"}
                        </p>
                        <p className="mt-1 text-sm">
                          {locale === "ar"
                            ? "يمكنك طلب الإرجاع أو الاستبدال خلال 14 يوم من التسليم"
                            : "You can request a return within 14 days of delivery"}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {returns.map((returnRequest) => {
                          const displayStatus =
                            returnRequest.aggregateStatus || returnRequest.status;
                          const isSplit =
                            returnRequest.splitCount && returnRequest.splitCount > 1;

                          const getStatusLabel = (status: string) => {
                            const labels: Record<string, string> = {
                              REQUESTED: locale === "ar" ? "مطلوب" : "Requested",
                              UNDER_REVIEW: locale === "ar" ? "قيد المراجعة" : "Under review",
                              APPROVED: locale === "ar" ? "موافق عليه" : "Approved",
                              REJECTED: locale === "ar" ? "مرفوض" : "Rejected",
                              PROCESSING: locale === "ar" ? "قيد المعالجة" : "Processing",
                              COMPLETED: locale === "ar" ? "مكتمل" : "Completed",
                              CANCELLED: locale === "ar" ? "ملغي" : "Cancelled",
                              PARTIALLY_APPROVED: locale === "ar" ? "موافق عليه جزئياً" : "Partially approved",
                              PARTIALLY_REJECTED: locale === "ar" ? "مرفوض جزئياً" : "Partially rejected",
                              PARTIALLY_COMPLETED: locale === "ar" ? "مكتمل جزئياً" : "Partially completed",
                            };
                            return labels[status] || status;
                          };

                          return (
                            <div
                              key={returnRequest.id}
                              className="flex flex-col gap-3 rounded-md border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="mb-2 flex flex-wrap items-center gap-2">
                                  <Badge variant={statusVariant(displayStatus)}>
                                    {getStatusLabel(displayStatus)}
                                  </Badge>
                                  <span className="text-sm font-medium">
                                    {returnRequest.returnNumber}
                                  </span>
                                  {isSplit && (
                                    <Badge variant="outline" className="text-xs">
                                      {returnRequest.splitCount}{" "}
                                      {locale === "ar" ? "طلب فرعي" : "sub-requests"}
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-sm text-muted-foreground">
                                  {locale === "ar" ? "تاريخ الطلب: " : "Requested: "}
                                  {formatDate(returnRequest.requestedAt, locale)}
                                </p>
                                {returnRequest.reason && (
                                  <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                                    {returnRequest.reason}
                                  </p>
                                )}
                                {isSplit && returnRequest.splitReturns && (
                                  <div className="mt-2 space-y-1">
                                    {returnRequest.splitReturns.map((split: any, index: number) => (
                                      <p key={split.id} className="text-xs text-muted-foreground">
                                        • {locale === "ar" ? "طلب فرعي" : "Sub-request"} #{index + 1} (
                                        {split.returnNumber}): {getStatusLabel(split.status)}
                                      </p>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <Button variant="ghost" size="sm" asChild>
                                <Link href={`/returns/${returnRequest.id}`}>
                                  {locale === "ar" ? "عرض التفاصيل" : "View details"}
                                  <ArrowRight className="size-4 rtl:rotate-180" />
                                </Link>
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Right column: sticky summary */}
            <div className="space-y-6 lg:sticky lg:top-24">
              {/* Totals summary */}
              <Card>
                <CardHeader>
                  <CardTitle>{t.orders.orderSummary}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>{locale === "ar" ? "إجمالي المنتجات" : "Items subtotal"}</span>
                    <span className="tabular-nums text-foreground">
                      {formatCurrency(itemsSubtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>{locale === "ar" ? "الشحن" : "Shipping"}</span>
                    <span className="tabular-nums text-foreground">
                      {shippingTotal > 0 ? (
                        formatCurrency(shippingTotal)
                      ) : hasUnassigned ? (
                        <span className="text-muted-foreground">
                          {locale === "ar" ? "قيد الحساب" : "Pending"}
                        </span>
                      ) : (
                        formatCurrency(0)
                      )}
                    </span>
                  </div>
                  {loyaltyDiscount > 0 && (
                    <div className="flex justify-between text-success">
                      <span>{t.loyalty.loyaltyDiscountLabel}</span>
                      <span className="font-semibold tabular-nums">
                        −{formatCurrency(loyaltyDiscount)}
                      </span>
                    </div>
                  )}
                  {hasUnassigned && (
                    <p className="rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">
                      {locale === "ar"
                        ? "ملاحظة: المبلغ الإجمالي ممكن يتغير لما باقي الشحنات تتأكد"
                        : "Note: the total may change once the remaining shipments are confirmed"}
                    </p>
                  )}
                  <div className="flex items-center justify-between border-t border-border pt-3">
                    <span className="text-base font-semibold">
                      {locale === "ar" ? "الإجمالي النهائي" : "Grand total"}
                    </span>
                    <span className="text-lg font-semibold tabular-nums text-primary">
                      {formatCurrency(grandTotal)}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Actions */}
              <Card>
                <CardHeader>
                  <CardTitle>{locale === "ar" ? "الإجراءات" : "Actions"}</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                  <Button variant="outline" asChild>
                    <Link href={`/orders/${order.id}/invoice`}>
                      <Receipt className="size-4" />
                      {t.orders.downloadInvoice || (locale === "ar" ? "الفاتورة" : "Invoice")}
                    </Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href="/items">
                      <RotateCcw className="size-4 rtl:rotate-180" />
                      {t.orders.reorder || (locale === "ar" ? "إعادة الطلب" : "Reorder")}
                    </Link>
                  </Button>
                  {order.status === "DELIVERED" && (
                    <Button variant="outline" asChild>
                      <Link href={`/returns/new/${order.id}`}>
                        <PackageX className="size-4" />
                        {locale === "ar" ? "بدء إرجاع" : "Start return"}
                      </Link>
                    </Button>
                  )}
                  <Button variant="ghost" asChild>
                    <Link href="/support">
                      <Headphones className="size-4" />
                      {t.orders.contactSupport || (locale === "ar" ? "الدعم" : "Support")}
                    </Link>
                  </Button>
                </CardContent>
              </Card>

              {/* Shipping address */}
              <Card>
                <CardHeader className="flex flex-row items-center gap-2 space-y-0">
                  <MapPin className="size-5 text-muted-foreground" />
                  <CardTitle>{t.orders.shippingAddress}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm text-muted-foreground">
                  {typeof order.shippingAddress === "string" ? (
                    <p>{order.shippingAddress}</p>
                  ) : (
                    <>
                      {order.shippingAddress?.name && (
                        <p className="font-medium text-foreground">
                          {order.shippingAddress.name}
                        </p>
                      )}
                      <p>{order.shippingAddress?.street}</p>
                      <p>
                        {order.shippingAddress?.city}
                        {order.shippingAddress?.city && order.shippingAddress?.governorate ? ", " : ""}
                        {order.shippingAddress?.governorate}
                      </p>
                      {order.shippingAddress?.phone && <p>{order.shippingAddress.phone}</p>}
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Payment */}
              <Card>
                <CardHeader className="flex flex-row items-center gap-2 space-y-0">
                  <CreditCard className="size-5 text-muted-foreground" />
                  <CardTitle>{t.orders.paymentMethod}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm">
                  <p className="font-medium text-foreground">
                    {orderPaymentLabel(order, locale) ??
                      t.orders.paymentMethods[order.paymentMethod as keyof typeof t.orders.paymentMethods] ??
                      humanizeEnum(order.paymentMethod)}
                  </p>
                </CardContent>
              </Card>

              {/* Review CTA */}
              {order.status === "DELIVERED" && (
                <Card className="bg-accent/40">
                  <CardContent className="space-y-3 p-5 text-center">
                    <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
                      <Star className="size-5" />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {locale === "ar"
                        ? "شارك تجربتك مع Montra في هذا الطلب"
                        : "Share your experience with Montra on this order"}
                    </p>
                    <Button variant="electric" asChild className="w-full">
                      <Link href={`/orders/${order.id}/review`}>
                        {t.reviews.montraTitle}
                        <ArrowRight className="size-4 rtl:rotate-180" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

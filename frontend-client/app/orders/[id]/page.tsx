"use client";

import { useEffect, useState } from "react";
import { trackPaymentMilestones } from "@/lib/analytics/payment-milestones";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { productPath } from "@/lib/seo/site";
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
import { WalletPayCard } from "@/components/orders/WalletPayCard";
import { orderPaymentLabel } from "@/lib/payments/payment-options";
import { useI18n } from "@/lib/i18n";
import {
  PackageX,
  ArrowRight,
  ChevronRight,
  Package,
  MapPin,
  Star,
  CheckCircle2,
  Clock,
  Truck,
  Receipt,
  Headphones,
  Check,
  XCircle,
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
      // The sale is reported when the money is confirmed, not at checkout.
      trackPaymentMilestones(data as any);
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
      <div className="container mx-auto px-3 py-6 sm:px-5 sm:py-8 lg:px-8 lg:py-10">
        <div className="space-y-4">
          <div className="space-y-4 border-b border-border pb-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-28 rounded-md" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
            <div className="space-y-4">
              <Skeleton className="h-72 rounded-md" />
              <Skeleton className="h-72 rounded-md" />
            </div>
            <div className="space-y-4">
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

  // The API total is products only (after loyalty adjustments): shipping is
  // billed per shipment on its own invoice and paid to the courier, so it
  // is summarised separately below and never added to the total.
  //
  // A shipment's fee state follows its shipping invoice: PAID once the
  // courier collected it, CANCELLED with the shipment, otherwise still due
  // at the door (ISSUED, or priced but not invoiced yet).
  const shipFeeState = (so: (typeof subOrders)[number]): "PAID" | "CANCELLED" | "DUE" => {
    const invoiceStatus = so.invoices?.[0]?.status;
    if (invoiceStatus === "PAID") return "PAID";
    if (invoiceStatus === "CANCELLED" || (so.status || "").toUpperCase() === "CANCELLED") {
      return "CANCELLED";
    }
    return "DUE";
  };
  const pricedShipments = subOrders.filter((so) => so.deliveryFee != null);
  const sumFees = (list: typeof subOrders) =>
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

  const localizedItemName = (item: any): string =>
    (isAr ? item?.nameAr || item?.name : item?.name || item?.nameAr) ||
    (isAr ? "منتج" : "Item");

  // Cancelling while nobody has shipped. Without this the only way out was
  // refusing the courier, which is logged as a customer-fault failed delivery
  // and counts against the buyer's trust score.
  const handleCancel = async () => {
    const ok = window.confirm(
      isAr
        ? "هل تريد إلغاء هذا الطلب؟ هذه الخطوة لا رجعة فيها."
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

  const address =
    typeof order.shippingAddress === "string" ? null : order.shippingAddress;

  return (
    <div className="container mx-auto px-3 py-6 sm:px-5 sm:py-8 lg:px-8 lg:py-10">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      >
        <PageHeader
          className="mb-6"
          breadcrumb={
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronRight className="size-4 ltr:rotate-180" />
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
              <Badge variant={statusVariant(order.status)} className="align-middle">
                {orderStatusLabel(order.status)}
              </Badge>
            </span>
          }
          description={
            <span className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <span>
                {isAr ? "تاريخ الطلب" : "Placed"}{" "}
                <span className="text-foreground">
                  {formatDate(order.createdAt, locale)}
                </span>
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
              {canCancel && (
                <Button
                  variant="ghost"
                  disabled={cancelling}
                  onClick={handleCancel}
                  className="text-destructive hover:bg-destructive-soft hover:text-destructive"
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
              <Button variant="outline" asChild>
                <Link href={`/orders/${order.id}/invoice`}>
                  <Receipt className="size-4" />
                  {isAr ? "عرض الفاتورة" : "View invoice"}
                </Link>
              </Button>
            </>
          }
        />

        <div className="space-y-4">
          {/* Progress */}
          {!isCancelled ? (
            <Card>
              <CardContent className="p-5 sm:p-4">
                <ol className="flex items-start">
                  {timelineSteps.map((step, idx) => {
                    const completed = idx < currentStepIndex;
                    const current = idx === currentStepIndex;
                    const reached = idx <= currentStepIndex;
                    const Icon = completed ? Check : step.icon;
                    return (
                      <li
                        key={step.key}
                        aria-current={current ? "step" : undefined}
                        className="relative flex flex-1 flex-col items-center gap-2 text-center"
                      >
                        {idx < timelineSteps.length - 1 && (
                          <span
                            aria-hidden
                            className={cn(
                              "absolute top-5 h-0.5 w-[calc(100%-2.5rem)] -translate-y-1/2 ltr:left-[calc(50%+1.25rem)] rtl:right-[calc(50%+1.25rem)]",
                              idx < currentStepIndex ? "bg-success" : "bg-border",
                            )}
                          />
                        )}
                        <span
                          className={cn(
                            "relative flex size-10 items-center justify-center rounded-full border-2 transition-colors",
                            completed && "border-success bg-success-soft text-success",
                            current &&
                              (isDeliveryFailed
                                ? "border-destructive bg-destructive text-destructive-foreground"
                                : "border-primary bg-primary text-primary-foreground shadow-sm"),
                            !reached && "border-border bg-surface text-muted-foreground",
                          )}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span
                          className={cn(
                            "text-xs font-medium sm:text-sm",
                            reached ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {step.label}
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {isDeliveryFailed && (
                  <div className="mt-5 flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive-soft p-3 text-sm">
                    <PackageX className="size-5 shrink-0 text-destructive" />
                    <span className="font-medium text-foreground">
                      {isAr
                        ? "لم نتمكن من تسليم طلبك. سنتواصل معك لتحديد موعد تسليم جديد."
                        : "We couldn't deliver your order. We'll contact you to arrange a new delivery."}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive-soft p-4 text-sm">
              <PackageX className="size-5 shrink-0 text-destructive" />
              <span className="font-medium text-foreground">
                {isAr ? "تم إلغاء هذا الطلب" : "This order was cancelled"}
              </span>
            </div>
          )}

          {/* Bank-transfer receipt: where to send the money and how to upload proof */}
          {(order.depositStatus === "PENDING" || order.depositStatus === "RECEIPT_SUBMITTED") && (
            <WalletPayCard
              due={Math.max(0, Number(order.depositAmount ?? 0) - Number(order.walletPaidAmount ?? 0))}
              walletPaid={Number(order.walletPaidAmount ?? 0)}
              underReview={order.depositStatus === "RECEIPT_SUBMITTED"}
              pay={(key) => apiClient.payOrderFromWallet(order.id, undefined, key)}
              onDone={loadOrder}
            />
          )}
          <OrderPaymentReceiptCard order={order} onDone={loadOrder} />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px] lg:items-start">
            {/* min-w-0 so the 1fr track can shrink on narrow screens */}
            <div className="min-w-0 space-y-4">
              {/* Items */}
              <Card className="overflow-hidden">
                <CardHeader className="flex flex-row items-baseline justify-between gap-3 space-y-0 border-b border-border">
                  <CardTitle>{t.orders.orderItems}</CardTitle>
                  <span className="text-sm text-muted-foreground">
                    {isAr
                      ? `${orderItems.length} منتج`
                      : `${orderItems.length} ${orderItems.length === 1 ? "product" : "products"}`}
                  </span>
                </CardHeader>
                {orderItems.length === 0 ? (
                  <CardContent className="py-8 text-center text-sm text-muted-foreground">
                    {isAr ? "لا توجد منتجات" : "No items"}
                  </CardContent>
                ) : (
                  <ul className="divide-y divide-border">
                    {orderItems.map((line) => {
                      const product = line.item || (line as any).product;
                      const image = Array.isArray(product?.images)
                        ? product.images[0]
                        : null;
                      const name = localizedItemName(product);
                      const href = product?.id ? productPath(product) : null;
                      return (
                        <li key={line.id} className="flex gap-4 px-5 py-4 sm:px-6">
                          <div className="relative size-16 shrink-0 overflow-hidden rounded-md border border-border bg-surface">
                            {image ? (
                              <Image
                                src={image}
                                alt={name}
                                fill
                                sizes="64px"
                                className="object-cover"
                              />
                            ) : (
                              <ProductImagePlaceholder iconClassName="size-6" />
                            )}
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col justify-between gap-1 sm:flex-row sm:items-center sm:gap-4">
                            <div className="min-w-0">
                              {href ? (
                                <Link
                                  href={href}
                                  className="line-clamp-2 font-medium text-foreground transition-colors hover:text-primary"
                                >
                                  {name}
                                </Link>
                              ) : (
                                <p className="line-clamp-2 font-medium text-foreground">{name}</p>
                              )}
                              <p className="mt-0.5 text-sm tabular-nums text-muted-foreground">
                                {line.quantity} × {formatCurrency(line.price)}
                                {product?.sku && (
                                  <span dir="ltr" className="ms-3 text-xs">
                                    {product.sku}
                                  </span>
                                )}
                              </p>
                            </div>
                            <p className="shrink-0 font-semibold tabular-nums text-foreground">
                              {formatCurrency(line.price * line.quantity)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>

              {/* Shipments */}
              <Card>
                <CardHeader className="flex flex-row items-center gap-2 space-y-0 border-b border-border">
                  <Truck className="size-5 text-muted-foreground" />
                  <CardTitle>{isAr ? "الشحنات" : "Shipments"}</CardTitle>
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
                        .map((subOrderItem: any) => {
                          const orderItem = subOrderItem.orderItem || subOrderItem.orderItemId;
                          if (!orderItem) return null;
                          return {
                            key: subOrderItem.id || subOrderItem.orderItemId,
                            name: localizedItemName(orderItem.item || orderItem),
                            quantity: orderItem.quantity || 1,
                          };
                        })
                        .filter(Boolean) as { key: string; name: string; quantity: number }[];

                      return (
                        <li key={subOrder.id} className="space-y-3 px-5 py-4 sm:px-6">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-medium text-foreground">
                              {isInactive ? t.orders.shipmentNotFulfilled : title}
                            </p>
                            <Badge variant={statusVariant(subOrder.status)}>
                              {getSubOrderStatusLabel(subOrder.status)}
                            </Badge>
                          </div>
                          {lines.length > 0 ? (
                            <ul className="space-y-1 text-sm text-muted-foreground">
                              {lines.map((l) => (
                                <li key={l.key} className="flex justify-between gap-4">
                                  <span className="min-w-0 truncate">{l.name}</span>
                                  <span className="shrink-0 tabular-nums">× {l.quantity}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              {isAr ? "لا توجد منتجات في هذه الشحنة" : "No products in this shipment"}
                            </p>
                          )}
                          <div className="flex justify-between border-t border-dashed border-border pt-2 text-sm">
                            <span className="text-muted-foreground">
                              {isAr ? "مصاريف الشحن" : "Shipping"}
                            </span>
                            <span className="tabular-nums text-foreground">
                              {(() => {
                                const fee =
                                  subOrder.deliveryFee != null
                                    ? Number(subOrder.deliveryFee)
                                    : null;
                                const shipInvoice = subOrder.invoices?.[0];
                                if (fee == null) {
                                  // Checkout estimate until the real fee is set.
                                  if (subOrder.deliveryFeeEstimate != null) {
                                    return isAr
                                      ? `${formatCurrency(Number(subOrder.deliveryFeeEstimate))} · تقديري، يتأكد بعد الشحن`
                                      : `${formatCurrency(Number(subOrder.deliveryFeeEstimate))} · estimate, confirmed after shipping`;
                                  }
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
                                        className="text-primary underline-offset-4 hover:underline"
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
                    <p className="font-medium text-foreground">
                      {isAr ? "نجهّز الشحنة" : "Preparing your shipment"}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {isAr
                        ? "ستظهر تفاصيل الشحن هنا فور تأكيد الطلب."
                        : "Shipping details appear here once the order is confirmed."}
                    </p>
                  </CardContent>
                )}
              </Card>

              {/* Returns — delivered orders only */}
              {isDelivered && (
                <Card>
                  <CardHeader className="flex flex-col gap-3 space-y-0 border-b border-border sm:flex-row sm:items-center sm:justify-between">
                    <CardTitle className="flex items-center gap-2">
                      <PackageX className="size-5 text-muted-foreground" />
                      {isAr ? "المرتجعات والاستبدال" : "Returns & exchanges"}
                    </CardTitle>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/returns/new/${order.id}`}>
                        {isAr ? "طلب إرجاع أو استبدال" : "Request a return or exchange"}
                      </Link>
                    </Button>
                  </CardHeader>
                  <CardContent className="pt-4">
                    {loadingReturns ? (
                      <Skeleton className="h-24 rounded-md" />
                    ) : returns.length === 0 ? (
                      <p className="py-4 text-center text-sm text-muted-foreground">
                        {isAr
                          ? "يمكنك طلب الإرجاع أو الاستبدال خلال 14 يوم من التسليم."
                          : "You can request a return within 14 days of delivery."}
                      </p>
                    ) : (
                      <ul className="divide-y divide-border">
                        {returns.map((returnRequest) => {
                          const displayStatus =
                            returnRequest.aggregateStatus || returnRequest.status;
                          const isSplit =
                            returnRequest.splitCount && returnRequest.splitCount > 1;

                          const getStatusLabel = (status: string) => {
                            const labels: Record<string, string> = {
                              REQUESTED: isAr ? "مطلوب" : "Requested",
                              UNDER_REVIEW: isAr ? "قيد المراجعة" : "Under review",
                              APPROVED: isAr ? "موافق عليه" : "Approved",
                              REJECTED: isAr ? "مرفوض" : "Rejected",
                              PROCESSING: isAr ? "قيد المعالجة" : "Processing",
                              COMPLETED: isAr ? "مكتمل" : "Completed",
                              CANCELLED: isAr ? "ملغي" : "Cancelled",
                              PARTIALLY_APPROVED: isAr ? "موافق عليه جزئياً" : "Partially approved",
                              PARTIALLY_REJECTED: isAr ? "مرفوض جزئياً" : "Partially rejected",
                              PARTIALLY_COMPLETED: isAr ? "مكتمل جزئياً" : "Partially completed",
                            };
                            return labels[status] || status;
                          };

                          return (
                            <li
                              key={returnRequest.id}
                              className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="mb-1 flex flex-wrap items-center gap-2">
                                  <span dir="ltr" className="text-sm font-medium tabular-nums">
                                    {returnRequest.returnNumber}
                                  </span>
                                  <Badge variant={statusVariant(displayStatus)}>
                                    {getStatusLabel(displayStatus)}
                                  </Badge>
                                  {isSplit && (
                                    <Badge variant="outline" className="text-xs">
                                      {returnRequest.splitCount}{" "}
                                      {isAr ? "طلب فرعي" : "sub-requests"}
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-sm text-muted-foreground">
                                  {isAr ? "تاريخ الطلب: " : "Requested: "}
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
                                        {isAr ? "طلب فرعي" : "Sub-request"} {index + 1} (
                                        {split.returnNumber}): {getStatusLabel(split.status)}
                                      </p>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <Button variant="ghost" size="sm" asChild>
                                <Link href={`/returns/${returnRequest.id}`}>
                                  {isAr ? "عرض التفاصيل" : "View details"}
                                  <ArrowRight className="size-4 rtl:rotate-180" />
                                </Link>
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Sidebar */}
            <div className="space-y-4 lg:sticky lg:top-24">
              {/* Summary + payment */}
              <Card>
                <CardHeader className="border-b border-border">
                  <CardTitle>{t.orders.orderSummary}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 pt-4 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>{isAr ? "إجمالي المنتجات" : "Items subtotal"}</span>
                    <span className="tabular-nums text-foreground">
                      {formatCurrency(itemsSubtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>{isAr ? "الشحن" : "Shipping"}</span>
                    <span className="tabular-nums text-foreground">
                      {dueShipments.length
                        ? `${formatCurrency(shippingDue)} — ${isAr ? "يُدفع عند الاستلام" : "paid on delivery"}`
                        : shippingPaid > 0
                        ? `${formatCurrency(shippingPaid)} — ${isAr ? "مدفوعة" : "Paid"}`
                        : isAr
                        ? "يُحدَّد لاحقًا"
                        : "Set later"}
                    </span>
                  </div>
                  {dueShipments.length > 0 && shippingPaid > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>{isAr ? "شحن مدفوع" : "Shipping paid"}</span>
                      <span className="tabular-nums text-foreground">
                        {formatCurrency(shippingPaid)}
                      </span>
                    </div>
                  )}
                  {loyaltyDiscount > 0 && (
                    <div className="flex justify-between text-success">
                      <span>{t.loyalty.loyaltyDiscountLabel}</span>
                      <span className="font-semibold tabular-nums">
                        −{formatCurrency(loyaltyDiscount)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between border-t border-border pt-3">
                    <span className="text-base font-semibold">
                      {isAr ? "الإجمالي (المنتجات فقط)" : "Total (products only)"}
                    </span>
                    <span className="text-xl font-bold tabular-nums text-foreground">
                      {formatCurrency(grandTotal)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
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

              {/* Delivery address */}
              <Card>
                <CardHeader className="flex flex-row items-center gap-2 space-y-0 border-b border-border">
                  <MapPin className="size-5 text-muted-foreground" />
                  <CardTitle>{t.orders.shippingAddress}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 pt-4 text-sm text-muted-foreground">
                  {!address ? (
                    <p>{String(order.shippingAddress ?? "")}</p>
                  ) : (
                    <>
                      {address.name && (
                        <p className="font-medium text-foreground">{address.name}</p>
                      )}
                      <p>{address.street}</p>
                      <p>
                        {address.city}
                        {address.city && address.governorate ? "، " : ""}
                        {address.governorate}
                      </p>
                      {address.phone && (
                        <p dir="ltr" className="text-end tabular-nums rtl:text-right ltr:text-left">
                          {address.phone}
                        </p>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Review */}
              {isDelivered && (
                <Card>
                  <CardContent className="flex items-start gap-3 p-5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                      <Star className="size-5" />
                    </span>
                    <div className="min-w-0 space-y-3">
                      <p className="text-sm text-muted-foreground">
                        {isAr
                          ? "شارك تجربتك مع Montra في هذا الطلب"
                          : "Share your experience with Montra on this order"}
                      </p>
                      <Button variant="electric" size="sm" asChild>
                        <Link href={`/orders/${order.id}/review`}>{t.reviews.montraTitle}</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Help */}
              <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-border px-4 py-3 text-sm">
                <span className="text-muted-foreground">
                  {isAr ? "محتاج مساعدة في هذا الطلب؟" : "Need help with this order?"}
                </span>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/support">
                    <Headphones className="size-4" />
                    {isAr ? "الدعم" : "Support"}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

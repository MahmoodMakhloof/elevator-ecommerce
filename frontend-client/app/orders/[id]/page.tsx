"use client";

/**
 * One shop order (docs/DESIGN_PREMIUM.md, audit «Flows»): the hero is the
 * status as floors (placed → confirmed → shipped → delivered) on a navy band
 * with the order number and date; then one items card with aligned prices,
 * one totals block, and the rest (shipments, address, returns, invoice,
 * help) as rows that open sheets or pages. One primary per state:
 * pay (the payment cards), track (shipments sheet) or return. Cancel is a
 * quiet danger link.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Headphones, MapPin, PackageX, Receipt, RotateCcw, Star, Truck } from "lucide-react";
import { trackPaymentMilestones } from "@/lib/analytics/payment-milestones";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { productPath } from "@/lib/seo/site";
import { apiClient } from "@/lib/api/client";
import type { Order, SubOrder } from "@/lib/types";
import { OrderPaymentReceiptCard } from "@/components/orders/OrderPaymentReceiptCard";
import { WalletPayCard } from "@/components/orders/WalletPayCard";
import { orderPaymentLabel } from "@/lib/payments/payment-options";
import { useI18n } from "@/lib/i18n";
import { flowsDate, useFlows } from "@/lib/i18n/flows";
import { BackButton } from "@/components/v2/AppBar";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { Price } from "@/components/v2/Price";
import { Sheet } from "@/components/v2/Sheet";
import { StatusBadge, type StatusTone } from "@/components/v2/StatusBadge";
import { ErrorState, OfflineBanner, useOnReconnect } from "@/components/v2/StateView";
import { cn, humanizeEnum } from "@/lib/utils";
import { PayDeadline } from "@/components/v10/PayDeadline";
import { supportHref } from "@/lib/support-ref";

const CUR = "EGP";

const tone = (status: string): StatusTone => {
  switch ((status || "").toUpperCase()) {
    case "DELIVERED":
    case "COMPLETED":
    case "APPROVED":
    case "PAID":
      return "success";
    case "CANCELLED":
    case "REJECTED":
    case "FAILED":
    case "DELIVERY_FAILED":
      return "danger";
    case "PENDING":
    case "REQUESTED":
    case "UNDER_REVIEW":
      return "neutral";
    default:
      return "verified";
  }
};

// The customer payload strips the supplier (stripSupplierIdentity), so a
// sub-order is "unassigned" while it sits at PENDING/CONFIRMED; a
// rejected/cancelled one was superseded by a reassignment.
const isUnassigned = (s: string) => ["PENDING", "CONFIRMED"].includes((s || "").toUpperCase());
const isInactive = (s: string) => ["REJECTED", "CANCELLED"].includes((s || "").toUpperCase());

/** A shipment's fee follows its shipping invoice: PAID, CANCELLED, otherwise due at the door. */
const feeState = (so: SubOrder): "PAID" | "CANCELLED" | "DUE" => {
  const inv = so.invoices?.[0]?.status;
  if (inv === "PAID") return "PAID";
  if (inv === "CANCELLED" || (so.status || "").toUpperCase() === "CANCELLED") return "CANCELLED";
  return "DUE";
};

/** Index of the floor waiting now; 4 = delivered. */
function orderFloor(status: string): number {
  switch ((status || "").toUpperCase()) {
    case "PENDING":
      return 1;
    case "CONFIRMED":
    case "PROCESSING":
      return 2;
    case "SHIPPED":
    case "DELIVERY_FAILED":
      return 3;
    case "DELIVERED":
    case "COMPLETED":
      return 4;
    default:
      return 1;
  }
}

type SheetKey = "shipments" | "address" | "returns" | null;

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const f = useFlows();
  const o = f.order;
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [returns, setReturns] = useState<any[] | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [sheet, setSheet] = useState<SheetKey>(null);

  const loadOrder = useCallback(async () => {
    try {
      const data = await apiClient.getOrder(params.id);
      setOrder(data);
      setError(null);
      // The sale is reported when the money is confirmed, not at checkout.
      trackPaymentMilestones(data as any);
    } catch (err: any) {
      const status = err?.response?.status;
      // Not mine / gone: back to the list, as before.
      if (status === 403 || status === 404) {
        router.push("/orders");
        return;
      }
      setError(err?.response?.data?.message || null);
    }
  }, [params.id, router]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);
  useOnReconnect(useCallback(() => void loadOrder(), [loadOrder]));

  useEffect(() => {
    if (!order) return;
    let live = true;
    apiClient
      .getReturnsByOrder(order.id)
      .then((data: any) => live && setReturns(Array.isArray(data) ? data : []))
      .catch(() => live && setReturns([]));
    return () => {
      live = false;
    };
  }, [order]);

  if (error !== null && !order) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        <OfflineBanner className="mx-4 mt-4" />
        <ErrorState message={error || null} onRetry={() => void loadOrder()} />
      </div>
    );
  }
  if (!order) return <OrderSkeleton />;

  const ar = f.ar;
  const status = (order.status || "").toUpperCase();
  const items: any[] = (order as any).items ?? (order as any).orderItems ?? [];
  const rawSub = (order as any).subOrders || (order as any).sub_orders || (order as any).suborders || order.subOrders;
  const subOrders: SubOrder[] = Array.isArray(rawSub) ? rawSub : [];

  const itemsSubtotal = subOrders.reduce(
    (sum, so) => sum + (so.subOrderItems?.reduce((s, x) => (x.orderItem ? s + x.orderItem.price * x.orderItem.quantity : s), 0) || 0),
    0,
  );
  // The API total is products only (after loyalty); shipping is billed per
  // shipment on its own invoice and paid to the courier, so it is shown apart.
  const priced = subOrders.filter((so) => so.deliveryFee != null);
  const sumFees = (list: SubOrder[]) => list.reduce((s, so) => s + Number(so.deliveryFee), 0);
  const due = priced.filter((so) => feeState(so) === "DUE");
  const shippingDue = sumFees(due);
  const shippingPaid = sumFees(priced.filter((so) => feeState(so) === "PAID"));
  const loyaltyDiscount = order.loyaltyDiscount ?? 0;
  const grandTotal = Number(order.total);

  const numberById = new Map<string, number>();
  let counter = 0;
  for (const so of subOrders) {
    if (!isUnassigned(so.status) && !isInactive(so.status)) numberById.set(so.id, ++counter);
  }
  const live = subOrders.filter((so) => !isInactive(so.status));
  const shipments = live.length > 0 ? live : subOrders;

  const ref = (order as any).orderNumber ? String((order as any).orderNumber) : order.id.slice(-6).toUpperCase();
  const isCancelled = status === "CANCELLED";
  const isDelivered = status === "DELIVERED";
  const isFailed = status === "DELIVERY_FAILED";
  const canCancel = ["PENDING", "CONFIRMED"].includes(status);
  const needsPayment = order.depositStatus === "PENDING" || order.depositStatus === "RECEIPT_SUBMITTED";
  const inTransit = ["SHIPPED", "DELIVERY_FAILED"].includes(status) || shipments.some((s) => (s.status || "").toUpperCase() === "SHIPPED");
  const units = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
  const nameOf = (it: any): string => (ar ? it?.nameAr || it?.name : it?.name || it?.nameAr) || o.item;
  const address = typeof order.shippingAddress === "string" ? null : order.shippingAddress;
  const addressLine = address
    ? [address.street, [address.city, address.governorate].filter(Boolean).join(ar ? "، " : ", ")].filter(Boolean).join(ar ? "، " : ", ")
    : String(order.shippingAddress ?? "");
  const Chevron = ar ? ChevronLeft : ChevronRight;

  const handleCancel = async () => {
    if (!window.confirm(o.cancelConfirm)) return;
    setCancelling(true);
    try {
      await apiClient.cancelOrder(String(params.id));
      toast.success(o.cancelled);
      await loadOrder();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || o.cancelFailed);
    } finally {
      setCancelling(false);
    }
  };

  // One primary by state: pay → the payment cards carry it; in transit → track; delivered → return.
  const primary = needsPayment ? null : inTransit ? (
    <button
      type="button"
      onClick={() => setSheet("shipments")}
      className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover"
    >
      <Truck aria-hidden className="size-5" strokeWidth={1.75} />
      {o.trackShipment}
    </button>
  ) : isDelivered ? (
    <Link
      href={`/returns/new/${order.id}`}
      className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover"
    >
      <RotateCcw aria-hidden className="size-5" strokeWidth={1.75} />
      {o.requestReturn}
    </Link>
  ) : null;

  const feeText = (so: SubOrder) => {
    if (so.deliveryFee == null) {
      if (so.deliveryFeeEstimate != null)
        return (
          <span className="flex flex-wrap items-baseline justify-end gap-x-2">
            <Price amount={Number(so.deliveryFeeEstimate)} currency={CUR} size="sm" />
            <span className="text-[13px] text-muted-foreground">{o.feeEstimate}</span>
          </span>
        );
      return <span className="text-[13px] text-muted-foreground">{o.feeAwaiting}</span>;
    }
    const st = feeState(so);
    return (
      <span className="flex flex-wrap items-baseline justify-end gap-x-2">
        <Price amount={Number(so.deliveryFee)} currency={CUR} size="sm" className={st === "CANCELLED" ? "line-through" : undefined} />
        <span className="text-[13px] text-muted-foreground">{st === "PAID" ? o.shippingPaid : st === "CANCELLED" ? o.feeCancelled : o.shippingDue}</span>
      </span>
    );
  };

  const rows: Array<{ key: string; icon: ReactNode; title: string; sub: string; onClick?: () => void; href?: string }> = [
    {
      key: "shipments",
      icon: <Truck strokeWidth={1.75} />,
      title: o.shipments,
      sub: shipments.length ? o.shipmentsSub(shipments.length) : o.shipmentsPreparing,
      onClick: () => setSheet("shipments"),
    },
    { key: "address", icon: <MapPin strokeWidth={1.75} />, title: o.address, sub: addressLine, onClick: () => setSheet("address") },
    ...(isDelivered && returns && returns.length > 0
      ? [{ key: "returns", icon: <RotateCcw strokeWidth={1.75} />, title: o.returns, sub: o.returnsSub(returns.length), onClick: () => setSheet("returns") }]
      : []),
    { key: "invoice", icon: <Receipt strokeWidth={1.75} />, title: o.invoice, sub: o.invoiceSub, href: `/orders/${order.id}/invoice` },
    { key: "help", icon: <Headphones strokeWidth={1.75} />, title: o.help, sub: o.helpSub, href: supportHref("ORDER", order.id, `#${ref}`) },
  ];

  return (
    <div data-v2 className="min-h-[100dvh] bg-background pb-8 lg:min-h-0">
      {/* Hero: the floors on navy (≤ 1/3 of the screen). */}
      <header className="bg-ink text-white">
        <div className="mx-auto w-full max-w-6xl px-2 pb-6 pt-2 lg:px-8 lg:pb-8 lg:pt-6">
          <div className="flex min-h-[52px] items-center gap-1">
            <BackButton href="/orders" label={o.back} tone="ink" />
            <div className="flex min-w-0 flex-1 flex-col gap-1 pe-2">
              <h1 className="m-0 flex flex-wrap items-center gap-2 text-[22px] font-bold leading-[1.35]">
                <span dir="ltr" className="tabular">{o.title(ref)}</span>
                <StatusBadge tone={isCancelled || isFailed ? "danger" : isDelivered ? "success" : "signal-soft"}>
                  {o.status[status] ?? humanizeEnum(order.status)}
                </StatusBadge>
              </h1>
              <p className="m-0 text-[13px] text-on-ink-muted">
                {[order.createdAt ? o.placedOn(flowsDate(order.createdAt, ar)) : null, units ? o.units(units) : null].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          {!isCancelled && (
            <FloorIndicator
              current={orderFloor(status)}
              floors={o.floors}
              tone="dark"
              label={o.floorsLabel}
              className="mt-4 px-2 lg:max-w-xl lg:px-0"
            />
          )}
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 pt-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8 lg:px-8 lg:pt-8">
        <div className="flex min-w-0 flex-col gap-4">
          <OfflineBanner />
          {(isCancelled || isFailed) && (
            <p role="status" className="m-0 flex items-start gap-3 rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
              <PackageX aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
              {isCancelled ? o.cancelledNote : o.deliveryFailed}
            </p>
          )}

          {needsPayment && (
            <section aria-label={o.payTitle} className="flex flex-col gap-3">
              {order.depositStatus === "PENDING" && <PayDeadline dueAt={order.paymentDueAt} />}
              <WalletPayCard
                  due={Math.max(0, Number(order.depositAmount ?? 0) - Number(order.walletPaidAmount ?? 0))}
                  walletPaid={Number(order.walletPaidAmount ?? 0)}
                  underReview={order.depositStatus === "RECEIPT_SUBMITTED"}
                  pay={(key) => apiClient.payOrderFromWallet(order.id, undefined, key)}
                  onDone={loadOrder}
                />
              <OrderPaymentReceiptCard order={order} onDone={loadOrder} />
              <p className="m-0 text-center text-[13px] text-muted-foreground">{o.reassurance}</p>
            </section>
          )}

          {/* Items: one card, divider rows, prices on one vertical line. */}
          <section className="rounded-lg bg-card shadow-1">
            <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-4">
              <h2 className="m-0 text-base font-bold">{o.items}</h2>
              <span className="text-[13px] text-muted-foreground">{o.itemsCount(items.length)}</span>
            </div>
            {items.length === 0 ? (
              <p className="m-0 px-4 pb-4 text-sm text-muted-foreground">{o.noItems}</p>
            ) : (
              <ul className="divide-y divide-divider">
                {items.map((line, i) => {
                  const product = line.item || line.product;
                  const image = Array.isArray(product?.images) ? product.images[0] : null;
                  const name = nameOf(product);
                  const href = product?.id ? productPath(product) : null;
                  return (
                    <li key={line.id ?? i} className="flex items-center gap-3 px-4 py-3">
                      <span className={cn("relative size-14 shrink-0 overflow-hidden rounded-sm", image ? "bg-photo" : "bg-surface")}>
                        {image ? <Image src={image} alt="" fill sizes="56px" className="object-cover" /> : <ProductImagePlaceholder iconClassName="size-6" />}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        {href ? (
                          <Link href={href} className="focus-ring line-clamp-2 rounded-xs text-[15px] font-medium hover:text-action-text">
                            {name}
                          </Link>
                        ) : (
                          <p className="m-0 line-clamp-2 text-[15px] font-medium">{name}</p>
                        )}
                        <span className="flex items-baseline gap-1 text-[13px] text-muted-foreground">
                          <span dir="ltr" className="tabular">{line.quantity} ×</span>
                          <Price amount={line.price} currency={CUR} size="sm" className="font-normal text-muted-foreground" />
                        </span>
                      </div>
                      <Price amount={line.price * line.quantity} currency={CUR} size="sm" className="shrink-0" />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Everything else as rows. */}
          <nav className="rounded-lg bg-card shadow-1">
            <ul className="divide-y divide-divider">
              {rows.map((r) => {
                const inner = (
                  <>
                    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text [&_svg]:size-5">
                      {r.icon}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[15px] font-medium">{r.title}</span>
                      {r.sub ? <span className="truncate text-[13px] text-muted-foreground">{r.sub}</span> : null}
                    </span>
                    <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                  </>
                );
                const cls = "focus-ring flex min-h-16 w-full items-center gap-3 rounded-lg px-4 py-3 text-start transition-colors duration-200 hover:bg-muted";
                return (
                  <li key={r.key}>
                    {r.href ? (
                      <Link href={r.href} className={cls}>
                        {inner}
                      </Link>
                    ) : (
                      <button type="button" onClick={r.onClick} className={cls}>
                        {inner}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        {/* Totals + the one primary. */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--header-h,64px)+24px)]">
          <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1 lg:shadow-2">
            <dl className="m-0 flex flex-col gap-2 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">{o.subtotal}</dt>
                <dd className="m-0"><Price amount={itemsSubtotal} currency={CUR} size="sm" className="font-medium" /></dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">{o.shipping}</dt>
                <dd className="m-0 text-end">
                  {due.length ? (
                    <span className="flex flex-col items-end">
                      <Price amount={shippingDue} currency={CUR} size="sm" className="font-medium" />
                      <span className="text-[12px] text-muted-foreground">{o.shippingDue}</span>
                    </span>
                  ) : shippingPaid > 0 ? (
                    <span className="flex flex-col items-end">
                      <Price amount={shippingPaid} currency={CUR} size="sm" className="font-medium" />
                      <span className="text-[12px] text-muted-foreground">{o.shippingPaid}</span>
                    </span>
                  ) : (
                    <span className="text-[13px] text-muted-foreground">{o.shippingLater}</span>
                  )}
                </dd>
              </div>
              {due.length > 0 && shippingPaid > 0 && (
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">{o.shippingPaid}</dt>
                  <dd className="m-0"><Price amount={shippingPaid} currency={CUR} size="sm" className="font-medium" /></dd>
                </div>
              )}
              {loyaltyDiscount > 0 && (
                <div className="flex items-baseline justify-between gap-3 text-success">
                  <dt>{t.loyalty.loyaltyDiscountLabel || o.loyalty}</dt>
                  <dd className="m-0 flex items-baseline gap-0.5" dir="ltr">
                    <span aria-hidden>−</span>
                    <Price amount={loyaltyDiscount} currency={CUR} size="sm" className="font-medium text-success" />
                  </dd>
                </div>
              )}
            </dl>
            <div className="flex items-end justify-between gap-3 border-t border-divider pt-3">
              <span className="flex flex-col">
                <span className="text-[15px] font-medium">{o.total}</span>
                <span className="text-[12px] text-muted-foreground">{o.totalNote}</span>
              </span>
              <Price amount={grandTotal} currency={CUR} size="lg" />
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t border-divider pt-3 text-sm">
              <span className="text-muted-foreground">{o.payment}</span>
              <span className="text-end font-medium">
                {orderPaymentLabel(order, locale) ??
                  t.orders.paymentMethods[order.paymentMethod as keyof typeof t.orders.paymentMethods] ??
                  humanizeEnum(order.paymentMethod)}
              </span>
            </div>
          </section>

          {(primary || isDelivered || canCancel) && (
            <div
              className={cn(
                "flex flex-col gap-2",
                primary && "max-lg:sticky max-lg:bottom-0 max-lg:-mx-4 max-lg:bg-card max-lg:px-4 max-lg:pb-[max(16px,env(safe-area-inset-bottom))] max-lg:pt-3 max-lg:shadow-2",
              )}
            >
              {primary}
              {isDelivered && (
                <Link
                  href={`/orders/${order.id}/review`}
                  className="focus-ring flex min-h-11 items-center justify-center gap-2 rounded-md text-sm font-semibold text-action-text"
                >
                  <Star aria-hidden className="size-4" strokeWidth={1.75} />
                  {o.rate}
                </Link>
              )}
              {canCancel && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleCancel()}
                  className="focus-ring flex min-h-11 items-center justify-center rounded-md text-sm font-semibold text-destructive disabled:opacity-50"
                >
                  {cancelling ? o.cancelling : o.cancel}
                </button>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Shipments */}
      <Sheet open={sheet === "shipments"} onOpenChange={(v) => !v && setSheet(null)} title={o.shipments} closeLabel={f.common.close} wide>
        {shipments.length === 0 ? (
          <div className="flex flex-col gap-1 py-4 text-center">
            <p className="m-0 text-[15px] font-medium">{o.shipmentsPreparing}</p>
            <p className="m-0 text-sm text-muted-foreground">{o.shipmentsPreparingBody}</p>
          </div>
        ) : (
          <ul className="-mx-5 divide-y divide-divider">
            {shipments.map((so) => {
              const n = numberById.get(so.id);
              const title = isInactive(so.status) ? o.shipmentNotFulfilled : n ? o.shipmentN(n) : o.shipmentPreparing;
              const lines = (so.subOrderItems || [])
                .map((x: any) => {
                  const oi = x.orderItem;
                  if (!oi || typeof oi !== "object") return null;
                  return { key: x.id || x.orderItemId, name: nameOf(oi.item || oi), quantity: oi.quantity || 1 };
                })
                .filter(Boolean) as { key: string; name: string; quantity: number }[];
              const inv = so.invoices?.[0];
              return (
                <li key={so.id} className="flex flex-col gap-2 px-5 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="m-0 text-[15px] font-medium">{title}</p>
                    <StatusBadge tone={tone(so.status)}>{o.shipStatus[(so.status || "").toUpperCase()] ?? humanizeEnum(so.status)}</StatusBadge>
                  </div>
                  {lines.length > 0 && (
                    <ul className="m-0 flex flex-col gap-1 p-0 text-[13px] text-muted-foreground">
                      {lines.map((l) => (
                        <li key={l.key} className="flex justify-between gap-4">
                          <span className="min-w-0 truncate">{l.name}</span>
                          <span dir="ltr" className="shrink-0 tabular">× {l.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="text-muted-foreground">{o.shipmentFee}</span>
                    {feeText(so)}
                  </div>
                  {inv && (
                    <Link href={`/invoice/${inv.id}`} className="focus-ring flex min-h-11 items-center self-start rounded-xs text-[13px] font-semibold text-action-text">
                      {o.shippingInvoice}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>

      {/* Address */}
      <Sheet open={sheet === "address"} onOpenChange={(v) => !v && setSheet(null)} title={o.address} closeLabel={f.common.close}>
        <div className="flex flex-col gap-1 text-[15px]">
          {!address ? (
            <p className="m-0">{String(order.shippingAddress ?? "")}</p>
          ) : (
            <>
              {address.name && <p className="m-0 font-medium">{address.name}</p>}
              {address.street && <p className="m-0 text-muted-foreground">{address.street}</p>}
              <p className="m-0 text-muted-foreground">{[address.city, address.governorate].filter(Boolean).join(ar ? "، " : ", ")}</p>
              {address.phone && (
                <p dir="ltr" className="m-0 text-start tabular text-muted-foreground rtl:text-right">
                  {address.phone}
                </p>
              )}
            </>
          )}
        </div>
      </Sheet>

      {/* Returns */}
      <Sheet open={sheet === "returns"} onOpenChange={(v) => !v && setSheet(null)} title={o.returns} description={o.returnsHint} closeLabel={f.common.close} wide>
        <ul className="-mx-5 divide-y divide-divider">
          {(returns ?? []).map((r) => {
            const st = r.aggregateStatus || r.status;
            return (
              <li key={r.id}>
                <Link href={`/returns/${r.id}`} className="focus-ring flex min-h-16 items-center gap-3 px-5 py-3 transition-colors duration-200 hover:bg-muted">
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="text-[15px] font-medium tabular">{r.returnNumber}</span>
                      <StatusBadge tone={tone(st)}>{o.returnStatus[st] ?? humanizeEnum(st)}</StatusBadge>
                      {r.splitCount > 1 && <StatusBadge tone="neutral">{o.subRequests(r.splitCount)}</StatusBadge>}
                    </span>
                    <span className="text-[13px] text-muted-foreground">{o.returnRequested(flowsDate(r.requestedAt, ar))}</span>
                    {r.reason && <span className="line-clamp-1 text-[13px] text-muted-foreground">{r.reason}</span>}
                  </span>
                  <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                </Link>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </div>
  );
}

/** The page's shape while it loads (ق١٢): navy band with floors, items, rows, totals. */
function OrderSkeleton() {
  return (
    <div aria-busy className="min-h-[100dvh] bg-background lg:min-h-0">
      <div className="bg-ink">
        <div className="mx-auto max-w-6xl px-4 pb-6 pt-4 lg:px-8 lg:pb-8 lg:pt-6">
          <div className="h-[52px]" />
          <div className="mt-4 flex max-w-xl justify-between px-2">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="size-[30px] rounded-full bg-ink-2" />
            ))}
          </div>
        </div>
      </div>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 lg:px-8 lg:pt-8">
        <div className="flex flex-col gap-4">
          <div className="skeleton h-56 rounded-lg" />
          <div className="skeleton h-48 rounded-lg" />
        </div>
        <div className="skeleton h-64 rounded-lg" />
      </div>
    </div>
  );
}

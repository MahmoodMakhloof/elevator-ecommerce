"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  History,
  MapPin,
  Package,
  PackageX,
  Phone,
  Printer,
  Truck,
  User,
  Wallet,
  X,
} from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { useV10 } from "@/lib/i18n/v10";
import {
  DateText,
  EmptyState,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  Section,
  StatusBadge,
  useConfirm,
  type ResponsiveColumn,
} from "@/components/portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { interpolate, useI18n, type Messages } from "@/lib/i18n";
import {
  DELIVERY_FAILURE_REASONS,
  SHIPPING_CLASSES,
  formatShippingAddress,
  getDeliveryFailure,
  getOrderProgress,
  getPrimaryAction,
  hasBalanceDueAtDoor,
  isShippingOverdue,
  lineTotal,
  localizedItemName,
  orderItemImageUrl,
  shortOrderRef,
  type StepState,
} from "@/lib/orders";
import { printHtmlDocument } from "@/lib/print";
import type {
  DeliveryFailureReason,
  ShippingClass,
  TraderSubOrder,
  TraderSubOrderItem,
} from "@/lib/types";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

type OrdersT = Messages["orders"];

export default function OrderDetailPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <OrderDetail />
    </RoleGate>
  );
}

function OrderDetail() {
  const { t } = useI18n();
  const v10 = useV10();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";

  const [order, setOrder] = React.useState<TraderSubOrder | null>(null);
  const [loadError, setLoadError] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  const [now, setNow] = React.useState(() => new Date());

  const [shipOpen, setShipOpen] = React.useState(false);
  const [repickOpen, setRepickOpen] = React.useState(false);
  const [failureOpen, setFailureOpen] = React.useState(false);
  const [delivering, setDelivering] = React.useState(false);
  const { confirm, confirmDialog } = useConfirm();

  const load = React.useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      setOrder(await apiClient.getSubOrder(id));
      setNow(new Date());
    } catch (err) {
      setLoadError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    void load();
  }, [load]);

  /** 409 = someone (platform, another tab) moved the order first. */
  const handleConflict = React.useCallback(
    (err: unknown): boolean => {
      if (getErrorStatus(err) !== 409) return false;
      toast.error(t.orders.changedMeanwhile);
      setShipOpen(false);
      setFailureOpen(false);
      void load();
      return true;
    },
    [load, t],
  );

  const markDelivered = async () => {
    if (!order) return;
    const collect = order.supplierView?.amountToCollectFromCustomer ?? 0;
    const { confirmed } = await confirm({
      title: t.orders.deliverConfirmTitle,
      description: (
        <>
          {t.orders.deliverConfirmDescription}
          {collect > 0 ? (
            <span className="mt-2 block font-medium text-foreground">
              <CollectReminder amount={collect} template={t.orders.deliverConfirmCollect} />
            </span>
          ) : null}
        </>
      ),
      confirmLabel: t.orders.confirmDeliver,
    });
    if (!confirmed) return;
    setDelivering(true);
    try {
      await apiClient.updateSubOrderStatus(order.id, "DELIVERED");
      toast.success(t.orders.delivered);
      await load();
    } catch (err) {
      if (!handleConflict(err)) toast.error(getErrorMessage(err, t));
    } finally {
      setDelivering(false);
    }
  };

  // «تعذّر التوفير»: the assigned supplier hands the order back with a reason (re-sourced by Montra).
  const cannotSource = async () => {
    if (!order) return;
    const { confirmed, reason } = await confirm({
      title: v10.cannotSource.title,
      description: v10.cannotSource.body,
      confirmLabel: v10.cannotSource.confirm,
      tone: "destructive",
      reasonRequired: true,
      reasonLabel: v10.cannotSource.reason,
      reasonPlaceholder: v10.cannotSource.placeholder,
    });
    if (!confirmed || !reason?.trim()) return;
    try {
      await apiClient.cannotSourceSubOrder(order.id, reason.trim().slice(0, 500));
      toast.success(v10.cannotSource.done);
      router.push("/dashboard/orders");
    } catch (err) {
      if (!handleConflict(err)) toast.error(getErrorMessage(err, t));
    }
  };

  if (loading && !order) return <LoadingState variant="detail" />;

  if (loadError && !order) {
    const status = getErrorStatus(loadError);
    if (status === 404 || status === 403 || status === 400) {
      return (
        <EmptyState
          icon={<Package />}
          title={t.orders.notFoundTitle}
          description={t.orders.notFoundDescription}
          action={
            <Button asChild variant="outline">
              <Link href="/dashboard/orders">{t.orders.backToOrders}</Link>
            </Button>
          }
        />
      );
    }
    return <ErrorState error={loadError} description={t.orders.orderLoadError} onRetry={() => void load()} />;
  }

  if (!order) return null;

  const action = getPrimaryAction(order.status);
  const orderNumber = order.order?.orderNumber ?? order.orderId.slice(0, 8);

  // What happens after «تم التسليم»: prepaid orders credit the supplier's balance; when cash is
  // still collected at the door the delivery is recorded and the account reconciled.
  const deliverHint =
    action === "deliver"
      ? order.supplierView?.customerPaidPlatform && !hasBalanceDueAtDoor(order)
        ? t.orders.deliverHintPaid
        : t.orders.deliverHintCash
      : null;

  const primaryButtons = (fullWidth: boolean) =>
    action === "ship" ? (
      <Button variant="electric" size={fullWidth ? "lg" : "default"} className={cn(fullWidth && "flex-1")} onClick={() => setShipOpen(true)}>
        <Truck aria-hidden="true" />
        {t.orders.shipAction}
      </Button>
    ) : action === "deliver" ? (
      <>
        <Button
          variant="outline"
          size={fullWidth ? "lg" : "default"}
          className={cn(fullWidth && "flex-1 px-3")}
          onClick={() => setFailureOpen(true)}
          disabled={delivering}
        >
          <AlertTriangle aria-hidden="true" />
          {t.orders.deliveryFailedAction}
        </Button>
        <Button
          variant="electric"
          size={fullWidth ? "lg" : "default"}
          className={cn(fullWidth && "flex-1 px-3")}
          onClick={() => void markDelivered()}
          disabled={delivering}
        >
          {delivering ? <ButtonLoading /> : <CheckCircle2 aria-hidden="true" />}
          {t.orders.deliverAction}
        </Button>
      </>
    ) : null;

  return (
    <div className="flex flex-col">
      <PageHeader
        backHref="/dashboard/orders"
        backLabel={t.orders.backToOrders}
        title={
          <>
            {t.orders.order}{" "}
            <bdi dir="ltr" className="numeric">
              {shortOrderRef(orderNumber)}
            </bdi>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(orderNumber).then(
                  () => toast.success(t.common.copied),
                  () => undefined,
                );
              }}
              aria-label={`${t.common.copy} ${t.orders.orderNumber}`}
              className="ms-2 inline-flex size-8 items-center justify-center rounded-md align-middle text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Copy className="size-4" aria-hidden="true" />
            </button>
          </>
        }
        meta={<StatusBadge kind="subOrder" status={order.status} />}
        description={<DateText value={order.order?.createdAt ?? order.createdAt} withTime />}
        actions={action ? <div className="hidden items-center gap-2 md:flex">{primaryButtons(false)}</div> : undefined}
      />

      <div className="flex flex-col gap-4 md:gap-6">
        <StatusGuidance order={order} now={now} t={t.orders} />
        {deliverHint ? <p className="hidden text-sm text-muted-foreground md:block">{deliverHint}</p> : null}
        <OrderStepper order={order} t={t.orders} />
        {order.assignmentReason ? (
          <p className="text-sm text-muted-foreground">{t.orders.assignmentReason[order.assignmentReason]}</p>
        ) : null}

        <div className="grid gap-4 md:gap-6 lg:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-4 md:gap-6 lg:col-span-2">
            <ItemsSection order={order} />
            <CustomerSection order={order} onRepick={() => setRepickOpen(true)} />
          </div>
          <div className="flex min-w-0 flex-col gap-4 md:gap-6">
            <MoneySection order={order} />
            <TimelineSection order={order} />
            <DocumentsSection order={order} />
            {order.status === "ASSIGNED" ? (
              <button
                type="button"
                data-testid="cannot-source"
                onClick={() => void cannotSource()}
                className="flex min-h-11 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold text-destructive hover:bg-destructive-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <PackageX aria-hidden="true" className="size-4" />
                {v10.cannotSource.action}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Phones: keep the next step within thumb reach. */}
      {action ? (
        <>
          <div className={cn("md:hidden", deliverHint ? "h-32" : "h-24")} aria-hidden="true" />
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/85 md:hidden">
            {deliverHint ? <p className="mb-2 text-center text-xs text-muted-foreground">{deliverHint}</p> : null}
            <div className="flex items-center gap-2">{primaryButtons(true)}</div>
          </div>
        </>
      ) : null}

      <ShipDialog
        open={shipOpen}
        onOpenChange={setShipOpen}
        order={order}
        onDone={load}
        onConflict={handleConflict}
      />
      <ShipDialog
        open={repickOpen}
        onOpenChange={setRepickOpen}
        order={order}
        onDone={load}
        onConflict={handleConflict}
        mode="repick"
      />
      <DeliveryFailedDialog
        open={failureOpen}
        onOpenChange={setFailureOpen}
        order={order}
        onDone={load}
        onConflict={handleConflict}
      />
      {confirmDialog}
    </div>
  );
}

function CollectReminder({ amount, template }: { amount: number; template: string }) {
  const [before, after = ""] = template.split("{amount}");
  return (
    <>
      {before}
      <Money amount={amount} />
      {after}
    </>
  );
}

// ---------------------------------------------------------------------------
// Status guidance + stepper
// ---------------------------------------------------------------------------

function Callout({
  tone,
  icon,
  title,
  children,
}: {
  tone: "info" | "warning" | "danger" | "success" | "neutral";
  icon: React.ReactNode;
  title: React.ReactNode;
  children?: React.ReactNode;
}) {
  const toneClasses = {
    info: "border-info/25 bg-info-soft text-info",
    warning: "border-warning/30 bg-warning-soft text-warning",
    danger: "border-destructive/25 bg-destructive-soft text-destructive",
    success: "border-success/25 bg-success-soft text-success",
    neutral: "border-border bg-muted text-muted-foreground",
  }[tone];
  return (
    <div role="status" className={cn("flex items-start gap-3 rounded-md border px-4 py-3", toneClasses)}>
      <span className="mt-0.5 shrink-0 [&_svg]:size-5" aria-hidden="true">
        {icon}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-semibold leading-relaxed">{title}</p>
        {children ? <div className="text-sm leading-relaxed text-foreground/80">{children}</div> : null}
      </div>
    </div>
  );
}

function StatusGuidance({ order, now, t }: { order: TraderSubOrder; now: Date; t: OrdersT }) {
  const { branch } = getOrderProgress(order.status);
  const action = getPrimaryAction(order.status);

  if (action === "ship") {
    if (isShippingOverdue(order, now)) {
      return <Callout tone="warning" icon={<Clock />} title={t.lateShipping}>{t.guidance.shipLate}</Callout>;
    }
    return (
      <Callout tone="info" icon={<Truck />} title={t.nextStep}>
        {order.reScheduledAt ? t.guidance.shipRescheduled : t.guidance.ship}
      </Callout>
    );
  }
  if (action === "deliver") {
    return <Callout tone="info" icon={<Truck />} title={t.nextStep}>{t.guidance.deliver}</Callout>;
  }
  if (branch === "deliveryFailed" || branch === "rescheduled") {
    return (
      <Callout tone="warning" icon={<Clock />} title={t.guidance.waitingPlatform}>
        {t.guidance.waitingPlatformHint}
      </Callout>
    );
  }
  if (branch === "cancelled") {
    return (
      <Callout tone="neutral" icon={<Ban />} title={t.guidance.cancelled}>
        {order.cancellationReason ? <CancellationReason order={order} t={t} /> : null}
      </Callout>
    );
  }
  if (branch === "rejected") {
    return (
      <Callout tone="danger" icon={<X />} title={t.guidance.rejected}>
        {order.cancellationReason ? <CancellationReason order={order} t={t} /> : null}
      </Callout>
    );
  }
  if (order.status === "DELIVERED" || order.status === "CASH_RECEIVED") {
    return <Callout tone="success" icon={<CheckCircle2 />} title={t.guidance.delivered} />;
  }
  return null;
}

/** Localized failure reason when we have one; the stored text otherwise. */
function CancellationReason({ order, t }: { order: TraderSubOrder; t: OrdersT }) {
  const failure = getDeliveryFailure(order.deliveryFailureReason);
  if (failure) return <FailureReasonText failure={failure} t={t} />;
  return (
    <span>
      {t.cancellationReason}: <span dir="auto">{order.cancellationReason}</span>
    </span>
  );
}

function FailureReasonText({
  failure,
  t,
}: {
  failure: NonNullable<ReturnType<typeof getDeliveryFailure>>;
  t: OrdersT;
}) {
  const label = (t.failureReasons as Record<string, string>)[failure.reason] ?? failure.reason;
  return (
    <span className="flex flex-col gap-0.5">
      <span>{interpolate(t.failureReasonLabel, { reason: label })}</span>
      {failure.notes ? (
        <span dir="auto" className="whitespace-pre-wrap text-muted-foreground">
          {failure.notes}
        </span>
      ) : null}
    </span>
  );
}

function OrderStepper({ order, t }: { order: TraderSubOrder; t: OrdersT }) {
  const progress = getOrderProgress(order.status);
  const { branch } = progress;
  const ended = branch === "cancelled" || branch === "rejected";
  const endedLabel = branch === "rejected" ? t.steps.rejected : t.steps.cancelled;
  // A cancel after shipping (e.g. second failed delivery) ends on the last step.
  const endedLate = ended && Boolean(order.shippedAt);
  const steps: StepState[] = endedLate ? ["done", "done", "failed"] : progress.steps;

  const labels = [
    ended && !endedLate ? endedLabel : t.steps.assigned,
    t.steps.shipped,
    endedLate ? endedLabel : branch ? t.steps.deliveryFailed : t.steps.delivered,
  ];
  const dates = [
    ended && !endedLate ? order.updatedAt : order.assignedAt,
    order.shippedAt,
    endedLate ? order.updatedAt : branch ? order.deliveryFailedAt : order.deliveredAt,
  ];
  const currentIndex = steps.findIndex((s) => s === "current" || s === "failed");

  return (
    <Section aria-label={t.progress}>
      <ol className="flex items-start">
        {steps.map((state, index) => (
          <li key={index} className={cn("flex min-w-0 items-start", index < steps.length - 1 && "flex-1")}>
            <div
              className="flex w-20 shrink-0 flex-col items-center gap-2 text-center sm:w-28"
              aria-current={index === currentIndex ? "step" : undefined}
            >
              <StepDot state={state} index={index} />
              <span
                className={cn(
                  "text-xs font-medium leading-snug sm:text-sm",
                  state === "upcoming" ? "text-muted-foreground" : state === "failed" ? "text-destructive" : "text-foreground",
                )}
              >
                {labels[index]}
              </span>
              {state !== "upcoming" && dates[index] ? (
                <DateText value={dates[index]} className="text-[11px] text-muted-foreground sm:text-xs" />
              ) : null}
            </div>
            {index < steps.length - 1 ? (
              <div
                aria-hidden="true"
                className={cn(
                  "mt-4 h-0.5 flex-1 rounded-full",
                  steps[index + 1] !== "upcoming" && state === "done" ? "bg-primary" : "bg-border",
                )}
              />
            ) : null}
          </li>
        ))}
      </ol>
    </Section>
  );
}

function StepDot({ state, index }: { state: StepState; index: number }) {
  const { locale } = useI18n();
  return (
    <span
      className={cn(
        "flex size-8 items-center justify-center rounded-full border-2 text-sm font-semibold",
        state === "done" && "border-primary bg-primary text-primary-foreground",
        state === "current" && "border-primary bg-accent text-accent-foreground ring-4 ring-primary/15",
        state === "failed" && "border-destructive bg-destructive-soft text-destructive",
        state === "upcoming" && "border-border bg-card text-muted-foreground",
      )}
    >
      {state === "done" ? (
        <Check className="size-4" aria-hidden="true" />
      ) : state === "failed" ? (
        <X className="size-4" aria-hidden="true" />
      ) : (
        <span className="numeric">{formatNumber(index + 1, locale)}</span>
      )}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

function ItemThumb({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = React.useState(false);
  if (!src || failed) {
    return (
      <span className="flex size-11 shrink-0 items-center justify-center rounded border border-border bg-muted text-muted-foreground" aria-hidden="true">
        <Package className="size-5" />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- uploads come from the API host; next/image adds nothing with unoptimized images
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-11 shrink-0 rounded border border-border bg-photo object-contain"
    />
  );
}

function ItemsSection({ order }: { order: TraderSubOrder }) {
  const { t, locale } = useI18n();
  const items = order.subOrderItems ?? [];

  const columns: ResponsiveColumn<TraderSubOrderItem>[] = [
    {
      key: "item",
      header: t.orders.item,
      mobile: "title",
      cell: (row) => {
        const name = localizedItemName(row.orderItem?.item, locale) || t.common.notAvailable;
        return (
          <span className="flex min-w-0 items-center gap-3">
            <ItemThumb src={orderItemImageUrl(row.orderItem?.item?.image)} alt={name} />
            <span className="line-clamp-2 whitespace-normal font-medium">{name}</span>
          </span>
        );
      },
    },
    {
      key: "qty",
      header: t.orders.quantity,
      className: "text-center",
      cell: (row) => (
        <span className="numeric">{formatNumber(row.orderItem?.quantity ?? 0, locale)}</span>
      ),
    },
    {
      key: "unit",
      header: t.orders.yourUnitPrice,
      className: "text-end",
      cell: (row) => (
        <span className="flex flex-col items-end">
          <Money amount={row.orderItem?.unitSupplierPrice ?? row.orderItem?.internalSupplierPrice} />
          {row.orderItem?.priceLocked ? <span className="text-xs text-muted-foreground">{t.orders.agreedPrice}</span> : null}
        </span>
      ),
    },
    {
      key: "total",
      header: t.orders.lineTotal,
      className: "text-end",
      cell: (row) => (
        <Money
          className="font-semibold"
          amount={lineTotal(row.orderItem?.unitSupplierPrice ?? row.orderItem?.internalSupplierPrice, row.orderItem?.quantity)}
        />
      ),
    },
  ];

  return (
    <Section
      title={t.orders.itemsSection}
      icon={<Package />}
      description={interpolate(t.orders.itemsCount, { n: formatNumber(items.length, locale) })}
    >
      <ResponsiveTable
        data={items}
        columns={columns}
        getRowKey={(row) => row.id}
        empty={<EmptyState compact icon={<Package />} title={t.orders.noItems} />}
      />
    </Section>
  );
}

function CustomerSection({ order, onRepick }: { order: TraderSubOrder; onRepick: () => void }) {
  const { t, locale } = useI18n();
  const customer = order.order?.user;
  const address = formatShippingAddress(order.order?.shippingAddress, locale === "ar" ? "، " : ", ", locale);
  const showRecipient =
    address?.recipientName && address.recipientName.trim() !== (customer?.name ?? "").trim();
  const showRecipientPhone = address?.recipientPhone && address.recipientPhone !== customer?.phone;

  return (
    <Section title={t.orders.customerSection} icon={<User />}>
      <InfoList>
        <InfoRow
          label={t.orders.orderNumber}
          value={order.order?.orderNumber ?? order.orderId.slice(0, 8)}
          ltr
          copyable
        />
        <InfoRow label={t.orders.customerName} value={customer?.name} />
        <InfoRow
          label={t.orders.phone}
          icon={<Phone />}
          value={customer?.phone ? <PhoneLink phone={customer.phone} label={t.orders.callCustomer} /> : null}
        />
        {showRecipient ? <InfoRow label={t.orders.recipient} value={address?.recipientName} /> : null}
        {showRecipientPhone ? (
          <InfoRow
            label={t.orders.recipientPhone}
            icon={<Phone />}
            value={<PhoneLink phone={address!.recipientPhone!} label={t.orders.callCustomer} />}
          />
        ) : null}
        <InfoRow
          label={t.orders.deliveryAddress}
          icon={<MapPin />}
          stacked
          value={
            address?.line ? (
              <span className="flex flex-col gap-1.5">
                <span className="whitespace-pre-wrap leading-relaxed">{address.line}</span>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.line)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <MapPin className="size-3.5" aria-hidden="true" />
                  {t.orders.openInMaps}
                </a>
              </span>
            ) : null
          }
        />
        {order.order?.notes ? (
          <InfoRow
            label={t.orders.customerNotes}
            stacked
            value={
              <span dir="auto" className="whitespace-pre-wrap font-normal leading-relaxed">
                {order.order.notes}
              </span>
            }
          />
        ) : null}
        <InfoRow
          label={t.orders.paymentMethod}
          value={
            order.order?.paymentMethod ? (
              order.order.paymentMethod === "BANK_TRANSFER" && hasBalanceDueAtDoor(order) ? (
                <Badge variant="warning">{t.orders.paymentMethodBalanceDue}</Badge>
              ) : (
                <StatusBadge kind="paymentMethod" status={order.order.paymentMethod} />
              )
            ) : null
          }
        />
        {order.shippingClass ? (
          <InfoRow
            label={t.orders.shipmentSizeLabel}
            value={
              <span className="flex flex-wrap items-center gap-2">
                <span>{t.orders.shippingClasses[order.shippingClass] ?? order.shippingClass}</span>
                {order.status === "SHIPPED" || order.status === "DELIVERY_FAILED" ? (
                  <Button type="button" variant="outline" size="sm" onClick={onRepick}>
                    {t.orders.changeShipmentSize}
                  </Button>
                ) : null}
              </span>
            }
          />
        ) : null}
      </InfoList>
    </Section>
  );
}

function PhoneLink({ phone, label }: { phone: string; label: string }) {
  return (
    <a
      href={`tel:${phone.replace(/[^\d+]/g, "")}`}
      aria-label={`${label}: ${phone}`}
      className="rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <bdi dir="ltr" className="numeric">
        {phone}
      </bdi>
    </a>
  );
}

function MoneySection({ order }: { order: TraderSubOrder }) {
  const { t, locale } = useI18n();
  const view = order.supplierView ?? { amountOwedToSupplier: 0, amountToCollectFromCustomer: 0, customerPaidPlatform: false, deliveryFee: 0 };
  const collect = view.amountToCollectFromCustomer ?? 0;

  return (
    <Section title={t.orders.moneySection} icon={<Wallet />}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{t.orders.owedToYou}</span>
          <Money amount={view.amountOwedToSupplier} className="text-2xl font-bold tracking-tight text-foreground" />
          <span className="text-xs leading-relaxed text-muted-foreground">{t.orders.owedToYouHint}</span>
        </div>

        <div className="flex flex-col gap-1 border-t border-border pt-4">
          <span className="text-sm text-muted-foreground">{t.orders.collectOnDelivery}</span>
          {collect > 0 ? (
            <Money amount={collect} className="text-xl font-bold tracking-tight text-warning" />
          ) : (
            <span className="text-sm font-medium text-success">{t.orders.nothingToCollect}</span>
          )}
          {collect > 0 && (view.deliveryFee ?? 0) > 0 ? (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{t.orders.collectBreakdown}</span>
              <span className="tabular-nums">
                <bdi>{formatCurrency(collect - (view.deliveryFee ?? 0), locale)}</bdi> +{" "}
                <bdi>{formatCurrency(view.deliveryFee ?? 0, locale)}</bdi>
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </Section>
  );
}

function TimelineSection({ order }: { order: TraderSubOrder }) {
  const { t } = useI18n();
  const failure = getDeliveryFailure(order.deliveryFailureReason);

  const events: { key: string; label: string; at: string | null | undefined; tone?: "danger" | "warning"; detail?: React.ReactNode }[] = [
    { key: "created", label: t.orders.timeline.created, at: order.order?.createdAt ?? order.createdAt },
    { key: "assigned", label: t.orders.timeline.assigned, at: order.assignedAt },
    { key: "accepted", label: t.orders.timeline.accepted, at: order.acceptedAt },
    { key: "shipped", label: t.orders.timeline.shipped, at: order.shippedAt },
    {
      key: "failed",
      label: t.orders.timeline.deliveryFailed,
      at: order.deliveryFailedAt,
      tone: "danger",
      detail: failure ? <FailureReasonText failure={failure} t={t.orders} /> : null,
    },
    { key: "rescheduled", label: t.orders.timeline.rescheduled, at: order.reScheduledAt, tone: "warning" },
    { key: "delivered", label: t.orders.timeline.delivered, at: order.deliveredAt },
  ];

  const visible = events
    .filter((e) => e.at)
    .sort((a, b) => new Date(a.at as string).getTime() - new Date(b.at as string).getTime());

  if (order.status === "CANCELLED" || order.status === "REJECTED") {
    visible.push({
      key: "cancelled",
      label: order.status === "REJECTED" ? t.orders.steps.rejected : t.orders.timeline.cancelled,
      at: order.updatedAt,
      tone: "danger",
      detail: order.cancellationReason && !failure ? (
        <span>
          {t.orders.cancellationReason}: <span dir="auto">{order.cancellationReason}</span>
        </span>
      ) : null,
    });
  }

  return (
    <Section title={t.orders.timelineSection} icon={<History />}>
      <ol className="flex flex-col">
        {visible.map((event, index) => (
          <li key={event.key} className="relative flex gap-3 pb-4 last:pb-0">
            {index < visible.length - 1 ? (
              <span className="absolute start-[5px] top-4 h-[calc(100%-0.5rem)] w-px bg-border" aria-hidden="true" />
            ) : null}
            <span
              className={cn(
                "relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 bg-card",
                event.tone === "danger" ? "border-destructive" : event.tone === "warning" ? "border-warning" : "border-primary",
              )}
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-col gap-0.5 text-sm">
              <span className={cn("font-medium", event.tone === "danger" ? "text-destructive" : "text-foreground")}>
                {event.label}
              </span>
              <DateText value={event.at} withTime className="text-xs text-muted-foreground" />
              {event.detail ? <div className="mt-1 text-sm text-foreground/80">{event.detail}</div> : null}
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function DocumentsSection({ order }: { order: TraderSubOrder }) {
  const { t } = useI18n();
  const [busy, setBusy] = React.useState<"note" | "details" | null>(null);
  const canPrintDeliveryNote = order.status !== "CANCELLED" && order.status !== "REJECTED";

  const printDoc = async (kind: "note" | "details") => {
    setBusy(kind);
    try {
      let html: string | undefined;
      if (kind === "note") {
        const res = await apiClient.generateSubOrderDeliveryNote(order.id);
        html = res?.html || (await apiClient.getSubOrderDeliveryNoteHTML(order.id));
      } else {
        html = await apiClient.getSubOrderDetailsHTML(order.id);
      }
      if (!html || typeof html !== "string") {
        toast.error(t.orders.documentLoadFailed);
        return;
      }
      const opened = await printHtmlDocument(html);
      if (!opened) toast.error(t.orders.printFailed);
    } catch (err) {
      toast.error(getErrorMessage(err, t, t.orders.documentLoadFailed));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section title={t.orders.documentsSection} icon={<FileText />} description={t.orders.documentsHint}>
      <div className="flex flex-col gap-2">
        {canPrintDeliveryNote ? (
          <Button variant="outline" className="justify-start" onClick={() => void printDoc("note")} disabled={busy !== null}>
            {busy === "note" ? <ButtonLoading /> : <Printer aria-hidden="true" />}
            {t.orders.printDeliveryNote}
          </Button>
        ) : null}
        <Button variant="outline" className="justify-start" onClick={() => void printDoc("details")} disabled={busy !== null}>
          {busy === "details" ? <ButtonLoading /> : <Printer aria-hidden="true" />}
          {t.orders.printOrderDetails}
        </Button>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

interface ActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: TraderSubOrder;
  onDone: () => Promise<void> | void;
  /** Returns true when it handled a 409 (closes, toasts, reloads). */
  onConflict: (err: unknown) => boolean;
}

function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded border border-destructive/30 bg-destructive-soft px-3 py-2.5 text-sm text-destructive"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

function ShipDialog({
  open,
  onOpenChange,
  order,
  onDone,
  onConflict,
  mode = "ship",
}: ActionDialogProps & { mode?: "ship" | "repick" }) {
  const { t, locale } = useI18n();
  const [quotes, setQuotes] = React.useState<Record<string, number> | null>(null);
  const [quotesFailed, setQuotesFailed] = React.useState(false);
  const [size, setSize] = React.useState<ShippingClass | null>(null);
  const [touched, setTouched] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const groupId = React.useId();

  React.useEffect(() => {
    if (open) {
      setSize(order.shippingClass ?? null);
      setTouched(false);
      setPending(false);
      setError(null);
    }
  }, [open, order.shippingClass]);

  React.useEffect(() => {
    if (!open) return;
    let alive = true;
    setQuotes(null);
    setQuotesFailed(false);
    apiClient
      .getShippingQuotes(order.id)
      .then((q) => {
        if (!alive) return;
        setQuotes(Object.fromEntries(q.quotes.map((x) => [x.shippingClass, x.cost])));
        setSize((cur) => cur ?? q.suggestedClass);
      })
      .catch(() => {
        if (alive) {
          setQuotes(null);
          setQuotesFailed(true);
        }
      });
    return () => {
      alive = false;
    };
  }, [open, order.id]);

  const submit = async () => {
    setTouched(true);
    if (!size) return;
    setPending(true);
    setError(null);
    try {
      if (mode === "repick") {
        await apiClient.repickDeliveryFee(order.id, size);
        toast.success(t.orders.shipmentSizeUpdated);
      } else {
        await apiClient.updateSubOrderStatus(order.id, "SHIPPED", size);
        toast.success(t.orders.shipped);
      }
      onOpenChange(false);
      await onDone();
    } catch (err) {
      if (!onConflict(err)) setError(getErrorMessage(err, t));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{mode === "repick" ? t.orders.repickTitle : t.orders.shipDialogTitle}</DialogTitle>
          <DialogDescription>{mode === "repick" ? t.orders.repickDescription : t.orders.shipDialogDescription}</DialogDescription>
        </DialogHeader>

        <fieldset className="flex flex-col gap-2" disabled={pending}>
          <legend id={groupId} className="mb-2 text-sm font-medium text-foreground">
            {t.orders.shipmentSize}
          </legend>
          <div role="radiogroup" aria-labelledby={groupId} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SHIPPING_CLASSES.map((value) => {
              const selected = size === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setSize(value)}
                  className={cn(
                    "flex min-h-12 items-center justify-between gap-3 rounded border px-3.5 py-2.5 text-start text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                    selected
                      ? "border-primary bg-accent text-accent-foreground"
                      : "border-border bg-card text-foreground hover:border-border-strong hover:bg-surface",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Package className="size-4 text-muted-foreground" aria-hidden="true" />
                    {t.orders.shippingClasses[value]}
                  </span>
                  <span className="ms-auto text-xs font-semibold tabular-nums text-muted-foreground">
                    <bdi>{quotes?.[value] != null ? formatCurrency(quotes[value], locale) : quotesFailed ? "—" : "…"}</bdi>
                  </span>
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-full border",
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-border-strong",
                    )}
                    aria-hidden="true"
                  >
                    {selected ? <Check className="size-3" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">{t.orders.shippingFeeHint}</p>
          {touched && !size ? (
            <p className="text-xs font-medium text-destructive">{t.orders.shipmentSizeRequired}</p>
          ) : null}
        </fieldset>

        <InlineError message={error} />

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {t.ui.cancel}
          </Button>
          <Button variant="electric" onClick={() => void submit()} disabled={pending || (touched && !size)}>
            {pending ? <ButtonLoading /> : mode === "repick" ? <Check aria-hidden="true" /> : <Truck aria-hidden="true" />}
            {mode === "repick" ? t.orders.saveShipmentSize : t.orders.confirmShip}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeliveryFailedDialog({ open, onOpenChange, order, onDone, onConflict }: ActionDialogProps) {
  const { t } = useI18n();
  const [reason, setReason] = React.useState<DeliveryFailureReason | "">("");
  const [notes, setNotes] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const reasonId = React.useId();
  const notesId = React.useId();

  React.useEffect(() => {
    if (open) {
      setReason("");
      setNotes("");
      setTouched(false);
      setPending(false);
      setError(null);
    }
  }, [open]);

  const notesRequired = reason === "OTHER";
  const reasonInvalid = !reason;
  const notesInvalid = notesRequired && !notes.trim();

  const submit = async () => {
    setTouched(true);
    if (reasonInvalid || notesInvalid || !reason) return;
    setPending(true);
    setError(null);
    try {
      await apiClient.reportDeliveryFailure(order.id, reason, notes.trim() || undefined);
      toast.success(t.orders.failureReported);
      onOpenChange(false);
      await onDone();
    } catch (err) {
      if (!onConflict(err)) setError(getErrorMessage(err, t));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{t.orders.failureDialogTitle}</DialogTitle>
          <DialogDescription>{t.orders.failureDialogDescription}</DialogDescription>
        </DialogHeader>

        {order.reScheduledAt ? (
          <p className="flex items-start gap-2 rounded border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm leading-relaxed text-foreground/85">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <span>{t.orders.failureSecondAttempt}</span>
          </p>
        ) : null}

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor={reasonId}>{t.orders.failureReason}</Label>
            <Select
              value={reason}
              onValueChange={(value) => setReason(value as DeliveryFailureReason)}
              disabled={pending}
            >
              <SelectTrigger id={reasonId} className="w-full" aria-invalid={touched && reasonInvalid}>
                <SelectValue placeholder={t.orders.selectReason} />
              </SelectTrigger>
              {/* Values must match backend DeliveryFailureReason. Every reason
                  except OTHER counts against the customer's trust score. */}
              <SelectContent>
                {DELIVERY_FAILURE_REASONS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t.orders.failureReasons[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {touched && reasonInvalid ? (
              <p className="text-xs font-medium text-destructive">{t.orders.reasonRequired}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={notesId}>
              {t.orders.failureNotes}
              {!notesRequired ? (
                <span className="text-xs font-normal text-muted-foreground">({t.common.optional})</span>
              ) : null}
            </Label>
            <Textarea
              id={notesId}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.orders.failureNotesPlaceholder}
              rows={3}
              disabled={pending}
              aria-invalid={touched && notesInvalid}
            />
            {touched && notesInvalid ? (
              <p className="text-xs font-medium text-destructive">{t.orders.failureNotesRequired}</p>
            ) : null}
          </div>
        </div>

        <InlineError message={error} />

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {t.ui.cancel}
          </Button>
          <Button
            variant="destructive"
            onClick={() => void submit()}
            disabled={pending || (touched && (reasonInvalid || notesInvalid))}
          >
            {pending ? <ButtonLoading /> : <AlertTriangle aria-hidden="true" />}
            {t.orders.confirmFailure}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

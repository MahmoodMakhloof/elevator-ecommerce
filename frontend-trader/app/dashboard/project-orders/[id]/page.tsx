"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  FileText,
  History,
  Package,
  PackageCheck,
  Printer,
  Truck,
  TriangleAlert,
  User,
  Wallet,
} from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  InfoList,
  InfoRow,
  Interpolated,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  Section,
  StatusBadge,
  getStatusLabel,
  type ResponsiveColumn,
} from "@/components/portal";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { printHtmlDocument } from "@/lib/print";
import {
  DELIVERY_FAILURE_CODES,
  PROJECT_ORDER_STEPS,
  canCancelProjectOrder,
  canPrintDeliveryNote,
  canReportDeliveryFailure,
  enumLabel,
  formatAddress,
  getNextProjectOrderStatus,
  getProjectOrderProgress,
  isDeliveryFailureValid,
  lineSupplierPrice,
  lineSupplierSubtotal,
  localizedName,
  orderAmountOwed,
  orderAmountToCollect,
  parseDeliveryFailure,
  readableCancellationReason,
} from "@/lib/projects";
import type {
  DeliveryFailureCode,
  ProjectOrderDetail,
  ProjectOrderLine,
  ProjectOrderStatus,
} from "@/lib/types/projects";
import { cn, formatNumber } from "@/lib/utils";

import { OrderTimeline } from "../../projects/_components/order-timeline";

type StatusAction = "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED";

export default function ProjectOrderDetailsPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <ProjectOrderDetail />
    </RoleGate>
  );
}

function ProjectOrderDetail() {
  const { t } = useI18n();
  const p = t.projects;
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [order, setOrder] = React.useState<ProjectOrderDetail | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  const [action, setAction] = React.useState<StatusAction | null>(null);
  const [failureOpen, setFailureOpen] = React.useState(false);
  const [printing, setPrinting] = React.useState<"invoice" | "deliveryNote" | null>(null);

  const load = React.useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setOrder(await apiClient.getProjectOrder(id));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (loading && !order) return <LoadingState variant="detail" />;

  if (error || !order) {
    const notFound = getErrorStatus(error) === 404 || getErrorStatus(error) === 403;
    return (
      <div>
        <PageHeader title={p.projectLabel} backHref="/dashboard/projects" backLabel={p.backToProjects} />
        <ErrorState
          error={error}
          description={notFound ? p.orderNotFound : p.loadOrderError}
          onRetry={notFound ? undefined : load}
        />
      </div>
    );
  }

  const next = getNextProjectOrderStatus(order.status);
  const projectId = order.project?.id ?? order.projectId;
  const backHref = projectId ? `/dashboard/projects/${projectId}` : "/dashboard/projects";
  // The project name is customer-typed and often Latin — isolate it so the
  // Arabic label around it keeps its direction.
  const backLabel = order.project?.name ? (
    <Interpolated template={p.backToProject} values={{ name: order.project.name }} />
  ) : (
    p.backToProjects
  );

  const runStatusChange = async (status: StatusAction, reason?: string) => {
    await apiClient.updateProjectOrderStatus(order.id, status as ProjectOrderStatus, reason);
    toast.success(p.statusUpdated[status]);
    await load();
  };

  const print = async (kind: "invoice" | "deliveryNote") => {
    setPrinting(kind);
    const fallback = kind === "invoice" ? p.printInvoiceError : p.printDeliveryNoteError;
    try {
      const html =
        kind === "invoice"
          ? await apiClient.getProjectOrderInvoiceHTML(order.id)
          : await apiClient.getProjectOrderDeliveryNoteHTML(order.id);
      if (typeof html !== "string" || !html) {
        toast.error(fallback);
        return;
      }
      const opened = await printHtmlDocument(html);
      if (!opened) toast.error(p.printBlocked);
      if (kind === "deliveryNote" && !order.deliveryNote) void load();
    } catch (err) {
      toast.error(getErrorMessage(err, t, fallback));
    } finally {
      setPrinting(null);
    }
  };

  const nextActionMeta: Record<Exclude<StatusAction, "CANCELLED">, { label: string; icon: React.ReactNode }> = {
    CONFIRMED: { label: p.actions.confirm, icon: <Check /> },
    SHIPPED: { label: p.actions.ship, icon: <Truck /> },
    DELIVERED: { label: p.actions.deliver, icon: <PackageCheck /> },
  };
  const nextAction = next as Exclude<StatusAction, "CANCELLED"> | null;

  const dialogCopy: Record<StatusAction, { title: string; description: string; confirm: string }> = {
    CONFIRMED: { title: p.confirmDialog.confirmTitle, description: p.confirmDialog.confirmDescription, confirm: p.actions.confirm },
    SHIPPED: { title: p.confirmDialog.shipTitle, description: p.confirmDialog.shipDescription, confirm: p.actions.ship },
    DELIVERED: { title: p.confirmDialog.deliverTitle, description: p.confirmDialog.deliverDescription, confirm: p.actions.deliver },
    CANCELLED: { title: p.confirmDialog.cancelTitle, description: p.confirmDialog.cancelDescription, confirm: p.actions.cancel },
  };

  const actions = (
    <>
      {canCancelProjectOrder(order.status) ? (
        <Button
          variant="outline"
          className="text-destructive hover:border-destructive/40 hover:text-destructive"
          onClick={() => setAction("CANCELLED")}
        >
          <Ban aria-hidden="true" />
          {p.actions.cancel}
        </Button>
      ) : null}
      {canReportDeliveryFailure(order.status) ? (
        <Button variant="outline" onClick={() => setFailureOpen(true)}>
          <TriangleAlert aria-hidden="true" />
          {p.actions.reportFailure}
        </Button>
      ) : null}
      {nextAction ? (
        <Button variant="electric" onClick={() => setAction(nextAction)}>
          {nextActionMeta[nextAction].icon}
          {nextActionMeta[nextAction].label}
        </Button>
      ) : null}
    </>
  );

  const hasActions = Boolean(nextAction) || canCancelProjectOrder(order.status);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title={
          <>
            {p.orderTitle}{" "}
            <bdi dir="ltr" className="numeric">
              {order.orderNumber}
            </bdi>
          </>
        }
        description={
          order.project?.name ? (
            <>
              {p.projectLabel}: <bdi>{order.project.name}</bdi>
            </>
          ) : undefined
        }
        backHref={backHref}
        backLabel={backLabel}
        meta={<StatusBadge kind="projectOrder" status={order.status} />}
        actions={hasActions ? actions : undefined}
      />

      <div className="flex flex-col gap-4">
        <Section>
          <ProgressStepper order={order} />
        </Section>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
            <ItemsSection order={order} />
            <CustomerSection order={order} />
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <MoneySection order={order} />

            <Section title={p.timelineTitle} icon={<History />}>
              <OrderTimeline order={order} />
            </Section>

            <Section title={p.documentsTitle} icon={<FileText />}>
              <div className="flex flex-col gap-2">
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => print("invoice")}
                  disabled={printing !== null}
                >
                  {printing === "invoice" ? <ButtonLoading /> : <Printer aria-hidden="true" />}
                  {p.printInvoice}
                </Button>
                {canPrintDeliveryNote(order.status) ? (
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => print("deliveryNote")}
                    disabled={printing !== null}
                  >
                    {printing === "deliveryNote" ? <ButtonLoading /> : <Printer aria-hidden="true" />}
                    {p.printDeliveryNote}
                  </Button>
                ) : order.status === "PENDING" ? (
                  <p className="text-xs text-muted-foreground">{p.deliveryNoteAfterConfirm}</p>
                ) : null}
                {order.deliveryNote?.deliveryNoteNumber ? (
                  <p className="text-xs text-muted-foreground">
                    {p.deliveryNoteLabel}{" "}
                    <bdi dir="ltr">{order.deliveryNote.deliveryNoteNumber}</bdi>
                  </p>
                ) : null}
              </div>
            </Section>
          </div>
        </div>
      </div>

      {action ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setAction(null);
          }}
          title={dialogCopy[action].title}
          description={dialogCopy[action].description}
          confirmLabel={dialogCopy[action].confirm}
          cancelLabel={t.common.close}
          tone={action === "CANCELLED" ? "destructive" : "default"}
          reasonRequired={action === "CANCELLED"}
          reasonLabel={p.confirmDialog.cancelReasonLabel}
          reasonPlaceholder={p.confirmDialog.cancelReasonPlaceholder}
          onConfirm={(reason) => runStatusChange(action, reason)}
        />
      ) : null}

      <DeliveryFailureDialog
        open={failureOpen}
        onOpenChange={setFailureOpen}
        onSubmit={async (code, notes) => {
          await apiClient.reportProjectOrderDeliveryFailure(order.id, code, notes || undefined);
          toast.success(p.failureDialog.success);
          await load();
        }}
      />
    </div>
  );
}

function ProgressStepper({ order }: { order: ProjectOrderDetail }) {
  const { t } = useI18n();
  const p = t.projects;
  const { currentIndex, cancelled } = getProjectOrderProgress(order);
  const failure = parseDeliveryFailure(order.deliveryFailureReason);
  const failed = Boolean(order.deliveryFailedAt || failure);
  const cancelReason = readableCancellationReason(order.cancellationReason);

  return (
    <div className="flex flex-col gap-4">
      <ol aria-label={p.progressLabel} className="grid grid-cols-4 gap-1">
        {PROJECT_ORDER_STEPS.map((step, index) => {
          const done = index < currentIndex || (!cancelled && index === currentIndex && step === "DELIVERED");
          const current = !cancelled && index === currentIndex && step !== "DELIVERED";
          const reached = index <= currentIndex;
          return (
            <li
              key={step}
              aria-current={current ? "step" : undefined}
              className="relative flex flex-col items-center gap-2 text-center"
            >
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-4 h-0.5 -translate-y-1/2",
                    reached && !cancelled ? "bg-primary" : reached ? "bg-muted-foreground/40" : "bg-border",
                  )}
                  style={{ insetInlineEnd: "calc(50% + 1rem)", width: "calc(100% - 1.75rem)" }}
                />
              ) : null}
              <span
                className={cn(
                  "relative z-10 flex size-8 items-center justify-center rounded-full border-2 text-xs font-semibold [&_svg]:size-4",
                  done && !cancelled && "border-primary bg-primary text-primary-foreground",
                  current && "border-primary bg-accent text-accent-foreground",
                  cancelled && reached && "border-muted-foreground/40 bg-muted text-muted-foreground",
                  !reached && "border-border bg-card text-muted-foreground",
                )}
              >
                {done && !cancelled ? <Check aria-hidden="true" /> : <span className="numeric">{index + 1}</span>}
              </span>
              <span
                className={cn(
                  "text-xs font-medium sm:text-sm",
                  current || (done && !cancelled) ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {p.steps[step]}
              </span>
            </li>
          );
        })}
      </ol>

      {cancelled ? (
        <div
          role="status"
          className={cn(
            "flex items-start gap-2.5 rounded border px-3 py-2.5 text-sm",
            failed
              ? "border-destructive/30 bg-destructive-soft text-destructive"
              : "border-border bg-muted text-foreground",
          )}
        >
          {failed ? (
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-semibold">{failed ? p.deliveryFailedTitle : p.cancelledTitle}</span>
            {failed && failure ? (
              <span className="break-words text-foreground">
                {[failure.code ? enumLabel(p.failureReasons, failure.code) : "", failure.notes]
                  .filter(Boolean)
                  .join(" — ")}
              </span>
            ) : !failed && cancelReason ? (
              <span className="break-words">{cancelReason}</span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ItemsSection({ order }: { order: ProjectOrderDetail }) {
  const { t, locale } = useI18n();
  const p = t.projects;

  const columns: ResponsiveColumn<ProjectOrderLine>[] = [
    {
      key: "item",
      header: p.item,
      cell: (line) => localizedName(line.item, locale) || t.common.notAvailable,
      mobile: "title",
    },
    {
      key: "quantity",
      header: p.quantity,
      cell: (line) => <span className="numeric">{formatNumber(line.quantity, locale)}</span>,
    },
    {
      key: "price",
      header: p.unitPrice,
      cell: (line) => {
        const price = lineSupplierPrice(line);
        return price === null ? t.common.notAvailable : <Money amount={price} />;
      },
      className: "text-end",
    },
    {
      key: "subtotal",
      header: p.subtotal,
      cell: (line) => {
        const subtotal = lineSupplierSubtotal(line);
        return subtotal === null ? t.common.notAvailable : <Money amount={subtotal} />;
      },
      className: "text-end",
    },
  ];

  return (
    <Section
      title={p.itemsTitle}
      description={interpolate(p.linesCount, { count: formatNumber(order.items?.length ?? 0, locale) })}
      icon={<Package />}
    >
      <ResponsiveTable
        data={order.items ?? []}
        columns={columns}
        getRowKey={(line) => line.id}
        empty={<EmptyState icon={<Package />} title={p.noItems} compact />}
      />
    </Section>
  );
}

function CustomerSection({ order }: { order: ProjectOrderDetail }) {
  const { t } = useI18n();
  const p = t.projects;
  const address = formatAddress(order.shippingAddress);
  const user = order.user;
  const rows = [
    user?.name ? <InfoRow key="name" label={p.customerName} value={user.name} /> : null,
    user?.phone ? <InfoRow key="phone" label={p.phone} value={user.phone} ltr copyable /> : null,
    user?.email ? <InfoRow key="email" label={p.email} value={user.email} ltr copyable /> : null,
    address ? <InfoRow key="address" label={p.deliveryAddress} value={address} stacked copyable /> : null,
    order.paymentMethod ? (
      <InfoRow
        key="payment"
        label={p.paymentMethod}
        value={getStatusLabel(t, "paymentMethod", order.paymentMethod)}
      />
    ) : null,
    order.notes ? <InfoRow key="notes" label={p.customerNotes} value={order.notes} stacked /> : null,
  ].filter(Boolean);

  return (
    <Section title={p.customerTitle} icon={<User />}>
      {rows.length > 0 ? (
        <InfoList>{rows}</InfoList>
      ) : (
        <p className="text-sm text-muted-foreground">{p.noCustomerInfo}</p>
      )}
    </Section>
  );
}

function MoneySection({ order }: { order: ProjectOrderDetail }) {
  const { t } = useI18n();
  const p = t.projects;
  const owed = orderAmountOwed(order);
  const collect = orderAmountToCollect(order);

  return (
    <Section title={p.moneyTitle} icon={<Wallet />}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1 rounded-md bg-success-soft p-4">
          <span className="flex items-center gap-1.5 text-sm font-medium text-success">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            {p.amountOwed}
          </span>
          <Money amount={owed} className="text-2xl font-bold text-foreground" />
          <span className="text-xs text-muted-foreground">{p.amountOwedHint}</span>
        </div>
        {collect !== null ? (
          <div className="flex flex-col gap-1 rounded-md border border-border p-4">
            <span className="text-sm font-medium text-muted-foreground">{p.amountToCollect}</span>
            <Money amount={collect} className="text-xl font-bold text-foreground" />
            <span className="text-xs text-muted-foreground">{p.amountToCollectHint}</span>
          </div>
        ) : null}
      </div>
    </Section>
  );
}

function DeliveryFailureDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (code: DeliveryFailureCode, notes: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const f = t.projects.failureDialog;
  const [code, setCode] = React.useState<DeliveryFailureCode | "">("");
  const [notes, setNotes] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const notesId = React.useId();
  const reasonId = React.useId();

  React.useEffect(() => {
    if (open) {
      setCode("");
      setNotes("");
      setTouched(false);
      setPending(false);
      setError(null);
    }
  }, [open]);

  const valid = isDeliveryFailureValid(code, notes);
  const notesMissing = code === "OTHER" && !notes.trim();

  const submit = async () => {
    setTouched(true);
    if (!valid || !code) return;
    setPending(true);
    setError(null);
    try {
      await onSubmit(code, notes.trim());
      onOpenChange(false);
    } catch (err) {
      setError(getErrorMessage(err, t, f.error));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!pending ? onOpenChange(next) : undefined)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{f.title}</DialogTitle>
          <DialogDescription>{f.description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor={reasonId}>{f.reasonLabel}</Label>
            <Select value={code} onValueChange={(v) => setCode(v as DeliveryFailureCode)} disabled={pending}>
              <SelectTrigger id={reasonId} className="w-full" aria-invalid={touched && !code}>
                <SelectValue placeholder={f.reasonPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {DELIVERY_FAILURE_CODES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {t.projects.failureReasons[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {touched && !code ? <p className="text-xs font-medium text-destructive">{f.reasonRequired}</p> : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={notesId}>
              {f.notesLabel}
              {code !== "OTHER" ? (
                <span className="text-xs font-normal text-muted-foreground">({t.common.optional})</span>
              ) : null}
            </Label>
            <Textarea
              id={notesId}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={f.notesPlaceholder}
              rows={3}
              disabled={pending}
              aria-invalid={touched && notesMissing}
            />
            {touched && notesMissing ? (
              <p className="text-xs font-medium text-destructive">{f.notesRequired}</p>
            ) : null}
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded border border-destructive/30 bg-destructive-soft px-3 py-2.5 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {t.common.close}
          </Button>
          <Button variant="destructive" onClick={submit} disabled={pending || (touched && !valid)}>
            {pending ? <ButtonLoading /> : null}
            {f.submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

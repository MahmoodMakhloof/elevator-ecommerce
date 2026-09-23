"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  History,
  Info,
  MessageSquareText,
  Package,
  PackageCheck,
  ShoppingBag,
  X,
  XCircle,
} from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { ItemThumb } from "@/components/listings/item-thumb";
import {
  DateText,
  ErrorState,
  InfoList,
  InfoRow,
  Interpolated,
  LoadingState,
  Money,
  PageHeader,
  Section,
  StatusBadge,
  useConfirm,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ButtonLoading } from "@/components/ui/loading";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { apiClient } from "@/lib/api/client";
import { firstImageUrl, localizedName } from "@/lib/catalog";
import { interpolate, useI18n } from "@/lib/i18n";
import {
  RETURN_STEPS,
  returnLineValue,
  returnProgress,
  returnValue,
  traderReturnActions,
} from "@/lib/returns";
import type { TraderReturn, TraderReturnAction, TraderReturnItem } from "@/lib/types/returns";
import { cn, formatNumber } from "@/lib/utils";

export default function ReturnDetailPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <ReturnDetail />
    </RoleGate>
  );
}

function ReturnDetail() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { t } = useI18n();
  const [data, setData] = useState<TraderReturn | null>(null);
  const [error, setError] = useState<unknown>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    apiClient.getReturn(id).then(
      (next) => {
        if (cancelled) return;
        setData(next);
        setError(null);
      },
      (err: unknown) => {
        if (!cancelled) setError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  if (error && !data) {
    const status = getErrorStatus(error);
    const missing = status === 404 || status === 403;
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t.returns.title} backHref="/dashboard/returns" backLabel={t.returns.backToReturns} className="mb-0 md:mb-0" />
        <ErrorState
          title={t.returns.loadOneError}
          description={missing ? t.returns.notFound : undefined}
          error={error}
          onRetry={
            missing
              ? undefined
              : () => {
                  setError(null);
                  reload();
                }
          }
        />
      </div>
    );
  }

  if (!data) return <LoadingState variant="detail" />;

  return <ReturnView data={data} onChanged={setData} reload={reload} />;
}

function ReturnView({
  data,
  onChanged,
  reload,
}: {
  data: TraderReturn;
  onChanged: (r: TraderReturn) => void;
  reload: () => void;
}) {
  const { t } = useI18n();
  const [lightbox, setLightbox] = useState<{ src: string; name: string } | null>(null);
  const orderNumber = data.order?.orderNumber ?? data.returnNumber;
  const total = returnValue(data);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        backHref="/dashboard/returns"
        backLabel={t.returns.backToReturns}
        className="mb-0 md:mb-0"
        title={<TitleWithNumber template={t.returns.detailTitle} value={orderNumber} />}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="return" status={data.status} />
            <StatusBadge kind="returnType" status={data.returnType} />
          </div>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {t.returns.returnNumber}: <bdi dir="ltr">{data.returnNumber}</bdi>
            </span>
            <span aria-hidden="true">·</span>
            <DateText value={data.requestedAt} withTime />
          </span>
        }
      />

      <Stepper data={data} />

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <div className="flex flex-col gap-4 lg:order-2">
          <ActionPanel data={data} onChanged={onChanged} reload={reload} />

          <Section title={t.returns.orderSection} icon={<ShoppingBag />}>
            <InfoList>
              <InfoRow label={t.returns.orderNumber} value={data.order?.orderNumber} ltr copyable />
              <InfoRow label={t.returns.orderDate} value={data.order?.createdAt ? <DateText value={data.order.createdAt} /> : null} />
              <InfoRow label={t.returns.customer} value={data.order?.user?.name ?? data.user?.name} />
              <InfoRow label={t.returns.returnType} value={<StatusBadge kind="returnType" status={data.returnType} />} />
            </InfoList>
            {data.subOrder ? (
              <Button asChild variant="outline" size="sm" className="mt-3 w-full">
                <Link href={`/dashboard/orders/${data.subOrder.id}`}>{t.returns.viewOrder}</Link>
              </Button>
            ) : null}
          </Section>
        </div>

        <div className="flex flex-col gap-4 lg:order-1 lg:col-span-2">
          <Section title={t.returns.reasonSection} icon={<MessageSquareText />}>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-sm text-muted-foreground">{t.returns.customerReason}</span>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                  {data.reason || t.common.notAvailable}
                </p>
              </div>
              {data.isShippingError ? (
                <p className="flex items-center gap-2 rounded bg-warning-soft px-3 py-2 text-sm text-warning">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                  {t.returns.shippingError}
                </p>
              ) : null}
              {data.notes ? (
                <div className="flex flex-col gap-1 border-t border-border pt-3">
                  <span className="text-sm text-muted-foreground">{t.returns.yourNotes}</span>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{data.notes}</p>
                </div>
              ) : null}
            </div>
          </Section>

          <Section title={t.returns.itemsSection} icon={<Package />} flush>
            <ul className="divide-y divide-border">
              {data.returnItems.map((line) => (
                <ReturnLine
                  key={line.id}
                  line={line}
                  onOpenImage={(src, name) => setLightbox({ src, name })}
                />
              ))}
            </ul>
            <div className="flex items-center justify-between gap-3 border-t border-border bg-surface px-4 py-3 text-sm sm:px-5">
              <span className="font-medium text-muted-foreground">{t.returns.totalAtYourPrices}</span>
              {total === null ? (
                <span className="text-muted-foreground">{t.returns.priceUnknown}</span>
              ) : (
                <Money amount={total} className="text-base font-bold" />
              )}
            </div>
          </Section>

          <Section title={t.returns.timelineSection} icon={<History />}>
            <Timeline data={data} />
          </Section>
        </div>
      </div>

      <Dialog open={lightbox !== null} onOpenChange={(open) => !open && setLightbox(null)}>
        <DialogContent className="max-w-3xl">
          <DialogTitle>{lightbox?.name}</DialogTitle>
          {lightbox ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={lightbox.src}
              alt={lightbox.name}
              className="max-h-[70dvh] w-full rounded bg-muted object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Renders "{orderNumber}" in a message as an LTR-isolated number. */
function TitleWithNumber({ template, value }: { template: string; value: string }) {
  const [before, after = ""] = template.split("{orderNumber}");
  return (
    <>
      {before}
      <bdi dir="ltr">{value}</bdi>
      {after}
    </>
  );
}

function ReturnLine({
  line,
  onOpenImage,
}: {
  line: TraderReturnItem;
  onOpenImage: (src: string, name: string) => void;
}) {
  const { t, locale } = useI18n();
  const item = line.orderItem?.item;
  const name = (item && localizedName(item, locale)) || t.returns.unnamedItem;
  const src = firstImageUrl(item?.images);
  const lineValue = returnLineValue(line);
  const unit = line.orderItem?.supplierPrice;

  return (
    <li className="flex gap-3 px-4 py-4 sm:px-5">
      {src ? (
        <button
          type="button"
          onClick={() => onOpenImage(src, name)}
          aria-label={interpolate(t.returns.viewImage, { name })}
          className="shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ItemThumb images={item?.images} className="size-14" />
        </button>
      ) : (
        <ItemThumb images={null} className="size-14" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <p className="break-words font-medium text-foreground">{name}</p>
          <div className="shrink-0 sm:text-end">
            {lineValue === null ? (
              <span className="text-sm text-muted-foreground">{t.returns.priceUnknown}</span>
            ) : (
              <Money amount={lineValue} className="font-semibold" />
            )}
          </div>
        </div>
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
          <span>
            {t.returns.quantity}: <span className="numeric text-foreground">{formatNumber(line.quantity, locale)}</span>
          </span>
          {unit !== null && unit !== undefined ? (
            <span>
              {t.returns.yourPrice}: <Money amount={unit} className="text-foreground" />
            </span>
          ) : null}
        </p>
        {line.reason ? (
          <p className="rounded bg-muted px-3 py-2 text-sm">
            <span className="text-muted-foreground">{t.returns.itemNotes}: </span>
            <span className="whitespace-pre-wrap break-words">{line.reason}</span>
          </p>
        ) : null}
        {line.exchangeItem ? (
          <p className="text-sm text-info">
            {/* Item names are often Latin — isolate them inside the Arabic line. */}
            <Interpolated
              template={t.returns.exchangeFor}
              values={{
                name: localizedName(line.exchangeItem, locale) || t.returns.unnamedItem,
                count: formatNumber(line.exchangeQuantity ?? line.quantity, locale),
              }}
            />
          </p>
        ) : null}
      </div>
    </li>
  );
}

function Stepper({ data }: { data: TraderReturn }) {
  const { t } = useI18n();
  const progress = returnProgress(data);
  const labels = {
    requested: t.returns.steps.requested,
    approved: t.returns.steps.approved,
    received: t.returns.steps.received,
    closed: t.returns.steps.closed,
  };
  const stopLabel = progress.outcome === "rejected" ? t.returns.steps.rejected : t.returns.steps.cancelled;

  return (
    <ol
      aria-label={t.returns.stepperLabel}
      className="grid grid-cols-4 gap-2 rounded-md border border-border bg-card p-3 shadow-sm sm:p-4"
    >
      {RETURN_STEPS.map((key, index) => {
        const stopped = progress.stoppedAt === index;
        const done = !stopped && index < progress.done;
        const current = !stopped && progress.outcome === "active" && index === progress.done;
        const skipped = progress.stoppedAt !== null && index > progress.stoppedAt;
        return (
          <li
            key={key}
            aria-current={current ? "step" : undefined}
            className="flex min-w-0 flex-col items-center gap-1.5 text-center"
          >
            <span
              className={cn(
                "flex size-8 items-center justify-center rounded-full border text-xs font-semibold [&_svg]:size-4",
                done && "border-success bg-success text-success-foreground",
                current && "border-warning bg-warning-soft text-warning",
                stopped && "border-destructive bg-destructive-soft text-destructive",
                !done && !current && !stopped && "border-border bg-muted text-muted-foreground",
                skipped && "opacity-50",
              )}
              aria-hidden="true"
            >
              {done ? <Check /> : stopped ? <X /> : <span className="numeric">{index + 1}</span>}
            </span>
            <span
              className={cn(
                "text-xs leading-tight sm:text-sm",
                current || stopped ? "font-semibold text-foreground" : "text-muted-foreground",
                skipped && "opacity-50",
              )}
            >
              {stopped ? stopLabel : labels[key]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Timeline({ data }: { data: TraderReturn }) {
  const { t } = useI18n();
  const events = useMemo(() => {
    const list: { key: string; label: string; at: string }[] = [
      { key: "requested", label: t.returns.timeline.requested, at: data.requestedAt },
    ];
    if (data.reviewedAt && data.reviewedAt !== data.approvedAt) {
      const rejectedHere = data.status === "REJECTED" && !data.approvedAt;
      list.push({
        key: "reviewed",
        label: rejectedHere ? t.returns.steps.rejected : t.returns.timeline.reviewed,
        at: data.reviewedAt,
      });
    }
    if (data.approvedAt) list.push({ key: "approved", label: t.returns.timeline.approved, at: data.approvedAt });
    if (data.completedAt) list.push({ key: "completed", label: t.returns.timeline.completed, at: data.completedAt });
    if (data.refundedAt) list.push({ key: "refunded", label: t.returns.timeline.refunded, at: data.refundedAt });
    return list
      .filter((e) => e.at)
      .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  }, [data, t]);

  return (
    <ol className="relative flex flex-col gap-4 border-s border-border ps-5">
      {events.map((e) => (
        <li key={e.key} className="relative flex flex-col gap-0.5">
          <span
            className="absolute -start-[25px] top-1.5 size-2.5 rounded-full border-2 border-card bg-primary"
            aria-hidden="true"
          />
          <span className="text-sm font-medium text-foreground">{e.label}</span>
          <DateText value={e.at} withTime className="text-xs text-muted-foreground" />
        </li>
      ))}
    </ol>
  );
}

function ActionPanel({
  data,
  onChanged,
  reload,
}: {
  data: TraderReturn;
  onChanged: (r: TraderReturn) => void;
  reload: () => void;
}) {
  const { t } = useI18n();
  const notesId = useId();
  const { confirm, confirmDialog } = useConfirm();
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState<TraderReturnAction | null>(null);
  const actions = traderReturnActions(data.status);

  const run = async (status: TraderReturnAction, note?: string) => {
    setPending(status);
    try {
      const updated = await apiClient.updateReturnStatus(data.id, {
        status,
        notes: note?.trim() ? note.trim() : undefined,
      });
      toast.success(t.returns.updated[status]);
      setNotes("");
      // The PATCH answers with the trader view; fall back to a reload if not.
      if (updated && typeof updated === "object" && "status" in updated) onChanged(updated);
      else reload();
    } catch (err) {
      const code = getErrorStatus(err);
      if (code === 409) {
        toast.error(t.returns.conflict);
        reload();
      } else if (code === 403) {
        toast.error(t.returns.forbidden);
        reload();
      } else {
        toast.error(getErrorMessage(err, t, t.returns.updateError));
      }
    } finally {
      setPending(null);
    }
  };

  const approve = async () => {
    const { confirmed } = await confirm({
      title: t.returns.approveConfirmTitle,
      description: t.returns.approveConfirmDescription,
      confirmLabel: t.returns.approve,
    });
    if (confirmed) await run("APPROVED", notes);
  };

  const reject = async () => {
    const { confirmed, reason } = await confirm({
      title: t.returns.rejectConfirmTitle,
      description: t.returns.rejectConfirmDescription,
      confirmLabel: t.returns.reject,
      tone: "destructive",
      reasonRequired: true,
      reasonLabel: t.returns.rejectReasonLabel,
      reasonPlaceholder: t.returns.rejectReasonPlaceholder,
    });
    if (confirmed && reason) await run("REJECTED", reason);
  };

  const markReceived = async () => {
    const { confirmed } = await confirm({
      title: t.returns.receivedConfirmTitle,
      description: t.returns.receivedConfirmDescription,
      confirmLabel: t.returns.markReceived,
    });
    if (confirmed) await run("PROCESSING", notes);
  };

  if (actions.length === 0) {
    return <OutcomePanel data={data} />;
  }

  const hint =
    data.status === "REQUESTED"
      ? t.returns.needsReplyHint
      : data.status === "UNDER_REVIEW"
        ? t.returns.underReviewHint
        : t.returns.awaitingReceiptHint;
  const busy = pending !== null;

  return (
    <Section title={t.returns.actionSection} icon={<ClipboardList />} className="border-warning/40">
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-muted-foreground">{hint}</p>

        <div className="flex flex-col gap-2">
          <Label htmlFor={notesId}>
            {t.returns.notesLabel}
            <span className="text-xs font-normal text-muted-foreground">({t.common.optional})</span>
          </Label>
          <Textarea
            id={notesId}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t.returns.notesPlaceholder}
            rows={3}
            disabled={busy}
          />
        </div>

        <div className="flex flex-col gap-2">
          {actions.includes("APPROVED") ? (
            <Button variant="electric" onClick={() => void approve()} disabled={busy}>
              {pending === "APPROVED" ? <ButtonLoading /> : <CheckCircle2 aria-hidden="true" />}
              {t.returns.approve}
            </Button>
          ) : null}
          {actions.includes("PROCESSING") ? (
            <Button variant="electric" onClick={() => void markReceived()} disabled={busy}>
              {pending === "PROCESSING" ? <ButtonLoading /> : <PackageCheck aria-hidden="true" />}
              {t.returns.markReceived}
            </Button>
          ) : null}
          {actions.includes("REJECTED") ? (
            <Button variant="destructive" onClick={() => void reject()} disabled={busy}>
              {pending === "REJECTED" ? <ButtonLoading /> : <XCircle aria-hidden="true" />}
              {t.returns.reject}
            </Button>
          ) : null}
          {actions.includes("UNDER_REVIEW") ? (
            <Button variant="ghost" onClick={() => void run("UNDER_REVIEW", notes)} disabled={busy}>
              {pending === "UNDER_REVIEW" ? <ButtonLoading /> : <Clock aria-hidden="true" />}
              {t.returns.startReview}
            </Button>
          ) : null}
        </div>
      </div>
      {confirmDialog}
    </Section>
  );
}

function OutcomePanel({ data }: { data: TraderReturn }) {
  const { t } = useI18n();
  let tone: "info" | "success" | "neutral" = "neutral";
  let icon = <Info />;
  let title: string;
  let body: string | null = null;

  switch (data.status) {
    case "PROCESSING":
      tone = "info";
      icon = <Clock />;
      title = t.returns.awaitingPlatform;
      body = t.returns.awaitingPlatformHint;
      break;
    case "COMPLETED":
      tone = "success";
      icon = <CheckCircle2 />;
      title = data.returnType === "EXCHANGE" ? t.returns.completedExchange : t.returns.completedRefund;
      break;
    case "REJECTED":
      icon = <XCircle />;
      title = t.returns.rejectedInfo;
      break;
    default:
      title = t.returns.cancelledInfo;
  }

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-md border p-4 shadow-sm [&_svg]:size-5",
        tone === "info" && "border-info/30 bg-info-soft text-info",
        tone === "success" && "border-success/30 bg-success-soft text-success",
        tone === "neutral" && "border-border bg-muted text-muted-foreground",
      )}
    >
      <span className="mt-0.5 shrink-0" aria-hidden="true">
        {icon}
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold leading-relaxed">{title}</p>
        {body ? <p className="text-sm leading-relaxed text-foreground/80">{body}</p> : null}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { AlertTriangle, CheckCircle2, ExternalLink, Receipt, ShieldOff, XCircle } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { depositTag, waiveWarning } from "@/lib/orders/payment-label";
import { Button } from "@/components/ui/button";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
} from "@/components/admin";

type DepositAction = "CONFIRM" | "WAIVE" | "REJECT";

interface DepositOrder {
  id: string;
  orderNumber?: string;
  depositAmount?: number | string | null;
  /** Part of the hold the customer paid from the wallet; the transfer is the rest. */
  walletPaidAmount?: number | string | null;
  /** Server-computed: the wallet part, and what finance verifies by transfer. */
  walletPaid?: number;
  transferDue?: number;
  depositPercent?: number | string | null;
  depositStatus?: string;
  paymentReceiptUrl?: string | null;
  paymentReceiptRef?: string | null;
  user?: { name?: string | null } | null;
}

const ACTION_COPY: Record<
  DepositAction,
  { title: string; description: string; confirm: string; needsReason?: boolean }
> = {
  CONFIRM: {
    title: "تأكيد استلام العربون",
    description:
      "أكّد فقط بعد التحقق من وصول المبلغ فعلًا إلى حساب المنصة. سيتحول الطلب إلى التنفيذ بعد التأكيد.",
    confirm: "تأكيد الاستلام",
  },
  WAIVE: {
    title: "إعفاء الطلب من العربون",
    description: "سيبدأ تنفيذ الطلب دون أن يدفع العميل عربونًا. لا يمكن التراجع عن هذا الإجراء.",
    confirm: "إعفاء وبدء التنفيذ",
  },
  REJECT: {
    title: "رفض إيصال التحويل",
    description: "سيُبلَّغ العميل بسبب الرفض ليرسل إيصالًا صحيحًا. اكتب السبب بوضوح.",
    confirm: "رفض الإيصال",
    needsReason: true,
  },
};

function receiptLabel(order: DepositOrder) {
  return order.depositStatus === "RECEIPT_SUBMITTED" ? "إيصال مرسل — يحتاج مراجعة" : "بانتظار إرسال الإيصال";
}

export default function OrderDepositsPage() {
  const {
    data,
    error,
    loading,
    refreshing,
    reload,
  } = useAsync<DepositOrder[]>(async () => (await apiClient.getOrderDeposits()) ?? [], []);
  const orders = data ?? [];
  const [busy, setBusy] = useState<string | null>(null);
  // Money is moving, so the admin sees exactly which order and how much before committing.
  const [pending, setPending] = useState<{ order: DepositOrder; action: DepositAction } | null>(null);

  useEffect(() => {
    if (error) toast.error("تعذّر تحميل العربون");
  }, [error]);

  const settle = async (reason?: string) => {
    if (!pending) return;
    const { order, action } = pending;
    const copy = ACTION_COPY[action];
    const trimmed = (reason ?? "").trim();
    if (copy.needsReason && !trimmed) {
      toast.error("اكتب سبب رفض الإيصال");
      throw new Error("السبب مطلوب");
    }
    setBusy(order.id);
    try {
      const result = await apiClient.settleOrderDeposit(order.id, action, copy.needsReason ? trimmed : undefined);
      // Say whether a trader actually has the order — confirming the money
      // doesn't guarantee someone could take it.
      const f = result?.fulfillment;
      if (!f || action === "REJECT" || (f.status !== "FAILED" && !f.awaitingAssignment)) {
        toast.success(
          action === "REJECT"
            ? "تم رفض الإيصال"
            : f?.status === "ASSIGNED"
              ? "تم التأكيد وأُسند الطلب إلى تاجر"
              : "تم تحديث الطلب",
        );
      } else if (f.status === "FAILED") {
        toast.error(`تم تأكيد العربون لكن تعذّر الإسناد: ${f.error ?? ""} — افتح الطلب وأسنده يدويًا`, {
          duration: 8000,
        });
      } else {
        toast(
          `تم تأكيد العربون، لكن ${f.awaitingAssignment} طلب فرعي بانتظار الإسناد (لا يوجد تاجر متاح). افتح الطلب وأسنده يدويًا.`,
          { icon: <AlertTriangle aria-hidden className="size-4 shrink-0 text-warning" strokeWidth={1.75} />, duration: 8000 },
        );
      }
      void reload();
    } catch (e) {
      toast.error(`تعذّر تحديث الطلب: ${apiErrorText(e)}`);
      throw e; // keep the dialog open with the error shown inside it
    } finally {
      setBusy(null);
    }
  };

  const copy = pending ? ACTION_COPY[pending.action] : null;

  const actions = (order: DepositOrder) => (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={busy === order.id || refreshing} onClick={() => setPending({ order, action: "CONFIRM" })}>
        <CheckCircle2 aria-hidden="true" />
        تأكيد استلام العربون
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={busy === order.id || refreshing}
        onClick={() => setPending({ order, action: "WAIVE" })}
      >
        <ShieldOff aria-hidden="true" />
        إعفاء من العربون
      </Button>
      {order.depositStatus === "RECEIPT_SUBMITTED" ? (
        <Button
          size="sm"
          variant="destructive"
          disabled={busy === order.id || refreshing}
          onClick={() => setPending({ order, action: "REJECT" })}
        >
          <XCircle aria-hidden="true" />
          رفض الإيصال
        </Button>
      ) : null}
    </div>
  );

  const receipt = (order: DepositOrder) => (
    <span className="flex flex-col items-start gap-1 text-sm">
      {order.paymentReceiptUrl ? (
        <a
          href={order.paymentReceiptUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          عرض إيصال التحويل
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      ) : (
        <span className="text-muted-foreground">لا يوجد إيصال</span>
      )}
      {order.paymentReceiptRef ? (
        <span className="text-xs text-muted-foreground">
          مرجع التحويل: <bdi dir="ltr">{order.paymentReceiptRef}</bdi>
        </span>
      ) : null}
    </span>
  );

  return (
    <div>
      <PageHeader
        title="عربون طلبات الأصناف"
        description="طلبات التحويل البنكي بانتظار تأكيد العربون أو مراجعة الإيصال"
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={orders}
            getRowKey={(o) => o.id}
            empty={
              <EmptyState
                icon={<Receipt />}
                title="لا توجد طلبات بانتظار تأكيد العربون"
                description="ستظهر هنا الطلبات المدفوعة بالتحويل البنكي حتى يتم تأكيد العربون."
              />
            }
            renderMobileCard={(o) => (
              <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-semibold">
                      <bdi dir="ltr">{o.orderNumber}</bdi>
                    </span>
                    <span className="truncate text-sm text-muted-foreground">{o.user?.name ?? "—"}</span>
                  </div>
                  <StatusBadge status={o.depositStatus} label={receiptLabel(o)} />
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">{depositTag(o)}</span>
                  <Money amount={o.depositAmount} className="font-semibold" />
                </div>
                {receipt(o)}
                <div className="border-t border-border pt-3">{actions(o)}</div>
              </div>
            )}
            columns={[
              {
                key: "order",
                header: "رقم الطلب",
                cell: (o) => <bdi dir="ltr" className="font-medium">{o.orderNumber}</bdi>,
                mobile: "title",
              },
              { key: "customer", header: "العميل", cell: (o) => o.user?.name ?? "—", mobile: "subtitle" },
              {
                key: "amount",
                header: "المبلغ المطلوب",
                cell: (o) => (
                  <span className="flex flex-col items-end">
                    <Money amount={o.depositAmount} className="font-semibold" />
                    <span className="text-xs text-muted-foreground">{depositTag(o)}</span>
                    {Number(o.walletPaid ?? o.walletPaidAmount ?? 0) > 0 && (
                      <span className="text-xs text-muted-foreground">
                        من المحفظة <Money amount={o.walletPaid ?? o.walletPaidAmount} /> · المطلوب تأكيده بالتحويل{" "}
                        <Money amount={o.transferDue ?? Math.max(0, Number(o.depositAmount ?? 0) - Number(o.walletPaidAmount ?? 0))} />
                      </span>
                    )}
                  </span>
                ),
                className: "text-end",
              },
              {
                key: "status",
                header: "الحالة",
                cell: (o) => <StatusBadge status={o.depositStatus} label={receiptLabel(o)} />,
                mobile: "badge",
              },
              { key: "receipt", header: "الإيصال", cell: receipt },
              { key: "actions", header: "الإجراءات", cell: actions },
            ]}
          />
        </div>
      )}

      {pending && copy ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setPending(null);
          }}
          title={copy.title}
          description={copy.description}
          confirmLabel={copy.confirm}
          tone={pending.action === "REJECT" ? "destructive" : "default"}
          withReason={copy.needsReason}
          reasonRequired={copy.needsReason}
          reasonLabel="سبب رفض الإيصال"
          reasonPlaceholder="مثلًا: الإيصال غير واضح أو المبلغ أقل من المطلوب"
          onConfirm={settle}
        >
          <div className="flex flex-col gap-3">
            {pending.action === "WAIVE" && waiveWarning(pending.order) ? (
              <p className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft p-2.5 text-sm font-medium text-warning-text">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {waiveWarning(pending.order)}
              </p>
            ) : null}
            <dl className="grid gap-2 rounded-md border border-border bg-muted p-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">رقم الطلب</dt>
                <dd className="font-semibold">
                  <bdi dir="ltr">{pending.order.orderNumber}</bdi>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">العميل</dt>
                <dd className="font-semibold">{pending.order.user?.name ?? "غير متاح"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{depositTag(pending.order)}</dt>
                <dd className="font-semibold">
                  <Money amount={pending.order.depositAmount} />
                </dd>
              </div>
            </dl>
          </div>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

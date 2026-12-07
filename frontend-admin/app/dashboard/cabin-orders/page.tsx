"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Boxes, Clock, Loader2, Wallet } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
import { formatMoney, formatNumber } from "@/lib/format/format";
import {
  CABIN_ASSIGNMENT_LABELS,
  CABIN_ASSIGNMENT_TONES,
  CABIN_DEPOSIT_TONES,
  cabinDepositLabel,
  cabinDimensions,
  isDepositActionable,
} from "@/lib/cabin-orders";
import type { CabinOrder } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

const ALL = "ALL";
const STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
/** Work queues (GET /admin/cabin/orders?attention=…), linked from the home «تحتاج إجراء» box. */
const ATTENTION = { DISPUTED: "نزاعات (العربون محجوز)", ESCALATED: "تحتاج إسنادًا يدويًا" } as const;
type Attention = keyof typeof ATTENTION;
const isAttention = (v: string | null): v is Attention => v === "DISPUTED" || v === "ESCALATED";

type ApiError = { response?: { data?: { message?: unknown }; status?: number }; message?: string };
const reason = (e: unknown) => {
  const err = e as ApiError;
  return arabicErrorMessage(err.response?.data?.message ?? err.message, err.response?.status);
};

/**
 * Orders nobody took. The chain has run out, so these sit still until a human
 * assigns one by hand — the one state in this flow that cannot resolve itself.
 */
function EscalationQueue({ orders }: { orders: CabinOrder[] }) {
  const escalated = orders.filter((o) => o.assignmentState === "ESCALATED");
  if (escalated.length === 0) return null;

  return (
    <div role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive-soft p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-destructive">
            {formatNumber(escalated.length)} طلب يحتاج إسنادًا يدويًا
          </p>
          <p className="mt-0.5 text-sm text-foreground/80">
            كل المصانع المرشحة رفضت أو لم ترد. العميل دفع وينتظر، ولن يتحرك الطلب دون تدخل.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {escalated.map((o) => (
              <Link
                key={o.id}
                href={`/dashboard/cabin-orders/${o.id}`}
                className="rounded-md border border-destructive/40 bg-card px-3 py-1.5 font-mono text-xs font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <bdi dir="ltr">{o.orderNumber}</bdi>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function DepositCell({ order }: { order: CabinOrder }) {
  if (!order.depositStatus) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex flex-col items-start gap-1">
      <StatusBadge
        status={order.depositStatus}
        label={cabinDepositLabel(order.depositStatus)}
        tone={CABIN_DEPOSIT_TONES[order.depositStatus]}
      />
      {order.depositStatus !== "NOT_REQUIRED" ? (
        <span className="text-xs text-muted-foreground">
          عربون <Money amount={order.depositAmount} />
        </span>
      ) : null}
    </span>
  );
}

function AssignmentBadge({ state }: { state?: string | null }) {
  // ASSIGNED is the normal resting state, so it is not flagged on the list.
  if (!state || state === "ASSIGNED") return null;
  return (
    <StatusBadge
      status={state}
      label={
        <>
          {state === "OFFERING" ? <Clock className="size-3" aria-hidden="true" /> : null}
          {CABIN_ASSIGNMENT_LABELS[state] ?? state}
        </>
      }
      tone={CABIN_ASSIGNMENT_TONES[state] ?? "neutral"}
      dot={state !== "OFFERING"}
    />
  );
}

export default function AdminCabinOrdersPage() {
  const [status, setStatus] = useState<string>(() => {
    if (typeof window === "undefined") return ALL;
    const a = new URLSearchParams(window.location.search).get("attention");
    return isAttention(a) ? a : ALL;
  });
  const [processingId, setProcessingId] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  const { data, error, loading, refreshing, reload } = useAsync(
    async () =>
      ((await apiClient.get("/admin/cabin/orders", {
        params: isAttention(status) ? { attention: status } : status !== ALL ? { status } : {},
      })) as CabinOrder[] | null) ?? [],
    [status],
  );
  const orders = data ?? [];

  // A failed reload (e.g. right after confirming a deposit) keeps the previous rows; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const handleConfirmDeposit = async (order: CabinOrder) => {
    setProcessingId(order.id);
    try {
      await apiClient.confirmCabinOrderDeposit(order.id);
      toast.success("تم تأكيد العربون");
      void reload();
    } catch (e) {
      toast.error(`تعذّر تأكيد العربون: ${reason(e)}`);
    } finally {
      setProcessingId(null);
    }
  };


  const depositActions = (o: CabinOrder) => {
    if (!isDepositActionable(o.depositStatus)) return null;
    const busy = processingId === o.id;
    return (
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={busy || refreshing} onClick={() => void handleConfirmDeposit(o)}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          تأكيد العربون
        </Button>
      </div>
    );
  };

  const parties = (o: CabinOrder) => (
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-medium text-foreground">{o.manufacturer?.companyName ?? "لم يُسند بعد"}</span>
      <span className="truncate text-xs text-muted-foreground">العميل: {o.user?.name ?? "—"}</span>
    </span>
  );

  const dimensions = (o: CabinOrder) => {
    const d = cabinDimensions(o.configSnapshot);
    return d ? (
      <span className="whitespace-nowrap text-muted-foreground">
        <bdi dir="ltr">{d}</bdi> مم
      </span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );
  };

  const statusCell = (o: CabinOrder) => (
    <span className="flex flex-col items-start gap-1.5">
      <StatusBadge status={o.status} />
      <AssignmentBadge state={o.assignmentState} />
      {o.disputeOpenedAt ? <StatusBadge status="DISPUTED" label="نزاع مفتوح" tone="danger" /> : null}
      {o.financeRefundDueAt ? <StatusBadge status="REFUND_DUE" label="رد عربون مستحق" tone="warning" /> : null}
      {o.status === "CANCELLED" && o.cancelledBy === "CUSTOMER" ? <span className="text-xs text-muted-foreground">ألغاه العميل</span> : null}
      {o.status === "CANCELLED" && o.cancelledBy === "SYSTEM" ? <span className="text-xs text-muted-foreground">أُلغي تلقائيًا: لم يصل العربون</span> : null}
    </span>
  );

  return (
    <div>
      <PageHeader
        title="طلبات الكبائن"
        description="متابعة طلبات الكبائن وعرابينها وإسنادها للمصانع"
        actions={
          <Button variant="outline" asChild>
            <Link href="/dashboard/cabin-orders/deposits">
              <Wallet aria-hidden="true" />
              عربون الكبائن
            </Link>
          </Button>
        }
      />

      <div className="mb-4">
        <FilterTabs
          value={status}
          onChange={setStatus}
          ariaLabel="تصفية طلبات الكبائن حسب الحالة"
          options={[
            { value: ALL, label: "الكل" },
            ...STATUSES.map((s) => ({ value: s, label: arabicLabel(s) })),
            ...(Object.keys(ATTENTION) as Attention[]).map((a) => ({ value: a, label: ATTENTION[a] })),
          ]}
        />
      </div>

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <EscalationQueue orders={orders} />

          <ResponsiveTable
            data={orders}
            getRowKey={(o) => o.id}
            rowHref={(o) => `/dashboard/cabin-orders/${o.id}`}
            empty={
              <EmptyState
                icon={<Boxes />}
                title={
                  status === ALL
                    ? "لا توجد طلبات كبائن"
                    : status === "DISPUTED"
                      ? "لا توجد نزاعات مفتوحة"
                      : status === "ESCALATED"
                        ? "لا توجد طلبات تنتظر إسنادًا يدويًا"
                        : "لا توجد طلبات كبائن بهذه الحالة"
                }
                description={
                  status === ALL
                    ? "ستظهر طلبات الكبائن هنا فور أن يطلب العملاء تصميمًا."
                    : "جرّب اختيار حالة أخرى."
                }
                action={
                  status !== ALL ? (
                    <Button variant="outline" size="sm" onClick={() => setStatus(ALL)}>
                      عرض الكل
                    </Button>
                  ) : null
                }
              />
            }
            renderMobileCard={(o) => (
              <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm">
                <Link
                  href={`/dashboard/cabin-orders/${o.id}`}
                  className="flex flex-col gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="break-all font-mono text-sm font-semibold text-foreground">
                      <bdi dir="ltr">{o.orderNumber}</bdi>
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {o.manufacturer?.companyName ?? "لم يُسند بعد"} · العميل: {o.user?.name ?? "—"}
                    </span>
                  </div>
                  {statusCell(o)}
                  <dl className="grid grid-cols-1 gap-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">المقاسات</dt>
                      <dd>{dimensions(o)}</dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-muted-foreground">العربون</dt>
                      <dd>
                        <DepositCell order={o} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">الإجمالي</dt>
                      <dd className="font-semibold text-foreground">
                        <Money amount={o.total} />
                      </dd>
                    </div>
                  </dl>
                </Link>
                {isDepositActionable(o.depositStatus) ? (
                  <div className="flex items-center justify-end border-t border-border pt-3">{depositActions(o)}</div>
                ) : null}
              </div>
            )}
            columns={[
              {
                key: "number",
                header: "رقم الطلب",
                cell: (o) => (
                  <bdi dir="ltr" className="block max-w-[10rem] break-all font-mono text-xs">
                    {o.orderNumber}
                  </bdi>
                ),
                mobile: "title",
              },
              { key: "parties", header: "المصنع / العميل", cell: parties, mobile: "subtitle" },
              { key: "dims", header: "المقاسات", cell: dimensions },
              { key: "status", header: "الحالة", cell: statusCell, mobile: "badge" },
              { key: "deposit", header: "العربون", cell: (o) => <DepositCell order={o} /> },
              {
                key: "total",
                header: "الإجمالي",
                cell: (o) => <Money amount={o.total} className="font-semibold" />,
                className: "text-end",
              },
              {
                key: "actions",
                header: "إجراءات العربون",
                // Sits above the row link overlay so the buttons stay clickable.
                cell: (o) => <div className="relative z-10 w-fit">{depositActions(o)}</div>,
                mobile: "hidden",
              },
            ]}
          />
        </div>
      )}

      {confirmDialog}
    </div>
  );
}

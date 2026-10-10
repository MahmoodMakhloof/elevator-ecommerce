"use client";

import { useEffect, useState } from "react";
import { Loader2, Scale } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText, arabicLabel } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
} from "@/components/admin";

interface Disposition {
  id: string;
  entityType: "ServiceRequest" | "MaintenanceSubscription";
  entityId: string;
  status: string;
  heldAmount: number | string;
  pendingReceipts: number;
  refundAmount?: number | string | null;
  openedReason: string;
  openedAt: string;
  decisionNote?: string | null;
  refundReference?: string | null;
}

const ENTITY_LABEL: Record<Disposition["entityType"], string> = {
  ServiceRequest: "طلب خدمة",
  MaintenanceSubscription: "عقد صيانة",
};
const ENTITY_LINK: Record<Disposition["entityType"], (id: string) => string> = {
  ServiceRequest: (id) => `/dashboard/service-requests/${id}`,
  MaintenanceSubscription: (id) => `/dashboard/maintenance/${id}`,
};

/**
 * Cancelling a service request or maintenance contract after the customer
 * paid (or while a receipt was still unreviewed) opens a case here. No refund
 * rule exists for these flows, so nothing is refunded automatically: finance
 * decides — refund due (amount and why), retained (why), or no money ever
 * arrived — and then records the refund transfer.
 */
export default function FinancialReviewsPage() {
  const [statusFilter, setStatusFilter] = useState("open");
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ decision: "REFUND_DUE", amount: "", note: "", reference: "" });

  const { data, error, loading, refreshing, reload } = useAsync(async () => {
    const res = await apiClient.getFinancialDispositions(statusFilter);
    return (Array.isArray(res) ? res : []) as Disposition[];
  }, [statusFilter]);

  useEffect(() => {
    if (error) toast.error(data ? "تعذّر تحديث البيانات" : "تعذّر تحميل الحالات");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const run = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await fn();
      toast.success(done);
      setOpen(null);
      setForm({ decision: "REFUND_DUE", amount: "", note: "", reference: "" });
      reload();
    } catch (err) {
      toast.error(apiErrorText(err));
    } finally {
      setBusy(null);
    }
  };

  const decide = (d: Disposition) =>
    run(
      d.id,
      () =>
        apiClient.decideFinancialDisposition(d.id, {
          decision: form.decision as "REFUND_DUE" | "RETAINED" | "NO_FUNDS_RECEIVED",
          refundAmount: form.decision === "REFUND_DUE" ? Number(form.amount) : undefined,
          note: form.note.trim(),
        }),
      "تم تسجيل القرار",
    );

  const complete = (d: Disposition) =>
    run(d.id, () => apiClient.completeFinancialDisposition(d.id, form.reference.trim()), "تم تسجيل تحويل الاسترداد");

  const actions = (d: Disposition) => {
    if (d.status !== "AWAITING_REVIEW" && d.status !== "REFUND_DUE") return null;
    const isBusy = busy === d.id || refreshing;
    if (open !== d.id) {
      return (
        <Button size="sm" variant="outline" disabled={isBusy} onClick={() => setOpen(d.id)}>
          {d.status === "AWAITING_REVIEW" ? "اتخاذ قرار" : "تسجيل التحويل"}
        </Button>
      );
    }
    if (d.status === "REFUND_DUE") {
      return (
        <div className="flex min-w-56 flex-col gap-2">
          <Input
            placeholder="رقم مرجع التحويل"
            value={form.reference}
            onChange={(e) => setForm({ ...form, reference: e.target.value })}
          />
          <div className="flex gap-2">
            <Button size="sm" disabled={isBusy || form.reference.trim().length < 2} onClick={() => complete(d)}>
              {busy === d.id && <Loader2 className="animate-spin" aria-hidden="true" />}
              حفظ
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(null)}>إلغاء</Button>
          </div>
        </div>
      );
    }
    const needsAmount = form.decision === "REFUND_DUE";
    const valid = form.note.trim().length >= 3 && (!needsAmount || Number(form.amount) > 0);
    return (
      <div className="flex min-w-64 flex-col gap-2">
        <select
          aria-label="القرار"
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={form.decision}
          onChange={(e) => setForm({ ...form, decision: e.target.value })}
        >
          <option value="REFUND_DUE">مستحق الرد للعميل</option>
          <option value="RETAINED">يُحتفظ به</option>
          <option value="NO_FUNDS_RECEIVED">لم يصل مبلغ</option>
        </select>
        {needsAmount && (
          <Input
            inputMode="decimal"
            placeholder="المبلغ المستحق"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
        )}
        <Input
          placeholder="سبب القرار"
          value={form.note}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
        />
        <div className="flex gap-2">
          <Button size="sm" disabled={isBusy || !valid} onClick={() => decide(d)}>
            {busy === d.id && <Loader2 className="animate-spin" aria-hidden="true" />}
            حفظ القرار
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen(null)}>إلغاء</Button>
        </div>
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        title="مراجعة مبالغ الإلغاء"
        description="مبالغ أو إيصالات متبقية من طلبات خدمة وعقود صيانة اتلغت — محتاجة قرار من الحسابات"
      />
      <FilterTabs
        className="mb-4"
        value={statusFilter}
        onChange={setStatusFilter}
        ariaLabel="تصفية الحالات"
        options={[
          { value: "open", label: "مفتوحة" },
          ...["AWAITING_REVIEW", "REFUND_DUE", "REFUNDED", "RETAINED", "NO_FUNDS_RECEIVED"].map((v) => ({
            value: v,
            label: arabicLabel(v),
          })),
        ]}
      />
      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={data ?? []}
            getRowKey={(d) => d.id}
            empty={<EmptyState icon={<Scale />} title="لا توجد حالات" description="تظهر هنا المبالغ المتبقية بعد الإلغاء." />}
            columns={[
              {
                key: "held",
                header: "المبلغ المحتجز",
                cell: (d) => <Money amount={d.heldAmount} className="font-semibold" />,
                mobile: "title",
              },
              {
                key: "entity",
                header: "المصدر",
                cell: (d) => (
                  <a href={ENTITY_LINK[d.entityType](d.entityId)} className="text-primary hover:underline">
                    {ENTITY_LABEL[d.entityType]}
                  </a>
                ),
                mobile: "subtitle",
              },
              {
                key: "status",
                header: "الحالة",
                cell: (d) => <StatusBadge status={d.status} label={arabicLabel(d.status)} />,
                mobile: "badge",
              },
              {
                key: "pending",
                header: "إيصالات لم تُراجع",
                cell: (d) => (d.pendingReceipts > 0 ? <span className="font-medium text-warning-text">{d.pendingReceipts}</span> : "—"),
              },
              { key: "reason", header: "سبب الإلغاء", cell: (d) => <span className="text-sm">{d.openedReason}</span> },
              { key: "opened", header: "التاريخ", cell: (d) => <DateText value={d.openedAt} withTime /> },
              {
                key: "decision",
                header: "القرار",
                cell: (d) =>
                  d.decisionNote ? (
                    <span className="flex flex-col text-sm">
                      {d.refundAmount != null && <Money amount={d.refundAmount} />}
                      <span className="text-muted-foreground">{d.decisionNote}</span>
                      {d.refundReference && <bdi dir="ltr" className="font-mono text-xs">{d.refundReference}</bdi>}
                    </span>
                  ) : (
                    "—"
                  ),
              },
              { key: "actions", header: "الإجراءات", cell: actions },
            ]}
          />
        </div>
      )}
    </div>
  );
}

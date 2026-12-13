"use client";

/**
 * «السوق المُدار» (market.mode = MANAGED): the orders customers placed through Montra. Payment (receipt confirm /
 * reject goes through the same invoice as every Montra charge), pickup, delivery, the trader payable booked on
 * delivery, and paid-then-cancelled orders that need a refund. Cost, margin and the trader's identity stay here.
 */
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { PageHeader, Section, LoadingState, ErrorState, DateText, ResponsiveTable, StatusBadge, FilterTabs, usePrompt } from "@/components/admin";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { chargesAdminApi } from "@/lib/monetization";
import { FULFILMENT_AR, marketCompleteAdmin, type FulfilmentStatus, type ManagedDealRow } from "@/lib/market-complete";

const NEXT: Record<string, Array<"PICKED_UP" | "DELIVERED" | "CANCELLED">> = {
  PENDING_PICKUP: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["DELIVERED", "CANCELLED"],
};
const STEP_AR = { PICKED_UP: "اتسلّمت من المورّد", DELIVERED: "اتسلّمت للعميل", CANCELLED: "إلغاء" } as const;
const PAY_AR: Record<string, string> = { UNPAID: "لسه ما دفعش", RECEIPT_SUBMITTED: "إيصال بانتظار التأكيد", PAID: "اتدفع", VOID: "اتلغت الفاتورة" };
const PAY_TONE: Record<string, "success" | "warning" | "neutral" | "danger"> = { UNPAID: "neutral", RECEIPT_SUBMITTED: "warning", PAID: "success", VOID: "danger" };
const SETTLE_AR = { ON_DELIVERY: "بيتسجّل عند التسليم", BOOKED: "اتسجّل للمورّد", NONE: "—" } as const;
const QUEUES = [
  { value: "ACTIVE", label: "شغّالة" },
  { value: "AWAITING_PAYMENT", label: "بانتظار الدفع" },
  { value: "AWAITING_PICKUP", label: "مدفوعة وبانتظار الاستلام" },
  { value: "DELIVERED", label: "اتسلّمت" },
  { value: "REFUND_DUE", label: "مطلوب ردّ فلوس" },
  { value: "CANCELLED", label: "ملغية" },
];
const fmt = (n: number | null, cur: string | null) => (n === null ? "—" : `${n} ${cur ?? ""}`.trim());

export default function ManagedDealsPage() {
  return (
    <Suspense fallback={<LoadingState variant="detail" />}>
      <Deals />
    </Suspense>
  );
}

function Deals() {
  const initial = useSearchParams().get("queue");
  const [queue, setQueue] = useState(QUEUES.some((q) => q.value === initial) ? (initial as string) : "ACTIVE");
  const deals = useAsync(() => marketCompleteAdmin.managedDeals(queue), [queue]);
  const { prompt, dialog } = usePrompt();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      deals.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };
  const move = async (d: ManagedDealRow, status: "PICKED_UP" | "DELIVERED" | "CANCELLED") => {
    const note = await prompt({ title: STEP_AR[status], label: "ملاحظة (اختياري)", required: false });
    if (note === null) return;
    await run(d.id, () => marketCompleteAdmin.updateManagedDeal(d.id, { status, note: note || undefined }), status === "DELIVERED" ? "اتسلّمت واتسجّل مستحق المورّد" : "اتحدّثت");
  };
  const reject = async (d: ManagedDealRow) => {
    const reason = await prompt({ title: "رفض الإيصال", label: "السبب (بيوصل للعميل)", required: true });
    if (!reason || !d.payment.chargeId) return;
    await run(d.id, () => chargesAdminApi.reject(d.payment.chargeId!, reason), "اترفض الإيصال");
  };
  const c = deals.data?.counts;
  return (
    <div className="space-y-6">
      <PageHeader
        title="السوق المُدار"
        description="الطلبات اللي العملاء عملوها عن طريق مونترا: تأكيد الدفع، الاستلام من المورّد، التسليم للعميل، ومستحق المورّد اللي بيتسجّل عند التسليم. التكلفة والهامش واسم المورّد مش بيظهروا لعميل ولا لتاجر آخر."
      />
      {c ? (
        <p className="text-sm text-muted-foreground">بانتظار الدفع: {c.awaitingPayment} · بانتظار الاستلام: {c.awaitingPickup} · مطلوب ردّ فلوس: {c.refundDue}</p>
      ) : null}
      <Section title="صفقات مونترا المُدارة">
        <FilterTabs variant="segmented" value={queue} onChange={setQueue} options={QUEUES} />
        <div className="mt-4">
          {deals.error ? <ErrorState description={apiErrorText(deals.error)} onRetry={deals.reload} /> : !deals.data ? <LoadingState variant="list" count={4} /> : deals.data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">مفيش صفقات.</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted-foreground">
                {Object.entries(deals.data.totals).map(([cur, t]) => `${cur}: بيع ${t.sell} · تكلفة ${t.cost} · هامش ${t.margin} · لسه ما اتحصّلش ${t.awaitingPayment} (${t.deals} صفقة)`).join(" — ") || "—"}
              </p>
              <ResponsiveTable
                data={deals.data.items}
                getRowKey={(d) => d.id}
                columns={[
                  { key: "r", header: "الطلب", mobile: "title", cell: (d) => `${d.reference ?? "—"} · ${d.title ?? ""}` },
                  { key: "c", header: "العميل", mobile: "subtitle", cell: (d) => <span dir="ltr">{d.customer?.name ?? "—"} {d.customer?.phone ?? ""}</span> },
                  { key: "t", header: "المورّد", cell: (d) => (d.trader ? <span>{d.trader.companyName} <span dir="ltr">{d.trader.phone ?? ""}</span></span> : "—") },
                  { key: "m", header: "تكلفة / بيع / هامش", cell: (d) => `${fmt(d.costAmount, d.currency)} / ${fmt(d.sellAmount, d.currency)} / ${fmt(d.marginAmount, d.currency)}` },
                  { key: "p", header: "الدفع", mobile: "badge", cell: (d) => (
                    <div className="space-y-1">
                      <StatusBadge status={d.payment.status} tone={PAY_TONE[d.payment.status] ?? "neutral"} label={PAY_AR[d.payment.status] ?? d.payment.status} />
                      {d.payment.referenceCode ? <p className="text-xs text-muted-foreground" dir="ltr">{d.payment.referenceCode}</p> : null}
                      {d.payment.proofImageUrl ? <a className="text-xs underline" href={d.payment.proofImageUrl} target="_blank" rel="noreferrer">الإيصال</a> : null}
                    </div>
                  ) },
                  { key: "s", header: "التسليم", cell: (d) => (d.fulfilmentStatus ? <StatusBadge status={d.fulfilmentStatus} label={FULFILMENT_AR[d.fulfilmentStatus as FulfilmentStatus]} /> : "—") },
                  { key: "x", header: "مستحق المورّد", cell: (d) => (
                    <span className="text-xs">{SETTLE_AR[d.settlement.status]}{d.settlement.status !== "NONE" ? ` (${fmt(d.settlement.amount, d.currency)})` : ""}</span>
                  ) },
                  { key: "u", header: "آخر تحديث", cell: (d) => <DateText value={d.fulfilmentUpdatedAt ?? d.answeredAt} /> },
                  { key: "a", header: "", cell: (d) => (
                    <div className="flex flex-wrap gap-2">
                      {d.refundDue ? <StatusBadge status="REFUND_DUE" tone="danger" label="رُدّ فلوس العميل" /> : null}
                      {d.payment.status === "RECEIPT_SUBMITTED" && d.payment.chargeId ? (
                        <>
                          <Button size="sm" disabled={busy === d.id} onClick={() => run(d.id, () => chargesAdminApi.confirm(d.payment.chargeId!), "اتأكّد الدفع")}>تأكيد الإيصال</Button>
                          <Button size="sm" variant="outline" disabled={busy === d.id} onClick={() => reject(d)}>رفض</Button>
                        </>
                      ) : null}
                      {(NEXT[d.fulfilmentStatus ?? ""] ?? []).map((s) => (
                        <Button key={s} size="sm" variant={s === "CANCELLED" ? "outline" : "default"} disabled={busy === d.id || (s !== "CANCELLED" && d.payment.status !== "PAID")} onClick={() => move(d, s)}>{STEP_AR[s]}</Button>
                      ))}
                    </div>
                  ) },
                ]}
              />
            </>
          )}
        </div>
        {dialog}
      </Section>
    </div>
  );
}

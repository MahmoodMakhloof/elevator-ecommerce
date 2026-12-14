"use client";

/**
 * «فني فوري»: one instant job. Timeline, the waves it was offered in, the
 * technician's report and the payment (mismatch flagged), plus the admin
 * actions: cancel, send out again (before arrival), confirm arrival for a
 * customer who does not answer. The dispatch and money rules stay server-side.
 */

import { useParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateText, ErrorState, LoadingState, PageHeader, Section, usePrompt } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { money } from "@/lib/market";
import { DISPUTE_RESOLUTION_AR, INSTANT_STATE_AR, providersAdmin, type DisputeResolution, type InstantState } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";

const EVENT_AR: Record<string, string> = {
  CREATED: "أُنشئ الطلب",
  ACCEPTED: "قبل الفني",
  EN_ROUTE: "الفني في الطريق",
  ARRIVAL_CLAIMED: "الفني قال إنه وصل",
  ARRIVED: "تأكد الوصول",
  REPORTED: "أُرسل تقرير الزيارة",
  PAID: "تأكد الدفع",
  FELL_BACK: "تحوّل إلى عروض",
  CANCELLED: "أُلغي",
  DISPUTED: "فُتح نزاع",
  SETTLED: "تمت التسوية",
};
const WHO_AR: Record<string, string> = { CUSTOMER: "العميل", PROVIDER: "الفني" };

export default function InstantJobAdminPage() {
  const { id } = useParams<{ id: string }>();
  const j = useAsync(() => providersAdmin.instantJob(id), [id]);
  const { prompt, dialog } = usePrompt();
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      j.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };

  if (j.error) return <ErrorState error={j.error} onRetry={j.reload} />;
  if (!j.data) return <LoadingState variant="detail" />;
  const v = j.data;
  const state = v.state as InstantState;
  const resolve = async (resolution: DisputeResolution) => {
    let amount: number | undefined;
    if (resolution === "ADJUST") {
      const a = await prompt({
        title: "تعديل المبلغ",
        label: "المبلغ الصحيح",
        required: true,
        requiredMessage: "المبلغ مطلوب",
        inputMode: "decimal",
        dir: "ltr",
        validate: (x) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? null : "أدخل مبلغًا صحيحًا"),
      });
      if (a == null) return;
      amount = Number(a);
    }
    const note = await prompt({ title: DISPUTE_RESOLUTION_AR[resolution], label: "ملاحظة القرار", required: true, requiredMessage: "الملاحظة مطلوبة", multiline: true });
    if (!note) return;
    await run(() => providersAdmin.instantResolveDispute(v.job.id, { resolution, amount, note }), "تم حسم النزاع");
  };
  const live = ["DISPATCHING", "ACCEPTED", "EN_ROUTE", "ARRIVED", "REPORTED", "DISPUTED"].includes(state);
  const pay = v.job.payment;
  return (
    <div className="space-y-5">
      <PageHeader
        title={`${v.job.reference} — ${v.job.title}`}
        description={`${v.job.category?.nameAr ?? ""} · ${v.job.user?.name ?? ""} · ${v.provider ? `الفني: ${v.provider.displayName}` : "بلا فني"}`}
        backHref="/dashboard/providers/instant"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{INSTANT_STATE_AR[state] ?? state}</Badge>
            {["ACCEPTED", "EN_ROUTE"].includes(state) && <Button variant="outline" onClick={() => run(() => providersAdmin.instantReassign(v.job.id), "أُعيد إرسال الطلب")}>إعادة التوزيع</Button>}
            {["ACCEPTED", "EN_ROUTE"].includes(state) && <Button variant="outline" onClick={() => run(() => providersAdmin.instantForceArrival(v.job.id), "تم تأكيد الوصول")}>تأكيد الوصول عن العميل</Button>}
            {live && (
              <Button
                variant="destructive"
                onClick={async () => {
                  const r = await prompt({ title: "إلغاء الطلب", label: "السبب", required: true, requiredMessage: "السبب مطلوب", multiline: true });
                  if (r) await run(() => providersAdmin.instantCancel(v.job.id, r), "أُلغي الطلب");
                }}
              >
                إلغاء
              </Button>
            )}
          </div>
        }
      />
      <Section title="المسار">
        <ol className="space-y-1 text-sm">
          {v.timeline.map((t: any) => (
            <li key={t.event}>
              {EVENT_AR[t.event] ?? t.event} · <DateText value={t.at} withTime />
            </li>
          ))}
        </ol>
        {v.cancelReason && <p className="mt-2 text-sm text-muted-foreground">سبب الإلغاء ({v.cancelledBy}): {v.cancelReason}</p>}
        {v.job.addressLine && <p className="mt-2 text-sm">العنوان: {v.job.addressLine}</p>}
      </Section>
      <Section title={`الموجات (${v.dispatches.length})`}>
        {v.dispatches.length === 0 ? (
          <p className="text-sm text-muted-foreground">لم يُرسل إلى أحد بعد.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {v.dispatches.map((d: any, i: number) => (
              <li key={i}>
                الموجة {d.wave} · {d.provider?.displayName}
                {d.distanceKm != null ? ` · ${Number(d.distanceKm).toFixed(1)} كم` : ""}
                {d.acceptedAt ? " · قبل" : d.declinedAt ? " · اعتذر" : " · لم يرد"}
              </li>
            ))}
          </ul>
        )}
      </Section>
      {v.job.report && (
        <Section title="تقرير الزيارة">
          <p className="whitespace-pre-line text-sm">{v.job.report.findings}</p>
          {v.job.report.workDone && <p className="whitespace-pre-line text-sm text-muted-foreground">{v.job.report.workDone}</p>}
          <p className="mt-2 text-sm font-medium">الإجمالي: {money(v.job.report.total, v.job.report.currency)}</p>
        </Section>
      )}
      {pay && (
        <Section title="الدفع">
          <p className="text-sm">
            طريقة الدفع: {pay.method ?? "—"} · المُبلَّغ في التقرير {money(pay.amountReported, pay.currency)} · المؤكَّد {pay.amountConfirmed == null ? "—" : money(pay.amountConfirmed, pay.currency)} · أكّده {pay.confirmedBy ?? "—"}
          </p>
          {pay.mismatch && <Badge variant="destructive">المبلغ المؤكد يختلف عن التقرير: راجع الطلب</Badge>}
        </Section>
      )}
      {v.paymentMode === "THROUGH_MONTRA" && (
        <Section title="الدفع عبر مونترا">
          {v.montraPayment ? (
            <p className="text-sm">
              حالة الدفعة: {v.montraPayment.status} · المبلغ {money(v.montraPayment.amount, v.job.payment?.currency ?? "EGP")} · الطريقة {v.montraPayment.method ?? "—"} · مرجع <bdi dir="ltr">{v.montraPayment.referenceCode}</bdi>
              {v.montraPayment.refundAmount ? ` · أُعيد للعميل ${money(v.montraPayment.refundAmount, v.job.payment?.currency ?? "EGP")}` : ""}
              {v.montraPayment.rejectionReason ? ` · آخر رفض: ${v.montraPayment.rejectionReason}` : ""}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">لم يبدأ العميل الدفع بعد.</p>
          )}
          {v.montraPayment?.proofImageUrl && <a href={v.montraPayment.proofImageUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">عرض الإيصال</a>}
        </Section>
      )}
      {state === "DISPUTED" && (
        <Section title="نزاع مفتوح">
          <p className="text-sm">
            فتحه: {WHO_AR[v.disputedBy] ?? v.disputedBy ?? "—"}
            {v.disputeFrom ? ` · من حالة ${INSTANT_STATE_AR[v.disputeFrom as InstantState] ?? v.disputeFrom}` : ""}
            {v.disputedAt ? <> · <DateText value={v.disputedAt} withTime /></> : null}
          </p>
          {v.disputeReason && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{v.disputeReason}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => resolve("CONFIRM")}>{DISPUTE_RESOLUTION_AR.CONFIRM}</Button>
            <Button variant="outline" onClick={() => resolve("ADJUST")}>{DISPUTE_RESOLUTION_AR.ADJUST}</Button>
            <Button variant="destructive" onClick={() => resolve("CANCEL")}>{DISPUTE_RESOLUTION_AR.CANCEL}</Button>
            {v.paymentMode === "THROUGH_MONTRA" && <Button variant="destructive" onClick={() => resolve("REFUND")}>{DISPUTE_RESOLUTION_AR.REFUND}</Button>}
          </div>
        </Section>
      )}
      {v.disputeResolution && state !== "DISPUTED" && (
        <Section title="قرار النزاع">
          <p className="text-sm">{DISPUTE_RESOLUTION_AR[v.disputeResolution as DisputeResolution] ?? v.disputeResolution}</p>
        </Section>
      )}
      {v.settlement && (
        <Section title="التسوية">
          <p className="text-sm">
            الإجمالي {money(v.settlement.gross, v.settlement.currency)} · أساس العمولة {money(v.settlement.commissionBase, v.settlement.currency)} · النسبة {v.settlement.commissionPercent}% · العمولة {money(v.settlement.commissionAmount, v.settlement.currency)} · صافي الفني {money(v.settlement.netToProvider, v.settlement.currency)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            <DateText value={v.settlement.settledAt} withTime />
            {v.settlement.walletTxId ? " · أُضيف صافي الفني إلى محفظته" : v.settlement.platformChargeId ? " · صدرت فاتورة عمولة" : " · بلا عمولة"}
          </p>
        </Section>
      )}
      {dialog}
    </div>
  );
}

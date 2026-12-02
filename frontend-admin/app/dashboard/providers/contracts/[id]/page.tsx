"use client";

/** OWNER: agent "COMPLETE-SERVICES". One maintenance contract: terms, both parties, the visit log; admin cancel. */

import { useParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateText, ErrorState, LoadingState, PageHeader, Section, usePrompt } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { money } from "@/lib/market";
import { CONTRACT_STATUS_AR, VISIT_STATUS_AR, providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";

export default function ServiceContractAdminPage() {
  const { id } = useParams<{ id: string }>();
  const c = useAsync(() => providersAdmin.contract(id) as Promise<any>, [id]);
  const { prompt, dialog } = usePrompt();

  if (c.error) return <ErrorState error={c.error} onRetry={c.reload} />;
  if (!c.data) return <LoadingState variant="detail" />;
  const v = c.data;
  const cancel = async () => {
    const reason = await prompt({ title: "إلغاء العقد", label: "السبب (يصل للطرفين)", required: true, requiredMessage: "السبب مطلوب", multiline: true });
    if (!reason) return;
    try {
      await providersAdmin.cancelContract(v.id, reason);
      toast.success("أُلغي العقد");
      c.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title={`${v.reference} — ${v.provider?.displayName ?? ""}`}
        description={`${v.buildingAddress} · ${CONTRACT_STATUS_AR[v.status] ?? v.status}`}
        backHref="/dashboard/providers/contracts"
        actions={v.status === "ACTIVE" ? <Button variant="destructive" onClick={cancel}>إلغاء العقد</Button> : undefined}
      />
      <Section title="الشروط">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          <li>المصاعد: {v.elevatorsCount}{v.brand ? ` (${v.brand})` : ""}</li>
          <li>الزيارات: {v.visitsPerMonth} شهريًا</li>
          <li>السعر الشهري: {money(v.monthlyPrice, v.currency, v.currencyDecimals)} — الإجمالي {money(v.totalValue, v.currency, v.currencyDecimals)}</li>
          <li>المدة: {v.months} شهرًا (<DateText value={v.startDate} /> → <DateText value={v.endDate} />)</li>
          <li>التحصيل: {v.billing === "IN_APP" ? "داخل التطبيق (لم يُفعَّل الدفع بعد)" : "خارج المنصة (السعر مسجّل فقط)"}</li>
          <li>العميل: {v.customerContact?.name ?? "—"} <bdi dir="ltr">{v.customerContact?.phone ?? ""}</bdi></li>
          {v.terms && <li className="whitespace-pre-line sm:col-span-2">الشروط: {v.terms}</li>}
          {v.cancelReason && <li className="text-destructive sm:col-span-2">سبب الإلغاء ({v.cancelledBy}): {v.cancelReason}</li>}
        </ul>
      </Section>
      <Section title={`الزيارات — مؤكدة ${v.summary?.confirmed ?? 0} من ${v.summary?.total ?? 0}`}>
        <ul className="space-y-2">
          {(v.visits ?? []).map((x: any) => (
            <li key={x.id} className="rounded border p-2 text-sm">
              <div className="flex items-center justify-between">
                <span>#{x.seq} · <DateText value={x.dueDate} />{x.visitedAt && <> · تمت <DateText value={x.visitedAt} /></>}</span>
                <Badge variant="outline">{VISIT_STATUS_AR[x.status] ?? x.status}{x.confirmedBy === "AUTO" ? " (تلقائيًا)" : ""}</Badge>
              </div>
              {x.notes && <p className="text-muted-foreground">{x.notes}</p>}
              {(x.issues ?? []).map((i: any) => <p key={i.index}>• {i.title}{i.needsPart ? " — يحتاج قطعة" : ""}{i.partRequestId ? " (طُلبت في السوق)" : ""}</p>)}
              {x.disputeNote && <p className="text-warning">اعتراض: {x.disputeNote}</p>}
            </li>
          ))}
        </ul>
      </Section>
      {dialog}
    </div>
  );
}

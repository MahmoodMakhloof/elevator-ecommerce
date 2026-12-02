"use client";

/** OWNER: agent "PROVIDERS". Provider subscriptions: bank-transfer receipts to approve or reject (finance/admin). */

import { useState } from "react";
import Link from "next/link";
import { CreditCard } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, usePrompt } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { money } from "@/lib/market";
import { SUB_STATUS_AR, providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "../_nav";

export default function ProviderSubscriptionsPage() {
  const [status, setStatus] = useState("RECEIPT_SUBMITTED");
  const [page, setPage] = useState(1);
  const list = useAsync(() => providersAdmin.subscriptions({ status, page, limit: 30 }) as Promise<{ items: any[]; total: number }>, [status, page]);
  const { prompt, dialog } = usePrompt();
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  return (
    <div className="space-y-5">
      <PageHeader title="اشتراكات مقدّمي الخدمة" description="راجع إيصالات التحويل البنكي ثم فعّل الاشتراك أو ارفضه بسبب يقرؤه مقدّم الخدمة. الدفع من المحفظة يُفعَّل تلقائيًا." />
      <ServicesNav />
      <FilterTabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={Object.entries(SUB_STATUS_AR).map(([value, label]) => ({ value, label }))} />
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.items.length ? (
        <EmptyState icon={<CreditCard className="size-6" />} title="لا توجد اشتراكات هنا" />
      ) : (
        <>
          <ul className="space-y-3">
            {list.data.items.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-card p-4">
                <div className="space-y-1 text-sm">
                  <p className="font-semibold">
                    {s.referenceCode} · {money(s.amount, s.currency)} · {s.months} شهر · {s.method === "WALLET" ? "محفظة" : "تحويل بنكي"}
                  </p>
                  <p className="text-muted-foreground">
                    <Link className="hover:underline" href={`/dashboard/providers/${s.provider?.id}`}>{s.provider?.displayName}</Link> · {s.provider?.user?.name} · <span dir="ltr">{s.provider?.user?.loginPhone ?? ""}</span> · <DateText value={s.createdAt} withTime />
                  </p>
                  {s.proofImageUrl && <a className="text-primary underline" href={s.proofImageUrl} target="_blank" rel="noopener noreferrer">عرض الإيصال</a>}
                  {s.rejectionReason && <p className="text-destructive">سبب الرفض: {s.rejectionReason}</p>}
                  {s.endsAt && <p>ساري حتى <DateText value={s.endsAt} /></p>}
                </div>
                {s.status === "RECEIPT_SUBMITTED" && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => run(() => providersAdmin.approveSubscription(s.id), "تم تفعيل الاشتراك")}>تأكيد وتفعيل</Button>
                    <Button size="sm" variant="outline" onClick={async () => { const r = await prompt({ title: "رفض الإيصال", label: "السبب (يقرؤه مقدّم الخدمة)", required: true, requiredMessage: "السبب مطلوب", multiline: true }); if (r) await run(() => providersAdmin.rejectSubscription(s.id, r), "تم الرفض"); }}>رفض</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={30} total={list.data.total} onPageChange={setPage} />
        </>
      )}
      {dialog}
    </div>
  );
}

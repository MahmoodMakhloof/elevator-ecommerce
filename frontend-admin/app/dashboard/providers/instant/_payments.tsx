"use client";

/** «المدفوعات»: customers' bank-transfer receipts for instant jobs paid through Montra. ADMIN or FINANCE confirms each (the job goes to PAID) or rejects it. */

import { useState } from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateText, EmptyState, ErrorState, LoadingState, Pagination, useConfirm } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { money } from "@/lib/market";
import { providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";

export function PaymentsView() {
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const list = useAsync(() => providersAdmin.instantPayments({ page, limit: 30 }), [page]);
  const run = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(id);
    try {
      await fn();
      toast.success(ok);
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (!list.data) return <LoadingState variant="table" />;
  if (!list.data.items.length) return <EmptyState icon={<Receipt className="size-6" />} title="لا إيصالات بانتظار التأكيد" description="تظهر هنا إيصالات التحويل البنكي التي رفعها العملاء لطلبات الدفع عبر مونترا." />;
  return (
    <>
      <ul className="space-y-2" aria-busy={list.loading}>
        {list.data.items.map((c) => (
          <li key={c.id} className="rounded-lg border bg-card p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <p className="m-0 truncate font-medium">
                  {c.job ? (
                    <Link href={`/dashboard/providers/instant/${c.job.id}`} className="underline">{c.job.reference}</Link>
                  ) : "—"}{" "}
                  — {c.job?.title ?? ""}
                </p>
                <p className="m-0 text-xs text-muted-foreground">
                  {c.job?.user?.name ?? "—"} · المبلغ {money(c.amount, c.currency)} · مرجع التحويل <bdi dir="ltr">{c.referenceCode}</bdi>
                </p>
                {c.proofImageUrl && (
                  <a href={c.proofImageUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline">عرض الإيصال</a>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">بانتظار التأكيد</Badge>
                {c.updatedAt && <DateText value={c.updatedAt} withTime />}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="destructive" disabled={busy === c.id} onClick={async () => {
                const { confirmed, reason } = await confirm({ title: "رفض الإيصال؟", description: "يعود الطلب «بانتظار الدفع» ويُبلَّغ العميل بالسبب ليرفع إيصالًا آخر أو يدفع من المحفظة.", confirmLabel: "رفض", tone: "destructive", reasonRequired: true, reasonLabel: "سبب الرفض" });
                if (confirmed && reason?.trim()) void run(c.id, () => providersAdmin.instantRejectPayment(c.id, reason.trim()), "رُفض الإيصال");
              }}>رفض</Button>
              <Button size="sm" variant="success" disabled={busy === c.id} onClick={() => void run(c.id, () => providersAdmin.instantConfirmPayment(c.id), "تم تأكيد الدفع وانتقل الطلب إلى «مدفوع»")}>تأكيد</Button>
            </div>
          </li>
        ))}
      </ul>
      <Pagination page={page} pageSize={30} total={list.data.total} onPageChange={setPage} pageSizeOptions={[30]} />
      {confirmDialog}
    </>
  );
}

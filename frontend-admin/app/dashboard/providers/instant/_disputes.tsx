"use client";

/** «النزاعات»: instant jobs a customer or a technician objected to. An admin or finance decides each on its page. */

import { useState } from "react";
import Link from "next/link";
import { Scale } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DateText, EmptyState, ErrorState, LoadingState, Pagination } from "@/components/admin";
import { money } from "@/lib/market";
import { providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";

export function DisputesView() {
  const [page, setPage] = useState(1);
  const list = useAsync(() => providersAdmin.instantJobs({ state: "DISPUTED", page, limit: 30 }), [page]);
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (!list.data) return <LoadingState variant="table" />;
  if (!list.data.items.length) return <EmptyState icon={<Scale className="size-6" />} title="لا نزاعات مفتوحة" description="تظهر هنا الطلبات التي اعترض عليها العميل أو الفني خلال مهلة الاعتراض." />;
  return (
    <>
      <ul className="space-y-2" aria-busy={list.loading}>
        {list.data.items.map((r) => (
          <li key={r.id}>
            <Link href={`/dashboard/providers/instant/${r.job.id}`} className="block rounded-lg border bg-card p-3 hover:bg-muted/40">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="m-0 truncate font-medium">{r.job.reference} — {r.job.title}</p>
                  <p className="m-0 text-xs text-muted-foreground">
                    {r.job.user?.name ?? "—"} ↔ {r.provider?.displayName ?? "—"}
                    {r.job.payment?.amountConfirmed != null ? ` · المدفوع ${money(r.job.payment.amountConfirmed, r.job.payment.currency)}` : r.job.report ? ` · التقرير ${money(r.job.report.total, r.job.payment?.currency ?? "EGP")}` : ""}
                  </p>
                  {r.disputeReason && <p className="m-0 text-sm">«{r.disputeReason}»</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="destructive">{r.disputedBy === "PROVIDER" ? "اعتراض الفني" : "اعتراض العميل"}</Badge>
                  <Badge variant="secondary">{r.disputeFrom === "REPORTED" ? "قبل الدفع" : "بعد الدفع"}</Badge>
                  <DateText value={r.disputedAt ?? r.updatedAt} />
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Pagination page={page} pageSize={30} total={list.data.total} onPageChange={setPage} pageSizeOptions={[30]} />
    </>
  );
}

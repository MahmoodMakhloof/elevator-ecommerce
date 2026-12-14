"use client";

/**
 * «التسويات»: the money statement of settled instant jobs (gross, Montra's commission,
 * what the technician keeps) and the KPIs of the period. Read-only: a settlement is the
 * ledger row created exactly once when a paid job's dispute window passes.
 */

import { useState } from "react";
import { Banknote, ClipboardCheck, Hourglass, ReceiptText, Scale } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateText, EmptyState, ErrorState, LoadingState, Pagination, ResponsiveTable, StatCard } from "@/components/admin";
import { money } from "@/lib/market";
import { providersAdmin, type InstantSettlement } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";

export function SettlementsView() {
  const [range, setRange] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);
  const res = useAsync(() => providersAdmin.instantSettlements({ from: range.from || undefined, to: range.to || undefined, page, limit: 30 }), [range, page]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1"><Label htmlFor="s-from">من</Label><Input id="s-from" type="date" value={range.from} onChange={(e) => { setRange({ ...range, from: e.target.value }); setPage(1); }} /></div>
        <div className="space-y-1"><Label htmlFor="s-to">إلى</Label><Input id="s-to" type="date" value={range.to} onChange={(e) => { setRange({ ...range, to: e.target.value }); setPage(1); }} /></div>
        <p className="m-0 text-xs text-muted-foreground">الافتراضي: آخر 30 يومًا. تُحتسب العمولة من المبلغ الذي أكده العميل وفق أساس الحساب في الإعدادات.</p>
      </div>
      {res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : !res.data ? (
        <LoadingState variant="cards" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="طلبات سُوّيت" value={res.data.kpis.settled} hint={`منها ${res.data.kpis.billed} بفاتورة عمولة`} icon={<ClipboardCheck className="size-5" />} />
            <StatCard label="بانتظار انتهاء مهلة الاعتراض" value={res.data.kpis.awaitingSettlement} icon={<Hourglass className="size-5" />} />
            <StatCard label="نزاعات مفتوحة" value={res.data.kpis.openDisputes} tone={res.data.kpis.openDisputes ? "danger" : "neutral"} icon={<Scale className="size-5" />} />
            <StatCard
              label="مستحقات مونترا غير المسددة"
              value={res.data.kpis.openDues.map((d) => money(d.total, d.currency)).join(" · ") || "—"}
              hint={res.data.kpis.openDues.map((d) => `${d.count} فاتورة`).join(" · ") || "لا فواتير مفتوحة"}
              icon={<ReceiptText className="size-5" />}
            />
          </div>
          {res.data.kpis.byCurrency.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {res.data.kpis.byCurrency.map((c) => (
                <StatCard
                  key={c.currency}
                  label={`الفترة (${c.currency})`}
                  value={`${money(c.commission, c.currency)} عمولة`}
                  hint={`إجمالي ${money(c.gross, c.currency)} · صافي الفنيين ${money(c.net, c.currency)} · ${c.jobs} طلب`}
                  icon={<Banknote className="size-5" />}
                />
              ))}
            </div>
          )}
          <ResponsiveTable<InstantSettlement>
            data={res.data.items}
            getRowKey={(r) => r.id}
            rowHref={(r) => `/dashboard/providers/instant/${r.jobId}`}
            empty={<EmptyState icon={<Banknote className="size-6" />} title="لا تسويات في هذه الفترة" description="تظهر هنا بعد مرور مهلة الاعتراض على طلبات فورية مدفوعة." />}
            columns={[
              { key: "ref", header: "الطلب", cell: (r) => `${r.job.reference} — ${r.job.title}`, mobile: "title" },
              { key: "prov", header: "الفني", cell: (r) => r.provider?.displayName ?? "—", mobile: "subtitle" },
              { key: "gross", header: "المبلغ", cell: (r) => money(r.gross, r.currency), className: "text-end" },
              { key: "base", header: "أساس العمولة", cell: (r) => money(r.commissionBase, r.currency), className: "text-end", mobile: "hidden" },
              { key: "pct", header: "النسبة", cell: (r) => `${r.commissionPercent ?? 0}%`, className: "text-end", mobile: "hidden" },
              { key: "comm", header: "العمولة", cell: (r) => (r.platformChargeId ? money(r.commissionAmount, r.currency) : "بلا عمولة"), className: "text-end" },
              { key: "net", header: "صافي الفني", cell: (r) => money(r.netToProvider, r.currency), className: "text-end" },
              { key: "at", header: "التسوية", cell: (r) => <DateText value={r.settledAt} />, mobile: "badge" },
            ]}
          />
          <Pagination page={page} pageSize={30} total={res.data.total} onPageChange={setPage} pageSizeOptions={[30]} />
        </>
      )}
    </div>
  );
}

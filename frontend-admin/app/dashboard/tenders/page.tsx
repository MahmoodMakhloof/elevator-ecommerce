"use client";

import { useTenderServiceLabel } from "@/lib/tender-services";
import { useState } from "react";
import Link from "next/link";
import { FileStack, Gavel, Receipt } from "lucide-react";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  SearchInput,
  StatCard,
  StatusBadge,
} from "@/components/admin";
import { TENDER_STATUS_LABELS, fmtAmount, tendersAdminApi } from "@/lib/tenders";

interface Row {
  id: string;
  reference: string;
  title: string;
  services: string[];
  countryCode: string;
  status: string;
  deadline: string;
  createdAt: string;
  creationFee: number;
  currency: string;
  participantsCount: number;
  bidsCount: number;
  hidden: boolean;
  customer: { id: string; name: string; proCompanyName?: string | null } | null;
}

/** All tenders with moderation state; bid amounts are never listed here. */
export default function TendersAdminPage() {
  const serviceLabel = useTenderServiceLabel();
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const list = useAsync(
    () => tendersAdminApi.list({ status: status === "all" || status === "hidden" ? undefined : status, hidden: status === "hidden" ? "true" : undefined, q: q || undefined }),
    [status, q],
  );
  const kpis = useAsync(() => tendersAdminApi.kpis({ days: 30 }), []);
  const rows: Row[] = list.data?.items ?? [];
  const k = kpis.data;

  return (
    <div>
      <PageHeader
        title="المناقصات"
        description="مناقصات العملاء: الإشراف، الإخفاء والإلغاء مع الاسترداد. العروض مغلقة حتى الموعد النهائي: تظهر هنا الأعداد فقط."
        actions={
          <Button asChild variant="outline">
            <Link href="/dashboard/tenders/payments">
              <Receipt aria-hidden="true" />
              إيصالات الرسوم
            </Link>
          </Button>
        }
      />
      {k && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="مناقصات أُنشئت (30 يومًا)" value={k.created} icon={<FileStack />} />
          <StatCard label="مفتوحة الآن" value={k.byStatus?.OPEN ?? 0} icon={<Gavel />} tone="success" />
          <StatCard label="نسبة الترسية" value={k.awardRate == null ? "—" : `${k.awardRate}%`} hint={`${k.awarded} ترسية من ${k.closedOrExpired}`} />
          <StatCard label="إيصالات بانتظار المراجعة" value={k.receiptsPending} icon={<Receipt />} tone={k.receiptsPending ? "warning" : "neutral"} />
          <StatCard label="شركات انضمت (30 يومًا)" value={k.companiesJoined} />
          <StatCard label="عروض مقدَّمة (30 يومًا)" value={k.bidsSubmitted} />
          <StatCard
            label="رسوم محصّلة (30 يومًا)"
            value={(k.feesCollected ?? []).map((f: { currency: string; purpose: string; amount: number }) => `${f.purpose === "CREATION" ? "إنشاء" : "دخول"}: ${fmtAmount(f.amount, f.currency)}`).join(" · ") || "—"}
          />
          <StatCard label="مبالغ مستردة (30 يومًا)" value={(k.refunds ?? []).map((r: { currency: string; amount: number }) => fmtAmount(r.amount, r.currency)).join(" · ") || "—"} />
          {/* Seriousness and after-award KPIs (COMPLETE-SERVICES). */}
          <StatCard label="مناقصات بحجم مشروع مُعبّأ" value={k.scaleFilledRate == null ? "—" : `${k.scaleFilledRate}%`} hint="نوع المبنى أو الأدوار أو المصاعد أو القيمة" />
          <StatCard label="متوسط نسبة الترسية للعملاء" value={k.customers?.avgAwardRate == null ? "—" : `${k.customers.avgAwardRate}%`} hint={`عملاء لهم سجل: ${k.customers?.withHistory ?? 0}`} />
          <StatCard
            label="«المشروع ماشي؟» (30 يومًا)"
            value={k.followUp?.asked ?? 0}
            hint={`العملاء: يسير ${k.followUp?.owner?.ON_TRACK ?? 0} · متأخر ${k.followUp?.owner?.DELAYED ?? 0} · متوقف ${k.followUp?.owner?.STOPPED ?? 0} — الشركات: يسير ${k.followUp?.company?.ON_TRACK ?? 0} · متأخر ${k.followUp?.company?.DELAYED ?? 0} · متوقف ${k.followUp?.company?.STOPPED ?? 0}`}
          />
          <StatCard label="تقييم الشركات للعملاء" value={k.customerRatings?.count ?? 0} hint={k.customerRatings?.average ? `المتوسط ${k.customerRatings.average}/5` : undefined} />
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterTabs
          value={status}
          onChange={setStatus}
          ariaLabel="تصفية المناقصات حسب الحالة"
          options={[{ value: "all", label: "الكل" }, ...Object.entries(TENDER_STATUS_LABELS).map(([value, label]) => ({ value, label })), { value: "hidden", label: "مخفية" }]}
        />
        <SearchInput value={q} onChange={setQ} debounceMs={300} placeholder="بحث بالعنوان أو المرجع" />
      </div>
      {list.loading && !list.data ? (
        <LoadingState variant="table" />
      ) : list.error && !list.data ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <div className={cn("transition-opacity", list.refreshing && "opacity-60")}>
          <ResponsiveTable
            data={rows}
            getRowKey={(r) => r.id}
            empty={<EmptyState icon={<Gavel />} title="لا توجد مناقصات" description="تظهر هنا مناقصات العملاء." />}
            columns={[
              {
                key: "title",
                header: "المناقصة",
                mobile: "title",
                cell: (r) => (
                  <Link href={`/dashboard/tenders/${r.id}`} className="flex flex-col">
                    <span className="font-medium text-primary hover:underline">{r.title}</span>
                    <span className="text-xs text-muted-foreground">
                      <bdi dir="ltr">{r.reference}</bdi> · {r.services.map((s) => serviceLabel(s)).join("، ")} · {r.countryCode}
                    </span>
                  </Link>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                mobile: "badge",
                cell: (r) => (
                  <span className="flex flex-col gap-1">
                    <StatusBadge status={r.status} label={TENDER_STATUS_LABELS[r.status]} />
                    {r.hidden && <StatusBadge status="REJECTED" label="مخفية" />}
                  </span>
                ),
              },
              { key: "customer", header: "العميل", cell: (r) => r.customer?.proCompanyName || r.customer?.name || "—" },
              { key: "counts", header: "شركات / عروض", cell: (r) => `${r.participantsCount} / ${r.bidsCount}` },
              { key: "deadline", header: "الموعد النهائي", cell: (r) => <DateText value={r.deadline} withTime /> },
              { key: "created", header: "أُنشئت", cell: (r) => <DateText value={r.createdAt} /> },
            ]}
          />
        </div>
      )}
    </div>
  );
}

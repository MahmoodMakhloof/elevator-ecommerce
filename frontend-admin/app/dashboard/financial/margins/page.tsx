"use client";

import { useState } from "react";
import Link from "next/link";
import { Scale } from "lucide-react";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, Money, PageHeader, ResponsiveTable, StatCard } from "@/components/admin";
import { commerceAdminApi } from "@/lib/commerce";

/**
 * One supplier selection (docs/SUPPLIER_SELECTION.md): the customer price is
 * computed on the pricing engine's supplier, and assignment always tries that
 * supplier first. Displayed margin = what the price implied; actual = what the
 * assigned sub-orders earn.
 */
export default function MarginReportPage() {
  const [filter, setFilter] = useState("all");
  const { data, error, loading, refreshing, reload } = useAsync(() => commerceAdminApi.marginReport({ onlyChanged: filter === "changed", onlyNegative: filter === "negative" }), [filter]);

  return (
    <div>
      <PageHeader title="الهامش المعروض والفعلي" description="الهامش الذي بُني عليه سعر العميل مقابل الهامش بعد إسناد الطلب للمورد الفعلي." />
      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <div className={cn("space-y-4 transition-opacity", refreshing && "opacity-60")}>
          <div className="grid gap-3 sm:grid-cols-5">
            <StatCard label="الطلبات" value={data.totals.orders} />
            <StatCard label="تغيّر فيها المورد" value={data.totals.supplierChanged} />
            <StatCard label="هامش سالب" value={data.totals.negativeMargin ?? 0} />
            <StatCard label="الهامش المعروض" value={<Money amount={data.totals.displayedMargin} />} />
            <StatCard label="الهامش الفعلي" value={<Money amount={data.totals.actualMargin} />} />
          </div>
          <p className="text-sm text-muted-foreground">
            يُسنَد كل صنف أولًا إلى المورّد الذي بُني عليه سعره، ثم إلى أرخص مورّد مؤهَّل متاح. يتغيّر المورّد عندما لا يكون صاحب السعر متاحًا أو مؤهَّلًا، أو عند إسناد يدوي.
          </p>
          <FilterTabs value={filter} onChange={setFilter} ariaLabel="تصفية" options={[{ value: "all", label: "كل الطلبات" }, { value: "changed", label: "تغيّر فيها المورد" }, { value: "negative", label: "هامش سالب" }]} />
          <ResponsiveTable
            data={data.rows}
            getRowKey={(r) => r.orderId}
            empty={<EmptyState icon={<Scale />} title="لا توجد طلبات" />}
            columns={[
              { key: "order", header: "الطلب", mobile: "title", cell: (r) => <Link href={`/dashboard/orders/${r.orderId}`}><bdi dir="ltr" className="font-mono text-xs">{r.orderNumber}</bdi></Link> },
              { key: "date", header: "التاريخ", mobile: "subtitle", cell: (r) => <DateText value={r.createdAt} /> },
              { key: "changed", header: "المورد", mobile: "badge", cell: (r) => (
                <span className="flex flex-wrap gap-1">
                  {r.supplierChanged ? <Badge variant="outline">تغيّر</Badge> : <Badge variant="secondary">نفسه</Badge>}
                  {r.negativeMargin ? <Badge variant="destructive">هامش سالب</Badge> : null}
                </span>
              ) },
              { key: "total", header: "الإجمالي", className: "text-end", cell: (r) => <Money amount={r.total} /> },
              { key: "displayed", header: "المعروض", className: "text-end", cell: (r) => (r.displayedMargin === null ? "—" : <Money amount={r.displayedMargin} />) },
              { key: "actual", header: "الفعلي", className: "text-end", cell: (r) => (r.actualMargin === null ? "—" : <Money amount={r.actualMargin} />) },
              { key: "diff", header: "الفرق", className: "text-end", cell: (r) => (r.difference === null ? "—" : <Money amount={r.difference} className={r.difference < 0 ? "text-destructive" : undefined} />) },
            ]}
          />
        </div>
      ) : null}
    </div>
  );
}

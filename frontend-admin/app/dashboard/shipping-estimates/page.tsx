"use client";

import { useState } from "react";
import Link from "next/link";
import { Truck } from "lucide-react";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, Money, PageHeader, ResponsiveTable } from "@/components/admin";
import { commerceAdminApi } from "@/lib/commerce";

/**
 * Checkout shipping estimate («تقديري، يتأكد بعد الشحن») vs the final delivery
 * fee per shipment. Rows above shipping_estimate_warn_pct are flagged (admins
 * are also alerted when the fee is set).
 */
export default function ShippingEstimatesPage() {
  const [filter, setFilter] = useState("flagged");
  const { data, error, loading, refreshing, reload } = useAsync(() => commerceAdminApi.shippingEstimates(filter === "flagged"), [filter]);

  return (
    <div>
      <PageHeader title="تقدير الشحن مقابل الفعلي" description="رسوم الشحن التقديرية وقت الطلب مقارنة برسوم الشحنة الفعلية." />
      <FilterTabs
        className="mb-4"
        value={filter}
        onChange={setFilter}
        ariaLabel="تصفية"
        options={[{ value: "flagged", label: `فرق أكبر من ${data?.threshold ?? "…"}%` }, { value: "all", label: "كل الشحنات" }]}
      />
      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={data?.rows ?? []}
            getRowKey={(r) => r.subOrderId}
            empty={<EmptyState icon={<Truck />} title="لا توجد شحنات" />}
            columns={[
              { key: "order", header: "الطلب", mobile: "title", cell: (r) => <Link href={`/dashboard/orders/${r.orderId}`}><bdi dir="ltr" className="font-mono text-xs">{r.orderNumber ?? "—"}</bdi></Link> },
              { key: "supplier", header: "المورد", mobile: "subtitle", cell: (r) => r.supplier ?? "—" },
              { key: "flag", header: "الحالة", mobile: "badge", cell: (r) => (r.flagged ? <Badge variant="destructive">فرق كبير</Badge> : <Badge variant="secondary">ضمن الحد</Badge>) },
              { key: "class", header: "الحجم", cell: (r) => r.shippingClass ?? "—" },
              { key: "estimate", header: "التقدير", className: "text-end", cell: (r) => <Money amount={r.estimate} /> },
              { key: "final", header: "الفعلي", className: "text-end", cell: (r) => <Money amount={r.final} /> },
              { key: "pct", header: "الفرق", className: "text-end", cell: (r) => (r.variancePct === null ? "—" : `${r.variancePct}%`) },
              { key: "date", header: "تاريخ التسعير", cell: (r) => <DateText value={r.setAt} /> },
            ]}
          />
        </div>
      )}
    </div>
  );
}

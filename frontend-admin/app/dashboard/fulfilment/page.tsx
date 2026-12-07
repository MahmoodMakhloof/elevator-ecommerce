"use client";

/**
 * «تنفيذ متعثّر»: store sub-orders no human is moving.
 *  - needsSourcing: no eligible supplier (supplier selection found nobody, or
 *    the supplier reported «تعذّر التوفير» and nobody else could take it).
 *  - deliveryFailed: the supplier reported a failed delivery.
 * Each row opens the order page, where SubOrderControls assign / reschedule /
 * cancel. API: GET /admin/fulfilment-queue?kind=… (backend/src/admin/ops-inbox.service.ts).
 */

import { useState } from "react";
import { PackageX, Truck } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format/format";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, Money, PageHeader, ResponsiveTable } from "@/components/admin";
import type { ResponsiveColumn } from "@/components/admin/responsive-table";

type Kind = "needsSourcing" | "deliveryFailed";

interface QueueRow {
  id: string;
  orderId: string;
  orderNumber: string | null;
  orderStatus: string | null;
  customerName: string | null;
  status: string;
  total: number | string;
  lines: number;
  trader: { id: string; companyName: string } | null;
  waitingSince: string;
  deliveryFailureReason: unknown;
  rejectionCount: number;
  lastRejectionReason: string | null;
}

const KINDS: Array<{ value: Kind; label: string }> = [
  { value: "needsSourcing", label: "تحتاج توفير مورّد" },
  { value: "deliveryFailed", label: "تعذّر توصيلها" },
];

/** deliveryFailureReason is stored as JSON ({ reason, notes } or a plain code). */
function failureText(v: unknown): string | null {
  if (!v) return null;
  if (typeof v === "string") return v;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    const parts = [o.reasonLabel, o.reason, o.notes].filter((x): x is string => typeof x === "string" && !!x.trim());
    return parts.length ? parts.join(" — ") : null;
  }
  return null;
}

export default function FulfilmentQueuePage() {
  const [kind, setKind] = useState<Kind>(() => {
    if (typeof window === "undefined") return "needsSourcing";
    return new URLSearchParams(window.location.search).get("kind") === "deliveryFailed" ? "deliveryFailed" : "needsSourcing";
  });
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => (await apiClient.get("/admin/fulfilment-queue", { params: { kind } })) as { kind: Kind; items: QueueRow[] },
    [kind],
  );
  const rows = data?.items ?? [];

  const why = (r: QueueRow) =>
    kind === "deliveryFailed" ? (
      <span className="text-sm text-foreground">{failureText(r.deliveryFailureReason) ?? "—"}</span>
    ) : r.rejectionCount > 0 ? (
      <span className="flex flex-col text-sm">
        <span className="text-foreground">اعتذر {formatNumber(r.rejectionCount)} مورّد</span>
        {r.lastRejectionReason ? <span className="text-xs text-muted-foreground">{r.lastRejectionReason}</span> : null}
      </span>
    ) : (
      <span className="text-sm text-muted-foreground">لا يوجد مورّد مؤهّل</span>
    );

  const columns: ResponsiveColumn<QueueRow>[] = [
    {
      key: "order",
      header: "الطلب",
      cell: (r) => (
        <span className="flex min-w-0 flex-col">
          <span className="font-mono text-sm font-semibold text-foreground">
            <bdi dir="ltr">{r.orderNumber ?? r.orderId.slice(0, 8)}</bdi>
          </span>
          <span className="truncate text-xs text-muted-foreground">العميل: {r.customerName ?? "—"}</span>
        </span>
      ),
      mobile: "title",
    },
    { key: "lines", header: "الأصناف", cell: (r) => formatNumber(r.lines) },
    { key: "total", header: "القيمة", cell: (r) => <Money amount={r.total} /> },
    ...(kind === "deliveryFailed"
      ? [{ key: "trader", header: "المورّد", cell: (r: QueueRow) => r.trader?.companyName ?? "—" }]
      : []),
    { key: "why", header: kind === "deliveryFailed" ? "سبب الفشل" : "السبب", cell: why },
    { key: "since", header: "ينتظر منذ", cell: (r) => <DateText value={r.waitingSince} withTime /> },
  ];

  return (
    <div>
      <PageHeader
        title="تنفيذ متعثّر"
        description="طلبات فرعية من المتجر لا يحرّكها أحد: لم يُعثر لها على مورّد، أو تعذّر توصيلها. افتح الطلب لإسناده أو إعادة جدولته أو إلغائه."
      />
      <div className="mb-4">
        <FilterTabs value={kind} onChange={(v) => setKind(v as Kind)} ariaLabel="نوع التعثّر" options={KINDS} />
      </div>

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={rows}
            getRowKey={(r) => r.id}
            rowHref={(r) => `/dashboard/orders/${r.orderId}`}
            empty={
              <EmptyState
                icon={kind === "deliveryFailed" ? <Truck /> : <PackageX />}
                title={kind === "deliveryFailed" ? "لا توجد توصيلات متعثّرة" : "كل الطلبات الفرعية لها مورّد"}
                description="ستظهر هنا الطلبات التي تحتاج تدخلًا فور حدوثها."
              />
            }
            columns={columns}
          />
        </div>
      )}
    </div>
  );
}

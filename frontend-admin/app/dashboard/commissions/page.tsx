"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Loader2, Percent, RefreshCw, TrendingUp, X } from "lucide-react";

import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { COMMISSION_STATUS_LABELS, commissionStatusLabel } from "@/lib/commissions";
import { formatPercent } from "@/lib/format/format";
import { TraderProfile } from "@/lib/types";
import { CommissionOrderReference } from "@/components/commissions/CommissionOrderReference";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DateText,
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  Pagination,
  ResponsiveTable,
  SearchInput,
  StatusBadge,
} from "@/components/admin";

interface CommissionRecord {
  id: string;
  subOrderId: string;
  traderId: string;
  orderId?: string;
  supplierPrice: number; // Price supplier sells to platform
  sellingPrice: number; // Price sold to customer
  margin: number; // Platform commission/margin
  status: "ACCRUED" | "INVOICED" | "PAID" | "WAIVED";
  invoiceId?: string;
  accruedAt: string;
  invoicedAt?: string | null;
  paidAt?: string | null;
  subOrder?: {
    id: string;
    orderId: string;
    total: number;
    deliveredAt?: string | null;
  };
  trader?: {
    id: string;
    companyName: string | null;
    companySlug?: string | null;
  };
  invoice?: {
    id: string;
    invoiceNumber: string;
    status?: string;
  };
}

const LIMIT = 50;

/** Margin as a share of the selling price, unchanged from the previous page (two decimals). */
function marginPercent(record: CommissionRecord): string {
  return formatPercent(record.sellingPrice > 0 ? (record.margin / record.sellingPrice) * 100 : 0);
}

export default function CommissionsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [traderIdFilter, setTraderIdFilter] = useState<string>("all");

  // The trader filter options; a failure only leaves the filter with "all".
  const { data: traders } = useAsync(async () => {
    try {
      return ((await apiClient.getTraders()) as TraderProfile[] | null) ?? [];
    } catch (error) {
      console.error("Error loading traders:", error);
      return [];
    }
  }, []);

  const { data, error, loading, refreshing, reload } = useAsync(async () => {
    const params: { page: number; limit: number; status?: string; traderId?: string } = { page, limit: LIMIT };
    if (statusFilter !== "all") params.status = statusFilter;
    if (traderIdFilter !== "all") params.traderId = traderIdFilter;
    const res = await apiClient.getCommissionRecords(params);
    if (res?.records) return { records: res.records as CommissionRecord[], total: (res.total as number) || 0 };
    const list = Array.isArray(res) ? (res as CommissionRecord[]) : [];
    return { records: list, total: list.length };
  }, [page, statusFilter, traderIdFilter]);

  // A failed first load (or filter change) toasts as before and shows
  // ErrorState. A failed reload after a write keeps the previous figures on
  // screen, so the toast is the only signal that they may be stale.
  useEffect(() => {
    if (error) toast.error(data ? "تعذّر تحديث البيانات" : "تعذّر تحميل سجلات العمولات");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const records = data?.records ?? [];
  const total = data?.total ?? 0;

  const filteredRecords = records.filter((record) => {
    if (search) {
      const searchLower = search.toLowerCase();
      return (
        record.subOrderId.toLowerCase().includes(searchLower) ||
        record.orderId?.toLowerCase().includes(searchLower) ||
        record.trader?.companyName?.toLowerCase().includes(searchLower) ||
        record.invoice?.invoiceNumber?.toLowerCase().includes(searchLower)
      );
    }
    return true;
  });

  const hasFilters = !!search || statusFilter !== "all" || traderIdFilter !== "all";
  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setTraderIdFilter("all");
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="سجلات العمولات"
        description="عرض وإدارة جميع سجلات العمولات"
        actions={
          <>
            <Button variant="outline" onClick={() => void reload()} disabled={loading}>
              {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
              تحديث
            </Button>
            <Button variant="outline" asChild>
              <Link href="/dashboard/commissions/ledger">
                <TrendingUp aria-hidden="true" />
                عرض دفتر العمولات
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="ابحث بالطلب الفرعي أو الطلب أو التاجر أو الفاتورة"
          className="md:max-w-sm md:flex-1"
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="commission-status">الحالة</Label>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger id="commission-status" className="w-full md:w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">جميع الحالات</SelectItem>
              {Object.entries(COMMISSION_STATUS_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="commission-trader">التاجر</Label>
          <Select
            value={traderIdFilter}
            onValueChange={(v) => {
              setTraderIdFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger id="commission-trader" className="w-full md:w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">جميع التجار</SelectItem>
              {(traders ?? []).map((trader) => (
                <SelectItem key={trader.id} value={trader.id}>
                  {trader.companyName || trader.user?.name || trader.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={filteredRecords}
            getRowKey={(r) => r.id}
            empty={
              <EmptyState
                icon={<Percent />}
                title="لا توجد سجلات عمولات"
                description={
                  hasFilters ? "جرّب تعديل البحث أو التصفية." : "تُسجَّل العمولة تلقائيًا عند تسليم الطلبات الفرعية."
                }
                action={
                  hasFilters ? (
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      <X aria-hidden="true" />
                      مسح الفلاتر
                    </Button>
                  ) : null
                }
              />
            }
            columns={[
              {
                key: "date",
                header: "التاريخ",
                cell: (r) => <DateText value={r.accruedAt} withTime className="font-medium" />,
              },
              {
                key: "trader",
                header: "التاجر",
                cell: (r) => (
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span dir="auto" className="text-start font-medium text-foreground">{r.trader?.companyName || "غير متاح"}</span>
                    <bdi dir="ltr" className="text-start text-xs text-muted-foreground">
                      {r.traderId.slice(0, 8)}...
                    </bdi>
                  </span>
                ),
                mobile: "title",
              },
              {
                key: "ref",
                header: "الطلب الفرعي",
                cell: (r) => <CommissionOrderReference commissionRecord={r} showFullDetails={true} />,
                mobile: "subtitle",
              },
              { key: "selling", header: "سعر البيع", cell: (r) => <Money amount={r.sellingPrice} />, className: "text-end" },
              {
                key: "rate",
                header: "النسبة",
                cell: (r) => <span className="numeric whitespace-nowrap">{marginPercent(r)}</span>,
              },
              {
                key: "margin",
                header: "العمولة",
                cell: (r) => <Money amount={r.margin} className="font-semibold" />,
                className: "text-end",
              },
              { key: "status", header: "الحالة", cell: (r) => <StatusBadge status={r.status} label={commissionStatusLabel(r.status)} />, mobile: "badge" },
              {
                key: "invoice",
                header: "الفاتورة",
                cell: (r) =>
                  r.invoice ? (
                    <Link
                      href={`/dashboard/invoices?invoiceId=${r.invoice.id}`}
                      className="text-sm text-primary hover:underline"
                    >
                      <bdi dir="ltr" className="whitespace-nowrap">{r.invoice.invoiceNumber}</bdi>
                    </Link>
                  ) : (
                    <span className="text-sm text-muted-foreground">-</span>
                  ),
              },
              {
                key: "actions",
                header: "الإجراءات",
                cell: (r) =>
                  r.orderId ? (
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/dashboard/orders/${r.orderId}`}>عرض الطلب</Link>
                    </Button>
                  ) : null,
              },
            ]}
          />
          <Pagination className="mt-4" page={page} pageSize={LIMIT} total={total} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}

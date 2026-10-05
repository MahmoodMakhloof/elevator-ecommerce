"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PackageX, TrendingUp, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
import type { Tone } from "@/lib/status/status-tones";
import { Button } from "@/components/ui/button";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  Money,
  PageHeader,
  Pagination,
  ResponsiveTable,
  SearchInput,
  StatusBadge,
} from "@/components/admin";

const PAGE_SIZE = 20;
const ALL = "all";
const STATUSES = ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING", "COMPLETED", "REJECTED", "CANCELLED"];

/**
 * Local overrides: on returns, PROCESSING means the supplier received the
 * goods and the admin must complete the return, so it needs action (warning).
 */
const RETURN_STATUS_TONES: Partial<Record<string, Tone>> = { PROCESSING: "warning" };
const PROCESSING_LABEL = "بانتظار إكمال الإدارة";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminReturn = any;

function statusLabel(status: string) {
  return status === "PROCESSING" ? PROCESSING_LABEL : arabicLabel(status);
}

export default function ReturnsPage() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [search, setSearch] = useState("");

  const { data, error, loading, reload } = useAsync(
    () =>
      apiClient.getAdminReturns({
        status: statusFilter === ALL ? undefined : statusFilter,
        page,
        limit: PAGE_SIZE,
      }) as Promise<{ data?: AdminReturn[]; total?: number }>,
    [statusFilter, page],
  );

  // Keep the previous toast on load failure; the ErrorState below adds a retry.
  useEffect(() => {
    if (!error) return;
    const err = error as { response?: { data?: { message?: unknown }; status?: number } };
    toast.error(
      arabicErrorMessage(err?.response?.data?.message, err?.response?.status) || "تعذّر تحميل المرتجعات",
    );
  }, [error]);

  const returns: AdminReturn[] = data?.data ?? [];
  const total = data?.total ?? 0;

  const filteredReturns = returns.filter((r) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      r.returnNumber?.toLowerCase().includes(q) ||
      r.order?.orderNumber?.toLowerCase().includes(q) ||
      r.user?.name?.toLowerCase().includes(q) ||
      r.user?.email?.toLowerCase().includes(q) ||
      r.trader?.companyName?.toLowerCase().includes(q)
    );
  });

  const hasFilters = !!search || statusFilter !== ALL;
  const clearFilters = () => {
    setSearch("");
    setStatusFilter(ALL);
    setPage(1);
  };

  const statusCell = (r: AdminReturn) => (
    <span className="flex flex-col items-start gap-1">
      <StatusBadge status={r.status} label={statusLabel(r.status)} tone={RETURN_STATUS_TONES[r.status]} />
      {r.status === "PROCESSING" ? (
        <span className="text-xs font-medium text-warning">يحتاج إكمال الإدارة</span>
      ) : null}
    </span>
  );

  return (
    <div>
      <PageHeader
        title="المرتجعات"
        description="المورد يراجع الطلب ويستلم الأصناف، والإدارة تُكمل المرتجع وتسجل رد المبلغ للعميل."
        actions={
          <Button asChild variant="outline">
            <Link href="/dashboard/returns/analytics">
              <TrendingUp aria-hidden="true" />
              تحليلات المرتجعات
            </Link>
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={statusFilter}
          onChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
          ariaLabel="تصفية المرتجعات حسب الحالة"
          options={[
            { value: ALL, label: "الكل" },
            ...STATUSES.map((s) => ({ value: s, label: statusLabel(s) })),
          ]}
        />
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="ابحث برقم المرتجع أو الطلب أو العميل أو المورد في هذه الصفحة"
          className="sm:max-w-md"
        />
      </div>

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <>
          <ResponsiveTable
            data={filteredReturns}
            getRowKey={(r) => r.id}
            rowHref={(r) => `/dashboard/returns/${r.id}`}
            empty={
              <EmptyState
                icon={<PackageX />}
                title={hasFilters ? "لا توجد مرتجعات مطابقة" : "لا توجد مرتجعات"}
                description={
                  hasFilters
                    ? "جرّب تعديل البحث أو اختيار حالة أخرى."
                    : "ستظهر طلبات الاسترجاع هنا فور أن يطلبها العملاء."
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
                key: "number",
                header: "رقم المرتجع",
                cell: (r) => (
                  <span className="flex flex-col whitespace-nowrap">
                    <bdi dir="ltr" className="text-start">{r.returnNumber}</bdi>
                    <span className="text-xs font-normal text-muted-foreground">
                      طلب: <bdi dir="ltr">{r.order?.orderNumber || r.orderId?.slice(-6)}</bdi>
                    </span>
                  </span>
                ),
                mobile: "title",
              },
              {
                key: "customer",
                header: "العميل",
                cell: (r) => (
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium text-foreground">{r.user?.name || "غير معروف"}</span>
                    {r.user?.email ? (
                      <bdi dir="ltr" className="truncate text-start text-xs text-muted-foreground">
                        {r.user.email}
                      </bdi>
                    ) : null}
                  </span>
                ),
                mobile: "subtitle",
              },
              {
                key: "supplier",
                header: "المورد",
                cell: (r) => r.trader?.companyName || r.trader?.user?.name || "غير معروف",
                className: "min-w-[10rem]",
              },
              { key: "type", header: "النوع", cell: (r) => arabicLabel(r.returnType) },
              { key: "status", header: "الحالة", cell: statusCell, mobile: "badge" },
              {
                key: "amount",
                header: "قيمة المرتجع (سعر العميل)",
                cell: (r) => <Money amount={r.refundableAmount || 0} className="font-semibold" />,
                className: "text-end",
              },
              {
                key: "date",
                header: "تاريخ الطلب",
                cell: (r) => <DateText value={r.requestedAt} withTime className="text-muted-foreground" />,
              },
              {
                key: "reason",
                header: "السبب",
                cell: (r) =>
                  r.reason ? (
                    <span dir="auto" className="line-clamp-2 text-muted-foreground">
                      {r.reason}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
                className: "min-w-[11rem] max-w-[16rem]",
              },
            ]}
          />

          <Pagination className="mt-4" page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

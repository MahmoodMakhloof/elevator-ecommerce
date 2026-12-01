"use client";

import { useEffect, useState } from "react";
import { FileQuestion, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format/format";
import { formatCairoDate } from "@/lib/service-requests";
import {
  PAYMENT_PREFERENCE_LABELS,
  QUOTE_STATUS_TABS,
  type QuoteRequestRow,
  type QuoteRequestStatus,
} from "@/lib/quote-requests";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  Money,
  PageHeader,
  Pagination,
  ResponsiveTable,
  SearchInput,
} from "@/components/admin";
import { QuoteStatus } from "@/components/quote-requests/quote-status";

const PAGE_SIZES = [10, 20, 50];

export default function QuoteRequestsPage() {
  const [statusTab, setStatusTab] = useState<QuoteRequestStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const { data, error, loading, refreshing, reload } = useAsync(
    () =>
      apiClient.getQuoteRequests({
        status: statusTab === "ALL" ? undefined : statusTab,
        search: search || undefined,
        page,
        limit,
      }),
    [statusTab, search, page, limit],
  );

  useEffect(() => {
    if (error) toast.error(`تعذّر تحميل طلبات عرض السعر: ${apiErrorText(error)}`);
  }, [error]);

  const rows: QuoteRequestRow[] = data?.data ?? [];
  const total = data?.meta.total ?? 0;
  const counts = data?.counts ?? {};
  const hasFilters = !!search || statusTab !== "ALL";

  return (
    <div>
      <PageHeader
        title="طلبات عرض السعر"
        description={`أرشيف: الطلبات الجديدة متوقفة، والقطع غير المسعّرة تُرسل الآن إلى السوق المفتوح. ${formatNumber(counts.NEW ?? 0)} طلب سابق ما زال بانتظار التسعير.`}
      />

      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={statusTab}
          onChange={(value) => {
            setStatusTab(value as QuoteRequestStatus | "ALL");
            setPage(1);
          }}
          ariaLabel="تصفية طلبات عرض السعر حسب الحالة"
          options={QUOTE_STATUS_TABS.map((tab) => ({
            value: tab.value,
            label: tab.value !== "ALL" && counts[tab.value] ? `${tab.label} (${formatNumber(counts[tab.value]!)})` : tab.label,
          }))}
        />
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          debounceMs={300}
          placeholder="ابحث برقم الطلب أو الاسم أو الموبايل"
          className="sm:max-w-sm"
        />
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
            rowHref={(r) => `/dashboard/quote-requests/${r.id}`}
            empty={
              <EmptyState
                icon={<FileQuestion />}
                title={hasFilters ? "لا توجد طلبات مطابقة" : "لا توجد طلبات عرض سعر"}
                description={
                  hasFilters
                    ? "جرّب تعديل البحث أو اختيار حالة أخرى."
                    : "لما عميل يبعت سلة فيها منتج مالوش سعر، هتظهر هنا."
                }
                action={
                  hasFilters ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearch("");
                        setStatusTab("ALL");
                        setPage(1);
                      }}
                    >
                      <X aria-hidden="true" />
                      مسح الفلاتر
                    </Button>
                  ) : null
                }
              />
            }
            columns={[
              { key: "ref", header: "رقم الطلب", cell: (r) => <bdi dir="ltr">{r.reference}</bdi>, mobile: "title" },
              {
                key: "customer",
                header: "العميل",
                cell: (r) => (
                  <span className="flex flex-col items-end md:items-start">
                    <span>{r.contactName}</span>
                    <bdi dir="ltr" className="text-xs text-muted-foreground">
                      {r.phone}
                    </bdi>
                  </span>
                ),
                mobile: "subtitle",
              },
              { key: "gov", header: "المحافظة", cell: (r) => r.governorate },
              {
                key: "lines",
                header: "الأصناف",
                cell: (r) => `${formatNumber(r.lineCount)} صنف / ${formatNumber(r.units)} قطعة`,
              },
              {
                key: "total",
                header: "الإجمالي",
                cell: (r) => (r.total != null ? <Money amount={r.total} /> : <span className="text-muted-foreground">—</span>),
                className: "text-end",
              },
              { key: "pay", header: "الدفع", cell: (r) => (r.paid ? "اتدفع ✓" : PAYMENT_PREFERENCE_LABELS[r.paymentPreference]) },
              { key: "status", header: "الحالة", cell: (r) => <QuoteStatus status={r.status} />, mobile: "badge" },
              {
                key: "created",
                header: "وصل",
                cell: (r) => <span className="text-sm text-muted-foreground">{formatCairoDate(r.createdAt)}</span>,
              },
            ]}
          />
          <Pagination
            className="mt-4"
            page={page}
            pageSize={limit}
            total={total}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setLimit(size);
              setPage(1);
            }}
            pageSizeOptions={PAGE_SIZES}
          />
        </div>
      )}
    </div>
  );
}

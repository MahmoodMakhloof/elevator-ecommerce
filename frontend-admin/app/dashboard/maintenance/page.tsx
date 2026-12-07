"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { CalendarCheck, X } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format/format";
import {
  MaintenanceSubscription,
  MaintenanceSubscriptionStatus,
  SUBSCRIPTION_STATUS_META,
  formatContractDate,
} from "@/lib/maintenance";
import { Badge } from "@/components/ui/badge";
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
  StatusBadge,
} from "@/components/admin";

type Tab = MaintenanceSubscriptionStatus | "ALL" | "NEEDS_ACTION";

const TABS: Array<{ value: Tab; label: string }> = [
  { value: "ALL", label: "الكل" },
  { value: "NEEDS_ACTION", label: "إيصالات للمراجعة" },
  { value: "ACTIVE", label: "ساري" },
  { value: "PAUSED", label: "متوقف مؤقتًا" },
  { value: "EXPIRED", label: "منتهي" },
  { value: "CANCELLED", label: "ملغي" },
];

const LIMIT = 20;

export default function MaintenanceContractsPage() {
  const [tab, setTab] = useState<Tab>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data, error, loading, refreshing, reload } = useAsync(
    () =>
      apiClient.getMaintenanceContracts({
        status: tab === "ALL" || tab === "NEEDS_ACTION" ? undefined : tab,
        needsAction: tab === "NEEDS_ACTION" ? true : undefined,
        q: search || undefined,
        page,
        limit: LIMIT,
      }),
    [tab, search, page],
  );

  useEffect(() => {
    if (error) toast.error(`تعذّر تحميل عقود الصيانة: ${apiErrorText(error)}`);
  }, [error]);

  const rows: MaintenanceSubscription[] = data?.data ?? [];
  const total: number = data?.total ?? 0;
  const hasFilters = !!search || tab !== "ALL";
  const clearFilters = () => {
    setSearch("");
    setTab("ALL");
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="عقود الصيانة القديمة"
        description={`الأرشيف: ${formatNumber(total)} عقد صيانة شهري من النظام السابق. عقود الصيانة الحالية بين الفنيين والعملاء في «عقود الصيانة» ضمن الفنيين والشركات.`}
      />

      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={tab}
          onChange={(value) => {
            setTab(value);
            setPage(1);
          }}
          ariaLabel="تصفية عقود الصيانة"
          options={TABS}
        />
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          debounceMs={300}
          placeholder="ابحث بالمرجع أو الاسم أو رقم الهاتف"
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
            rowHref={(r) => `/dashboard/maintenance/${r.id}`}
            empty={
              <EmptyState
                icon={<CalendarCheck />}
                title={hasFilters ? "لا توجد عقود مطابقة" : "لا توجد عقود صيانة"}
                description={
                  hasFilters
                    ? "جرّب تعديل البحث أو اختيار حالة أخرى."
                    : "تظهر العقود هنا بعد قبول العميل لعرض سعر عقد صيانة دورية."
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
                key: "ref",
                header: "المرجع",
                cell: (r) => (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <bdi dir="ltr">{r.referenceCode}</bdi>
                    {r.autoRenew ? <Badge variant="outline">طلب تجديد</Badge> : null}
                  </span>
                ),
                mobile: "title",
              },
              {
                key: "customer",
                header: "العميل",
                cell: (r) => (
                  <span className="flex flex-col items-end md:items-start">
                    <span>{r.contactName || r.customer?.name}</span>
                    <bdi dir="ltr" className="text-xs text-muted-foreground">
                      {r.contactPhone || r.customer?.phone}
                    </bdi>
                  </span>
                ),
              },
              { key: "location", header: "الموقع", cell: (r) => `${r.governorate} — ${r.city}`, mobile: "subtitle" },
              {
                key: "monthly",
                header: "الشهري",
                cell: (r) => <Money amount={r.monthlyPrice} />,
                className: "text-end",
              },
              {
                key: "period",
                header: "المدة",
                cell: (r) => (
                  <span className="text-sm text-muted-foreground">
                    {formatContractDate(r.startDate)} ← {formatContractDate(r.endDate)}
                  </span>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                cell: (r) => {
                  const meta = SUBSCRIPTION_STATUS_META[r.status];
                  const pending = r._count?.invoices ?? 0;
                  return (
                    <span className="flex flex-wrap justify-end gap-1 md:justify-start">
                      <StatusBadge status={r.status} label={meta?.label} tone={meta?.tone} />
                      {pending > 0 ? (
                        <StatusBadge status="RECEIPT_SUBMITTED" label={`${formatNumber(pending)} إيصال`} />
                      ) : null}
                    </span>
                  );
                },
                mobile: "badge",
              },
            ]}
          />

          <Pagination className="mt-4" page={page} pageSize={LIMIT} total={total} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}

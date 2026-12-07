"use client";

import { useEffect, useState } from "react";
import { Wrench, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format/format";
import {
  SERVICE_STATUS_META,
  SERVICE_STATUS_TABS,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPE_OPTIONS,
  ServiceRequest,
  ServiceRequestStatus,
  ServiceType,
  formatCairoDate,
} from "@/lib/service-requests";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

const PAGE_SIZES = [10, 20, 50];
const ALL = "ALL";

/** Service statuses carry their own wording and tone (SERVICE_STATUS_META) — a documented local override. */
function ServiceStatus({ status }: { status: ServiceRequestStatus }) {
  const meta = SERVICE_STATUS_META[status];
  return <StatusBadge status={status} label={meta?.label} tone={meta?.tone} />;
}

export default function ServiceRequestsPage() {
  const [statusTab, setStatusTab] = useState<ServiceRequestStatus | "ALL">("ALL");
  const [type, setType] = useState<ServiceType | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const { data, error, loading, refreshing, reload } = useAsync(() => {
    // "محتاج مراجعة" isn't a single status: an ACCEPTED request with a
    // deposit receipt waiting also needs review, so that tab asks for
    // needsAction instead of filtering on status — the same set the
    // sidebar badge (action-count) counts.
    const needsAction = statusTab === "RECEIPT_SUBMITTED" ? true : undefined;
    return apiClient.getServiceRequests({
      status: needsAction || statusTab === ALL ? undefined : statusTab,
      needsAction,
      type: type === ALL ? undefined : type,
      q: search || undefined,
      page,
      limit,
    });
  }, [statusTab, type, search, page, limit]);

  useEffect(() => {
    if (error) toast.error(`تعذّر تحميل طلبات الخدمة: ${apiErrorText(error)}`);
  }, [error]);

  const requests: ServiceRequest[] = data?.data ?? [];
  const total: number = data?.total ?? 0;
  const hasFilters = !!search || statusTab !== ALL || type !== ALL;
  const clearFilters = () => {
    setSearch("");
    setStatusTab(ALL);
    setType(ALL);
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="حجوزات المعاينة السابقة"
        description={`الأرشيف: ${formatNumber(total)} طلب معاينة وتركيب وصيانة من نظام الحجز السابق. طلبات الفنيين الحالية في «طلبات الفنيين».`}
      />

      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={statusTab}
          onChange={(value) => {
            setStatusTab(value as ServiceRequestStatus | "ALL");
            setPage(1);
          }}
          ariaLabel="تصفية طلبات الخدمة حسب الحالة"
          options={SERVICE_STATUS_TABS.map((tab) => ({ value: tab.value, label: tab.label }))}
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            debounceMs={300}
            placeholder="ابحث بالمرجع أو الاسم أو رقم الهاتف"
            className="sm:max-w-sm sm:flex-1"
          />
          <Select
            value={type}
            onValueChange={(value) => {
              setType(value as ServiceType | "ALL");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-[200px]" aria-label="نوع الخدمة">
              <SelectValue placeholder="كل الأنواع" />
            </SelectTrigger>
            <SelectContent>
              {SERVICE_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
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
            data={requests}
            getRowKey={(r) => r.id}
            rowHref={(r) => `/dashboard/service-requests/${r.id}`}
            empty={
              <EmptyState
                icon={<Wrench />}
                title={hasFilters ? "لا توجد طلبات خدمة مطابقة" : "لا توجد طلبات خدمة"}
                description={
                  hasFilters
                    ? "جرّب تعديل البحث أو اختيار حالة أو نوع آخر."
                    : "ستظهر طلبات المعاينة والتركيب والصيانة هنا فور وصولها."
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
                cell: (r) => <bdi dir="ltr">{r.referenceCode}</bdi>,
                mobile: "title",
              },
              { key: "type", header: "النوع", cell: (r) => SERVICE_TYPE_LABELS[r.type], mobile: "subtitle" },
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
              { key: "location", header: "الموقع", cell: (r) => `${r.governorate} — ${r.city}` },
              {
                key: "fee",
                header: "رسوم المعاينة",
                cell: (r) => <Money amount={r.inspectionFee} />,
                className: "text-end",
              },
              { key: "status", header: "الحالة", cell: (r) => <ServiceStatus status={r.status} />, mobile: "badge" },
              {
                key: "created",
                header: "تاريخ الإنشاء",
                cell: (r) => (
                  <span className="text-sm text-muted-foreground">
                    {formatCairoDate(r.createdAt, { timeStyle: undefined })}
                  </span>
                ),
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

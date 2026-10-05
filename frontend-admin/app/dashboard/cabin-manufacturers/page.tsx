"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Factory, Loader2, Plus, Power, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { arabicErrorMessage } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import type { CabinManufacturerRow } from "@/lib/types/cabin-manufacturer";
import { Button } from "@/components/ui/button";
import { ManufacturerBadges } from "@/components/cabin/manufacturer-badges";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  SearchInput,
} from "@/components/admin";

type ApiError = { response?: { data?: { message?: unknown }; status?: number }; message?: string };

export default function CabinManufacturersPage() {
  const [search, setSearch] = useState("");
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // SearchInput debounces, so typing doesn't fire a request per keystroke.
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => ((await apiClient.getCabinManufacturers(search.trim() || undefined)) as CabinManufacturerRow[] | null) ?? [],
    [search],
  );
  const rows = data ?? [];

  // A failed reload (e.g. after toggling a factory) keeps the previous rows; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const toggleActive = async (row: CabinManufacturerRow) => {
    setTogglingId(row.id);
    try {
      await apiClient.updateCabinManufacturer(row.id, { isActive: !row.isActive });
      toast.success(row.isActive ? "تم إلغاء تفعيل المصنع" : "تم تفعيل المصنع");
      await reload();
    } catch (e) {
      const err = e as ApiError;
      toast.error(`تعذّر تحديث المصنع: ${arabicErrorMessage(err.response?.data?.message ?? err.message, err.response?.status)}`);
    } finally {
      setTogglingId(null);
    }
  };

  const actions = (row: CabinManufacturerRow) => (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => void toggleActive(row)} disabled={togglingId === row.id || refreshing}>
        {togglingId === row.id ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Power aria-hidden="true" />}
        {row.isActive ? "إلغاء التفعيل" : "تفعيل"}
      </Button>
      <Button variant="outline" size="sm" asChild>
        <Link href={`/dashboard/cabin-manufacturers/${row.id}`}>إدارة</Link>
      </Button>
    </div>
  );

  const contact = (row: CabinManufacturerRow) => (
    <span className="text-sm text-muted-foreground">
      {row.user?.email ? <bdi dir="ltr">{row.user.email}</bdi> : null}
      {row.city ? ` · ${row.city}` : ""}
      {row.governorate ? `، ${row.governorate}` : ""}
    </span>
  );

  const flags = (row: CabinManufacturerRow) => (
    <div className="flex flex-col gap-1.5">
      <ManufacturerBadges factory={row} />
      {!row.publiclyVisible && row.visibilityBlockers.length > 0 ? (
        <p className="text-xs text-muted-foreground">مخفي بسبب: {row.visibilityBlockers.join("، ")}</p>
      ) : null}
    </div>
  );

  const counts = (row: CabinManufacturerRow) => (
    <span className="numeric flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span>{formatNumber(row.counts.materials)} الخامات</span>
      <span>{formatNumber(row.counts.floorOptions)} الأرضيات</span>
      <span>{formatNumber(row.counts.doorStyles)} أنواع الأبواب</span>
      <span>{formatNumber(row.counts.orders)} طلبات</span>
    </span>
  );

  return (
    <div>
      <PageHeader
        title="مصانع الكبائن"
        description="مصانع يمكن للعملاء تصميم الكبائن معها"
        actions={
          <Button variant="electric" asChild>
            <Link href="/dashboard/cabin-manufacturers/new">
              <Plus aria-hidden="true" />
              مصنع جديد
            </Link>
          </Button>
        }
      />

      <div className="mb-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          debounceMs={300}
          placeholder="البحث باسم الشركة أو البريد الإلكتروني"
          className="sm:max-w-md"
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
            rowHref={(r) => `/dashboard/cabin-manufacturers/${r.id}`}
            empty={
              search ? (
                <EmptyState
                  icon={<Factory />}
                  title="لا توجد مصانع كبائن تطابق البحث"
                  description="جرّب كلمة بحث أخرى."
                  action={
                    <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                      <X aria-hidden="true" />
                      مسح البحث
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<Factory />}
                  title="لا توجد مصانع كبائن بعد"
                  description="أضف أول مصنع ليبدأ إعداد خاماته وأسعاره من بوابة الموردين."
                  action={
                    <Button asChild>
                      <Link href="/dashboard/cabin-manufacturers/new">
                        <Plus aria-hidden="true" />
                        إضافة أول مصنع
                      </Link>
                    </Button>
                  }
                />
              )
            }
            renderMobileCard={(r) => (
              <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm">
                <Link
                  href={`/dashboard/cabin-manufacturers/${r.id}`}
                  className="flex flex-col gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-semibold text-foreground">{r.companyName}</span>
                    <span className="truncate">{contact(r)}</span>
                  </div>
                  {flags(r)}
                  {counts(r)}
                </Link>
                <div className="flex justify-end border-t border-border pt-3">{actions(r)}</div>
              </div>
            )}
            columns={[
              {
                key: "company",
                header: "المصنع",
                cell: (r) => (
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">{r.companyName}</span>
                    {contact(r)}
                  </span>
                ),
                mobile: "title",
              },
              { key: "flags", header: "الحالة", cell: flags, className: "max-w-[22rem]" },
              { key: "counts", header: "الكتالوج والطلبات", cell: counts, className: "max-w-[16rem]" },
              {
                key: "actions",
                header: "الإجراءات",
                // Sits above the row link overlay so the buttons stay clickable.
                cell: (r) => <div className="relative z-10 w-fit">{actions(r)}</div>,
                mobile: "hidden",
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}

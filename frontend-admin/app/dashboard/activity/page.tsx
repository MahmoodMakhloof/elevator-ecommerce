"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { History } from "lucide-react";
import { toast } from "react-hot-toast";
import { arabicLabel, arabicSystemText } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  PageHeader,
  FilterTabs,
  SearchInput,
  ResponsiveTable,
  LoadingState,
  ErrorState,
  EmptyState,
  DateText,
} from "@/components/admin";

interface ActivityLog {
  id: string;
  type: string;
  entityType: string;
  entityId?: string;
  action: string;
  description: string;
  user?: {
    id: string;
    name: string;
    email: string;
  };
  trader?: {
    id: string;
    companyName: string;
  };
  metadata?: unknown;
  createdAt: string;
}

const ALL = "all";

/** Entity filters (also the badge variant per entity type). */
const ENTITY_TYPES = [
  { value: "order", label: "الطلبات", badge: "primary" },
  { value: "product", label: "الأصناف", badge: "info" },
  { value: "user", label: "المستخدمون", badge: "outline" },
  { value: "trader", label: "التجار", badge: "primary" },
  { value: "category", label: "التصنيفات", badge: "info" },
] as const;

function entityBadge(type: string) {
  return ENTITY_TYPES.find((t) => t.value === type)?.badge ?? "outline";
}

function activityLink(activity: ActivityLog): string | null {
  if (!activity.entityId) return null;
  switch (activity.entityType) {
    case "order":
      return `/dashboard/orders/${activity.entityId}`;
    case "product":
      return `/dashboard/items/${activity.entityId}`;
    case "user":
      return `/dashboard/users/${activity.entityId}`;
    case "trader":
      return `/dashboard/traders/${activity.entityId}`;
    case "category":
      return `/dashboard/categories/${activity.entityId}`;
    default:
      return null;
  }
}

export default function ActivityPage() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>(ALL);

  const { data, error, loading, refreshing, reload } = useAsync(
    () =>
      apiClient.getActivityLogs({
        limit: 100,
        offset: 0,
        ...(typeFilter !== ALL && { entityType: typeFilter }),
      }) as Promise<{ logs?: ActivityLog[] }>,
    [typeFilter],
  );

  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث سجل النشاط");
  }, [error, data]);

  const activities = data?.logs ?? [];
  const q = search.toLowerCase();
  const filtered = activities.filter((activity) => {
    const matchesSearch =
      !search ||
      arabicSystemText(activity.description).toLowerCase().includes(q) ||
      activity.user?.name?.toLowerCase().includes(q) ||
      activity.trader?.companyName?.toLowerCase().includes(q);
    const matchesType = typeFilter === ALL || activity.entityType === typeFilter;
    return matchesSearch && matchesType;
  });
  const hasFilters = search !== "" || typeFilter !== ALL;

  return (
    <div>
      <PageHeader title="سجل النشاط" description="آخر الأنشطة والتغييرات على المنصة." />

      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={typeFilter}
          onChange={setTypeFilter}
          ariaLabel="تصفية الأنشطة حسب النوع"
          options={[{ value: ALL, label: "الكل" }, ...ENTITY_TYPES.map(({ value, label }) => ({ value, label }))]}
        />
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="ابحث في الوصف أو اسم المستخدم أو التاجر"
          className="sm:max-w-sm"
        />
      </div>

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "pointer-events-none opacity-60")}>
          <ResponsiveTable
            data={filtered}
            getRowKey={(a) => a.id}
            empty={
              <EmptyState
                icon={<History />}
                title={hasFilters ? "لا توجد أنشطة مطابقة" : "لا توجد أنشطة"}
                description={
                  hasFilters
                    ? "جرّب تعديل البحث أو اختيار نوع آخر."
                    : "ستظهر هنا التغييرات التي تحدث على الطلبات والأصناف والحسابات."
                }
                action={
                  hasFilters ? (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSearch("");
                        setTypeFilter(ALL);
                      }}
                    >
                      مسح التصفية
                    </Button>
                  ) : undefined
                }
              />
            }
            columns={[
              {
                key: "description",
                header: "النشاط",
                cell: (a) => <span className="font-medium">{arabicSystemText(a.description)}</span>,
                mobile: "title",
              },
              {
                key: "type",
                header: "النوع",
                cell: (a) => <Badge variant={entityBadge(a.entityType)}>{arabicLabel(a.entityType)}</Badge>,
                mobile: "badge",
              },
              {
                key: "action",
                header: "الإجراء",
                cell: (a) => <Badge variant="outline">{arabicLabel(a.action)}</Badge>,
              },
              {
                key: "by",
                header: "بواسطة",
                cell: (a) =>
                  a.user || a.trader ? a.user?.name || a.trader?.companyName || "النظام" : "—",
              },
              {
                key: "date",
                header: "التاريخ",
                cell: (a) => <DateText value={a.createdAt} withTime />,
                mobile: "subtitle",
              },
              {
                key: "link",
                header: <span className="sr-only">عرض</span>,
                cell: (a) => {
                  const link = activityLink(a);
                  return link ? (
                    <Button variant="outline" size="sm" asChild>
                      <Link href={link}>عرض</Link>
                    </Button>
                  ) : null;
                },
                className: "text-end",
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}

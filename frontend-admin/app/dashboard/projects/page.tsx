"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  FileText,
  FolderKanban,
  Lock,
  RefreshCw,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { projectStatusLabel } from "@/lib/projects";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  FilterTabs,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  SearchInput,
  StatCard,
  StatusBadge,
} from "@/components/admin";

interface ProjectStats {
  total: number;
  /** Projects whose BOM the customer marked final. */
  bomConfirmed: number;
  byStatus: {
    draft: number;
    /** Awarded through the retired Montra-managed flow (orders archived, docs/ARCHIVE.md). */
    ordered: number;
    cancelled: number;
  };
}

interface Project {
  id: string;
  name: string;
  description?: string;
  status: string;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  bomConfirmedAt?: string | null;
  bomItems?: unknown[];
  customer: {
    id: string;
    name: string;
    email: string;
  };
  createdAt: string;
}

const ALL = "all";
type SortKey = "newest" | "oldest" | "lines";

const lineCount = (p: Project) => p.bomItems?.length ?? 0;

function specCell(p: Project) {
  return (
    <span className="numeric flex flex-col whitespace-nowrap text-sm">
      <span>
        {formatNumber(p.buildingsCount)} مبنى · {formatNumber(p.floorsPerBuilding)} دور
      </span>
      <span className="text-muted-foreground">
        {formatNumber(p.elevatorsCount)} مصعد · {formatNumber(lineCount(p))} بند
      </span>
    </span>
  );
}

export default function AdminProjectsPage() {
  const [filter, setFilter] = useState<string>(ALL);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const statsQuery = useAsync(
    async () => (await apiClient.get("/admin/projects/stats")) as ProjectStats,
    [],
  );
  const stats = statsQuery.data;

  const { data, error, loading, refreshing, reload } = useAsync(async () => {
    const params: Record<string, string | number> = { page: 1, limit: 100 };
    if (filter !== ALL) params.status = filter;
    if (search) params.search = search;
    const response = await apiClient.get("/admin/projects", { params });
    return ((response?.projects as Project[] | undefined) ?? []);
  }, [filter, search]);

  // A failed refresh keeps the rows on screen; say they may be stale.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const projects = useMemo(() => {
    const list = [...(data ?? [])];
    if (sortBy === "newest") {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (sortBy === "oldest") {
      list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else {
      list.sort((a, b) => lineCount(b) - lineCount(a));
    }
    return list;
  }, [data, sortBy]);

  const handleRefresh = async () => {
    setManualRefreshing(true);
    await Promise.all([statsQuery.reload(), reload()]);
    setManualRefreshing(false);
  };

  const hasFilters = filter !== ALL || !!search;
  const clearFilters = () => {
    setFilter(ALL);
    setSearch("");
  };

  return (
    <div>
      <PageHeader
        title="المشاريع"
        description="مشاريع العملاء في أداة قوائم المواد المجانية"
        meta={data ? <Badge variant="neutral">{formatNumber(projects.length)} مشروع</Badge> : null}
        actions={
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={manualRefreshing}>
            <RefreshCw className={manualRefreshing ? "animate-spin" : undefined} aria-hidden="true" />
            تحديث
          </Button>
        }
      />

      {statsQuery.error && !stats ? (
        <ErrorState compact className="mb-6" error={statsQuery.error} onRetry={statsQuery.reload} />
      ) : (
        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard
            label="إجمالي المشاريع"
            value={formatNumber(stats?.total)}
            icon={<TrendingUp />}
            tone="primary"
            emphasis
            loading={!stats}
          />
          <StatCard
            label="مسودة"
            value={formatNumber(stats?.byStatus.draft)}
            hint="قيد التحرير"
            icon={<FileText />}
            loading={!stats}
          />
          <StatCard
            label="قائمة مواد مؤكدة"
            value={formatNumber(stats?.bomConfirmed)}
            hint="جاهزة للتصدير أو المناقصة"
            icon={<CheckCircle2 />}
            tone="success"
            loading={!stats}
          />
          <StatCard
            label="مُرسّاة سابقًا"
            value={formatNumber(stats?.byStatus.ordered)}
            hint="بالنظام القديم — للقراءة فقط"
            icon={<Lock />}
            loading={!stats}
          />
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={filter}
          onChange={setFilter}
          ariaLabel="تصفية المشاريع حسب الحالة"
          options={[
            { value: ALL, label: "الكل", count: stats?.total ?? 0 },
            { value: "DRAFT", label: projectStatusLabel("DRAFT")!, count: stats?.byStatus.draft ?? 0 },
            { value: "ORDERED", label: projectStatusLabel("ORDERED")!, count: stats?.byStatus.ordered ?? 0 },
          ]}
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            debounceMs={300}
            placeholder="ابحث في المشاريع…"
            className="sm:max-w-sm sm:flex-1"
          />
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
            <SelectTrigger className="w-full sm:w-[180px]" aria-label="ترتيب المشاريع">
              <SelectValue placeholder="ترتيب حسب" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">الأحدث أولاً</SelectItem>
              <SelectItem value="oldest">الأقدم أولاً</SelectItem>
              <SelectItem value="lines">الأكثر بنودًا</SelectItem>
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
            data={projects}
            getRowKey={(p) => p.id}
            rowHref={(p) => `/dashboard/projects/${p.id}`}
            empty={
              <EmptyState
                icon={<FolderKanban />}
                title={hasFilters ? "لا توجد مشاريع مطابقة" : "لا توجد مشاريع"}
                description={
                  hasFilters
                    ? "جرّب تعديل البحث أو اختيار حالة أخرى."
                    : "ستظهر مشاريع العملاء هنا فور إنشائها."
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
                key: "name",
                header: "المشروع",
                cell: (p) => (
                  <span className="flex min-w-0 max-w-[14rem] flex-col">
                    <span className="truncate font-semibold">{p.name}</span>
                    {p.description ? (
                      <span className="truncate text-xs font-normal text-muted-foreground">{p.description}</span>
                    ) : null}
                    <DateText value={p.createdAt} className="text-xs font-normal text-muted-foreground" />
                  </span>
                ),
                mobile: "title",
              },
              {
                key: "status",
                header: "الحالة",
                cell: (p) => (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={p.status} label={projectStatusLabel(p.status)} />
                    {p.bomConfirmedAt ? (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        مؤكدة
                      </Badge>
                    ) : null}
                  </span>
                ),
                mobile: "badge",
              },
              {
                key: "customer",
                header: "العميل",
                cell: (p) => (
                  <span className="flex min-w-0 max-w-[11rem] flex-col">
                    <span className="truncate font-medium text-foreground">{p.customer.name}</span>
                    <bdi dir="ltr" className="truncate text-start text-xs text-muted-foreground">
                      {p.customer.email}
                    </bdi>
                  </span>
                ),
                mobile: "subtitle",
              },
              { key: "spec", header: "المواصفات", cell: specCell },
            ]}
          />
        </div>
      )}
    </div>
  );
}

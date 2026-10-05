"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  FileText,
  FolderKanban,
  Package,
  RefreshCw,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { formatPercent, projectStatusLabel } from "@/lib/projects";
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
  Money,
  PageHeader,
  ResponsiveTable,
  SearchInput,
  StatCard,
  StatusBadge,
} from "@/components/admin";

interface ProjectStats {
  total: number;
  byStatus: {
    draft: number;
    pendingQuotes: number;
    quoted: number;
    ordered: number;
    cancelled: number;
  };
}

interface ProjectOrderSummary {
  id: string;
  orderNumber: string;
  total: number;
  currency: string;
  status: string;
  itemsCount: number;
  trader?: { id: string; companyName: string } | null;
  commissionRate: number | null;
  commissionAmount: number | null;
  commissionAccrued: boolean;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  status: string;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  customer: {
    id: string;
    name: string;
    email: string;
  };
  assignedTrader?: {
    id: string;
    companyName: string;
  };
  order?: ProjectOrderSummary;
  /** One per supplier — composite awards create several */
  orders?: ProjectOrderSummary[];
  offersCount: number;
  createdAt: string;
}

const ALL = "all";
type SortKey = "newest" | "oldest" | "value";

// Composite awards split a project across several supplier orders
const projectOrders = (p: Project): ProjectOrderSummary[] => p.orders ?? (p.order ? [p.order] : []);
const projectValue = (p: Project) => projectOrders(p).reduce((sum, o) => sum + (o?.total || 0), 0);

function supplierCell(p: Project) {
  const orders = projectOrders(p);
  if (p.assignedTrader) {
    return <span className="font-medium text-foreground">{p.assignedTrader.companyName}</span>;
  }
  if (orders.length > 1) {
    return (
      <span className="flex min-w-0 flex-col">
        <span className="text-xs text-muted-foreground">موردون متعددون (عرض مركّب)</span>
        <span className="font-medium text-foreground">
          {orders
            .map((o) => o.trader?.companyName)
            .filter(Boolean)
            .join("، ")}
        </span>
      </span>
    );
  }
  return <span className="text-muted-foreground">لم يتم تعيين مورد بعد</span>;
}

function specCell(p: Project) {
  return (
    <span className="numeric flex flex-col whitespace-nowrap text-sm">
      <span>
        {formatNumber(p.buildingsCount)} مبنى · {formatNumber(p.floorsPerBuilding)} دور
      </span>
      <span className="text-muted-foreground">
        {formatNumber(p.elevatorsCount)} مصعد · {formatNumber(p.offersCount)} عروض
      </span>
    </span>
  );
}

/** One line per supplier order: number, supplier, lines × total, status, commission. */
function ordersCell(p: Project) {
  const orders = projectOrders(p);
  if (orders.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <ul className="flex min-w-[10rem] flex-col gap-2 text-sm">
      {orders.map((order) => (
        <li key={order.id} className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <bdi dir="ltr" className="font-medium text-foreground">
              {order.orderNumber}
            </bdi>
            <StatusBadge status={order.status} />
          </span>
          <span className="text-xs text-muted-foreground">
            {order.trader?.companyName ? `${order.trader.companyName} · ` : ""}
            {formatNumber(order.itemsCount)} صنف · <Money amount={order.total} />
          </span>
          {order.commissionAmount ? (
            <span className="text-xs text-muted-foreground">
              العمولة ({formatPercent(order.commissionRate)}):{" "}
              <Money amount={order.commissionAmount} className="font-semibold text-foreground" />
            </span>
          ) : null}
        </li>
      ))}
    </ul>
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
      list.sort((a, b) => projectValue(b) - projectValue(a));
    }
    return list;
  }, [data, sortBy]);

  const totalValue = useMemo(() => projects.reduce((sum, p) => sum + projectValue(p), 0), [projects]);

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
        description="جميع مشاريع العملاء في النظام وعروضها وطلباتها."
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
        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="إجمالي المشاريع"
            value={formatNumber(stats?.total)}
            hint={
              <>
                قيمة المعروض: <Money amount={totalValue} />
              </>
            }
            icon={<TrendingUp />}
            tone="primary"
            emphasis
            loading={!stats}
          />
          <StatCard
            label="مسودة"
            value={formatNumber(stats?.byStatus.draft)}
            hint="قيد الإنشاء"
            icon={<FileText />}
            loading={!stats}
          />
          <StatCard
            label="في انتظار العروض"
            value={formatNumber(stats?.byStatus.pendingQuotes)}
            hint="منتظرة"
            icon={<Clock />}
            tone="warning"
            emphasis
            loading={!stats}
          />
          <StatCard
            label="تم تقديم العروض"
            value={formatNumber(stats?.byStatus.quoted)}
            hint="جاهزة للطلب"
            icon={<Package />}
            tone="info"
            emphasis
            loading={!stats}
          />
          <StatCard
            label="تم الطلب"
            value={formatNumber(stats?.byStatus.ordered)}
            hint="نشطة"
            icon={<CheckCircle2 />}
            tone="success"
            emphasis
            loading={!stats}
          />
          <StatCard
            label="ملغية"
            value={formatNumber(stats?.byStatus.cancelled)}
            hint="غير نشطة"
            icon={<XCircle />}
            tone="danger"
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
            { value: "ORDERED", label: projectStatusLabel("ORDERED")!, count: stats?.byStatus.ordered ?? 0 },
            { value: "QUOTED", label: projectStatusLabel("QUOTED")!, count: stats?.byStatus.quoted ?? 0 },
            {
              value: "PENDING_QUOTES",
              label: projectStatusLabel("PENDING_QUOTES")!,
              count: stats?.byStatus.pendingQuotes ?? 0,
            },
            { value: "DRAFT", label: projectStatusLabel("DRAFT")!, count: stats?.byStatus.draft ?? 0 },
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
              <SelectItem value="value">الأعلى قيمة</SelectItem>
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
                    {projectOrders(p).some((o) => o.commissionAccrued) ? (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        عمولة مستحقة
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
              { key: "supplier", header: "المورد المعين", cell: supplierCell, className: "max-w-[10rem]" },
              { key: "spec", header: "المواصفات والعروض", cell: specCell },
              { key: "orders", header: "الطلبات", cell: ordersCell },
              {
                key: "value",
                header: "القيمة",
                cell: (p) =>
                  projectOrders(p).length > 0 ? (
                    <Money amount={projectValue(p)} className="font-semibold" />
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
                className: "text-end",
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}

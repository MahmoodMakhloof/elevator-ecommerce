"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ShoppingBag, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { Order } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import type { Tone } from "@/lib/status/status-tones";
import { Button } from "@/components/ui/button";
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
  Pagination,
  ResponsiveTable,
  SearchInput,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

/** The admin list returns `orderItems` (with the catalog item), not the typed `items`. */
type OrderLine = {
  id: string;
  quantity: number;
  price?: number | string;
  subtotal?: number | string;
  item?: { name?: string } | null;
  product?: { name?: string } | null;
};
type AdminOrder = Order & { orderItems?: OrderLine[] };

const ALL = "ALL";
const FILTER_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "DELIVERY_FAILED",
  "CANCELLED",
] as const;
const MAX_LINES = 3;
/**
 * Local tone overrides: CONFIRMED is "success" globally, but on the orders
 * list it is an early stage, so it reads as in-progress (info).
 */
const ORDER_STATUS_TONES: Partial<Record<string, Tone>> = { CONFIRMED: "info" };
/** Statuses the inline control can set (unchanged from the previous page). */
const SETTABLE_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"];

function orderLines(order: AdminOrder): OrderLine[] {
  const lines = order.orderItems?.length ? order.orderItems : (order.items as unknown as OrderLine[] | undefined);
  return lines ?? [];
}

function lineSubtotal(line: OrderLine): number {
  return Number(line.subtotal ?? Number(line.price ?? 0) * line.quantity) || 0;
}

function lineName(line: OrderLine): string {
  return line.item?.name || line.product?.name || "صنف غير معروف";
}

export default function OrdersPage() {
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => ((await apiClient.getOrders()) as AdminOrder[] | null) ?? [],
    [],
  );
  const orders = useMemo(() => data ?? [], [data]);

  // A failed reload (e.g. right after a status update) keeps the previous rows; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const o of orders) counts[o.status] = (counts[o.status] ?? 0) + 1;
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    let filtered = orders;
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          (o.user?.name ?? "").toLowerCase().includes(q) ||
          (o.user?.email ?? "").toLowerCase().includes(q),
      );
    }
    if (statusFilter !== ALL) filtered = filtered.filter((o) => o.status === statusFilter);
    return filtered;
  }, [orders, search, statusFilter]);

  const pages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageRows = filteredOrders.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const hasFilters = !!search || statusFilter !== ALL;
  const clearFilters = () => {
    setSearch("");
    setStatusFilter(ALL);
    setPage(1);
  };

  const handleStatusUpdate = async (order: AdminOrder, newStatus: string) => {
    if (newStatus === order.status) return;
    if (newStatus === "CANCELLED") {
      const { confirmed } = await confirm({
        title: "إلغاء الطلب؟",
        description: `ستتغير حالة الطلب #${order.id.slice(0, 8)} إلى «${arabicLabel("CANCELLED")}».`,
        confirmLabel: "تأكيد",
        cancelLabel: "رجوع",
        tone: "destructive",
      });
      if (!confirmed) return;
    }
    setUpdatingId(order.id);
    try {
      await apiClient.updateOrderStatus(order.id, newStatus);
      toast.success("تم تحديث حالة الطلب بنجاح");
      await reload();
    } catch (e) {
      const err = e as { response?: { data?: { message?: unknown }; status?: number }; message?: string };
      toast.error(
        `تعذّر تحديث حالة الطلب: ${arabicErrorMessage(err.response?.data?.message ?? err.message, err.response?.status)}`,
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const statusControl = (order: AdminOrder, className?: string) => (
    <Select
      value={order.status}
      onValueChange={(value) => void handleStatusUpdate(order, value)}
      disabled={updatingId === order.id || refreshing}
    >
      <SelectTrigger className={className ?? "h-9 w-[140px]"} aria-label={`تحديث حالة الطلب ${order.id.slice(0, 8)}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {!SETTABLE_STATUSES.includes(order.status) ? (
          <SelectItem value={order.status} disabled>
            {arabicLabel(order.status)}
          </SelectItem>
        ) : null}
        {SETTABLE_STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {arabicLabel(s)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  /** Compact stacked list: one row per line (name × qty, subtotal at the end), capped at MAX_LINES. */
  const linesSummary = (order: AdminOrder) => {
    const lines = orderLines(order);
    if (lines.length === 0) return <span className="text-muted-foreground">—</span>;
    const shown = lines.slice(0, MAX_LINES);
    const more = lines.length - shown.length;
    return (
      <ul className="flex min-w-0 flex-col gap-1 text-sm">
        {shown.map((l, i) => (
          <li key={l.id ?? i} className="flex min-w-0 items-baseline justify-between gap-3">
            <span className="min-w-0 truncate">
              {lineName(l)}{" "}
              <span className="numeric text-muted-foreground">× {formatNumber(l.quantity)}</span>
            </span>
            <Money amount={lineSubtotal(l)} className="shrink-0 text-muted-foreground" />
          </li>
        ))}
        {more > 0 ? (
          <li className="text-xs text-muted-foreground">
            + {formatNumber(more)} {more === 1 ? "صنف آخر" : "أصناف أخرى"}
          </li>
        ) : null}
      </ul>
    );
  };

  return (
    <div>
      <PageHeader title="الطلبات" description="متابعة جميع طلبات الأصناف وتحديث حالاتها" />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <div className="mb-4 flex flex-col gap-3">
            <FilterTabs
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              ariaLabel="تصفية الطلبات حسب الحالة"
              options={[
                { value: ALL, label: "الكل", count: orders.length },
                ...FILTER_STATUSES.map((s) => ({ value: s, label: arabicLabel(s), count: statusCounts[s] ?? 0 })),
              ]}
            />
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="ابحث برقم الطلب أو اسم العميل أو البريد"
              className="sm:max-w-sm"
            />
          </div>

          <ResponsiveTable
            data={pageRows}
            getRowKey={(o) => o.id}
            rowHref={(o) => `/dashboard/orders/${o.id}`}
            empty={
              orders.length === 0 ? (
                <EmptyState
                  icon={<ShoppingBag />}
                  title="لا توجد طلبات بعد"
                  description="ستظهر طلبات الأصناف هنا فور أن يطلب العملاء."
                />
              ) : (
                <EmptyState
                  icon={<ShoppingBag />}
                  title="لا توجد طلبات مطابقة"
                  description="جرّب تعديل البحث أو اختيار حالة أخرى."
                  action={
                    hasFilters ? (
                      <Button variant="outline" size="sm" onClick={clearFilters}>
                        <X aria-hidden="true" />
                        مسح الفلاتر
                      </Button>
                    ) : null
                  }
                />
              )
            }
            renderMobileCard={(o) => (
              <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm">
                <Link
                  href={`/dashboard/orders/${o.id}`}
                  className="flex flex-col gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate font-semibold text-foreground">
                        <bdi dir="ltr">#{o.id.slice(0, 8)}</bdi>
                      </span>
                      <span className="truncate text-sm text-muted-foreground">{o.user?.name ?? "—"}</span>
                    </div>
                    <StatusBadge status={o.status} tone={ORDER_STATUS_TONES[o.status]} />
                  </div>
                  <dl className="grid grid-cols-1 gap-2 text-sm">
                    <div className="flex flex-col gap-1.5">
                      <dt className="text-muted-foreground">الأصناف</dt>
                      <dd className="min-w-0 font-medium text-foreground">{linesSummary(o)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">الإجمالي</dt>
                      <dd className="font-semibold text-foreground">
                        <Money amount={o.total} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">التاريخ</dt>
                      <dd className="text-foreground">
                        <DateText value={o.createdAt} />
                      </dd>
                    </div>
                  </dl>
                </Link>
                <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-sm">
                  <span className="text-muted-foreground">تحديث الحالة</span>
                  {statusControl(o, "h-9 w-[150px]")}
                </div>
              </div>
            )}
            columns={[
              {
                key: "id",
                header: "رقم الطلب",
                cell: (o) => <bdi dir="ltr">#{o.id.slice(0, 8)}</bdi>,
                mobile: "title",
              },
              {
                key: "customer",
                header: "العميل",
                cell: (o) => (
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium text-foreground">{o.user?.name ?? "—"}</span>
                    {o.user?.email ? (
                      <bdi dir="ltr" className="truncate text-start text-xs text-muted-foreground">
                        {o.user.email}
                      </bdi>
                    ) : null}
                  </span>
                ),
                mobile: "subtitle",
              },
              { key: "lines", header: "الأصناف", cell: linesSummary, className: "min-w-[14rem] max-w-[22rem]" },
              { key: "status", header: "الحالة", cell: (o) => <StatusBadge status={o.status} tone={ORDER_STATUS_TONES[o.status]} />, mobile: "badge" },
              { key: "total", header: "الإجمالي", cell: (o) => <Money amount={o.total} className="font-semibold" />, className: "text-end" },
              {
                key: "date",
                header: "التاريخ",
                cell: (o) => <DateText value={o.createdAt} className="text-muted-foreground" />,
              },
              {
                key: "update",
                header: "تحديث الحالة",
                // Sits above the row link overlay so the control stays clickable.
                cell: (o) => <div className="relative z-10 w-fit">{statusControl(o)}</div>,
                mobile: "hidden",
              },
            ]}
          />

          <Pagination
            className="mt-4"
            page={currentPage}
            pageSize={pageSize}
            total={filteredOrders.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            pageSizeOptions={[10, 20, 50]}
          />
        </div>
      )}

      {confirmDialog}
    </div>
  );
}

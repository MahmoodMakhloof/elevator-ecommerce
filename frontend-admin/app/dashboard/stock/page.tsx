"use client";

import { useMemo, useState, useEffect } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  Download,
  Package,
  Pencil,
  RefreshCw,
  Save,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { StockSummaryItem, Category } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText, arabicName } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { STOCK_STATUS_LABELS, STOCK_STATUS_TONES, type StockStatus } from "@/lib/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  ResponsiveTable,
  SearchInput,
  StatCard,
  StatusBadge,
} from "@/components/admin";
import { toCsv } from "@/lib/format/csv";

const ALL = "all";
type StatusFilter = typeof ALL | StockStatus;
const STATUS_FILTERS: StockStatus[] = ["EMPTY", "LOW", "OK"];

export default function StockPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(ALL);
  const [editingMinStock, setEditingMinStock] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState<number>(0);
  const [savingMinStock, setSavingMinStock] = useState(false);

  const { data, error, loading, refreshing, reload } = useAsync(async () => {
    const params: { search?: string; categoryId?: string; status?: StockStatus } = {};
    if (searchQuery) params.search = searchQuery;
    if (categoryFilter !== ALL) params.categoryId = categoryFilter;
    if (statusFilter !== ALL) params.status = statusFilter;
    const response = await apiClient.getStockSummary(params);
    return (response?.items ?? []) as StockSummaryItem[];
  }, [searchQuery, categoryFilter, statusFilter]);

  // A failed reload keeps the rows on screen; say they may be stale.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const stockData = useMemo(() => data ?? [], [data]);

  // The category filter options; a failure only leaves the filter with "all".
  const { data: categoriesData } = useAsync(
    async () => ((await apiClient.getCategories()) as Category[] | null) ?? [],
    [],
  );
  const categories = categoriesData ?? [];

  const summary = useMemo(() => {
    const totalItems = stockData.length;
    const emptyStock = stockData.filter((item) => item.status === "EMPTY").length;
    const lowStock = stockData.filter((item) => item.status === "LOW").length;
    const totalStockValue = stockData.reduce(
      (sum, item) => sum + item.totalStock * item.averageSupplierPrice,
      0,
    );
    return { totalItems, emptyStock, lowStock, totalStockValue };
  }, [stockData]);

  const handleUpdateMinStock = async (itemId: string) => {
    if (editingValue < 0) {
      toast.error("لا يمكن أن يكون الحد الأدنى للمخزون سالبًا");
      return;
    }
    setSavingMinStock(true);
    try {
      await apiClient.updateItemMinStock(itemId, editingValue);
      toast.success("تم تحديث الحد الأدنى للمخزون بنجاح");
      setEditingMinStock(null);
      void reload();
    } catch (e) {
      toast.error(`تعذّر تحديث الحد الأدنى للمخزون: ${apiErrorText(e)}`);
    } finally {
      setSavingMinStock(false);
    }
  };

  const startEditing = (item: StockSummaryItem) => {
    setEditingMinStock(item.itemId);
    setEditingValue(item.minStock);
  };

  const cancelEditing = () => {
    setEditingMinStock(null);
    setEditingValue(0);
  };

  const exportToCSV = () => {
    const headers = [
      "اسم الصنف",
      "التصنيف",
      "العلامة التجارية",
      "إجمالي المخزون",
      "المخزون المتاح",
      "الحد الأدنى للمخزون",
      "متوسط سعر المورد",
      "عدد التجار",
      "الحالة",
    ];

    const rows = stockData.map((item) => [
      item.itemName,
      item.categoryName,
      item.brand || "",
      item.totalStock.toString(),
      item.availableStock.toString(),
      item.minStock.toString(),
      item.averageSupplierPrice.toString(),
      item.traderCount.toString(),
      item.status,
    ]);

    // Item names come from suppliers: escape so a "=…" name never runs as a
    // formula when the export is opened in a spreadsheet.
    const csvContent = toCsv([headers, ...rows]);

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `stock-report-${new Date().toISOString().split("T")[0]}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success("تم تصدير تقرير المخزون بنجاح");
  };

  const hasActiveFilters = !!searchQuery || categoryFilter !== ALL || statusFilter !== ALL;

  const clearFilters = () => {
    setSearchQuery("");
    setCategoryFilter(ALL);
    setStatusFilter(ALL);
  };

  const firstLoad = loading && !data;

  const minStockCell = (item: StockSummaryItem) =>
    editingMinStock === item.itemId ? (
      <div className="flex items-center gap-1.5">
        <Input
          type="number"
          min="0"
          value={editingValue}
          onChange={(e) => setEditingValue(parseInt(e.target.value) || 0)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void handleUpdateMinStock(item.itemId);
            if (e.key === "Escape") cancelEditing();
          }}
          className="h-8 w-20"
          aria-label={`الحد الأدنى للمخزون لـ ${item.itemName}`}
          autoFocus
        />
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => void handleUpdateMinStock(item.itemId)}
          disabled={savingMinStock || refreshing}
          aria-label="حفظ"
        >
          <Save />
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={cancelEditing} aria-label="إلغاء">
          <X />
        </Button>
      </div>
    ) : (
      <div className="flex items-center gap-1.5">
        <span className="numeric font-medium">{formatNumber(item.minStock)}</span>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => startEditing(item)}
          disabled={refreshing}
          aria-label={`تعديل الحد الأدنى للمخزون لـ ${item.itemName}`}
        >
          <Pencil />
        </Button>
      </div>
    );

  return (
    <div>
      <PageHeader
        title="المخزون"
        description="متابعة مخزون جميع الأصناف لدى الموردين"
        meta={
          data ? <Badge variant="neutral">{formatNumber(stockData.length)} صنف</Badge> : null
        }
        actions={
          <>
            <Button
              onClick={exportToCSV}
              variant="outline"
              size="sm"
              disabled={stockData.length === 0}
            >
              <Download aria-hidden="true" />
              تصدير CSV
            </Button>
            <Button onClick={() => void reload()} variant="outline" size="sm" disabled={loading}>
              <RefreshCw className={loading ? "animate-spin" : undefined} aria-hidden="true" />
              تحديث
            </Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="إجمالي الأصناف"
          value={formatNumber(summary.totalItems)}
          hint="أصناف تتم متابعتها"
          icon={<Package />}
          tone="primary"
          emphasis
          loading={firstLoad}
        />
        <StatCard
          label="نفد المخزون"
          value={formatNumber(summary.emptyStock)}
          hint="أصناف بدون مخزون"
          icon={<XCircle />}
          tone="danger"
          emphasis
          loading={firstLoad}
        />
        <StatCard
          label="مخزون منخفض"
          value={formatNumber(summary.lowStock)}
          hint="أقل من الحد الأدنى"
          icon={<AlertTriangle />}
          tone="warning"
          emphasis
          loading={firstLoad}
        />
        <StatCard
          label="إجمالي قيمة المخزون"
          value={<Money amount={summary.totalStockValue} />}
          hint="القيمة التقديرية بمتوسط سعر المورد"
          icon={<Wallet />}
          tone="success"
          emphasis
          loading={firstLoad}
        />
      </div>

      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as StatusFilter)}
          ariaLabel="تصفية المخزون حسب الحالة"
          options={[
            { value: ALL, label: "الكل" },
            ...STATUS_FILTERS.map((s) => ({ value: s, label: STOCK_STATUS_LABELS[s] })),
          ]}
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            debounceMs={300}
            placeholder="ابحث باسم الصنف"
            className="sm:max-w-sm"
          />
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full sm:w-56" aria-label="تصفية حسب التصنيف">
              <SelectValue placeholder="جميع التصنيفات" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>جميع التصنيفات</SelectItem>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {arabicName(category)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hasActiveFilters ? (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="w-fit">
              <X aria-hidden="true" />
              مسح الفلاتر
            </Button>
          ) : null}
        </div>
      </div>

      {firstLoad ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={stockData}
            getRowKey={(item) => item.itemId}
            empty={
              hasActiveFilters ? (
                <EmptyState
                  icon={<Package />}
                  title="لا توجد أصناف مطابقة"
                  description="جرّب تعديل التصفية أو كلمات البحث."
                  action={
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      <X aria-hidden="true" />
                      مسح الفلاتر
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<Package />}
                  title="لا توجد بيانات مخزون"
                  description="ستظهر الأصناف هنا فور أن يضيف الموردون عروضهم."
                />
              )
            }
            columns={[
              {
                key: "item",
                header: "الصنف",
                mobile: "title",
                className: "min-w-[14rem]",
                cell: (item) => (
                  <span className="flex min-w-0 items-center gap-3">
                    {item.images && item.images.length > 0 ? (
                      <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-muted">
                        <Image
                          src={item.images[0]}
                          alt={item.itemName}
                          fill
                          sizes="40px"
                          className="object-cover"
                        />
                      </span>
                    ) : (
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
                        <Package className="size-5 text-muted-foreground" aria-hidden="true" />
                      </span>
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-start font-medium text-foreground" dir="auto">
                        {item.itemName}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {item.categoryName}
                        {item.brand ? ` · ${item.brand}` : ""}
                      </span>
                    </span>
                  </span>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                mobile: "badge",
                cell: (item) => (
                  <StatusBadge
                    status={item.status}
                    label={STOCK_STATUS_LABELS[item.status]}
                    tone={STOCK_STATUS_TONES[item.status]}
                  />
                ),
              },
              {
                key: "total",
                header: "إجمالي المخزون",
                cell: (item) => (
                  <span className="numeric font-semibold">{formatNumber(item.totalStock)}</span>
                ),
              },
              {
                key: "available",
                header: "المتاح",
                cell: (item) => (
                  <span className="numeric text-muted-foreground">{formatNumber(item.availableStock)}</span>
                ),
              },
              { key: "min", header: "الحد الأدنى للمخزون", cell: minStockCell },
              {
                key: "price",
                header: "متوسط سعر المورد",
                className: "text-end",
                cell: (item) =>
                  item.averageSupplierPrice > 0 ? (
                    <Money amount={item.averageSupplierPrice} />
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
              },
              {
                key: "traders",
                header: "الموردون",
                cell: (item) => <span className="numeric">{formatNumber(item.traderCount)}</span>,
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}

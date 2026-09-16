"use client";

import { arabicLabel } from "@/lib/i18n";
import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Brand,
  BulkItemAction,
  CategoryTreeNode,
  Item,
  ItemSearchParams,
  ItemSortField,
} from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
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
  Loader2,
  Search,
  Package,
  Plus,
  TriangleAlert,
  Upload,
  Download,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { ItemsTable } from "./ItemsTable";
import { BulkActionBar } from "./BulkActionBar";
import { ImportDialog } from "./ImportDialog";

const PAGE_SIZES = [25, 50, 100, 200];
const ALL = "all";

export default function ItemsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [tree, setTree] = useState<CategoryTreeNode[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [mainCategoryId, setMainCategoryId] = useState<string>(ALL);
  const [subCategoryId, setSubCategoryId] = useState<string>(ALL);
  const [status, setStatus] = useState<string>(ALL);
  // Honours ?orphan=1, which the category tree links to when a main category is
  // found holding products directly.
  const [orphanOnly, setOrphanOnly] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("orphan") === "1"
  );
  // Honours ?brandId=…, which the brands table links to from its product count.
  // "none" is the API's sentinel for products with no brand linked.
  const [brandId, setBrandId] = useState<string>(
    () =>
      (typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("brandId")) ||
      ALL
  );

  // Sorting and paging
  const [sortBy, setSortBy] = useState<ItemSortField>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);

  // Selection. `selectAllMatching` escalates a page-sized selection to every
  // product the filter matches, which is sent as a filter rather than as ids.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectAllMatching, setSelectAllMatching] = useState(false);

  // Debounce typing so each keystroke does not hit the API.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  /** The current filter, shared by the query and by bulk-by-filter. */
  const filterParams = useMemo((): ItemSearchParams => {
    const categoryId =
      subCategoryId !== ALL
        ? subCategoryId
        : mainCategoryId !== ALL
          ? mainCategoryId
          : undefined;

    return {
      search: search || undefined,
      categoryId,
      isActive: status === ALL ? undefined : status === "active",
      orphanCategory: orphanOnly || undefined,
      brandId: brandId === ALL ? undefined : brandId,
      sortBy,
      sortDir,
    };
  }, [
    search,
    mainCategoryId,
    subCategoryId,
    status,
    orphanOnly,
    brandId,
    sortBy,
    sortDir,
  ]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiClient.searchItems({
        ...filterParams,
        page,
        limit,
      });
      setItems(result.data || []);
      setTotal(result.total || 0);
    } catch (error: any) {
      console.error("Error loading items:", error);
      toast.error(error?.response?.data?.message || "تعذر تحميل المنتجات");
    } finally {
      setLoading(false);
    }
  }, [filterParams, page, limit]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  useEffect(() => {
    apiClient
      .getCategoryTree()
      .then(setTree)
      .catch(() => toast.error("تعذر تحميل التصنيفات"));
  }, []);

  useEffect(() => {
    // Inactive brands included: a product may still be linked to one, and the
    // filter has to be able to reach it.
    apiClient
      .getBrands(true)
      .then(setBrands)
      .catch(() => toast.error("تعذر تحميل العلامات التجارية"));
  }, []);

  const subCategories = useMemo(() => {
    if (mainCategoryId === ALL) {
      return tree.flatMap((main) => main.children ?? []);
    }
    return tree.find((main) => main.id === mainCategoryId)?.children ?? [];
  }, [tree, mainCategoryId]);

  const orphanCount = useMemo(
    () => tree.reduce((sum, main) => sum + (main._count?.items ?? 0), 0),
    [tree]
  );

  const clearSelection = () => {
    setSelected(new Set());
    setSelectAllMatching(false);
  };

  const toggleRow = (id: string) => {
    setSelectAllMatching(false);
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAllOnPage = (checked: boolean) => {
    setSelectAllMatching(false);
    setSelected(checked ? new Set(items.map((i) => i.id)) : new Set());
  };

  const toggleActive = async (item: Item) => {
    setPendingId(item.id);
    // Optimistic: the switch should feel instant, and a failure reverts below.
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isActive: !i.isActive } : i))
    );
    try {
      await apiClient.updateItem(item.id, { isActive: !item.isActive });
    } catch (error: any) {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, isActive: item.isActive } : i))
      );
      toast.error(error?.response?.data?.message || "تعذر تحديث المنتج");
    } finally {
      setPendingId(null);
    }
  };

  const deleteItem = async (item: Item) => {
    if (
      !confirm(
        `حذف «${item.name}»؟ لا يمكن التراجع. إذا كان مرتبطًا بطلب أو عرض مورد، ألغِ تفعيله بدلًا من حذفه.`
      )
    ) {
      return;
    }
    setPendingId(item.id);
    try {
      await apiClient.deleteItem(item.id);
      toast.success("تم حذف المنتج");
      loadItems();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر حذف المنتج");
    } finally {
      setPendingId(null);
    }
  };

  const runBulk = async (action: BulkItemAction, categoryId?: string) => {
    setBulkRunning(true);
    try {
      const result = await apiClient.bulkItems({
        action,
        // Sending the filter instead of thousands of ids is what makes
        // "select all matching" a single small request.
        ...(selectAllMatching
          ? { filter: filterParams }
          : { ids: Array.from(selected) }),
        ...(categoryId && { categoryId }),
      });

      const skipped = result.skipped?.length
        ? `, ${result.skipped.length} تم تخطيها`
        : "";
      toast.success(`${result.affected} منتج تم تحديثه${skipped}`);

      clearSelection();
      await loadItems();
      return result;
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر تنفيذ الإجراء الجماعي");
      return null;
    } finally {
      setBulkRunning(false);
    }
  };

  /**
   * Downloads the current filter, or just the checked rows when a selection is
   * active. "Select all matching" falls back to the filter, which is the same
   * set by definition.
   */
  const exportItems = async (onlySelected: boolean) => {
    setExporting(true);
    try {
      const ids =
        onlySelected && !selectAllMatching ? Array.from(selected) : undefined;
      const blob = await apiClient.exportItems(filterParams, ids);

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "montra-products.xlsx";
      link.click();
      URL.revokeObjectURL(url);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر التصدير");
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const firstRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const lastRow = Math.min(page * limit, total);
  const selectedCount = selectAllMatching ? total : selected.size;
  const pageFullySelected =
    items.length > 0 && items.every((i) => selected.has(i.id));

  const resetFilters = () => {
    setSearchInput("");
    setMainCategoryId(ALL);
    setSubCategoryId(ALL);
    setStatus(ALL);
    setOrphanOnly(false);
    setBrandId(ALL);
    setPage(1);
    clearSelection();
  };

  const hasFilters =
    !!search ||
    mainCategoryId !== ALL ||
    subCategoryId !== ALL ||
    status !== ALL ||
    orphanOnly ||
    brandId !== ALL;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">المنتجات</h1>
          <p className="mt-1 text-muted-foreground">
            {total.toLocaleString("ar-EG")} منتج في الكتالوج
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => exportItems(false)}
            disabled={exporting || total === 0}
          >
            {exporting ? (
              <Loader2 className="me-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="me-2 h-4 w-4" />
            )}
            تصدير
          </Button>
          <Button variant="outline" onClick={() => setImporting(true)}>
            <Upload className="me-2 h-4 w-4" />
            استيراد
          </Button>
          <Button asChild>
            <Link href="/dashboard/items/new">
              <Plus className="me-2 h-4 w-4" />
              منتج جديد
            </Link>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="space-y-3 pt-6">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="البحث بالاسم أو الاسم العربي أو العلامة التجارية..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="ps-10"
              />
            </div>

            <Select
              value={mainCategoryId}
              onValueChange={(value) => {
                setMainCategoryId(value);
                setSubCategoryId(ALL);
                setPage(1);
                clearSelection();
              }}
            >
              <SelectTrigger className="w-[190px]">
                <SelectValue placeholder="جميع التصنيفات الرئيسية" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>جميع التصنيفات الرئيسية</SelectItem>
                {tree.map((main) => (
                  <SelectItem key={main.id} value={main.id}>
                    {main.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={subCategoryId}
              onValueChange={(value) => {
                setSubCategoryId(value);
                setPage(1);
                clearSelection();
              }}
            >
              <SelectTrigger className="w-[190px]">
                <SelectValue placeholder="جميع التصنيفات الفرعية" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>جميع التصنيفات الفرعية</SelectItem>
                {subCategories.map((sub) => (
                  <SelectItem key={sub.id} value={sub.id}>
                    {sub.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={arabicLabel(status)}
              onValueChange={(value) => {
                setStatus(value);
                setPage(1);
                clearSelection();
              }}
            >
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="جميع الحالات" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>جميع الحالات</SelectItem>
                <SelectItem value="active">النشطة فقط</SelectItem>
                <SelectItem value="hidden">المخفية فقط</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={brandId}
              onValueChange={(value) => {
                setBrandId(value);
                setPage(1);
                clearSelection();
              }}
            >
              <SelectTrigger className="w-[190px]">
                <SelectValue placeholder="جميع العلامات التجارية" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>جميع العلامات التجارية</SelectItem>
                <SelectItem value="none">بدون علامة تجارية</SelectItem>
                {brands.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={orphanOnly ? "destructive" : "outline"}
              size="sm"
              onClick={() => {
                setOrphanOnly((v) => !v);
                setPage(1);
                clearSelection();
              }}
              title="المنتجات المضافة مباشرة إلى تصنيف رئيسي لا يمكن للعملاء تصفحها"
            >
              <TriangleAlert className="me-2 h-4 w-4" />
              في تصنيف رئيسي
              {orphanCount > 0 && ` (${orphanCount})`}
            </Button>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <X className="me-2 h-4 w-4" />
                مسح التصفية
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* "Select all matching" escalation */}
      {pageFullySelected && !selectAllMatching && total > items.length && (
        <div className="rounded-md border bg-muted/50 p-3 text-sm">
          الكل {items.length} منتج في هذه الصفحة محدد.{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-4"
            onClick={() => setSelectAllMatching(true)}
          >
            تحديد جميع {total.toLocaleString("ar-EG")} المطابقة لهذه التصفية
          </button>
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Package className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
            <h3 className="mb-2 text-lg font-semibold">لا توجد منتجات</h3>
            <p className="mb-4 text-muted-foreground">
              {hasFilters
                ? "جرّب تعديل التصفية"
                : "ابدأ بإنشاء أول منتج"}
            </p>
            {!hasFilters && (
              <Button asChild>
                <Link href="/dashboard/items/new">
                  <Plus className="me-2 h-4 w-4" />
                  إنشاء منتج
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <ItemsTable
            items={items}
            selected={selected}
            onToggleRow={toggleRow}
            onToggleAllOnPage={toggleAllOnPage}
            sortBy={sortBy}
            sortDir={sortDir}
            onSortChange={(field) => {
              setSortDir(sortBy === field && sortDir === "asc" ? "desc" : "asc");
              setSortBy(field);
              setPage(1);
            }}
            onToggleActive={toggleActive}
            onDelete={deleteItem}
            pendingId={pendingId}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              عرض {firstRow.toLocaleString("ar-EG")}–{lastRow.toLocaleString("ar-EG")} من{" "}
              {total.toLocaleString("ar-EG")}
            </p>

            <div className="flex items-center gap-2">
              <Select
                value={String(limit)}
                onValueChange={(value) => {
                  setLimit(Number(value));
                  setPage(1);
                  clearSelection();
                }}
              >
                <SelectTrigger className="w-[110px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size} / صفحة
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                السابق
              </Button>
              <span className="text-sm text-muted-foreground">
                الصفحة {page} من {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                التالي
              </Button>
            </div>
          </div>
        </>
      )}

      <BulkActionBar
        selectedCount={selectedCount}
        targetingFilter={selectAllMatching}
        tree={tree}
        running={bulkRunning}
        onRun={runBulk}
        onExport={() => exportItems(true)}
        onClear={clearSelection}
      />

      <ImportDialog
        open={importing}
        onOpenChange={setImporting}
        onImported={loadItems}
      />
    </div>
  );
}

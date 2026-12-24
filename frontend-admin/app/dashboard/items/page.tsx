"use client";

import { Suspense, useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Brand,
  BulkItemAction,
  CategoryTreeNode,
  Item,
  ItemSearchParams,
  ItemSortField,
} from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { formatNumber } from "@/lib/format/format";
import { rememberItemsAddress, rememberItemsOrder } from "@/lib/items/list-memory";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  useConfirm,
} from "@/components/admin";
import { ItemsTable } from "./ItemsTable";
import { BulkActionBar } from "./BulkActionBar";
import { ImportDialog } from "./ImportDialog";

const PAGE_SIZES = [25, 50, 100, 200];

/** The backend's message from an axios error, if any. */
function apiMessage(error: unknown): string | undefined {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof message === "string" ? message : undefined;
}
const ALL = "all";
const SORTS: ItemSortField[] = ["createdAt", "updatedAt", "name", "nameAr", "category"];

export default function ItemsPage() {
  return (
    <Suspense fallback={<LoadingState variant="table" />}>
      <ItemsList />
    </Suspense>
  );
}

function ItemsList() {
  // The filter the page was opened with: ?orphan=1 from the category tree, ?brandId=… from the brands
  // table, or this page's own on the way back from a product. (window.location still shows the page
  // being left while this one first renders.)
  const address = useSearchParams();
  const fromAddress = (name: string, fallback: string): string => address.get(name) || fallback;

  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [tree, setTree] = useState<CategoryTreeNode[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [searchInput, setSearchInput] = useState(() => fromAddress("q", ""));
  const [search, setSearch] = useState(searchInput);
  const [mainCategoryId, setMainCategoryId] = useState(() => fromAddress("main", ALL));
  const [subCategoryId, setSubCategoryId] = useState(() => fromAddress("sub", ALL));
  const [status, setStatus] = useState(() => fromAddress("status", ALL));
  const [pictures, setPictures] = useState(() => fromAddress("pictures", ALL));
  const [orphanOnly, setOrphanOnly] = useState(() => fromAddress("orphan", "") === "1");
  // "none" is the API's sentinel for products with no brand linked.
  const [brandId, setBrandId] = useState(() => fromAddress("brandId", ALL));

  // Sorting and paging
  const [sortBy, setSortBy] = useState<ItemSortField>(() => SORTS.find((f) => f === fromAddress("sort", "")) ?? "createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(() => (fromAddress("dir", "") === "asc" ? "asc" : "desc"));
  const [page, setPage] = useState(() => Math.max(1, Number(fromAddress("page", "1")) || 1));
  const [limit, setLimit] = useState(() => PAGE_SIZES.find((n) => String(n) === fromAddress("limit", "")) ?? 50);

  // Selection. `selectAllMatching` escalates a page-sized selection to every
  // product the filter matches, which is sent as a filter rather than as ids.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  // Debounce typing so each keystroke does not hit the API.
  useEffect(() => {
    if (searchInput === search) return;
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, search]);

  // The filter lives in the address, so coming back from a product finds the same list.
  useEffect(() => {
    const defaults: Record<string, string> = { page: "1", limit: "50", sort: "createdAt", dir: "desc" };
    const state = { q: search, main: mainCategoryId, sub: subCategoryId, status, pictures, orphan: orphanOnly ? "1" : "", brandId, page: String(page), limit: String(limit), sort: sortBy, dir: sortDir };
    const query = new URLSearchParams(Object.entries(state).filter(([k, v]) => v && v !== ALL && v !== defaults[k])).toString();
    const next = `/dashboard/items${query ? `?${query}` : ""}`;
    window.history.replaceState(null, "", next);
    rememberItemsAddress(next);
  }, [search, mainCategoryId, subCategoryId, status, pictures, orphanOnly, brandId, page, limit, sortBy, sortDir]);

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
      pictures: pictures === ALL ? undefined : (pictures as "studio" | "plain"),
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
    pictures,
    orphanOnly,
    brandId,
    sortBy,
    sortDir,
  ]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await apiClient.searchItems({
        ...filterParams,
        page,
        limit,
      });
      setItems(result.data || []);
      setTotal(result.total || 0);
      rememberItemsOrder((result.data || []).map((i) => i.id));
    } catch (error) {
      console.error("Error loading items:", error);
      setLoadError(error);
      toast.error(apiMessage(error) || "تعذّر تحميل الأصناف");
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
      .catch(() => toast.error("تعذّر تحميل التصنيفات"));
  }, []);

  useEffect(() => {
    // Inactive brands included: a product may still be linked to one, and the
    // filter has to be able to reach it.
    apiClient
      .getBrands(true)
      .then(setBrands)
      .catch(() => toast.error("تعذّر تحميل العلامات التجارية"));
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
      if (next.has(id)) next.delete(id);
      else next.add(id);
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
    } catch (error) {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, isActive: item.isActive } : i))
      );
      toast.error(apiMessage(error) || "تعذّر تحديث الصنف");
    } finally {
      setPendingId(null);
    }
  };

  const deleteItem = async (item: Item) => {
    const { confirmed } = await confirm({
      title: "حذف الصنف؟",
      description: `حذف «${item.name}»؟ لا يمكن التراجع. إذا كان مرتبطًا بطلب أو عرض مورد، ألغِ تفعيله بدلًا من حذفه.`,
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;
    setPendingId(item.id);
    try {
      await apiClient.deleteItem(item.id);
      toast.success("تم حذف الصنف");
      loadItems();
    } catch (error) {
      toast.error(apiMessage(error) || "تعذّر حذف الصنف");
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
        ? `، وتخطي ${formatNumber(result.skipped.length)}`
        : "";
      toast.success(`تم تحديث ${formatNumber(result.affected)} صنف${skipped}`);

      clearSelection();
      await loadItems();
      return result;
    } catch (error) {
      toast.error(apiMessage(error) || "تعذّر تنفيذ الإجراء الجماعي");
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
    } catch (error) {
      toast.error(apiMessage(error) || "تعذّر التصدير");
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
    setPictures(ALL);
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
    pictures !== ALL ||
    orphanOnly ||
    brandId !== ALL;

  return (
    <div className="space-y-6">
      <PageHeader
        title="الأصناف"
        description="إدارة كتالوج الأصناف وأسعارها وحالة ظهورها"
        meta={
          <Badge variant="neutral" className="numeric">
            {formatNumber(total)} صنف في الكتالوج
          </Badge>
        }
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => exportItems(false)}
              disabled={exporting || total === 0}
            >
              {exporting ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Download aria-hidden="true" />
              )}
              تصدير
            </Button>
            <Button variant="outline" onClick={() => setImporting(true)}>
              <Upload aria-hidden="true" />
              استيراد
            </Button>
            <Button asChild variant="electric">
              <Link href="/dashboard/items/new">
                <Plus aria-hidden="true" />
                إضافة صنف
              </Link>
            </Button>
          </>
        }
      />

      {/* Filters */}
      <Card>
        <CardContent className="space-y-3">
          {/* Two per row on a phone, so the products are not a whole screen below. */}
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
            <div className="relative col-span-2 sm:min-w-[220px] sm:flex-1">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="ابحث بالاسم أو الاسم العربي أو العلامة التجارية…"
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
              <SelectTrigger className="w-full sm:w-[210px]">
                <SelectValue placeholder="كل التصنيفات" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>كل التصنيفات</SelectItem>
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
              <SelectTrigger className="w-full sm:w-[210px]">
                <SelectValue placeholder="كل الفرعية" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>كل الفرعية</SelectItem>
                {subCategories.map((sub) => (
                  <SelectItem key={sub.id} value={sub.id}>
                    {sub.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value);
                setPage(1);
                clearSelection();
              }}
            >
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue placeholder="كل الحالات" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>كل الحالات</SelectItem>
                <SelectItem value="active">النشطة فقط</SelectItem>
                <SelectItem value="hidden">المخفية فقط</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={pictures}
              onValueChange={(value) => {
                setPictures(value);
                setPage(1);
                clearSelection();
              }}
            >
              <SelectTrigger className="w-full sm:w-[190px]">
                <SelectValue placeholder="كل الصور" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>كل الصور</SelectItem>
                <SelectItem value="plain">بدون صورة احترافية</SelectItem>
                <SelectItem value="studio">بصورة احترافية</SelectItem>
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
              <SelectTrigger className="w-full sm:w-[210px]">
                <SelectValue placeholder="كل العلامات" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>كل العلامات</SelectItem>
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
              title="الأصناف المضافة مباشرة إلى تصنيف رئيسي لا يمكن للعملاء تصفحها"
            >
              <TriangleAlert className="me-2 h-4 w-4" />
              في تصنيف رئيسي
              {orphanCount > 0 && ` (${formatNumber(orphanCount)})`}
            </Button>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <X className="me-2 h-4 w-4" />
                مسح الفلاتر
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* "Select all matching" escalation */}
      {pageFullySelected && !selectAllMatching && total > items.length && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border bg-surface px-3 py-2 text-sm">
          <span>تم تحديد كل الأصناف في هذه الصفحة ({formatNumber(items.length)}).</span>
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => setSelectAllMatching(true)}
          >
            تحديد كل الأصناف المطابقة للفلاتر ({formatNumber(total)})
          </Button>
        </div>
      )}

      {/* Results */}
      {loading ? (
        <LoadingState variant="table" count={8} />
      ) : loadError ? (
        <ErrorState error={loadError} onRetry={loadItems} />
      ) : items.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={<Package />}
            title="لا توجد أصناف مطابقة"
            description="جرّب تعديل البحث أو الفلاتر."
            action={
              <Button variant="outline" size="sm" onClick={resetFilters}>
                <X aria-hidden="true" />
                مسح الفلاتر
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<Package />}
            title="لا توجد أصناف بعد"
            description="ابدأ بإضافة أول صنف إلى الكتالوج، أو استورد ملف أصناف."
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard/items/new">
                  <Plus aria-hidden="true" />
                  إضافة صنف
                </Link>
              </Button>
            }
          />
        )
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
              عرض {formatNumber(firstRow)}–{formatNumber(lastRow)} من{" "}
              {formatNumber(total)}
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
                <SelectTrigger className="w-[120px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {formatNumber(size)} / صفحة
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
                الصفحة {formatNumber(page)} من {formatNumber(totalPages)}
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

      {confirmDialog}
    </div>
  );
}

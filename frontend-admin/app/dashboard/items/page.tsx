"use client";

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
      toast.error(error?.response?.data?.message || "Failed to load products");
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
      .catch(() => toast.error("Failed to load categories"));
  }, []);

  useEffect(() => {
    // Inactive brands included: a product may still be linked to one, and the
    // filter has to be able to reach it.
    apiClient
      .getBrands(true)
      .then(setBrands)
      .catch(() => toast.error("Failed to load brands"));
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
      toast.error(error?.response?.data?.message || "Failed to update product");
    } finally {
      setPendingId(null);
    }
  };

  const deleteItem = async (item: Item) => {
    if (
      !confirm(
        `Delete "${item.name}"? This cannot be undone. If it appears in an order or a supplier listing, disable it instead.`
      )
    ) {
      return;
    }
    setPendingId(item.id);
    try {
      await apiClient.deleteItem(item.id);
      toast.success("Product deleted");
      loadItems();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to delete product");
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
        ? `, ${result.skipped.length} skipped`
        : "";
      toast.success(`${result.affected} product(s) updated${skipped}`);

      clearSelection();
      await loadItems();
      return result;
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Bulk action failed");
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
      toast.error(error?.response?.data?.message || "Export failed");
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
          <h1 className="text-3xl font-bold">Products</h1>
          <p className="mt-1 text-muted-foreground">
            {total.toLocaleString()} products in the catalog
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => exportItems(false)}
            disabled={exporting || total === 0}
          >
            {exporting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            Export
          </Button>
          <Button variant="outline" onClick={() => setImporting(true)}>
            <Upload className="mr-2 h-4 w-4" />
            Import
          </Button>
          <Button asChild>
            <Link href="/dashboard/items/new">
              <Plus className="mr-2 h-4 w-4" />
              New Product
            </Link>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="space-y-3 pt-6">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search name, Arabic name, or brand..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-10"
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
                <SelectValue placeholder="All main categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All main categories</SelectItem>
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
                <SelectValue placeholder="All sub-categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All sub-categories</SelectItem>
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
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Any status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any status</SelectItem>
                <SelectItem value="active">Active only</SelectItem>
                <SelectItem value="hidden">Hidden only</SelectItem>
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
                <SelectValue placeholder="Any brand" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any brand</SelectItem>
                <SelectItem value="none">No brand</SelectItem>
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
              title="Products attached directly to a main category cannot be browsed by customers"
            >
              <TriangleAlert className="mr-2 h-4 w-4" />
              On a main category
              {orphanCount > 0 && ` (${orphanCount})`}
            </Button>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <X className="mr-2 h-4 w-4" />
                Clear filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* "Select all matching" escalation */}
      {pageFullySelected && !selectAllMatching && total > items.length && (
        <div className="rounded-md border bg-muted/50 p-3 text-sm">
          All {items.length} products on this page are selected.{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-4"
            onClick={() => setSelectAllMatching(true)}
          >
            Select all {total.toLocaleString()} matching this filter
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
            <h3 className="mb-2 text-lg font-semibold">No products found</h3>
            <p className="mb-4 text-muted-foreground">
              {hasFilters
                ? "Try adjusting your filters"
                : "Get started by creating your first product"}
            </p>
            {!hasFilters && (
              <Button asChild>
                <Link href="/dashboard/items/new">
                  <Plus className="mr-2 h-4 w-4" />
                  Create Product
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
              Showing {firstRow.toLocaleString()}–{lastRow.toLocaleString()} of{" "}
              {total.toLocaleString()}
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
                      {size} / page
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
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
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

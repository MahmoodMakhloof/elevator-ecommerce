"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import type { Category, Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Card } from "@/components/ui/card";
import { CardGridSkeleton } from "@/components/ui/card-grid-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { CatalogToolbar, type CatalogSort, type CatalogViewMode } from "./CatalogToolbar";
import { CatalogFilters, CatalogActiveFilters } from "./CatalogFilters";
import { CatalogResults, CATALOG_SKELETON_GRID } from "./CatalogResults";

interface Filters {
  search: string;
  categoryId: string;
  sort: CatalogSort;
}

const DEFAULT_FILTERS: Filters = {
  search: "",
  categoryId: "",
  sort: "latest",
};

type ViewMode = CatalogViewMode;

// Products fetched per request. "Load more" appends the next page so the full
// catalogue (all ~1,291 items, or a whole category) is reachable by browsing —
// not just the first page.
const PAGE_SIZE = 60;

function ItemsContent({
  lockedCategoryId,
  initialItems,
}: {
  lockedCategoryId?: string;
  initialItems?: Item[];
}) {
  const { t, locale } = useI18n();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<Item[]>(initialItems ?? []);
  const [categories, setCategories] = useState<Category[]>([]);
  const [total, setTotal] = useState(0);
  // Set by the API when the search only matched after correcting a typo
  // ("كالوم" → "كالون"), so the customer knows what they are looking at.
  const [didYouMean, setDidYouMean] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  // Already have the first page from the server on a category landing page,
  // so don't flash a skeleton over content that is right there.
  const [loading, setLoading] = useState(!(initialItems && initialItems.length));
  const [error, setError] = useState(false);
  const [filters, setFilters] = useState<Filters>(
    lockedCategoryId
      ? { ...DEFAULT_FILTERS, categoryId: lockedCategoryId }
      : DEFAULT_FILTERS,
  );

  // Presentation-only refinements layered over the loaded items.
  const [priceRange, setPriceRange] = useState<[number, number] | null>(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState("");
  const [view, setView] = useState<ViewMode>("grid");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Initialize filters from URL parameters (category / subcategory / search).
  useEffect(() => {
    const categoryFromUrl = searchParams.get("category");
    const subcategoryFromUrl = searchParams.get("subcategory");
    const searchFromUrl = searchParams.get("search");

    if (lockedCategoryId) {
      // The category is part of the URL path here; a query param must not
      // silently move the visitor to a different category than the one the
      // page's metadata and canonical describe.
      if (searchFromUrl != null) {
        setFilters((prev) => ({ ...prev, search: searchFromUrl }));
      }
      return;
    }

    if (categoryFromUrl || subcategoryFromUrl || searchFromUrl) {
      setFilters((prev) => ({
        ...prev,
        ...(categoryFromUrl || subcategoryFromUrl
          ? { categoryId: subcategoryFromUrl || categoryFromUrl || "" }
          : {}),
        ...(searchFromUrl != null ? { search: searchFromUrl } : {}),
      }));
    }
  }, [searchParams, lockedCategoryId]);

  const loadData = async () => {
    setLoading(true);
    setError(false);
    try {
      const [itemsRes, categoriesRes] = await Promise.all([
        // Category and search go to the server. Filtering them client-side would
        // only ever search the page already loaded, so a category whose items
        // fall outside that page would look empty.
        apiClient.getItems({
          page: 1,
          limit: PAGE_SIZE,
          ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
          ...(filters.search ? { search: filters.search } : {}),
        }),
        apiClient.getCategories(),
      ]);

      setItems(itemsRes.items || []);
      setTotal(itemsRes.total ?? (itemsRes.items?.length || 0));
      setDidYouMean(itemsRes.didYouMean ?? null);
      setPage(1);
      setCategories(categoriesRes);
    } catch (err) {
      console.error("Error loading data:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  // Append the next page of the current category/search to what's already shown.
  const loadMore = async () => {
    if (loadingMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await apiClient.getItems({
        page: nextPage,
        limit: PAGE_SIZE,
        ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
        ...(filters.search ? { search: filters.search } : {}),
      });
      setItems((prev) => [...prev, ...(res.items || [])]);
      setTotal(res.total ?? total);
      setPage(nextPage);
    } catch (err) {
      console.error("Error loading more products:", err);
    } finally {
      setLoadingMore(false);
    }
  };

  // Refetch when the server-side filters change. Search is debounced so typing
  // does not fire a request per keystroke.
  useEffect(() => {
    const handle = setTimeout(loadData, filters.search ? 300 : 0);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.categoryId, filters.search]);

  // Derive the available price bounds + brand list from the loaded catalogue.
  const priceBounds = useMemo<[number, number]>(() => {
    if (items.length === 0) return [0, 0];
    const prices = items.map((i) => i.finalPrice || 0);
    return [Math.floor(Math.min(...prices)), Math.ceil(Math.max(...prices))];
  }, [items]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => i.brand && set.add(i.brand));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        // Category and search are applied by the API (see loadData). Repeating
        // the category test here would drop the subcategory items the server
        // correctly returned for a parent category.

        // Presentation refinements
        if (inStockOnly && !item.stockAvailability?.isAvailable) {
          return false;
        }
        if (selectedBrand && item.brand !== selectedBrand) {
          return false;
        }
        if (priceRange) {
          const p = item.finalPrice || 0;
          if (p < priceRange[0] || p > priceRange[1]) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (filters.sort === "price-asc") {
          return a.finalPrice - b.finalPrice;
        }
        if (filters.sort === "price-desc") {
          return b.finalPrice - a.finalPrice;
        }
        return 0;
      });
  }, [items, filters.sort, inStockOnly, selectedBrand, priceRange]);

  const activePrice = priceRange ?? priceBounds;
  const priceDirty =
    priceRange != null &&
    (priceRange[0] !== priceBounds[0] || priceRange[1] !== priceBounds[1]);
  const hasActiveFilters = Boolean(
    filters.search ||
      filters.categoryId ||
      inStockOnly ||
      selectedBrand ||
      priceDirty
  );
  // Searches subcategories too, so selecting one still names it in the active
  // filter chip rather than leaving the chip blank.
  const activeCategory = useMemo(() => {
    for (const category of categories) {
      if (category.id === filters.categoryId) return category;
      const child = category.children?.find((c) => c.id === filters.categoryId);
      if (child) return child;
    }
    return undefined;
  }, [categories, filters.categoryId]);

  const resetAll = () => {
    setFilters(DEFAULT_FILTERS);
    setInStockOnly(false);
    setSelectedBrand("");
    setPriceRange(null);
  };
  const activeFilterCount = [filters.categoryId, inStockOnly, selectedBrand, priceDirty].filter(
    Boolean
  ).length;
  const activeCategoryLabel =
    filters.categoryId && activeCategory
      ? locale === "ar"
        ? activeCategory.nameAr || activeCategory.name
        : activeCategory.name
      : undefined;

  const filterRailProps = {
    categories,
    categoryId: filters.categoryId,
    onCategoryChange: (categoryId: string) =>
      setFilters((prev) => ({ ...prev, categoryId })),
    priceBounds,
    activePrice,
    onPriceChange: (range: [number, number]) => setPriceRange(range),
    inStockOnly,
    onToggleInStock: () => setInStockOnly((v) => !v),
    brands,
    selectedBrand,
    onBrandChange: setSelectedBrand,
    hasActiveFilters,
    onReset: resetAll,
  };

  const countLabel = loading
    ? locale === "ar"
      ? "جارٍ تحميل المنتجات..."
      : "Loading products..."
    : locale === "ar"
    ? `${total.toLocaleString("ar-EG")} منتج متاح`
    : `${total.toLocaleString()} ${total === 1 ? "product" : "products"} available`;

  return (
    <div className="space-y-5">
      {/* The page owns the <h1> (PageHeader). On a category page this block is
          a sub-section, so it gets an h2; on /items the count line is enough. */}
      <div className="flex flex-col gap-1">
        {lockedCategoryId && <h2 className="text-h2 text-foreground">{t.items.title}</h2>}
        <p className="text-small text-muted-foreground" aria-live="polite">
          {countLabel}
        </p>
        {!loading && didYouMean && filters.search && (
          <p className="text-small text-muted-foreground" role="status">
            {locale === "ar" ? (
              <>
                عرض نتائج <span className="font-semibold text-foreground">«{didYouMean}»</span>{" "}
                بدلاً من «{filters.search}»
              </>
            ) : (
              <>
                Showing results for{" "}
                <span className="font-semibold text-foreground">“{didYouMean}”</span> instead of
                “{filters.search}”
              </>
            )}
          </p>
        )}
      </div>

      <CatalogToolbar
        search={filters.search}
        onSearchChange={(search) => setFilters((prev) => ({ ...prev, search }))}
        sort={filters.sort}
        onSortChange={(sort) => setFilters((prev) => ({ ...prev, sort }))}
        view={view}
        onViewChange={setView}
        activeFilterCount={activeFilterCount}
        onOpenFilters={() => setMobileFiltersOpen(true)}
      />

      {hasActiveFilters && (
        <CatalogActiveFilters
          search={filters.search}
          onClearSearch={() => setFilters((prev) => ({ ...prev, search: "" }))}
          categoryLabel={activeCategoryLabel}
          onClearCategory={() => setFilters((prev) => ({ ...prev, categoryId: "" }))}
          selectedBrand={selectedBrand}
          onClearBrand={() => setSelectedBrand("")}
          inStockOnly={inStockOnly}
          onClearInStock={() => setInStockOnly(false)}
          priceDirty={priceDirty}
          activePrice={activePrice}
          onClearPrice={() => setPriceRange(null)}
          onReset={resetAll}
        />
      )}

      {/* Phone/tablet filters: bottom sheet (centred dialog from md). */}
      <BottomSheet
        open={mobileFiltersOpen}
        onOpenChange={setMobileFiltersOpen}
        title={t.items.filters}
        closeLabel={locale === "ar" ? "إغلاق" : "Close"}
        footer={
          <div className="flex gap-2">
            {hasActiveFilters && (
              <Button variant="outline" size="touch" onClick={resetAll} className="shrink-0">
                {t.items.clearFilters}
              </Button>
            )}
            <Button size="touch" className="flex-1" onClick={() => setMobileFiltersOpen(false)}>
              {loading
                ? locale === "ar"
                  ? "عرض النتائج"
                  : "Show results"
                : locale === "ar"
                ? `عرض النتائج (${filteredItems.length.toLocaleString("ar-EG")})`
                : `Show results (${filteredItems.length.toLocaleString()})`}
            </Button>
          </div>
        }
      >
        <CatalogFilters {...filterRailProps} showReset={false} />
      </BottomSheet>

      {/* Body: rail + results */}
      <div className="flex flex-col gap-8 lg:flex-row">
        {/* Desktop filter rail */}
        <aside className="hidden w-64 shrink-0 lg:block">
          <Card className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto p-5">
            <CatalogFilters {...filterRailProps} />
          </Card>
        </aside>

        {/* Results */}
        <div className="min-w-0 flex-1">
          <CatalogResults
            loading={loading}
            error={error}
            onRetry={loadData}
            view={view}
            items={filteredItems}
            loadedCount={items.length}
            total={total}
            loadingMore={loadingMore}
            onLoadMore={loadMore}
          />
        </div>
      </div>
    </div>
  );
}

export function CatalogBrowser({
  lockedCategoryId,
  initialItems,
}: {
  /** Category landing pages pin the filter and hide the category picker. */
  lockedCategoryId?: string;
  /** First page rendered on the server, so the grid is never empty on arrival. */
  initialItems?: Item[];
} = {}) {
  return (
    <>
      <Suspense
        fallback={
          <div className="space-y-5">
            <Skeleton className="h-5 w-40" />
            <div className="flex flex-wrap gap-2 lg:flex-nowrap lg:gap-3">
              <Skeleton className="h-11 basis-full lg:basis-auto lg:flex-1" />
              <Skeleton className="h-11 flex-1 lg:hidden" />
              <Skeleton className="h-11 flex-1 lg:w-56 lg:flex-none" />
            </div>
            <div className="flex flex-col gap-8 lg:flex-row">
              <Skeleton className="hidden h-96 w-64 shrink-0 rounded-md lg:block" />
              <CardGridSkeleton count={8} className={`flex-1 ${CATALOG_SKELETON_GRID}`} />
            </div>
          </div>
        }
      >
        <ItemsContent lockedCategoryId={lockedCategoryId} initialItems={initialItems} />
      </Suspense>
    </>
  );
}

"use client";

import { useEffect, useRef, useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { PageContainer } from "@/components/layout/PageContainer";
import type { Category, Item } from "@/lib/types";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useHeroSearchStore } from "@/lib/store/heroSearch.store";
import { Slider } from "@/components/ui/slider";
import { FaultHits } from "@/components/fault-codes/FaultHits";
import { ProductGrid } from "@/components/product/ProductGrid";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, cn, isUnpriced } from "@/lib/utils";
import { productPath } from "@/lib/seo/site";
import { trimmedSrc } from "@/lib/media/trimmed";
import { arProducts } from "@/lib/i18n/plural";
import {
  Search,
  X,
  SlidersHorizontal,
  LayoutGrid,
  Rows3,
  PackageCheck,
  Tag,
  Layers,
  Filter,
} from "lucide-react";

interface Filters {
  search: string;
  categoryId: string;
  sort: "recommended" | "newest" | "price-asc" | "price-desc";
}

const DEFAULT_FILTERS: Filters = {
  search: "",
  categoryId: "",
  sort: "recommended",
};

// The price sorts rearrange the loaded page; the server only knows these two.
const serverSort = (sort: Filters["sort"]) => (sort === "newest" ? "newest" : "recommended");

type ViewMode = "grid" | "list";

// Products fetched per request. "Load more" appends the next page so the full
// catalogue (all ~1,291 items, or a whole category) is reachable by browsing —
// not just the first page.
const PAGE_SIZE = 60;

function ItemsContent({
  lockedCategoryId,
  lockedChoice,
  initialItems,
  initialTotal,
  pageOwnsTitle,
}: {
  lockedCategoryId?: string;
  lockedChoice?: string;
  initialItems?: Item[];
  initialTotal?: number;
  pageOwnsTitle?: boolean;
}) {
  const { t, locale } = useI18n();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<Item[]>(initialItems ?? []);
  const [categories, setCategories] = useState<Category[]>([]);
  const [total, setTotal] = useState(initialTotal ?? initialItems?.length ?? 0);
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

  // The page's own choice («10 حصان») belongs to its shelf: picking another category leaves it behind.
  const choice = lockedChoice && filters.categoryId === lockedCategoryId ? { facet: lockedChoice } : {};

  // The server's first page is already on screen: the first read refreshes it in place, without a skeleton over it.
  const refreshing = useRef(Boolean(initialItems?.length));
  const loadData = async () => {
    if (!refreshing.current) setLoading(true);
    refreshing.current = false;
    setError(false);
    try {
      const [itemsRes, categoriesRes] = await Promise.all([
        // Category and search go to the server. Filtering them client-side would
        // only ever search the page already loaded, so a category whose items
        // fall outside that page would look empty.
        apiClient.getItems({
          page: 1,
          limit: PAGE_SIZE,
          sort: serverSort(filters.sort),
          ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
          ...choice,
          ...(filters.search ? { search: filters.search } : {}),
          // Server-side: the purchasable items may sit anywhere in the
          // catalogue, not on the page already loaded.
          ...(inStockOnly ? { inStock: true } : {}),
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
        sort: serverSort(filters.sort),
        ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
        ...choice,
        ...(filters.search ? { search: filters.search } : {}),
        ...(inStockOnly ? { inStock: true } : {}),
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
  }, [filters.categoryId, filters.search, serverSort(filters.sort), inStockOnly]);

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

        // Presentation refinements (stock is applied by the API, see loadData)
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
  }, [items, filters.sort, selectedBrand, priceRange]);

  const activePrice = priceRange ?? priceBounds;
  const priceDirty =
    priceRange != null &&
    (priceRange[0] !== priceBounds[0] || priceRange[1] !== priceBounds[1]);
  // On a category page the page's own category is the scope, not a filter
  // the visitor chose: no chip, no badge, and "clear" keeps it.
  const categoryFiltered = Boolean(
    filters.categoryId && filters.categoryId !== lockedCategoryId,
  );
  const sheetFilterCount = [categoryFiltered, inStockOnly, selectedBrand, priceDirty].filter(Boolean).length;
  const hasActiveFilters = Boolean(
    filters.search ||
      categoryFiltered ||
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

  const setHeaderQuery = useHeroSearchStore((s) => s.setQuery);
  const clearSearch = () => {
    setFilters((prev) => ({ ...prev, search: "" }));
    setHeaderQuery("");
  };

  // «اعرض N نتيجة»: the count after every filter, the in-memory ones too.
  const resultCount = selectedBrand || priceDirty ? filteredItems.length : total;
  const showResultsLabel =
    locale === "ar"
      ? resultCount === 1
        ? "اعرض نتيجة واحدة"
        : resultCount === 2
          ? "اعرض نتيجتين"
          : `اعرض ${resultCount} ${resultCount >= 3 && resultCount <= 10 ? "نتائج" : "نتيجة"}`
      : `Show ${resultCount} ${resultCount === 1 ? "result" : "results"}`;

  const resetAll = () => {
    setHeaderQuery("");
    setFilters(
      lockedCategoryId
        ? { ...DEFAULT_FILTERS, categoryId: lockedCategoryId }
        : DEFAULT_FILTERS,
    );
    setInStockOnly(false);
    setSelectedBrand("");
    setPriceRange(null);
  };

  /* ---------- Filter rail (shared between desktop sidebar + mobile sheet) ---------- */
  const FilterRail = (
    <div className="space-y-4">
      {/* Categories */}
      <div className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
          <Layers className="h-4 w-4 text-muted-foreground" />
          {t.items.category}
        </h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, categoryId: "" }))}
            className={cn(
              "flex w-full items-center justify-between rounded-md px-3 py-2 text-start text-sm transition-colors",
              !filters.categoryId
                ? "bg-accent font-semibold text-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {t.items.allCategories}
          </button>
          {categories.map((category) => {
            const children = category.children ?? [];
            const active = filters.categoryId === category.id;
            const childActive = children.some((c) => c.id === filters.categoryId);
            // Items hang off leaf categories, so a parent's own count is 0.
            // Roll the children up, or the whole tree reads as empty.
            const count =
              children.length > 0
                ? children.reduce((sum, c) => sum + (c._count?.items ?? 0), 0)
                : category._count?.items ?? 0;
            return (
              <div key={category.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, categoryId: category.id }))
                  }
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-start text-sm transition-colors",
                    active
                      ? "bg-accent font-semibold text-accent-foreground"
                      : childActive
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span className="truncate">
                    {locale === "ar" ? category.nameAr || category.name : category.name}
                  </span>
                  {count > 0 && !filters.search && (
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {count}
                    </span>
                  )}
                </button>

                {/* Subcategories, revealed once this branch is the active one. */}
                {(active || childActive) && children.length > 0 && (
                  <div className="ms-3 space-y-0.5 border-s border-border ps-2">
                    {children.map((child) => (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() =>
                          setFilters((prev) => ({ ...prev, categoryId: child.id }))
                        }
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-start text-sm transition-colors",
                          filters.categoryId === child.id
                            ? "bg-accent font-semibold text-accent-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <span className="truncate">
                          {locale === "ar" ? child.nameAr || child.name : child.name}
                        </span>
                        {!filters.search && typeof child._count?.items === "number" && (
                          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                            {child._count.items}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Price range */}
      {priceBounds[1] > priceBounds[0] && (
        <div className="space-y-4 border-t border-border pt-6">
          <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
            <Tag className="h-4 w-4 text-muted-foreground" />
            {t.items.priceRange}
          </h3>
          <Slider
            min={priceBounds[0]}
            max={priceBounds[1]}
            step={Math.max(1, Math.round((priceBounds[1] - priceBounds[0]) / 100))}
            value={[activePrice[0], activePrice[1]]}
            onValueChange={(val) =>
              setPriceRange([val[0], val[1]] as [number, number])
            }
          />
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground tabular-nums">
            <span>{formatCurrency(activePrice[0], locale)}</span>
            <span>{formatCurrency(activePrice[1], locale)}</span>
          </div>
        </div>
      )}

      {/* Availability */}
      <div className="space-y-3 border-t border-border pt-6">
        <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
          <PackageCheck className="h-4 w-4 text-muted-foreground" />
          {t.items.availability}
        </h3>
        <button
          type="button"
          role="switch"
          aria-checked={inStockOnly}
          onClick={() => setInStockOnly((v) => !v)}
          className="flex w-full items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2.5 text-sm transition-colors hover:border-border-strong"
        >
          <span className="font-medium text-foreground">
            {locale === "ar" ? "المتوفر فقط" : "In stock only"}
          </span>
          <span
            className={cn(
              "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
              inStockOnly ? "bg-primary" : "bg-muted"
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 transform rounded-full bg-card shadow-sm transition-transform",
                inStockOnly ? "translate-x-4 rtl:-translate-x-4" : "translate-x-0.5 rtl:-translate-x-0.5"
              )}
            />
          </span>
        </button>
      </div>

      {/* Brand */}
      {brands.length > 0 && (
        <div className="space-y-3 border-t border-border pt-6">
          <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
            <Tag className="h-4 w-4 text-muted-foreground" />
            {locale === "ar" ? "العلامة التجارية" : "Brand"}
          </h3>
          <div className="flex flex-wrap gap-2">
            {brands.map((brand) => {
              const active = selectedBrand === brand;
              return (
                <button
                  key={brand}
                  type="button"
                  onClick={() => setSelectedBrand(active ? "" : brand)}
                  className={cn(
                    "rounded-md border px-3 py-1 text-xs font-medium transition-colors",
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground"
                  )}
                >
                  {brand}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {hasActiveFilters && (
        <div className="border-t border-border pt-6">
          <Button
            variant="outline"
            size="sm"
            onClick={resetAll}
            className="w-full gap-1.5"
          >
            <X className="h-3.5 w-3.5" />
            {t.items.clearFilters}
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3 md:space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-1">
        {/* On a category page the page itself owns the <h1> and already names
            what is listed, so a second "Products" heading only takes room:
            keep it for screen readers, show just the count. */}
        {lockedCategoryId || pageOwnsTitle ? (
          <h2 className="sr-only">{t.items.title}</h2>
        ) : (
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{t.items.title}</h1>
        )}
        <p className="text-sm text-muted-foreground">
          {loading
            ? locale === "ar"
              ? "جارٍ تحميل المنتجات..."
              : "Loading products..."
            : locale === "ar"
            ? total === 0
              ? "لا توجد منتجات مطابقة"
              : `${arProducts(total)} ${arAvailable(total)}`
            : `${total.toLocaleString("en-US")} ${total === 1 ? "product" : "products"} available`}
        </p>
        {!loading && didYouMean && filters.search && (
          <p className="text-sm text-muted-foreground" role="status">
            {locale === "ar" ? (
              <>
                عرض نتائج <span className="font-semibold text-foreground"><bdi>«{didYouMean}»</bdi></span>{" "}
                بدلاً من <bdi>«{filters.search}»</bdi>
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

      {/* Top toolbar: search + sort + view toggle */}
      {/* Phones: search on one row, filters + sort side by side under it, no
          card around them. Desktop: one carded row. */}
      <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center lg:gap-3 lg:rounded-lg lg:border lg:border-border lg:bg-card lg:p-4 lg:shadow-sm">
        {/* Search */}
        <div className="relative col-span-2 hidden flex-1 lg:block">
          <Search className="absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground start-3" />
          <Input
            placeholder={t.items.searchPlaceholder}
            value={filters.search}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, search: e.target.value }))
            }
            className="ps-10 pe-9"
          />
          {filters.search && (
            <button
              type="button"
              onClick={clearSearch}
              className="absolute top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground end-2"
              aria-label={locale === "ar" ? "مسح البحث" : "Clear search"}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Mobile filter trigger */}
        <Button
          variant="outline"
          className="h-11 gap-2 lg:hidden"
          onClick={() => setMobileFiltersOpen(true)}
          aria-haspopup="dialog"
        >
          <Filter className="h-4 w-4" />
          {t.items.filters}
          {/* Only the sheet's own filters count: a search alone used to show a «0» badge. */}
          {sheetFilterCount > 0 && (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground">
              {sheetFilterCount}
            </span>
          )}
        </Button>

        {/* Sort */}
        <Select
          value={filters.sort}
          onValueChange={(value: Filters["sort"]) =>
            setFilters((prev) => ({ ...prev, sort: value }))
          }
        >
          <SelectTrigger className="lg:w-[210px]">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="recommended">{t.items.sortOptions.recommended}</SelectItem>
            <SelectItem value="newest">{t.items.sortOptions.newest}</SelectItem>
            <SelectItem value="price-asc">{t.items.sortOptions.priceAsc}</SelectItem>
            <SelectItem value="price-desc">{t.items.sortOptions.priceDesc}</SelectItem>
          </SelectContent>
        </Select>

        {/* View toggle */}
        <div className="hidden items-center gap-1 rounded-md border border-border bg-surface p-1 lg:flex">
          <button
            type="button"
            onClick={() => setView("grid")}
            aria-label={locale === "ar" ? "عرض شبكي" : "Grid view"}
            aria-pressed={view === "grid"}
            className={cn(
              "grid h-8 w-8 place-items-center rounded transition-colors",
              view === "grid"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            aria-label={locale === "ar" ? "عرض قائمة" : "List view"}
            aria-pressed={view === "list"}
            className={cn(
              "grid h-8 w-8 place-items-center rounded transition-colors",
              view === "list"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Rows3 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Active filter chips */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {locale === "ar" ? "عوامل التصفية:" : "Active:"}
          </span>

          {filters.search && (
            <button
              type="button"
              onClick={clearSearch}
              className="group inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-accent/70"
            >
              <Search className="h-3 w-3" />
              <span>
                {locale === "ar" ? "بحث: " : "Search: "}
                <bdi>{locale === "ar" ? `«${filters.search}»` : `“${filters.search}”`}</bdi>
              </span>
              <X className="h-3 w-3 opacity-70 group-hover:opacity-100" />
            </button>
          )}

          {categoryFiltered && activeCategory && (
            <button
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, categoryId: "" }))}
              className="group inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-accent/70"
            >
              <span>
                {locale === "ar"
                  ? activeCategory.nameAr || activeCategory.name
                  : activeCategory.name}
              </span>
              <X className="h-3 w-3 opacity-70 group-hover:opacity-100" />
            </button>
          )}

          {selectedBrand && (
            <button
              type="button"
              onClick={() => setSelectedBrand("")}
              className="group inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-accent/70"
            >
              <span>{selectedBrand}</span>
              <X className="h-3 w-3 opacity-70 group-hover:opacity-100" />
            </button>
          )}

          {inStockOnly && (
            <button
              type="button"
              onClick={() => setInStockOnly(false)}
              className="group inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-accent/70"
            >
              <span>{locale === "ar" ? "المتوفر فقط" : "In stock only"}</span>
              <X className="h-3 w-3 opacity-70 group-hover:opacity-100" />
            </button>
          )}

          {priceDirty && (
            <button
              type="button"
              onClick={() => setPriceRange(null)}
              className="group inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-accent/70"
            >
              <span className="tabular-nums">
                {formatCurrency(activePrice[0], locale)} – {formatCurrency(activePrice[1], locale)}
              </span>
              <X className="h-3 w-3 opacity-70 group-hover:opacity-100" />
            </button>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={resetAll}
            className="h-7 gap-1.5 px-2 text-muted-foreground"
          >
            <X className="h-3.5 w-3.5" />
            {t.items.clearFilters}
          </Button>
        </div>
      )}

      {/* Mobile filter sheet: a bottom sheet with a sticky result count (W-06). */}
      <Dialog open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <DialogContent
          className="bottom-0 left-0 top-auto flex max-h-[88dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-b-none rounded-t-xl p-0 data-[state=closed]:slide-out-to-bottom data-[state=closed]:slide-out-to-left-0 data-[state=open]:slide-in-from-bottom data-[state=open]:slide-in-from-left-0 data-[state=closed]:slide-out-to-top-0 data-[state=open]:slide-in-from-top-0 lg:hidden"
        >
          <div className="border-b border-border px-5 py-4 pe-12">
            <DialogTitle className="text-base font-semibold">{t.items.filters}</DialogTitle>
            <DialogDescription className="sr-only">
              {locale === "ar" ? "اختر التصنيف والسعر والتوفر" : "Pick category, price and availability"}
            </DialogDescription>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">{FilterRail}</div>
          <div className="border-t border-border bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button className="h-11 w-full" onClick={() => setMobileFiltersOpen(false)}>
              {showResultsLabel}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Body: rail + results */}
      <div className="flex flex-col gap-5 lg:flex-row">
        {/* Desktop filter rail */}
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-lg border border-border bg-card p-5 shadow-sm">
            {FilterRail}
          </div>
        </aside>

        {/* Results */}
        <div className="min-w-0 flex-1">
          {filters.search ? <FaultHits q={filters.search} noProducts={!loading && !error && total === 0} lang={locale === "en" ? "en" : "ar"} /> : null}
          {loading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm"
                >
                  <Skeleton className="aspect-[4/3] w-full rounded-none" />
                  <div className="space-y-3 p-5">
                    <Skeleton className="h-4 w-16 rounded-full" />
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-3 w-full" />
                    <div className="flex items-end justify-between border-t border-border pt-4">
                      <Skeleton className="h-6 w-20" />
                      <Skeleton className="h-10 w-16 rounded-lg" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <ErrorState
              title={locale === "ar" ? "تعذر تحميل المنتجات" : "Couldn't load products"}
              description={
                locale === "ar"
                  ? "حدث خطأ أثناء جلب المنتجات."
                  : "Something went wrong while fetching products."
              }
              onRetry={loadData}
            />
          ) : view === "list" ? (
            <ProductList
              items={filteredItems}
              locale={locale}
              emptyQuery={filters.search}
              onClearFilters={hasActiveFilters ? resetAll : undefined}
            />
          ) : (
            <ProductGrid
              items={filteredItems}
              priorityCount={4}
              emptyQuery={filters.search}
              onClearFilters={hasActiveFilters ? resetAll : undefined}
            />
          )}

          {/* Load more — reveals the rest of the catalogue/category beyond the
              first page. Hidden once every item for the current view is loaded. */}
          {!loading && !error && items.length < total && (
            <div className="mt-6 flex flex-col items-center gap-3">
              <p className="text-xs text-muted-foreground tabular-nums">
                {locale === "ar"
                  ? `عرض ${items.length.toLocaleString("ar-EG-u-nu-latn")} من ${total.toLocaleString("ar-EG-u-nu-latn")}`
                  : `Showing ${items.length.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`}
              </p>
              <Button
                variant="outline"
                size="lg"
                onClick={loadMore}
                disabled={loadingMore}
                className="min-w-52 gap-2"
              >
                {loadingMore
                  ? locale === "ar"
                    ? "جارٍ التحميل..."
                    : "Loading..."
                  : locale === "ar"
                  ? "عرض المزيد من المنتجات"
                  : "Show more products"}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Compact list view (presentation alternative to the grid) ---------- */
function ListItemThumb({ src, alt }: { src: string | null; alt: string }) {
  const [error, setError] = useState(false);
  if (!src || error) {
    return <ProductImagePlaceholder iconClassName="h-7 w-7" />;
  }
  return (
    <img
      src={trimmedSrc(src)}
      alt={alt}
      onError={() => setError(true)}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
}

function ProductList({
  items,
  locale,
  emptyQuery,
  onClearFilters,
}: {
  items: Item[];
  locale: string;
  emptyQuery?: string;
  onClearFilters?: () => void;
}) {
  if (items.length === 0) {
    // Reuse the grid's EmptyState by delegating.
    return <ProductGrid items={items} emptyQuery={emptyQuery} onClearFilters={onClearFilters} />;
  }
  return (
    <div className="space-y-3">
      {items.map((item) => {
        const name = locale === "ar" ? item.nameAr || item.name : item.name;
        const image =
          Array.isArray(item.images) && item.images.length > 0
            ? item.images[0]
            : null;
        const inStock = item.stockAvailability?.isAvailable || false;
        const categoryName =
          locale === "ar"
            ? item.category.nameAr || item.category.name
            : item.category.name;
        return (
          <Link
            key={item.id}
            href={productPath(item)}
            className="group flex items-center gap-4 rounded-lg border border-border bg-card p-3 shadow-sm transition-all hover:border-border-strong hover:shadow-md"
          >
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md border border-border bg-surface sm:h-24 sm:w-24">
              <ListItemThumb src={image} alt={name} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <Badge variant="outline" className="text-[11px] text-muted-foreground">
                {categoryName}
              </Badge>
              <h3 className="line-clamp-1 text-sm font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary sm:text-base">
                {name}
              </h3>
              <Badge variant={isUnpriced(item) ? "secondary" : inStock ? "success" : "destructive"} className="text-[11px]">
                {isUnpriced(item)
                  ? locale === "ar"
                    ? "بعرض سعر"
                    : "On quote"
                  : inStock
                  ? locale === "ar"
                    ? "متوفر"
                    : "In stock"
                  : locale === "ar"
                  ? "غير متوفر"
                  : "Out of stock"}
              </Badge>
            </div>
            <div className="shrink-0 text-end">
              {/* No supplier listing => no price to show at all */}
              {isUnpriced(item) ? (
                <p className="text-sm font-semibold tracking-tight text-foreground">
                  {locale === "ar" ? "بعرض سعر" : "On request"}
                </p>
              ) : (
                <>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    {locale === "ar" ? "السعر" : "Price"}
                  </span>
                  <p className="text-lg font-bold tracking-tight text-electric">
                    {formatCurrency(item.finalPrice || 0, locale === "en" ? "en" : "ar")}
                  </p>
                </>
              )}
            </div>
          </Link>
        );
      })}
    </div>
  );
}

/** «متاح» agreeing with the Arabic count (1 متاح، 2 متاحان، 3–10 متاحة، 11–99 متاحًا، 100+ متاح). */
function arAvailable(n: number): string {
  const r = new Intl.PluralRules("ar").select(n);
  return r === "two" ? "متاحان" : r === "few" ? "متاحة" : r === "many" ? "متاحًا" : "متاح";
}

export function CatalogBrowser({
  lockedCategoryId,
  lockedChoice,
  initialItems,
  initialTotal,
  pageOwnsTitle,
}: {
  /** Category landing pages pin the filter and hide the category picker. */
  lockedCategoryId?: string;
  /** The page of one choice of that category («italian», «10-hp»): only its products. */
  lockedChoice?: string;
  /** First page rendered on the server, so the grid is never empty on arrival. */
  initialItems?: Item[];
  /** How many there are in all, so the count is right before the first read in the browser. */
  initialTotal?: number;
  /** The page renders its own visible <h1> on the server (the browser below
   *  only renders in the client), so this one must not add a second. */
  pageOwnsTitle?: boolean;
} = {}) {
  return (
    <>
      <Suspense
        fallback={
          <div className="space-y-4">
            {pageOwnsTitle ? <Skeleton className="h-5 w-32" /> : <Skeleton className="h-10 w-48" />}
            <Skeleton className="h-16 w-full rounded-lg" />
            <div className="flex flex-col gap-5 lg:flex-row">
              <Skeleton className="hidden h-96 w-64 shrink-0 rounded-lg lg:block" />
              {/* ItemsContent reads useSearchParams, so on a static/ISR page the
                  server renders only this fallback. Showing the server-fetched
                  first page here (instead of skeletons) puts real product links
                  in the HTML crawlers index; the interactive grid replaces it on
                  hydration. */}
              {initialItems && initialItems.length > 0 ? (
                <div className="min-w-0 flex-1">
                  <ProductGrid items={initialItems} priorityCount={4} />
                </div>
              ) : (
                <div className="grid grid-cols-1 flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-80 rounded-lg" />
                  ))}
                </div>
              )}
            </div>
          </div>
        }
      >
        <ItemsContent lockedCategoryId={lockedCategoryId} lockedChoice={lockedChoice} initialItems={initialItems} initialTotal={initialTotal} pageOwnsTitle={pageOwnsTitle} />
      </Suspense>
    </>
  );
}

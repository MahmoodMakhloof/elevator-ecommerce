"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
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
import { ProductGrid } from "@/components/product/ProductGrid";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, X, SlidersHorizontal, AlertCircle } from "lucide-react";

interface Filters {
  search: string;
  categoryId: string;
  sort: "latest" | "price-asc" | "price-desc";
}

const DEFAULT_FILTERS: Filters = {
  search: "",
  categoryId: "",
  sort: "latest",
};

function ItemsContent() {
  const { t, locale } = useI18n();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  // Initialize filters from URL parameters (category / subcategory / search).
  useEffect(() => {
    const categoryFromUrl = searchParams.get("category");
    const subcategoryFromUrl = searchParams.get("subcategory");
    const searchFromUrl = searchParams.get("search");

    if (categoryFromUrl || subcategoryFromUrl || searchFromUrl) {
      setFilters((prev) => ({
        ...prev,
        ...(categoryFromUrl || subcategoryFromUrl
          ? { categoryId: subcategoryFromUrl || categoryFromUrl || "" }
          : {}),
        ...(searchFromUrl != null ? { search: searchFromUrl } : {}),
      }));
    }
  }, [searchParams]);

  const loadData = async () => {
    setLoading(true);
    setError(false);
    try {
      const [itemsRes, categoriesRes] = await Promise.all([
        apiClient.getItems({ limit: 60 }),
        apiClient.getCategories(),
      ]);

      setItems(itemsRes.items || []);
      setCategories(categoriesRes);
    } catch (err) {
      console.error("Error loading data:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        if (filters.categoryId && item.category.id !== filters.categoryId) {
          return false;
        }

        if (filters.search) {
          const searchLower = filters.search.toLowerCase();
          const itemName = locale === "ar" ? item.nameAr || item.name : item.name;
          const itemNameOther = locale === "ar" ? item.name : item.nameAr || "";
          const itemDescription =
            locale === "ar" ? item.descriptionAr || item.description : item.description;
          const brand = item.brand || "";

          const haystack = [itemName, itemNameOther, itemDescription || "", brand]
            .join(" ")
            .toLowerCase();

          if (!haystack.includes(searchLower)) {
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
  }, [items, filters, locale]);

  const hasActiveFilters = Boolean(filters.search || filters.categoryId);
  const activeCategory = categories.find((c) => c.id === filters.categoryId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          {t.items.title}
        </h1>
        <p className="text-sm text-muted-foreground">
          {loading
            ? locale === "ar"
              ? "جارٍ تحميل المنتجات..."
              : "Loading products..."
            : locale === "ar"
            ? `${filteredItems.length} منتج متاح`
            : `${filteredItems.length} ${filteredItems.length === 1 ? "product" : "products"} available`}
        </p>
      </div>

      {/* Toolbar */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          {/* Search */}
          <div className="relative flex-1">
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
                onClick={() => setFilters((prev) => ({ ...prev, search: "" }))}
                className="absolute top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground end-2"
                aria-label={locale === "ar" ? "مسح البحث" : "Clear search"}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Category */}
          <Select
            value={filters.categoryId || "all"}
            onValueChange={(value) =>
              setFilters((prev) => ({
                ...prev,
                categoryId: value === "all" ? "" : value,
              }))
            }
          >
            <SelectTrigger className="lg:w-[200px]">
              <SelectValue placeholder={t.items.allCategories} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t.items.allCategories}</SelectItem>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {locale === "ar" ? category.nameAr || category.name : category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Sort */}
          <Select
            value={filters.sort}
            onValueChange={(value: Filters["sort"]) =>
              setFilters((prev) => ({ ...prev, sort: value }))
            }
          >
            <SelectTrigger className="lg:w-[200px]">
              <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="latest">{t.items.sortOptions.newest}</SelectItem>
              <SelectItem value="price-asc">{t.items.sortOptions.priceAsc}</SelectItem>
              <SelectItem value="price-desc">{t.items.sortOptions.priceDesc}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Active filter chips */}
        {hasActiveFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs font-medium text-muted-foreground">
              {locale === "ar" ? "عوامل التصفية:" : "Active:"}
            </span>

            {filters.search && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, search: "" }))}
                className="group inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-accent/70"
              >
                <Search className="h-3 w-3" />
                <span>
                  {locale === "ar" ? "بحث: " : "Search: "}
                  &ldquo;{filters.search}&rdquo;
                </span>
                <X className="h-3 w-3 opacity-70 group-hover:opacity-100" />
              </button>
            )}

            {filters.categoryId && activeCategory && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, categoryId: "" }))}
                className="group inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-accent/70"
              >
                <span>
                  {locale === "ar"
                    ? activeCategory.nameAr || activeCategory.name
                    : activeCategory.name}
                </span>
                <X className="h-3 w-3 opacity-70 group-hover:opacity-100" />
              </button>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="h-7 gap-1.5 px-2 text-muted-foreground"
            >
              <X className="h-3.5 w-3.5" />
              {t.items.clearFilters}
            </Button>
          </div>
        )}
      </div>

      {/* Results */}
      {loading ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm"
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
        <div className="mt-6 flex flex-col items-center gap-4 rounded-xl border border-border bg-destructive-soft p-12 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-full bg-destructive/10">
            <AlertCircle className="h-6 w-6 text-destructive" />
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-destructive">
              {locale === "ar" ? "تعذر تحميل المنتجات" : "Couldn't load products"}
            </p>
            <p className="text-sm text-destructive/80">
              {locale === "ar"
                ? "حدث خطأ أثناء جلب المنتجات."
                : "Something went wrong while fetching products."}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={loadData}>
            {locale === "ar" ? "إعادة المحاولة" : "Retry"}
          </Button>
        </div>
      ) : (
        <ProductGrid items={filteredItems} />
      )}
    </div>
  );
}

export default function ItemsPage() {
  return (
    <PageContainer>
      <Suspense
        fallback={
          <div className="space-y-6">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-80 rounded-xl" />
              ))}
            </div>
          </div>
        }
      >
        <ItemsContent />
      </Suspense>
    </PageContainer>
  );
}

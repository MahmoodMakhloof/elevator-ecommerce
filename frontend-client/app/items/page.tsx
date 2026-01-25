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
import { ProductGrid } from "@/components/product/ProductGrid";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/utils";
import { Search, Filter, X } from "lucide-react";

interface Filters {
  search: string;
  categoryId: string;
  sort: "latest" | "price-asc" | "price-desc";
  priceRange: [number, number];
}

const DEFAULT_FILTERS: Filters = {
  search: "",
  categoryId: "",
  sort: "latest",
  priceRange: [0, 1000000],
};

function ItemsContent() {
  const { t, locale } = useI18n();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  // Initialize filters from URL parameters
  useEffect(() => {
    const categoryFromUrl = searchParams.get("category");
    const subcategoryFromUrl = searchParams.get("subcategory");

    if (categoryFromUrl || subcategoryFromUrl) {
      setFilters((prev) => ({
        ...prev,
        categoryId: subcategoryFromUrl || categoryFromUrl || "",
      }));
    }
  }, [searchParams]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [itemsRes, categoriesRes] = await Promise.all([
          apiClient.getItems({ limit: 60 }),
          apiClient.getCategories(),
        ]);

        setItems(itemsRes.items || []);
        setCategories(categoriesRes);
      } catch (error) {
        console.error("Error loading data:", error);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        if (filters.categoryId && item.category.id !== filters.categoryId) {
          return false;
        }

        if (
          item.finalPrice < filters.priceRange[0] ||
          item.finalPrice > filters.priceRange[1]
        ) {
          return false;
        }

        if (filters.search) {
          const searchLower = filters.search.toLowerCase();
          const itemName = locale === 'ar' ? (item.nameAr || item.name) : item.name;
          const itemDescription = locale === 'ar' ? (item.descriptionAr || item.description) : item.description;
          
          if (
            !itemName.toLowerCase().includes(searchLower) &&
            !(itemDescription || '').toLowerCase().includes(searchLower)
          ) {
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

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.3em] text-primary">
          {t.nav.items}
        </p>
        <h1 className="text-3xl font-semibold">{t.items.title}</h1>
        <p className="text-sm text-muted-foreground">
          {t.items.noResultsDescription}
        </p>
      </header>

      <div className="rounded-2xl border border-border/30 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 p-6">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/20 p-2">
              <Filter className="h-5 w-5 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-white">{t.items.filters}</h2>
          </div>
          {(filters.search ||
            filters.categoryId ||
            filters.priceRange[0] > 0 ||
            filters.priceRange[1] < 1000000) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="gap-2 text-sm text-gray-300 hover:text-white hover:bg-white/10"
              >
                <X className="h-4 w-4" />
                {t.items.clearFilters}
              </Button>
            )}
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label
              htmlFor="search"
              className="text-sm font-semibold text-gray-300"
            >
              {t.common.search}
            </Label>
            <div className="relative">
              <Search className="absolute ltr:left-3 rtl:right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="search"
                placeholder={t.items.searchPlaceholder}
                value={filters.search}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, search: e.target.value }))
                }
                className="ltr:pl-10 rtl:pr-10 bg-gray-800/50 border border-gray-700/50 text-white placeholder:text-gray-500 focus:border-primary focus:ring-1 focus:ring-primary/50"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="category"
              className="text-sm font-semibold text-gray-300"
            >
              {t.items.category}
            </Label>
            <Select
              value={filters.categoryId || "all"}
              onValueChange={(value) =>
                setFilters((prev) => ({
                  ...prev,
                  categoryId: value === "all" ? "" : value,
                }))
              }
            >
              <SelectTrigger
                id="category"
                className="bg-gray-800/50 border border-gray-700/50 text-white focus:border-primary focus:ring-1 focus:ring-primary/50"
              >
                <SelectValue placeholder={t.items.allCategories} />
              </SelectTrigger>
              <SelectContent className="bg-gray-800 border-gray-700">
                <SelectItem
                  value="all"
                  className="text-white focus:bg-gray-700"
                >
                  {t.items.allCategories}
                </SelectItem>
                {categories.map((category) => (
                  <SelectItem
                    key={category.id}
                    value={category.id}
                    className="text-white focus:bg-gray-700"
                  >
                    {locale === 'ar' ? (category.nameAr || category.name) : category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="sort"
              className="text-sm font-semibold text-gray-300"
            >
              {t.items.sortBy}
            </Label>
            <Select
              value={filters.sort}
              onValueChange={(value: Filters["sort"]) =>
                setFilters((prev) => ({ ...prev, sort: value }))
              }
            >
              <SelectTrigger
                id="sort"
                className="bg-gray-800/50 border border-gray-700/50 text-white focus:border-primary focus:ring-1 focus:ring-primary/50"
              >
                <SelectValue placeholder={t.items.sortBy} />
              </SelectTrigger>
              <SelectContent className="bg-gray-800 border-gray-700">
                <SelectItem
                  value="latest"
                  className="text-white focus:bg-gray-700"
                >
                  {t.items.sortOptions.newest}
                </SelectItem>
                <SelectItem
                  value="price-asc"
                  className="text-white focus:bg-gray-700"
                >
                  {t.items.sortOptions.priceAsc}
                </SelectItem>
                <SelectItem
                  value="price-desc"
                  className="text-white focus:bg-gray-700"
                >
                  {t.items.sortOptions.priceDesc}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-gray-300">
              {t.items.showingResults.replace('{count}', filteredItems.length.toString())}
            </Label>
            <div className="flex h-10 items-center rounded-lg border border-gray-700/50 bg-gray-800/50 px-4 text-sm font-semibold text-white">
              {filteredItems.length}{" "}
              {filteredItems.length === 1 ? t.common.items.slice(0, -1) : t.common.items}
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-4 rounded-xl border border-gray-700/50 bg-gray-800/30 p-5">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-semibold text-gray-300">
              {t.items.priceRange}
            </Label>
            <span className="text-sm font-bold text-primary">
              {formatCurrency(filters.priceRange[0])} -{" "}
              {formatCurrency(filters.priceRange[1])}
            </span>
          </div>
          <Slider
            defaultValue={filters.priceRange}
            min={0}
            max={1000000}
            step={1000}
            onValueChange={(value) =>
              setFilters((prev) => ({
                ...prev,
                priceRange: value as [number, number],
              }))
            }
            className="mt-2"
          />
          <div className="flex justify-between text-xs text-gray-400">
            <span>Min: {formatCurrency(0)}</span>
            <span>Max: {formatCurrency(1000000)}</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-72 rounded-3xl" />
          ))}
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
      <Suspense fallback={<div>Loading...</div>}>
        <ItemsContent />
      </Suspense>
    </PageContainer>
  );
}

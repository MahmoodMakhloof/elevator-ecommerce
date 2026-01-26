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
import { Search, X } from "lucide-react";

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

  const hasActiveFilters = filters.search || filters.categoryId;

  return (
    <div className="space-y-6">
      {/* Simple Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
            {t.items.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {locale === 'ar' 
              ? `${filteredItems.length} منتج متاح`
              : `${filteredItems.length} products available`}
          </p>
        </div>
      </div>

      {/* Search Bar & Filters */}
      <div className="flex flex-col gap-4">
        {/* Main Search Bar */}
        <div className="relative flex-1">
          <Search className="absolute ltr:left-4 rtl:right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder={t.items.searchPlaceholder}
            value={filters.search}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, search: e.target.value }))
            }
            className="ltr:pl-12 rtl:pr-12 h-12 text-base border-slate-300 dark:border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        {/* Quick Filters Row */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Category Select */}
          <Select
            value={filters.categoryId || "all"}
            onValueChange={(value) =>
              setFilters((prev) => ({
                ...prev,
                categoryId: value === "all" ? "" : value,
              }))
            }
          >
            <SelectTrigger className="w-[200px] h-10 border-slate-300 dark:border-slate-700">
              <SelectValue placeholder={t.items.allCategories} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t.items.allCategories}</SelectItem>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {locale === 'ar' ? (category.nameAr || category.name) : category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Sort Select */}
          <Select
            value={filters.sort}
            onValueChange={(value: Filters["sort"]) =>
              setFilters((prev) => ({ ...prev, sort: value }))
            }
          >
            <SelectTrigger className="w-[180px] h-10 border-slate-300 dark:border-slate-700">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="latest">{t.items.sortOptions.newest}</SelectItem>
              <SelectItem value="price-asc">{t.items.sortOptions.priceAsc}</SelectItem>
              <SelectItem value="price-desc">{t.items.sortOptions.priceDesc}</SelectItem>
            </SelectContent>
          </Select>

          {/* Clear Filters */}
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="h-10 gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="h-4 w-4" />
              {t.items.clearFilters}
            </Button>
          )}
        </div>
      </div>

      {/* Products Grid */}
      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-96 rounded-2xl" />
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

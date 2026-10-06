"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import type { Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CardGridSkeleton } from "@/components/ui/card-grid-skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { ProductGrid } from "@/components/product/ProductGrid";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { formatCurrency, isUnpriced } from "@/lib/utils";
import { productPath } from "@/lib/seo/site";
import type { CatalogViewMode } from "./CatalogToolbar";

export interface CatalogResultsProps {
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  view: CatalogViewMode;
  /** Items after the presentation refinements + sort. */
  items: Item[];
  /** Everything fetched so far (drives "load more"). */
  loadedCount: number;
  total: number;
  loadingMore: boolean;
  onLoadMore: () => void;
}

/** Grid sizing matches ProductGrid beside the lg sidebar (2 → 3 → 4 columns). */
export const CATALOG_SKELETON_GRID = "lg:grid-cols-3 xl:grid-cols-4";

export function CatalogResults({
  loading,
  error,
  onRetry,
  view,
  items,
  loadedCount,
  total,
  loadingMore,
  onLoadMore,
}: CatalogResultsProps) {
  const { locale } = useI18n();

  return (
    <>
      {loading ? (
        <CardGridSkeleton count={8} className={`mt-6 ${CATALOG_SKELETON_GRID}`} />
      ) : error ? (
        <ErrorState
          className="mt-6"
          title={locale === "ar" ? "تعذر تحميل المنتجات" : "Couldn't load products"}
          description={
            locale === "ar"
              ? "حدث خطأ أثناء جلب المنتجات."
              : "Something went wrong while fetching products."
          }
          onRetry={onRetry}
        />
      ) : view === "list" ? (
        <ProductList items={items} />
      ) : (
        <ProductGrid items={items} priorityCount={4} />
      )}

      {/* Load more — reveals the rest of the catalogue/category beyond the
          first page. Hidden once every item for the current view is loaded. */}
      {!loading && !error && loadedCount < total && (
        <div className="mt-10 flex flex-col items-center gap-3">
          <p className="text-caption text-muted-foreground tabular-nums">
            {locale === "ar"
              ? `عرض ${loadedCount.toLocaleString("ar-EG")} من ${total.toLocaleString("ar-EG")}`
              : `Showing ${loadedCount.toLocaleString()} of ${total.toLocaleString()}`}
          </p>
          <Button
            variant="outline"
            size="lg"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="w-full sm:w-auto sm:min-w-52"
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
    </>
  );
}

/* ---------- Compact list view (presentation alternative to the grid) ---------- */
function ListItemThumb({ src, alt }: { src: string | null; alt: string }) {
  const [error, setError] = useState(false);
  if (!src || error) {
    return <ProductImagePlaceholder iconClassName="h-7 w-7" />;
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes="96px"
      onError={() => setError(true)}
      className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
}

function ProductList({ items }: { items: Item[] }) {
  const { locale } = useI18n();
  if (items.length === 0) {
    // Reuse the grid's EmptyState by delegating.
    return <ProductGrid items={items} />;
  }
  return (
    <div className="mt-6 space-y-3">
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
          <Link key={item.id} href={productPath(item)} className="group block rounded-md">
            <Card className="flex items-center gap-4 p-3 transition-all group-hover:border-border-strong group-hover:shadow-md">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded border border-border bg-surface sm:h-24 sm:w-24">
                <ListItemThumb src={image} alt={name} />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <Badge variant="outline" className="max-w-full text-muted-foreground">
                  <span className="truncate">{categoryName}</span>
                </Badge>
                <h3 className="line-clamp-1 text-small font-semibold text-foreground transition-colors group-hover:text-primary sm:text-body">
                  {name}
                </h3>
                <Badge variant={inStock ? "success" : "destructive"}>
                  {inStock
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
                  <p className="text-small font-semibold text-muted-foreground">
                    {locale === "ar" ? "غير متاح حاليًا" : "Currently unavailable"}
                  </p>
                ) : (
                  <>
                    <span className="text-caption font-medium text-muted-foreground">
                      {locale === "ar" ? "السعر" : "Price"}
                    </span>
                    <p className="text-h3 font-bold text-foreground">
                      {formatCurrency(item.finalPrice || 0, locale)}
                    </p>
                  </>
                )}
              </div>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { Layers, Package } from "lucide-react";
import type { Category } from "@/lib/types";
import { categoryPath } from "@/lib/seo/site";

/** Phones: a swipeable snap row (~2.3 tiles in view). md+: a 6-column grid. */
const ROW =
  "scrollbar-hide -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 md:mx-0 md:grid md:grid-cols-6 md:gap-4 md:overflow-visible md:px-0";
const TILE = "w-[40%] shrink-0 snap-start sm:w-[28%] md:w-auto";

/**
 * Product category tiles for the spare-parts band.
 *
 * Rendered from the server-fetched list so the tiles and their images are in
 * the first HTML. They used to be fetched here after hydration, behind a
 * fade-in starting at opacity 0: on a mid-range phone the first tile image
 * only started downloading ~6 s in, which put the homepage LCP near 8 s. The
 * client fetch remains only as a fallback for when the server could not reach
 * the API.
 */
export function CategoriesRow({ initialCategories = [] }: { initialCategories?: Category[] }) {
  const { t, locale } = useI18n();
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [loadingCategories, setLoadingCategories] = useState(initialCategories.length === 0);
  const [categoriesError, setCategoriesError] = useState(false);

  const loadCategories = async () => {
    setLoadingCategories(true);
    setCategoriesError(false);
    try {
      const data = await apiClient.getCategories();
      setCategories(data);
    } catch (error) {
      console.error("Failed to fetch categories:", error);
      setCategoriesError(true);
    } finally {
      setLoadingCategories(false);
    }
  };

  useEffect(() => {
    if (initialCategories.length === 0) loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loadingCategories) {
    return (
      <div className={ROW} aria-hidden>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Card key={i} className={`${TILE} overflow-hidden`}>
            <Skeleton className="aspect-square w-full rounded-none" />
            <div className="p-3">
              <Skeleton className="h-4 w-3/4" />
            </div>
          </Card>
        ))}
      </div>
    );
  }

  if (categoriesError) {
    return (
      <ErrorState
        className="mx-auto max-w-md"
        title={locale === "ar" ? "تعذر تحميل الفئات" : "Couldn't load categories"}
        onRetry={loadCategories}
      />
    );
  }

  if (categories.length === 0) {
    return (
      <EmptyState
        className="mx-auto max-w-md"
        icon={<Layers />}
        title={locale === "ar" ? "لا توجد فئات بعد" : "No categories yet"}
        description={
          locale === "ar" ? "ستظهر فئات المنتجات هنا قريبًا." : "Product categories will appear here soon."
        }
      />
    );
  }

  return (
    <ul className={ROW}>
      {categories.slice(0, 6).map((category, index) => {
        const name = locale === "ar" ? category.nameAr || category.name : category.name;
        const count = category._count?.items ?? 0;
        return (
          <li key={category.id} className={TILE}>
            <Link
              href={categoryPath(category)}
              className="group block h-full rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full overflow-hidden transition-[border-color,box-shadow] group-hover:border-primary/40 group-hover:shadow-md">
                <div className="relative aspect-square overflow-hidden bg-surface">
                  {category.image ? (
                    <Image
                      src={category.image}
                      alt={name}
                      fill
                      // ~40% of the viewport on phones, a sixth of the container from md.
                      sizes="(max-width: 640px) 40vw, (max-width: 768px) 28vw, 16vw"
                      // Server-rendered with the first HTML (see above).
                      priority={index < 2}
                      className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center bg-accent">
                      <Package className="size-8 text-accent-foreground/60" aria-hidden />
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <h3 className="line-clamp-2 text-small font-semibold text-foreground transition-colors group-hover:text-primary">
                    {name}
                  </h3>
                  {count > 0 ? (
                    <p className="mt-0.5 text-caption text-muted-foreground">
                      {count} {t.common.items}
                    </p>
                  ) : null}
                </div>
              </Card>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

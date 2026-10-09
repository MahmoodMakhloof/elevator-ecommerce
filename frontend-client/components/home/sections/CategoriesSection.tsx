"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { ArrowRight, ChevronRight, Layers, Package } from "lucide-react";
import type { Category } from "@/lib/types";
import { categoryPath } from "@/lib/seo/site";

/**
 * Product category tiles.
 *
 * Rendered from the server-fetched list so the tiles and their images are in
 * the first HTML. They used to be fetched here after hydration, behind a
 * fade-in starting at opacity 0: on a mid-range phone the first tile image —
 * the page's LCP element — only started downloading ~6 s in, which put the
 * homepage LCP near 8 s. The client fetch remains only as a fallback for when
 * the server could not reach the API.
 */
export function CategoriesSection({ initialCategories = [] }: { initialCategories?: Category[] }) {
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

  return (
    <section className="py-12 md:py-20">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader
          align="center"
          eyebrow={t.home.categories.badge}
          title={t.home.categories.title}
          description={t.home.categories.description}
          className="mx-auto mb-10 max-w-2xl"
        />

        {loadingCategories ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <Card key={i} className="overflow-hidden">
                <Skeleton className="h-32 w-full rounded-none sm:h-44" />
                <CardContent className="p-3 sm:p-5">
                  <Skeleton className="mb-2 h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : categoriesError ? (
          <ErrorState
            className="mx-auto max-w-md"
            title={locale === "ar" ? "تعذر تحميل الفئات" : "Couldn't load categories"}
            onRetry={loadCategories}
          />
        ) : categories.length === 0 ? (
          <EmptyState
            className="mx-auto max-w-md"
            icon={<Layers />}
            title={locale === "ar" ? "لا توجد فئات بعد" : "No categories yet"}
            description={
              locale === "ar"
                ? "ستظهر فئات المنتجات هنا قريبًا."
                : "Product categories will appear here soon."
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {categories.slice(0, 8).map((category, index) => (
              <div key={category.id}>
                <Link href={categoryPath(category)} className="block h-full">
                  <Card className="hover-lift group h-full overflow-hidden rounded-lg">
                    <div className="relative h-32 overflow-hidden bg-surface sm:h-44">
                      {category.image ? (
                        <Image
                          src={category.image}
                          alt={locale === "ar" ? category.nameAr || category.name : category.name}
                          fill
                          // Two tiles per row on phones, three from sm, four from lg.
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                          // The first row is the homepage LCP on phones.
                          priority={index < 2}
                          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center bg-accent">
                          <Package className="h-10 w-10 text-accent-foreground/60" />
                        </div>
                      )}
                      {(category._count?.items ?? 0) > 0 && (
                        <div className="absolute top-3 end-3">
                          <Badge variant="secondary" className="bg-card/90 backdrop-blur-sm shadow-xs">
                            {category._count?.items} {t.common.items}
                          </Badge>
                        </div>
                      )}
                    </div>

                    <CardContent className="p-3 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-1 text-sm font-semibold sm:text-base tracking-tight transition-colors group-hover:text-primary">
                            {locale === "ar" ? category.nameAr || category.name : category.name}
                          </h3>
                          {(category.description || category.descriptionAr) && (
                            <p className="mt-1 line-clamp-1 text-sm text-muted-foreground max-sm:hidden">
                              {locale === "ar"
                                ? category.descriptionAr || category.description
                                : category.description}
                            </p>
                          )}
                        </div>
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent max-sm:hidden text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                          <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </div>
            ))}
          </div>
        )}

        {!loadingCategories && !categoriesError && categories.length > 0 && (
          <div className="pt-10 text-center">
            <Button size="lg" variant="outline" asChild>
              <Link href="/categories">
                {t.common.viewAll}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

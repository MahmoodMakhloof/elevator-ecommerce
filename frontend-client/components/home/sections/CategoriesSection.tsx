"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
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
 * Product category tiles. Loaded client-side (not server-fetched with the
 * rest of the home page) because the category list changes more often than
 * the 5-minute ISR window on `app/page.tsx` and has its own loading/error/
 * empty states independent of the rest of the page.
 */
export function CategoriesSection() {
  const { t, locale } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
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
    loadCategories();
  }, []);

  return (
    <section className="py-16 md:py-20">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader
          align="center"
          eyebrow={t.home.categories.badge}
          title={t.home.categories.title}
          description={t.home.categories.description}
          className="mx-auto mb-10 max-w-2xl"
        />

        {loadingCategories ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="overflow-hidden">
                <Skeleton className="h-44 w-full rounded-none" />
                <CardContent className="p-5">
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
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.slice(0, 6).map((category, index) => (
              <motion.div
                key={category.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.4, ease: "easeOut" }}
                viewport={{ once: true }}
              >
                <Link href={categoryPath(category)} className="block h-full">
                  <Card className="hover-lift group h-full overflow-hidden rounded-lg">
                    <div className="relative h-44 overflow-hidden bg-surface">
                      {category.image ? (
                        <img
                          src={category.image}
                          alt={locale === "ar" ? category.nameAr || category.name : category.name}
                          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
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

                    <CardContent className="p-5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-1 text-base font-semibold tracking-tight transition-colors group-hover:text-primary">
                            {locale === "ar" ? category.nameAr || category.name : category.name}
                          </h3>
                          {(category.description || category.descriptionAr) && (
                            <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                              {locale === "ar"
                                ? category.descriptionAr || category.description
                                : category.description}
                            </p>
                          )}
                        </div>
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                          <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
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

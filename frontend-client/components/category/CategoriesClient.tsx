"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import type { Category } from "@/lib/types";
import { ArrowRight, ChevronRight, Package, FolderOpen } from "lucide-react";
import { categoryPath } from "@/lib/seo/site";
import { cn } from "@/lib/utils";

/**
 * Interactive categories grid. Categories are resolved server-side and passed
 * as `initialCategories` so the crawled HTML already lists them; this component
 * only adds retry/animation and (on error) a client refetch.
 */
export function CategoriesClient({
  initialCategories,
}: {
  initialCategories: Category[];
}) {
  const { t, locale } = useI18n();
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  // Category images whose file failed to load fall back to the blueprint
  // panel rather than the browser's broken-image icon on navy.
  const [brokenImages, setBrokenImages] = useState<Set<string>>(() => new Set());

  const loadCategories = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getCategories();
      setCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load categories:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const name = (c: { name: string; nameAr?: string }) =>
    locale === "ar" ? c.nameAr || c.name : c.name;
  const description = (c: Category) =>
    locale === "ar" ? c.descriptionAr || c.description : c.description;

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="outline" className="uppercase tracking-wide">
            {locale === "ar" ? "كتالوج المنتجات" : "Catalog"}
          </Badge>
        }
        title={locale === "ar" ? "أقسام قطع غيار المصاعد" : "Elevator spare parts categories"}
        description={
          locale === "ar"
            ? "تصفح قطع غيار المصاعد حسب القسم وانتقل مباشرة إلى المنتجات المتاحة."
            : "Browse elevator spare parts by category and jump straight to the available products."
        }
        actions={
          <Button variant="outline" asChild className="gap-1.5">
            <Link href="/items">
              {locale === "ar" ? "تصفح كل المنتجات" : "Browse all products"}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </Button>
        }
      />

      {/* Loading */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="overflow-hidden p-0">
              <div className="skeleton aspect-[16/10] w-full rounded-none" />
              <div className="space-y-3 p-5">
                <div className="skeleton h-5 w-2/3 rounded" />
                <div className="skeleton h-4 w-full rounded" />
                <div className="skeleton h-4 w-1/2 rounded" />
              </div>
            </Card>
          ))}
        </div>
      ) : error ? (
        /* Error */
        <ErrorState
          className="mx-auto max-w-md"
          title={locale === "ar" ? "تعذر تحميل الأقسام" : "Couldn't load categories"}
          description={
            locale === "ar" ? "يرجى المحاولة مرة أخرى." : "Please try again."
          }
          onRetry={loadCategories}
        />
      ) : categories.length === 0 ? (
        /* Empty */
        <EmptyState
          icon={<FolderOpen />}
          title={locale === "ar" ? "لا توجد فئات بعد" : "No categories yet"}
          description={locale === "ar" ? "تحقق مرة أخرى قريباً." : "Check back soon."}
          action={
            <Button variant="outline" asChild className="gap-1.5">
              <Link href="/items">
                {locale === "ar" ? "تصفح كل المنتجات" : "Browse all products"}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
          }
        />
      ) : (
        /* Grid */
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category, index) => (
            <motion.div
              key={category.id}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(index * 0.04, 0.24), duration: 0.4, ease: "easeOut" }}
              viewport={{ once: true }}
            >
              <Card className="hover-lift group flex h-full flex-col overflow-hidden p-0">
                {/* Imagery / icon panel */}
                <Link
                  href={categoryPath(category)}
                  className={cn("relative block aspect-[16/10] w-full overflow-hidden text-scrim-foreground", category.image && !brokenImages.has(category.id) ? "bg-photo" : "bg-scrim")}
                  aria-label={name(category)}
                >
                  {category.image && !brokenImages.has(category.id) ? (
                    <>
                      <Image
                        src={category.image}
                        alt={name(category)}
                        fill
                        priority={index < 3}
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        onError={() => setBrokenImages((prev) => new Set(prev).add(category.id))}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-scrim/85 via-scrim/25 to-transparent" />
                    </>
                  ) : (
                    <div className="blueprint-grid absolute inset-0 grid place-items-center">
                      <span className="grid h-14 w-14 place-items-center rounded-xl bg-scrim-foreground/10 text-scrim-foreground backdrop-blur-sm">
                        <Package className="h-7 w-7" />
                      </span>
                    </div>
                  )}

                  {typeof category._count?.items === "number" && (
                    <Badge
                      variant="secondary"
                      className="absolute top-3 bg-card/90 shadow-xs backdrop-blur-md end-3"
                    >
                      {category._count.items} {t.common.items}
                    </Badge>
                  )}

                  <h2 className="absolute bottom-3 text-lg font-semibold tracking-tight text-scrim-foreground start-4 end-4 line-clamp-1">
                    {name(category)}
                  </h2>
                </Link>

                {/* Body */}
                <div className="flex flex-1 flex-col p-5">
                  {description(category) && (
                    <p className="line-clamp-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                      {description(category)}
                    </p>
                  )}

                  {category.children && category.children.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {category.children.slice(0, 6).map((child) => (
                        <Link
                          key={child.id}
                          href={categoryPath(child)}
                          className="inline-flex min-h-9 items-center rounded-md border border-border bg-surface px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                        >
                          {name(child)}
                        </Link>
                      ))}
                    </div>
                  )}

                  <Link
                    href={categoryPath(category)}
                    className="mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-primary"
                  >
                    {locale === "ar" ? "عرض المنتجات" : "View items"}
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                  </Link>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}

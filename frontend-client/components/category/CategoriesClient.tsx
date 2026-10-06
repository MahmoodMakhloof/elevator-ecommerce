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
import { CardGridSkeleton } from "@/components/ui/card-grid-skeleton";
import type { Category } from "@/lib/types";
import { ArrowRight, ChevronRight, Package, FolderOpen } from "lucide-react";
import { categoryPath } from "@/lib/seo/site";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";

/** "3 أقسام فرعية" / "قسمين فرعيين" — Arabic count agreement. */
function subcategoryLabel(n: number, locale: string): string {
  if (locale !== "ar") return `${n} ${n === 1 ? "subcategory" : "subcategories"}`;
  if (n === 1) return "قسم فرعي واحد";
  if (n === 2) return "قسمين فرعيين";
  if (n <= 10) return `${n} أقسام فرعية`;
  return `${n} قسم فرعي`;
}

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
          <Breadcrumbs
            label={locale === "ar" ? "مسار التصفح" : "Breadcrumb"}
            items={[
              { name: locale === "ar" ? "الرئيسية" : "Home", href: "/" },
              { name: t.nav.categories, href: "/categories" },
            ]}
          />
        }
        title={t.nav.categories}
        description={
          locale === "ar"
            ? "تصفح قطع غيار المصاعد حسب الفئة وانتقل مباشرة إلى المنتجات المتاحة."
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
        <CardGridSkeleton count={6} className="md:grid-cols-2 lg:grid-cols-3" />
      ) : error ? (
        /* Error */
        <ErrorState
          className="mx-auto max-w-md"
          title={locale === "ar" ? "تعذر تحميل الفئات" : "Couldn't load categories"}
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
        /* Grid — photo-first tiles, two per row on phones */
        <div className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-3">
          {categories.map((category, index) => {
            const count = category._count?.items;
            const subCount = category.children?.length ?? 0;
            return (
              <motion.div
                key={category.id}
                className="min-w-0"
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.04, 0.24), duration: 0.4, ease: "easeOut" }}
                viewport={{ once: true }}
              >
                <Card className="group flex h-full flex-col overflow-hidden p-0 transition-shadow hover:shadow-md">
                  {/* Photo (or a calm blueprint panel when the category has none) */}
                  <Link
                    href={categoryPath(category)}
                    className="relative block aspect-[4/3] w-full overflow-hidden bg-navy text-navy-foreground"
                    aria-label={name(category)}
                    tabIndex={-1}
                  >
                    {category.image ? (
                      <Image
                        src={category.image}
                        alt={name(category)}
                        fill
                        priority={index < 3}
                        sizes="(min-width: 1024px) 33vw, 50vw"
                        className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="blueprint-grid absolute inset-0 grid place-items-center">
                        <span className="grid h-12 w-12 place-items-center rounded-md bg-navy-foreground/10 text-navy-foreground md:h-14 md:w-14">
                          <Package className="h-6 w-6 md:h-7 md:w-7" aria-hidden />
                        </span>
                      </div>
                    )}

                    {typeof count === "number" && count > 0 && (
                      <Badge
                        variant="secondary"
                        className="absolute top-2 bg-card/90 text-foreground shadow-xs end-2 md:top-3 md:end-3"
                      >
                        {count} {t.common.items}
                      </Badge>
                    )}
                  </Link>

                  {/* Body */}
                  <div className="flex flex-1 flex-col p-3 md:p-5">
                    <h2 className="text-body font-semibold leading-snug text-foreground md:text-h3">
                      <Link
                        href={categoryPath(category)}
                        className="line-clamp-2 outline-none transition-colors hover:text-primary focus-visible:underline"
                      >
                        {name(category)}
                      </Link>
                    </h2>

                    {subCount > 0 && (
                      <p className="mt-1 text-caption text-muted-foreground md:hidden">
                        {subcategoryLabel(subCount, locale)}
                      </p>
                    )}

                    {description(category) && (
                      <p className="mt-2 hidden flex-1 text-small leading-relaxed text-muted-foreground line-clamp-2 md:block">
                        {description(category)}
                      </p>
                    )}

                    {category.children && category.children.length > 0 && (
                      <div className="mt-4 hidden flex-wrap gap-2 md:flex">
                        {category.children.slice(0, 6).map((child) => (
                          <Link
                            key={child.id}
                            href={categoryPath(child)}
                            className="rounded-full border border-border bg-surface px-3 py-1 text-caption font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                          >
                            {name(child)}
                          </Link>
                        ))}
                      </div>
                    )}

                    <Link
                      href={categoryPath(category)}
                      className="mt-auto hidden items-center gap-1.5 pt-5 text-small font-semibold text-primary md:inline-flex"
                    >
                      {locale === "ar" ? "عرض المنتجات" : "View items"}
                      <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                    </Link>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}

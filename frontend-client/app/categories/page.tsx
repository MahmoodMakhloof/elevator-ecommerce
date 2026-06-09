"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Category } from "@/lib/types";
import { ArrowRight, ChevronRight, Package, FolderOpen } from "lucide-react";

export default function CategoriesPage() {
  const { t, locale } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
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

  useEffect(() => {
    loadCategories();
  }, []);

  const name = (c: { name: string; nameAr?: string }) =>
    locale === "ar" ? c.nameAr || c.name : c.name;
  const description = (c: Category) =>
    locale === "ar" ? c.descriptionAr || c.description : c.description;

  return (
    <PageContainer>
      <div className="space-y-8">
        {/* Header */}
        <div className="max-w-2xl">
          <Badge variant="outline" className="mb-3">
            {locale === "ar" ? "كتالوج المنتجات" : "Catalog"}
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {t.nav.categories}
          </h1>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            {locale === "ar"
              ? "تصفح قطع غيار المصاعد حسب الفئة وانتقل مباشرة إلى المنتجات المتاحة."
              : "Browse elevator spare parts by category and jump straight to the available products."}
          </p>
        </div>

        {/* Loading */}
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="p-6">
                <div className="skeleton mb-4 h-11 w-11 rounded-lg" />
                <div className="skeleton mb-2 h-5 w-2/3 rounded" />
                <div className="skeleton h-4 w-full rounded" />
              </Card>
            ))}
          </div>
        ) : error ? (
          /* Error */
          <div className="mx-auto max-w-md rounded-xl border border-border bg-destructive-soft p-8 text-center">
            <p className="font-medium text-destructive">
              {locale === "ar" ? "تعذر تحميل الفئات" : "Couldn't load categories"}
            </p>
            <p className="mt-1 text-sm text-destructive/80">
              {locale === "ar"
                ? "يرجى المحاولة مرة أخرى."
                : "Please try again."}
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={loadCategories}>
              {locale === "ar" ? "إعادة المحاولة" : "Retry"}
            </Button>
          </div>
        ) : categories.length === 0 ? (
          /* Empty */
          <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card p-12 text-center shadow-sm">
            <div className="grid h-16 w-16 place-items-center rounded-full bg-accent">
              <FolderOpen className="h-7 w-7 text-accent-foreground" />
            </div>
            <div className="space-y-1.5">
              <p className="text-lg font-semibold tracking-tight">
                {locale === "ar" ? "لا توجد فئات بعد" : "No categories yet"}
              </p>
              <p className="text-sm text-muted-foreground">
                {locale === "ar"
                  ? "تحقق مرة أخرى قريباً."
                  : "Check back soon."}
              </p>
            </div>
            <Button variant="outline" asChild>
              <Link href="/items">
                {locale === "ar" ? "تصفح كل المنتجات" : "Browse all products"}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
          </div>
        ) : (
          /* Grid */
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category, index) => (
              <motion.div
                key={category.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.04, 0.24), duration: 0.4, ease: "easeOut" }}
                viewport={{ once: true }}
              >
                <Card className="hover-lift group flex h-full flex-col p-6">
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                      <Package className="h-5 w-5" />
                    </span>
                    {typeof category._count?.items === "number" && (
                      <Badge variant="secondary">
                        {category._count.items} {t.common.items}
                      </Badge>
                    )}
                  </div>

                  <Link href={`/items?category=${category.id}`} className="block">
                    <h2 className="text-lg font-semibold tracking-tight transition-colors group-hover:text-primary">
                      {name(category)}
                    </h2>
                  </Link>
                  {description(category) && (
                    <p className="mt-1.5 line-clamp-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                      {description(category)}
                    </p>
                  )}

                  {category.children && category.children.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {category.children.slice(0, 6).map((child) => (
                        <Link
                          key={child.id}
                          href={`/items?subcategory=${child.id}`}
                          className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                        >
                          {name(child)}
                        </Link>
                      ))}
                    </div>
                  )}

                  <Link
                    href={`/items?category=${category.id}`}
                    className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary"
                  >
                    {locale === "ar" ? "عرض المنتجات" : "View items"}
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                  </Link>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  );
}

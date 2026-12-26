"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Item } from "@/lib/types";
import { ProductCard } from "@/components/product/ProductCard";
import { useI18n } from "@/lib/i18n";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { PackageSearch } from "lucide-react";

interface ProductGridProps {
  items: Item[];
  /**
   * Number of leading cards whose images are priority-loaded (LCP candidates).
   * Only set this when the grid sits at the top of the viewport; defaults to 0
   * so below-the-fold grids (e.g. home sections) never compete with the LCP.
   */
  priorityCount?: number;
  /**
   * Phones always get two cards per row (one tall card per row made the
   * catalogue ~26,000 px long on a phone). "dense" (the home page): a row
   * that swipes on phones (two cards and the edge of the third), one row of three from sm and of four from lg.
   */
  columns?: "default" | "dense";
  /**
   * The search text behind an empty result. With it, the empty state offers
   * «اطلب عرض سعر لـ "…"» (the platform's core action) instead of a dead end.
   */
  emptyQuery?: string;
  /** Clears the active filters/search; shown in the empty state when given. */
  onClearFilters?: () => void;
}

export function ProductGrid({ items, priorityCount = 0, columns = "default", emptyQuery, onClearFilters }: ProductGridProps) {
  const { t, locale } = useI18n();

  if (items.length === 0) {
    const ar = locale === "ar";
    const q = emptyQuery?.trim().slice(0, 200) ?? "";
    return (
      <EmptyState
        className="mt-6"
        icon={<PackageSearch />}
        title={t.items.noResults}
        description={
          ar
            ? "جرب تغيير الفلاتر أو البحث، أو اطلب القطعة وتصلك عروض الأسعار."
            : "Try adjusting your filters or search, or request the part and get price offers."
        }
        action={
          <div className="flex w-full max-w-sm flex-col gap-2">
            <Button variant="electric" size="lg" asChild className="h-auto min-h-11 whitespace-normal py-2">
              <Link href={q ? `/market?title=${encodeURIComponent(q)}` : "/market"} rel={q ? "nofollow" : undefined}>
                {q ? (ar ? `اطلب عرض سعر لـ «${q}»` : `Request a quote for "${q}"`) : ar ? "اطلب عرض سعر" : "Request a quote"}
              </Link>
            </Button>
            {onClearFilters ? (
              <Button type="button" variant="outline" size="lg" onClick={onClearFilters}>
                {t.items.clearFilters}
              </Button>
            ) : null}
            <Button variant="ghost" size="lg" asChild>
              <Link href="/categories">{ar ? "تصفّح الأقسام" : "Browse categories"}</Link>
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <div
      className={
        columns === "dense"
          ? "-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] max-sm:[&>*]:w-[168px] max-sm:[&>*]:shrink-0 max-sm:[&>*]:snap-start sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0 sm:max-lg:[&>*:nth-child(n+4)]:hidden lg:grid-cols-4 lg:[&>*:nth-child(n+5)]:hidden"
          : "mt-4 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4"
      }
    >
      {items.map((item, index) => (
        <motion.div
          key={item.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            delay: Math.min(index * 0.04, 0.32),
            duration: 0.4,
            ease: "easeOut",
          }}
        >
          <ProductCard item={item} priority={index < priorityCount} />
        </motion.div>
      ))}
    </div>
  );
}

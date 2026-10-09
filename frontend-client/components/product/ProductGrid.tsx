"use client";

import { motion } from "framer-motion";
import { Item } from "@/lib/types";
import { ProductCard } from "@/components/product/ProductCard";
import { useI18n } from "@/lib/i18n";
import { EmptyState } from "@/components/ui/empty-state";
import { PackageSearch } from "lucide-react";

interface ProductGridProps {
  items: Item[];
  /**
   * Number of leading cards whose images are priority-loaded (LCP candidates).
   * Only set this when the grid sits at the top of the viewport; defaults to 0
   * so below-the-fold grids (e.g. home sections) never compete with the LCP.
   */
  priorityCount?: number;
  /** "dense": two cards per row on phones (and only the first six), for the home page. */
  columns?: "default" | "dense";
}

export function ProductGrid({ items, priorityCount = 0, columns = "default" }: ProductGridProps) {
  const { t, locale } = useI18n();

  if (items.length === 0) {
    return (
      <EmptyState
        className="mt-6"
        icon={<PackageSearch />}
        title={t.items.noResults}
        description={
          locale === "ar"
            ? "جرب تغيير الفلاتر أو البحث"
            : "Try adjusting your filters or search"
        }
      />
    );
  }

  return (
    <div
      className={
        columns === "dense"
          ? "mt-6 grid grid-cols-2 gap-3 max-sm:[&>*:nth-child(n+7)]:hidden sm:grid-cols-3 sm:gap-5 lg:grid-cols-4"
          : "mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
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

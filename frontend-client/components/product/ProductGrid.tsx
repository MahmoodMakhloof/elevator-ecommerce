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
}

export function ProductGrid({ items, priorityCount = 0 }: ProductGridProps) {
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
    <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 xl:grid-cols-4">
      {items.map((item, index) => (
        <motion.div
          key={item.id}
          className="min-w-0"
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

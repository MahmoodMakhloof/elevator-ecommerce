"use client";

import { Item } from "@/lib/types";
import { ProductCard } from "@/components/product/ProductCard";
import { useI18n } from "@/lib/i18n";

interface ProductGridProps {
  items: Item[];
}

export function ProductGrid({ items }: ProductGridProps) {
  const { t } = useI18n();
  
  if (items.length === 0) {
    return (
      <div className="mt-6 rounded-3xl border border-dashed border-border/70 p-10 text-center text-muted-foreground">
        {t.items.noResults}
      </div>
    );
  }

  return (
    <div className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <ProductCard key={item.id} item={item} />
      ))}
    </div>
  );
}

"use client";

import { Item } from "@/lib/types";
import { ProductCard } from "@/components/product/ProductCard";
import { useI18n } from "@/lib/i18n";
import { PackageSearch } from "lucide-react";

interface ProductGridProps {
  items: Item[];
}

export function ProductGrid({ items }: ProductGridProps) {
  const { t, locale } = useI18n();

  if (items.length === 0) {
    return (
      <div className="mt-6 flex flex-col items-center gap-4 rounded-xl border border-border bg-card p-12 text-center shadow-sm">
        <div className="grid h-16 w-16 place-items-center rounded-full bg-accent">
          <PackageSearch className="h-7 w-7 text-accent-foreground" />
        </div>
        <div className="space-y-1.5">
          <p className="text-lg font-semibold tracking-tight text-foreground">
            {t.items.noResults}
          </p>
          <p className="text-sm text-muted-foreground">
            {locale === 'ar'
              ? 'جرب تغيير الفلاتر أو البحث'
              : 'Try adjusting your filters or search'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {items.map((item) => (
        <ProductCard key={item.id} item={item} />
      ))}
    </div>
  );
}

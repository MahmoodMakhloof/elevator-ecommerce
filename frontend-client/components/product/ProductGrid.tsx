"use client";

import { Item } from "@/lib/types";
import { ProductCard } from "@/components/product/ProductCard";
import { useI18n } from "@/lib/i18n";
import { Package } from "lucide-react";

interface ProductGridProps {
  items: Item[];
}

export function ProductGrid({ items }: ProductGridProps) {
  const { t, locale } = useI18n();
  
  if (items.length === 0) {
    return (
      <div className="mt-6 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-12 text-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
            <Package className="w-8 h-8 text-slate-400 dark:text-slate-600" />
          </div>
          <div className="space-y-1">
            <p className="text-lg font-semibold text-slate-900 dark:text-white">
              {t.items.noResults}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {locale === 'ar' ? 'جرب تغيير الفلاتر أو البحث' : 'Try adjusting your filters or search'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {items.map((item) => (
        <ProductCard key={item.id} item={item} />
      ))}
    </div>
  );
}

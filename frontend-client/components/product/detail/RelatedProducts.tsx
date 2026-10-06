"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/product/ProductCard";
import { useI18n } from "@/lib/i18n";
import { categoryPath } from "@/lib/seo/site";

const SLIDE = "w-[calc(50%-0.5rem)] shrink-0 snap-start sm:w-60";

/** Related products as a snap carousel: two cards per view on phones. */
export function RelatedProducts({
  category,
  loading,
  items,
}: {
  category?: Item["category"];
  loading: boolean;
  items: Item[];
}) {
  const { t } = useI18n();
  if (!loading && items.length === 0) return null;

  return (
    <section className="mt-12 border-t border-border pt-10 md:mt-16">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 className="text-h3 text-foreground">{t.items.relatedItems}</h2>
        {category?.id && (
          <Button variant="ghost" size="sm" asChild className="min-h-11 gap-1.5">
            <Link href={categoryPath(category)}>
              {t.common.viewAll}
              <ChevronRight className="rtl:rotate-180" />
            </Link>
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex gap-4 overflow-hidden pb-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className={`aspect-[3/5] rounded-md ${SLIDE}`} />
          ))}
        </div>
      ) : (
        <div className="scrollbar-hide flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4">
          {items.map((relatedItem) => (
            <div key={relatedItem.id} className={SLIDE}>
              <ProductCard item={relatedItem} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

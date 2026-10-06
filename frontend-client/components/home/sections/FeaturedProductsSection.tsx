"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ProductGrid } from "@/components/product/ProductGrid";
import { useI18n } from "@/lib/i18n";
import { ArrowRight } from "lucide-react";
import type { Item } from "@/lib/types";

/**
 * "Most requested" product grid inside the spare-parts band (2 columns on
 * phones). Renders nothing when there are no featured items rather than an
 * empty block, matching the original home page.
 */
export function FeaturedProductsSection({ featuredItems }: { featuredItems: Item[] }) {
  const { t } = useI18n();

  if (featuredItems.length === 0) return null;

  return (
    <div className="mt-10 md:mt-14">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h3 className="text-h3 text-foreground">{t.home.featured.title}</h3>
          <p className="mt-1 text-small text-muted-foreground">{t.home.featured.description}</p>
        </div>
        <Button variant="ghost" size="touch" asChild className="hidden shrink-0 sm:inline-flex">
          <Link href="/items">
            {t.common.viewAll}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
        </Button>
      </div>
      <ProductGrid items={featuredItems.slice(0, 8)} />
      <div className="pt-6 text-center sm:hidden">
        <Button size="touch" variant="outline" asChild className="w-full">
          <Link href="/items">
            {t.common.viewAll}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
        </Button>
      </div>
    </div>
  );
}

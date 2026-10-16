"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { ProductGrid } from "@/components/product/ProductGrid";
import { useI18n } from "@/lib/i18n";
import { ArrowRight } from "lucide-react";
import type { Item } from "@/lib/types";

/**
 * "Most requested" product grid. Renders nothing when there are no featured
 * items rather than an empty section, matching the original home page.
 */
export function FeaturedProductsSection({ featuredItems }: { featuredItems: Item[] }) {
  const { t } = useI18n();

  if (featuredItems.length === 0) return null;

  return (
    <section className="border-y border-border bg-surface py-9 md:py-20">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader
          align="center"
          eyebrow={t.home.featured.badge}
          eyebrowVariant="electric"
          title={t.home.featured.title}
          description={t.home.featured.description}
          className="mx-auto mb-4 max-w-2xl"
        />
        <ProductGrid items={featuredItems.slice(0, 8)} columns="dense" />
        <div className="pt-10 text-center">
          <Button size="lg" variant="outline" asChild>
            <Link href="/items">
              {t.common.viewAll}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

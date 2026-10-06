"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { CategoriesRow } from "@/components/home/sections/CategoriesSection";
import { FeaturedProductsSection } from "@/components/home/sections/FeaturedProductsSection";
import { useI18n } from "@/lib/i18n";
import type { Category, Item } from "@/lib/types";

/**
 * Spare parts (spec §4.7): a swipeable category row, then the featured
 * best-sellers. Both lists come from the server render (`app/page.tsx`).
 */
export function SparePartsSection({ categories, featuredItems }: { categories: Category[]; featuredItems: Item[] }) {
  const { t, locale } = useI18n();

  return (
    <Section aria-labelledby="parts-title">
      <div className="mb-6 flex items-end justify-between gap-4 md:mb-8">
        <SectionHeader
          title={<span id="parts-title">{locale === "ar" ? "قطع الغيار" : "Spare parts"}</span>}
          description={t.home.categories.description}
        />
        <Button variant="ghost" size="touch" asChild className="hidden shrink-0 sm:inline-flex">
          <Link href="/categories">
            {locale === "ar" ? "كل الفئات" : "All categories"}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
        </Button>
      </div>
      <CategoriesRow initialCategories={categories} />
      <Link
        href="/categories"
        className="mt-2 inline-flex min-h-11 items-center gap-1 text-small font-medium text-primary sm:hidden"
      >
        {locale === "ar" ? "كل الفئات" : "All categories"}
        <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
      </Link>
      <FeaturedProductsSection featuredItems={featuredItems} />
    </Section>
  );
}

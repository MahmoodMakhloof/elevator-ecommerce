"use client";

import { HomeHero } from "@/components/home/HomeHero";
import { CategoriesSection } from "@/components/home/sections/CategoriesSection";
import { InstallationSection } from "@/components/home/sections/InstallationSection";
import { CabinShowcaseSection } from "@/components/home/sections/CabinShowcaseSection";
import { MaintenanceSection } from "@/components/home/sections/MaintenanceSection";
import { FeaturedProductsSection } from "@/components/home/sections/FeaturedProductsSection";
import { FinalCtaSection } from "@/components/home/sections/FinalCtaSection";
import type { Category, Item } from "@/lib/types";

interface HomeContentProps {
  featuredItems: Item[];
  categories?: Category[];
}

/**
 * Home page composer: one platform, three pillars. Order mirrors the
 * customer journey — arrive, browse categories, install, design a cabin,
 * maintain, browse featured parts, then a final nudge to book.
 *
 * "Trusted suppliers" was removed along with the `/traders` fetch: customers
 * never see supplier identity (see memory/customers-never-see-suppliers.md).
 * Admin banners stopped feeding the hero on 2026-10-08 (see HomeHero).
 */
export function HomeContent({ featuredItems, categories = [] }: HomeContentProps) {
  return (
    <div className="bg-background">
      <HomeHero />
      <CategoriesSection initialCategories={categories} />
      <InstallationSection />
      <CabinShowcaseSection />
      <MaintenanceSection />
      <FeaturedProductsSection featuredItems={featuredItems} />
      <FinalCtaSection />
    </div>
  );
}

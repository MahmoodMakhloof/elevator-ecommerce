"use client";

import { HomeHero } from "@/components/home/HomeHero";
import { RoleHome } from "@/components/home/v2/RoleHome";
import { useAuthStore } from "@/lib/store/auth.store";
import { TrustStrip } from "@/components/home/sections/TrustStrip";
import { CategoriesSection } from "@/components/home/sections/CategoriesSection";
import { PriceToolsSection } from "@/components/home/sections/PriceToolsSection";
import { FeaturedProductsSection } from "@/components/home/sections/FeaturedProductsSection";
import { InstallationSection } from "@/components/home/sections/InstallationSection";
import { CabinShowcaseSection } from "@/components/home/sections/CabinShowcaseSection";
import { MaintenanceSection } from "@/components/home/sections/MaintenanceSection";
import { CompletedProjectsSection } from "@/components/home/sections/CompletedProjectsSection";
import { ClientsSection } from "@/components/home/sections/ClientsSection";
import { BrandsStatsSection } from "@/components/home/sections/BrandsStatsSection";
import { PowerNetworkSection } from "@/components/home/sections/PowerNetworkSection";
import { MotionShowcaseSection } from "@/components/home/sections/MotionShowcaseSection";
import type { HeroBanner } from "@/lib/home/hero-banner";
import type { HomeStats } from "@/lib/home/home-data";
import type { CompletedProject, ShowcaseClient } from "@/lib/trust/types";
import type { Brand, Category, Item } from "@/lib/types";

interface HomeContentProps {
  /** The first active admin banner, or null for the built-in hero copy. */
  banner?: HeroBanner | null;
  featuredItems: Item[];
  categories?: Category[];
  stats: HomeStats;
  /** Already reduced to the top brands by product count. */
  brands?: Brand[];
  /** Already reduced to showcase-worthy projects (≥ 3 with a cover) or empty. */
  projects?: CompletedProject[];
  /** Published client logos ("أهم عملائنا"), URLs already absolute. */
  clients?: ShowcaseClient[];
}

/**
 * Home page composer (v2: RoleHome on top, see components/home/v2), then in
 * the order of the customer journey: arrive (hero +
 * trust), shop (categories, then the most requested parts), design a cabin,
 * get a price, install, maintain, then proof (clients, our work, brands and
 * numbers). Re-ordered on 2026-10-16 at the owner's request. The
 * reviews and the closing help band are rendered by app/page.tsx after this.
 *
 * "Trusted suppliers" was removed along with the `/traders` fetch: customers
 * never see supplier identity (see memory/customers-never-see-suppliers.md).
 * One admin banner (no slider) feeds the hero; see HomeHero.
 */
export function HomeContent({
  banner = null,
  featuredItems,
  categories = [],
  stats,
  brands = [],
  projects = [],
  clients = [],
}: HomeContentProps) {
  // v2: the role home first (S-Customer for guests and crawlers). The
  // marketing hero (SEO copy) is in the server HTML for everyone and stays
  // the same node for guests; a signed-in visitor already has their own home
  // above, so it is hidden: before paint by the session hint when they were
  // signed in last time (data-guest-only), and by `hidden` once known.
  const sessionState = useAuthStore((s) => s.sessionState);
  return (
    <div className="bg-background">
      <RoleHome />
      <div data-guest-only={sessionState === "unknown" ? "" : undefined} hidden={sessionState === "authenticated"}>
        <HomeHero banner={banner} titleAs="h2" />
      </div>
      <TrustStrip />
      {/* v7 motion: the live network (with the real catalogue counts), then «مونترا في العمل». */}
      <PowerNetworkSection stats={stats} />
      <MotionShowcaseSection />
      <CategoriesSection initialCategories={categories} />
      <FeaturedProductsSection featuredItems={featuredItems} />
      <CabinShowcaseSection />
      <PriceToolsSection />
      <InstallationSection />
      <MaintenanceSection />
      <ClientsSection clients={clients} />
      <CompletedProjectsSection projects={projects} />
      <BrandsStatsSection stats={stats} brands={brands} numbers={false} />
    </div>
  );
}

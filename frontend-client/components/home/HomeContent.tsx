"use client";

import { HomeHero } from "@/components/home/HomeHero";
import { PromoStrip, type HeroBanner } from "@/components/home/PromoStrip";
import { IntentTilesSection } from "@/components/home/sections/IntentTilesSection";
import { InstallationSection } from "@/components/home/sections/InstallationSection";
import { CabinShowcaseSection } from "@/components/home/sections/CabinShowcaseSection";
import { MaintenanceSection } from "@/components/home/sections/MaintenanceSection";
import { SparePartsSection } from "@/components/home/sections/SparePartsSection";
import { ProofSection } from "@/components/home/sections/ProofSection";
import { ContractorsSection } from "@/components/home/sections/ContractorsSection";
import { KnowledgeSection, type HomeGuide } from "@/components/home/sections/KnowledgeSection";
import { FinalCtaSection } from "@/components/home/sections/FinalCtaSection";
import type { Category, Item } from "@/lib/types";
import type { ReviewSummary } from "@/lib/trust/types";

interface HomeContentProps {
  banners: HeroBanner[];
  featuredItems: Item[];
  categories?: Category[];
  reviewSummary?: ReviewSummary | null;
  hasGallery?: boolean;
  guides?: HomeGuide[];
}

/**
 * Home page composer, in the order of spec §4: hero → what do you need →
 * offers → installation → Cabin Studio → maintenance → spare parts → proof →
 * contractors → knowledge → final CTA. Every list arrives from the server
 * render (`app/page.tsx`).
 *
 * "Trusted suppliers" was removed along with the `/traders` fetch: customers
 * never see supplier identity (see memory/customers-never-see-suppliers.md).
 */
export function HomeContent({
  banners,
  featuredItems,
  categories = [],
  reviewSummary,
  hasGallery = false,
  guides = [],
}: HomeContentProps) {
  return (
    <div className="bg-background">
      <HomeHero reviewSummary={reviewSummary} />
      <IntentTilesSection />
      <PromoStrip banners={banners} />
      <InstallationSection />
      <CabinShowcaseSection />
      <MaintenanceSection />
      <SparePartsSection categories={categories} featuredItems={featuredItems} />
      <ProofSection reviewSummary={reviewSummary} hasGallery={hasGallery} />
      <ContractorsSection />
      <KnowledgeSection guides={guides} />
      <FinalCtaSection />
    </div>
  );
}

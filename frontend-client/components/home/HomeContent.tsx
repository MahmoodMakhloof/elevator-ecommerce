"use client";

import { RoleHome } from "@/components/home/v2/RoleHome";
import { useAuthStore } from "@/lib/store/auth.store";
import type { CompletedProject, ReviewSummary, ShowcaseClient } from "@/lib/trust/types";
import type { Brand, Category, Item } from "@/lib/types";
import { AppSection } from "./v11/AppSection";
import { BrowseSection } from "./v11/BrowseSection";
import { FaqSection } from "./v11/FaqSection";
import { HomeHero } from "./v11/HomeHero";
import { EmergencyNote, NetworkSection, PartnersSection, ProjectsSection, UsedSection, WhySection } from "./v11/MarketSections";
import { ServicesSection } from "./v11/ServicesSection";
import { DirectorySection, ToolsSection, type HomeGuideLink } from "./v11/ToolsSection";
import { TrustSection, type TrustStats } from "./v11/TrustSection";
import { RevealRoot } from "./v11/parts";

export interface HomeContentProps {
  featuredItems: Item[];
  categories: Category[];
  brands: Brand[];
  stats: TrustStats;
  clients: ShowcaseClient[];
  reviews?: ReviewSummary | null;
  guides: HomeGuideLink[];
  /** The latest completed projects (admin «المشاريع المنفذة»), newest first. */
  projects?: CompletedProject[];
}

/**
 * Home page (v12, 2026-12): the v11 data sections (catalogue, trust, apps,
 * FAQ) with the 2026-12 redesign around them. One promise, then one tap to
 * the right door.
 *
 *   1. Hero: the promise, «اسأل مساعد مونترا», four service shortcuts, the
 *      tower scene and the most requested searches
 *   2. Services: «ماذا تحتاج اليوم؟» (part, technician, tender, cabin)
 *   3. Directory: browse verified technicians and companies
 *   4. Tools: price calculator, spec → BOM, fault codes, guides
 *   5. Browse: categories, featured products, brands (real data)
 *   6. Used market
 *   7. Projects: building types → post a tender
 *   8. Network: Montra connects the whole trade
 *   9. Why Montra: warranty, rewards, the verified's price
 *  10. Trust: verified counts, client logos, reviews (real data only)
 *  11. Partners: traders, cabin factories, companies, technicians (#partners)
 *  12. Apps, the emergency line, then the FAQ (+ FAQPage JSON-LD in app/page.tsx)
 *
 * Signed in, the visitor's own role home (v2/RoleHome: customer, technician
 * or company) replaces the marketing hero; the rest stays.
 * The guest blocks are the server HTML (what crawlers index) and are hidden
 * before paint for a visitor who was signed in last time (data-guest-only,
 * lib/home/session-hint), then by `hidden` once the session is known.
 */
export function HomeContent({ featuredItems, categories, brands, stats, clients, reviews, guides, projects = [] }: HomeContentProps) {
  const sessionState = useAuthStore((s) => s.sessionState);
  const guestOnly = {
    "data-guest-only": sessionState === "unknown" ? "" : undefined,
    hidden: sessionState === "authenticated",
  };
  return (
    <RevealRoot>
      <RoleHome />
      <div {...guestOnly}>
        <HomeHero />
      </div>
      <ServicesSection />
      <DirectorySection />
      <ToolsSection guides={guides} />
      <BrowseSection categories={categories} featuredItems={featuredItems} brands={brands} />
      <UsedSection />
      <ProjectsSection projects={projects} />
      <NetworkSection />
      <WhySection />
      <TrustSection stats={stats} clients={clients} reviews={reviews} />
      <PartnersSection />
      <AppSection />
      <EmergencyNote />
      <FaqSection />
    </RevealRoot>
  );
}

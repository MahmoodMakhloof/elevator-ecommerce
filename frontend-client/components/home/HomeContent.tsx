"use client";

import { RoleHome } from "@/components/home/v2/RoleHome";
import { useAuthStore } from "@/lib/store/auth.store";
import type { ReviewSummary, ShowcaseClient } from "@/lib/trust/types";
import type { Brand, Category, Item } from "@/lib/types";
import { AppSection } from "./v11/AppSection";
import { BrowseSection } from "./v11/BrowseSection";
import { FaqSection } from "./v11/FaqSection";
import { HomeHero } from "./v11/HomeHero";
import { HowItWorks } from "./v11/HowItWorks";
import { PlatformSection, type HomeGuideLink } from "./v11/PlatformSection";
import { TradersSection } from "./v11/TradersSection";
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
}

/**
 * Home page (v11, 2026-12-07): one coherent page, every section with one job,
 * every message said once (audit: /home/claude/home-audit.md).
 *
 *   1. Hero: one promise for customers and traders + the live offers board
 *   2. How it works: three floors
 *   3. Browse: categories, popular searches, featured products, brands
 *   4. Platform: market, tenders, cabin studio, used, technicians, guides
 *   5. Trust: verified counts, client logos, reviews (real data only)
 *   6. Traders and factories → /join
 *   7. Apps
 *   8. FAQ (+ FAQPage JSON-LD in app/page.tsx)
 *
 * Signed in, the visitor's own role home (v2/RoleHome: customer, technician
 * or company) replaces the marketing hero and the three steps; the rest stays.
 * The guest blocks are the server HTML (what crawlers index) and are hidden
 * before paint for a visitor who was signed in last time (data-guest-only,
 * lib/home/session-hint), then by `hidden` once the session is known.
 */
export function HomeContent({ featuredItems, categories, brands, stats, clients, reviews, guides }: HomeContentProps) {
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
        <HowItWorks />
      </div>
      <BrowseSection categories={categories} featuredItems={featuredItems} brands={brands} />
      <PlatformSection guides={guides} />
      <TrustSection stats={stats} clients={clients} reviews={reviews} />
      <TradersSection />
      <AppSection />
      <FaqSection />
    </RevealRoot>
  );
}

"use client";

import { RoleHome } from "@/components/home/v2/RoleHome";
import { homeRole, type HomeRole } from "@/lib/home/role";
import { useAuthStore } from "@/lib/store/auth.store";
import type { ReviewSummary, ShowcaseClient } from "@/lib/trust/types";
import type { Brand, Category, Item } from "@/lib/types";
import { AppSection } from "./v11/AppSection";
import { BrowseSection } from "./v11/BrowseSection";
import { FaqSection } from "./v11/FaqSection";
import { HomeHero } from "./v11/HomeHero";
import { NetworkSection, PartnersSection, ProjectsSection, UsedSection, WhySection } from "./v11/MarketSections";
import { ServicesSection } from "./v11/ServicesSection";
import { GuideSection, type HomeGuide } from "./v11/GuideSection";
import { DirectorySection, ToolsSection } from "./v11/ToolsSection";
import { TrustSection, type TrustStats } from "./v11/TrustSection";
import { RevealRoot } from "./v11/parts";

export interface HomeContentProps {
  featuredItems: Item[];
  categories: Category[];
  brands: Brand[];
  stats: TrustStats;
  clients: ShowcaseClient[];
  reviews?: ReviewSummary | null;
  guide: HomeGuide;
}

/**
 * Home page (v13, 2026-12): one promise, then one tap to the right door, then
 * the catalogue. Who we are and the rest come after what a visitor came for.
 *
 *   1. Hero: the promise and «اسأل مساعد مونترا» (desktop: the tower scene and
 *      the most requested searches)
 *   2. Services: the four doors (part, technician, tender, cabin) overlapping
 *      the hero, the other needs as chips
 *   3. Browse: categories, featured products, brands (real data)
 *   4. Guide: what is wrong with the lift, and its parts in 3D
 *   5. Why Montra: warranty, rewards, the verified's price
 *   6. Directory: browse verified technicians and companies
 *   7. Tools: price calculator, spec → BOM, fault codes
 *   8. Used market
 *   9. Projects: building types → post a tender (design canvas)
 *  10. Network: Montra connects the whole trade
 *  11. Trust: verified counts, client logos, reviews (real data only)
 *  12. Partners: traders, cabin factories, companies, technicians (#partners)
 *  13. Apps, then the FAQ with the emergency line under it (+ FAQPage JSON-LD in app/page.tsx)
 *
 * Signed in, the visitor's own role home (v2/RoleHome: customer, technician
 * or company: their requests and jobs first) replaces the marketing hero, and
 * only what they use follows it: a customer keeps the doors, the directory and
 * the projects; a company the last two; a technician neither. The guide stands
 * right under a technician's and a company's own home. Who we are, the
 * numbers, the partners and the FAQ are for somebody who does not know us yet.
 * The guest blocks are the server HTML (what crawlers index) and are hidden
 * before paint for a visitor who was signed in last time (data-guest-only,
 * lib/home/session-hint), then by `hidden` once the session is known.
 */
export function HomeContent({ featuredItems, categories, brands, stats, clients, reviews, guide }: HomeContentProps) {
  const sessionState = useAuthStore((s) => s.sessionState);
  const user = useAuthStore((s) => s.user);
  const role: HomeRole | null = sessionState === "authenticated" && user ? homeRole(user) : null;
  const guestOnly = {
    "data-guest-only": sessionState === "unknown" ? "" : undefined,
    hidden: sessionState === "authenticated",
  };
  const guideFor = (reader: "owner" | "technician" | "company") => <GuideSection guide={guide} reader={reader} />;
  const trade = role === "tech" ? "technician" : role === "company" ? "company" : null;
  /** Guests, and these signed-in roles. */
  const also = (...roles: HomeRole[]) => ({ hidden: !!role && !roles.includes(role) });
  return (
    <RevealRoot>
      <RoleHome />
      <div {...guestOnly}>
        <HomeHero />
      </div>
      <div {...also("customer")}>
        <ServicesSection />
      </div>
      {trade ? guideFor(trade) : null}
      <BrowseSection categories={categories} featuredItems={featuredItems} brands={brands} />
      {trade ? null : guideFor("owner")}
      <div {...guestOnly}>
        <WhySection />
      </div>
      <div {...also("customer", "company")}>
        <DirectorySection />
      </div>
      <ToolsSection />
      <UsedSection />
      <div {...also("customer", "company")}>
        <ProjectsSection />
      </div>
      <div {...guestOnly}>
        <NetworkSection />
        <TrustSection stats={stats} clients={clients} reviews={reviews} />
        <PartnersSection />
      </div>
      <AppSection />
      <div {...guestOnly}>
        <FaqSection />
      </div>
    </RevealRoot>
  );
}

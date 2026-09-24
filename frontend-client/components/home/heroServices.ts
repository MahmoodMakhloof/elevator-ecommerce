import { Boxes, Building2, FileText, Package, Wrench, type LucideIcon } from "lucide-react";

/**
 * Service entry cards an admin can put on a hero banner. The banner stores
 * only the key (see backend/src/banners/banner-services.ts); the route,
 * icon and copy live here so a banner can never carry a broken link.
 */
export type BannerService = "PARTS" | "PROJECT" | "CABIN" | "INSTALLATION" | "MAINTENANCE";

interface HeroService {
  href: string;
  icon: LucideIcon;
  title: { ar: string; en: string };
  desc: { ar: string; en: string };
}

export const HERO_SERVICES: Record<BannerService, HeroService> = {
  PARTS: {
    href: "/items",
    icon: Package,
    title: { ar: "قطع غيار", en: "Spare parts" },
    desc: { ar: "تسوق قطع غيار أصلية بأسعار واضحة", en: "Shop genuine parts at clear prices" },
  },
  PROJECT: {
    href: "/projects/new",
    icon: FileText,
    title: { ar: "مشروع", en: "Project" },
    desc: { ar: "اطلب عرض سعر متكامل لمشروعك", en: "Get one complete quote for your project" },
  },
  CABIN: {
    href: "/design-cabin",
    icon: Boxes,
    title: { ar: "كابينة", en: "Cabin" },
    desc: { ar: "صمّم كابينتك واعرف سعرها فوراً", en: "Design your cabin and see its price" },
  },
  INSTALLATION: {
    href: "/services/installation",
    icon: Building2,
    title: { ar: "تركيب", en: "Installation" },
    desc: { ar: "احجز معاينة لتركيب أسانسير جديد", en: "Book a survey for a new installation" },
  },
  MAINTENANCE: {
    href: "/services/maintenance",
    icon: Wrench,
    title: { ar: "صيانة", en: "Maintenance" },
    desc: {
      ar: "صيانة دورية أو إصلاح عطل بمهندسين معتمدين",
      en: "Scheduled maintenance or repair by certified engineers",
    },
  },
};

/** Shown when a banner was never configured (services is null). */
export const DEFAULT_HERO_SERVICES: BannerService[] = ["PARTS", "INSTALLATION", "MAINTENANCE"];

/** Drops unknown keys so an old client never crashes on a newer banner. */
export function resolveHeroServices(services: unknown): BannerService[] {
  if (!Array.isArray(services)) return DEFAULT_HERO_SERVICES;
  return services.filter((s): s is BannerService => typeof s === "string" && s in HERO_SERVICES);
}

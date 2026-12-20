/**
 * «ماذا تحتاج؟» — every way in, said the way a customer says it (owner,
 * 2026-12-21: «اليوزر يلاقي اللي هو عايزه»): a spare part, the price of a
 * whole elevator, installation, maintenance, a technician to inspect, a
 * tender for supply / installation / both, a cabin, and the free tools.
 * Used by the guest hero's shortcuts and the signed-in owner's RoleHero.
 * Installation, maintenance and inspection go to the one request that
 * reaches technicians AND companies (no separate «اطلب شركة»).
 */
import { Boxes, Calculator, Gavel, LayoutGrid, PanelsTopLeft, ScanSearch, Building2, Wrench, type LucideIcon } from "lucide-react";
import { offerRequestHref } from "@/lib/services/offer-request";

export type NeedKey = "part" | "price" | "install" | "maint" | "inspect" | "tender" | "cabin" | "tools";

export interface Need {
  key: NeedKey;
  href: string;
  icon: LucideIcon;
}

export function homeNeeds(inspectTitle: string): Need[] {
  return [
    { key: "part", href: "/market", icon: Boxes },
    { key: "price", href: "/elevator-price-calculator", icon: Calculator },
    { key: "install", href: offerRequestHref("installation"), icon: Building2 },
    { key: "maint", href: offerRequestHref("maintenance"), icon: Wrench },
    { key: "inspect", href: offerRequestHref("repair", { title: inspectTitle }), icon: ScanSearch },
    { key: "tender", href: "/tenders/new", icon: Gavel },
    { key: "cabin", href: "/studio", icon: PanelsTopLeft },
    { key: "tools", href: "/#tools", icon: LayoutGrid },
  ];
}

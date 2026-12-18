/** First-run checklist logic («جهّز حسابك»): which steps exist and which are done. Pure. */

export interface SetupProfile {
  companyName?: string | null;
  commercialRecord?: string | null;
  taxId?: string | null;
  phone?: string | null;
  address?: string | null;
  pickupSectionId?: string | null;
  user?: { phone?: string | null } | null;
}

export interface SetupFacts {
  profile: SetupProfile | null;
  /** Supplier: listings priced so far. Factory: cabin price book saved (1) or not (0). */
  products: number;
  /** null = the WhatsApp channel is not available, so the step is left out. */
  whatsappLinked: boolean | null;
}

export interface SetupStep {
  key: "company" | "address" | "products" | "whatsapp";
  done: boolean;
  href: string;
}

/** Pure: which first-run steps exist and which are already done (unit-tested). */
export function setupSteps(facts: SetupFacts, isFactory: boolean): SetupStep[] {
  const p = facts.profile ?? {};
  const steps: SetupStep[] = [
    {
      key: "company",
      done: Boolean(p.companyName?.trim() && (p.phone || p.user?.phone) && (p.commercialRecord?.trim() || p.taxId?.trim())),
      href: "/dashboard/settings?tab=company",
    },
    { key: "address", done: Boolean(p.address?.trim() && p.pickupSectionId), href: "/dashboard/settings?tab=company" },
    {
      key: "products",
      done: facts.products > 0,
      href: isFactory ? "/dashboard/cabin-catalog" : "/dashboard/listings",
    },
  ];
  if (facts.whatsappLinked !== null) {
    steps.push({ key: "whatsapp", done: facts.whatsappLinked, href: "/dashboard/settings?tab=notifications" });
  }
  return steps;
}

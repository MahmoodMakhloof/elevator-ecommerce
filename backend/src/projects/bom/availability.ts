import { LinePick, ListingLite } from "./bom-types";

/** Prisma filter for listings that may fulfil a BOM line (same rule as offers/public pricing). */
export const ELIGIBLE_LISTING_WHERE = {
  status: "ACTIVE" as const,
  supplier: { isActive: true, isVerified: true },
};

/** Ordered candidates for a stored BOM line. Customer pin and legacy rows → [itemId]. */
export function lineCandidates(line: {
  itemId: string | null;
  candidateItemIds: unknown;
  customerPinned: boolean;
}): string[] {
  const stored = Array.isArray(line.candidateItemIds)
    ? (line.candidateItemIds as unknown[]).filter((x): x is string => typeof x === "string")
    : [];
  if (line.customerPinned || stored.length === 0) return line.itemId ? [line.itemId] : [];
  return stored;
}

const cheapest = (ls: ListingLite[]) => ls.reduce((a, b) => (b.supplierPrice < a.supplierPrice ? b : a));

/** First candidate with full stock; else first with any listing; else unavailable. */
export function pickAvailable(candidateIds: string[], listings: ListingLite[], quantity: number): LinePick {
  const byItem = new Map<string, ListingLite[]>();
  for (const l of listings) {
    const arr = byItem.get(l.itemId) ?? [];
    arr.push(l);
    byItem.set(l.itemId, arr);
  }
  for (const id of candidateIds) {
    const full = (byItem.get(id) ?? []).filter((l) => l.stock >= quantity);
    if (full.length) return { itemId: id, status: "AVAILABLE", supplierId: cheapest(full).supplierId };
  }
  for (const id of candidateIds) {
    const any = byItem.get(id) ?? [];
    if (any.length) return { itemId: id, status: "NEEDS_FOLLOW_UP", supplierId: cheapest(any).supplierId };
  }
  return { itemId: candidateIds[0] ?? null, status: "UNAVAILABLE" };
}

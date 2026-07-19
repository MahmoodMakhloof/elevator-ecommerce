/**
 * Disintermediation guard for RFQ projects (docs/BREAK-THE-SYSTEM-CASES.md, case 2).
 *
 * The auto-generated BOM (which exact catalog item fulfils each line) and the
 * identity of the suppliers behind offers are the platform's engineering and
 * matchmaking value. Until the customer commits — a ProjectOrder exists — the
 * customer-facing payloads are masked:
 * - BOM lines show category + generic role + quantity/specs, not brand/model.
 * - Offers show the total, delivery and trust signals only — no supplier
 *   identity, no supplier ids, no per-line prices.
 * Everything unlocks once the project is awarded. Admin payloads are never
 * masked. Masking cannot stop a determined leaker (the catalog is public);
 * the goal is friction, not perfection.
 */

import { sealItemToken } from "./item-token.util";

// Public-safe supplier fields for client display (never expose balances,
// commission rates, or contact internals to customers).
export const SUPPLIER_PUBLIC_SELECT = {
  id: true,
  companyName: true,
  city: true,
  governorate: true,
  isVerified: true,
  rating: true,
} as const;

// Same as above plus the marketing description, for post-award displays.
export const SUPPLIER_PROFILE_SELECT = {
  ...SUPPLIER_PUBLIC_SELECT,
  description: true,
} as const;

/** A project is "revealed" once the customer has committed to an order. */
export function isProjectRevealed(project: {
  status?: string | null;
  projectOrders?: unknown[] | null;
}): boolean {
  if (!project) return false;
  return (
    project.status === "ORDERED" || (project.projectOrders?.length ?? 0) > 0
  );
}

/**
 * Reduce a catalog item to a generic, non-identifying shape. When a projectId
 * is supplied the raw catalog id is replaced with a project-scoped opaque
 * token (see item-token.util.ts) so BOM editing / matching selection keep
 * working without revealing which item it is; name falls back to the BOM
 * line's generic role, then the category name.
 */
export function maskItemForClient(
  item: any,
  genericName?: string | null,
  projectId?: string | null,
) {
  if (!item) return item;
  return {
    id: projectId ? sealItemToken(projectId, item.id) : item.id,
    categoryId: item.categoryId,
    category: item.category
      ? {
          id: item.category.id,
          name: item.category.name,
          nameAr: item.category.nameAr ?? null,
        }
      : undefined,
    name: genericName || item.category?.name || "Unspecified item",
    nameAr: item.category?.nameAr ?? null,
    masked: true,
  };
}

/** Mask the resolved catalog item on a BOM line (generic role stays visible). */
export function maskBomItemForClient(bomItem: any) {
  if (!bomItem?.item) return bomItem;
  // BOM rows carry their projectId, so ids become opaque tokens. Tokens are
  // deterministic per (project, item), so the client can still match the
  // line's current selection against matching-candidate tokens.
  const tokenId =
    bomItem.itemId && bomItem.projectId
      ? sealItemToken(bomItem.projectId, bomItem.itemId)
      : undefined;
  return {
    ...bomItem,
    itemId: tokenId,
    item: maskItemForClient(bomItem.item, bomItem.productRole, bomItem.projectId),
  };
}

/**
 * Strip the platform's internal cost trail (supplier prices = our margin)
 * from an offer. Applied to EVERY non-admin read, revealed or not.
 */
export function stripInternalOfferCosts(offer: any) {
  if (!offer) return offer;
  const { supplierTotalPrice, ...rest } = offer;
  return {
    ...rest,
    items: (offer.items ?? []).map((item: any) => {
      const { supplierUnitPrice, supplierTotalPrice: _line, ...lineRest } = item;
      return lineRest;
    }),
  };
}

/**
 * Pre-award customer view of an offer: "Offer A — 185,000 EGP — 10 days".
 * No supplier identity or ids, no per-line prices, masked items. Composite
 * lines keep an anonymous per-offer supplier number so grouping stays visible.
 */
export function anonymizeOfferForClient(offer: any) {
  if (!offer) return offer;
  const stripped = stripInternalOfferCosts(offer);
  const supplierNumberById = new Map<string, number>();
  const numberFor = (supplierId?: string | null) => {
    if (!supplierId) return null;
    if (!supplierNumberById.has(supplierId)) {
      supplierNumberById.set(supplierId, supplierNumberById.size + 1);
    }
    return supplierNumberById.get(supplierId)!;
  };

  return {
    ...stripped,
    supplierId: null,
    supplier: null,
    supplierAlias: offerAlias(offer.rank),
    items: (stripped.items ?? []).map((line: any) => {
      const {
        unitPrice,
        totalPrice,
        supplierId,
        supplier,
        itemId,
        item,
        ...rest
      } = line;
      return {
        ...rest,
        itemId: null,
        supplierId: null,
        supplierNumber: numberFor(supplierId),
        // Trust signals survive anonymization; identity does not.
        supplier: supplier
          ? {
              isVerified: supplier.isVerified ?? null,
              rating: supplier.rating ?? null,
            }
          : null,
        item: item
          ? maskItemForClient(item, line.bomItem?.productRole, offer.projectId)
          : item,
        bomItem: line.bomItem ? maskBomItemForClient(line.bomItem) : line.bomItem,
      };
    }),
  };
}

/** "A", "B", ... display alias derived from the offer rank. */
export function offerAlias(rank?: number | null): string {
  const n = Math.min(Math.max(rank ?? 1, 1), 26);
  return String.fromCharCode(64 + n);
}

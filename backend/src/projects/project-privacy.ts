/**
 * Disintermediation guard for RFQ projects (docs/BREAK-THE-SYSTEM-CASES.md, case 2).
 *
 * The auto-generated BOM (which exact catalog item fulfils each line) and the
 * identity of the suppliers behind offers are the platform's engineering and
 * matchmaking value. Until the customer commits — a ProjectOrder exists — the
 * customer-facing payloads are masked:
 * - BOM lines show catalog material names, category and quantity/specs.
 * - Offers show the total, delivery and trust signals only — no supplier
 *   identity, no supplier ids, no per-line prices.
 * Awarding the project (`isProjectRevealed`) unlocks BOM detail and per-line
 * prices only — never supplier identity. Since 2026-09-20 the awarded
 * supplier is never revealed to the customer, at any stage: `findOne` uses
 * `stripAwardedSupplier` for the project/projectOrders shape and
 * `stripOfferSupplierIdentity` for its embedded offers (identity nulled the
 * same way pre- and post-award; only prices and item detail differ). Admin
 * payloads are never masked. Masking cannot stop a determined leaker (the
 * catalog is public); the goal is friction, not perfection.
 *
 * This file holds project-specific privacy logic (offer aliases, item
 * tokens, per-line price masking, the awarded-supplier strip). The generic,
 * payload-shaped rule that supplier identity never reaches a customer-bound
 * payload lives separately in `common/supplier-privacy.ts`
 * (`stripSupplierIdentity`) — privacy logic spans both files by design; they
 * are not merged because this file needs fine-grained control (masked
 * placeholders, partial trust-signal retention) that a blunt recursive
 * stripper would break.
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

/**
 * A project is "revealed" once the customer has committed to an order.
 * This unlocks BOM item detail and per-line prices only — it never
 * unlocks the awarded supplier's identity (see `stripAwardedSupplier`).
 */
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
 * Return catalog material names without supplier or internal pricing fields.
 * When a projectId
 * is supplied the raw catalog id is replaced with a project-scoped opaque
 * token (see item-token.util.ts) so BOM editing / matching selection keep
 * working while catalog names remain visible for material selection.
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
    name: item.name || genericName || item.category?.name || "Unspecified item",
    nameAr: item.nameAr || item.category?.nameAr || null,
    masked: false,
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
 * Per-offer anonymous supplier numbering ("supplier 1", "supplier 2", ...)
 * so composite-offer lines still show grouping without naming anyone.
 * Each call returns a fresh numbering scoped to one offer.
 */
function offerSupplierNumberer() {
  const supplierNumberById = new Map<string, number>();
  return (supplierId?: string | null) => {
    if (!supplierId) return null;
    if (!supplierNumberById.has(supplierId)) {
      supplierNumberById.set(supplierId, supplierNumberById.size + 1);
    }
    return supplierNumberById.get(supplierId)!;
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
  const numberFor = offerSupplierNumberer();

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

/**
 * Post-award customer view of an offer: `isProjectRevealed` already unlocked
 * per-line prices and item detail for this offer (findOne stops masking
 * items/bomItems once revealed), so this keeps all of that — it only nulls
 * supplier identity, the same way `anonymizeOfferForClient` does pre-award.
 * The awarded supplier is never revealed, at any stage (2026-09-20).
 */
export function stripOfferSupplierIdentity(offer: any) {
  if (!offer) return offer;
  const stripped = stripInternalOfferCosts(offer);
  const numberFor = offerSupplierNumberer();

  return {
    ...stripped,
    supplierId: null,
    supplier: null,
    supplierAlias: offerAlias(offer.rank),
    items: (stripped.items ?? []).map((line: any) => {
      const { supplierId, supplier, ...rest } = line;
      return {
        ...rest,
        supplierId: null,
        supplierNumber: numberFor(supplierId),
        // Trust signals survive anonymization; identity does not.
        supplier: supplier
          ? {
              isVerified: supplier.isVerified ?? null,
              rating: supplier.rating ?? null,
            }
          : null,
      };
    }),
  };
}

/** "A", "B", ... display alias derived from the offer rank. */
export function offerAlias(rank?: number | null): string {
  const n = Math.min(Math.max(rank ?? 1, 1), 26);
  return String.fromCharCode(64 + n);
}

/**
 * Remove the awarded supplier from a customer-bound project payload.
 * Unlike the pre-award masking above, this applies at every stage: identity
 * never unlocks (2026-09-20 — customers only ever see Montra), even once the
 * project is awarded and BOM detail / per-line prices unlock.
 */
export function stripAwardedSupplier(project: any) {
  if (!project) return project;
  const { assignedTrader, assignedTraderId, ...rest } = project;
  return {
    ...rest,
    projectOrders: (project.projectOrders ?? []).map((order: any) => {
      const { trader, traderId, ...orderRest } = order;
      return orderRest;
    }),
  };
}

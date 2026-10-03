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
 * `stripAwardedSupplier` for the project/projectOrders shape and returns no
 * offers at all (the customer's view of pricing is the one published
 * ProjectQuote). Admin payloads are never masked. Masking cannot stop a
 * determined leaker (the catalog is public); the goal is friction, not
 * perfection.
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
    // The catalog photo is public on the product page already; one is enough
    // to recognise the part on the BOM and the printed sheet.
    images: Array.isArray(item.images) ? item.images.slice(0, 1) : [],
    masked: false,
  };
}

/**
 * Drop BOM-line fields that are platform-internal: the stored alternatives
 * candidate list holds raw catalog ids (incl. ones the customer never saw)
 * and customerPinned is resolver bookkeeping. Applied to every
 * customer-bound line, masked or revealed.
 */
export function stripBomInternals(bomItem: any) {
  if (!bomItem || typeof bomItem !== "object") return bomItem;
  const { candidateItemIds, customerPinned, ...rest } = bomItem;
  return rest;
}

/** Mask the resolved catalog item on a BOM line (generic role stays visible). */
export function maskBomItemForClient(rawBomItem: any) {
  const bomItem = stripBomInternals(rawBomItem);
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

/** "A", "B", ... display alias derived from the offer rank. */
export function offerAlias(rank?: number | null): string {
  const n = Math.min(Math.max(rank ?? 1, 1), 26);
  return String.fromCharCode(64 + n);
}

/**
 * Split `target` whole units across `values` in proportion to each value,
 * largest-remainder style, so the parts add up to `target` exactly. Falls back
 * to an even split when there is nothing to weigh by.
 */
function allocateWholePounds(
  values: number[],
  weightTotal: number,
  target: number,
): number[] {
  const n = values.length;
  if (n === 0) return [];

  if (!(weightTotal > 0)) {
    const base = Math.floor(target / n);
    const out = new Array<number>(n).fill(base);
    for (let i = 0; i < target - base * n; i++) out[i] += 1;
    return out;
  }

  const raw = values.map((value) => (value / weightTotal) * target);
  const out = raw.map((value) => Math.floor(value));
  const remainder = Math.max(
    0,
    Math.round(target - out.reduce((acc, v) => acc + v, 0)),
  );
  const byFraction = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let k = 0; k < remainder; k++) {
    out[byFraction[k % n].index] += 1;
  }
  return out;
}

/**
 * Customer view of an awarded project order.
 *
 * `ProjectOrderItem.unitPrice` / `.totalPrice` are stored at the SUPPLIER
 * price (the trader's payout basis) while `ProjectOrder.total` is the
 * marked-up price the customer actually pays. Returning the rows as they are
 * showed the customer a list of supplier costs under a larger total — i.e. the
 * platform's margin, line by line, and lines that never added up.
 *
 * No per-line customer price is stored anywhere on the order, so the
 * order-level markup is allocated back over the lines in proportion to their
 * value, in piastres, using the largest-remainder method so the lines sum
 * to the order total exactly. The total itself is the billed figure: a
 * composite award splits one published price across suppliers (e.g. 187.5 +
 * 312.5 = 500), so rounding each order to whole pounds would show the
 * customer 501 for a 500 quote.
 *
 * Stored values are never touched: commission accrual and the trader payout
 * still read `unitPrice` as the supplier price.
 */
export function customerProjectOrderView(projectOrder: any) {
  if (!projectOrder) return projectOrder;

  const {
    commissionRate: _commissionRate,
    commissionAmount: _commissionAmount,
    commissionAccrued: _commissionAccrued,
    commissionRecords: _commissionRecords,
    ...rest
  } = projectOrder;

  const lines: any[] = projectOrder.items ?? [];
  const supplierLineValues = lines.map((line) => {
    const stored = Number(line.totalPrice ?? 0);
    if (Number.isFinite(stored) && stored > 0) return stored;
    return Number(line.unitPrice ?? 0) * Number(line.quantity ?? 0);
  });
  const supplierTotal = supplierLineValues.reduce((acc, v) => acc + v, 0);
  const customerTotalPiastres = Math.round(Number(projectOrder.total ?? 0) * 100);
  const customerTotal = customerTotalPiastres / 100;
  const allocated = allocateWholePounds(
    supplierLineValues,
    supplierTotal,
    customerTotalPiastres,
  ).map((piastres) => piastres / 100);

  return {
    ...rest,
    // What the customer is billed; the lines below add up to it exactly.
    total: customerTotal,
    items: lines.map((line, index) => {
      const {
        unitPrice: _supplierUnitPrice,
        totalPrice: _supplierTotalPrice,
        ...lineRest
      } = line;
      const quantity = Number(line.quantity ?? 0) || 1;
      const subtotal = allocated[index] ?? 0;
      return {
        ...lineRest,
        // Customer-facing prices. Same keys as before so clients keep working,
        // but they now carry what the customer pays, not what we pay.
        unitPrice: Math.round((subtotal / quantity) * 100) / 100,
        totalPrice: subtotal,
      };
    }),
  };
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

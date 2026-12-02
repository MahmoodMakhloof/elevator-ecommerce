/**
 * Disintermediation guard for projects (docs/BREAK-THE-SYSTEM-CASES.md, case 2).
 *
 * The auto-generated BOM (which exact catalog item fulfils each line) is the
 * platform's engineering value: on customer-facing project payloads the BOM
 * lines carry catalog names, category and quantity/specs, with the raw catalog
 * id replaced by a project-scoped opaque token (item-token.util.ts). Projects
 * awarded through the retired Montra-managed flow (status ORDERED, orders in
 * archive_project_orders — docs/ARCHIVE.md) are "revealed": raw ids, but never
 * the awarded supplier. Admin payloads are never masked.
 *
 * The generic rule that supplier identity never reaches a customer-bound
 * payload lives in `common/supplier-privacy.ts` (`stripSupplierIdentity`).
 */

import { sealItemToken } from "./item-token.util";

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
 * Remove the legacy awarded supplier (Project.assignedTraderId, retired
 * Montra-managed awarding) from a customer-bound project payload.
 */
export function stripLegacyAward<T extends Record<string, any>>(project: T) {
  if (!project) return project;
  const { assignedTrader: _trader, assignedTraderId: _traderId, ...rest } = project as any;
  return rest as Omit<T, "assignedTrader" | "assignedTraderId">;
}

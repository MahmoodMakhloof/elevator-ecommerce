/**
 * Store item → open-market part request (owner decisions 2026-12-07, v11).
 *
 * A quote-only store item (no online price) has the primary action «اطلب عرض
 * سعر»: the request form opens LINKED to the catalog item (`storeItemId`). The
 * catalog identity (name, catalog photo, category) is locked and shown as a
 * catalog card; the server takes those from the catalog, so the photo here is
 * for display only and is never put in the editable gallery or sent.
 * Priced items have no quote path any more («قارن بأسعار تجار آخرين» removed).
 * Same rules as the web (frontend-client/lib/market/item-request.ts).
 */

export interface ItemPrefill {
  /** The catalog item the request is tied to (locked identity). */
  storeItemId: string;
  title: string;
  brand: string;
  categoryId: string;
  quantity: number;
  /** Catalog photo for the locked card (display only). */
  photo: string | null;
}

const OWN_UPLOAD = /^(?:https?:\/\/[^/?#\s]+)?\/uploads\/(?!voice\/)[A-Za-z0-9_-][A-Za-z0-9._-]{0,150}\.(?:jpe?g|png|webp|gif)$/i;
const ID = /^[A-Za-z0-9-]{1,64}$/;
const MAX_QTY = 10000;

export function isOwnUploadImage(url: unknown): url is string {
  return typeof url === 'string' && url.length <= 500 && !url.includes('..') && OWN_UPLOAD.test(url.trim());
}

/** A catalog photo for display (any https URL or a site path; no quotes/spaces). */
function isDisplayImage(url: unknown): url is string {
  return typeof url === 'string' && url.length <= 500 && /^(?:https:\/\/|\/)[^\s"'<>]+$/.test(url.trim());
}

const clampQty = (n: unknown): number => {
  const q = Math.floor(Number(n));
  return Number.isFinite(q) && q >= 1 ? Math.min(q, MAX_QTY) : 1;
};

/** Route params for /request/new from a catalogue item (Arabic name first: the market's language). */
export function itemRequestParams(
  item: { id: string; slug?: string | null; name: string; nameAr?: string | null; brandRef?: { name: string } | null; category?: { id: string } | null; images?: string[] | null },
  quantity = 1,
): Record<string, string> {
  const params: Record<string, string> = { from: 'item', title: (item.nameAr || item.name).trim().slice(0, 200) };
  if (ID.test(item.id)) params.storeItemId = item.id;
  // Only the linked manufacturer: an unlinked `brand` text may be the shop the product was sourced from.
  const brand = item.brandRef?.name?.trim();
  if (brand) params.brand = brand.slice(0, 100);
  if (item.category?.id && ID.test(item.category.id)) params.categoryId = item.category.id;
  const qty = clampQty(quantity);
  if (qty > 1) params.quantity = String(qty);
  const photo = item.images?.find(isDisplayImage);
  if (photo) params.photoUrl = photo.trim();
  return params;
}

/** The prefill in /request/new params (null without `from=item` and a name). */
export function readItemPrefill(p: {
  from?: string;
  storeItemId?: string;
  title?: string;
  brand?: string;
  categoryId?: string;
  quantity?: string;
  photoUrl?: string;
}): ItemPrefill | null {
  if (p.from !== 'item') return null;
  const title = typeof p.title === 'string' ? p.title.trim().slice(0, 200) : '';
  const storeItemId = typeof p.storeItemId === 'string' ? p.storeItemId.trim() : '';
  // Without the catalog link there is nothing to lock (older links): no prefill.
  if (!title || !ID.test(storeItemId)) return null;
  const categoryId = typeof p.categoryId === 'string' ? p.categoryId.trim() : '';
  const photo = typeof p.photoUrl === 'string' ? p.photoUrl.trim() : '';
  return {
    storeItemId,
    title,
    brand: typeof p.brand === 'string' ? p.brand.trim().slice(0, 100) : '',
    categoryId: ID.test(categoryId) ? categoryId : '',
    quantity: clampQty(p.quantity ?? 1),
    photo: isDisplayImage(photo) ? photo : null,
  };
}

/**
 * Store item → open-market part request (owner decisions 2026-12-07, v11).
 *
 * A quote-only store item (no online price) has «اطلب عرض سعر», which opens
 * the open-market request form for that item. Priced items have no such link
 * (v11 decision 1: one path, buy from Montra).
 *
 * v11 decision 4: the link carries the catalog item id (`storeItemId`); the
 * form shows the catalog name and photos LOCKED (a catalog card) and sends
 * `storeItemId`, so the server takes the identity from the catalog. Only the
 * note, extra photos, voice, quantity and condition stay editable.
 *
 * The link carries the item's name, brand, category, main photo and the
 * quantity; the form reads them back with `readItemPrefill`. The photo is
 * passed only when it is one of our own uploads (`/uploads/<file>.<img>`,
 * relative or absolute, no query): the API refuses any other photo URL on a
 * part request (MEDIA_NOT_ALLOWED).
 */

export interface ItemPrefill {
  /** v11: the catalog item (locks the identity); "" on older links. */
  storeItemId: string;
  title: string;
  brand: string;
  categoryId: string;
  quantity: number;
  photo: string | null;
}

const OWN_UPLOAD = /^(?:https?:\/\/[^/?#\s]+)?\/uploads\/(?!voice\/)[A-Za-z0-9_-][A-Za-z0-9._-]{0,150}\.(?:jpe?g|png|webp|gif)$/i;
const ID = /^[A-Za-z0-9-]{1,64}$/;
const MAX_QTY = 10000;

/** True for a photo the part-request API accepts as ours. */
export function isOwnUploadImage(url: unknown): url is string {
  return typeof url === "string" && url.length <= 500 && !url.includes("..") && OWN_UPLOAD.test(url.trim());
}

const clampQty = (n: unknown): number => {
  const q = Math.floor(Number(n));
  return Number.isFinite(q) && q >= 1 ? Math.min(q, MAX_QTY) : 1;
};

/** `/market?…` prefilled with a store item. */
export function itemRequestHref(
  item: { id?: string | null; name: string; brand?: string | null; categoryId?: string | null; images?: unknown },
  quantity = 1,
): string {
  const q = new URLSearchParams({ from: "item", title: item.name.trim().slice(0, 200) });
  if (item.id && ID.test(item.id)) q.set("storeItemId", item.id);
  const brand = item.brand?.trim();
  if (brand) q.set("brand", brand.slice(0, 100));
  if (item.categoryId && ID.test(item.categoryId)) q.set("categoryId", item.categoryId);
  const qty = clampQty(quantity);
  if (qty > 1) q.set("quantity", String(qty));
  const photo = Array.isArray(item.images) ? item.images.find(isOwnUploadImage) : undefined;
  if (photo) q.set("photo", photo.trim());
  return `/market?${q.toString()}`;
}

/** The prefill in a /market query string (null when there is none). */
export function readItemPrefill(search: string | URLSearchParams): ItemPrefill | null {
  const q = typeof search === "string" ? new URLSearchParams(search) : search;
  const title = q.get("title")?.trim().slice(0, 200) ?? "";
  if (!title) return null;
  const categoryId = q.get("categoryId")?.trim() ?? "";
  const photo = q.get("photo")?.trim() ?? "";
  const storeItemId = q.get("storeItemId")?.trim() ?? "";
  return {
    storeItemId: ID.test(storeItemId) ? storeItemId : "",
    title,
    brand: q.get("brand")?.trim().slice(0, 100) ?? "",
    categoryId: ID.test(categoryId) ? categoryId : "",
    quantity: clampQty(q.get("quantity") ?? 1),
    photo: isOwnUploadImage(photo) ? photo : null,
  };
}

/**
 * The request link for a catalogue item: Arabic name first (the market's
 * language), the linked manufacturer only (an unlinked `brand` text may be the
 * name of the shop the product was sourced from), its category and photos.
 */
export function storeItemRequestHref(
  item: {
    id?: string | null;
    name: string;
    nameAr?: string | null;
    brandRef?: { name: string } | null;
    category?: { id: string } | null;
    images?: unknown;
  },
  quantity = 1,
): string {
  return itemRequestHref(
    { id: item.id, name: item.nameAr || item.name, brand: item.brandRef?.name ?? null, categoryId: item.category?.id ?? null, images: item.images },
    quantity,
  );
}

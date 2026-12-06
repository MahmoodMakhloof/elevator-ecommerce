/**
 * Store item → open-market part request (owner decision 2026-12-07).
 *
 * A quote-only store item (no online price) has one action, «اطلب عروض أسعار
 * لهذه القطعة»: the request form opens prefilled with the item (name, linked
 * brand, category, main photo, quantity). A priced item offers the same link
 * as «قارن بأسعار تجار آخرين». Same rules as the web
 * (frontend-client/lib/market/item-request.ts).
 *
 * The photo is passed only when it is one of our own uploads
 * (`/uploads/<file>.<img>`, relative or absolute, no query): the API refuses
 * any other photo on a part request (MEDIA_NOT_ALLOWED). It is sent as the
 * already-uploaded URL, so nothing is uploaded again.
 */

export interface ItemPrefill {
  title: string;
  brand: string;
  categoryId: string;
  quantity: number;
  photo: string | null;
}

const OWN_UPLOAD = /^(?:https?:\/\/[^/?#\s]+)?\/uploads\/(?!voice\/)[A-Za-z0-9_-][A-Za-z0-9._-]{0,150}\.(?:jpe?g|png|webp|gif)$/i;
const ID = /^[A-Za-z0-9-]{1,64}$/;
const MAX_QTY = 10000;

export function isOwnUploadImage(url: unknown): url is string {
  return typeof url === 'string' && url.length <= 500 && !url.includes('..') && OWN_UPLOAD.test(url.trim());
}

const clampQty = (n: unknown): number => {
  const q = Math.floor(Number(n));
  return Number.isFinite(q) && q >= 1 ? Math.min(q, MAX_QTY) : 1;
};

/** Route params for /request/new from a catalogue item (Arabic name first: the market's language). */
export function itemRequestParams(
  item: { name: string; nameAr?: string | null; brandRef?: { name: string } | null; category?: { id: string } | null; images?: string[] | null },
  quantity = 1,
): Record<string, string> {
  const params: Record<string, string> = { from: 'item', title: (item.nameAr || item.name).trim().slice(0, 200) };
  // Only the linked manufacturer: an unlinked `brand` text may be the shop the product was sourced from.
  const brand = item.brandRef?.name?.trim();
  if (brand) params.brand = brand.slice(0, 100);
  if (item.category?.id && ID.test(item.category.id)) params.categoryId = item.category.id;
  const qty = clampQty(quantity);
  if (qty > 1) params.quantity = String(qty);
  const photo = item.images?.find(isOwnUploadImage);
  if (photo) params.photoUrl = photo.trim();
  return params;
}

/** The prefill in /request/new params (null without `from=item` and a name). */
export function readItemPrefill(p: { from?: string; title?: string; brand?: string; categoryId?: string; quantity?: string; photoUrl?: string }): ItemPrefill | null {
  if (p.from !== 'item') return null;
  const title = typeof p.title === 'string' ? p.title.trim().slice(0, 200) : '';
  if (!title) return null;
  const categoryId = typeof p.categoryId === 'string' ? p.categoryId.trim() : '';
  const photo = typeof p.photoUrl === 'string' ? p.photoUrl.trim() : '';
  return {
    title,
    brand: typeof p.brand === 'string' ? p.brand.trim().slice(0, 100) : '',
    categoryId: ID.test(categoryId) ? categoryId : '',
    quantity: clampQty(p.quantity ?? 1),
    photo: isOwnUploadImage(photo) ? photo : null,
  };
}

/**
 * The product a message links to: «أريد سعر: … https://montralift.com/items/<id>». The site's WhatsApp buttons write
 * that link and the quantity (frontend-client: ItemDetailClient, PartRequestForm), so the answer starts from that very
 * product, not from a search by its name. Pure (spec: asked-item.spec.ts); a key that is no product of ours finds nothing.
 */
const LINK = /\/items\/([^\s/?#<>"]{1,600})/;
const KEY = /^[\p{L}\p{M}\p{N}_-]{1,200}$/u;
const QUANTITY = /(?:الكمي[ةه]|quantity)\s*:?\s*([\d٠-٩]{1,5})/i;

export interface AskedItem {
  /** The product's id or its slug. */
  key: string;
  quantity: number;
}

export function askedItem(text: string | null | undefined): AskedItem | null {
  const said = text ?? '';
  const found = LINK.exec(said)?.[1];
  if (!found) return null;
  let key: string;
  try {
    key = decodeURIComponent(found);
  } catch {
    return null;
  }
  if (!KEY.test(key)) return null;
  const digits = QUANTITY.exec(said)?.[1]?.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));
  return { key, quantity: Math.max(1, Number(digits) || 1) };
}

/** Anything with an optional English/Arabic name (catalog item, order line). */
export type NamedItem = { name?: string | null; nameAr?: string | null } | null | undefined;

/** Localised product name with a fallback (moved verbatim from the order detail page). */
export const localizedItemName = (item: NamedItem, isAr: boolean): string =>
  (isAr ? item?.nameAr || item?.name : item?.name || item?.nameAr) ||
  (isAr ? "منتج" : "Item");

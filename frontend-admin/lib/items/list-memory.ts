/**
 * What a product page needs to know about the list it was opened from: its
 * address (with the filter) for the way back, and the order of its products for
 * «السابق» / «التالي». Kept for this browser tab only.
 */
const ADDRESS = "montra.items.address";
const ORDER = "montra.items.order";
const HOME = "/dashboard/items";

const write = (key: string, value: string) => {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Private mode: the product page falls back to the plain list.
  }
};
const read = (key: string): string | null => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

export const rememberItemsAddress = (address: string) => write(ADDRESS, address);
export const rememberItemsOrder = (ids: string[]) => write(ORDER, JSON.stringify(ids));

/** The list this tab was on, or the plain one. */
export function itemsAddress(): string {
  const a = read(ADDRESS);
  return a && (a === HOME || a.startsWith(`${HOME}?`)) ? a : HOME;
}

/** The products before and after this one in that list. */
export function neighbours(id: string, stored: string | null = read(ORDER)): { previous?: string; next?: string } {
  try {
    const ids: unknown = JSON.parse(stored ?? "[]");
    if (!Array.isArray(ids)) return {};
    const at = ids.indexOf(id);
    return at < 0 ? {} : { previous: ids[at - 1], next: ids[at + 1] };
  } catch {
    return {};
  }
}

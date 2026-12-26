/**
 * The store's products behind what a guide or a fault code names: GET /client/items/parts
 * (backend/src/client-items/wanted-parts.ts). A part is asked for by its shelf, or `shelf~word word` for the products of
 * that shelf with one of the words in their name.
 */
import { http } from './http';
import type { StoreItem } from './store';

export interface FoundPart {
  shelf: { id: string; slug: string; name: string; nameAr: string | null; image: string | null };
  /** Products of this part in the store; `items` are the first few. */
  total: number;
  items: Pick<StoreItem, 'id' | 'slug' | 'name' | 'nameAr' | 'images' | 'finalPrice'>[];
}

/** The server answers for sixteen parts at a time. */
const AT_ONCE = 16;

/** In the order asked; null for a part the store has nothing of. */
export async function listParts(wants: string[], per = 4, signal?: AbortSignal): Promise<(FoundPart | null)[]> {
  const batches = Array.from({ length: Math.ceil(wants.length / AT_ONCE) }, (_, i) => wants.slice(i * AT_ONCE, (i + 1) * AT_ONCE));
  // Signed in when possible: a verified pro sees their own price (optional auth server-side).
  const answers = await Promise.all(batches.map((b) => http.get<{ parts: (FoundPart | null)[] }>('/client/items/parts', { want: b.join(','), per }, { signal })));
  return batches.flatMap((b, i) => b.map((_, k) => answers[i]?.parts?.[k] ?? null));
}

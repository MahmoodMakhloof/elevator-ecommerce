import type { WantKey } from '@/content/guides/buy'
import type { Item } from '@/lib/types'

/** What the store has of one part (GET /client/items/parts). */
export type FoundPart = {
  shelf: { id: string; slug: string; name: string; nameAr: string | null; image: string | null }
  total: number
  items: Pick<Item, 'id' | 'slug' | 'name' | 'nameAr' | 'images' | 'finalPrice'>[]
}
export type FoundParts = Partial<Record<WantKey, FoundPart>>

/** One part to show: its products when the store has some, else a request for it by name. */
export type PartEntry = { key: string; nameAr: string; found?: FoundPart | null; askHref: string }

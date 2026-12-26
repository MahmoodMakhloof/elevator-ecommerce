import 'server-only'
import type { PartEntry } from '@/components/guides/parts/types'
import { codeBuy } from '@/content/guides/buy'
import { fetchWanted } from '@/lib/guides/parts'
import type { FaultCodePage } from './api'
import { faultRequestHref, type FaultRequestInput } from './request'

/** The parts a code points to, with their products: what its card names first, then what its guides do. */
export async function codeParts(c: FaultCodePage, base: FaultRequestInput, en: boolean): Promise<PartEntry[]> {
  const name = (x: { name: string; nameAr: string | null }) => (!en && x.nameAr ? x.nameAr : x.name)
  const shelfOf = new Map(c.relatedCategories.map((x) => [x.slug, x]))
  // The guides name their parts in Arabic: the English page keeps to the card's own shelves.
  const wants = codeBuy([...shelfOf.keys()], en ? [] : (c.guides ?? []).map((g) => g.slug))
  const asked = wants.filter((w) => w.param)
  const found = await fetchWanted(asked.map((w) => w.param!), 4)
  return [
    ...c.relatedItems.map((it) => ({ key: it.id, nameAr: name(it), askHref: faultRequestHref({ ...base, part: name(it), categoryId: it.categoryId }) })),
    ...wants.map((w) => {
      const shelf = shelfOf.get(w.key)
      const part = w.nameAr ?? (shelf ? name(shelf) : w.key)
      return { key: w.key, nameAr: part, found: w.param ? found[asked.indexOf(w)] : null, askHref: faultRequestHref({ ...base, part, categoryId: shelf?.id }) }
    }),
  ]
}

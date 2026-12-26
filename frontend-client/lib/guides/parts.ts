import 'server-only'
import { WANTS, wantParam, type Want, type WantKey } from '@/content/guides/buy'
import { fetchFromApi } from '@/lib/api/server'
import type { FoundPart, FoundParts } from '@/components/guides/parts/types'

/** The server answers for sixteen parts at a time. */
const AT_ONCE = 16

/** Products of each part, in the order asked. An unreachable catalogue leaves the parts by name: they can still be asked for. */
export async function fetchWanted(params: string[], per: number): Promise<(FoundPart | null)[]> {
  const out: (FoundPart | null)[] = []
  for (let i = 0; i < params.length; i += AT_ONCE) {
    const some = params.slice(i, i + AT_ONCE)
    try {
      const res = await fetchFromApi<{ parts: (FoundPart | null)[] }>(`/client/items/parts?want=${encodeURIComponent(some.join(','))}&per=${per}`, undefined, { revalidate: 600 })
      out.push(...some.map((_, k) => res.parts?.[k] ?? null))
    } catch {
      out.push(...some.map(() => null))
    }
  }
  return out
}

/** The products behind what a guide names (content/guides/buy.ts), by key. */
export async function fetchParts(keys: WantKey[], per = 4): Promise<FoundParts> {
  const asked = keys.flatMap((key) => {
    const param = wantParam(WANTS[key] as Want)
    return param ? [{ key, param }] : []
  })
  const found = await fetchWanted(asked.map((a) => a.param), per)
  return Object.fromEntries(asked.flatMap((a, i) => (found[i] ? [[a.key, found[i]]] : []))) as FoundParts
}

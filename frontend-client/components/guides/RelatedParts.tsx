import Link from 'next/link'
import { ArrowLeft, Package } from 'lucide-react'
import { fetchFromApi } from '@/lib/api/server'
import { productPath } from '@/lib/seo/site'

type ClientItem = {
  id: string
  name: string
  nameAr?: string | null
  category?: { nameAr?: string | null } | null
  images?: string[]
  finalPrice: number
  stockAvailability?: { totalStock: number; isAvailable: boolean }
}
type ClientItemsResponse = { items: ClientItem[]; total: number }

export async function RelatedParts({ keywords }: { keywords: string[] }) {
  if (!keywords.length) return null
  let items: ClientItem[] = []
  try {
    // Try keywords in order; stop at the first that returns results.
    for (const kw of keywords) {
      const res = await fetchFromApi<ClientItemsResponse>(
        `/client/items?search=${encodeURIComponent(kw)}&limit=4`,
        undefined,
        { revalidate: 600 },
      )
      if (res?.items?.length) {
        items = res.items.slice(0, 4)
        break
      }
    }
  } catch {
    return null // catalog unavailable — never break the article
  }
  if (!items.length) return null

  return (
    <section className="mt-10 rounded-md border border-border bg-surface p-5 md:p-6">
      <h2 className="mb-2 text-h3 text-foreground">قطع مرتبطة بموضوع الدليل</h2>
      <p className="mb-4 text-small leading-7 text-muted-foreground">
        نتائج بحث من المتجر، وليست تأكيداً لحاجتك للاستبدال أو لتوافق القطعة.
        يحدد الفني المواصفة بعد التشخيص ومراجعة الطراز.
      </p>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((it) => (
          <li key={it.id}>
            <Link
              href={productPath(it)}
              className="group flex h-full flex-col overflow-hidden rounded-md border border-border bg-card shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="relative aspect-[4/3] bg-muted">
                {it.images?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={it.images[0]}
                    alt={it.nameAr ?? it.name}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                    <Package className="size-8 opacity-40" aria-hidden />
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col p-3">
                <div className="line-clamp-2 text-small font-semibold text-foreground group-hover:text-primary">
                  {it.nameAr ?? it.name}
                </div>
                <div className="mt-auto pt-1 text-small font-semibold text-primary">
                  {it.finalPrice > 0 ? `${it.finalPrice} ج.م` : '—'}
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href="/items"
        className="mt-3 inline-flex min-h-11 items-center gap-2 text-small font-semibold text-primary hover:underline"
      >
        تصفّح كل قطع الغيار
        <ArrowLeft className="size-4 ltr:rotate-180" aria-hidden />
      </Link>
    </section>
  )
}

import Link from 'next/link'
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
    <section
      dir="rtl"
      className="mt-6 rounded-xl border border-border bg-muted/30 p-5"
    >
      <h2 className="mb-4 text-xl font-bold">قطع مرتبطة بموضوع الدليل</h2>
      <p className="mb-4 text-sm leading-7 text-muted-foreground">
        نتائج بحث من المتجر، وليست تأكيداً لحاجتك للاستبدال أو لتوافق القطعة.
        يحدد الفني المواصفة بعد التشخيص ومراجعة الطراز.
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((it) => (
          <Link
            key={it.id}
            href={productPath(it)}
            className="group rounded-lg border border-border bg-card p-3 transition hover:border-primary"
          >
            {it.images?.[0] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={it.images[0]}
                alt={it.nameAr ?? it.name}
                className="mb-2 h-24 w-full rounded bg-photo object-contain"
              />
            )}
            <div className="line-clamp-2 text-sm font-semibold">
              {it.nameAr ?? it.name}
            </div>
            <div className="mt-1 text-sm text-primary">
              {it.finalPrice > 0 ? `${it.finalPrice} ج.م` : '—'}
            </div>
          </Link>
        ))}
      </div>
      <Link
        href="/items"
        className="mt-4 inline-block text-sm font-semibold text-primary hover:underline"
      >
        تصفّح كل قطع الغيار ←
      </Link>
    </section>
  )
}

import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { fetchCodesByGuide } from '@/lib/fault-codes/api'
import { boardLabel } from '@/lib/fault-codes/reader'
import { faultPath } from '@/lib/fault-codes/seo'

/** The fault codes that lead to this guide, card by card (reviewed library). Nothing when there are none. */
export async function GuideCodes({ slug, fold: Fold }: { slug: string; fold: React.ComponentType<{ id?: string; title: string; note?: string; children: React.ReactNode }> }) {
  const boards = await fetchCodesByGuide(slug)
  if (!boards.length) return null
  const total = boards.reduce((n, b) => n + b.codes.length, 0)
  return (
    <Fold id="guide-codes" title="أكواد تقودك إلى هنا" note={`${total} كود`}>
      <div className="divide-y divide-divider rounded-lg border border-border">
        {boards.map((b) => (
          <details key={`${b.brand.slug}/${b.model.slug}`} className="group/board">
            <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm font-bold hover:bg-surface [&::-webkit-details-marker]:hidden">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <bdi>{boardLabel(b, 'ar')}</bdi>
                <span className="font-normal text-muted-foreground">{b.codes.length} كود</span>
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground group-open/board:rotate-180" aria-hidden />
            </summary>
            <ul className="px-2 pb-2">
              {b.codes.map((c) => (
                <li key={c.codeSlug}>
                  <Link href={faultPath(b.brand.slug, b.model.slug, c.codeSlug)} className="focus-ring flex min-h-11 items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-accent">
                    <bdi className="min-w-12 font-bold tabular-nums text-primary">{c.code}</bdi>
                    <span className="leading-6">{c.meaningAr}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <Link href="/fault-codes" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
        كل أكواد الأعطال
      </Link>
    </Fold>
  )
}

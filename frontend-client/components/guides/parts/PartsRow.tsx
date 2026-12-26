import Link from 'next/link'
import { ArrowLeft, Send } from 'lucide-react'
import { trimmedSrc } from '@/lib/media/trimmed'
import { shelfPicture } from '@/lib/media/shelf-picture'
import { productPath } from '@/lib/seo/site'
import { cn, formatCurrency, isUnpriced } from '@/lib/utils'
import type { PartEntry } from './types'

/** Low on a phone: under a lesson's model there is room for about two hundred points. */
const card = 'focus-ring flex h-full w-32 flex-col overflow-hidden rounded-lg border border-border bg-card text-start transition-colors hover:border-primary sm:w-40'
const picture = 'h-24 w-full bg-photo object-contain p-2 sm:h-40'

/**
 * The parts for a fault as one row to swipe: products of each part first, then the rest of its shelf; a part the store
 * does not list is a request to the traders. Server or browser, no state.
 */
export function PartsRow({ entries, en, className }: { entries: PartEntry[]; en?: boolean; className?: string }) {
  const name = (x: { name: string; nameAr?: string | null }) => (en ? x.name : (x.nameAr ?? x.name))
  // One part shows four products; two or three share the row.
  const each = entries.filter((e) => e.found?.items.length).length > 1 ? 2 : 4
  return (
    <ul className={cn('m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1 [scrollbar-width:thin] sm:gap-3', className)}>
      {entries.flatMap((e) => {
        const items = e.found?.items.slice(0, each) ?? []
        if (!items.length)
          return [
            <li key={e.key} className="shrink-0">
              <Link href={e.askHref} rel="nofollow" className={card}>
                <span className="flex h-24 w-full items-center justify-center bg-accent text-accent-foreground sm:h-40">
                  <Send className="size-8 rtl:-scale-x-100" strokeWidth={1.5} aria-hidden />
                </span>
                <span className="flex flex-1 flex-col gap-1 p-2">
                  <span className="text-sm font-semibold leading-5">{e.nameAr}</span>
                  <span className="mt-auto text-sm font-bold text-primary">{en ? 'Ask the traders' : 'اطلبها من التجار'}</span>
                </span>
              </Link>
            </li>,
          ]
        const rest = e.found!.total - items.length
        const shelf = e.found!.shelf
        return [
          ...items.map((it) => (
            <li key={it.id} className="shrink-0">
              <Link href={productPath(it)} className={card}>
                {it.images?.[0] ? (
                  <img src={trimmedSrc(it.images[0])} alt="" loading="lazy" className={picture} />
                ) : (
                  <img src={shelfPicture(shelf.image) ?? undefined} alt="" loading="lazy" className={cn(picture, 'opacity-60')} />
                )}
                <span className="flex flex-1 flex-col gap-1 p-2">
                  <span className="line-clamp-2 text-sm font-semibold leading-5">{name(it)}</span>
                  <span className={cn('mt-auto text-sm font-bold tabular-nums', isUnpriced(it) ? 'text-primary' : 'text-foreground')}>{isUnpriced(it) ? (en ? 'Ask for a quote' : 'اطلب عرض سعر') : formatCurrency(it.finalPrice, en ? 'en' : 'ar')}</span>
                </span>
              </Link>
            </li>
          )),
          ...(rest > 0
            ? [
                <li key={`${e.key}-all`} className="shrink-0">
                  <Link href={`/categories/${encodeURIComponent(shelf.slug)}`} className={cn(card, 'w-28 sm:w-28')}>
                    {shelf.image ? (
                      <img src={shelfPicture(shelf.image) ?? undefined} alt="" loading="lazy" className={picture} />
                    ) : null}
                    <span className="flex flex-1 flex-col gap-1 p-2">
                      <span className="text-sm font-semibold leading-5">{en ? `All ${shelf.name}` : `كل ${shelf.nameAr ?? shelf.name}`}</span>
                      <span className="mt-auto flex items-center gap-1 text-sm font-bold text-primary tabular-nums">
                        {e.found!.total}
                        <ArrowLeft className="size-4 ltr:rotate-180" aria-hidden />
                      </span>
                    </span>
                  </Link>
                </li>,
              ]
            : []),
        ]
      })}
    </ul>
  )
}

import Link from 'next/link'
import { ArrowLeft, Rotate3d } from 'lucide-react'
import { guideBySlug } from '@/content/guides'
import { guideForItem } from '@/content/guides/store'
import { guideHref, partCard } from './guide-data'

/**
 * On a product, or on its shelf: the lesson of the part, so it is bought because it is the one at fault. Nothing for a
 * part no guide teaches. A shelf already shows the part's picture at its title, so there the card carries a sign instead.
 */
export function PartGuideCard({ name = '', shelf, pictured = true }: { name?: string; shelf?: string | null; pictured?: boolean }) {
  const slug = guideForItem(name, shelf)
  const part = slug && partCard(slug)
  if (!slug || !part) return null
  return (
    <Link href={guideHref(slug)} dir="rtl" lang="ar" className="focus-ring group flex items-center gap-3 rounded-lg bg-card p-3 shadow-1 transition-shadow hover:shadow-2">
      {pictured ? (
        // A small fixed file of the guide's own build.
        <img src={part.thumb} alt="" width={88} height={66} loading="lazy" className="h-16 w-22 shrink-0 rounded-md bg-photo object-contain" />
      ) : (
        <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Rotate3d className="size-6" strokeWidth={1.75} aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted-foreground">افهم القطعة على مجسم 3D</span>
        <span className="mt-0.5 block font-bold leading-6 text-foreground group-hover:text-primary">{guideBySlug(slug)!.titleAr}</span>
      </span>
      <ArrowLeft className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  )
}

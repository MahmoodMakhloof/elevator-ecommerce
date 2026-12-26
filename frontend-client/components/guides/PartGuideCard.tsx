import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { guideBySlug } from '@/content/guides'
import { guideForItem } from '@/content/guides/store'
import { guideHref, partCard } from './guide-data'

/** On a product: the lesson of the part it is, so it is bought because it is the one at fault. Nothing for a part no guide teaches. */
export function PartGuideCard({ name, shelf }: { name: string; shelf?: string | null }) {
  const slug = guideForItem(name, shelf)
  const part = slug && partCard(slug)
  if (!slug || !part) return null
  return (
    <Link href={guideHref(slug)} dir="rtl" lang="ar" className="focus-ring group flex items-center gap-3 rounded-lg bg-card p-3 shadow-1 transition-shadow hover:shadow-2">
      {/* A small fixed file of the guide's own build. */}
      <img src={part.thumb} alt="" width={88} height={66} loading="lazy" className="h-16 w-22 shrink-0 rounded-md bg-photo object-contain" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted-foreground">افهم القطعة على مجسم 3D</span>
        <span className="mt-0.5 block font-bold leading-6 text-foreground group-hover:text-primary">{guideBySlug(slug)!.titleAr}</span>
      </span>
      <ArrowLeft className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  )
}

'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { GuideZone } from '@/content/guides/types'
import {
  HoistwayDrawing,
  HOISTWAY_VIEWBOX,
  ZONE_CALLOUTS,
} from './HoistwayDrawing'
import { scrollToLibrary, useGuideHub } from './GuideHubState'

const MAP_LABELS: Record<GuideZone, string> = {
  machine: 'ماكينة الجر',
  controller: 'لوحة التحكم',
  shaft: 'البئر والقضبان',
  cabin: 'الكابينة',
  landing: 'أبواب الأدوار',
  system: 'المصعد كله',
}

const guidesWord = (n: number) =>
  n === 1 ? 'دليل واحد' : n === 2 ? 'دليلان' : `${n.toLocaleString('ar-EG')} أدلة`

/** Search field in the hero. Shares its query with the library below. */
export function GuideHeroSearch() {
  const { query, setQuery } = useGuideHub()
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        scrollToLibrary()
      }}
      className="flex w-full max-w-xl items-center gap-2 rounded-md border border-navy-foreground/20 bg-navy-foreground/[0.06] p-1.5 focus-within:border-electric"
    >
      <Search className="ms-2 size-5 shrink-0 text-navy-foreground/60 sm:ms-3" aria-hidden />
      <label htmlFor="hero-guide-search" className="sr-only">
        ابحث عن مشكلة أو قطعة
      </label>
      <input
        id="hero-guide-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="الباب مش بيقفل، فرامل، انفرتر…"
        className="h-11 min-w-0 flex-1 bg-transparent text-base text-navy-foreground outline-none placeholder:text-navy-foreground/50"
      />
      <Button type="submit" variant="electric" size="touch" className="shrink-0">
        ابحث
      </Button>
    </form>
  )
}

/**
 * The hero's centrepiece: a lift cross-section whose callouts double as a
 * filter. Picking a place narrows the library to the guides that live there.
 */
export function GuideHoistwayIndex({
  counts,
}: {
  counts: Record<GuideZone, number>
}) {
  const { zone, setZone, setCategory } = useGuideHub()
  const [preview, setPreview] = useState<GuideZone | null>(null)
  const active = preview ?? (zone === 'all' ? null : zone)

  const pick = (z: GuideZone) => {
    setCategory('all')
    setZone(zone === z ? 'all' : z)
    if (zone !== z) scrollToLibrary()
  }

  const labelCol = (180 / HOISTWAY_VIEWBOX.w) * 100

  return (
    <figure className="mx-auto w-full max-w-[340px] sm:max-w-[460px]">
      <div
        className="relative"
        style={{
          aspectRatio: `${HOISTWAY_VIEWBOX.w} / ${HOISTWAY_VIEWBOX.h}`,
        }}
        onMouseLeave={() => setPreview(null)}
      >
        <HoistwayDrawing
          active={active}
          className="absolute inset-0 size-full"
          title="مقطع مبسّط لمصعد جر: الماكينة ولوحة التحكم والبئر والكابينة وأبواب الأدوار"
        />
        {(Object.keys(ZONE_CALLOUTS) as (keyof typeof ZONE_CALLOUTS)[]).map(
          (z) => {
            const on = zone === z
            return (
              <button
                key={z}
                type="button"
                aria-pressed={on}
                onClick={() => pick(z)}
                onMouseEnter={() => setPreview(z)}
                onFocus={() => setPreview(z)}
                onBlur={() => setPreview(null)}
                className={`absolute left-0 flex min-h-11 -translate-y-1/2 flex-col justify-center rounded py-1 pe-2 ps-1 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${on ? 'text-electric' : 'text-navy-foreground hover:text-electric'}`}
                style={{
                  top: `${(ZONE_CALLOUTS[z].y / HOISTWAY_VIEWBOX.h) * 100}%`,
                  width: `${labelCol}%`,
                }}
              >
                <span className="block text-caption font-bold leading-5 sm:text-small">
                  {MAP_LABELS[z]}
                </span>
                <span className="block text-caption leading-4 text-navy-foreground/75">
                  {guidesWord(counts[z])}
                </span>
              </button>
            )
          },
        )}
      </div>
      <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-navy-foreground/15 pt-4 text-caption leading-6 text-navy-foreground/75">
        <span>اختر مكاناً في المصعد لتعرض أدلته.</span>
        <button
          type="button"
          aria-pressed={zone === 'system'}
          onClick={() => pick('system')}
          onMouseEnter={() => setPreview('system')}
          onMouseLeave={() => setPreview(null)}
          className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${zone === 'system' ? 'border-electric text-electric' : 'border-navy-foreground/25 text-navy-foreground hover:border-electric'}`}
        >
          أعراض تخص {MAP_LABELS.system}: {guidesWord(counts.system)}
        </button>
      </figcaption>
    </figure>
  )
}
